// The library: books of hadith, hadiths in English with their explanation, and the way to the books of tafsir.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Copy, Ellipsis, ExternalLink, Languages, Search } from 'lucide-react';
import { Back, Bar } from '../ui/bar.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { toTop } from '../ui/screen.tsx';
import { Bringing, Coming, Cover, Covers, mb, Prose } from '../ui/book.tsx';
import { arabicOf, bare, bookOf, chapterIn, chapterWith, cited, foldedOf, holds, isArabic, latin, pack, searching, useBook, useChapter, usePack, useShelf, type Book, type Entry, type Full, type Shelf, type Text, type Topics } from '../lib/books.ts';
import { get, HADITH, useHere } from '../lib/remote.ts';
import { getSettings, save, useSettings } from '../lib/store.ts';
import { useLed } from '../lib/nav.ts';
import { ref as verseRef } from '../lib/quran.ts';

const toBook = (b: string, c?: number, n?: string) => `#/hadith/${b}${c === undefined ? '' : `/${c}`}${n ? `/${encodeURIComponent(n.split(/[–,]/)[0])}` : ''}`;
/** The page that a text comes from. On sunnah.com, one of an introduction has a page only with its chapter. On Wikisource, a page is a whole book of the Muwaṭṭaʾ, and the last one holds all from the 45th on (scripts/muwatta.ts). */
const source = (b: Full, c: number, n: string) => b.v ? `https://ar.wikisource.org/wiki/${encodeURIComponent(`موطأ_الإمام_مالك/${c < 45 ? b.chapters[c - 1].ar.replace(/ /g, '_') : 'كتاب_الجامع'}`)}` : `https://sunnah.com/${b.at}${/^\d/.test(n) ? `:${n.split(/[–,]/)[0]}` : `/${c || 'introduction'}`}`;
/** What sunnah.com does not give to apps yet is read there: some chapters of al-Adab al-Mufrad (server/jobs/hadith.ts), and the Muwaṭṭaʾ in English. */
const Away = ({ href, className, children }: { href: string; className?: string; children: ReactNode }) => <a className={className} href={href} target="_blank" rel="noreferrer">{children}</a>;
/** The chapters of a book, and where some are missing between two of them, the numbers of those. */
function rowsOf(b: Full): (Full['chapters'][number] | { from: number; to: number; a: number; b: number })[] {
  if (b.id !== 'adab') return b.chapters;
  return b.chapters.flatMap((c, k) => { const was = b.chapters[k - 1]; return was && c.id > was.id + 1 ? [{ from: was.id + 1, to: c.id - 1, a: parseInt(was.to) + 1, b: parseInt(c.from) - 1 }, c] : [c]; });
}
const useTopics = (shelf: Shelf | null) => usePack<Topics>(shelf ? 'topics' : null, 'list', shelf?.topics.v);

