// How long the holds of a recording were, and where in it each sound is. A kept recording does not say so, but the model can hear it again.
// What comes of it is only shown to the reviewer. The marks of the app stay as they were made.
import type { Result } from '../engine/judge.ts';
import { RATE } from '../engine/measure.ts';
import type { Sample } from '../samples.ts';
import { groupOf, momentOf, type Moment } from './kinds.ts';
import type { Take } from './even.ts';

/** Words of one verse that follow each other, and the seconds in which they were said. */
export interface Run { v: number; from: number; to: number; t0: number; t1: number }
/** Whoever goes back to a word begins a new one. */
export function runsOf(s: Pick<Sample, 'words'>): Run[] {
  const out: Run[] = [];
  for (const [v, w, a, b] of s.words) {
    const z = out.at(-1);
    if (w < 0) continue;
    if (z && z.v === v && w > z.to && a >= z.t0) { z.to = w; z.t1 = Math.max(z.t1, b); } else out.push({ v, from: w, to: w, t0: a, t1: b });
  }
  return out;
}
/** Seconds that are heard before and after, as far as nobody else is speaking there. */
const BEFORE = 0.3, AFTER = 0.7;
export function soundIn(pcm: Int16Array, runs: Run[], k: number): { pcm: Float32Array; at: number } {
  const r = runs[k], a = Math.max(0, r.t0 - BEFORE, (runs[k - 1]?.t1 ?? 0) - 0.05), b = Math.min(pcm.length / RATE, r.t1 + AFTER, (runs[k + 1]?.t0 ?? Infinity) + 0.05);
  const part = pcm.subarray(Math.round(Math.min(a, r.t0) * RATE), Math.round(Math.max(b, r.t1) * RATE));
  return { pcm: Float32Array.from(part, (x) => x / 32768), at: Math.min(a, r.t0) };
}
/** What was heard in one run. `sounds`: when each hold and each bounce was said, by word and letter. */
export interface Heard { take: Take; sounds: Map<string, Moment>; words: Map<string, Moment> }
/** Below this it was something else, and its lengths mean nothing. */
const FIT = 0.6;
export function heardIn(key: string, r: Run, at: number, res: Result | null): Heard | null {
  if (!res || res.fit < FIT) return null;
  const sounds: Heard['sounds'] = new Map(), words: Heard['words'] = new Map(), holds: Take['holds'] = [];
  for (const x of res.words) {
    if (x.t0 < 0) continue;
    const w = r.from + x.w;
    words.set(`${r.v}/${w}`, [at + x.t0, at + x.t1]);
    if (x.status !== 'ok') continue;
    for (const h of x.holds) { sounds.set(`${r.v}/${w}/${h.c}`, [at + h.t0, at + h.t1]); holds.push({ key, v: r.v, w, c: h.c, rule: h.rule, ...(h.note ? { note: h.note } : {}), target: h.target, counts: h.counts, t0: at + h.t0, t1: at + h.t1 }); }
    for (const [c, t] of x.bounces) sounds.set(`${r.v}/${w}/${c}`, [at + t, at + t + 0.15]);
  }
  return { take: { key, v: r.v, from: r.from, to: r.to, pace: res.pace, t0: r.t0, t1: r.t1, holds }, sounds, words };
}
/** The moment of a mark, as closely as it is known. */
export function closer(s: Sample, m: Parameters<typeof momentOf>[1] & { letter?: number }, heard: Heard[]): Moment {
  const rough = momentOf(s, m), g = groupOf(m.kind), near = (x: Moment | undefined) => x && x[0] < rough[1] + 0.3 && x[1] > rough[0] - 0.3;
  if (m.letter === undefined || g === 'letter' || g === 'vowel' || g === 'bounced') return rough;
  for (const h of heard) { const x = h.sounds.get(`${m.v}/${m.w}/${m.letter}`); if (x && near(x)) return x; }
  return rough;
}
