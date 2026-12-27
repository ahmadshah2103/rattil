// What the jobs make of the answers of Quran.com and sunnah.com (server/jobs), and the parcels that it travels in.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { bookOf, type Known, markOf, numberOf, type TheirHadith, verdict } from '../server/jobs/hadith-of.ts';
import { countsOf, type Row, saidFrom, wordsFrom } from '../server/jobs/words-of.ts';
import { listed, unwrap, wrap } from '../src/lib/parcel.ts';
import { englishWords, missing } from './private.ts';

const pack = (x: unknown) => new Uint8Array(gzipSync(JSON.stringify(x)));
test('a parcel gives back each part, and nothing when it is broken', async () => {
  const p = wrap([['index', pack({ a: 1 })], ['2', pack(['ٱلْحَمْدُ'])], ['empty', pack([])]]);
  assert.deepEqual(await unwrap(p, 'index'), { a: 1 }); assert.deepEqual(await unwrap(p, '2'), ['ٱلْحَمْدُ']); assert.deepEqual(await unwrap(p, 'empty'), []);
  await assert.rejects(unwrap(p, '3')); await assert.rejects(unwrap(p, 'constructor'));
  assert.throws(() => listed(p.subarray(0, p.length - 1))); assert.throws(() => listed(p.subarray(0, 20))); assert.throws(() => listed(new Uint8Array(3))); assert.throws(() => listed(new Uint8Array(40)));
});

const quran = JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')), counts = countsOf(quran);
/** As they send them, with other places than Tanzil in four verses, and a row for the number of each verse. */
const rows = (): Row[] => counts.flatMap(([k, n]) => { const m = ['2:181', '8:6', '13:37', '37:130'].includes(k) ? n - 1 : n; return Array.from({ length: m + 1 }, (_, i): Row => ({ verse_key: k, position: i + 1, char_type_name: i < m ? 'word' : 'end', text: `${k}/${i + 1}` })); });
test('every word gets its own meaning, also where two of ours are one of theirs', () => {
  const w = wordsFrom(rows().reverse(), counts);
  assert.equal(w.length, 6236); assert.equal(w[0], '1:1/1|1:1/2|1:1/3|1:1/4');
  w.forEach((t, i) => assert.equal(t.split('|').length, counts[i][1], counts[i][0]));
  const at = w[counts.findIndex(([k]) => k === '2:181')].split('|'); assert.deepEqual(at.slice(1, 5), ['2:181/2', '2:181/3', '2:181/3', '2:181/4']);
});
test('words that are missing, empty or there twice stop the job', () => {
  const all = rows();
  assert.throws(() => wordsFrom(all.slice(0, -2), counts), /114:6/); assert.throws(() => wordsFrom(all.filter((r) => !(r.verse_key === '2:255' && r.position === 7)), counts), /2:255 word 7/);
  assert.throws(() => wordsFrom(all.map((r) => (r.verse_key === '3:7' && r.position === 2 ? { ...r, text: ' ' } : r)), counts), /3:7 word 2/); assert.throws(() => wordsFrom([...all, { ...all[0], text: 'other' }], counts), /Two texts/); assert.throws(() => wordsFrom([], counts));
  assert.equal(wordsFrom(all.map((r, i) => (i ? r : { ...r, text: ' In <b>the</b>  name|of ' })), counts)[0].split('|')[0], 'In the name/of');
});

test('numbers read as in the app', () => {
  assert.equal(numberOf('272, 273', false), '272–273'); assert.equal(numberOf('299, 300, 301', false), '299–301'); assert.equal(numberOf('80 b', false), '80b'); assert.equal(numberOf('5, 9', false), '5, 9'); assert.equal(numberOf('4 a', true), 'Introduction 4a'); assert.equal(numberOf('Introduction 8', true), 'Introduction 8'); assert.equal(numberOf('', false), '');
});
test('a verdict has one spelling', () => { assert.equal(verdict('Sahih Isnaad'), 'Ṣaḥīḥ: its chain'); assert.equal(verdict("Da'if"), 'Ḍaʿīf'); assert.equal(verdict('Hasan Sahih'), 'Ḥasan ṣaḥīḥ'); assert.equal(verdict('-'), ''); });

