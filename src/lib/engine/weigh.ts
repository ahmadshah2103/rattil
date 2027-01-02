// Was a sound really said? Weighs each expected sound against everything that could have been said in its place.
// The whole stretch of speech is scored with the expected sound and with another one there, over every way the
// recording can be cut into sounds ("segmentation-free goodness of pronunciation", Cao et al., arXiv 2507.16838).
// One forward and one backward pass serve all the comparisons.

import type { Phone } from '../tajweed/phonetize.ts';
import { SYMBOL_ID, SYMBOLS, V, type Posterior, type Spot } from './align.ts';

export interface Doubt {
  /** What fits better than the expected sound: another one, or '' for none at all. */
  other: string;
  /** By how much: the logarithm of the ratio. Below 0 the expected sound fits best. */
  by: number;
}

const A = SYMBOL_ID.get('\u064E')!, U = SYMBOL_ID.get('\u064F')!, I = SYMBOL_ID.get('\u0650')!;
const AA = SYMBOL_ID.get('ا')!, UU = SYMBOL_ID.get('ۥ')!, II = SYMBOL_ID.get('ۦ')!;
const N = SYMBOL_ID.get('ن')!, M = SYMBOL_ID.get('م')!;
/** A long vowel in place of a short one says which vowel was heard. Its length is judged by the clock. */
const SHORT = new Map([[AA, A], [UU, U], [II, I]]);
const CONSONANTS = [...'ءبتثجحخدذرزسشصضطظعغفقكلمنهوي'].map((s) => SYMBOL_ID.get(s)!);
const VOWELS = [A, U, I, AA, UU, II];

/** What a sound can be mistaken for: a consonant for another one, a vowel for another vowel, a hidden n for a clear one. */
function rivals(p: Phone): number[] {
  const id = SYMBOL_ID.get(p.s)!;
  if (p.kind === 'bounce' || p.kind === 'sakt') return [];
  // Hidden nūn (ں, ikhfāʾ) can be a clear nūn or a mīm. Iqlāb and ikhfāʾ shafawī (۾) are a hummed mīm: a clear nūn is the rival, and a mīm is the sound itself. Short ghunnah is judged by the clock.
  if (p.kind === 'nasal' && !CONSONANTS.includes(id)) return p.s === '۾' ? [N] : [N, M];
  if (VOWELS.includes(id) || p.s === '\u06EA') { const same = SHORT.get(id) ?? id; return VOWELS.filter((v) => (SHORT.get(v) ?? v) !== same); }
  return CONSONANTS.filter((v) => v !== id);
}

/** Leaving a sound out is rarer than saying another one. */
const NOTHING = 2;
/** The model is never quite certain: this share of every frame is spread over all sounds. */
const UNSURE = 1e-4;
/** Sounds weighed in one go, with this many more on either side for company. */
const PIECE = 40, SIDE = 6, REACH = 30;

/** For the expected sounds `start` to `end` of a breath (frames [a, b), already aligned): what else each could have been. */
export function weigh(post: Posterior, phones: Phone[], spots: Spot[], a: number, b: number, start = 0, end = phones.length): Doubt[] {
  const out: Doubt[] = [];
  for (let from = start; from < end; from += PIECE) {
    const to = Math.min(end, from + PIECE), lo = Math.max(0, from - SIDE), hi = Math.min(phones.length, to + SIDE);
    const t0 = lo ? spots[lo - 1].b + 1 : a, t1 = hi < phones.length ? spots[hi].a : b;
    out.push(...piece(post, phones.slice(lo, hi), spots.slice(lo, hi), t0, t1).slice(from - lo, to - lo));
  }
  return out;
}

