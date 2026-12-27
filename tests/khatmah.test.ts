// Khatmahs: the bookmark, what is set for a day, and the way back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { allKhatmahs, begin, forgetKhatmahs, khatmahOf, khatmahsFrom, lastDay, leftToday, pageAt, perDay, readTo, set, takes, undo } from '../src/lib/khatmah.ts';
import { firstOf, lastOf, VERSES, setQuran } from '../src/lib/quran.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const day = (n: number, hour = 9) => new Date(2027, 0, 1 + n, hour).getTime(), DAY0 = day(0);
beforeEach(() => forgetKhatmahs());

test('so many pages a day, and the day it ends', () => {
  assert.equal(perDay({ pages: 20 }, 0, DAY0), 20);
  assert.equal(perDay({ until: day(29, 0) }, 0, DAY0), 21); // 604 pages in 30 days
  assert.equal(perDay({ until: day(0, 0) }, 0, DAY0), 604);
  assert.equal(perDay({ until: day(-5, 0) }, 0, DAY0), 604); // the day has passed: what is left is for today
  assert.equal(perDay(null, 0, DAY0), 0);
  assert.equal(lastDay({ pages: 20 }, 0, DAY0), day(30, 0));
  assert.equal(lastDay({ until: day(29, 0) }, 0, DAY0), day(28, 0)); // 21 a day is a little more than it takes
});
test('what is set for a day stays the same on that day, and is counted anew on the next', () => {
  const k = begin('Mine', 1, { until: day(9, 0) }, DAY0), now = () => khatmahOf(k.id)!; // 61 pages a day
  assert.deepEqual(leftToday(now(), DAY0), { left: 61, of: 61 });
  readTo(k.id, firstOf(2), 'read', 20_000, DAY0);
  assert.deepEqual(leftToday(now(), DAY0), { left: 60, of: 61 });
  readTo(k.id, firstOf(70), 'read', 0, DAY0 + 1);
  assert.equal(leftToday(now(), DAY0).left, 0);
  assert.equal(leftToday(now(), day(1)).of, Math.ceil((604 - 69) / 9)); // they are ahead, so it is less
  assert.equal(leftToday(now(), day(6)).of, Math.ceil((604 - 69) / 4)); // days without reading: more
});
test('a step can be taken back, also the last one', () => {
  const k = begin('', 604, null, DAY0);
  readTo(k.id, VERSES, 'read', 9000, DAY0 + 5);
  assert.equal(khatmahOf(k.id)!.done, DAY0 + 5);
  assert.equal(pageAt(khatmahOf(k.id)!), 604);
  undo(k.id);
  assert.equal(khatmahOf(k.id)!.at, firstOf(604));
  assert.equal(khatmahOf(k.id)!.done, 0);
  undo(k.id); // there is nothing more
  assert.equal(khatmahOf(k.id)!.at, firstOf(604));
});
test('several go on side by side, the one that was read last comes first, and the finished ones last', () => {
  const a = begin('a', 1, null, DAY0), b = begin('b', 1, null, DAY0 + 1), c = begin('c', 604, null, DAY0 + 2);
  readTo(a.id, firstOf(3), 'read', 0, DAY0 + 9); readTo(c.id, VERSES, 'read', 0, DAY0 + 10);
  assert.deepEqual(allKhatmahs().map((k) => k.name), ['a', 'b', 'c']);
  set(b.id, { name: 'With tafsir', goal: { pages: 2 } }, DAY0 + 11);
  assert.deepEqual(leftToday(khatmahOf(b.id)!, DAY0 + 11), { left: 2, of: 2 });
  assert.equal(khatmahOf(a.id)!.at, firstOf(3));
});
test('a page takes some time to read, and a glance is none', () => {
  const t = takes(firstOf(230), lastOf(230) + 1);
  assert.ok(t > 12_000 && t < 26_000, String(t));
  assert.ok(takes(firstOf(604), VERSES) < 9000);
});
test('what is damaged in the store is left out', () => {
  const k = begin('a', 1, { pages: 3 }, DAY0);
  assert.deepEqual(khatmahsFrom([k, { ...k, at: 9999 }, { ...k, goal: { pages: 0 } }, null, 'x']), [k]);
});
