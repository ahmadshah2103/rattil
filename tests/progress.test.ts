// When a rule comes back for practice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDue, standings, type Attempt } from '../src/lib/store.ts';

const day = (n: number) => new Date(2026, 2, 20 + n, 18, 30).getTime(); // the clocks change in many places within these days
const said = (n: number, right: number): Attempt => ({ id: day(n), verse: 1, to: 1, part: 0, mode: 'practice', words: 3, good: 3, rules: { ghunnah: [right, 1] }, tip: '', pace: 0.25, seconds: 5, audio: false });

test('a rule comes back after 1, 3, 7 and 30 days while it goes well', () => {
  const list: Attempt[] = [];
  let n = 0;
  for (const gap of [1, 3, 7, 30]) {
    list.push(said(n, 1));
    const s = standings(list)[0];
    assert.equal(isDue(s, day(n + gap - 1)), false, `too early after ${gap}`);
    assert.equal(isDue(s, day(n + gap)), true, `not back after ${gap}`);
    n += gap;
  }
});
test('a slip brings it back the next day', () => {
  const s = standings([said(0, 1), said(1, 1), said(4, 0)])[0];
  assert.equal(isDue(s, day(4)), false);
  assert.equal(isDue(s, day(5)), true);
});
test('more practice on the same day does not push it away', () => {
  assert.equal(standings([said(0, 1), said(0, 1), said(0, 1)])[0].due, standings([said(0, 1)])[0].due);
});
