// What was said of a verse, put together from several goes.
import type { Result } from './engine/judge.ts';

const later = <T extends { t0: number; t1: number }>(x: T, by: number): T => ({ ...x, t0: x.t0 + by, t1: x.t1 + by });
/** Some words were said again: what was heard of them now takes the place of what was heard before. Both recordings are joined, and the first one lasts `by` seconds. */
export function joined(old: Result, now: Result, by: number): Result {
  const said = now.words.filter((w) => w.times > 0).map((w) => w.w), first = Math.min(...said), last = Math.max(...said);
  return {
    words: old.words.map((w, k) => { const n = now.words[k]; return n?.times ? { ...later(n, by), times: w.times + n.times, holds: n.holds.map((h) => later(h, by)), bounces: n.bounces.map(([c, t]): [number, number] => [c, t + by]) } : w; }),
    breaths: [...old.breaths, ...now.breaths.map((b) => later(b, by))],
    extra: [...old.extra.filter((e) => e.after < first || e.after > last), ...now.extra.map((e) => later(e, by))],
    pace: now.pace, fit: Math.max(old.fit, now.fit), seconds: by + now.seconds,
  };
}
