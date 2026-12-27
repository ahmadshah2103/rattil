// Reciting by heart: which words are expected from a place in the Quran on, and what has been said of them.
import { isSure, type Match } from './engine/find.ts';
import type { Live } from './engine/live.ts';
import type { Plan, Slip } from './engine/mind.ts';
import { basmalaOf, idx, place, Q, VERSES, wordsOf } from './quran.ts';
import { spell, words } from './tajweed/text.ts';

/** A word of the Quran. `w` is −1 for what belongs to no verse: the basmala before a surah, and what is said before a recitation. */
export interface At { v: number; w: number }
/** The same in one number. */
export const keyOf = (v: number, w: number) => v * 1000 + w;
export const at = (k: number): At => ({ v: Math.floor(k / 1000), w: k % 1000 });
export const after = ({ v, w }: At): At => (w + 1 < wordsOf(v).length ? { v, w: w + 1 } : { v: v + 1, w: 0 });

export interface Course { texts: string[]; words: At[]; plan: Plan }
export const NOWHERE: Course = { texts: [], words: [], plan: { free: [], first: 0, heads: [], starts: [] } };
/** Whether a surah begins with this word. The first verse of the first one is the basmala, which may be followed by any other. */
const opens = ({ v, w }: At) => v >= VERSES || (w === 0 && (place(v).a === 1 || v === 1));
/** More than an hour of reciting. */
const MOST = 6000;
/** People like to begin again with what they said last. So many words before the next one are expected too. */
const BACK = 16;
/** "I seek refuge in God from the accursed Satan": said before any recitation. */
export const refuge = () => spell([wordsOf(idx(113, 1))[1], ...wordsOf(idx(16, 98)).slice(4)]);
/** `next`: the word that comes next. `from`: the verse with which the recitation began. */
export function courseFrom(next: At, from = next.v): Course {
  const opening = (v: number) => { const { s, a } = place(v); return a === 1 ? basmalaOf(s) : ''; };
  let v = next.v, skip = 0;
  if (next.w > BACK) skip = next.w - BACK; // in the middle of a long verse
  else for (let n = next.w; v > from; v--) { n += (opening(v) ? 4 : 0) + wordsOf(v - 1).length; if (n > BACK) break; }
  const c: Course = { texts: [], words: [], plan: { free: [], first: 0, heads: [], starts: [] } }, { free, heads } = c.plan;
  const before = (text: string) => { c.texts.push(text); for (const _ of words(text)) { free.push(c.words.length); c.words.push({ v, w: -1 }); } };
  before(refuge());
  if (skip || place(v).a > 1) before(Q.text[0]);
  for (; v < Q.text.length && c.words.length < MOST; v++) {
    const ws = wordsOf(v).slice(skip);
    if (opens({ v, w: skip })) heads.push(c.words.length);
    if (opening(v) && !skip) before(opening(v));
    if (v === next.v) c.plan.first = c.words.length + next.w - skip;
    if (!skip) c.plan.starts!.push(c.words.length);
    c.texts.push(spell(ws));
    ws.forEach((_, k) => c.words.push({ v, w: skip + k }));
    skip = 0;
  }
  return c;
}
/** The number of a word of the course, or −1 if it belongs to no verse. */
export const keyIn = (c: Course, w: number) => { const x = c.words[w]; return x && x.w >= 0 ? keyOf(x.v, x.w) : -1; };

export type Mark = Pick<Slip, 'kind' | 'mended'>;
/** What has been recited since the words were last hidden. `slips`: the words that were wrong or left out. `first`: the verse it began with. */
export interface Done { said: Set<number>; slips: Map<number, Mark>; next: At; first: number }
export const fresh = (v: number): Done => ({ said: new Set(), slips: new Map(), next: { v, w: 0 }, first: v });

/** What has been said up to now, with what was said before. */
export function merge(done: Done, c: Course, live: Pick<Live, 'said' | 'slips' | 'place'> | null): Done {
  if (!live || (!live.said.length && !live.slips?.length)) return done;
  const said = new Set(done.said), slips = new Map(done.slips);
  let last = -1, first = Infinity;
  for (const w of live.said) {
    const k = keyIn(c, w), old = slips.get(k);
    if (w > last) last = w;
    if (k < 0) continue;
    if (w < first) first = w;
    said.add(k);
    if (old) slips.set(k, { ...old, mended: true }); // wrong the last time
  }
  for (const s of live.slips ?? []) { const k = keyIn(c, s.w); if (k < 0) continue; said.add(k); slips.set(k, { kind: s.kind, mended: s.mended }); }
  // The next word is the one after the last that was said, wherever that was: they may have gone back.
  const now = live.place ?? last;
  if (first === Infinity) return { ...done, said, slips };
  let n = now + 1;
  while (c.words[n]?.w === -1) n++;
  return { said, slips, next: c.words[n] ?? after(at(keyIn(c, now))), first: done.said.size ? done.first : c.words[first].v };
}

/** They are not where they were expected, for so many sounds: they went on elsewhere without noticing. */
const LONG = 25;
/**
 * They are not where they were expected. Where to go, if anywhere? At the beginning and after a surah (`anywhere`), or when they begin one,
 * they are where they were found. In the middle of one, they may not know how it goes on.
 */
export function leads(matches: Match[], anywhere = true): At | null {
  if (!isSure(matches)) return null;
  const [{ from, w0, n }] = matches, there = { v: from, w: w0 };
  // "I seek refuge in God from the accursed Satan" is said before any recitation, and is nearly the same as a part of this verse.
  if (from === idx(16, 98) && w0) return null;
  return anywhere || opens(there) || n > LONG ? there : null;
}
