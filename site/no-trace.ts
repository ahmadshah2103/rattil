// The website does without the speech model: words are followed, and cut out, by the times that are known for them.
import { wordsOf } from '../src/lib/quran.ts';
import type { Ear, Seg } from '../src/lib/trace.ts';
export type { Ear, Seg, Span, Trace } from '../src/lib/trace.ts';
export const spot = (w: number, c: number) => w * 100 + c;
export function trace(_url: string, verse: number, from: number, to: number, segs: Seg[] = []): Ear {
  const last = wordsOf(verse).length - 1, part = segs.length > 0 && (from > 0 || to < last), at = (w: number) => segs.find((s) => s[1] > w)?.[2];
  return { rough: Promise.resolve(part ? [from ? at(from)! : 0, to < last ? at(to + 1)! : Infinity] : [0, Infinity]), full: Promise.resolve(null) };
}
