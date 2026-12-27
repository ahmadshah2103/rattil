// The local model listens to the reciter as well. That gives the moment of every word, hold and bounce,
// so what moves on the screen moves with the voice, and words that are played alone are cut where they begin and end.
import { analyse, engineState, loadEngine, wakeEngine } from './engine/client.ts';
import { spell } from './tajweed/text.ts';
import { getSettings } from './store.ts';
import { wordsOf } from './quran.ts';
import { fileOf } from './native.ts';
import { cut, mono } from './clip.ts';
import { between, type Span } from './edges.ts';

export type { Span } from './edges.ts';
/** A row of the table that says when words are heard: words [from, to), and the seconds. */
export type Seg = [from: number, to: number, start: number, end: number];
export interface Trace {
  /** When each word is said, in seconds of the recording, by its place in the verse. */
  words: Map<number, Span>;
  /** The same for holds and bounces, by `spot(word, letter)`. */
  sounds: Map<number, Span>;
  /** What to play so that nothing is heard of the words around them. */
  cut: Span;
}
export interface Ear {
  /** What to play, by the table, corrected by the sound around the edges. */
  rough: Promise<Span>;
  /** What the model hears, or null. It takes longer. */
  full: Promise<Trace | null>;
}
export const spot = (w: number, c: number) => w * 100 + c;

const RATE = 16000;
const LONGEST = 45; // seconds; more would keep the engine busy for too long
/** Seconds by which the table may be off for a word next to the ones that are wanted. */
const MORE = 0.12;
/** Seconds before and after an edge of the table in which the sound is searched for the true one. */
const EARLY = 0.05, LATE = 0.06;
/** Silence kept before the first word of a verse. */
const AHEAD = 0.15;
const kept = new Map<string, Ear>();

/** Where words are by the table. */
const start = (segs: Seg[], w: number) => segs.find((s) => s[1] > w)?.[2] ?? 0;
const stop = (segs: Seg[], w: number) => [...segs].reverse().find((s) => s[0] <= w)?.[3] ?? Infinity;

/** Listens to some words of a recording. `segs`: the table of the verse. Without it, all of the recording is these words. */
export function trace(url: string, verse: number, from: number, to: number, segs: Seg[] = []): Ear {
  const { way } = getSettings(), ws = wordsOf(verse), n = ws.length, part = segs.length > 0 && (from > 0 || to < n - 1);
  if (part && engineState().status === 'off') loadEngine(); else wakeEngine();
  const { status } = engineState(), key = [url, from, to, JSON.stringify(way), status === 'ready'].join('|'), old = kept.get(key);
  if (old) return old;
  // To follow a whole verse, nobody waits for the model. Words that are cut out need it, and it answers as soon as it is there.
  const able = status === 'ready' || (part && status === 'loading');
  // With the word before and the one after, or it would not be known where the edges are.
  const a = part ? Math.max(0, from - 1) : from, z = part ? Math.min(n - 1, to + 1) : to;
  const sound = fileOf(url).then((file) => cut(file, part ? Math.max(0, start(segs, a) - MORE) : 0, part ? stop(segs, z) + MORE : undefined, RATE)).then((c) => ({ pcm: mono(c), t0: c.t0, long: c.t1 - c.t0, rate: c.rate }));
  const rough = sound.then(({ pcm, t0, rate }): Span => {
    if (!part) return [0, Infinity];
    if (rate !== RATE) return [from ? start(segs, from) : 0, to < n - 1 ? start(segs, to + 1) : Infinity];
    const edge = (w: number) => between(pcm, start(segs, w) - t0 - EARLY, start(segs, w) - t0 + LATE);
    return [from ? t0 + edge(from).begin : Math.max(0, start(segs, 0) - AHEAD), to < n - 1 ? t0 + edge(to + 1).end : Infinity];
  });
  const full = !able ? Promise.resolve(null) : Promise.all([sound, rough]).then(async ([{ pcm, t0, long, rate }, near]): Promise<Trace | null> => {
    if (long > LONGEST || rate !== RATE) return null;
    const r = await analyse([spell(ws.slice(a, z + 1))], way, pcm.slice());
    if (!r || r.fit < 0.6) return null;
    const out: Trace = { words: new Map(), sounds: new Map(), cut: near };
    const edge = (w: number) => { const x = r.words[w - a]; return x.t0 >= 0 && x.before !== undefined ? between(pcm, x.before, x.t0) : null; };
    if (part && from) { const e = edge(from); if (e) out.cut = [t0 + e.begin, out.cut[1]]; } else if (part && r.words[0].t0 >= 0) out.cut = [Math.max(0, t0 + r.words[0].t0 - AHEAD), out.cut[1]];
    if (part && to < n - 1) { const e = edge(to + 1); if (e) out.cut = [out.cut[0], t0 + e.end]; }
    if (out.cut[1] - out.cut[0] < 0.1) out.cut = near;
    for (const w of r.words) {
      if (w.t0 < 0 || a + w.w < from || a + w.w > to) continue;
      out.words.set(a + w.w, [t0 + w.t0, t0 + w.t1]);
      for (const h of w.holds) out.sounds.set(spot(a + w.w, h.c), [t0 + h.t0, t0 + h.t1]);
      for (const [c, at] of w.bounces) out.sounds.set(spot(a + w.w, c), [t0 + at, t0 + at + 0.12]);
    }
    return out;
  }).catch(() => null);
  const ear = { rough, full };
  rough.catch(() => kept.delete(key));
  kept.set(key, ear);
  if (kept.size > 80) kept.delete(kept.keys().next().value!);
  return ear;
}