function piece(post: Posterior, phones: Phone[], spots: Spot[], a: number, b: number): Doubt[] {
  const n = phones.length, T = b - a, S = 2 * n + 1, ids = phones.map((p) => SYMBOL_ID.get(p.s)!);
  const P = new Float64Array(T * V);
  for (let i = 0, o = a * V; i < P.length; i++, o++) P[i] = (1 - UNSURE) * Math.exp(post.lp[o]) + UNSURE / V;
  // State 0 is the silence before the first sound; sound i has state 2i+1 and the gap after it 2i+2. A sound may come back after its own gap.
  const F = new Float64Array(T * S), B = new Float64Array(T * S), scale = new Float64Array(T);
  for (let t = 0; t < T; t++) {
    const o = t * S, q = o - S, r = t * V, gap = P[r];
    if (!t) { F[0] = gap; F[1] = P[ids[0]]; } else {
      F[o] = F[q] * gap;
      for (let i = 0, s = 1; i < n; i++, s += 2) {
        const own = F[q + s] + F[q + s + 1];
        F[o + s] = (own + F[q + s - 1] + (i && ids[i] !== ids[i - 1] ? F[q + s - 2] : 0)) * P[r + ids[i]];
        F[o + s + 1] = own * gap;
      }
    }
    let sum = 0;
    for (let s = 0; s < S; s++) sum += F[o + s];
    scale[t] = sum || 1e-300;
    for (let s = 0; s < S; s++) F[o + s] /= scale[t];
  }
  const last = (T - 1) * S, all = F[last + S - 1] + F[last + S - 2];
  if (!(all > 0)) return phones.map(() => ({ other: '', by: 0 }));
  B[last + S - 1] = B[last + S - 2] = 1 / all;
  for (let t = T - 2; t >= 0; t--) {
    const o = t * S, q = o + S, r = (t + 1) * V, gap = P[r], k = 1 / scale[t + 1];
    for (let i = n - 1, s = S - 2; i >= 0; i--, s -= 2) {
      const own = P[r + ids[i]] * B[q + s] + gap * B[q + s + 1], next = i + 1 < n ? P[r + ids[i + 1]] * B[q + s + 2] : 0;
      B[o + s] = (own + (i + 1 < n && ids[i] !== ids[i + 1] ? next : 0)) * k;
      B[o + s + 1] = (own + next) * k;
    }
    B[o] = (gap * B[q] + P[r + ids[0]] * B[q + 1]) * k;
  }
  return phones.map((p, i) => {
    const s = 2 * i + 1, prev = i ? ids[i - 1] : -1, next = i + 1 < n ? ids[i + 1] : -1;
    const lo = Math.max(0, (i ? spots[i - 1].a : a) - a - REACH), hi = i + 1 < n ? Math.min(T, spots[i + 1].b - a + REACH) : T;
    // Nothing in its place: straight from what comes before to what comes after.
    let r = 0;
    if (i + 1 < n) for (let t = lo; t < hi && t + 1 < T; t++) r += ((F[t * S + s - 1] + (i && prev !== next ? F[t * S + s - 2] : 0)) * P[(t + 1) * V + next] * B[(t + 1) * S + s + 2]) / scale[t + 1];
    else r = (F[last + s - 1] + (i ? F[last + s - 2] : 0)) / all;
    let other = '', by = Math.log(Math.max(r, 1e-26)) - NOTHING;
    for (const v of rivals(p)) {
      if (v === prev || v === next) continue;
      let x = 0, y = 0; // the other sound, and the gap after it
      r = 0;
      for (let t = lo; t < hi; t++) {
        const into = t ? F[(t - 1) * S + s - 1] + (i ? F[(t - 1) * S + s - 2] : 0) : i ? 0 : 1;
        const x1 = ((x + y + into) * P[t * V + v]) / scale[t];
        y = ((x + y) * P[t * V]) / scale[t];
        x = x1;
        if (i + 1 < n && t + 1 < T) r += ((x + y) * P[(t + 1) * V + next] * B[(t + 1) * S + s + 2]) / scale[t + 1];
      }
      if (i + 1 === n) r = (x + y) / all;
      const l = Math.log(Math.max(r, 1e-26));
      if (l > by) { by = l; other = SYMBOLS[SHORT.get(v) ?? v]; }
    }
    return { other, by };
  });
}
