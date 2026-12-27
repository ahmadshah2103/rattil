// What is known by heart, in three views: what is to be done today, what is known and how often it was gone over, and where the memory fails.
// A surah has a page of its own, verse by verse. How something was pronounced has no place here: that stands under Progress.
import { useMemo, useState } from 'react';
import { BookOpen, Check, ChevronRight, EyeOff, Shuffle } from 'lucide-react';
import { Around } from '../ui/around.tsx';
import { Bar, Back } from '../ui/bar.tsx';
import { Quoted, Seg, Switch, useQuran } from '../ui/bits.tsx';
import { onDay } from '../ui/khatmah.tsx';
import { useDay } from '../ui/now.ts';
import { Sheet } from '../ui/sheet.tsx';
import { toHeart, toVerse } from '../lib/to.ts';
import { beginRound, due, knownOf, nextDue, pageDue, pageStage, stage, sums, tell, trial, untell, upNext, useHifz, type PageStage, type Stage } from '../lib/hifz.ts';
import { LAPSES, useRecall, type Lapse, type Recall, type Slip } from '../lib/lapses.ts';
import { letterOf } from '../lib/letters.ts';
import { go } from '../lib/nav.ts';
import { PAGES } from '../lib/print.ts';
import { firstOf, juzOf, nameOf, place, Q, ref, startOf, title, VERSES, wordsOf } from '../lib/quran.ts';
import { dayOf, useAttempts, useSettings } from '../lib/store.ts';
import { when } from '../lib/when.ts';

const FEW = 4;
const NAMES: Record<Exclude<PageStage, 'none'>, string> = { memorized: 'Memorized', recalled: 'Recalled', begun: 'Begun', told: 'Not yet recited' };
const across = (from: number, to: number) => (to > from ? `${nameOf(from)} ${ref(from)}\u2060–\u2060${ref(to).split(':')[1]}` : `${nameOf(from)} ${ref(from)}`);
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
const versesOf = (s: number) => range(startOf[s - 1], startOf[s - 1] + Q.surahs[s - 1].ayahs);
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
type View = 'today' | 'mine' | 'slips';

export function Hifz() {
  const known = useHifz(), day = useDay(), attempts = useAttempts(), recall = useRecall(`${known} ${attempts.length}`), [view, setView] = useState<View>('today'), [some, setSome] = useState(false);
  const sum = useMemo(sums, [known]), can = sum.told.verses + sum.recalled.verses + sum.memorized.verses > 0, any = can || sum.learning.verses > 0;
  const test = () => { beginRound('test'); const v = trial(); if (v !== null) go(toHeart(v)); };
  return (
    <div className="page wide hifz">
      <header className="head"><h1>Memorize</h1>{can && <button className="btn" onClick={test}><Shuffle />Test me</button>}</header>
      {any ? <>
        <Seg label="View" value={view} onChange={setView} options={[{ id: 'today', name: 'Today' }, { id: 'mine', name: 'My verses' }, { id: 'slips', name: 'Mistakes' }]} />
        {view === 'today' ? <Now known={known} day={day} /> : view === 'mine' ? <Mine known={known} day={day} recall={recall} onSome={() => setSome(true)} /> : <Slips recall={recall} />}
      </> : <div className="empty"><EyeOff /><p>What you recite from memory is kept here</p><a className="btn main" href={toHeart(firstOf(PAGES))}>Recite from memory</a><button className="btn" onClick={() => setSome(true)}>I know some already</button></div>}
      <Sheet open={some} onClose={() => setSome(false)} label="I know" beside><Known /></Sheet>
    </div>
  );
}

