// The server of Rattil: a small Worker on Cloudflare in front of a private storage.
//
// The app asks once a day whether a file it has is still the newest. The answer is a short list: only what has changed, each with its
// fingerprint, its size and a signed link. The files themselves come straight from the storage and never pass through here.
// Every file is named after its fingerprint (SHA-256) and never overwritten, so nobody can get half of an old one and half of a new one.
//
// Nothing about whoever asks is kept: no names, no addresses, no log of what was asked for.
import { sha256, signed } from './sign.ts';

/** What is used of Cloudflare's storage. */
export interface Bucket {
  get(name: string): Promise<{ etag: string; text(): Promise<string> } | null>;
  head(name: string): Promise<{ size: number } | null>;
  put(name: string, data: ReadableStream | string, how?: { sha256?: string; onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string }; httpMetadata?: { contentType?: string; cacheControl?: string; contentDisposition?: string } }): Promise<{ size: number } | null>;
  delete(names: string[]): Promise<void>;
}
export interface Env {
  FILES: Bucket;
  /** Counts who asks far too often. Cloudflare keeps the count for a minute. */
  CALM?: { limit(x: { key: string }): Promise<{ success: boolean }> };
  /** Where the storage can be reached, with the name of the bucket. */
  STORAGE: string;
  /** A key that can only read this one bucket: the links are signed with it. */
  READ_ID: string; READ_SECRET: string;
  /** Whoever knows this may put files in. Only the job that prepares the data does. */
  PUBLISH: string;
}
/** `about`: a few words for the app, such as a version. */
export interface File { hash: string; size: number; at: string; about?: Record<string, unknown> }
/** `old`: files that have been replaced, and when. They stay for a while, because somebody may be loading one just now. */
export interface List { files: Record<string, File>; old: Record<string, string>; /** Files that were taken back, and when: whoever has one deletes it. */ gone?: Record<string, string> }

const LIST = 'list.json', LINK = 3600, STAY = 30 * 86_400_000;
const HASH = /^[0-9a-f]{64}$/, ID = /^[a-z0-9][a-z0-9.-]{0,40}$/;
const HEAD = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const say = (x: unknown, status = 200) => Response.json(x, { status, headers: HEAD });
const no = (status: number, why: string) => say({ error: why }, status);
const place = (hash: string) => `files/${hash}`;

/** The list changes a few times a month and is asked for all day long: it is remembered for a minute. */
let known: { at: number; bucket: Bucket; list: List } | null = null;
async function listOf(b: Bucket, now: number): Promise<List> {
  if (known && known.bucket === b && now - known.at < 60_000) return known.list;
  const x = await b.get(LIST), list = x ? JSON.parse(await x.text()) as List : { files: {}, old: {} };
  known = { at: now, bucket: b, list };
  return list;
}

/** `?words=<what the app has of it>&bukhari=`: an empty one is a file that the app does not have yet. */
async function status(q: URLSearchParams, env: Env, now: number): Promise<Response> {
  const asked = [...new Map(q)];
  if (!asked.length || asked.length > 60 || asked.some(([id, has]) => !ID.test(id) || !/^([0-9a-f]{16,64})?$/.test(has))) return no(400, 'Which files?');
  const { files, gone = {} } = await listOf(env.FILES, now), back = asked.flatMap(([id, has]) => (has && Object.hasOwn(gone, id) ? [id] : [])), key = { id: env.READ_ID, secret: env.READ_SECRET };
  const fresh = asked.flatMap(([id, has]) => { const f = Object.hasOwn(files, id) ? files[id] : null; return f && !(has && f.hash.startsWith(has)) ? [{ id, f }] : []; });
  return say({
    files: await Promise.all(fresh.map(async ({ id, f }) => ({
      id, hash: f.hash, size: f.size, at: f.at, ...(f.about ? { about: f.about } : {}),
      url: await signed(`${env.STORAGE}/${place(f.hash)}`, key, LINK, new Date(now)),
    }))),
    ...(back.length ? { gone: back } : {}),
    // A link works for so many seconds. After that the app asks again.
    seconds: LINK,
  });
}

