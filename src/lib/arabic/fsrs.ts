// When a word comes back. FSRS-6, a model of forgetting that was fitted to the reviews of thousands of learners:
// https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm. Each word has a stability, the days until it is remembered
// with a chance of 9 in 10, and a difficulty from 1 to 10. A right answer after a longer gap makes it more stable.

/** Again: forgotten. Hard: remembered with some help. Good: remembered. Easy: known before. */
export type Grade = 1 | 2 | 3 | 4;
export interface Trace { /** Stability in days. */ s: number; d: number; /** When it was last asked for, and when it is due. */ last: number; due: number; /** Reviews, and how often it was forgotten. */ n: number; lost: number }

const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DAY = 86_400_000, WANT = 0.9, MOST = 365 * 3;
const DECAY = -W[20], FACTOR = 0.9 ** (1 / DECAY) - 1;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const first = (g: Grade) => clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);
/** The chance that it is remembered after so many days. */
export const chance = (s: number, days: number) => (1 + (FACTOR * days) / s) ** DECAY;
/** Days until the chance has gone down to `want`. */
export const gap = (s: number, want = WANT) => (s / FACTOR) * (want ** (1 / DECAY) - 1);
const dayOf = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** Whole days between two moments, by the calendar: what was learned last evening is one day old in the morning. */
export const daysBetween = (a: number, b: number) => Math.max(0, Math.round((dayOf(b) - dayOf(a)) / DAY));

/** What becomes of stability and difficulty. `days`: since the last time; nothing before it: `null`. */
export function next(t: Pick<Trace, 's' | 'd'> | null, g: Grade, days: number): { s: number; d: number } {
  if (!t) return { s: W[g - 1], d: first(g) };
  const { s, d } = t, r = chance(s, days);
  const moved = d - (W[6] * (g - 3) * (10 - d)) / 9, D = clamp(W[7] * (W[4] - Math.exp(W[5] * 3) + 1) + (1 - W[7]) * moved, 1, 10);
  let S: number;
  if (days === 0) { const more = Math.exp(W[17] * (g - 3 + W[18])) * s ** -W[19]; S = s * (g >= 3 ? Math.max(1, more) : more); }
  else if (g === 1) S = Math.min(W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r)), s / Math.exp(W[17] * W[18]));
  else S = s * (1 + Math.exp(W[8]) * (11 - d) * s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1) * (g === 4 ? W[16] : g === 2 ? W[15] : 1));
  return { s: clamp(S, 0.001, 36500), d: D };
}
/** The trace after an answer. It is due at the beginning of a day, at the earliest tomorrow. */
export function after(t: Trace | null, g: Grade, now: number, spread = Math.random()): Trace {
  const { s, d } = next(t, g, t ? daysBetween(t.last, now) : 0);
  // What was learned together does not come back all on the same day.
  let days = clamp(Math.round(gap(s)), 1, MOST);
  if (days > 3) { const e = Math.max(1, Math.round(days * 0.08)); days += Math.round((spread * 2 - 1) * e); }
  const m = new Date(dayOf(now)); m.setDate(m.getDate() + days);
  return { s, d, last: now, due: m.getTime(), n: (t?.n ?? 0) + 1, lost: (t?.lost ?? 0) + (t && g === 1 ? 1 : 0) };
}
