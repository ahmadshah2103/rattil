// Finds where each expected sound sits in the model's output.
// The model gives, every 20 ms, a log-probability for 42 sounds and a blank (CTC).

import type { Phone } from '../tajweed/phonetize.ts';

export const SYMBOLS = ['', ...'ءبتثجحخدذرزسشصضطظعغفقكلمنهويا', 'ۦ', 'ۥ', '\u064E', '\u064F', '\u0650', '\u06EA', 'ـ', 'ٲ', 'ڇ', 'ں', '۾', 'ۜ', 'ؙ'];
export const SYMBOL_ID = new Map(SYMBOLS.map((s, i) => [s, i]));
/** Sounds that many reciters do not keep apart. Which of them was said is a matter of the letter, not of the word. */
const ALIKE = ['سصث', 'زذظ', 'تطد', 'دضظذ', 'هح', 'ءع', 'كق', 'خغ', '\u064Eا', '\u064Fۥ', '\u0650ۦ', 'نںم'];
export const alike = (a: string, b: string) => ALIKE.some((g) => g.includes(a) && g.includes(b));
export const V = SYMBOLS.length;
/** The same by number: `NEAR[a * V + b]` is 1. */
export const NEAR = Uint8Array.from({ length: V * V }, (_, i) => +(i >= V && i % V > 0 && alike(SYMBOLS[Math.floor(i / V)], SYMBOLS[i % V])));
/** Seconds per output frame, and the silence put before the audio. */
export const FRAME = 0.02;
export const LEAD = 0.4;
export const timeOf = (frame: number) => (frame + 0.5) * FRAME - LEAD;
export const frameOf = (time: number) => (time + LEAD) / FRAME - 0.5;

/** Log-probabilities, row by row: T frames of V values. */
export interface Posterior { lp: Float32Array; T: number }

export interface Spot {
  /** First and last frame on which the sound is written. */
  a: number;
  b: number;
  /** Mean log-probability of the sound at its best frame. */
  best: number;
}
export interface Alignment { spots: Spot[]; score: number }

const FLOOR = -14;

/** Forced alignment: every sound in order, each held as long as needed. Frames [t0, t1). */
export function alignLinear(post: Posterior, phones: readonly Phone[], t0 = 0, t1 = post.T): Alignment | null {
  const N = phones.length, T = t1 - t0;
  if (!N || T < N) return null;
  const S = 2 * N + 1;
  const ids = phones.map((p) => SYMBOL_ID.get(p.s)!);
  let cur = new Float64Array(S).fill(-Infinity), prv = new Float64Array(S).fill(-Infinity);
  const back = new Uint8Array(T * S); // how many states back: 0 stay, 1, 2; 3 = return from own blank
  const { lp } = post;
  for (let t = 0; t < T; t++) {
    const row = (t0 + t) * V;
    const blank = Math.max(lp[row], FLOOR);
    [prv, cur] = [cur, prv];
    if (t === 0) {
      cur.fill(-Infinity);
      cur[0] = blank;
      cur[1] = Math.max(lp[row + ids[0]], FLOOR);
      continue;
    }
    cur[0] = prv[0] + blank;
    const hi = Math.min(N, t + 1);
    for (let i = 0; i < hi; i++) {
      const s = 2 * i + 1, b = s + 1;
      let best = prv[s], how = 0;
      if (prv[b] > best) { best = prv[b]; how = 3; }
      if (prv[s - 1] > best) { best = prv[s - 1]; how = 1; }
      if (i > 0 && ids[i] !== ids[i - 1] && prv[s - 2] > best) { best = prv[s - 2]; how = 2; }
      cur[s] = best + Math.max(lp[row + ids[i]], FLOOR);
      back[t * S + s] = how;
      if (prv[s] > prv[b]) { cur[b] = prv[s] + blank; back[t * S + b] = 1; } else { cur[b] = prv[b] + blank; back[t * S + b] = 0; }
    }
    for (let i = hi; i < N; i++) cur[2 * i + 1] = cur[2 * i + 2] = -Infinity;
  }
  let s = cur[S - 1] > cur[S - 2] ? S - 1 : S - 2;
  const score = cur[s];
  if (!Number.isFinite(score)) return null;
  const spots: Spot[] = phones.map(() => ({ a: -1, b: -1, best: -99 }));
  for (let t = T - 1; t >= 0; t--) {
    if (s % 2 === 1) {
      const i = (s - 1) / 2, sp = spots[i];
      if (sp.b < 0) sp.b = t0 + t;
      sp.a = t0 + t;
      sp.best = Math.max(sp.best, lp[(t0 + t) * V + ids[i]]);
    }
    const how = back[t * S + s];
    s = how === 3 ? s + 1 : s - how;
  }
  return { spots, score };
}

/** The sounds the model hears on its own, without knowing the verse. */
export function greedy(post: Posterior, t0 = 0, t1 = post.T): { id: number; t: number; p: number }[] {
  const out: { id: number; t: number; p: number }[] = [];
  let last = 0;
  for (let t = t0; t < t1; t++) {
    const row = t * V;
    let k = 0;
    for (let v = 1; v < V; v++) if (post.lp[row + v] > post.lp[row + k]) k = v;
    if (k && k !== last) out.push({ id: k, t, p: Math.exp(post.lp[row + k]) });
    last = k;
  }
  return out;
}