// --- today
function Now({ known, day }: { known: number; day: number }) {
  const list = useMemo(() => due(), [known, day]), later = useMemo(() => nextDue(), [known, day]), next = useMemo(upNext, [known]), quran = useQuran(), [all, setAll] = useState(false);
  return (
    <div className="today">
      <section className="stack">
        <h2>Go over</h2>
        {list.length > 0 && <div className="list">{list.slice(0, all ? undefined : FEW).map((x) => <a key={x.from} className="item" href={toHeart(x.from)} onClick={() => beginRound('due')}><EyeOff className="lead-i" /><span className="grow num">{across(x.from, x.to)}</span><span className="small muted num">{x.words} words</span><ChevronRight /></a>)}</div>}
        {!list.length && <p className="muted num row"><Check size={18} />{later ? `Nothing until ${onDay(later)}` : 'Nothing to go over'}</p>}
        {list.length > FEW && !all && <button className="btn quiet num" onClick={() => setAll(true)}>{list.length - FEW} more</button>}
      </section>
      {next !== null && <section className="stack">
        <h2>Learn next</h2>
        <div className="carry">
          <h3 className="num">{title(next)}</h3>
          <p className="ar">{quran.words(wordsOf(next).slice(0, 7))}{wordsOf(next).length > 7 ? ' …' : ''}</p>
          <div className="row wrap"><a className="btn main" href={toVerse(next)}><BookOpen />Read</a><a className="btn" href={toHeart(next)}><EyeOff />Recite</a></div>
        </div>
      </section>}
    </div>
  );
}

