// The service worker (public/sw.js): what a new version takes over from the one before, and what it loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const HOST = 'https://host/app/';
type Files = Record<string, string>;
/** A web host, and a browser that keeps its stores from one version to the next. */
function world() {
  const stores = new Map<string, Map<string, Response>>(), host = { files: {} as Files, asked: [] as string[], down: false };
  const open = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!, at = (r: string | { url: string }) => (typeof r === 'string' ? r : r.url);
    return { keys: async () => [...m.keys()].map((url) => ({ url })), match: async (r: string | { url: string }) => m.get(at(r))?.clone(), put: async (r: string | { url: string }, x: Response) => { m.set(at(r), x); }, delete: async (r: string) => m.delete(r) };
  };
  const caches = {
    keys: async () => [...stores.keys()], open: async (n: string) => open(n), delete: async (n: string) => stores.delete(n),
    match: async (r: string, o: { cacheName: string }) => (stores.has(o.cacheName) ? open(o.cacheName).match(r) : undefined),
  };
  const fetch = async (r: string | { url: string }) => {
    const f = (typeof r === 'string' ? r : r.url).replace(HOST, '') || './';
    host.asked.push(f);
    if (host.down) throw new TypeError('offline');
    return f in host.files ? new Response(host.files[f]) : new Response('', { status: 404 });
  };
  /** Puts a version on the host and starts its worker, as the build would write it: each file with a fingerprint of what is in it. */
  const version = async (build: string, files: Files) => {
    host.files = files; host.asked = [];
    const on = new Map<string, (e: unknown) => void>(), list = Object.entries(files).map(([f, t]) => `${JSON.stringify(f)}: '${t}'`).join(', ');
    const code = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8').replace('__BUILD__', build).replace('/*__FILES__*/', list);
    const self = { addEventListener: (t: string, f: (e: unknown) => void) => on.set(t, f), skipWaiting() {}, clients: { claim: async () => {} }, registration: { scope: HOST } };
    runInNewContext(code, { self, caches, fetch, URL, Response, Headers, Set, Map, JSON, location: { origin: 'https://host' } });
    const run = async (type: string, e: object) => { let p: Promise<unknown> = Promise.resolve(); on.get(type)!({ waitUntil: (x: Promise<unknown>) => { p = x; }, respondWith: (x: Promise<unknown>) => { p = x; }, ...e }); return p; };
    await run('activate', {});
    return {
      ask: async (what: string) => { const said: { here: number; of: number; done: boolean }[] = []; await run('message', { data: what, ports: [{ postMessage: (m: typeof said[0]) => said.push(m) }] }); return said.at(-1); },
      get: async (f: string, mode = 'cors') => ((await run('fetch', { request: { url: HOST + f, method: 'GET', mode, headers: new Headers() } })) as Response),
    };
  };
  return { host, stores, version };
}
const ONE: Files = { './': 'page 1', 'assets/a-1.js': 'a1', 'assets/b-1.js': 'b1', 'data/quran.json': 'quran', 'data/words.json': 'words 1', 'model/m.onnx': 'model' };
const TWO: Files = { './': 'page 2', 'assets/a-1.js': 'a1', 'assets/b-2.js': 'b2', 'data/quran.json': 'quran', 'data/words.json': 'words 2', 'model/m.onnx': 'model' };

test('loads what reading needs, and the rest only when it is asked to', async () => {
  const w = world(), one = await w.version('1', ONE);
  assert.deepEqual({ ...(await one.ask('count')) }, { here: 0, of: 6, done: true });
  assert.deepEqual({ ...(await one.ask('keep')) }, { here: 5, of: 6, done: true });
  assert.ok(!w.host.asked.includes('model/m.onnx'));
  assert.deepEqual({ ...(await one.ask('keep all')) }, { here: 6, of: 6, done: true });
});
test('a new version loads only what has changed', async () => {
  const w = world();
  await (await w.version('1', ONE)).ask('keep all');
  const two = await w.version('2', TWO);
  assert.deepEqual({ ...(await two.ask('keep all')) }, { here: 6, of: 6, done: true });
  assert.deepEqual(w.host.asked.sort(), ['./', 'assets/b-2.js', 'data/words.json']);
  assert.equal(await (await two.get('data/words.json')).text(), 'words 2');
  assert.ok(!w.stores.has('rattil-app-1'));
});
test('a tab that is still open with the version before gets its files', async () => {
  const w = world();
  await (await w.version('1', ONE)).ask('keep all');
  const two = await w.version('2', TWO);
  assert.equal(await (await two.get('assets/b-1.js')).text(), 'b1');
  assert.equal((await two.get('assets/never-there.js')).status, 404);
});
test('works without the internet, and shows a new page as soon as there is one', async () => {
  const w = world(), one = await w.version('1', ONE);
  await one.ask('keep all');
  w.host.files = { ...ONE, './': 'page 1, corrected' };
  assert.equal(await (await one.get('', 'navigate')).text(), 'page 1, corrected');
  w.host.down = true;
  assert.equal(await (await one.get('', 'navigate')).text(), 'page 1, corrected');
  assert.equal(await (await one.get('model/m.onnx')).text(), 'model');
});
