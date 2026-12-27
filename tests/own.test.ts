// One's own recordings of a verse: where it is in a long one, and what is left when something is cut out.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { moved, rest, without } from '../src/lib/cut.ts';
import { ownOf, stretches } from '../src/lib/own.ts';
import { idx, setQuran } from '../src/lib/quran.ts';
import { shorter, type Heard, type Sample } from '../src/lib/samples.ts';
import type { Attempt } from '../src/lib/store.ts';
import { DEFAULT_WAY } from '../src/lib/tajweed/phonetize.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const V = idx(112, 1), said = (v: number, t: number, n: number): Heard[] => Array.from({ length: n }, (_, w) => [v, w, t + w * 0.5, t + w * 0.5 + 0.4, 1]);
const sample = (words: Heard[], more: Partial<Sample> = {}): Sample => ({ id: 1.7e12, kind: 'along', ears: '', way: DEFAULT_WAY, pace: 0.2, seconds: 60, words, doubts: [], answers: [], ...more });
const attempt = (more: Partial<Attempt> = {}): Attempt => ({ id: 1.7e12, verse: V, to: V, part: 0, mode: 'practice', words: 4, good: 4, rules: {}, tip: '', pace: 0.2, seconds: 5, audio: true, ...more });

test('cutting takes out what it should, wherever the stretches are', () => {
  const pcm = new Int16Array(16000 * 4).map((_, i) => Math.floor(i / 16000));
  assert.deepEqual([...new Set(without(pcm, [[1, 2]]))], [0, 2, 3]);
  assert.equal(without(pcm, [[0, 1], [3, 9]]).length, 32000);
  assert.equal(without(pcm, [[1, 2.5], [2, 3]]).length, 32000); // they overlap
  assert.equal(rest(4, [[0, 1], [3, 9]]), 2);
  assert.equal(moved(2.5, [[0, 1], [3, 4]]), 1.5);
  assert.equal(moved(0.5, [[0, 1]]), null);
});

test('a verse is found in a long recording, each time it was said', () => {
  const x = sample([...said(V, 1, 4), ...said(V + 1, 4, 2), ...said(V, 40, 4)]), s = stretches(x, V);
  assert.equal(s.length, 2);
  assert.ok(s[0][0] > 0.8 && s[0][0] < 1 && s[0][1] > 2.9 && s[0][1] < 4, String(s[0]));
  assert.ok(s[1][0] > 30 && s[1][1] < 43);
  assert.equal(stretches(x, V + 2).length, 0);
  // Going back within the verse is still the same time.
  assert.equal(stretches(sample([...said(V, 1, 4), ...said(V, 5, 4)]), V).length, 1);
});

test('a verse that is cut out takes its words and doubts along, and the rest keeps its time', () => {
  const x = sample([...said(V, 1, 4), ...said(V + 1, 4, 2)], { seconds: 6, doubts: [{ v: V, w: 1, t: 1.6, kind: 'other', mended: false }, { v: V + 1, w: 0, t: 4.1, kind: 'other', mended: false }], answers: [{ v: V, w: 1, is: 'right' }] }), [[a, b]] = stretches(x, V), y = shorter(x, [[a, b]]);
  assert.deepEqual(y.words.map((w) => w[0]), [V + 1, V + 1]);
  assert.ok(Math.abs(y.words[0][2] - (4 - (b - a))) < 0.01);
  assert.deepEqual([y.doubts.length, y.answers.length], [1, 0]);
  assert.ok(Math.abs(y.seconds - (6 - (b - a))) < 0.02);
});

test('the same moment is listed once, the latest first', () => {
  const a = attempt(), old = attempt({ id: 1.6e12, mode: 'memory', to: V + 3 }), silent = attempt({ id: 1.65e12, audio: false }), both = sample(said(V, 0, 4), { id: 1.7e12 + 900, kind: 'recite', seconds: 5 }), along = sample(said(V, 3, 4), { id: 1.69e12 });
  const list = ownOf(V, [old, silent, a], [both, along]);
  assert.deepEqual(list.map((x) => [x.kept, x.how, x.to]), [['attempt', 'practice', V], ['sample', 'along', V], ['attempt', 'memory', V + 3]]);
  assert.equal(ownOf(V + 3, [old, a], [both]).length, 1);
});
