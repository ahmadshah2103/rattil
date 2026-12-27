// The words of a root, and all their places in the Quran.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
(globalThis as { document?: unknown }).document ??= { baseURI: 'http://localhost/' };
const file = (n: string) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url), 'utf8'));
const { indexOf, pieces, setQuran, wordsOf } = await import('../src/lib/quran.ts').then((q) => ({ ...q, indexOf: q.idx }));
const W = await import('../src/lib/arabic/word.ts');
const { hop, kinBy, kinWith, numbered, rowsOf, spotsOf, verseIn, wordIn } = await import('../src/lib/arabic/kin.ts');
setQuran(file('quran')); W.setArabic(file('arabic'));
const { A } = W;
const v = (s: number, a: number) => indexOf(s, a);

test('every word belongs to one family, and knows its places', () => {
  const seen = new Set<number>();
  for (let k = 0; k < A.words.length; k++) {
    const kin = kinWith(k), n = kin.words.indexOf(k) + 1;
    assert.ok(n > 0, A.words[k][0]); assert.equal(kinBy(kin.key), kin);
    assert.equal(spotsOf(kin, n).length, A.words[k][5], A.words[k][0]);
    kin.words.forEach((x) => seen.add(x));
  }
  assert.equal(seen.size, A.words.length);
});
test('all places of a root are those of its words, in the order of the Quran, each once', () => {
  for (const key of ['رحم', 'كتب', 'قول', 'أله']) {
    const kin = kinBy(key)!, all = spotsOf(kin);
    assert.deepEqual(all, [...new Set(kin.words.flatMap((_, i) => spotsOf(kin, i + 1)))].sort((a, b) => a - b));
    for (const x of all) assert.ok(wordIn(x) < wordsOf(verseIn(x)).length);
  }
  assert.equal(verseIn(spotsOf(kinBy('رحم')!)[0]), 0); // the basmala
  assert.equal(kinBy('nothing'), null);
});
test('rows show every place, and nothing twice', () => {
  const cut = (x: number) => pieces(x).map((p) => [p[0], p[1]] as [number, number]);
  for (const key of ['رحم', 'كتب', 'قول', 'أله', 'من|']) {
    const kin = kinBy(key) ?? kinWith(A.words.findIndex((w) => !w[0].split('|')[1])), all = spotsOf(kin), rows = rowsOf(all, cut);
    assert.deepEqual(rows.flatMap((r) => r.hits.map((w) => numbered(r.v, w))), all);
    rows.forEach((r, i) => {
      assert.ok(r.a >= 0 && r.b < wordsOf(r.v).length && r.hits.every((w) => w >= r.a && w <= r.b), `${key} ${r.v}`);
      const last = rows[i - 1]; if (last?.v === r.v) assert.ok(r.a > last.b, `${key} ${r.v}: a word stands in two rows`);
    });
  }
});
test('from place to place, also from a page without one', () => {
  const at = [numbered(v(2, 3), 1), numbered(v(2, 3), 5), numbered(v(2, 40), 2), numbered(v(3, 1), 0)], here: [number, number] = [v(2, 1), v(2, 5)];
  assert.equal(hop(at, at[0], 1, ...here), at[1]); assert.equal(hop(at, at[1], 1, ...here), at[2]); assert.equal(hop(at, at[0], -1, ...here), null); assert.equal(hop(at, at[3], 1, v(3, 1), v(3, 9)), null);
  const between: [number, number] = [v(2, 10), v(2, 20)]; // the reader has turned on to a page without one
  assert.equal(hop(at, at[1], 1, ...between), at[2]); assert.equal(hop(at, at[1], -1, ...between), at[1]);
  assert.equal(hop(at, at[1], 1, v(4, 1), v(4, 9)), null); assert.equal(hop(at, at[1], -1, v(4, 1), v(4, 9)), at[3]);
});
