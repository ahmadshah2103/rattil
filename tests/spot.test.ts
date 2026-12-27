// All parts of all verses, counted from the beginning: the list in Recite is made of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idx, partsOf, pieces, roughly, setQuran, VERSES, wordsOf } from '../src/lib/quran.ts';
import { numbered, numberOf, spotsInAll, step, type Spot } from '../src/lib/spot.ts';
import { Lane } from '../src/ui/lane.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
test('every part has its number, one after the other, in the order in which they are recited', () => {
  let x: Spot | null = [0, 0], n = 0;
  for (; x; x = step(x, 1), n++) { assert.equal(numberOf(x), n); assert.deepEqual(numbered(n), x); }
  assert.equal(n, spotsInAll());
  for (let i = 0; i < VERSES; i += 7) assert.equal(partsOf(i), pieces(i).length);
  assert.ok(partsOf(idx(2, 282)) > 8);
});

test('how long a verse is, is guessed from its text alone, close to what it is', () => {
  let worst = 0;
  for (let i = 0; i < VERSES; i++) {
    worst = Math.max(worst, Math.abs(roughly(i) - wordsOf(i).length) / Math.max(8, wordsOf(i).length));
    const all = pieces(i);
    all.forEach(([a, b], p) => { if (all.length > 1) worst = Math.max(worst, Math.abs(roughly(i, p) - (b - a + 1)) / Math.max(8, b - a + 1)); });
  }
  assert.ok(worst < 0.6, `off by ${worst.toFixed(2)}`);
});
test('a long list asks how high each thing is only once', () => {
  let asked = 0;
  const lane = new Lane(VERSES, (i) => { asked++; return 80 + 20 * roughly(i); });
  const all = lane.between(0, VERSES);
  for (let i = 0; i < 50; i++) { lane.measured(100 + i, 300); lane.between(0, VERSES); lane.around(120, 0, 600, 900); }
  assert.equal(asked, VERSES);
  assert.notEqual(lane.between(0, VERSES), all); // what was measured counts from then on
  assert.equal(lane.between(100, 150), 50 * 300);
});
