// Fetches the books of hadith from the API of sunnah.com, for the copy that the app reads. They ask for a refresh at least once a month.
// Usage: node server/jobs/sunnah.ts <folder>        The folder must be outside the project: what is fetched does not belong in the repository.
//
// They allow 5 requests a second and 5,000 a day. This stays far below: one request at a time, two a second at most, and never more than
// 2,000 a day. A full refresh takes about 700. Every answer is kept, so a run that stopped goes on where it was and asks for nothing twice.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const PAUSE = 500, A_DAY = 2000, FRESH = 25 * 86_400_000;
/** Their names for the books that the app has. They name Malik's Muwaṭṭaʾ too, but have no text of it here. */
export const BOOKS = ['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai', 'ibnmajah', 'riyadussalihin', 'adab', 'shamail', 'qudsi40'];

const out = resolve(process.argv[2] ?? ''), inside = relative(resolve(import.meta.dirname, '../..'), out);
if (!process.argv[2] || !inside.startsWith('..')) { console.error('Usage: node server/jobs/sunnah.ts <folder outside the project>'); process.exit(1); }
if (!process.env.SUNNAH_KEY && process.env.GITHUB_ACTIONS) { console.log('::notice::There is no key here, so nothing is fetched.'); process.exit(0); }
mkdirSync(out, { recursive: true });

const save = (f: string, x: unknown) => { mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(`${f}.part`, JSON.stringify(x)); renameSync(`${f}.part`, f); };
const COUNT = join(out, 'asked.json'), day = () => new Date().toISOString().slice(0, 10);
const asked = () => { const x = existsSync(COUNT) ? JSON.parse(readFileSync(COUNT, 'utf8')) as { day: string; n: number } : null; return x?.day === day() ? x.n : 0; };
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

interface Page<T> { data: T[]; total: number; next: number | null }
let last = 0, news = 0;
/** One page. The key is only ever read from the environment; where a proxy adds it, there is none to read. */
async function ask<T>(path: string, name: string): Promise<Page<T>> {
  const file = join(out, `${name}.json`);
  if (existsSync(file)) { const x = JSON.parse(readFileSync(file, 'utf8')) as { at: number; page: Page<T> }; if (Date.now() - x.at < FRESH) return x.page; }
  for (let go = 0; ; go++) {
    const n = asked();
    if (n >= A_DAY) throw new Error(`${n} requests today. That is enough; the rest comes tomorrow.`);
    await wait(Math.max(0, last + PAUSE - Date.now()));
    last = Date.now(); save(COUNT, { day: day(), n: n + 1 }); // counted before it is sent, so that one that fails counts too
    const r = await fetch(`https://api.sunnah.com/v1/${path}`, { headers: process.env.SUNNAH_KEY ? { 'X-API-Key': process.env.SUNNAH_KEY } : {}, signal: AbortSignal.timeout(60_000) }).catch((e: Error) => e);
    if (r instanceof Response && r.ok) { const page = await r.json() as Page<T>; save(file, { at: Date.now(), page }); news++; return page; }
    const why = r instanceof Response ? `${r.status}` : r.message;
    // Too many requests, or their server is busy: it gets time. Anything else would only fail again.
    if (go === 4 || (r instanceof Response && r.status !== 429 && r.status < 500)) throw new Error(`${path}: ${why}`);
    await wait(Math.max(Number(r instanceof Response && r.headers.get('retry-after')) * 1000 || 0, 5000 * 2 ** go));
  }
}
async function all<T>(path: string, name: string): Promise<{ list: T[]; total: number }> {
  const list: T[] = [];
  for (let p: number | null = 1, total = 0; ; ) { const x: Page<T> = await ask<T>(`${path}?limit=100&page=${p}`, `${name}-${p}`); list.push(...x.data); total = x.total; p = x.next; if (!p) return { list, total }; }
}

for (const c of BOOKS) {
  const { list } = await all<{ bookNumber: string; numberOfHadith: number }>(`collections/${c}/books`, `${c}/books`);
  let n = 0;
  for (const b of list) { const x = await all<unknown>(`collections/${c}/books/${b.bookNumber}/hadiths`, `${c}/${b.bookNumber}`); if (x.list.length !== x.total) throw new Error(`${c} ${b.bookNumber}: ${x.list.length} of ${x.total}`); n += x.total; }
  console.log(`${c}: ${list.length} parts, ${n} hadiths, ${asked()} requests today`);
}
console.log(`done, ${news} pages were new`);