// --- the first page
export function Library() {
  const shelf = useShelf(), s = useSettings(), [q, setQ] = useState(''), text = q.trim();
  const last = useBook(shelf?.hadith.find((b) => b.id === s.book), false).book, [c, n] = (s.books[s.book] ?? '').split('/'), at = last?.chapters.find((x) => x.id === Number(c));
  return (
    <div className="page wide library">
      <header className="head"><h1>Library</h1></header>
      <Field q={q} onQ={setQ} hint="Words, or Bukhari 52" />
      {!shelf ? <Coming /> : text ? <Results key={text} q={text} shelf={shelf} /> : <>
        {last && at && <a className="row card go-on" href={toBook(last.id, at.id, n)}><span className="grow"><b className="mid">{last.name}{n ? ` ${n}` : ''}</b><br /><span className="small muted">{at.en}</span></span><ChevronRight size={18} /></a>}
        <div className="duo">
          <a className="card stack tight" href="#/library/forty"><span className="ar sole">الأربعون النووية</span><h2>The Forty of an-Nawawī</h2><span className="small muted">In English, explained</span></a>
          <a className="card stack tight" href="#/library/topics"><span className="ar sole">موضوعات</span><h2>Hadiths by topic</h2><span className="small muted num">{shelf.topics.count.toLocaleString('en')} in English, explained</span></a>
        </div>
        <section><h2>Books of hadith</h2><Covers>{shelf.hadith.map((b) => <a key={b.id} href={toBook(b.id)}><Cover ar={b.ar} /><span>{b.name}{b.v && <span className="small muted">In Arabic</span>}</span></a>)}</Covers></section>
        <section><h2>Tafsir</h2><Covers>{shelf.tafsir.map((t) => <a key={t.id} href={`#/tafsir/${verseRef(s.readAt).replace(':', '/')}`} onClick={() => save({ tafsir: t.id })}><Cover ar={t.ar} /><span>{t.name}<span className="small muted">{t.lang === 'en' ? 'English' : t.note}</span></span></a>)}</Covers></section>
      </>}
    </div>
  );
}
function Field({ q, onQ, hint, onEnter }: { q: string; onQ: (q: string) => void; hint: string; onEnter?: () => void }) {
  return <label className="search"><span className="sr">Search</span><Search /><input className="field" type="search" dir="auto" placeholder={hint} enterKeyHint="search" value={q} onChange={(e) => onQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); onEnter?.(); } }} /></label>;
}

