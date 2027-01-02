// The end of an ayah may be stopped on or run into the next. The judge keeps the stop unless the connected form fits clearly better.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { at, wordsAt } from './quran.ts';
import { say } from './say.ts';
import { SYMBOL_ID, V, type Posterior } from '../src/lib/engine/align.ts';
import { judge } from '../src/lib/engine/judge.ts';
import { read } from '../src/lib/tajweed/phonetize.ts';

const letters = (r: ReturnType<typeof judge>) => r.words.flatMap((w) => w.letters);
const notes = (r: ReturnType<typeof judge>) => r.words.flatMap((w) => [
  ...w.letters.map((l) => `${l.kind}/${l.expected}>${l.heard}`),
  ...w.holds.filter((h) => h.verdict !== 'ok').map((h) => `${h.rule} ${h.verdict}`),
]);

function dropped(post: Posterior, sym: string): Posterior {
  const lp = post.lp.slice(), a = SYMBOL_ID.get(sym)!;
  for (let t = 0; t < post.T; t++) if (lp[t * V + a] > lp[t * V]) { lp[t * V] = Math.log(0.97); lp[t * V + a] = Math.log(1e-7); }
  return { lp, T: post.T };
}

test('a stopped recitation of a short ayah is still judged as a stop', () => {
  for (const [s, a] of [[112, 1], [112, 2], [104, 4], [77, 1], [1, 1]] as const) {
    const ws = wordsAt(at(s, a)), { post, pcm } = say(ws), r = judge(ws, post, pcm);
    assert.deepEqual(notes(r), [], `${s}:${a}`);
    assert.ok(r.words.every((w) => w.status === 'ok'), `${s}:${a}`);
  }
  const ahad = wordsAt(at(112, 1)), stopped = say(ahad);
  assert.equal(judge(ahad, stopped.post, stopped.pcm).words.at(-1)!.bounces.length, 1);
});

test('running on at the end of a short ayah is not a missing bounce, a changed ta marbuta, or a short madd iwad', () => {
  for (const [s, a] of [[112, 1], [112, 2], [104, 4], [77, 1], [108, 1], [1, 1], [111, 5]] as const) {
    const ws = wordsAt(at(s, a)), { post, pcm } = say(ws, undefined, { secs: 1 }, 0.25, true), r = judge(ws, post, pcm);
    assert.deepEqual(notes(r), [], `${s}:${a} ${JSON.stringify(notes(r))}`);
    assert.ok(r.words.every((w) => w.status === 'ok'), `${s}:${a}`);
  }
  // 112:1 run on: أَحَدُن, with no qalqalah. 104:4 run on: the ta of the ta marbuta. 77:1 run on: tanwin, not madd iwad.
  assert.equal(read(wordsAt(at(112, 1)), { open: true }).phones.some((p) => p.kind === 'bounce'), false);
  assert.ok(read(wordsAt(at(104, 4)), { open: true }).phones.some((p) => p.s === 'ت'));
  assert.equal(read(wordsAt(at(77, 1)), { open: true }).holds.some((h) => h.note === 'iwad'), false);
});

test('a missing bounce at a real stop is still noticed', () => {
  const ws = wordsAt(at(112, 1)), { post, pcm } = say(ws);
  const r = judge(ws, dropped(post, 'ڇ'), pcm);
  assert.ok(letters(r).some((l) => l.kind === 'bounce' && l.expected === 'ڇ'), JSON.stringify(letters(r)));
});

test('ayahs whose stop and run-on sound the same keep the stop', () => {
  const ws = wordsAt(at(112, 3));
  assert.deepEqual(read(ws).phones.map((p) => p.s), read(ws, { open: true }).phones.map((p) => p.s));
  const stopped = say(ws), connected = say(ws, undefined, { secs: 1 }, 0.25, true);
  assert.deepEqual(notes(judge(ws, stopped.post, stopped.pcm)), []);
  assert.deepEqual(notes(judge(ws, connected.post, connected.pcm)), []);
  assert.equal(judge(ws, stopped.post, stopped.pcm).words.flatMap((w) => w.bounces).length, 2);
});
