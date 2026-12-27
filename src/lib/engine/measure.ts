// How long was each hold? The model says where sounds begin; the sound wave says where a held vowel really ends.

import type { Hold, Phone, Reading } from '../tajweed/phonetize.ts';
import { alignLinear, timeOf, V, SYMBOL_ID, SYMBOLS, type Posterior, type Spot } from './align.ts';

export const RATE = 16000;
const HOP = 160; // 10 ms

/** Loudness in dB every 10 ms. */
export function levels(x: Float32Array | Int16Array): Float32Array {
  const k = x instanceof Int16Array ? 1 / 32768 : 1;
  const n = Math.floor(x.length / HOP), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i * HOP - HOP / 2), b = Math.min(x.length, a + 2 * HOP);
    let s = 0;
    for (let j = a; j < b; j++) { const v = x[j] * k; s += v * v; }
    out[i] = 10 * Math.log10(s / (b - a) + 1e-9);
  }
  return out;
}

const quantile = (a: number[], p: number) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(p * b.length))] : NaN; };

/** The end of a held sound: walk back from `t1` over the closure, the silence or the fade that follows it. */
export function trimEnd(db: Float32Array, t0: number, t1: number, drop: number): number {
  const a = Math.max(0, Math.round(t0 * 100)), b = Math.min(db.length, Math.round(t1 * 100));
  if (b - a < 6) return t1;
  const ref = quantile(Array.from(db.subarray(a, a + Math.max(4, Math.floor((b - a) * 0.6)))), 0.6);
  let e = b;
  while (e > a + 4 && (db[e - 1] < ref - drop)) e--;
  return e / 100;
}

/** The end of a sound that nothing follows. How loud it is shows in its first moments: the pause after it may be much longer than the
 *  sound itself. And whatever comes after a quarter of a second of quiet, such as a tap on the screen, is not part of it. */
export function soundEnd(db: Float32Array, t0: number, t1: number, drop = 14): number {
  const a = Math.max(0, Math.round(t0 * 100)), b = Math.min(db.length, Math.round(t1 * 100));
  if (b - a < 6) return t1;
  const head = Array.from(db.subarray(a, a + Math.min(40, Math.max(4, Math.floor((b - a) * 0.6)))));
  const floor = Math.max(quantile(head, 0.6), quantile(head, 1 - 8 / head.length) - 10) - drop;
  let e = a + 4;
  for (let i = e, low = 0; i < b && low < 25; i++) if (db[i] < floor) low++; else { low = 0; e = i + 1; }
  return e / 100;
}

/** How loud the voice is in most of it. */
export const loudness = (db: Float32Array) => db.slice().sort()[Math.floor(db.length * 0.8)] ?? -30;
/** Is there a real silence between two moments? `ref`: how loud the voice is. */
export function silent(db: Float32Array, t0: number, t1: number, ref: number): boolean {
  let n = 0;
  for (let i = Math.max(0, Math.floor(t0 * 100)); i < Math.min(db.length, t1 * 100); i++) {
    n = db[i] < ref - 20 ? n + 1 : 0;
    if (n >= 11) return true;
  }
  return false;
}

export interface Timed {
  /** Start of every sound in seconds, and the end of the last one. */
  on: number[];
  end: number;
  /** The last sound was still going on where the recording ends. */
  going: boolean;
  spots: Spot[];
  score: number;
}

/** Aligns one breath and gives the start of every sound. */
export function timeBreath(post: Posterior, db: Float32Array, phones: Phone[], a: number, b: number): Timed | null {
  const al = alignLinear(post, phones, a, b);
  if (!al) return null;
  const on = al.spots.map((s) => timeOf(s.a));
  const last = on[on.length - 1];
  const end = Math.min(db.length / 100, Math.max(last + 0.04, timeOf(b)));
  const e = Math.max(last + 0.04, soundEnd(db, last, end));
  return { on, end: e, going: end - e < 0.12, spots: al.spots, score: al.score / (b - a) };
}

const STOPS = new Set([...'ءبتجدطقكڇ', 'ض']);

/** How long each hold lasted, in seconds, and whether a pause came after it. */
export function holdTimes(r: Reading, t: Timed, db: Float32Array): { secs: number; stop: boolean }[] {
  return r.holds.map((h) => {
    const from = t.on[h.p0];
    const next = r.phones[h.p1] as Phone | undefined;
    if (!next) return { secs: Math.max(0.02, t.end - from), stop: true };
    // Somebody may pause where nothing in the sounds tells. The quiet does not count.
    const on = t.on[h.p1], e = soundEnd(db, from, on), stop = on - e >= 0.25, to = stop ? e : on;
    if (h.kind === 'madd' && !stop && STOPS.has(next.s)) return { secs: Math.max(0.02, trimEnd(db, from, to, 9) - from), stop };
    return { secs: Math.max(0.02, to - from), stop };
  });
}

