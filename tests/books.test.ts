// The books of tafsir and hadith: every file is there, every reference leads somewhere, and a citation finds its hadith.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import type { Chapter, Entry, Notes, Shelf, Text, Topics } from '../src/lib/books.ts';
import { unwrap } from '../src/lib/parcel.ts';
import { HADITH } from '../src/lib/remote.ts';
import { file, missing } from './private.ts';
import { skeleton } from '../scripts/muwatta.ts';

const root = join(import.meta.dirname, '../public'), dir = join(root, 'books');
const shelf = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as Shelf, surahs = (JSON.parse(readFileSync(join(root, 'data/quran.json'), 'utf8')) as { surahs: { ayahs: number }[] }).surahs;
const read = <T>(at: string) => JSON.parse(gunzipSync(readFileSync(join(dir, `${at}.pack`))).toString()) as T;
const { bare, chapterWith, cited, holds } = await import('../src/lib/books.ts');
const far = shelf.hadith.filter((b) => !b.v), none = missing(...far.map((b) => b.id)), books = none ? [] : await Promise.all(far.map(async (b) => ({ ...b, ...await unwrap<{ graders: string[]; chapters: Chapter[] }>(file(b.id).bytes, 'index') })));
const chapters = new Map<string, Text[]>((await Promise.all(books.flatMap((b) => b.chapters.map(async (c): Promise<[string, Text[]]> => [`${b.id}/${c.id}`, await unwrap<Text[]>(file(b.id).bytes, String(c.id))])))));
const list = read<Topics>('topics/list'), entries = Array.from({ length: Math.ceil(shelf.topics.count / shelf.topics.each) }, (_, k) => read<Entry[]>(`topics/${k}`)).flat();
const signs = /\ufffd|[\uFFF0-\uFFFF]|<\/?[a-z]/i;

