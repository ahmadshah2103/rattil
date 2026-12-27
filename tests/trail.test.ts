// What is written down while somebody recites on and on: each verse under its own name, also when they turned to another place in between.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Aside, Live } from '../src/lib/engine/live.ts';
import { courseFrom } from '../src/lib/heart.ts';
import { idx, setQuran } from '../src/lib/quran.ts';
import { Trail, wrongOf } from '../src/lib/trail.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const A = idx(112, 1), B = idx(114, 1), a = courseFrom({ v: A, w: 0 }), b = courseFrom({ v: B, w: 0 });
const aside = (from: number, n: number) => ({ from, result: { fit: 0.9, pace: 0.2, words: Array.from({ length: n }, (_, w) => ({ w, holds: [], letters: [], bounces: [] })) } }) as unknown as Aside;
const first = (c: typeof a, v: number) => c.words.findIndex((x) => x.v === v && x.w === 0);

test('each verse is noted under its own number', () => {
  const t = new Trail('along', a);
  t.aside(aside(first(a, A), 4), 0); t.aside(aside(first(a, A + 1), 2), 0);
  assert.deepEqual(t.said().map((x) => [x.v, x.words]), [[A, [0, 1, 2, 3]], [A + 1, [0, 1]]]);
  assert.equal(t.said().length, 0); // each only once
});

test('what turns out to belong elsewhere is not noted for the old place', () => {
  const t = new Trail('along', a), begins = first(a, A + 1);
  t.aside(aside(first(a, A), 4), 0); t.aside(aside(begins, 2), 0);
  t.turned(b, begins);
  t.aside(aside(first(b, B), 4), 1);
  assert.deepEqual(t.said().map((x) => x.v), [A, B]);
});

test('a word that is doubted twice is noted once, and with its letter where one was heard', () => {
  const at = first(a, A), live = { slips: [{ w: at, t: 100, kind: 'other', mended: false }, { w: at, t: 100, kind: 'other', mended: true, odd: { c: 0, other: 'ك' } }, { w: at + 2, t: 200, kind: 'skipped', mended: false }, { w: 9e5, t: 1, kind: 'other', mended: false }] } as unknown as Live;
  assert.deepEqual(wrongOf(live, a), [[A, 0, 'other', true, 0, 'ك'], [A, 2, 'skipped', false]]);
});