/** What a syllable says about the pace. `u`: how long half a natural madd would be, judging by this sound. `madd`: it is one itself. */
export interface Vote { u: number; w: number; madd?: boolean; /** When it was said, in seconds. */ t: number }
export function paceVotes(r: Reading, t: Timed, times: { secs: number; stop: boolean }[]): Vote[] {
  const out: Vote[] = [];
  const held = new Set<number>();
  r.holds.forEach((h, i) => {
    for (let p = h.p0; p < h.p1; p++) held.add(p);
    if (h.rule === 'tabii' && h.p1 < r.phones.length && !times[i].stop) out.push({ u: times[i].secs / 2, w: 2, madd: true, t: t.on[h.p0] });
  });
  r.phones.forEach((p, i) => {
    if (p.kind !== 'vowel' || held.has(i) || i + 2 >= r.phones.length) return;
    const n1 = r.phones[i + 1], n2 = r.phones[i + 2];
    if (n1.kind !== 'cons' || n1.n > 1) return;
    out.push({ u: (t.on[i + 1] - t.on[i]) / (n2.kind === 'vowel' ? 0.91 : 0.82), w: 1, t: t.on[i] });
  });
  return out;
}

const total = (v: Vote[]) => v.reduce((a, x) => a + x.w, 0);
function weightedMedian(v: Vote[]): number {
  const s = [...v].sort((a, b) => a.u - b.u), half = total(s) / 2;
  let c = 0;
  for (const x of s) { c += x.w; if (c >= half) return x.u; }
  return NaN;
}

/** The pace of most, for whom there is nothing else to go by, and the limits of what anybody recites at. */
const USUAL = 0.2, FASTEST = 0.09, SLOWEST = 0.42;
/** Half a natural madd is about as long as a short vowel: in 1,650 recordings of professionals and learners, 19 of 20 are at most 1.3 times as long. */
const STRETCHED = 1.45;
/**
 * Half a natural madd at this reciter's pace, in seconds. The short vowels say it best, and a natural madd has its say only as long as
 * it goes with them. Otherwise whoever holds all of them for too long would seem to recite slowly, and none would be noticed.
 * `prior`: their pace in the recitations before, which counts like so many short vowels (`own`).
 */
export function paceOf(votes: Vote[], prior?: number, own = 3): number {
  const base = votes.filter((v) => !v.madd);
  if (prior) base.push({ u: Math.min(prior, SLOWEST), w: own, t: 0 });
  const known = total(base) >= 2; // in a word or two there may be nothing but long vowels to go by
  if (!known) base.push({ u: USUAL, w: 2, t: 0 });
  const most = known ? STRETCHED * weightedMedian(base) : SLOWEST;
  return Math.min(SLOWEST, Math.max(FASTEST, weightedMedian([...base, ...votes.filter((v) => v.madd && v.u <= most)])));
}

/** What was said so many seconds away hardly counts for the pace at a moment, and the pace of the whole counts like one short vowel. */
const NEAR = 2, WHOLE = 1;
/** The pace at one moment, for people slow down and speed up within a verse. `whole`: the pace of all of it. */
export const paceAt = (votes: Vote[], t: number, whole: number) => paceOf(votes.map((v) => ({ ...v, w: v.w * Math.exp(-(((v.t - t) / NEAR) ** 2)) })), whole, WHOLE);

/** Seconds one more count takes in a long hold. Reciters keep it nearly constant, whatever their pace. */
const BEAT = 0.46;
/** A natural madd takes two counts and never more. */
export const natural = (h: Pick<Hold, 'kind' | 'target' | 'allowed'>) => h.kind === 'madd' && h.target === 2 && h.allowed.length === 1;
/** Turns seconds into counts, given `u`, half a natural madd at the reciter's pace. `short`: it is a natural madd, and when it
 *  takes twice the time, that is four counts. The long ones get their counts from how long professionals hold them. */
export function counts(kind: 'madd' | 'nasal', secs: number, u: number, short = false): number {
  if (kind === 'nasal') return (2 * secs) / (0.86 * Math.pow(u / 0.2, 0.2));
  const nat = 2 * u, even = short ? 4 : 2, until = (nat * even) / 2;
  return secs <= until ? (2 * secs) / nat : even + (secs - until) / (BEAT * Math.pow(u / 0.2, -0.1));
}
