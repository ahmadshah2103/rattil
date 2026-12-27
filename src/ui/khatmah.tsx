// A khatmah in the mushaf: the ribbon on its page, what is left for today, and the sheet where the bookmark can be put elsewhere.
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Check, Minus, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { Seg } from './bits.tsx';
import { Sheet } from './sheet.tsx';
import { useDay } from './now.ts';
import { begin, lastDay, leftToday, pageAt, perDay, readTo, remove, set, takes, undo, type Goal, type Khatmah } from '../lib/khatmah.ts';
import { firstOf, juzOf, lastOf, VERSES } from '../lib/quran.ts';
import { PAGES } from '../lib/print.ts';
import { go } from '../lib/nav.ts';
import { dayOf } from '../lib/store.ts';

export const toKhatmah = (id: number, page = 0) => `#/khatmah/${id}${page ? `/${page}` : ''}`;
export const nameOfK = (k: Khatmah) => k.name || 'Khatmah';
export const pages = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`;
export const onDay = (t: number) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: Math.abs(t - Date.now()) > 300 * 86_400_000 ? 'numeric' : undefined }).format(t);
export const shareOf = (at: number) => at / VERSES;

/** The ribbon of a mushaf, as it hangs over the edge of a page. */
export const Ribbon = ({ open = false }: { open?: boolean }) => <svg className="ribbon" viewBox="0 0 12 20" aria-hidden="true"><path d="M1.5 1h9v17.2L6 14.4 1.5 18.2Z" fill={open ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>;

// --- reading
/** What there is to say while reading. `away`: the page that is open is not the one with the bookmark. `end`: the last page has been read. */
export type News = 'away' | 'moved' | 'today' | 'end' | 'done' | null;
const SHOWN = { away: 9000, moved: 6000, today: 5000 };
/**
 * Follows the reader through the pages [from, to] that are open. When these were in view long enough to be read and are turned, the bookmark goes on.
 * `off`: nobody is reading a khatmah now.
 */
export function useBookmark(k: Khatmah | undefined, from: number, to: number, off = false) {
  const id = off || !k ? 0 : k.id, at = k?.at ?? 0, done = !!k?.done, here = k ? pageAt(k) : 0, away = !!id && !done && (here < from || here > to);
  const seen = useRef(new Map<string, number>()), last = useRef({ id: 0, from: 0, to: 0 }), [news, setNews] = useState<News>(null), key = `${id}/${from}`;
  useEffect(() => {
    if (!id) return;
    let t = document.hidden ? 0 : Date.now();
    const m = seen.current, stop = () => { if (t) m.set(key, (m.get(key) ?? 0) + Date.now() - t); t = 0; }, f = () => { if (document.hidden) stop(); else t ||= Date.now(); };
    document.addEventListener('visibilitychange', f);
    // On the last page there is nothing to turn.
    const left = to === PAGES && !done && !away ? takes(at, VERSES) - (m.get(key) ?? 0) : 0, end = left ? setTimeout(() => setNews('end'), Math.max(400, left)) : 0;
    return () => { stop(); clearTimeout(end); document.removeEventListener('visibilitychange', f); };
  }, [id, key, to, at, done, away]);
  useEffect(() => { // after the time on the page before has been added up
    const was = last.current, m = seen.current;
    last.current = { id, from, to };
    if (!id || !k || was.id !== id || (from === was.from && to === was.to)) return;
    const next = firstOf(from), open = m.get(`${id}/${was.from}`) ?? 0;
    if (from === was.to + 1 && here >= was.from && here <= was.to && open >= takes(at, next)) {
      const before = leftToday(k).left;
      m.delete(`${id}/${was.from}`);
      readTo(id, next, 'read', open);
      const now = leftToday({ ...k, at: next }).left;
      setNews(before > 0 && !now ? 'today' : null);
    } else if (here < from || here > to) { if (here >= was.from && here <= was.to) setNews('away'); } else setNews(null);
  }, [id, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const ms = news && news in SHOWN ? SHOWN[news as keyof typeof SHOWN] : 0; if (!ms) return; const t = setTimeout(() => setNews(null), ms); return () => clearTimeout(t); }, [news]);
  /** The bookmark is put on the first page that is open. */
  const move = () => { readTo(id, firstOf(from), 'moved'); setNews('moved'); };
  const finish = () => { readTo(id, VERSES, 'read'); setNews('done'); };
  return { away, news: id ? news : null, move, finish, back: () => { undo(id); setNews(null); }, hush: () => setNews(null) };
}
export type Bookmark = ReturnType<typeof useBookmark>;

/** At the foot, for a moment. */
export function BookmarkNews({ k, b, onGo, page }: { k: Khatmah; b: Bookmark; onGo: (page: number) => void; /** The first one that is open. */ page: number }) {
  const { news } = b;
  if (news === 'away') return <div className="hint acts" role="status"><span className="num">Bookmark: page {pageAt(k)}</span><button onClick={() => { b.hush(); onGo(pageAt(k)); }}>Go back</button><button onClick={b.move}>Move it here</button></div>;
  if (news === 'moved') return <div className="hint acts" role="status"><span className="num">Bookmark on page {page}</span><button onClick={b.back}>Undo</button></div>;
  if (news === 'today') return <p className="hint" role="status">Today’s pages are read</p>;
  if (news === 'end') return <div className="hint acts" role="status"><span>The last page</span><button onClick={b.finish}><Check />Finish the khatmah</button></div>;
  if (news === 'done') return <div className="hint acts" role="status"><span>Khatmah finished</span><button onClick={b.back}>Undo</button><button onClick={() => { b.hush(); begin(k.name, 1, k.goal && 'pages' in k.goal ? k.goal : null); }}>Begin again</button></div>;
  return null;
}
/** In the header: what is left for today, or where the bookmark is. */
export function BookmarkChip({ k, away, onClick, open }: { k: Khatmah; away: boolean; onClick: () => void; open: boolean }) {
  useDay();
  const { left, of } = leftToday(k), text = k.done ? 'Finished' : away ? `Page ${pageAt(k)}` : of ? (left ? `${left} left` : 'Read today') : `${Math.floor(100 * shareOf(k.at))} %`;
  return <button className="btn quiet mine" onClick={onClick} aria-expanded={open} aria-label={`${text}: ${nameOfK(k)}`}>{of > 0 && !left && !away ? <Check /> : <Ribbon open={away} />}<span className="num">{text}</span></button>;
}

// --- the sheet
/** How far it has come, and what that means for the days ahead. */
export function Standing({ k }: { k: Khatmah }) {
  useDay();
  const { left, of } = leftToday(k), share = shareOf(k.at);
  return (
    <div className="stack tight standing">
      <div className="meter" role="progressbar" aria-label="Read" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(share * 100)}><i style={{ width: `${100 * share}%` }} /></div>
      <p className="row between small muted num"><span>{k.done ? `${onDay(k.id)} – ${onDay(k.done)}` : `Page ${pageAt(k)} of ${PAGES}`}</span>{!k.done && <span>{of ? (left ? `${of - left} of ${of} today` : 'Read today') : `Juz ${juzOf(k.at)}`}</span>}</p>
    </div>
  );
}
export function KhatmahSheet({ k, open, onClose, page, away, onGo, onMove, beside }: { k: Khatmah; open: boolean; onClose: () => void; page: number; away: boolean; onGo: (page: number) => void; onMove: () => void; beside?: boolean }) {
  const [edit, setEdit] = useState(false), last = k.log.at(-1);
  useEffect(() => { if (!open) setEdit(false); }, [open]);
  return (
    <Sheet open={open} onClose={onClose} beside={beside} label={nameOfK(k)} of={`${k.id} ${edit}`}>
      {edit ? <KhatmahForm k={k} onDone={(id) => { setEdit(false); if (!id) go(`#/mushaf/page/${page}`, 'step'); }} /> : <>
        <Standing k={k} />
        {k.goal && !k.done && <div className="set"><h3>Finished</h3><span className="muted num">{onDay(lastDay(k.goal, k.at))}</span></div>}
        {away && <div className="stack tight"><button className="btn main" onClick={() => onGo(pageAt(k))}>Go to page {pageAt(k)}<ArrowRight /></button><button className="btn" onClick={onMove}><Ribbon />Move the bookmark here</button></div>}
        <div className="list">
          {last && <button className="item" onClick={() => undo(k.id)}><Undo2 className="lead-i" /><span className="grow">Undo</span><span className="small muted num">page {pageAt({ ...k, at: last.from })}</span></button>}
          <button className="item" onClick={() => setEdit(true)}><Pencil className="lead-i" /><span className="grow">Name and goal</span></button>
          <a className="item" href="#/khatmah"><Ribbon /><span className="grow">All khatmahs</span></a>
          <a className="item" href={`#/mushaf/page/${page}`}><ArrowRight className="lead-i" /><span className="grow">Read without it</span></a>
        </div>
      </>}
    </Sheet>
  );
}

