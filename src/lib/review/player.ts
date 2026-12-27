// Plays a part of a recording for those who review it, also slowly and at the same height. `playOwn` in audio.ts cannot do that: there, slower
// means lower, and then nobody hears a bounce.
import { useSyncExternalStore } from 'react';
import { change, play, stop } from '../audio.ts';
import { wavOf } from '../clip.ts';
import { RATE } from '../engine/measure.ts';
import { soundFor } from '../session.ts';
import type { Moment } from './kinds.ts';

/** Seconds of silence ahead, in which the loudspeaker wakes up, and what is heard around a moment. */
const LEAD = 0.12, AROUND = 0.35;
const el = typeof Audio === 'undefined' ? null! : new Audio();
/** `what` is played of the recording `key`. */
let now: { key: string; what: string } | null = null, src = '', from = 0, last = 0;
const subs = new Set<() => void>(), set = (x: typeof now) => { now = x; subs.forEach((f) => f()); };
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useMine = () => useSyncExternalStore(watch, () => now);
/** The second of the recording that is heard now, or −1. */
export const second = () => (now ? Math.min(last, from + el.currentTime - LEAD) : -1);
export function quiet() { if (!now) return; el.pause(); soundFor('auto'); set(null); }
/** `at`: the whole recording when it is left out. `then`: when it has come to its end. */
export async function hearMine(key: string, what: string, pcm: Int16Array, rate: number, at?: Moment, then?: () => void): Promise<void> {
  stop(); quiet();
  const all = pcm.length / RATE, a = at ? Math.max(0, at[0] - AROUND) : 0, b = at ? Math.min(all, at[1] + AROUND) : all, part = Float32Array.from(pcm.subarray(Math.round(a * RATE), Math.round(b * RATE)), (x) => x / 32768);
  let top = 0.05;
  for (const x of part) if (Math.abs(x) > top) top = Math.abs(x);
  const loud = Math.min(6, 0.9 / top);
  for (let i = 0; i < part.length; i++) part[i] *= loud;
  soundFor('playback');
  if (src) URL.revokeObjectURL(src);
  el.src = src = URL.createObjectURL(wavOf({ parts: [part], rate: RATE, t0: 0, t1: b - a }, LEAD, at ? 0.01 : 0, at ? 0.03 : 0));
  from = a; last = b;
  el.preservesPitch = true;
  el.defaultPlaybackRate = el.playbackRate = rate;
  const mine = { key, what };
  el.onended = () => { if (now === mine) { quiet(); then?.(); } };
  set(mine);
  try { await el.play(); } catch { if (now === mine) quiet(); }
}
export const setRate = (rate: number) => { el.playbackRate = rate; };
/** Words of one verse, from the first to the last. */
export interface Span { v: number; from: number; to: number }
/** What was recited in a recording, by a professional: one verse after the other, each only as far as it was said. */
export function hearMasters(reciter: string, spans: Span[], rate: number) {
  quiet();
  const next = (k: number) => { const x = spans[k]; if (x) void play({ reciter, verse: x.v, from: x.from, to: x.to, rate: pace, onEnd: () => next(k + 1) }); };
  pace = rate; next(0);
}
let pace = 1;
export const setPace = (rate: number) => { pace = rate; change({ rate }); };
