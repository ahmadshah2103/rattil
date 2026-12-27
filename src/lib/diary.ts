// What the journal knows, put so that somebody can read it: how much they recited, which words go wrong or are said again, how they answer,
// and what they did on each day. Only what was noted is counted, and nothing is guessed.
import type { Entry, Quiet, Said } from './journal.ts';
import { dayOf } from './store.ts';

export type Kind = 'recite' | 'heart' | 'along' | 'ask' | 'listen' | 'word' | 'done' | 'found' | 'khatmah' | 'say';
/** Something that was done, or several of the same in a row. `v`, `to`: from verse to verse, −1 where it is about none. `n`: how many words, questions or verses. `right`: how many of them were right. */
export interface Deed {
  kind: Kind; at: number; v: number; to: number; n: number; right: number; seconds: number;
  /** Words to go over, by verse. */
  wrong: [v: number, w: number][]; again: [v: number, w: number][];
  /** What a lesson or a step was. */
  id?: string;
}
export interface Day { day: number; deeds: Deed[]; /** Seconds of reciting. */ recited: number }
/** A verse that did not fit was something else. */
const FITS = 0.45;
/** What is done again within so many milliseconds belongs to the same. */
const SAME = 10 * 60_000;

const deed = (e: Entry): Deed | null => {
  const base = { at: e.at, v: -1, to: -1, n: 0, right: 0, seconds: 0, wrong: [] as [number, number][], again: [] as [number, number][] };
  switch (e.kind) {
    case 'recite': { if (e.fit < FITS) return null; const n = e.to - e.from + 1, wrong = [...new Set([...e.wrong.map((x) => x[0]), ...e.letters.flatMap((x) => (x[1] === 'bounce' ? [] : [x[0]]))])]; return { ...base, kind: 'recite', v: e.v, to: e.v, n, right: n - Math.min(n, wrong.length), seconds: e.seconds, wrong: wrong.map((w) => [e.v, w]), again: e.again.map(([w]) => [e.v, w]) }; }
    case 'heart': case 'along': return { ...base, kind: e.kind, v: e.v, to: e.to, n: e.words, right: Math.max(0, e.words - e.wrong.length), seconds: e.seconds, wrong: e.wrong.map(([v, w]) => [v, w]), again: e.again };
    case 'ask': return { ...base, kind: 'ask', n: 1, right: e.right ? 1 : 0 };
    case 'say': return { ...base, kind: 'say', v: e.v, to: e.v, n: e.to - e.from + 1, right: e.to - e.from + 1 - e.wrong.length };
    case 'listen': return e.v < 0 ? null : { ...base, kind: 'listen', v: e.v, to: e.v, n: 1 };
    case 'word': return { ...base, kind: 'word', v: e.v, to: e.v, n: 1 };
    case 'done': return { ...base, kind: 'done', id: e.id, n: 1 };
    case 'found': return { ...base, kind: 'found', v: e.v, to: e.to, n: e.to - e.v + 1 };
    case 'khatmah': return e.how === 'read' && e.to !== undefined ? { ...base, kind: 'khatmah', v: e.v, to: Math.max(e.v, e.to - 1), n: e.to - e.v } : null;
    default: return null;
  }
};
/** Whether one goes on where the other ended. */
const goesOn = (a: Deed, b: Deed) => b.kind === a.kind && b.at - a.at < SAME && b.kind !== 'done' && b.kind !== 'found' && (b.v < 0 || a.v < 0 ? b.v === a.v : b.kind === 'word' || (b.v >= a.v - 1 && b.v <= a.to + 1));
/** The days, the last one first, and what was done on each, the last first too. */
export function daysOf(entries: Entry[]): Day[] {
  const days = new Map<number, Deed[]>(), last = new Map<Kind, Deed>();
  for (const e of entries) {
    const x = deed(e);
    if (!x) continue;
    const day = dayOf(x.at), list = days.get(day) ?? [], before = last.get(x.kind);
    days.set(day, list);
    if (before && list.includes(before) && goesOn(before, x)) {
      before.at = x.at; before.n += x.n; before.right += x.right; before.seconds += x.seconds; before.wrong.push(...x.wrong); before.again.push(...x.again);
      if (x.v >= 0) { before.v = Math.min(before.v, x.v); before.to = Math.max(before.to, x.to); }
      continue;
    }
    list.push(x); last.set(x.kind, x);
  }
  return [...days].sort((a, b) => b[0] - a[0]).map(([day, deeds]) => ({ day, deeds: deeds.sort((a, b) => b.at - a.at), recited: deeds.reduce((n, x) => n + x.seconds, 0) }));
}

export interface Sums {
  /** Seconds of reciting, words that were recited, and how many of them were right. */
  recited: number; words: number; right: number;
  /** Questions, how many were right, and how often a choice was taken where the answer could have been written or said. */
  asked: number; answered: number; own: number; chosen: number;
  /** Milliseconds in the app. */
  open: number;
  /** The words that went wrong most often, and those that were said again most often: how often, and where. */
  hard: Often[]; again: Often[];
}
export interface Often { v: number; w: number; n: number }
/** What happened only once says little. */
const TWICE = 2;
const often = (list: [number, number][]): Often[] => {
  const m = new Map<string, Often>();
  for (const [v, w] of list) { const k = `${v}/${w}`, x = m.get(k); if (x) x.n++; else m.set(k, { v, w, n: 1 }); }
  return [...m.values()].filter((x) => x.n >= TWICE).sort((a, b) => b.n - a.n || a.v - b.v || a.w - b.w);
};
export function sumsOf(entries: Entry[]): Sums {
  const s: Sums = { recited: 0, words: 0, right: 0, asked: 0, answered: 0, own: 0, chosen: 0, open: 0, hard: [], again: [] }, wrong: [number, number][] = [], again: [number, number][] = [], fine = new Set<string>();
  for (const e of entries) {
    if (e.kind === 'visit') s.open += e.ms;
    if (e.kind === 'right') for (const [v, w] of e.words) fine.add(`${v}/${w}`); // they say it was right
    if (e.kind === 'ask') { s.asked++; if (e.right) s.answered++; if (e.by === 'keys' || e.by === 'voice') s.own++; else if (e.own) s.chosen++; }
    const x = e.kind === 'recite' || e.kind === 'heart' || e.kind === 'along' ? deed(e) : null;
    if (!x) continue;
    s.recited += x.seconds; s.words += x.n; s.right += x.right; wrong.push(...x.wrong); again.push(...x.again);
  }
  s.hard = often(wrong.filter(([v, w]) => !fine.has(`${v}/${w}`))); s.again = often(again);
  return s;
}
/** How the verses of a deed were said: what was noted while nobody was told. */
export const soundOf = (entries: Entry[], x: Deed): (Said | Quiet)[] => entries.flatMap((e) => ((e.kind === 'tajweed' || e.kind === 'recite') && e.v >= x.v && e.v <= x.to && Math.abs(e.at - x.at) < Math.max(SAME, x.seconds * 1000 + 60_000) ? [e] : []));
