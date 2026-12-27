// Packs the books of hadith that server/jobs/sunnah.ts has fetched, one parcel for each book.
// Usage: node server/jobs/hadith.ts <folder with the answers> <folder for the parcels>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { wrap } from '../../src/lib/parcel.ts';
import { bookOf, type Known, type TheirBook, type TheirHadith } from './hadith-of.ts';

/** How the app calls a book, how sunnah.com does, and how many texts it has at least. Less means that something went wrong. */
const BOOKS: [id: string, theirs: string, least: number][] = [['riyad', 'riyadussalihin', 1890], ['bukhari', 'bukhari', 7270], ['muslim', 'muslim', 7450], ['abudawud', 'abudawud', 5270], ['tirmidhi', 'tirmidhi', 4040], ['nasai', 'nasai', 5750], ['ibnmajah', 'ibnmajah', 4335], ['adab', 'adab', 1180], ['shamail', 'shamail', 395], ['qudsi', 'qudsi40', 40]];
const [from, out, ...only] = process.argv.slice(2);
if (!from || !out) { console.error('Usage: node server/jobs/hadith.ts <folder with the answers> <folder for the parcels>'); process.exit(1); }
if (!existsSync(from)) { console.log('Nothing was fetched.'); process.exit(0); }
const known = JSON.parse(readFileSync(new URL('known.json', import.meta.url), 'utf8')) as Known;
const all = <T,>(name: string): T[] => { const l: T[] = []; for (let p: number | null = 1; p; ) { const { page } = JSON.parse(readFileSync(join(from, `${name}-${p}.json`), 'utf8')) as { page: { data: T[]; next: number | null } }; l.push(...page.data); p = page.next; } return l; };
const pack = (x: unknown) => new Uint8Array(gzipSync(JSON.stringify(x), { level: 9 }));

mkdirSync(out, { recursive: true });
// Only what the API has. It lacks seven chapters of al-Adab al-Mufrad: for these the app leads to sunnah.com. The Muwaṭṭaʾ, of which it has no
// text, comes with the app (scripts/muwatta.ts).
// Chapters that they add come by themselves.
for (const [id, theirs, least] of BOOKS) {
  if (only.length && !only.includes(id)) continue;
  const parts = all<TheirBook>(`${theirs}/books`), { index, chapters, lost } = bookOf(id, parts, new Map(parts.map((p) => [p.bookNumber, all<TheirHadith>(`${theirs}/${p.bookNumber}`)])), known);
  const texts = [...chapters.values()].flat(), n = texts.length;
  if (n < least) throw new Error(`${id} has only ${n} texts`);
  const file = wrap([['index', pack(index)], ...index.chapters.map((c): [string, Uint8Array] => [String(c.id), pack(chapters.get(c.id))])]);
  writeFileSync(join(out, `${id}.pack`), file);
  console.log(`${id}: ${n} texts in ${index.chapters.length} chapters, ${texts.filter((t) => t.e).length} in English, ${texts.filter((t) => t.g).length} judged, ${texts.filter((t) => t.x).length} explained, ${lost} known ones not found, ${(file.length / 1e6).toFixed(2)} MB`);
}