// --- searching
interface Hit { key: string; /** A page of the app, or of sunnah.com. */ href: string; name: string; under?: string; line?: ReactNode; /** The words stand there in this order. */ whole?: boolean }
const MOST = 60;
/** A few words around the place where the words stand together, or else around the longest of them. */
function around(t: string, ws: string[], like: (x: string) => string): { line: ReactNode; whole: boolean } {
  const words = t.split(/\s+/), l = words.map(like), one = [...ws].sort((a, b) => b.length - a.length)[0];
  const run = l.findIndex((_, i) => ws.every((x, k) => l[i + k]?.includes(x))), hit = run >= 0 ? run : l.findIndex((w) => w.includes(one)), from = Math.max(0, hit - 6);
  const lit = (i: number) => (run >= 0 ? i >= run && i < run + ws.length : ws.some((x) => x.length > 2 && l[i].includes(x)));
  return { whole: run >= 0, line: <>{from > 0 && '… '}{words.slice(from, from + 18).map((w, i) => (lit(from + i) ? <b key={i}>{w} </b> : `${w} `))}{from + 18 < words.length && '…'}</> };
}
function Results({ q, shelf, only }: { q: string; shelf: Shelf | null; only?: Full }) {
  const here = useHere(HADITH), away = only || !shelf ? [] : shelf.hadith.filter((b) => !b.v && !here.includes(b.id)), [coming, setComing] = useState(''), alive = useRef(true), have = here.join(' ');
  const [hits, setHits] = useState<Hit[]>([]), [state, setState] = useState<'busy' | 'done' | 'failed'>('busy'), [far, setFar] = useState(0);
  useEffect(() => { searching(true); alive.current = true; return () => { searching(false); alive.current = false; }; }, []);
  const bringAll = async () => { for (const b of away) { if (!alive.current) return; setComing(b.name); try { await get(b.id); } catch { break; } } if (alive.current) setComing(''); };
  useEffect(() => {
    if (!shelf) return;
    let on = true;
    setState('busy');
    const add = (h: Hit[]) => { if (on && h.length) setHits((l) => [...l, ...h.filter((x) => !l.some((y) => y.key === x.key))].slice(0, MOST)); }, n = { hits: 0 };
    const by = cited(only ? `${only.id} ${q}` : q), of = by && shelf.hadith.find((x) => x.id === by.book), there = (href: string, name: string) => add([{ key: 'at', href, name, under: 'On sunnah.com' }]);
    const inArabic = isArabic(q), ws = (inArabic ? bare(q) : latin(q)).split(/\s+/).filter((w) => w.length > 1);
    const run = async () => {
      if (of && by) { const b = await bookOf(of, true), c = b && await chapterWith(b.chapters, by.n, (id) => chapterIn(b, id)); if (c) add([{ key: 'at', href: toBook(b.id, c.id, by.n), name: `${b.name} ${by.n}`, under: c.en }]); else if (b && rowsOf(b).some((x) => 'a' in x && x.a <= parseInt(by.n) && parseInt(by.n) <= x.b)) there(`https://sunnah.com/adab:${by.n}`, `${b.name} ${by.n}`); return; }
      if (!ws.length) return;
      const books = only ? [only] : (await Promise.all(shelf.hadith.map((b) => bookOf(b)))).filter((b) => !!b);
      /** Looks through the texts of the books, four chapters at a time. */
      const through = async (begin: number) => {
        const all = books.flatMap((x) => (x.v && !inArabic ? [] : x.chapters.map((ch) => ({ x, ch })))), total = all.length; let done = 0;
        const one = async () => { for (let job = all.shift(); job && on && n.hits < MOST; job = all.shift()) {
          const { x, ch } = job, found = (await foldedOf(x, ch.id, inArabic)).flatMap((t, i) => (ws.every((w) => t.includes(w)) ? [i] : [])), l = found.length ? await chapterIn(x, ch.id) : [];
          const got = found.map((i): Hit => { const h = l[i]; return { key: `${x.id}/${ch.id}/${i}`, href: toBook(x.id, ch.id, h.n), name: `${x.name} ${h.n}`, under: ch.en, ...(inArabic ? around(arabicOf(h), ws, bare) : around(h.e ?? '', ws, latin)) }; });
          n.hits += got.length; add(got); if (on) setFar(begin + ((1 - begin) * ++done) / total);
        } };
        await Promise.all([one(), one(), one(), one()]);
      };
      if (inArabic) return through(0);
      if (only) { add(only.chapters.filter((x) => ws.every((w) => latin(x.en).includes(w))).map((x) => ({ key: `c${x.id}`, href: toBook(only.id, x.id), name: x.en }))); return through(0); }
      const { ids, titles } = await pack<Topics>('topics', 'list', shelf.topics.v), files = Math.ceil(ids.length / shelf.topics.each);
      const row = (k: number, more: Partial<Hit> = { whole: true }): Hit => ({ key: `e${ids[k]}`, href: `#/library/${ids[k]}`, name: titles[k], ...more });
      const first = titles.flatMap((t, k) => (ws.every((w) => latin(t).includes(w)) ? [row(k)] : []));
      n.hits = first.length; add(first);
      add(books.flatMap((x) => x.chapters.filter((ch) => ws.every((w) => latin(ch.en).includes(w))).slice(0, 2).map((ch) => ({ key: `${x.id}/${ch.id}`, href: toBook(x.id, ch.id), name: ch.en, under: x.name }))).slice(0, 8));
      for (let k = 0; k < files && on && n.hits < MOST; k += 4) {
        await Promise.all([0, 1, 2, 3].filter((d) => k + d < files).map(async (d) => {
          const l = await pack<Entry[]>('topics', k + d, shelf.topics.v), got = l.flatMap((e, i) => (ws.every((w) => latin(e.en).includes(w)) ? [row((k + d) * shelf.topics.each + i, around(e.en, ws, latin))] : []));
          n.hits += got.length; add(got);
        }));
        if (on) setFar(0.3 * Math.min(1, (k + 4) / files));
      }
      await through(0.3);
    };
    const wait = setTimeout(() => void run().then(() => on && setState('done'), () => on && setState('failed')), 260);
    return () => { on = false; clearTimeout(wait); };
  }, [q, shelf, only, have]);
  return (
    <section className="results" aria-busy={state === 'busy'}>
      <div className="meter thin" style={{ opacity: state === 'busy' ? 1 : 0 }}><i style={{ width: `${100 * far}%` }} /></div>
      <div className="list">{[...hits.filter((h) => h.whole || !h.line), ...hits.filter((h) => !h.whole && h.line)].map((h) => <a key={h.key} className="item" href={h.href} {...(h.href.startsWith('#') ? {} : { target: '_blank', rel: 'noreferrer' })}><span className="grow">{h.name}{h.under && <span className="small muted"> {h.under}</span>}{h.line && <span className={isArabic(q) ? 'line ar sole' : 'line small muted'}>{h.line}</span>}</span>{h.href.startsWith('#') ? <ChevronRight /> : <ExternalLink />}</a>)}</div>
      {state === 'done' && !hits.length && <div className="empty"><p>Nothing found</p></div>}
      {state === 'failed' && <div className="empty" role="alert"><p>The search could not load every book</p></div>}
      {state !== 'busy' && away.length > 0 && !cited(q) && <button className="btn wide" disabled={!!coming} onClick={() => void bringAll()}>{coming ? `Loading ${coming} …` : <>Look in {away.length} more {away.length === 1 ? 'book' : 'books'}<span className="faint num">{mb(away.reduce((n, b) => n + b.size, 0))}</span></>}</button>}
    </section>
  );
}

