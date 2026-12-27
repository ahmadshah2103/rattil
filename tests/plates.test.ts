import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { aroundOf, EM, plateOf, read, type Plate } from '../src/lib/plates.ts';
import { PAGES, rowsOf } from '../src/lib/print.ts';
import { firstOf, idx, pageOf, place, Q, setQuran, wordsOf } from '../src/lib/quran.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const dir = new URL('../public/data/plates/', import.meta.url), names = readdirSync(dir).filter((f) => f !== 'around.bin').sort();
const plates: Plate[] = names.flatMap((f, k) => { const file = read(gunzipSync(readFileSync(new URL(f, dir)))); return file.pages.map((_, i) => plateOf(file, 5 * k + i + 1)); });

test('the letters of the print are here for all pages', () => {
  assert.equal(names.length, 121);
  assert.equal(plates.length, PAGES);
});

const around = aroundOf(read(gunzipSync(readFileSync(new URL('around.bin', dir)))));
test('every surah has its name, every page its head and number, and every juz its own', () => {
  const same = (list: string[]) => new Set(list).size;
  const names_ = Array.from({ length: 114 }, (_, i) => around.name(i + 1));
  // 114.6 points are free in the field between its points, and 23.8 from edge to edge.
  names_.forEach((s, i) => { assert.ok(s.d.length > 300 && s.x > -45 * 20 && s.x + s.w < 45 * 20 && Math.abs(s.x + s.w / 2) < 6 * 20, `the name of surah ${i + 1} is in the middle of its field`); });
  assert.equal(same(names_.map((s) => s.d)), 114);
  assert.equal(same(Array.from({ length: 30 }, (_, i) => around.juz(i + 1).d)), 30);
  const pages = Array.from({ length: PAGES - 2 }, (_, i) => i + 3);
  for (const p of pages) { const s = around.number(p); assert.ok(Math.abs(s.x + s.w / 2) < 12 && s.w > 40 * String(p).length && s.w < 150 * String(p).length, `the number of page ${p}`); }
  // A page has the head of the one before unless a surah began there or before it.
  for (const p of pages.slice(1)) if (place(firstOf(p)).s === place(firstOf(p - 1)).s && place(firstOf(p)).a !== 1 && place(firstOf(p - 1)).a !== 1 && place(firstOf(p + 1 > PAGES ? p : p + 1) - 1).s === place(firstOf(p)).s) assert.equal(Math.abs(around.head(p).w - around.head(p - 1).w) < 24, true, `the head of page ${p}`);
});

test('every line has as many pieces as its text, and every word has ink', () => {
  plates.forEach((p, k) => {
    const rows = rowsOf(k + 1);
    assert.equal(p.rows.length, rows.length, `page ${k + 1}`);
    p.rows.forEach(({ pieces }, l) => {
      const r = rows[l], at = `page ${k + 1}, line ${l + 1}`;
      assert.equal(pieces.length, r.is === 'words' ? r.pieces.length : 1, at);
      if (r.is !== 'name') assert.ok(pieces.every((s) => s.d.startsWith('M') && s.w > 0), at);
      if (r.is === 'words') pieces.forEach((s, j) => assert.equal(s.up !== undefined, r.pieces[j].w === -1, `${at}: the sign after a verse is where its number stands in the text`));
    });
  });
});

test('words follow each other from right to left, within the page, and none reaches into the next', () => {
  plates.forEach((p, k) => p.rows.forEach(({ pieces }, l) => pieces.forEach((s, j) => {
    if (!s.d) return;
    assert.ok(s.x > -0.3 * EM && s.x + s.w < 245 * 20 + 0.3 * EM, `page ${k + 1}, line ${l + 1}, piece ${j + 1}`);
    if (j) assert.ok(s.x + s.w < pieces[j - 1].x, `page ${k + 1}, line ${l + 1}, piece ${j + 1}`);
  })));
});

test('all verse signs stand at the same height over the line', () => {
  assert.deepEqual([...new Set(plates.flatMap((p) => p.rows.flatMap((r) => r.pieces.flatMap((s) => (s.up === undefined ? [] : [s.up])))))], [48]);
});

test('a long word is wide and a short one narrow: the ink belongs to the words', () => {
  // How much of a line's length each word takes, against its share of the letters. Over a page both go together closely.
  let close = 0, all = 0;
  plates.forEach((p, k) => {
    const a: number[] = [], b: number[] = [];
    rowsOf(k + 1).forEach((r, l) => { if (r.is === 'words') r.pieces.forEach((q, j) => { if (q.w >= 0) { a.push(p.rows[l].pieces[j].w); b.push(wordsOf(q.v)[q.w].text.replace(/[^\u0621-\u064A\u0671]/g, '').length); } }); });
    if (a.length < 20) return;
    const mean = (x: number[]) => x.reduce((s, y) => s + y, 0) / x.length, ma = mean(a), mb = mean(b), dot = (x: number[], mx: number, y: number[], my: number) => x.reduce((s, _, i) => s + (x[i] - mx) * (y[i] - my), 0);
    all++;
    if (dot(a, ma, b, mb) / Math.sqrt(dot(a, ma, a, ma) * dot(b, mb, b, mb)) > 0.65) close++;
  });
  assert.equal(close, all);
});

test('the line over a prostration is on the pages of the fifteen verses that have one, and nowhere else', () => {
  const lines = plates.flatMap((p, k) => (p.rows.some((r) => r.over) ? [k + 1] : []));
  assert.deepEqual(lines, [...new Set(Q.prints['1441'].bows.map(([v]) => pageOf(v)))].sort((a, b) => a - b));
});

test('two lines end where they do on the pages of the King Fahd Complex', () => {
  const last = (page: number, line: number) => { const r = rowsOf(page)[line]; if (r.is !== 'words') throw new Error('no words'); const p = r.pieces.filter((x) => x.w >= 0).at(-1)!; return `${p.v}.${p.w}`; };
  const at = (s: number, a: number, word: string) => { const v = idx(s, a); return wordsOf(v).flatMap((w, i) => (w.text.replace(/[^\u0621-\u064A]/g, '') === word ? [`${v}.${i}`] : [])); };
  assert.ok(at(4, 91, 'ما').includes(last(92, 11)));
  assert.ok(!at(13, 37, 'ما').includes(last(254, 4)));
});
