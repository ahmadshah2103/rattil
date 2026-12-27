// What counts as known by heart, and what is only practice.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { allKnown, amend, due, exposed, forgetHifz, howOf, knownFrom, pageStage, prove, stage, sums, tell, trial, untell, upNext } from '../src/lib/hifz.ts';
import { firstOf, idx, lastOf, setQuran, VERSES } from '../src/lib/quran.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const at = (n: number, hour = 9) => new Date(2027, 0, 1 + n, hour).getTime(), v = idx(67, 5);
const say = (t: number, slips = 0, peeks = 0, verse = v) => prove([{ v: verse, slips, peeks }], t - 60_000, t).get(verse) ?? 'practice';
const lastOfSurah = (n: number) => (n < 114 ? idx(n + 1, 1) : VERSES) - idx(n, 1);
beforeEach(() => forgetHifz());

test('it takes three separate days, some of them apart', () => {
  assert.equal(stage(v), 'none');
  assert.equal(say(at(0)), 'clean'); assert.equal(stage(v), 'recalled');
  assert.equal(say(at(0, 20)), 'practice'); // the same day proves nothing new
  assert.equal(say(at(1)), 'clean'); assert.equal(say(at(2)), 'clean');
  assert.equal(stage(v), 'recalled'); // three days in a row are not apart
  assert.equal(say(at(5)), 'clean'); assert.equal(stage(v), 'memorized');
});
test('right after it was open or heard, it is practice', () => {
  exposed(v - 2, v + 2, at(0) - 5 * 60_000);
  assert.equal(say(at(0)), 'practice'); assert.equal(stage(v), 'none');
  assert.equal(say(at(0, 11)), 'clean');
});
test('whoever loses it falls one step, not to the bottom', () => {
  for (const d of [0, 1, 5]) say(at(d));
  assert.equal(say(at(20), 3), 'lost'); assert.equal(stage(v), 'recalled');
  assert.equal(say(at(21), 0, 1), 'lost'); assert.equal(stage(v), 'learning');
});
test('one wrong word leaves it where it is, and brings it back sooner', () => {
  for (const d of [0, 1, 5]) say(at(d));
  const before = allKnown()[0].s;
  assert.equal(say(at(12), 1), 'doubt'); assert.equal(stage(v), 'memorized');
  const doubted = allKnown()[0].s;
  amend({ v, slips: 0, peeks: 0 }, at(12, 10)); // “I said it right”
  assert.ok(allKnown()[0].s > doubted && doubted >= before); assert.equal(allKnown()[0].run, 4);
  assert.equal(howOf(2, 0, 128), 'doubt'); assert.equal(howOf(2, 0, 20), 'lost');
});
test('what they say they know is there, stands apart, and comes back a few pages a day', () => {
  const verses = Array.from({ length: lastOf(591) - firstOf(582) + 1 }, (_, k) => firstOf(582) + k);
  tell(verses, at(0));
  assert.equal(pageStage(585), 'told'); assert.equal(sums().told.verses, verses.length);
  assert.equal(due(at(0)).length, 0);
  const first = due(at(1)).reduce((n, p) => n + p.to - p.from + 1, 0), all = due(at(9)).reduce((n, p) => n + p.to - p.from + 1, 0);
  assert.ok(first > 0 && first < all / 2 && all === verses.length);
  assert.equal(say(at(1), 0, 0, verses[0]), 'clean'); assert.equal(stage(verses[0]), 'recalled');
  untell(verses);
  assert.deepEqual(allKnown().map((k) => k.id), [verses[0]]); // what was recited stays
});
test('neighbours are due together, but not over the end of a surah', () => {
  const list = [idx(112, 1), idx(112, 2), idx(112, 3), idx(112, 4), idx(113, 1), idx(2, 255)];
  prove(list.map((x) => ({ v: x, slips: 0, peeks: 0 })), at(0), at(0));
  assert.deepEqual(due(at(9)).map((p) => [p.from, p.to]).sort((a, b) => a[0] - b[0]), [[idx(2, 255), idx(2, 255)], [idx(112, 1), idx(112, 4)], [idx(113, 1), idx(113, 1)]]);
});
test('a test begins somewhere in what is known, with something before it to go by', () => {
  assert.equal(trial(), null);
  tell([idx(55, 12), idx(55, 13), idx(55, 14)], at(0));
  for (const r of [0, 0.4, 0.999]) assert.ok([idx(55, 12), idx(55, 13), idx(55, 14)].includes(trial(() => r)!));
});
test('what is damaged in the store is left out', () => {
  say(at(0));
  const [k] = allKnown();
  assert.deepEqual(knownFrom([k, { ...k, id: -1 }, { ...k, due: 'soon' }, 7]), [k]);
});
test('what to learn next follows on what was recited last, in the direction they go', () => {
  const surah = (s: number, day: number, to = 0) => { const from = idx(s, 1), n = to || lastOfSurah(s); prove(Array.from({ length: n }, (_, k) => ({ v: from + k, slips: 0, peeks: 0 })), at(day), at(day)); };
  assert.equal(upNext(), null);
  surah(2, 0, 5);
  assert.equal(upNext(), idx(2, 6));
  surah(114, 1); // from the end on
  assert.equal(upNext(), idx(113, 1));
  surah(113, 2);
  assert.equal(upNext(), idx(112, 1));
  surah(1, 3); // and from the beginning on: al-Baqarah has begun already
  assert.equal(upNext(), idx(2, 6) );
  tell([idx(2, 6)], at(4)); // their word alone does not move the place, but it is not to be learned any more
  assert.equal(upNext(), idx(2, 7));
});
