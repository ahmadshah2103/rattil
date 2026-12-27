import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PAGES, rowsOf } from '../src/lib/print.ts';
import { eighthAt, eighthOf, eighthOn, idx, juzOf, nameOfEighth, pageOf, Q, ref, setQuran, wordsOf } from '../src/lib/quran.ts';
import built from '../src/lib/sections.json' with { type: 'json' };
import { isSections, isShaded, sectionsIn, shadesOf } from '../src/lib/sections.ts';
import { save } from '../src/lib/store.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const ayahs = Q.surahs.map((s) => s.ayahs), whole = () => ayahs.map((n, k) => ({ surah: k + 1, from: 1, to: n }));
const file = (topics: unknown, version: unknown = '1.0.0') => ({ version, topics });
/** Al-Baqarah in these stretches, and every other surah in one. */
const cow = (...of: [number, number][]) => file(whole().flatMap((t) => (t.surah === 2 ? of.map(([from, to]) => ({ surah: 2, from, to })) : [t])));

test('the sections that come with the app are in order, and every surah begins with one', () => {
  assert.ok(isSections(built, ayahs));
  assert.ok(built.starts.flat().length > 900);
  assert.deepEqual(built.starts[1].slice(0, 5), [1, 6, 8, 21, 25]);
});

test('letters that open a surah go with the first subject, a longer stretch without one stays alone', () => {
  assert.deepEqual(sectionsIn(cow([2, 5], [6, 286]), ayahs)?.starts[1], [1, 6]);
  assert.deepEqual(sectionsIn(cow([11, 20], [21, 286]), ayahs)?.starts[1], [1, 11, 21]);
  assert.deepEqual(sectionsIn(cow([1, 20], [31, 200]), ayahs)?.starts[1], [1, 21, 31, 201]);
});

test('a file that is not right is not taken', () => {
  assert.ok(sectionsIn(file(whole()), ayahs));
  for (const bad of [null, 'x', {}, file(null), file(whole(), 'main'), file(whole(), '1.0.0<b>'), file(whole().slice(1)), file([...whole(), null]), file([...whole(), { surah: 115, from: 1, to: 2 }]),
    cow([1, 20], [15, 286]), cow([1, 287]), cow([21, 286], [1, 20]), cow([1, 20.5]), cow([5, 2])]) assert.equal(sectionsIn(bad, ayahs), null, JSON.stringify(bad)?.slice(0, 60));
  assert.ok(!isSections({ version: '1.0.0', starts: built.starts.slice(1) }, ayahs));
  assert.ok(!isSections({ version: '1.0.0', starts: built.starts.map((l) => [...l].reverse()) }, ayahs));
});

test('every second section of a surah is shaded, and the first one never', () => {
  Q.surahs.forEach((_, s) => assert.ok(!isShaded(idx(s + 1, 1))));
  assert.deepEqual([5, 6, 7, 8, 20, 21, 24, 25].map((a) => isShaded(idx(2, a))), [false, true, true, false, false, true, true, false]);
});

for (const edition of ['1441', '1405'] as const) test(`what is shaded on a page is what is shaded in the text (${edition}H)`, () => {
  save({ edition });
  for (let page = 1; page <= PAGES; page++) {
    const rows = rowsOf(page), on = new Set<string>();
    for (const s of shadesOf(page)) for (let l = s.from; l <= s.to; l++) {
      const r = rows[l];
      assert.equal(r.is, 'words', `page ${page}: a shade over the head of a surah`);
      if (r.is !== 'words') continue;
      const a = l === s.from && s.after >= 0 ? r.pieces.findIndex((p) => p.v === s.after && p.w === -1) + 1 : 0, b = l === s.to && s.until >= 0 ? r.pieces.findIndex((p) => p.v === s.until && p.w === -1) : r.pieces.length - 1;
      assert.ok((s.after < 0 || l !== s.from || a > 0) && b >= a, `page ${page}: an edge that is not on its line`);
      for (let k = a; k <= b; k++) on.add(`${l}/${k}`);
    }
    rows.forEach((r, l) => { if (r.is === 'words') r.pieces.forEach((p, k) => assert.equal(on.has(`${l}/${k}`), isShaded(p.v), `page ${page}, line ${l + 1}, ${ref(p.v)}`)); });
  }
  save({ edition: '1441' });
});

test('240 places divide the Quran: a juz, its quarters and its eighths, never two on a page', () => {
  assert.equal(Q.rub.length, 240);
  assert.deepEqual([0, 1, 2, 4, 7, 8, 239].map((k) => nameOfEighth(eighthOf(k))), ['Juz 1', '⅛ of juz 1', '¼ of juz 1', '½ of juz 1', '⅞ of juz 1', 'Juz 2', '⅞ of juz 30']);
  Q.rub.forEach((v, k) => {
    assert.equal(eighthOf(k).juz, juzOf(v)); assert.deepEqual(eighthAt(v), eighthOf(k)); assert.deepEqual(eighthOn(pageOf(v)), eighthOf(k), ref(v));
    // The text has its own sign there, unless a surah begins.
    assert.ok(wordsOf(v)[0].rub || ref(v).endsWith(':1'), ref(v));
  });
  assert.equal(ref(Q.rub[105]), '15:49');
  assert.equal(eighthOn(3), null); assert.equal(eighthAt(5), null);
});
