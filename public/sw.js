// Keeps the app, its data and the model on this device, and every recitation once it has been heard, for a week (src/lib/kept.ts).
// The build puts in a fingerprint of all files, so a new version starts with a store of its own, and the list of files, each with a fingerprint too.
// Books are kept as soon as they are opened. Their addresses have a fingerprint of their own, so they outlive a new version of the app.
const APP = 'rattil-app-__BUILD__', AUDIO = 'rattil-audio', BOOKS = 'rattil-books', FILES = {/*__FILES__*/}, NAMES = Object.keys(FILES);
// What was built for the version before. A tab that is still open with that one may ask for more of it, and the web host has it no longer.
const BEFORE = 'rattil-before', BUILT = /\/assets\//;
/** Books that belong to the app itself. */
const OURS = /\/books\/(topics|mukhtasar|mukhtasar-en|muyassar|siraj|jalalayn|ibn-kathir|malik)\//;
// Listening, the sounds of single letters, and the letters of all pages. A page that was opened stays here anyway.
const HEAVY = /^(model|ort|voice|words|data\/timing)\/|^data\/plates\/\d/;
const address = (f) => new URL(f, self.registration.scope).href;
/** Under this address every version leaves its list for the next one. */
const LIST = 'files-of-this-version';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k.startsWith('rattil-app-') && k !== APP);
  const c = await caches.open(APP);
  if (old.length) {
    await caches.delete(BEFORE);
    const before = await caches.open(BEFORE), from = await caches.open(old[old.length - 1]), was = await from.match(address(LIST)).then((r) => r?.json()).catch(() => null) ?? {};
    const have = new Set((await from.keys()).map((r) => r.url)), take = async (url, to) => { const x = await from.match(url); if (x) await to.put(url, x).catch(() => {}); };
    // What has not changed does not have to be loaded again.
    for (const f of NAMES) if (have.has(address(f)) && (was[f] === FILES[f] || BUILT.test(address(f)))) { await take(address(f), c); have.delete(address(f)); }
    for (const url of have) if (BUILT.test(url)) await take(url, before);
    for (const k of old) await caches.delete(k);
  }
  await c.put(address(LIST), new Response(JSON.stringify(FILES))).catch(() => {});
  // The books of hadith come from the server now (src/lib/remote.ts). Their old files would only take up room.
  const books = await caches.open(BOOKS);
  for (const r of await books.keys()) if (!OURS.test(r.url)) await books.delete(r);
  await self.clients.claim();
})()));

// The page asks for more files once it is up and running: `keep` for all that is needed to read, `keep all` for the rest too, and `count`
// for nothing but how many are here. Whoever sends a port along hears how far it is: files that are here, out of so many.
self.addEventListener('message', (e) => {
  if (!/^(keep|keep all|count)$/.test(e.data)) return;
  const port = e.ports[0];
  e.waitUntil((async () => {
    const c = await caches.open(APP), have = new Set((await c.keys()).map((r) => r.url)), todo = NAMES.filter((f) => !have.has(address(f)));
    let left = todo.length;
    const say = (done) => port?.postMessage({ here: NAMES.length - left, of: NAMES.length, done });
    try {
      if (e.data !== 'count') for (const f of todo) {
        if (e.data === 'keep' && HEAVY.test(f)) continue;
        const r = await fetch(address(f), { cache: 'no-cache' }); // this version's file, and not one that the browser still has from the last
        if (!r.ok) throw new Error(String(r.status));
        await c.put(address(f), sealed(r));
        left--;
        say(false);
      }
    } catch { /* offline, or there is no room: what is missing comes the next time */ }
    say(true);
  })());
});

// Web hosts seldom send the two headers that allow the model several CPU threads, so they are added here.
function sealed(r) {
  if (r.headers.has('Cross-Origin-Embedder-Policy') && !r.redirected) return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}

async function audio(req) {
  const c = await caches.open(AUDIO), hit = await c.match(req.url);
  if (hit) return part(hit, req.headers.get('range'));
  if (req.headers.get('range')) return fetch(req); // a long one, played while it comes; the page asks for all of it later
  const r = await fetch(req.url, { mode: 'cors' });
  if (r.ok && r.status === 200) { const h = new Headers(r.headers), x = r.clone(); h.set('x-heard', String(Date.now())); c.put(req.url, new Response(x.body, { status: 200, headers: h })).catch(() => {}); }
  return r;
}
async function book(req) {
  const c = await caches.open(BOOKS), hit = await c.match(req.url);
  if (hit) return hit;
  try {
    const r = await fetch(req);
    // It is written before it is handed over: who saves a book counts what has arrived.
    if (r.ok) try { await c.delete(req.url, { ignoreSearch: true }); await c.put(req.url, r.clone()); } catch { /* there is no room */ }
    return r;
  } catch (err) {
    const old = await c.match(req.url, { ignoreSearch: true });
    if (old) return old;
    throw err;
  }
}
async function part(res, range) {
  const m = range && /bytes=(\d+)-(\d*)/.exec(range);
  if (!m) return res;
  const b = await res.arrayBuffer(), a = +m[1], z = m[2] ? Math.min(+m[2], b.byteLength - 1) : b.byteLength - 1;
  return new Response(b.slice(a, z + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Content-Range': `bytes ${a}-${z}/${b.byteLength}`, 'Content-Length': String(z - a + 1), 'Accept-Ranges': 'bytes', 'Cross-Origin-Resource-Policy': 'cross-origin' } });
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), page = e.request.mode === 'navigate';
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'everyayah.com') { e.respondWith(audio(e.request)); return; }
  if (u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  if (u.pathname.endsWith('.pack')) { e.respondWith(book(e.request)); return; }
  e.respondWith((async () => {
    const c = await caches.open(APP), key = page ? self.registration.scope : e.request.url;
    // The page itself is asked for afresh, so that a new version is seen at once; the rest belongs to this version.
    if (!page) { const hit = await c.match(key, { ignoreVary: true }); if (hit) return hit; }
    try {
      // Built files have the fingerprint of what is in them. The others are asked for afresh, so that no old one gets among the new ones.
      const r = await fetch(e.request, BUILT.test(u.pathname) ? undefined : { cache: 'no-cache' });
      if (r.status === 404 && BUILT.test(u.pathname)) { const old = await caches.match(e.request.url, { cacheName: BEFORE, ignoreVary: true }); if (old) return old; }
      if (r.status !== 200) return r;
      const out = sealed(r);
      c.put(key, out.clone()).catch(() => {});
      return out;
    } catch (err) {
      const hit = (await c.match(key, { ignoreVary: true })) ?? (await caches.match(key, { cacheName: BEFORE, ignoreVary: true }));
      if (hit) return hit;
      throw err;
    }
  })());
});