// --- a book
export function BookPage({ id }: { id: string }) {
  const shelf = useShelf(), s = useSettings(), plain = shelf?.hadith.find((x) => x.id === id), { book: b, state } = useBook(plain, true), [q, setQ] = useState(''), text = q.trim();
  if (shelf && !plain) return <Lost />;
  const now = Number((s.books[id] ?? '').split('/')[0] || NaN), x = b?.chapters.reduce((a, c) => a + c.x, 0) ?? 0;
  return (
    <div className="page wide list-page">
      <Bar back={<Back to="#/library" />} title={plain?.name} />
      {!plain ? <Coming /> : !b ? <><header className="book-head"><Cover ar={plain.ar} /><div className="stack tight">{plain.by && <p>{plain.by}</p>}</div></header><Bringing state={state} size={plain.size} /></> : <>
        <header className="book-head"><Cover ar={b.ar} /><div className="stack tight">
          {b.by && <p>{b.by}</p>}
          <p className="small muted num">{b.chapters.reduce((a, c) => a + c.n, 0).toLocaleString('en')} {b.v ? 'hadiths and sayings' : 'hadiths'}{x > 0 && <>, {x.toLocaleString('en')} explained</>}</p>
          {b.v && <Away className="small" href={`https://sunnah.com/${b.at}`}>In English on sunnah.com</Away>}
          {(id === 'bukhari' || id === 'muslim') && <p className="small muted">Only what its author judged ṣaḥīḥ</p>}
        </div></header>
        <Field q={q} onQ={setQ} hint="Number, chapter or words" />
        {text ? <Results key={text} q={text} shelf={shelf} only={b} /> : <div className="surahs">{rowsOf(b).map((c, k) => ('a' in c
          ? <Away key={c.from} className="surah" href={`https://sunnah.com/adab/${c.from}`}><span className="no num">{c.from}{c.to > c.from && `–${c.to}`}</span><span className="mid"><span className="muted">On sunnah.com</span></span><span className="at num">{c.a}–{c.b}</span></Away>
          : <a key={c.id} className="surah" href={toBook(b.id, c.id)} aria-current={c.id === now ? 'true' : undefined}><span className="no num">{id === 'adab' ? c.id : k + 1}</span><span className="mid"><b>{c.en}</b><span className="ar sole">{c.ar}</span></span><span className="at num">{c.from}{c.to !== c.from && `–${c.to}`}</span></a>
        ))}</div>}
      </>}
    </div>
  );
}
const Lost = () => <div className="page"><Bar back={<Back to="#/library" />} /><div className="empty"><p>This page does not exist</p><a className="btn" href="#/library">Library</a></div></div>;

