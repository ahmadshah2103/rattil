// What the King Fahd Complex says about single words: each explanation has to stand with the words it is about.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idx, setQuran, wordsOf, type Rare } from '../src/lib/quran.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
setQuran(read('quran.json'));
const rare = read('gharib.json') as Record<string, Rare[]>;
const at = (s: number, a: number) => rare[idx(s, a)].map(([f, t]) => [f, t]);

test('every explanation has words of its verse, in their order, and says something', () => {
  let n = 0;
  for (const [v, all] of Object.entries(rare)) for (const [k, [from, to, says]] of all.entries()) {
    n++;
    assert.ok(from <= to && to < wordsOf(+v).length && (!k || from > all[k - 1][0]), `${v} ${from}-${to}`);
    assert.ok(says.length > 1 && !says.startsWith(':'), `${v}: ${says}`);
  }
  assert.ok(n > 11380);
});
test('the difficult places: a word that comes twice, one that is written apart, and what goes on in the next verse', () => {
  assert.deepEqual(at(2, 230).filter(([f]) => f < 13), [[0, 1], [8, 8], [11, 12]]);
  assert.deepEqual(at(15, 7), [[0, 1]]);
  assert.deepEqual(at(53, 19), [[1, 2]]); assert.deepEqual(at(53, 20), [[0, 0], [1, 2]]);
  assert.deepEqual(at(30, 50).at(-1), [8, 9]); // stands with verse 49 in the book
});
