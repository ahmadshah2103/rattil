// What is remembered of recitations from memory: how often, and where they failed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Doing, Entry } from '../src/lib/journal.ts';
import { alike, Recall } from '../src/lib/lapses.ts';
import { beginRound, exposed, forgetHifz, nextUp, prove } from '../src/lib/hifz.ts';
import { idx, setQuran, wordsOf } from '../src/lib/quran.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const v = idx(67, 5), day = (n: number) => new Date(2027, 0, 1 + n, 9).getTime();
const all = (...list: [number, Doing][]) => { const r = new Recall(); for (const [n, e] of list) r.add({ at: day(n), in: '', ...e } as Entry); return r; };
const said = (slips = 0, peeks = 0): Doing => ({ kind: 'hifz', v, how: slips ? 'doubt' : peeks ? 'lost' : 'clean', cold: true, slips, peeks });
const wrong = (w: number, how: 'skipped' | 'other', ...letter: [number, string] | []): Doing => ({ kind: 'heart', v, to: v, words: 10, seconds: 9, pace: 0.2, again: [], wrong: [[v, w, how, false, ...letter] as never] });

test('it counts how often a verse was said, on how many days, and how often all of it was right', () => {
  const r = all([0, said()], [0, said(1)], [3, said()]);
  assert.deepEqual(r.verses.get(v), { times: 3, clean: 2, days: 2, last: day(3) });
  assert.deepEqual(r.across(v - 1, v + 1), { verses: 1, times: 3, clean: 2, days: 2, last: day(3) });
});
test('each kind of mistake is told apart, and the word that fails most often comes first', () => {
  const r = all([0, wrong(2, 'skipped')], [1, wrong(4, 'other')], [2, wrong(4, 'other', 1, 'د')], [3, { kind: 'peek', v, w: 0 }], [3, { kind: 'strayed', v, w: 6, to: idx(37, 6), tw: 3 }]), { open } = r.weak();
  assert.deepEqual(open.map((x) => [x.w, x.log.map((y) => y.is)]), [[4, ['other', 'letter']], [0, ['look']], [6, ['mixed']], [2, ['left']]]);
  assert.equal(open[0].heard, 'د'); assert.equal(open[2].to, idx(37, 6));
  assert.deepEqual(r.weakIn(v).map((x) => x.w), [0, 2, 4, 6]);
});
test('after three times without it a mistake is overcome, and it can come back', () => {
  const list: [number, Doing][] = [[0, said(1)], [0, wrong(2, 'skipped')], [1, said()], [2, said()]];
  assert.equal(all(...list).weak().open.length, 1);
  assert.deepEqual(all(...list, [3, said()]).weak(), { open: [], over: 1 });
  assert.equal(all(...list, [3, said()], [4, wrong(2, 'skipped')]).weak().open[0].log.length, 2);
});
test('what they say was right is no mistake', () => {
  assert.equal(all([0, wrong(2, 'skipped')], [0, { kind: 'right', words: [[v, 2]] }]).weak().open.length, 0);
  assert.equal(all([0, wrong(2, 'skipped')], [1, wrong(2, 'other')], [1, { kind: 'right', words: [[v, 2]] }]).weak().open[0].log.length, 1);
});
test('verses hidden in Recite count too, but how they were pronounced does not', () => {
  const e: Doing = { kind: 'recite', v, from: 0, to: wordsOf(v).length - 1, heart: true, free: true, some: false, fit: 0.9, seconds: 9, pace: 0.2, again: [], wrong: [[3, 'missed']], holds: [[1, 'madd_4' as never, 4, 2]], letters: [[2, 'letter', 'd', 'D']], rules: {} };
  const r = all([0, e]);
  assert.deepEqual(r.weak().open.map((x) => [x.w, x.log[0].is]), [[3, 'left']]); assert.equal(r.verses.get(v)!.times, 1);
  assert.equal(all([0, { ...e, heart: false }]).verses.size, 0);
});
test('two places are alike when the same words stand before both', () => {
  assert.ok(alike({ v: idx(2, 35), w: 8 }, { v: idx(7, 19), w: 6 })); // “and eat from it wherever you will”
  assert.ok(!alike({ v: idx(67, 5), w: 0 }, { v: idx(112, 1), w: 0 }));
});
test('one passage follows the other, each once', () => {
  forgetHifz();
  const mine = [idx(67, 5), idx(78, 3), idx(90, 2)];
  for (const [k, x] of mine.entries()) prove([{ v: x, slips: 3, peeks: 0 }], Date.now() - (9 + k) * 864e5 - 9e5, Date.now() - (9 + k) * 864e5);
  beginRound('due');
  const first = nextUp(mine[0])!, second = nextUp(first)!;
  assert.deepEqual([mine[0], first, second].sort((a, b) => a - b), mine); assert.equal(nextUp(second), null);
  beginRound('weak', [5, 9]); assert.deepEqual([nextUp(2), nextUp(5), nextUp(9)], [5, 9, null]);
  exposed(0, 0);
});
