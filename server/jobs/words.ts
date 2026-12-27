// The meaning of every word in English, from Quran.com (Quran Foundation), for the copy that the app reads.
// Usage: node server/jobs/words.ts <folder> [--again]        QF_ID and QF_SECRET: the app's own access, from https://dev-console.quran.foundation
// They come only when they have changed since the last time, or with --again.
//
// Their terms (https://api-docs.quran.foundation/legal/developer-terms/): a copy on our own server is allowed when only our app reads it and
// it is refreshed at least every 7 days through their Content Sync. Nothing of it may stand in a repository or be built into a package.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { wrap } from '../../src/lib/parcel.ts';
import { SERVER } from '../../src/lib/server.ts';
import { countsOf, type Row, saidFrom, wordsFrom } from './words-of.ts';

const LOGIN = 'https://oauth2.quran.foundation/oauth2/token', API = 'https://apis.quran.foundation/content/api/v4', ENGLISH = 59;
const [out, again] = process.argv.slice(2), { QF_ID, QF_SECRET } = process.env, home = process.env.RATTIL_SERVER || SERVER;
// A copy of the project has no keys, and nothing to do. When only one is missing, something is wrong.
if (out && !QF_ID && !QF_SECRET && process.env.GITHUB_ACTIONS) { console.log('::notice::There are no keys here, so nothing is fetched.'); process.exit(0); }
if (!out || !QF_ID || !QF_SECRET) { console.error('Usage: QF_ID=… QF_SECRET=… node server/jobs/words.ts <folder>'); process.exit(1); }

/** When they are busy or have had enough, they say how long to wait. */
async function ask(url: string, how: RequestInit): Promise<Response> {
  for (let go = 0; ; go++) {
    const r = await fetch(url, { ...how, signal: AbortSignal.timeout(120_000) });
    if (go === 3 || (r.status !== 429 && r.status < 500)) return r;
    await new Promise((ok) => setTimeout(ok, (Number(r.headers.get('retry-after')) || 120) * 1000));
  }
}
/** What they called the state of the words that our server has. In its first minutes a new server may answer with a page of Cloudflare's instead. */
const have = again ? '' : await fetch(`${home}/v1/status?words=`).then(async (x) => ((await x.json()) as { files?: { about?: { etag?: string } }[] }).files?.[0]?.about?.etag ?? '').catch(() => '');
const login = await ask(LOGIN, { method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${QF_ID}:${QF_SECRET}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials&scope=content.sync.read' });
if (!login.ok) throw new Error(`Quran Foundation did not let us in: ${login.status}`);
const { access_token } = await login.json() as { access_token: string };

const r = await ask(`${API}/resources/snapshots/word_by_word_translations/${ENGLISH}`, { headers: { 'x-auth-token': access_token, 'x-client-id': QF_ID, ...(have ? { 'If-None-Match': have } : {}) } });
if (r.status === 304) { console.log('words: nothing has changed'); process.exit(0); }
if (!r.ok) throw new Error(`The words did not come: ${r.status}`);
const { records } = await r.json() as { records: Row[] };
const data = (name: string) => JSON.parse(readFileSync(new URL(`../../public/data/${name}.json`, import.meta.url), 'utf8')), quran = data('quran'), words = wordsFrom(records, countsOf(quran)), said = await saidFrom(words, quran, data('arabic'));
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'words.pack'), wrap([['en', new Uint8Array(gzipSync(JSON.stringify({ words, said }), { level: 9 }))]]));
writeFileSync(join(out, 'words.about.json'), JSON.stringify({ etag: r.headers.get('etag') ?? '' }));
console.log(`words: ${records.length} rows, ${words.length} verses, ${Object.keys(said).length} shared phrases`);
