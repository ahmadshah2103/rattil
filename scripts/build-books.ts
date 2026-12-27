// Packs the books of tafsir and the encyclopedia of hadith for the app: small files that are loaded when they are opened.
// Usage: node scripts/build-books.ts <sources> <public/books> <packed books of hadith>        The README says where the sources come from.
// The books of hadith come from the server (server/jobs/hadith.ts). Here they only say where an entry of the encyclopedia stands in them.
// Only the Muwaṭṭaʾ is packed here: its text is from Arabic Wikisource and may be passed on.
//
// Nothing in the texts is changed. Only signs that cannot be seen (marks of direction, line ends, double spaces) are left out.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { unwrap } from '../src/lib/parcel.ts';
import { muwatta, type Pages, skeleton } from './muwatta.ts';

const [src, out, packed] = process.argv.slice(2);
if (!src || !out || !packed) { console.error('Usage: node scripts/build-books.ts <sources> <public/books> <packed books of hadith>'); process.exit(1); }
const read = <T,>(f: string): T => JSON.parse(readFileSync(join(src, f), 'utf8')) as T;
const tidy = (t: string) => t.replace(/[\u200e\u200f\u202a-\u202e\ufeff\ufffc]/g, '').replace(/[ \t\r\n]+/g, ' ').trim();

// --- files ---------------------------------------------------------------------------------------------------------------------------
// Each file is JSON packed with gzip. The app asks for it with the fingerprint of its book, so a new edition is never mixed with an old one.
const books = new Map<string, { hash: ReturnType<typeof createHash>; files: number; size: number }>();
function put(book: string, name: string | number, data: unknown) {
  const b = books.get(book) ?? { hash: createHash('sha256'), files: 0, size: 0 }; books.set(book, b);
  if (!b.files) mkdirSync(join(out, book), { recursive: true });
  const text = JSON.stringify(data), z = gzipSync(text, { level: 9 });
  b.hash.update(`${name}`).update(text); b.files++; b.size += z.length;
  writeFileSync(join(out, book, `${name}.pack`), z);
}
const made = (book: string) => { const b = books.get(book)!; return { v: b.hash.digest('hex').slice(0, 8), files: b.files, size: b.size }; };

// --- tafsir --------------------------------------------------------------------------------------------------------------------------
const AYAHS = (JSON.parse(readFileSync(join(out, '../data/quran.json'), 'utf8')) as { surahs: { ayahs: number }[] }).surahs.map((s) => s.ayahs);
/** One surah: the texts, and for each verse which text is about it (-1: the book has none). Verses that share a text are one group. */
interface Notes { t: string[]; of: number[] }
function tafsir(id: string, text: (s: number, a: number) => string | undefined) {
  let none = 0, shared = 0;
  for (let s = 1; s <= 114; s++) {
    const n: Notes = { t: [], of: [] };
    for (let a = 1; a <= AYAHS[s - 1]; a++) {
      const t = text(s, a) ?? '';
      if (!t) { n.of.push(-1); none++; continue; }
      const last = n.t.length - 1;
      if (last >= 0 && n.t[last] === t && n.of[a - 2] === last) shared++; else n.t.push(t);
      n.of.push(n.t.length - 1);
    }
    put(id, s, n);
  }
  console.log(`${id}: verses without a text of their own ${none}, that share the one before ${shared}`);
}
/** Paragraphs stay; everything else as `tidy`. */
const paragraphs = (t: string) => t.split(/\r?\n+/).map(tidy).filter(Boolean).join('\n');
function fromBase(id: string, file: string) {
  const db = new DatabaseSync(join(src, 'tafsir', file), { readOnly: true }), m = new Map<string, string>();
  for (const r of db.prepare('select sura, aya, translation, footnotes from translations').all() as { sura: number; aya: number; translation: string; footnotes: string | null }[]) m.set(`${r.sura}:${r.aya}`, paragraphs(`${r.translation}${r.footnotes ? `\n${r.footnotes}` : ''}`));
  tafsir(id, (s, a) => m.get(`${s}:${a}`));
}
function fromFiles(id: string, dir: string, clean = (t: string) => t) {
  const m = new Map<string, string>();
  for (let s = 1; s <= 114; s++) for (const r of ayahs(read(`tafsir/${dir}/${s}.json`))) m.set(`${s}:${r.ayah}`, paragraphs(clean(r.text)));
  tafsir(id, (s, a) => m.get(`${s}:${a}`));
}
const ayahs = (d: { ayahs: { ayah: number; text: string }[] } | { ayah: number; text: string }[]) => (Array.isArray(d) ? d : d.ayahs);

