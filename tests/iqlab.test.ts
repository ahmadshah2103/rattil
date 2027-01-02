// Iqlāb is a hummed mīm. Hearing م there is the sound itself, not a rival. Ikhfāʾ still treats a clear nūn or mīm as a slip, and a missing hum is still an omission.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { at, wordsAt } from './quran.ts';
import { say } from './say.ts';
import { frameOf, SYMBOL_ID, V, type Posterior } from '../src/lib/engine/align.ts';
import { judge } from '../src/lib/engine/judge.ts';
import { weigh } from '../src/lib/engine/weigh.ts';
import { timeBreath, levels } from '../src/lib/engine/measure.ts';
import { read } from '../src/lib/tajweed/phonetize.ts';
import type { Word } from '../src/lib/tajweed/text.ts';

const letters = (r: ReturnType<typeof judge>) => r.words.flatMap((w) => w.letters);

/** The model heard `to` wherever it had heard `from`. */
function heardAs(post: Posterior, from: string, to: string): Posterior {
  const lp = post.lp.slice(), a = SYMBOL_ID.get(from)!, b = SYMBOL_ID.get(to)!;
  for (let t = 0; t < post.T; t++) if (lp[t * V + a] > lp[t * V]) { lp[t * V + b] = lp[t * V + a]; lp[t * V + a] = Math.log(1e-7); }
  return { lp, T: post.T };
}

/** Each expected sound once, closely spaced, so a missing hum is as plain as a missing letter. */
function tight(ws: Word[]): { post: Posterior; pcm: Float32Array } {
  const r = read(ws);
  let t = 0.5;
  const atPhone: [number, number][] = [];
  for (const p of r.phones) { atPhone.push([SYMBOL_ID.get(p.s)!, t]); t += 0.11; }
  const T = Math.ceil(frameOf(t + 1)), lp = new Float32Array(T * V).fill(Math.log(1e-7));
  for (let f = 0; f < T; f++) lp[f * V] = Math.log(0.97);
  for (const [id, x] of atPhone) { const f = Math.round(frameOf(x + 0.03)); lp[f * V] = Math.log(0.01); lp[f * V + id] = Math.log(0.97); }
  const pcm = Float32Array.from({ length: Math.ceil((t + 1) * 16000) }, (_, i) => (i / 16000 > 0.5 && i / 16000 < t ? 0.3 : 0.0005) * Math.sin(i * 0.09));
  return { post: { lp, T }, pcm };
}

function dropped(post: Posterior, sym: string): Posterior {
  const lp = post.lp.slice(), a = SYMBOL_ID.get(sym)!;
  for (let t = 0; t < post.T; t++) if (lp[t * V + a] > lp[t * V]) { lp[t * V] = Math.log(0.97); lp[t * V + a] = Math.log(1e-7); }
  return { lp, T: post.T };
}

test('a clean iqlāb or ikhfāʾ is not doubted', () => {
  for (const [s, a] of [[104, 4], [2, 18], [113, 3]] as const) {
    const ws = wordsAt(at(s, a)), { post, pcm } = say(ws), r = judge(ws, post, pcm);
    assert.deepEqual(letters(r), [], `${s}:${a}`);
    assert.ok(r.words.every((w) => w.status === 'ok'), `${s}:${a}`);
  }
});

test('iqlāb heard as a mīm is the hum itself, not a rival', () => {
  for (const [s, a] of [[104, 4], [2, 18]] as const) {
    const ws = wordsAt(at(s, a)), { post, pcm } = say(ws);
    const r = judge(ws, heardAs(post, '۾', 'م'), pcm);
    assert.equal(letters(r).some((l) => l.expected === '۾'), false, `${s}:${a} ${JSON.stringify(letters(r))}`);
    const reading = read(ws), timed = timeBreath(post, levels(pcm), reading.phones, 0, post.T)!;
    const i = reading.phones.findIndex((p) => p.s === '۾');
    const d = weigh(heardAs(post, '۾', 'م'), reading.phones, timed.spots, 0, post.T)[i];
    assert.notEqual(d.other, 'م', `${s}:${a} weighed as ${d.other}`);
  }
});

test('iqlāb said as a clear nūn is still a slip', () => {
  const ws = wordsAt(at(104, 4)), { post, pcm } = say(ws);
  const r = judge(ws, heardAs(post, '۾', 'ن'), pcm);
  assert.ok(letters(r).some((l) => l.expected === '۾' && l.heard === 'ن' && l.kind === 'nasal'));
});

test('ikhfa still treats a clear nūn or a mīm as a rival', () => {
  const ws = wordsAt(at(113, 3)), { post, pcm } = say(ws);
  for (const heard of ['ن', 'م'] as const) {
    const r = judge(ws, heardAs(post, 'ں', heard), pcm);
    assert.ok(letters(r).some((l) => l.expected === 'ں' && l.heard === heard && l.kind === 'nasal'), heard);
  }
  const both = wordsAt(at(2, 18)), x = say(both);
  const r = judge(both, heardAs(x.post, 'ں', 'ن'), x.pcm);
  assert.ok(letters(r).some((l) => l.expected === 'ں' && l.heard === 'ن'));
});

test('a missing iqlāb or ikhfāʾ is still an omission', () => {
  for (const [s, a, sym] of [[104, 4, '۾'], [2, 18, '۾'], [113, 3, 'ں'], [2, 18, 'ں']] as const) {
    const ws = wordsAt(at(s, a)), { post, pcm } = tight(ws);
    const r = judge(ws, dropped(post, sym), pcm);
    assert.ok(letters(r).some((l) => l.expected === sym && l.heard === '' && l.kind === 'nasal'), `${s}:${a} ${sym} ${JSON.stringify(letters(r))}`);
  }
});

test('a faint missing ikhfāʾ is still noted, a faint missing iqlāb is left to the clock', () => {
  // Default spacing holds the nasal longer, so a dropped peak scores under the ordinary omission limit (8) and over the hum limit (−5).
  for (const [s, a] of [[113, 3], [2, 18]] as const) {
    const ws = wordsAt(at(s, a)), { post, pcm } = say(ws);
    const r = judge(ws, dropped(post, 'ں'), pcm);
    assert.ok(letters(r).some((l) => l.expected === 'ں' && l.heard === '' && l.kind === 'nasal'), `${s}:${a} ${JSON.stringify(letters(r))}`);
  }
  for (const [s, a] of [[104, 4], [2, 18]] as const) {
    const ws = wordsAt(at(s, a)), { post, pcm } = say(ws);
    const r = judge(ws, dropped(post, '۾'), pcm);
    assert.equal(letters(r).some((l) => l.expected === '۾'), false, `${s}:${a} ${JSON.stringify(letters(r))}`);
  }
});
