import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fit, headOf, PAGES, printed, rowsOf, WIDE, written, spelt } from '../src/lib/print.ts';
import { bows, firstOf, idx, lastOf, pageOf, Q, ref, setQuran, wordsOf, type Edition } from '../src/lib/quran.ts';
import { save } from '../src/lib/store.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const print = (edition: Edition) => { save({ edition }); return Array.from({ length: PAGES }, (_, k) => rowsOf(k + 1)); };
/** Says the same of both prints. */
const both = (name: string, f: (pages: ReturnType<typeof print>) => void) => { for (const e of ['1441', '1405'] as const) test(`${name} (${e}H)`, () => { f(print(e)); save({ edition: '1441' }); }); };

both('every word and every verse number stands once on the 604 pages, in order', (pages) => {
  const seen = pages.flat().flatMap((r) => (r.is === 'words' ? r.pieces.filter((p) => p.w !== -2).map((p) => `${p.v}.${p.w}`) : []));
  assert.deepEqual(seen, Q.text.flatMap((_, v) => [...wordsOf(v).map((_, w) => `${v}.${w}`), `${v}.-1`]));
});

both('a page has 15 lines, the first two have 8', (pages) => {
  pages.forEach((rows, k) => assert.equal(rows.length, k < 2 ? 8 : 15, `page ${k + 1}`));
  assert.ok(pages.flat().every((r) => r.is !== 'words' || r.pieces.length > 0));
});

both('every surah has its name on a line of its own, and all but two their basmala', (pages) => {
  const heads = pages.flat().filter((r) => r.is !== 'words');
  assert.deepEqual([...new Set(heads.map((r) => (r.is === 'basmala' ? r.text : '')))].filter(Boolean), [spelt(Q.text[0])]);
  assert.deepEqual(heads.map((r) => `${r.surah} ${r.is}`), Q.surahs.flatMap((_, k) => (k === 0 || k === 8 ? [`${k + 1} name`] : [`${k + 1} name`, `${k + 1} basmala`])));
});

test('the name at the head of a surah is the name in the list, with its vowels', () => {
  const bare = (t: string) => t.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/[أإ]/g, 'ا'); // the list leaves some hamzas out
  Q.surahs.forEach((s, i) => assert.equal(bare(headOf(i + 1)), bare(`سورة ${s.ar}`)));
});

both('a page ends with the end of a verse', (pages) => {
  pages.forEach((rows, k) => {
    const last = rows.findLast((r) => r.is === 'words')!;
    assert.ok(last.is === 'words');
    const end = last.pieces[last.pieces.length - 1];
    assert.deepEqual([end.v, end.w], [lastOf(k + 1), -1], `page ${k + 1}`);
    assert.equal(pageOf(lastOf(k + 1)), k + 1); assert.equal(pageOf(firstOf(k + 1)), k + 1);
  });
});

test('pages and lines begin where the prints have them', () => {
  const begin = (list: number[][]) => { for (const [page, s, a] of list) assert.equal(firstOf(page), idx(s, a), `page ${page}`); };
  const start = (pages: ReturnType<typeof print>, page: number, line: number) => { const r = pages[page - 1][line - 1]; assert.ok(r.is === 'words'); return [r.pieces[0].v, r.pieces[0].w]; };
  const same = [[1, 1, 1], [2, 2, 1], [42, 2, 253], [293, 17, 105], [582, 78, 1], [604, 112, 1]];
  const old = print('1405');
  begin([...same, [121, 5, 77], [597, 95, 1]]);
  assert.equal(pageOf(idx(2, 255)), 42);
  // two lines that the first source had wrong
  assert.deepEqual([start(old, 177, 12), start(old, 443, 13)], [[idx(8, 6), 10], [idx(36, 52), 10]]);
  const now = print('1441');
  begin([...same, [121, 5, 78], [597, 94, 3]]);
  assert.deepEqual([start(old, 7, 9), start(now, 7, 9)].map(([v, w]) => `${ref(v)}:${w}`), ['2:43:3', '2:43:4']);
});

test('the prints have different signs for stopping, and the same words', () => {
  const words = (e: Edition) => { save({ edition: e }); return Q.text.map((_, v) => wordsOf(v)); };
  const old = words('1405'), now = words('1441');
  assert.deepEqual(now.map((ws) => ws.map((w) => w.text)), old.map((ws) => ws.map((w) => w.text)));
  const before = old.flat();
  assert.equal(now.flat().filter((w, i) => w.pause !== before[i].pause).length, 352);
  const pause = (ws: typeof now, s: number, a: number, w: number) => ws[idx(s, a)][w].pause;
  assert.deepEqual([pause(old, 2, 61, 43), pause(now, 2, 61, 43)], ['\u06D7', '\u06DA']);
  assert.deepEqual([pause(old, 2, 138, 1), pause(now, 2, 138, 1)], ['\u06D6', '']);
  assert.deepEqual([pause(old, 2, 133, 13), pause(now, 2, 133, 13)], ['', '\u06D6']);
});

