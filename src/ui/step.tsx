// What the steps of the Arabic course are made of: a line of words with their meanings, and the answers under the thumb.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Headphones, Plus, Square } from 'lucide-react';
import { Told } from './bits.tsx';
import { Under, type Col, type State } from './under.tsx';
import { nameOf, place, ref, wordsOf } from '../lib/quran.ts';
import { spokenOf } from '../lib/spoken.ts';
import type { Word } from '../lib/tajweed/text.ts';
import { play, playWord, stop, usePlayer } from '../lib/audio.ts';
import { getSettings, useSettings } from '../lib/store.ts';
import { bitsOf } from '../lib/arabic/form.ts';
import { dice, shuffle, type Item, type Unit } from '../lib/arabic/passage.ts';
import { answer, drop, keep, traceOf, useMemory, type Kept } from '../lib/arabic/memory.ts';
import { A, lettersOf, meant, partsOf, sense } from '../lib/arabic/word.ts';

/** A single word is said on its own, by a teacher. Several, or a word that he has not said, are heard from the reciter. */
export const hear = (x: { v: number; w: number; to?: number; word?: Word }) => {
  const one = (x.to ?? x.w) === x.w ? spokenOf(x.word ?? wordsOf(x.v)[x.w]) : null;
  if (one) return void playWord(one, x.v, x.w);
  if (x.v >= 0) void play({ reciter: getSettings().reciter, verse: x.v, from: x.w, to: x.to ?? x.w, rate: 1 });
};
export const lastOf = (v: number) => A.of[v].split(' ').length - 1;
/** Where a line stands: the name of its surah, or nothing for the words of the prayer. */
export const nameOfUnit = (u: { v: number }) => (u.v < 0 ? '' : `${nameOf(u.v)} ${ref(u.v)}`);
/** What hangs from a word. What is joined to it hangs from its own letters: “and” from وَ. `keys`: none for that, its meaning is never asked for. */
export const hangsOf = (x: Item): { say: string; a?: number; b?: number; keys?: number[] }[] => x.hangs ?? bitsOf(x) ?? [{ say: x.say }];
/** The small words beside one that is asked for are there to be read. Where nothing of the word is seen yet, they are not seen either. */
const beside = (s: State): State => (s === 'later' || s === 'none' || s === 'next' ? s : 'full');
/** The words of a line, each with the state its meaning is in. `j`: which one of them, when a word has several. `k`: the one that is asked for, where two are written as one. */
export const colsOf = (u: Unit, state: (x: Item, i: number, j: number) => State, k?: number): Col[] =>
  u.items.map((x, i) => ({ id: `${x.v}/${x.w}/${i}`, word: x.word, book: x.v < 0, hangs: hangsOf(x).map((h, j) => { const s = state(x, i, j); return { say: h.say, a: h.a, b: h.b, state: !h.keys || (h.keys.length && (k === undefined || !x.keys.includes(k) || h.keys.includes(k))) ? s : beside(s) }; }), end: x.v >= 0 && x.w === lastOf(x.v) ? place(x.v).a : undefined }));

/** A line with its place above it. The word that matters is brought into view. */
export function Line({ u, cols, onTap, focus }: { u: { v: number }; cols: Col[]; onTap?: (i: number) => void; focus?: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = focus === undefined ? null : box.current?.querySelector<HTMLElement>(`[data-i="${focus}"]`), page = el?.closest('.screen'), step = el?.closest('.step'), bar = step?.querySelector('.bar'), foot = step?.querySelector('.foot-bar');
    if (!el || !page || !bar || !foot) return;
    const look = () => {
      const a = el.getBoundingClientRect(), top = bar.getBoundingClientRect().bottom + 8, low = foot.getBoundingClientRect().top + 6;
      if (a.top < top || a.bottom > low) page.scrollBy({ top: a.bottom > low ? a.bottom - low : a.top - top, behavior: 'smooth' });
    };
    look();
    let first = true;
    const o = new ResizeObserver(() => { if (first) first = false; else look(); }); // a keyboard came up, or there is more at the foot
    o.observe(page); o.observe(foot);
    return () => o.disconnect();
  }, [focus]);
  return <div ref={box} className="stack loose">{u.v >= 0 && <p className="of-verse small muted num">{nameOfUnit(u)}</p>}<Under cols={cols} onTap={onTap} label={nameOfUnit(u) || 'The prayer'} k={cols.length > 9 ? 0.86 : 1} /></div>;
}
export function Listen({ v, from, to }: { v: number; from?: number; to?: number }) {
  const s = useSettings(), p = usePlayer(), on = p.on && p.verse === v;
  return <button className="btn icon" onClick={() => (on ? stop() : void play({ reciter: s.reciter, verse: v, from, to, rate: s.rate }))} aria-label={on ? 'Stop' : 'Listen'}>{on ? <Square /> : <Headphones />}</button>;
}