// --- the encyclopedia: hadiths in English with an explanation --------------------------------------------------------------------------
const en = new DatabaseSync(join(src, 'encyclopedia/en.sqlite'), { readOnly: true }), ar = new DatabaseSync(join(src, 'encyclopedia/ar.sqlite'), { readOnly: true });
interface Entry { id: number; title: string; hadeeth: string; explanation: string; hints: string | null; hadeeth_ar: string; grade: string; attribution: string }
const entries = en.prepare('select id, title, hadeeth, explanation, hints, hadeeth_ar, grade, attribution from hadeeths order by tarteeb, id').all() as unknown as Entry[];
const place = new Map(entries.map((e, i) => [e.id, i])); // the app knows an entry by its place in the list

rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
fromFiles('mukhtasar-en', 'en-tafsir-al-mukhtasar'); fromBase('mukhtasar', 'mokhtasar.sqlite'); fromBase('muyassar', 'moyassar.sqlite'); fromBase('siraj', 'seraj.sqlite');
fromFiles('jalalayn', 'ar-tafsir-al-jalalayn');
// Ibn Kathir's own text: the notes on manuscripts that a modern editor put between double brackets are not his, and stay out.
fromFiles('ibn-kathir', 'ar-tafsir-ibn-kathir', (t) => t.replace(/ ?\[\[[\s\S]*?\]\]/g, '').replace(/ +([.،:؛])/g, '$1'));

// Malik's Muwaṭṭaʾ: a file for each book of it, and the list of them.
const inQuran = skeleton((JSON.parse(readFileSync(join(out, '../data/quran.json'), 'utf8')) as { text: string[] }).text.join(' '));
const malik = muwatta(read<Pages>('hadith/muwatta.json'), (w) => inQuran.includes(w));
if (malik.doubtful.length) throw new Error(`Not in the Quran: ${malik.doubtful[0]}`);
for (const c of malik.chapters) put('malik', c.id, c.texts);
put('malik', 'index', { graders: [], chapters: malik.chapters.map(({ id, en, ar, texts }) => ({ id, en, ar, n: texts.length, from: texts[0].n, to: texts[texts.length - 1].n, x: 0 })) });

/** Where an entry of the encyclopedia stands in the books: at most three places in each. */
const found = new Map<number, [book: string, chapter: number, n: string][]>(), sizes = new Map<string, number>();
for (const id of ['riyad', 'bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai', 'ibnmajah', 'adab', 'shamail', 'qudsi']) {
  const b = new Uint8Array(readFileSync(join(packed, `${id}.pack`))); sizes.set(id, b.length);
  for (const c of (await unwrap<{ chapters: { id: number }[] }>(b, 'index')).chapters) for (const t of await unwrap<{ n: string; x?: number[] }[]>(b, String(c.id))) if (t.n) for (const e of t.x ?? []) { const l = found.get(e) ?? found.set(e, []).get(e)!; if (l.filter((y) => y[0] === id).length < 3) l.push([id, c.id, t.n]); }
}

// The encyclopedia itself, 64 entries to a file, in its own order; and the topics, with the place of each entry in that order.
const EACH = 64;
for (let k = 0; k * EACH < entries.length; k++) put('topics', k, entries.slice(k * EACH, (k + 1) * EACH).map((e) => ({
  id: e.id, t: tidy(e.title), en: paragraphs(e.hadeeth), ar: paragraphs(e.hadeeth_ar), ex: paragraphs(e.explanation), l: (JSON.parse(e.hints || '[]') as string[] | null)?.map(tidy).filter(Boolean) ?? [], g: tidy(e.grade), by: tidy(e.attribution), at: found.get(e.id) ?? [],
})));
const cats = en.prepare('select id, title, parent_id from categories order by id').all() as { id: number; title: string; parent_id: number }[], inside = new Map<number, number[]>();
for (const r of en.prepare('select category_id c, hadeeth_id h from category_hadeeth').all() as { c: number; h: number }[]) (inside.get(r.c) ?? inside.set(r.c, []).get(r.c)!).push(place.get(r.h)!);
// The Forty of an-Nawawi, in his order: for each the entry of the encyclopedia with this hadith, chosen by hand.
const FORTY = [66511, 4563, 66512, 66513, 66514, 66515, 66516, 4211, 66517, 66518, 66519, 65255, 66520, 4714, 5437, 4709, 66521, 4302, 66522, 66523, 66524, 66525, 66526, 4810, 4558, 66527, 66540, 66529, 66530, 66510, 4307, 66531, 66532, 65001, 4706, 4801, 66533, 66534, 4216, 4704, 66535, 5456];
put('topics', 'list', { ids: entries.map((e) => e.id), titles: entries.map((e) => tidy(e.title)), topics: cats.map((c) => [c.id, tidy(c.title), c.parent_id, (inside.get(c.id) ?? []).sort((a, b) => a - b)]), forty: FORTY.map((id) => place.get(id)!) });