test('a word keeps its letters on the page, and has the signs of the print', () => {
  const as = (w: string, next = '') => printed(w, next).join('');
  assert.equal(as('مَـٰلِكِ', 'يَوْمِ'), 'مَـٰلِكِ'); // the small alif keeps its line, or it could not have a colour of its own
  assert.equal(as('هُدًى'), 'هُدًى'); // nothing comes after it
  assert.equal(as('هُدًى', 'لِّلْمُتَّقِينَ'), 'هُد\u08F0ى'); // runs into the next word
  assert.equal(as('عَلِيمٌ', 'حَكِيمٌ'), 'عَلِيمٌ'); // stays full before a letter of the throat
  assert.equal(as('سَمِيعٌۢ', 'بَصِيرٌ'), 'سَمِيعُۢ'); // turns into m
  assert.equal(as('فِى', 'ٱلْأَرْضِ'), 'فِي');
  assert.equal(as('عَلَىٰ', 'هُدًى'), 'عَلَىٰ');
  assert.equal(spelt('ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَ ۛ فِيهِ'), 'ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَۛ فِيهِ'); // the sign stands on its word
  const bare = (t: string) => t.replace(/[^\u0621-\u063A\u0641-\u064A\u0671]/g, '').replace(/\u0649/g, '\u064A');
  for (const r of [...print('1405'), ...print('1441')].flat()) if (r.is === 'words') for (const p of r.pieces) if (p.w >= 0) assert.equal(bare(written(p)), bare(wordsOf(p.v)[p.w].text));
});

test('small signs stay on their letter, in the order of the print', () => {
  const word = (s: number, a: number, w: number) => { const p = print('1441').flat().flatMap((r) => (r.is === 'words' ? r.pieces : [])).find((p) => p.v === idx(s, a) && p.w === w)!; return written(p); };
  assert.ok(word(2, 72, 3).includes('ر\u064E\u0670\u034F\u0654\u0652ت'), 'the hamza stands on the small alif, not under the rāʾ');
  assert.ok(word(17, 7, 11).includes('سُ\u034F\u08F3\u0653'), 'the ḍamma belongs to the sīn, and the small wāw follows it');
  assert.equal(word(43, 58, 1), 'ءَأَ\u0670لِهَتُنَا', 'nothing joins an alif to the small one after it');
  for (const [s, a, w] of [[69, 28, 3], [75, 27, 1], [83, 14, 1]]) assert.ok(word(s, a, w).endsWith('\u0652\u034F\u06DC'), `${s}:${a}: the small sīn stands above the sukūn`);
});

test('the words of a prostration have a line over them, as each print draws it', () => {
  const over = (e: Edition) => { save({ edition: e }); return Q.prints[e].bows.map(([v, a, b]) => `${ref(v)} ${wordsOf(v).slice(a, b + 1).map((w) => w.text.replace(/[^\u0621-\u064A\u0671]/g, '')).join(' ')}`); };
  const now = over('1441'), old = over('1405');
  assert.equal(now.length, 15);
  assert.ok(now.every((x) => /سجد|راكعا/.test(x)), now.join('\n'));
  assert.deepEqual(now.filter((x) => !old.includes(x)), ['27:25 ألا يسجدوا', '84:21 يسجدون']);
  assert.deepEqual(old.filter((x) => !now.includes(x)), ['27:25 ألا يسجدوا لله', '84:21 لا يسجدون']);
  save({ edition: '1441' });
  assert.deepEqual([bows(idx(7, 206), 9), bows(idx(7, 206), 10)], [false, true]);
});

test('a line fills the page from edge to edge', () => {
  for (const [n, gaps] of [[8, 4], [12, 6], [14.5, 8], [17, 9], [20, 10]]) {
    const { k, gap, middle } = fit(n, gaps, false);
    assert.equal(middle, false);
    assert.ok(Math.abs((n + gap * gaps) * k - WIDE) < 1e-9, `${n} wide`);
    assert.ok(k <= 1.1 && gap > 0.15);
  }
  assert.equal(fit(8, 4, true).middle, true); // the short last line of a surah
  assert.equal(fit(15, 8, true).middle, false);
});