/** The word as the dictionary has it, and what is joined to it here. `own`: with a button that takes it up among the reader's words. */
export function Entry({ k, item, say = item?.say, own }: { k: number; item?: Pick<Item, 'v' | 'w' | 'say'>; /** What the word says where it stands. */ say?: string; own?: boolean }) {
  const [, show, now, mean] = A.words[k], { all, at } = sense(mean, say), other = all.filter((_, i) => i !== at);
  const bits = item && item.v >= 0 ? partsOf(item.v, item.w).filter((p) => p.code !== '+the') : [];
  return (
    <div className={own ? 'lemma own' : 'lemma'}>
      <span className="mean"><Told t={all[at]} /></span><span className="ar">{show}{now && <span className="now">{now}</span>}</span>
      {own && <Mine id={`w:${A.words[k][0]}`} />}
      {other.length > 0 && <span className="also"><Told t={`also ${other.join('; ')}`} /></span>}
      {bits.length > 1 && <span className="bits">{bits.map((p, i) => <span key={i}><span className="ar">{lettersOf(item!.v, item!.w, p)}</span>{meant(item!.v, item!.w, p, say)}</span>)}</span>}
    </div>
  );
}
/** What is taken up comes back in the review from tomorrow on. */
function Mine({ id }: { id: string }) {
  useMemory();
  const gone = useRef<Kept | null>(null), mine = !!traceOf(id);
  const turn = () => { if (mine) { gone.current = traceOf(id)!; drop([id]); } else if (gone.current) keep(gone.current); else answer(id, 1); };
  return <button className="btn icon mine" aria-pressed={mine} onClick={turn} aria-label="One of my words">{mine ? <Check /> : <Plus />}</button>;
}
/** A few answers. They can be chosen with the number keys as well. */
export function Asks({ options, right, picked, onPick, one }: { options: ReactNode[]; right: number; picked: number | null; onPick: (n: number) => void; one?: boolean }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { const n = +e.key - 1; if (picked === null && n >= 0 && n < options.length && !e.metaKey && !e.ctrlKey) onPick(n); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  return <div className={`asks${one ? ' one' : ''}`}>{options.map((o, n) => <button key={n} disabled={picked !== null} className={picked === null ? '' : n === right ? 'right' : n === picked ? 'wrong' : 'out'} onClick={() => onPick(n)}>{o}</button>)}</div>;
}
/** Leads on after a moment, unless somebody was faster. */
export function useSoon(when: boolean, f: () => void, ms = 850) {
  const g = useRef(f);
  g.current = f;
  useEffect(() => { if (!when) return; const id = setTimeout(() => g.current(), ms); return () => clearTimeout(id); }, [when, ms]);
}
/** The Enter key does what the main button does. */
export const useEnter = (f: () => void, on = true) => useEffect(() => {
  if (!on) return;
  const g = (e: KeyboardEvent) => { if (e.key === 'Enter' && !(e.target as HTMLElement).closest?.('button, a, input')) f(); };
  addEventListener('keydown', g);
  return () => removeEventListener('keydown', g);
});

/** So many of them lie there at a time. */
const CHIPS = 6;
/** Things that belong into places, one place after the other. `lost`: how often it was the wrong one, and `at` which places. `onPut`: the one with that number has found its place. */
export function useChips(all: string[], onDone: (lost: number, at: number[]) => void, onPut?: (n: number) => void, was = false) {
  const [at, setAt] = useState(was ? all.length : 0), [chips, setChips] = useState<(number | null)[]>(() => shuffle(all.slice(0, CHIPS).map((_, i) => i), dice(all.length * 7 + all[0].length * 13))), [bad, setBad] = useState<{ chip: number; n: number } | null>(null);
  const lost = useRef<number[]>([]);
  const put = (c: number) => {
    const i = chips[c];
    if (i === null || at >= all.length) return;
    if (all[i] !== all[at]) { lost.current.push(at); setBad({ chip: c, n: (bad?.n ?? 0) + 1 }); return; }
    setBad(null);
    // The chip that was taken makes room for the next one. When two are the same, the other keeps its number.
    setChips((l) => { const a = [...l], other = a.indexOf(at); if (i !== at && other >= 0) a[other] = i; const more = at + CHIPS; a[c] = more < all.length ? more : null; return a; });
    setAt(at + 1);
    onPut?.(at);
    if (at + 1 === all.length) onDone(lost.current.length, [...new Set(lost.current)]);
  };
  useEffect(() => { if (bad) { const id = setTimeout(() => setBad((b) => (b ? { ...b, chip: -1 } : b)), 380); return () => clearTimeout(id); } }, [bad?.chip, bad?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return { at, chips, bad, put };
}
/** What lies at the foot. After two mistakes the right one is shown. */
export const Chips = ({ c: { at, chips, bad, put }, all, show, ar }: { c: ReturnType<typeof useChips>; all: string[]; show: (i: number) => ReactNode; ar?: boolean }) => (
  <div className={ar ? 'chips of-words' : 'chips'} dir={ar ? 'rtl' : undefined}>{chips.map((i, c) => i !== null && <button key={`${c}/${i}`} className={bad?.chip === c ? 'no' : (bad?.n ?? 0) > 1 && all[i] === all[at] ? 'hint' : ''} onClick={() => put(c)}>{show(i)}</button>)}</div>
);