/** Both are turned into fingerprints first, so that the time it takes says nothing about how much of it was right. */
async function mayPublish(r: Request, env: Env): Promise<boolean> {
  const given = /^Bearer (.+)$/.exec(r.headers.get('Authorization') ?? '')?.[1];
  if (!given || (env.PUBLISH ?? '').length < 32) return false;
  const [a, b] = await Promise.all([sha256(given), sha256(env.PUBLISH)]);
  let off = 0; for (let i = 0; i < a.length; i++) off |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return off === 0;
}
/** One file. The storage works out the fingerprint itself and refuses a file that does not have it. `name`: under which a browser saves it. */
async function putFile(hash: string, name: string | null, r: Request, env: Env): Promise<Response> {
  if (!HASH.test(hash) || !r.body || (name !== null && !/^[\w.-]{1,80}$/.test(name))) return no(400, 'A file is named after its SHA-256');
  if (await env.FILES.head(place(hash))) return say({ hash, there: true });
  try { await env.FILES.put(place(hash), r.body, { sha256: hash, httpMetadata: { contentType: 'application/octet-stream', cacheControl: 'private, max-age=31536000, immutable', ...(name ? { contentDisposition: `attachment; filename="${name}"` } : {}) } }); } catch { return no(422, 'The file is not what its name says'); }
  return say({ hash, there: false }, 201);
}
const isFile = (x: unknown): x is Omit<File, 'at'> => { const f = x as File | null; return !!f && HASH.test(f.hash) && Number.isInteger(f.size) && f.size > 0 && (f.about === undefined || typeof f.about === 'object'); };
/** From now on these are the newest. All of them or none, and only once they are all in the storage. `null` takes one off the list. */
async function putList(r: Request, env: Env, now: number): Promise<Response> {
  const x = await r.json().catch(() => null) as { files?: Record<string, unknown> } | null, news = Object.entries(x?.files ?? {});
  if (!news.length || news.length > 200 || news.some(([id, f]) => !ID.test(id) || (f !== null && !isFile(f)))) return no(400, 'That is not a list of files');
  for (const [id, f] of news) if (f && (await env.FILES.head(place((f as File).hash)))?.size !== (f as File).size) return no(409, `${id} is not in the storage`);
  // Somebody else may be writing it at the same time: then it is read again.
  for (let go = 0; go < 4; go++) {
    const was = await env.FILES.get(LIST), list: List = was ? JSON.parse(await was.text()) as List : { files: {}, old: {} }, day = new Date(now).toISOString();
    for (const [id, f] of news) {
      const before = Object.hasOwn(list.files, id) ? list.files[id] : null;
      if (!f) { delete list.files[id]; if (before) (list.gone ??= {})[id] = day; } else if (list.gone) delete list.gone[id];
      if (f && (before?.hash !== (f as File).hash || JSON.stringify(before.about) !== JSON.stringify((f as File).about))) list.files[id] = { ...(f as File), at: day };
      if (before && before.hash !== (f as File | null)?.hash) list.old[before.hash] = day;
    }
    const used = new Set(Object.values(list.files).map((f) => f.hash));
    for (const h of Object.keys(list.old)) if (used.has(h)) delete list.old[h];
    const gone = Object.keys(list.old).filter((h) => now - Date.parse(list.old[h]) > STAY).slice(0, 500);
    for (const h of gone) delete list.old[h];
    if (!(await env.FILES.put(LIST, JSON.stringify(list), { onlyIf: was ? { etagMatches: was.etag } : { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/json' } }))) continue;
    if (gone.length) await env.FILES.delete(gone.map(place));
    known = null;
    return say({ files: Object.keys(list.files).length, old: Object.keys(list.old).length, removed: gone.length });
  }
  return no(409, 'Somebody else is writing the list');
}

export default {
  async fetch(r: Request, env: Env): Promise<Response> {
    const u = new URL(r.url), now = Date.now();
    try {
      if (r.method === 'GET' && u.pathname === '/v1/status') {
        const who = r.headers.get('CF-Connecting-IP');
        if (who && env.CALM && !(await env.CALM.limit({ key: who })).success) return no(429, 'Too many questions. Try again in a minute.');
        return await status(u.searchParams, env, now);
      }
      if (r.method === 'PUT' && u.pathname.startsWith('/v1/files/')) return await mayPublish(r, env) ? await putFile(u.pathname.slice(10), u.searchParams.get('name'), r, env) : no(401, 'Not allowed');
      if (r.method === 'POST' && u.pathname === '/v1/list') return await mayPublish(r, env) ? await putList(r, env, now) : no(401, 'Not allowed');
      return no(404, 'There is nothing here');
    } catch (e) { console.error(e instanceof Error ? e.message : 'failed'); return no(500, 'Something went wrong'); }
  },
};