const hadith = (book: string, n: string, ar: string, en: string, grade: [string | null, string][] = []): TheirHadith => ({ bookNumber: book, hadithNumber: n, hadith: [{ lang: 'en', body: en, grades: grade.map(([graded_by, g]) => ({ graded_by, grade: g })) }, { lang: 'ar', body: ar, grades: [] }] });
test('a book keeps its texts and gets what is known of them, and nothing else', () => {
  const one = 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ', two = 'الدِّينُ النَّصِيحَةُ', known: Known = { graders: ['al-Albānī'], verdicts: ['Ṣaḥīḥ', 'Ḥasan'], books: { nasai: { [markOf(one)]: [{ g: [[0, 0]], x: [4560] }, { g: [[0, 1]] }], [markOf('آخر')]: [{ x: [1] }] } } };
  const parts = [{ bookNumber: '2', book: [{ lang: 'en', name: 'The Book of Faith' }, { lang: 'ar', name: 'كِتَابُ الإِيمَانِ ' }] }, { bookNumber: 'introduction', book: [{ lang: 'en', name: 'Introduction' }, { lang: 'ar', name: 'المقدمة' }] }, { bookNumber: '3', book: [] }];
  const texts = new Map([['introduction', [hadith('introduction', '10', `<p>\u200f"\u200f ${one} \u200f"\u200f</p>`, '<p>\nNarrated Umar:\n</p>\n<p>\nActions &amp; intentions<br/>second line</p>')]], ['2', [hadith('2', '10, 11', `[quran sura="5" aya_start="1" aya_end="1"]${one}`, '<p>Again</p>', [['Darussalam', 'Sahih']]), hadith('2', '12 b', two, '', [['Darussalam', "Da'if"]]), hadith('2', '13', two, 'x', [[null, 'Sahih']]), hadith('2', '14', '', ' ')]], ['3', []]]);
  const { index, chapters, lost } = bookOf('nasai', parts, texts, known);
  assert.deepEqual(chapters.get(0), [{ n: 'Introduction 10', t: `" ${one} "`, e: 'Narrated Umar:\nActions & intentions\nsecond line', g: [[0, 'Ṣaḥīḥ']], x: [4560] }]);
  assert.deepEqual(chapters.get(2), [{ n: '10–11', t: one, e: 'Again', g: [[0, 'Ḥasan']] }, { n: '12b', t: two, g: [[1, 'Ḍaʿīf']] }, { n: '13', t: two, e: 'x' }]);
  assert.deepEqual(index.graders, ['al-Albānī', 'Darussalam']); assert.equal(lost, 1);
  assert.deepEqual(index.chapters, [{ id: 0, en: 'Introduction', ar: 'المقدمة', n: 1, from: '', to: '', x: 1 }, { id: 2, en: 'Faith', ar: 'كتاب الإيمان', n: 3, from: '10', to: '13', x: 0 }]);
  assert.deepEqual(known.graders, ['al-Albānī'], 'what is known is not changed by it');
  const on = bookOf('riyad', parts.slice(0, 2), new Map([['introduction', [hadith('introduction', '1', one, 'a')]], ['2', [hadith('2', '2', two, 'b')]]]), known);
  assert.deepEqual([...on.chapters].map(([c, l]) => [c, l[0].n]), [[0, '1'], [2, '2']], 'numbers that just go on need no word before them'); assert.equal(on.index.chapters[0].from, '1');
  const odd = bookOf('shamail', [{ bookNumber: '8b', book: [] }, { bookNumber: '8', book: [] }], new Map([['8b', [hadith('8b', '368', one, 'a')]], ['8', [hadith('8', '60', two, 'b')]]]), known);
  assert.deepEqual(odd.index.chapters.map((c) => c.id), [8, 99], 'a chapter keeps the number that it has in the app');
});
test('phrases are shared out as in the course, and a new one that cannot be stays as it is', { skip: missing('words') }, async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { words, said } = await englishWords(), arabic = JSON.parse(readFileSync(new URL('../public/data/arabic.json', import.meta.url), 'utf8'));
  assert.deepEqual(await saidFrom(words, quran, arabic), said);
  // As if they had put one phrase under two words in every fifth verse.
  let made = 0; const other = words.map((g, v) => { const l = g.split('|'); if (v % 5 === 0 && l.length > 2) { const a = v % (l.length - 1); l[a + 1] = l[a]; made++; } return l.join('|'); }), now = Object.entries(await saidFrom(other, quran, arabic));
  assert.ok(made > 1000 && now.length > made * 0.8, `${now.length} of ${made}`); for (const [k, x] of now) assert.ok(x.split('|').every((y) => y.trim()), k);
});