test('the list says truly what is there', () => {
  for (const b of [...shelf.tafsir, ...shelf.hadith.filter((x) => x.v), { id: 'topics', ...shelf.topics }]) {
    const files = readdirSync(join(dir, b.id));
    assert.equal(files.length, b.files, b.id);
    assert.equal(files.reduce((n, f) => n + statSync(join(dir, b.id, f)).size, 0), b.size, b.id);
  }
});
test('every tafsir has a place for every verse', () => {
  for (const t of shelf.tafsir) surahs.forEach((s, i) => {
    const n = read<Notes>(`${t.id}/${i + 1}`);
    assert.equal(n.of.length, s.ayahs, `${t.id} ${i + 1}`);
    n.of.forEach((k, a) => { assert.ok(k === -1 || (n.t[k] && !signs.test(n.t[k])), `${t.id} ${i + 1}:${a + 1}`); if (k > 0) assert.ok(n.of.indexOf(k) > n.of.lastIndexOf(k - 1), `${t.id} ${i + 1}:${a + 1} stands in order`); });
  });
});
test('every chapter has its hadiths, whole', { skip: none }, () => {
  let n = 0;
  for (const b of books) for (const c of b.chapters) {
    const l = chapters.get(`${b.id}/${c.id}`)!;
    assert.equal(l.length, c.n, `${b.id} ${c.id}`);
    assert.equal(l.filter((t) => t.x).length, c.x, `${b.id} ${c.id}`);
    for (const t of l) { n++; assert.ok((t.t || t.e!).length > 8 && !signs.test(t.t) && !signs.test(t.e ?? ''), `${b.id} ${t.n}`); for (const [who, v] of t.g ?? []) assert.ok(b.graders[who] && v, `${b.id} ${t.n}`); for (const x of t.x ?? []) assert.ok(list.ids.includes(x), `${b.id} ${t.n}`); }
  }
  assert.ok(n > 0);
});
test('the library names the books that the server has, and only one more', () => { assert.deepEqual(far.map((b) => b.id), [...HADITH]); assert.deepEqual(shelf.hadith.filter((b) => b.v).map((b) => b.id), ['malik']); });
test('the Muwaṭṭaʾ is whole: every number once, no sign of the wiki, and only verses in the brackets of the Quran', async () => {
  const { chapters: l } = read<{ chapters: Chapter[] }>('malik/index'), all = l.map((c) => read<Text[]>(`malik/${c.id}`)), texts = all.flat();
  assert.deepEqual(l.map((c) => c.id), Array.from({ length: 60 }, (_, k) => k + 1));
  l.forEach((c, k) => { assert.equal(all[k].length, c.n, c.en); assert.equal(all[k][0].n, c.from); assert.equal(all[k].at(-1)!.n, c.to); assert.ok(all[k][0].h && c.en && /^[\u0621-\u0652 ،]+$/.test(c.ar), c.ar); });
  // The page itself goes from 975 to 977. No words are missing there.
  assert.deepEqual(texts.map((t) => Number(t.n)), Array.from({ length: 2884 }, (_, k) => k + 1).filter((n) => n !== 976));
  for (const t of texts) { assert.ok(t.t.length > 20, t.n); assert.match(`${t.h ?? ''}${t.t}`, /^[\u0621-\u0652\u0670 \n،.:؛؟!«»﴿﴾[\]()٭–-]*(\[[^\]]*\d[^\]]*\][\u0621-\u0652\u0670 \n،.:؛؟!«»﴿﴾[\]()٭–-]*)*$/, t.n); assert.equal((t.t.match(/﴿/g) ?? []).length, (t.t.match(/﴾/g) ?? []).length, t.n); }
  const quran = skeleton((JSON.parse(readFileSync(join(root, 'data/quran.json'), 'utf8')) as { text: string[] }).text.join(' ')), said = texts.flatMap((t) => [...t.t.matchAll(/﴿([^﴾]*)﴾/g)].map((m) => m[1]));
  assert.ok(said.length > 120); for (const x of said) assert.ok(quran.includes(skeleton(x)), x);
  assert.equal((await chapterWith(l, cited('Malik 34')!.n, async (id) => read<Text[]>(`malik/${id}`)))!.en, 'Purity');
});
test('the hadiths in English lead to the books and back', () => {
  assert.equal(entries.length, shelf.topics.count);
  let links = 0; const lost: string[] = [];
  entries.forEach((e, k) => {
    assert.equal(e.id, list.ids[k]); assert.equal(e.t, list.titles[k]);
    assert.ok(e.en && e.ar, String(e.id));
    if (!none) for (const [b, c, n] of e.at) { links++; if (!chapters.get(`${b}/${c}`)?.some((t) => holds(t, n) && t.x?.includes(e.id))) lost.push(`${e.id} in ${b} ${n}`); }
  });
  assert.ok(lost.length <= links / 20, `${lost.length} of ${links}: ${lost.slice(0, 5)}`); // they may move a text; then its chapter opens
  assert.equal(list.forty.length, 42);
  assert.ok(list.forty.every((k) => entries[k]));
  const all = new Set(list.topics.map((t) => t[0]));
  for (const [id, name, up, at] of list.topics) { assert.ok(name && (!up || all.has(up)), String(id)); assert.ok(at.every((k) => entries[k])); }
});
test('a citation finds its hadith', { skip: none }, async () => {
  // Every text that has a plain number, looked for by that number. The first and last text of each chapter, and in Muslim all, for there they are mixed.
  for (const [id, name] of [['bukhari', 'Bukhari'], ['muslim', 'Sahih Muslim'], ['tirmidhi', 'Tirmidhi'], ['abudawud', 'abu dawud'], ['ibnmajah', 'Ibn Majah']]) {
    const b = books.find((x) => x.id === id)!; let n = 0;
    for (const c of b.chapters) for (const t of chapters.get(`${id}/${c.id}`)!.filter((_, i, l) => id === 'muslim' || !i || i === l.length - 1)) if (/^\d+[a-z]*$/.test(t.n)) {
      const by = cited(`${name} ${t.n}`)!; n++; assert.equal(by.book, id);
      const at = await chapterWith(b.chapters, by.n, async (k) => chapters.get(`${id}/${k}`)!); assert.ok(at && chapters.get(`${id}/${at.id}`)!.some((x) => holds(x, t.n)), `${name} ${t.n}`);
    }
    assert.ok(n > 0, id);
  }
});
test('a citation is a book and a number', async () => {
  const l = [{ id: 1, from: '1', to: '7' }, { id: 2, from: '8a', to: '16' }, { id: 3, from: '17', to: '5b' }], of: Record<number, string[]> = { 1: ['1', '2, 3', '7'], 2: ['8a', '8b', '16'], 3: ['17', '9c', '5b'] }, seen: number[] = [];
  const find = async (n: string) => { seen.length = 0; return (await chapterWith(l, n, async (id) => { seen.push(id); return of[id].map((x) => ({ n: x, t: '' })); }))?.id; };
  assert.deepEqual(cited('sahih al-bukhari 6018'), { book: 'bukhari', n: '6018' }); assert.deepEqual(cited('Muslim 8a'), { book: 'muslim', n: '8a' }); assert.deepEqual(cited('muslim 715ad'), { book: 'muslim', n: '715ad' }); assert.deepEqual(cited('abu dawud 4607'), { book: 'abudawud', n: '4607' });
  assert.equal(cited('hello 4'), null); assert.equal(cited('bukhari'), null);
  assert.equal(await find('3'), 1); assert.equal(await find('8b'), 2); assert.deepEqual(seen, [2], 'the likely chapter is enough');
  assert.equal(await find('9c'), 3); assert.equal(await find('5b'), 3); assert.equal(await find('99'), undefined);
  assert.ok(holds({ n: '272–273', t: '' }, '273')); assert.ok(!holds({ n: '272–273', t: '' }, '274')); assert.ok(holds({ n: '8a', t: '' }, '8a'));
});
test('nothing else lies in the folder', () => {
  const known = new Set(shelf.tafsir.map((b) => b.id).concat('topics', 'malik', 'index.json'));
  assert.deepEqual(readdirSync(dir).filter((f) => !known.has(f)), []);
  assert.ok(existsSync(join(dir, 'index.json')));
});
