// The words of one root, and every place of them in the Quran. A word without a root, like “from”, is alone.
import { A, placesOf } from './word.ts';

export interface Kin {
  /** The letters of the root. Of a word without one, its own key, which has a stroke in it. */
  key: string; root: string;
  /** As numbers of the dictionary, the most frequent first. */
  words: number[];
}
let all: { of: typeof A; by: Map<string, Kin> } | null = null;
const kins = () => {
  if (all?.of === A) return all.by;
  const by = new Map<string, Kin>();
  A.words.forEach(([key], k) => { const root = key.split('|')[1] ?? '', of = (root || key).normalize(), kin = by.get(of); if (kin) kin.words.push(k); else by.set(of, { key: of, root, words: [k] }); });
  for (const x of by.values()) x.words.sort((a, b) => A.words[b][5] - A.words[a][5] || a - b);
  return (all = { of: A, by }).by;
};
export const kinBy = (key: string): Kin | null => kins().get(key.normalize()) ?? null;
export const kinWith = (k: number): Kin => kinBy(A.words[k][0].split('|')[1] || A.words[k][0])!;

/** A word at its place, as one number. */
export const numbered = (v: number, w: number) => v * 1000 + w;
export const verseIn = (x: number) => Math.floor(x / 1000), wordIn = (x: number) => x % 1000;
/** Where its words are, in the order of the Quran. `n`: only the so many-th of them, or 0 for all. */
export function spotsOf(kin: Kin, n = 0): number[] {
  const out = new Set((n && kin.words[n - 1] !== undefined ? [kin.words[n - 1]] : kin.words).flatMap((k) => placesOf(k).map(([v, w]) => numbered(v, w))));
  return [...out].sort((a, b) => a - b);
}
/** Some words of a verse, with those in it that are meant. */
export interface Row { v: number; a: number; b: number; hits: number[] }
/** `cut`: into which parts a verse is divided. Of a long part only what is around the word is taken. Places in the same part share a row. */
export function rowsOf(spots: number[], cut: (v: number) => [number, number][]): Row[] {
  const out: Row[] = [];
  for (const x of spots) {
    const v = verseIn(x), w = wordIn(x), last = out[out.length - 1];
    if (last?.v === v && w >= last.a && w <= last.b) { last.hits.push(w); continue; }
    const [a, b] = cut(v).find(([a, b]) => w >= a && w <= b)!, long = b - a > 13;
    out.push({ v, a: long ? Math.max(a, w - 6, last?.v === v ? last.b + 1 : 0) : a, b: long ? Math.min(b, w + 6) : b, hits: [w] });
  }
  return out;
}

/** The place `by` further on. From a page without one, it is the next after that page, or the last before it. `from`, `to`: the verses in view. */
export function hop(spots: number[], at: number, by: 1 | -1, from: number, to: number): number | null {
  const v = verseIn(at);
  if (v >= from && v <= to) return spots[spots.indexOf(at) + by] ?? null;
  return (by > 0 ? spots.find((x) => verseIn(x) > to) : spots.findLast((x) => verseIn(x) < from)) ?? null;
}
