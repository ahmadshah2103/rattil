// Files from the server: they stay on the device, only what has changed is loaded, and nothing broken ever takes the place of what is here.
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import type * as Remote from '../src/lib/remote.ts';

const hashOf = (t: string) => createHash('sha256').update(t).digest('hex'), text = (f: Remote.Here | null) => f && new TextDecoder().decode(f.bytes);
/** What the server has, what it sends in its place, and what it was asked for. */
const has = new Map<string, string>(), sends = new Map<string, string>(), gone = new Set<string>(); let asked: string[] = [], loaded: string[] = [], down = false;
globalThis.fetch = (async (u: string | URL) => {
  const url = new URL(String(u)); if (down) throw new TypeError('no connection');
  if (url.pathname === '/v1/status') {
    asked.push(url.search.slice(1));
    const q = [...url.searchParams];
    return Response.json({ files: q.flatMap(([id, h]) => { const t = has.get(id); return t !== undefined && !(h && hashOf(t).startsWith(h)) ? [{ id, hash: hashOf(t), size: t.length, url: `https://storage.example/${id}` }] : []; }), gone: q.flatMap(([id, h]) => (h && gone.has(id) ? [id] : [])), seconds: 3600 });
  }
  const id = url.pathname.slice(1); loaded.push(id);
  return new Response(sends.get(id) ?? has.get(id));
}) as typeof fetch;
let n = 0;
/** The app as it is after it was closed and opened again. */
const start = async () => { asked = []; loaded = []; const at = `../src/lib/remote.ts?start=${++n}`; return await import(at) as typeof Remote; };

test('a file is loaded once, and is there without the internet after that', async () => {
  has.set('words', 'one');
  let r = await start();
  assert.equal(await r.look('words'), null); assert.equal(r.stateOf('words').is, 'away');
  const [a, b] = await Promise.all([r.get('words'), r.get('words')]);
  assert.equal(text(a), 'one'); assert.equal(a, b); assert.deepEqual([asked, loaded], [['words='], ['words']]); assert.equal(r.stateOf('words').is, 'here');
  assert.equal(await r.get('words'), a); assert.equal(await r.look('words'), a); assert.equal(loaded.length, 1, 'not a second time');
  r = await start(); down = true;
  assert.equal(text(await r.get('words')), 'one'); assert.deepEqual(loaded, []); down = false;
});
test('what is not what it should be is never taken', async () => {
  const r = await start(); has.set('bukhari', 'the book');
  for (const bad of ['the bo0k', 'the bo', 'the book and more', '']) {
    sends.set('bukhari', bad); await assert.rejects(r.get('bukhari'), bad); assert.equal(r.stateOf('bukhari').is, 'failed'); assert.equal(r.stateOf('bukhari').file, null);
  }
  assert.equal(await (await start()).look('bukhari'), null, 'nothing of it was kept');
  sends.clear(); assert.equal(text(await r.get('bukhari')), 'the book'); assert.equal(r.stateOf('bukhari').is, 'here');
});
test('once a day only what has changed is loaded, and it is used from the next start on', async () => {
  let r = await start(); await r.look('words'); has.set('words', 'two');
  await r.refresh();
  assert.equal(asked.length, 1); assert.deepEqual([...new URLSearchParams(asked[0])].sort(), [['bukhari', hashOf('the book').slice(0, 16)], ['words', hashOf('one').slice(0, 16)]], 'the server hears nothing but these'); assert.deepEqual(loaded, ['words']);
  assert.equal(text(r.stateOf('words').file), 'one', 'nothing changes under a reader');
  await r.refresh(); assert.deepEqual(loaded, ['words'], 'not again');
  r = await start(); assert.equal(text(await r.look('words')), 'two');
});
test('the one before stays when the newer one cannot be had', async () => {
  let r = await start(); has.set('words', 'three'); sends.set('words', 'thr33');
  await assert.rejects(r.refresh()); sends.clear(); down = true; await assert.rejects(r.refresh()); down = false;
  r = await start(); assert.equal(text(await r.look('words')), 'two');
});
test('what was taken back is deleted, and a server that knows nothing deletes nothing', async () => {
  let r = await start(); has.clear(); await r.refresh();
  assert.equal(text(await (await start()).look('words')), 'two');
  gone.add('words'); r = await start(); await r.look('words'); await r.refresh();
  assert.equal(r.stateOf('words').is, 'away'); r = await start(); assert.equal(await r.look('words'), null); assert.equal(text(await r.look('bukhari')), 'the book');
});
test('a book that somebody has deleted is gone, and comes when it is opened', async () => {
  const notes = new Map<string, string>(); Object.assign(globalThis, { localStorage: { getItem: (k: string) => notes.get(k) ?? null, setItem: (k: string, v: string) => void notes.set(k, v) } });
  gone.clear(); has.set('bukhari', 'the book'); let r = await start(); await r.look('bukhari'); await r.drop('bukhari');
  assert.equal(r.stateOf('bukhari').is, 'away'); assert.equal(await r.look('bukhari'), null);
  assert.deepEqual(JSON.parse(localStorage.getItem('rattil.unwanted')!), ['bukhari']);
  r = await start(); assert.equal(await r.look('bukhari'), null); assert.equal(text(await r.get('bukhari')), 'the book');
  assert.deepEqual(JSON.parse(localStorage.getItem('rattil.unwanted')!), []); assert.equal(text(await (await start()).look('bukhari')), 'the book');
});
