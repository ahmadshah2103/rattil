// What the journal knows, as it can be read in the app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { daysOf, soundOf, sumsOf } from '../src/lib/diary.ts';
import type { Doing, Entry } from '../src/lib/journal.ts';
import { idx, setQuran } from '../src/lib/quran.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const T = new Date(2026, 11, 26, 9, 0).getTime(), MIN = 60_000, V = idx(2, 18);
const on = (at: number, d: Doing): Entry => ({ ...d, at, in: '' }) as Entry;
const recite = (more: object = {}): Doing => ({ kind: 'recite', v: V, from: 0, to: 5, heart: false, free: false, some: false, fit: 0.9, seconds: 6, pace: 0.2, again: [], wrong: [], holds: [], letters: [], rules: {}, ...more }) as Doing;
const along = (v: number, to: number, more: object = {}): Doing => ({ kind: 'along', v, to, words: 10, seconds: 30, pace: 0.2, again: [], wrong: [], ...more }) as Doing;
const ask = (more: object = {}): Doing => ({ kind: 'ask', of: 'w:1', what: 'meaning', by: 'choice', right: true, tries: 1, ms: 900, ...more }) as Doing;

test('what goes on where the last one ended is one thing, and anything else is another', () => {
  const [day] = daysOf([on(T, along(V, V + 1)), on(T + MIN, along(V + 2, V + 3)), on(T + 2 * MIN, along(idx(36, 1), idx(36, 3))), on(T + 40 * MIN, along(idx(36, 4), idx(36, 5)))]);
  assert.deepEqual(day.deeds.map((x) => [x.v, x.to, x.n]), [[idx(36, 4), idx(36, 5), 10], [idx(36, 1), idx(36, 3), 10], [V, V + 3, 20]]);
  assert.equal(day.recited, 120);
});

test('the last day comes first, and midnight parts them', () => {
  const days = daysOf([on(T, ask()), on(T + 14.9 * 60 * MIN, ask()), on(T + 15.1 * 60 * MIN, ask({ right: false }))]);
  assert.deepEqual(days.map((d) => d.deeds.reduce((n, x) => n + x.n, 0)), [1, 2]);
  assert.ok(days[0].day > days[1].day);
});

test('words are counted as right when nothing was wrong with them', () => {
  const s = sumsOf([on(T, recite({ wrong: [[1, 'other']], letters: [[2, 'letter', 'ق', 'ك'], [2, 'nasal', 'م', 'م'], [3, 'bounce', 'د', '']] })), on(T + MIN, along(V, V, { wrong: [[V, 1, 'other', false]], again: [[V, 4]] })), on(T + 2 * MIN, along(V, V, { again: [[V, 4]] }))]);
  assert.deepEqual([s.words, s.right, s.recited], [26, 23, 66]); // a missing bounce makes no other word of it
  assert.deepEqual(s.hard, [{ v: V, w: 1, n: 2 }]);
  assert.deepEqual(s.again, [{ v: V, w: 4, n: 2 }]);
});

test('a verse that did not fit counts for nothing, and neither does a word they say was right', () => {
  assert.equal(daysOf([on(T, recite({ fit: 0.2 }))]).length, 0);
  assert.equal(sumsOf([on(T, recite({ fit: 0.2 }))]).words, 0);
  const wrong = { wrong: [[V, 1, 'other', false]] };
  assert.deepEqual(sumsOf([on(T, along(V, V, wrong)), on(T + MIN, along(V, V, wrong)), on(T + 2 * MIN, { kind: 'right', words: [[V, 1]] } as unknown as Doing)]).hard, []);
});

test('answers: how many were right, and how many were chosen where they could have been written', () => {
  const s = sumsOf([on(T, ask()), on(T, ask({ own: true })), on(T, ask({ by: 'keys', right: false })), on(T, ask({ by: 'voice' }))]);
  assert.deepEqual([s.asked, s.answered, s.own, s.chosen], [4, 3, 2, 1]);
});

test('how the verses of a recitation were said is found beside it, not what was said another time', () => {
  const said = (at: number, v: number) => on(at, { kind: 'tajweed', v, words: [0], fit: 0.9, pace: 0.2, holds: [], letters: [], rules: {} } as Doing), all = [said(T, V), said(T, V + 9), said(T - 90 * MIN, V), on(T, along(V, V + 1))];
  assert.equal(soundOf(all, daysOf(all)[0].deeds[0]).length, 1);
});
