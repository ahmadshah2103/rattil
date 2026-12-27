// What was stored may be damaged, or come from another version. The app has to start all the same, and nothing that fits may be lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attemptsFrom, DEFAULTS, settingsFrom, type Attempt, type Settings } from '../src/lib/store.ts';
import { keptFrom } from '../src/lib/arabic/memory.ts';
import { saidOf } from '../src/lib/journal.ts';
import type { Result, WordResult } from '../src/lib/engine/judge.ts';

const from = (x: unknown) => settingsFrom(JSON.stringify(x));
const mine: Settings = {
  ...DEFAULTS, lead: 'arabic', theme: 'dark', size: 1.15, hidden: ['two'], city: { name: 'Lahore', lat: 31.55, lon: 74.34, tz: 'Asia/Karachi', cc: 'PK' }, tune: { fajr: 2 }, at: 6235, places: [1, 604],
  lessons: { mim: 1.7e12 }, steps: { '1.2-4': 1.7e12 }, books: { tafsir: 'v1' }, journal: false, way: { munfasil: 5, muttasil: 5, arid: 6 },
};

test('settings that fit are taken as they are', () => { assert.deepEqual(from(mine), mine); assert.deepEqual(from({ since: 3 }), DEFAULTS); });
test('whatever stands in the place of a setting, the rest stays', () => {
  const odd: unknown[] = [null, 'x', -1, 1.5, 1e9, true, [], {}, [null], { x: null }, [[]], { munfasil: 3 }, { name: 'x' }, { fajr: 'x' }];
  for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) for (const x of odd) {
    const s = from({ ...mine, [k]: x });
    for (const o of Object.keys(DEFAULTS) as (keyof Settings)[]) if (o !== k && k !== 'since') assert.deepEqual(s[o], mine[o], `${k} = ${JSON.stringify(x)} changed ${o}`);
    assert.equal(typeof s[k], typeof DEFAULTS[k], `${k} = ${JSON.stringify(x)} is ${JSON.stringify(s[k])}`);
    assert.equal(Array.isArray(s[k]), Array.isArray(DEFAULTS[k]));
    if (DEFAULTS[k] !== null) assert.notEqual(s[k], null);
  }
});
test('a damaged store is an empty one', () => { for (const x of ['', '{', 'null', '3', '"x"', '[]', '{"at":', null]) assert.deepEqual(settingsFrom(x), DEFAULTS); });
test('settings of older versions', () => {
  assert.equal(from({ font: 'clear' }).font, DEFAULTS.font);
  assert.equal(from({ font: 'clear', since: 1 }).font, 'clear');
  assert.equal(from({ asr: 'standard', since: 2 }).asr, '');
  assert.equal(from({ asr: 'standard', since: 3 }).asr, 'standard');
});

const a: Attempt = { id: 1.7e12, verse: 5, to: 5, part: 0, mode: 'practice', words: 4, good: 3, rules: { ghunnah: [1, 2] }, tip: ['Hold ', { la: 'n', ar: 'ن' }], pace: 0.21, seconds: 6.2, audio: true };
test('attempts that fit are kept, one by one', () => {
  assert.deepEqual(attemptsFrom([a, null, { ...a, verse: 6236 }, { ...a, id: 'x' }, { ...a, mode: 'other' }]), [a]);
  assert.deepEqual(attemptsFrom([{ ...a, tip: { x: 1 }, rules: { ghunnah: [1], other: [1, 1], ikhfa: [2, 2] } }]), [{ ...a, tip: '', rules: { ikhfa: [2, 2] } }]);
  assert.deepEqual(attemptsFrom(null), []);
});
test('what was learned survives a copy, also what never comes back', () => {
  const list = [{ id: 'w:Alla`h', s: 3.2, d: 5, last: 1.7e12, due: 1.71e12, n: 2, lost: 0 }, { id: 'v:3', s: 0, d: 0, last: 1.7e12, due: Infinity, n: 1, lost: 0 }];
  assert.deepEqual(keptFrom(JSON.parse(JSON.stringify(list))), list);
  assert.deepEqual(keptFrom([{ id: 'w:x' }, 3, null]), []);
});

test('the journal says what was said again, left out, held too short and said otherwise', () => {
  const word = (w: number, x: Partial<WordResult>): WordResult => ({ w, status: 'ok', t0: w, t1: w + 1, times: 1, holds: [], letters: [], bounces: [], ...x });
  const hold = (counts: number, verdict: 'ok' | 'short') => ({ rule: 'muttasil' as const, kind: 'madd' as const, c: 2, target: 4, allowed: [4], counts, verdict, t0: 0, t1: 1 });
  const r: Result = { words: [word(0, { times: 3 }), word(1, { holds: [hold(2.13, 'short'), hold(4, 'ok')] }), word(2, { status: 'missed', times: 0 }), word(3, { letters: [{ c: 0, expected: 'q', heard: 'k', kind: 'letter', sure: 1 }] }), word(4, { status: 'unsaid', times: 0 })], breaths: [], extra: [], pace: 0.20049, fit: 0.9123, seconds: 7.123 };
  const x = { v: 7, from: 10, to: 14, heart: false, free: true, some: false, rules: {} };
  const s = saidOf(r, x);
  assert.deepEqual([s.again, s.wrong, s.holds, s.letters], [[[10, 3]], [[12, 'missed'], [14, 'unsaid']], [[11, 'muttasil', 4, 2.1]], [[13, 'letter', 'q', 'k']]]);
  assert.deepEqual([s.fit, s.seconds, s.pace], [0.91, 7.1, 0.2]);
  assert.deepEqual(saidOf(r, { ...x, some: true }).wrong, [[12, 'missed']]); // of the words that were not asked for this time, nothing is said
});