const DAY = 86_400_000, inDays = (n: number) => { const d = new Date(dayOf(Date.now())); d.setDate(d.getDate() + n - 1); return d.getTime(); };
const asDate = (t: number) => new Date(t).toLocaleDateString('sv'), fromDate = (x: string) => { const [y, m, d] = x.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
/** A number that can be typed, and changed by one. */
function Count({ value, onChange, min, max, label }: { value: number; onChange: (n: number) => void; min: number; max: number; label: string }) {
  const [text, setText] = useState(String(value)), put = (n: number) => { const x = Math.max(min, Math.min(max, n)); setText(String(x)); onChange(x); };
  return <div className="count-of num" role="group" aria-label={label}><button type="button" className="btn icon quiet" onClick={() => put(value - 1)} disabled={value <= min} aria-label="One less"><Minus /></button><input className="field" inputMode="numeric" value={text} aria-label={label} onFocus={(e) => e.target.select()} onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 3); setText(t); if (+t >= min && +t <= max) onChange(+t); }} onBlur={() => setText(String(value))} /><button type="button" className="btn icon quiet" onClick={() => put(value + 1)} disabled={value >= max} aria-label="One more"><Plus /></button></div>;
}
/** A new khatmah, or another name and goal for one. */
export function KhatmahForm({ k, onDone }: { k?: Khatmah; onDone: (id: number) => void }) {
  const [name, setName] = useState(k?.name ?? ''), [page, setPage] = useState(1), goal = k?.goal, id = useId(), [sure, setSure] = useState(false);
  const [by, setBy] = useState<'until' | 'pages' | 'none'>(goal ? ('pages' in goal ? 'pages' : 'until') : k ? 'none' : 'until');
  const [until, setUntil] = useState(goal && 'until' in goal && goal.until >= dayOf(Date.now()) ? goal.until : inDays(30)), [each, setEach] = useState(goal && 'pages' in goal ? goal.pages : 4);
  const at = k?.at ?? firstOf(page), want: Goal | null = by === 'none' ? null : by === 'pages' ? { pages: each } : { until }, n = perDay(want, at), end = want && lastDay(want, at), quick = !!end && Math.round((end - dayOf(Date.now())) / DAY) + 1 < 3 && (k ? k.at : page) < 3;
  const send = () => { if (k) { set(k.id, { name: name.trim(), goal: want }); onDone(k.id); } else onDone(begin(name, page, want).id); };
  return (
    <form className="stack khatmah-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <label className="stack tight" htmlFor={id}><h3>Name</h3><input id={id} className="field" value={name} maxLength={40} placeholder="Khatmah" autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
      {!k && <div className="set"><h3>Begin at page</h3><Count value={page} onChange={setPage} min={1} max={PAGES} label="Begin at page" /></div>}
      <div className="stack tight"><h3>Goal</h3><Seg label="Goal" value={by} onChange={setBy} options={[{ id: 'until', name: 'A day' }, { id: 'pages', name: 'Pages a day' }, { id: 'none', name: 'None' }]} /></div>
      {by === 'until' && <div className="row wrap" style={{ gap: 8 }}>{[7, 30].map((d) => <button type="button" key={d} className="btn" aria-pressed={until === inDays(d)} onClick={() => setUntil(inDays(d))}>{d} days</button>)}<input className="field day" type="date" aria-label="Finished on" min={asDate(Date.now())} value={asDate(until)} onChange={(e) => { if (e.target.value) setUntil(Math.max(dayOf(Date.now()), fromDate(e.target.value))); }} /></div>}
      {by === 'pages' && <div className="row wrap" style={{ gap: 8 }}><Count key="each" value={each} onChange={setEach} min={1} max={PAGES} label="Pages a day" /></div>}
      {want && <p className="muted num" role="status">{by === 'until' ? `${pages(n)} a day` : `Finished on ${onDay(end!)}`}</p>}
      {quick && <p className="small muted">The Prophet ﷺ said that whoever recites it in less than three days does not understand it. <a href="#/hadith/abudawud/6/1394">Abū Dāwūd 1394</a></p>}
      <div className="row between"><button className="btn main" type="submit">{k ? 'Save' : 'Begin'}</button>
        {k && (sure ? <span className="row" style={{ gap: 6 }}><button type="button" className="btn danger" onClick={() => { remove(k.id); onDone(0); }}>Delete it</button><button type="button" className="btn quiet" onClick={() => setSure(false)}>Keep</button></span> : <button type="button" className="btn icon quiet" onClick={() => setSure(true)} aria-label="Delete this khatmah"><Trash2 /></button>)}</div>
    </form>
  );
}
/** The first and the last verse of these pages, as one verse range. */
export const versesOn = (from: number, to: number) => [firstOf(from), lastOf(to)] as const;