// --- the list of books -------------------------------------------------------------------------------------------------------------------
const QURANENC = 'QuranEnc.com', SUNNAH = 'sunnah.com', MALIK = { id: 'malik', name: 'Al-Muwaṭṭaʾ', ar: 'موطأ مالك', by: 'Mālik (d. 795)', at: 'malik' };
const TAFSIR = [
  { id: 'mukhtasar-en', name: 'Al-Mukhtasar', ar: 'المختصر في التفسير', lang: 'en', by: 'Tafsir Center for Quranic Studies', note: 'Short and clear', from: 'Al-Mukhtasar in Interpreting the Noble Quran (English) by Tafsir Center for Quranic Studies, version 1750675955', url: 'https://qul.tarteel.ai/resources/tafsir/english-al-mukhtasar?tab=licence' },
  { id: 'mukhtasar', name: 'Al-Mukhtaṣar', ar: 'المختصر في التفسير', lang: 'ar', by: 'Tafsir Center for Quranic Studies', note: 'Short and clear', from: `${QURANENC}, version 1.0.0`, url: 'https://quranenc.com/en/browse/arabic_mokhtasar' },
  { id: 'muyassar', name: 'Al-Muyassar', ar: 'التفسير الميسر', lang: 'ar', by: 'King Fahd Complex', note: 'Easy Arabic', from: `${QURANENC}, version 1.0.1`, url: 'https://quranenc.com/en/browse/arabic_moyassar' },
  { id: 'siraj', name: 'As-Sirāj', ar: 'السراج في بيان غريب القرآن', lang: 'ar', by: 'Muḥammad al-Khuḍayrī', note: 'Rare words', from: `${QURANENC}, version 1.0.1`, url: 'https://quranenc.com/en/browse/arabic_seraj' },
  { id: 'jalalayn', name: 'Al-Jalālayn', ar: 'تفسير الجلالين', lang: 'ar', by: 'al-Maḥallī (d. 1459) and as-Suyūṭī (d. 1505)', note: 'A gloss between the words', from: 'Quranic Universal Library', url: 'https://qul.tarteel.ai/resources/tafsir' },
  { id: 'ibn-kathir', name: 'Ibn Kathīr', ar: 'تفسير ابن كثير', lang: 'ar', by: 'Ibn Kathīr (d. 1373)', note: 'Quran by Quran and hadith', from: 'Quranic Universal Library', url: 'https://qul.tarteel.ai/resources/tafsir' },
];
const HADITH = [
  { id: 'riyad', name: 'Riyāḍ aṣ-Ṣāliḥīn', ar: 'رياض الصالحين', by: 'an-Nawawī (d. 1277)', at: 'riyadussalihin' },
  { id: 'bukhari', name: 'Ṣaḥīḥ al-Bukhārī', ar: 'صحيح البخاري', by: 'al-Bukhārī (d. 870)', at: 'bukhari' },
  { id: 'muslim', name: 'Ṣaḥīḥ Muslim', ar: 'صحيح مسلم', by: 'Muslim (d. 875)', at: 'muslim' },
  { id: 'abudawud', name: 'Sunan Abī Dāwūd', ar: 'سنن أبي داود', by: 'Abū Dāwūd (d. 889)', at: 'abudawud' },
  { id: 'tirmidhi', name: 'Jāmiʿ at-Tirmidhī', ar: 'جامع الترمذي', by: 'at-Tirmidhī (d. 892)', at: 'tirmidhi' },
  { id: 'nasai', name: 'Sunan an-Nasāʾī', ar: 'سنن النسائي', by: 'an-Nasāʾī (d. 915)', at: 'nasai' },
  { id: 'ibnmajah', name: 'Sunan Ibn Mājah', ar: 'سنن ابن ماجه', by: 'Ibn Mājah (d. 887)', at: 'ibnmajah' },
  { id: 'adab', name: 'Al-Adab al-Mufrad', ar: 'الأدب المفرد', by: 'al-Bukhārī (d. 870)', at: 'adab' },
  { id: 'shamail', name: 'Ash-Shamāʾil', ar: 'الشمائل المحمدية', by: 'at-Tirmidhī (d. 892)', at: 'shamail' },
  { id: 'qudsi', name: 'Forty Ḥadīth Qudsī', ar: 'الأربعون القدسية', by: '', at: 'qudsi40' },
];
writeFileSync(join(out, 'index.json'), JSON.stringify({
  tafsir: TAFSIR.map((t) => ({ ...t, ...made(t.id) })),
  hadith: [...HADITH.map((h) => ({ ...h, from: SUNNAH, size: sizes.get(h.id) })), { ...MALIK, from: 'Arabic Wikisource', ...made('malik') }],
  topics: { ...made('topics'), count: entries.length, each: EACH, from: 'HadeethEnc.com', url: 'https://hadeethenc.com' },
}));
console.log([...books].map(([k, b]) => `${k} ${b.files} files ${(b.size / 1024).toFixed(0)} KB`).join('\n'));
