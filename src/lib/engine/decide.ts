// The second opinion by heart: a small model (2.8 MB) that decides for every sound of a verse which one was said there, or that none was.
// It hears what the listening model has made of the sound inside, before that settles on letters, and it looks at ten sounds on either
// side. It is never told what is written: only afterwards its answer is held against the text. How it was taught: research/models.md.

import type { Phone } from '../tajweed/phonetize.ts';
import { alike, SYMBOL_ID, SYMBOLS, V, type Posterior, type Spot } from './align.ts';

/** Numbers that the listening model gives for each row of 20 ms, and the answers there are: every sound, and none at all. */
export const INNER = 192, ANSWERS = V + 1;
const NONE = V;
/** The rows around a sound that are looked at one by one, after them comes the middle of all rows between its neighbours. */
const AROUND = [-8, -5, -3, -1, 0, 1, 3, 5, 8], MOMENTS = AROUND.length + 1, EDGE = 8;
/** What was heard inside is kept in 256 steps. The model turns them back. */
const STEP = 32;
/** So many sounds before those that are asked about go with them. */
const BEFORE = 30;

/** What is asked about `n` sounds. `x`: what was heard around each, `g`: how far its neighbours are. */
export interface Question { x: Int8Array; g: Float32Array; n: number }
export const ASKED = MOMENTS * INNER;
/** Gives the log probability of every answer for each sound. Null: the model does not work here, and the recitation goes on without it. */
export type Decide = (q: Question) => Promise<Float32Array | null>;

export function keepInner(from: Float32Array, to: Int8Array, at: number) {
  for (let i = 0; i < from.length; i++) to[at + i] = Math.max(-127, Math.min(127, Math.round(from[i] * STEP)));
}

/** The row in which each sound is clearest. */
function places(post: Posterior, phones: Phone[], spots: Spot[]): Int32Array {
  return Int32Array.from(phones, (p, i) => {
    const id = SYMBOL_ID.get(p.s)!;
    let at = spots[i].b, best = Infinity;
    for (let t = spots[i].b; t >= spots[i].a; t--) { const c = Math.min(255, Math.round(-12 * post.lp[t * V + id])); if (c < best) { best = c; at = t; } }
    return at;
  });
}

/** What is asked about the sounds [p, q) of a breath. `inner` begins with row `row`. */
export function question(post: Posterior, inner: Int8Array, phones: Phone[], spots: Spot[], p: number, q: number, row = 0): Question {
  const at = places(post, phones, spots), n = q - p, x = new Int8Array(n * ASKED), sum = new Float32Array(INNER), g = new Float32Array(n * 2), last = post.T - 1;
  for (let i = p, o = 0; i < q; i++) {
    const lo = i ? at[i - 1] : Math.max(row, at[0] - EDGE), hi = i + 1 < at.length ? at[i + 1] : Math.min(last, at[i] + EDGE);
    for (const d of AROUND) { const t = (Math.max(row, Math.min(last, at[i] + d)) - row) * INNER; x.set(inner.subarray(t, t + INNER), o); o += INNER; }
    sum.fill(0);
    for (let t = lo; t <= hi; t++) for (let k = 0, r = (t - row) * INNER; k < INNER; k++) sum[k] += inner[r + k];
    for (let k = 0; k < INNER; k++) x[o++] = Math.round(sum[k] / (hi - lo + 1));
    g[2 * (i - p)] = Math.log1p(at[i] - lo) - 2; g[2 * (i - p) + 1] = Math.log1p(hi - at[i]) - 2;
  }
  return { x, g, n };
}

/** What speaks against a sound: another one, or '' for none at all, and by how much, as the logarithm of the ratio. */
export interface Odd { by: number; other: string }
const SKIP: Phone['kind'][] = ['bounce', 'sakt'];
/** Holds the answers against the text. A sound that many do not keep apart from the right one counts as the right one here: that is a matter of the letter, not of the word. */
export function against(said: Float32Array, phones: Phone[], p: number, q: number, from = p): (Odd | null)[] {
  return phones.slice(p, q).map((x, i) => {
    if (SKIP.includes(x.kind)) return null;
    const o = (p + i - from) * ANSWERS, next = phones[p + i + 1];
    let own = 0, other = '', most = -Infinity;
    for (let v = 1; v < V; v++) {
      const l = said[o + v];
      if (SYMBOLS[v] === x.s || alike(x.s, SYMBOLS[v])) own += Math.exp(l); else if (l > most) { most = l; other = SYMBOLS[v]; }
    }
    // At the end, the last sound may have been too soft to hear, and a short vowel before a long one is part of it.
    if (next && next.kind !== 'bounce' && next.kind !== 'long' && x.kind !== 'long' && said[o + NONE] > most) { most = said[o + NONE]; other = ''; }
    return { by: most - Math.log(Math.max(own, 1e-9)), other };
  });
}
/** Where to begin asking, when it is about the sounds from number `i` on. */
export const since = (i: number) => Math.max(0, i - BEFORE);
