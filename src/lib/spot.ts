// A verse, or a part of a long one, and the order in which they are recited.
import type { Text } from '../worker/engine.ts';
import { refuge } from './heart.ts';
import { basmalaOf, idx, partsOf, pieces, place, Q, VERSES, wordsOf } from './quran.ts';
import { spell } from './tajweed/text.ts';

/** A verse, and a part of it. Long verses are recited in parts. */
export type Spot = readonly [verse: number, part: number];
export const keyOf = (x: Spot) => `${x[0]}/${x[1]}`;
/** The next one, or the one before. */
export const step = ([i, p]: Spot, d: number): Spot | null => {
  if (d > 0) return p + 1 < pieces(i).length ? [i, p + 1] : i + 1 < VERSES ? [i + 1, 0] : null;
  return p > 0 ? [i, p - 1] : i > 0 ? [i - 1, pieces(i - 1).length - 1] : null;
};
let firsts: Uint32Array | null = null;
/** The number of the first part of each verse, when all parts of all verses are counted from the beginning. */
const counted = () => { if (!firsts) { firsts = new Uint32Array(VERSES + 1); for (let i = 0; i < VERSES; i++) firsts[i + 1] = firsts[i] + partsOf(i); } return firsts; };
export const spotsInAll = () => counted()[VERSES];
export const numberOf = ([i, p]: Spot) => counted()[i] + p;
export const numbered = (n: number): Spot => { const f = counted(); let lo = 0, hi = VERSES - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (f[m] <= n) lo = m; else hi = m - 1; } return [lo, n - f[lo]]; };
/** The part of a verse in which a word is. */
export const spotOf = (v: number, w: number): Spot => [v, Math.max(0, pieces(v).findIndex(([a, b]) => w >= a && w <= b))];

/** Verses as they are listened to, one after the other. `k`: the one that is open first. */
export interface Order { at: Spot[]; verses: Text[]; k: number }
/** So many are given beyond the one that is open. More follow when they are needed. */
const AHEAD = 50, LEFT = 15;
const textOf = (x: Spot, was?: boolean): Text => { const [from, to] = pieces(x[0])[x[1]]; return { ...whole(x[0], from, to + 1), was }; };
/** One verse by itself, or some of its words. */
export function whole(i: number, from = 0, to?: number): Text {
  const { s, a } = place(i), opens = a === 1 && !from;
  return { text: spell(wordsOf(i).slice(from, to)), before: opens ? basmalaOf(s) : '', opens };
}
/** From the beginning of the surah on, because people go back to it. `was`: whether a verse was right the last time it was said. */
export function orderFrom(at: Spot, was: (key: string) => boolean | undefined): Order {
  const o: Order = { at: [], verses: [], k: 0 }, key = keyOf(at);
  let left = AHEAD, met = false;
  for (let x: Spot | null = [idx(place(at[0]).s, 1), 0]; x && left > 0; x = step(x, 1)) {
    if (!met && keyOf(x) === key) { met = true; o.k = o.at.length; }
    if (met) left--;
    o.at.push(x); o.verses.push(textOf(x, was(keyOf(x))));
  }
  return o;
}
/** What comes after the last one, once verse `k` is near the end. */
export function further(o: Order, k: number): Text[] {
  if (o.at.length - k > LEFT) return [];
  const more: Text[] = [];
  for (let x = step(o.at[o.at.length - 1], 1), n = 0; x && n < AHEAD; x = step(x, 1), n++) { o.at.push(x); more.push(textOf(x)); }
  o.verses.push(...more);
  return more;
}
/** What may be said before any recitation, and is no part of it. */
export const before = () => [refuge(), Q.text[0]];