// --- what is known
const ORDER = ['memorized', 'recalled', 'learning', 'told'] as const;
/** How much of a stretch has come how far. */
function Share({ verses }: { verses: number[] }) {
  const n = new Map<Stage, number>();
  for (const v of verses) { const x = stage(v); n.set(x, (n.get(x) ?? 0) + 1); }
  return <span className="share" aria-hidden="true">{ORDER.map((x) => n.get(x) && <i key={x} className={`cell ${x === 'learning' ? 'begun' : x}`} style={{ width: `${(100 * n.get(x)!) / verses.length}%` }} />)}</span>;
}
function Mine({ known, day, recall, onSome }: { known: number; day: number; recall: Recall | null; onSome: () => void }) {
  const { edition } = useSettings(), [juz, setJuz] = useState(0);
  const pages = useMemo(() => Array.from({ length: PAGES }, (_, k) => ({ p: k + 1, juz: juzOf(firstOf(k + 1)), is: pageStage(k + 1), due: pageDue(k + 1) })), [known, day, edition]);
  const count = useMemo(() => { const n: Record<PageStage, number> = { none: 0, begun: 0, told: 0, recalled: 0, memorized: 0 }; for (const x of pages) n[x.is]++; return n; }, [pages]);
  const surahs = useMemo(() => Q.surahs.map((x, k) => ({ s: k + 1, name: x.name, verses: versesOf(k + 1) })).map((x) => ({ ...x, n: x.verses.filter((v) => stage(v) !== 'none').length })).filter((x) => x.n), [known]);
  return (
    <div className="today">
      <section className="stack">
        <div className="row between"><h2>Surahs</h2><button className="btn quiet" onClick={onSome}>I know some</button></div>
        <div className="list">{surahs.map((x) => {
          const p = recall?.across(x.verses[0], x.verses.at(-1)!);
          return (
            <a key={x.s} className="item surah-known" href={`#/hifz/${x.s}`}>
              <span className="grow stack tight"><span className="row between"><b className="mid">{x.name}</b><span className="small muted num">{x.n === x.verses.length ? `${x.n} verses` : `${x.n} of ${x.verses.length}`}</span></span><Share verses={x.verses} />{p && p.verses > 0 && <span className="small muted num">On {p.days} {p.days === 1 ? 'day' : 'days'}, last {when(p.last)}</span>}</span><ChevronRight />
            </a>
          );
        })}</div>
      </section>
      <section className="stack">
        <h2>The mushaf</h2>
        <ul className="hues small">{(['memorized', 'recalled', 'begun', 'told'] as const).filter((x) => count[x] || x !== 'told').map((x) => <li key={x}><i className={`cell ${x}`} />{NAMES[x]}<span className="muted num">{count[x]}</span></li>)}{pages.some((x) => x.due) && <li><i className="cell due" />Today</li>}</ul>
        <div className="juzes" aria-label={`${count.memorized} pages memorized, ${count.recalled} recalled, ${count.begun} begun`}>{range(1, 31).map((j) => {
          const mine = pages.filter((x) => x.juz === j), n = mine.filter((x) => x.is === 'memorized').length;
          return <button key={j} onClick={() => setJuz(j)} aria-label={`Juz ${j}: ${n} of ${mine.length} pages memorized`}><span className="num small muted">{j}</span><span className="cells">{mine.map((x) => <i key={x.p} className={`cell ${x.is}${x.due ? ' due' : ''}`} />)}</span></button>;
        })}</div>
      </section>
      <Sheet open={juz > 0} onClose={() => setJuz(0)} label={`Juz ${juz || ''}`} of={juz} beside>
        {juz > 0 && <JuzPages j={juz} pages={pages.filter((x) => x.juz === juz)} />}
      </Sheet>
    </div>
  );
}
const STAGES: Record<Exclude<Stage, 'none'>, string> = { memorized: 'Memorized', recalled: 'Recalled', learning: 'Learning', told: 'Not yet recited' };
/** A surah, verse by verse: how far each has come, how often it was recited, when it comes back, and its words that go wrong. */
export function HifzSurah({ s }: { s: number }) {
  const known = useHifz(), attempts = useAttempts(), recall = useRecall(`${known} ${attempts.length}`), quran = useQuran(), today = dayOf(useDay()), all = versesOf(s), name = Q.surahs[s - 1].name;
  /** Those that are known, one by one, and what lies between them. */
  const rows = useMemo(() => { const out: { v: number; to: number; known: boolean }[] = []; for (const v of all) { const k = stage(v) !== 'none', last = out.at(-1); if (!k && last && !last.known) last.to = v; else out.push({ v, to: v, known: k }); } return out; }, [known, s]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = recall?.across(all[0], all.at(-1)!);
  return (
    <div className="page hifz">
      <Bar back={<Back to="#/hifz" />} title={name}><a className="btn" href={toHeart(all[0])}><EyeOff />Recite</a></Bar>
      <Share verses={all} />
      {p && p.verses > 0 && <p className="muted num">Recited on {p.days} {p.days === 1 ? 'day' : 'days'}, last {when(p.last)}</p>}
      <div className="list verses-known">{rows.map((x) => {
        const a = place(x.v).a;
        if (!x.known) return <a key={x.v} className="item none" href={toVerse(x.v)}><i className="cell" /><span className="grow muted num">{x.to > x.v ? `${a}–${place(x.to).a}` : a}</span><BookOpen /></a>;
        const k = knownOf(x.v)!, is = stage(x.v) as Exclude<Stage, 'none'>, r = recall?.verses.get(x.v), slips = recall?.weakIn(x.v) ?? [], ws = wordsOf(x.v);
        return (
          <a key={x.v} className="item" href={toHeart(x.v)}>
            <i className={`cell ${is === 'learning' ? 'begun' : is}`} title={STAGES[is]} /><span className="num no-of">{a}</span>
            <span className="grow"><span className="ar" dir="rtl">{quran.words(ws.slice(0, 14))}</span>
              <span className="small muted num">{r ? `Recited ${times(r.times)}${r.clean < r.times ? `, ${r.clean} right` : ''}. ` : ''}{k.due <= today ? 'Today' : `Next ${onDay(k.due)}`}{slips.length > 0 && <>, <span className="bad">{slips.length} {slips.length === 1 ? 'word' : 'words'}</span></>}</span></span>
          </a>
        );
      })}</div>
      <Row name={`I know ${name}`} verses={all} />
    </div>
  );
}

// --- where the memory fails
/** So many verses are shown at first. */
const SOME = 12;
function Slips({ recall }: { recall: Recall | null }) {
  const [only, setOnly] = useState<Lapse | 'all'>('all'), [most, setMost] = useState(SOME), weak = useMemo(() => recall?.weak(), [recall]);
  if (!weak) return null;
  const has = (x: Slip, l: Lapse) => x.log.some((y) => y.is === l), kinds = (Object.keys(LAPSES) as Lapse[]).map((l) => ({ l, n: weak.open.filter((x) => has(x, l)).length })).filter((x) => x.n), now = kinds.some((x) => x.l === only) ? only : 'all';
  const by = new Map<number, Slip[]>();
  for (const x of weak.open) if (now === 'all' || has(x, now)) by.set(x.v, [...(by.get(x.v) ?? []), x]);
  const list = [...by], start = (v: number) => { const vs = list.map((x) => x[0]), k = vs.indexOf(v); beginRound('weak', [...vs.slice(k + 1), ...vs.slice(0, k)]); };
  if (!weak.open.length) return <div className="empty"><Check /><p>{weak.over ? `No mistakes left. ${weak.over} overcome.` : 'No mistakes yet'}</p></div>;
  return (
    <div className="stack slips">
      <div className="picks" role="group" aria-label="Kind of mistake">{[{ l: 'all' as const, n: weak.open.length }, ...kinds].map((x) => <button key={x.l} aria-pressed={now === x.l} onClick={() => setOnly(x.l)}>{x.l === 'all' ? 'All' : LAPSES[x.l]}<span className="num muted">{x.n}</span></button>)}</div>
      <div className="list">{list.slice(0, most).map(([v, xs]) => (
        <a key={v} className="item slip-item" href={toHeart(v)} onClick={() => start(v)}>
          <span className="small muted num">{title(v)}</span>
          <Around v={v} marks={new Map(xs.map((x) => [x.w, 'slip']))} />
          <span className="small muted num"><What xs={xs} /></span>
        </a>
      ))}</div>
      {list.length > most && <button className="btn quiet num" onClick={() => setMost(most + 20)}>{list.length - most} more</button>}
      {weak.over > 0 && <p className="small muted num row"><Check size={16} />{weak.over} overcome</p>}
    </div>
  );
}
/** What happened there, how often, and when last. */
function What({ xs }: { xs: Slip[] }) {
  const n = new Map<Lapse, number>(), last = Math.max(...xs.map((x) => x.log.at(-1)!.at)), heard = xs.find((x) => x.heard)?.heard, to = xs.find((x) => x.to !== undefined)?.to;
  // Several words that were left out together are one time, not many.
  for (const l of Object.keys(LAPSES) as Lapse[]) { const at = new Set(xs.flatMap((x) => x.log.filter((y) => y.is === l).map((y) => y.at))); if (at.size) n.set(l, at.size); }
  return <>{[...n].sort((a, b) => b[1] - a[1]).map(([l, k], i) => <span key={l}>{i > 0 && ', '}{i ? LAPSES[l].toLowerCase() : LAPSES[l]}{l === 'letter' && heard && letterOf(heard) && <> (<Quoted t={letterOf(heard)!.ar} />)</>}{l === 'mixed' && to !== undefined && ` with ${title(to)}`}{k > 1 && ` ${times(k)}`}</span>)}, {when(last)}</>;
}

/** The pages of a juz, large enough to press: each opens with its words hidden. */
function JuzPages({ j, pages }: { j: number; pages: { p: number; is: PageStage; due: boolean }[] }) {
  return (
    <>
      <div className="leaves num">{pages.map((x) => <a key={x.p} className={x.is} href={toHeart(firstOf(x.p))} aria-label={`Page ${x.p}${x.is === 'none' ? '' : `, ${NAMES[x.is].toLowerCase()}`}${x.due ? ', today' : ''}`}>{x.is !== 'none' && <i className={`cell ${x.is}${x.due ? ' due' : ''}`} />}{x.p}</a>)}</div>
      <Row name={`I know juz ${j}`} verses={range(Q.juz[j - 1], Q.juz[j] ?? VERSES)} />
    </>
  );
}
/** A part of the Quran that they know already, or not. What was recited here stays as it came out. */
function Row({ name, verses, note }: { name: string; verses: number[]; note?: string }) {
  const n = verses.filter((v) => stage(v) !== 'none').length, on = n === verses.length;
  return <div className="set know"><span className="grow">{name}{note && <span className="small muted"> {note}</span>}</span>{n > 0 && !on && <span className="small muted num">{n} of {verses.length}</span>}<Switch on={on} onChange={(x) => (x ? tell(verses) : untell(verses))} label={name} /></div>;
}
function Known() {
  const [by, setBy] = useState<'surah' | 'juz'>('surah');
  return (
    <div className="stack">
      <Seg label="Sort by" value={by} onChange={setBy} options={[{ id: 'surah', name: 'Surah' }, { id: 'juz', name: 'Juz' }]} />
      <div className="list rows">{by === 'surah' ? Q.surahs.map((x, k) => <Row key={k} name={`${k + 1}. ${x.name}`} verses={range(startOf[k], startOf[k] + x.ayahs)} />) : Q.juz.map((v, k) => <Row key={k} name={`Juz ${k + 1}`} note={nameOf(v)} verses={range(v, Q.juz[k + 1] ?? VERSES)} />)}</div>
    </div>
  );
}
