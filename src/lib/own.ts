// The recordings somebody has of a verse. Some are of this verse alone, others go over many verses, and of those only a stretch belongs to
// it. Each can be heard, cut shorter, and deleted, without what was reached going away with it.
import { useMemo } from 'react';
import { pieces, VERSES } from './quran.ts';
import { allSamples, cutSample, soundOf, useSamples, type Sample } from './samples.ts';
import { allAttempts, cutRecording, recording, useAttempts, type Attempt } from './store.ts';
import { RATE } from './engine/measure.ts';

/** `from`, `until`: the stretch of the recording, in seconds. `v`, `to`: the verses that are in it. `part`: of a long verse, or −1. `how`: judged at once, by heart, or along with the mushaf. */
export interface Own { key: string; kept: 'attempt' | 'sample'; id: number; from: number; until: number; v: number; to: number; part: number; how: Attempt['mode'] }
/** Around the words so much is heard as well, in seconds: a last vowel dies away slowly. */
const BEFORE = 0.15, AFTER = 0.4;
/** After so many seconds without a word of the verse, they had been elsewhere. */
const APART = 20;

/** Where in a long recording a verse was said, as often as it was. */
export function stretches(x: Pick<Sample, 'words' | 'seconds'>, v: number): [from: number, until: number][] {
  const out: [number, number][] = [], ws = [...x.words].sort((a, b) => a[2] - b[2]);
  let last = -Infinity;
  ws.forEach(([u, w, a, b], k) => {
    if (u !== v || w < 0) return;
    // Between two words that belong to different verses, the pause is shared.
    const was = ws[k - 1], next = ws[k + 1], from = Math.max(0, was ? Math.max((was[3] + a) / 2, a - BEFORE) : a - BEFORE), until = Math.min(x.seconds, next && next[0] !== v ? Math.min((b + next[2]) / 2, b + AFTER) : b + AFTER), here = out[out.length - 1];
    if (here && a - last < APART && was?.[0] === v) here[1] = Math.max(here[1], until); else out.push([Math.min(from, a), Math.max(until, b)]);
    last = b;
  });
  return out;
}
const HOW = { recite: 'practice', heart: 'memory', along: 'along' } as const;
/** The same moment is in both stores when recordings are kept for training as well. */
const twin = (a: Attempt, list: Sample[]) => list.find((x) => x.kind === 'recite' && Math.abs(x.id - a.id) < 5000 && x.words.some((w) => w[0] === a.verse));

/** All recordings of a verse, the latest first. */
export function ownOf(v: number, attempts = allAttempts(), samples = allSamples()): Own[] {
  const mine = attempts.filter((a) => a.audio && a.verse <= v && a.to >= v), twins = new Set(mine.map((a) => twin(a, samples)?.id));
  return [
    ...mine.map((a): Own => ({ key: `a${a.id}`, kept: 'attempt', id: a.id, from: 0, until: a.seconds, v: a.verse, to: a.to, part: pieces(a.verse).length > 1 && a.mode === 'practice' ? a.part : -1, how: a.mode })),
    ...samples.filter((x) => !twins.has(x.id)).flatMap((x) => stretches(x, v).map(([from, until]): Own => ({ key: `s${x.id}/${from.toFixed(1)}`, kept: 'sample', id: x.id, from, until, v, to: v, part: -1, how: HOW[x.kind] }))),
  ].sort((a, b) => b.id + b.from * 1000 - a.id - a.from * 1000);
}
export function useOwn(v: number): Own[] { const a = useAttempts(), turn = useSamples(); return useMemo(() => (v < 0 ? [] : ownOf(v)), [v, a, turn]); }

/** Every verse there is a recording of, the last recited one first, and how much there is in all, in seconds. */
export function useAllOwn(): { verses: { v: number; n: number; last: number }[]; seconds: number } {
  const attempts = useAttempts(), turn = useSamples();
  return useMemo(() => {
    const samples = allSamples(), of = new Map<number, { a: Attempt[]; x: Sample[] }>(), at = (v: number) => { let o = of.get(v); if (!o) of.set(v, (o = { a: [], x: [] })); return o; };
    for (const a of attempts) if (a.audio) for (let v = a.verse; v <= a.to && v < VERSES; v++) at(v).a.push(a);
    for (const x of samples) for (const v of new Set(x.words.flatMap((w) => (w[1] >= 0 ? [w[0]] : [])))) at(v).x.push(x);
    const verses = [...of].map(([v, { a, x }]) => { const l = ownOf(v, a, x); return { v, n: l.length, last: l[0]?.id ?? 0 }; }).filter((x) => x.n).sort((a, b) => b.last - a.last || a.v - b.v);
    return { verses, seconds: samples.reduce((n, x) => n + x.seconds, 0) + attempts.reduce((n, a) => n + (a.audio ? a.seconds : 0), 0) };
  }, [attempts, turn]);
}

export async function pcmOf(o: Own): Promise<Int16Array | null> {
  const all = await (o.kept === 'attempt' ? recording(o.id) : soundOf(o.id));
  return all && (o.kept === 'attempt' ? all : all.slice(Math.round(o.from * RATE), Math.round(o.until * RATE)));
}
/** Keeps only what is between two seconds of this stretch. */
export async function trim(o: Own, a: number, b: number): Promise<void> {
  const gone: [number, number][] = [[o.from, o.from + a], [o.from + b, o.until]];
  await cut(o, gone.filter(([a, b]) => b - a > 0.01));
}
export const remove = (o: Own) => cut(o, [[o.from, o.until]]);
async function cut(o: Own, gone: [number, number][]) {
  if (!gone.length) return;
  if (o.kept === 'sample') return cutSample(o.id, gone);
  const a = allAttempts().find((x) => x.id === o.id), other = a && twin(a, allSamples());
  await cutRecording(o.id, gone);
  if (other) await cutSample(other.id, gone);
}