// --- a chapter
/** What the scholars said about a hadith, in a word. */
export function judged(t: Text): { say: string; kind: 'sound' | 'weak' | 'split' } | null {
  if (!t.g?.length) return null;
  const isWeak = (v: string) => /ḍaʿīf|munkar|shādhdh|mawḍūʿ|bāṭil/i.test(v), weak = t.g.filter((x) => isWeak(x[1])).length;
  if (weak && weak < t.g.length) return { say: 'Judged differently', kind: 'split' };
  const n = new Map<string, number>(); for (const [, v] of t.g) { const k = v.split(/[:(]/)[0].trim(); n.set(k, (n.get(k) ?? 0) + 1); }
  return { say: [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0], kind: weak ? 'weak' : 'sound' };
}
export function ChapterPage({ book, chapter, n }: { book: string; chapter: number; n: string }) {
  const shelf = useShelf(), plain = shelf?.hadith.find((x) => x.id === book), { book: b, state } = useBook(plain, true), k = b?.chapters.findIndex((x) => x.id === chapter) ?? -1, c = b?.chapters[k], next = b?.chapters[k + 1];
  const data = useChapter(b, chapter), topics = usePack<Topics>(c?.x ? 'topics' : null, 'list', shelf?.topics.v).data;
  const { inEnglish } = useSettings(), [open, setOpen] = useState<Text | null>(null), box = useRef<HTMLDivElement>(null), led = useLed(`chapter/${book}/${chapter}`), at = useRef(n);
  // A link leads to one hadith of the chapter.
  useLayoutEffect(() => {
    if (!data || !n) return;
    const i = data.findIndex((t) => holds(t, n)), el = box.current?.querySelector<HTMLElement>(`[data-i="${i}"]`);
    if (!el) return;
    // What stands above is measured only when it comes into view, so the place is set until it stays.
    let turns = 0, frame = 0;
    const set = () => { el.scrollIntoView({ block: 'start' }); if (++turns < 20) frame = requestAnimationFrame(set); };
    set();
    el.classList.add('led-to');
    const t = setTimeout(() => el.classList.remove('led-to'), 1800);
    return () => { cancelAnimationFrame(frame); clearTimeout(t); };
  }, [data, n, led]);
  // The place is remembered: the hadith at the top of the screen.
  useEffect(() => {
    const s = box.current?.closest('.screen');
    if (!s || !data || !b) return;
    let t = 0;
    const note = () => { t = 0; const r = s.getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + 150)?.closest<HTMLElement>('[data-i]'), x = el && data[Number(el.dataset.i)]?.n.split(/[–,]/)[0]; if (x !== undefined && x !== null) at.current = x; keepPlace(); };
    const keepPlace = () => { const v = `${chapter}/${at.current}`, now = getSettings(); if (now.book !== book || now.books[book] !== v) save({ book, books: { ...now.books, [book]: v } }); };
    const moved = () => { if (!t) t = window.setTimeout(note, 500); };
    keepPlace();
    s.addEventListener('scroll', moved, { passive: true });
    return () => { clearTimeout(t); s.removeEventListener('scroll', moved); };
  }, [data, b, book, chapter]);
  if (shelf && (!plain || (b && !c))) return <Lost />;
  return (
    <div className="page reading" ref={box}>
      <Bar back={<Back to={toBook(book)} />} title={c?.en}>{data?.some((t) => t.e) && <button className="btn icon quiet" aria-pressed={inEnglish} aria-label="English" onClick={() => save({ inEnglish: !inEnglish })}><Languages /></button>}</Bar>
      {c && b && <header className="chapter-head"><span className="ar sole">{c.ar}</span><span className="small muted">{b.name}</span></header>}
      {!data ? (plain && !b ? <Bringing state={state} size={plain.size} /> : <Coming />) : data.map((t, i) => {
        const v = judged(t);
        return (
          <article key={i} className={/["«“]/.test(t.t) ? 'hadith' : 'hadith whole-ink'} data-i={i}>
            {t.h && <h2 className="bab" lang="ar" dir="rtl">{t.h}</h2>}
            <header><b className="num">{t.n || '·'}</b>{v && <button className={`verdict-of ${v.kind}`} onClick={() => setOpen(t)}>{v.say}</button>}<button className="btn icon quiet" aria-label={`More about ${t.n || 'this text'}`} onClick={() => setOpen(t)}><Ellipsis /></button></header>
            {t.t && <Prose t={t.t} ar />}
            {inEnglish && t.e && <div className="prose in-latin"><Prose t={t.e} /></div>}
            {topics && t.x && <a className="in-english" href={`#/library/${t.x[0]}`}><span><span className="small muted">Explained</span><br />{titleOf(topics, t.x[0])}</span><ChevronRight /></a>}
          </article>
        );
      })}
      {next && data && <a className="btn wide" href={toBook(book, next.id)}>{next.en}<ArrowRight /></a>}
      {b && c && <Details t={open} onClose={() => setOpen(null)} b={b} c={c.id} topics={topics} />}
    </div>
  );
}
const titleOf = (topics: Topics, id: number) => topics.titles[topics.ids.indexOf(id)] ?? 'This hadith';
function Details({ t, onClose, b, c, topics }: { t: Text | null; onClose: () => void; b: Full; c: number; topics: Topics | null }) {
  const [copied, setCopied] = useState(false), name = `${b.name}${t?.n ? ` ${t.n}` : ''}`;
  useEffect(() => { if (t) setCopied(false); }, [t]);
  return (
    <Sheet open={!!t} onClose={onClose} label={name} foot={t && <div className="row"><button className="btn" onClick={() => void navigator.clipboard.writeText(`${[t.t, t.e].filter(Boolean).join('\n\n')}\n\n${name}\n${source(b, c, t.n)}`).then(() => setCopied(true), () => {})}><Copy />{copied ? 'Copied' : 'Copy'}</button><a className="btn" href={source(b, c, t.n)} target="_blank" rel="noopener"><ExternalLink />{b.v ? 'Wikisource' : 'sunnah.com'}</a></div>}>
      {t && <>
        {t.g && <div className="list">{t.g.map(([who, v]) => <div key={who} className="item"><span className="grow">{b.graders[who]}</span><span className="muted">{v}</span></div>)}</div>}
        {topics && t.x && <div className="stack tight"><h3>Explained</h3><div className="list">{t.x.map((e) => <a key={e} className="item" href={`#/library/${e}`}><span className="grow">{titleOf(topics, e)}</span><ChevronRight /></a>)}</div></div>}
        {!t.g && !t.x && <p className="muted">{b.id === 'bukhari' || b.id === 'muslim' ? 'Only what its author judged ṣaḥīḥ is in this book.' : 'No verdict on this one here.'}</p>}
      </>}
    </Sheet>
  );
}

// --- hadiths in English: the Forty, and by topic
export function Forty() {
  const shelf = useShelf(), { data, again } = useTopics(shelf);
  return (
    <div className="page list-page">
      <Bar back={<Back to="#/library" />} title="The Forty of an-Nawawī" />
      {!data ? <Coming again={again} /> : <div className="list">{data.forty.map((e, k) => <a key={k} className="item" href={`#/library/forty/${k + 1}`}><span className="no num">{k + 1}</span><span className="grow">{data.titles[e]}</span><ChevronRight /></a>)}</div>}
    </div>
  );
}
export function TopicPage({ id }: { id: number }) {
  const shelf = useShelf(), { data, again } = useTopics(shelf), here = data?.topics.find((t) => t[0] === id), up = here?.[2] ? `#/library/topics/${here[2]}` : id ? '#/library/topics' : '#/library';
  const count = useMemo(() => {
    const all = new Map<number, Set<number>>(), of = (t: number): Set<number> => { let s = all.get(t); if (!s) { s = new Set(data!.topics.find((x) => x[0] === t)![3]); all.set(t, s); for (const x of data!.topics) if (x[2] === t) of(x[0]).forEach((e) => s!.add(e)); } return s; };
    if (data) for (const t of data.topics) of(t[0]);
    return all;
  }, [data]);
  if (data && id && !here) return <Lost />;
  return (
    <div className="page list-page">
      <Bar back={<Back to={up} />} title={here?.[1] ?? 'Hadiths by topic'} />
      {!data ? <Coming again={again} /> : <>
        <div className="list">{data.topics.filter((t) => t[2] === id && count.get(t[0])!.size > 0).map((t) => <a key={t[0]} className="item" href={`#/library/topics/${t[0]}`}><span className="grow">{t[1]}</span><span className="small muted num">{count.get(t[0])!.size.toLocaleString('en')}</span><ChevronRight /></a>)}</div>
        {here && here[3].length > 0 && <div className="list entries">{here[3].map((e) => <a key={e} className="item" href={`#/library/topics/${id}/${data.ids[e]}`}><span className="grow">{data.titles[e]}</span><ChevronRight /></a>)}</div>}
      </>}
    </div>
  );
}
/** One hadith in English, explained. In the Forty and in a topic it leads on to the next one. */
export function EntryPage({ id = 0, forty = 0, topic = 0 }: { id?: number; forty?: number; topic?: number }) {
  const shelf = useShelf(), { data: list, again: a1 } = useTopics(shelf), box = useRef<HTMLDivElement>(null);
  const at = !list ? -1 : forty ? list.forty[forty - 1] ?? -1 : list.ids.indexOf(id), t = shelf?.topics;
  const { data, again: a2 } = usePack<Entry[]>(t && at >= 0 ? 'topics' : null, t ? Math.floor(at / t.each) : 0, t?.v), e = t && at >= 0 ? data?.[at % t.each] : undefined;
  const all = !list ? [] : forty ? list.forty : topic ? list.topics.find((x) => x[0] === topic)?.[3] ?? [] : [], k = forty ? forty - 1 : all.indexOf(at);
  const to = (d: number) => (all[k + d] === undefined ? null : forty ? `#/library/forty/${forty + d}` : `#/library/topics/${topic}/${list!.ids[all[k + d]]}`), before = to(-1), next = to(1);
  const key = `${forty}/${topic}/${id}`, was = useRef(key);
  useLayoutEffect(() => { if (was.current !== key) { was.current = key; toTop(box.current); } }, [key]);
  if (list && at < 0) return <Lost />;
  return (
    <div className="page reading entry" ref={box}>
      <Bar back={<Back to={forty ? '#/library/forty' : topic ? `#/library/topics/${topic}` : '#/library'} />} title={forty ? `The Forty, ${forty}` : 'Hadith'} />
      {!e || !shelf ? <Coming again={a1 ?? a2} /> : (
        <article className="turn stack loose" key={key}>
          <h1>{e.t}</h1>
          <div className="stack">
            <div className="prose"><Prose t={e.en} /></div>
            <Prose t={e.ar} ar />
            <p className="small muted">{e.g}{e.by && `, ${e.by.replace(/^[A-Z](?=[a-z]+ )/, (x) => x.toLowerCase())}`}</p>
          </div>
          {e.ex && <section className="stack tight"><h2>What it means</h2><div className="prose"><Prose t={e.ex} /></div></section>}
          {e.l.length > 0 && <section className="stack tight"><h2>What it teaches</h2><ul className="prose">{e.l.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
          {e.at.length > 0 && <section className="stack tight"><h2>In the books</h2><div className="row wrap" style={{ gap: 8 }}>{e.at.map(([b, c, n]) => <a key={`${b}${n}`} className="passage" href={toBook(b, c, n)}>{shelf.hadith.find((x) => x.id === b)!.name} {n}</a>)}</div></section>}
          <p className="small muted">From <a href={`${shelf.topics.url}/en/browse/hadith/${e.id}`} target="_blank" rel="noopener">{shelf.topics.from}</a></p>
        </article>
      )}
      {(before || next) && <div className="foot-bar">{before ? <a className="btn icon" style={{ height: 52, width: 52 }} href={before} data-step="" aria-label="The one before"><ArrowLeft /></a> : null}{next && <a className="btn main wide" href={next} data-step="">Next<ArrowRight /></a>}</div>}
    </div>
  );
}
