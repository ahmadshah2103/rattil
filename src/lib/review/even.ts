// Is a whole recitation even? There are three things that must not be confused:
//
//  1. One sound: is this hold right at this person's pace here? That is a mistake, and the judge looks for it (engine/judge.ts).
//  2. The recitation: is the same kind of hold always as long, four counts each time, and not four and then two? That is what `holdsIn` tells.
//  3. A long recitation: does the pace drift, or jump from verse to verse? That is a matter of style and never a mistake: `paceIn`.
//
// Slow (taḥqīq), medium (tadwīr) and fast (ḥadr) recitation are all accepted. So no speed is called wrong here, only how it changes.
// This is for those who review recordings. Nobody else sees it, and the judge knows nothing of it.
import type { Rule } from '../tajweed/phonetize.ts';

/**
 * PROVISIONAL. How much may differ is for a teacher of tajweed to say, and none has said it yet. Until then the limits are wide, so that
 * professional reciters are rarely noted: see "Consistency and pace" in research/data.md for what was measured.
 */
export const LIMITS = {
  /** Counts by which a hold may differ from the usual length of its kind in this recitation: a short one of two counts, a long one. A hold of four that is cut to two is noted. */
  short: 1.2, long: 1.7,
  /** So many of a kind have to be there before anything is said about them. */
  holds: 3,
  /** A verse of fewer words says too little about the pace. */
  words: 4,
  /** So many such verses have to be there. */
  verses: 3,
  /** From one verse to the next the pace may change by this part, and from the first to the last by this one. */
  jump: 0.3, drift: 0.3,
};

/** A hold as it was measured. `counts`: at the pace of its own verse, or near it. `t0`, `t1`: seconds of the recording `key`. */
export interface Length { key: string; v: number; w: number; c: number; rule: Rule; note?: string; target: number; counts: number; t0: number; t1: number }
/** Words of one verse that were said in one go. `pace`: seconds of one count. */
export interface Take { key: string; v: number; from: number; to: number; pace: number; t0: number; t1: number; holds: Length[] }

const middle = (a: number[]) => { const b = [...a].sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
export interface Kind { rule: Rule; note?: string; target: number; usual: number; list: (Length & { off: boolean })[]; /** Some differ from the others. */ uneven: boolean }
/** The holds of each kind side by side. A kind of which there are too few is left out. */
export function holdsIn(takes: Take[], limits = LIMITS): Kind[] {
  const by = new Map<string, Length[]>();
  // The letters that open a surah are held by a rule of their own. What stands before a pause may be two, four or six counts, but then always the same.
  for (const t of takes) for (const h of t.holds) { const k = `${h.rule}/${h.note === 'harfi' ? h.note : ''}/${h.target}`, l = by.get(k); if (l) l.push(h); else by.set(k, [h]); }
  return [...by.values()].filter((l) => l.length >= limits.holds).map((l) => {
    const usual = middle(l.map((h) => h.counts)), far = l[0].target <= 2 ? limits.short : limits.long, list = l.map((h) => ({ ...h, off: Math.abs(h.counts - usual) > far }));
    return { rule: l[0].rule, ...(l[0].note === 'harfi' ? { note: 'harfi' } : {}), target: l[0].target, usual, list, uneven: list.some((h) => h.off) };
  }).sort((a, b) => +b.uneven - +a.uneven || b.target - a.target || b.list.length - a.list.length);
}

export interface Verse extends Take { /** How much slower than usual: 0.1 is a tenth. Below 0 it is faster. */ slower: number; /** The pace changed a lot since the one before. */ jump: boolean }
export interface Pace { usual: number; list: Verse[]; /** How much slower the end is than the beginning. */ drift: number; drifts: boolean }
/** The pace from verse to verse, or null when there is too little to tell. */
export function paceIn(takes: Take[], limits = LIMITS): Pace | null {
  const said = takes.filter((t) => t.to - t.from + 1 >= limits.words && t.pace > 0);
  if (said.length < limits.verses) return null;
  const usual = middle(said.map((t) => t.pace)), logs = said.map((t) => Math.log(t.pace)), far = (a: number, b: number) => Math.exp(Math.abs(a - b)) - 1 > limits.jump;
  const list = said.map((t, i): Verse => ({ ...t, slower: t.pace / usual - 1, jump: i > 0 && far(logs[i], logs[i - 1]) }));
  // The middle of all slopes between two verses: one that is slower than the others does not make a drift.
  const slopes = logs.flatMap((y, i) => logs.slice(i + 1).map((z, k) => (z - y) / (k + 1))), whole = middle(slopes) * (logs.length - 1);
  return { usual, list, drift: Math.exp(whole) - 1, drifts: Math.exp(Math.abs(whole)) - 1 > limits.drift };
}

/** Milliseconds that may lie between two recordings of one recitation, on top of the second one's own length. */
const PAUSE = 60_000, MOST = 60;
interface Part { key: string; id: number; voice: string; kind: string; seconds: number; first: [v: number, w: number]; last: [v: number, w: number] }
/** Recordings that follow each other in the Quran and in time, like verses recited one after the other. Each belongs to one recitation. */
export function recitations(list: Part[]): string[][] {
  const out: Part[][] = [];
  for (const x of [...list].sort((a, b) => (a.voice < b.voice ? -1 : a.voice > b.voice ? 1 : a.id - b.id))) {
    const l = out.at(-1), z = l?.at(-1), on = z && ((x.first[0] === z.last[0] && x.first[1] > z.last[1]) || (x.first[0] === z.last[0] + 1 && x.first[1] === 0));
    if (l && on && l.length < MOST && z.voice === x.voice && z.kind === x.kind && x.id - z.id < x.seconds * 1000 + PAUSE) l.push(x); else out.push([x]);
  }
  return out.map((l) => l.map((x) => x.key));
}
