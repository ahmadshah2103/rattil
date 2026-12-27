// The server: what it says to whom. The storage here is a small one in memory; server/try.mjs tries the real thing.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import worker, { type Bucket, type Env } from '../server/src/index.ts';
import { signed } from '../server/src/sign.ts';

test('a link is signed as Amazon describes it', async () => {
  // The example in the documentation of the signature, with the signature it has there.
  const u = await signed('https://examplebucket.s3.amazonaws.com/test.txt', { id: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1' }, 86400, new Date('2013-05-24T00:00:00Z'));
  assert.equal(new URL(u).searchParams.get('X-Amz-Signature'), 'aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404');
});

const hashOf = (t: string) => createHash('sha256').update(t).digest('hex');
/** `late`: somebody else writes the list just before it is written here, so many times. */
function made(late = 0) {
  const all = new Map<string, { text: string; etag: string }>(); let turn = 0;
  const store = (name: string, text: string) => all.set(name, { text, etag: `e${++turn}` });
  const FILES: Bucket = {
    get: async (n) => { const x = all.get(n); return x ? { etag: x.etag, text: async () => x.text } : null; },
    head: async (n) => { const x = all.get(n); return x ? { size: x.text.length } : null; },
    put: async (n, data, how) => {
      const text = typeof data === 'string' ? data : await new Response(data).text();
      if (how?.sha256 && how.sha256 !== hashOf(text)) throw new Error('checksum');
      if (how?.onlyIf && late-- > 0) store(n, all.get(n)?.text ?? '{"files":{},"old":{}}');
      const is = all.get(n)?.etag;
      if (how?.onlyIf?.etagMatches && how.onlyIf.etagMatches !== is) return null;
      if (how?.onlyIf?.etagDoesNotMatch && is) return null;
      store(n, text); return { size: text.length };
    },
    delete: async (l) => { for (const n of l) all.delete(n); },
  };
  const env: Env = { FILES, STORAGE: 'https://storage.example/rattil', READ_ID: 'id', READ_SECRET: 'never-shown', PUBLISH: 'p'.repeat(64) };
  const ask = async (path: string, how: RequestInit = {}) => { const r = await worker.fetch(new Request(`https://server.example${path}`, how), env); return { code: r.status, text: await r.clone().text(), ...(await r.json() as { files?: { id: string; hash: string; url: string }[]; removed?: number }) }; };
  const auth = { Authorization: `Bearer ${env.PUBLISH}` };
  return { all, env, ask, put: (t: string) => ask(`/v1/files/${hashOf(t)}`, { method: 'PUT', body: t, headers: auth }), list: (files: object) => ask('/v1/list', { method: 'POST', body: JSON.stringify({ files }), headers: auth }) };
}
const file = (t: string) => ({ hash: hashOf(t), size: t.length });

test('only what has changed is on the list', async () => {
  const s = made(); await s.put('one'); await s.put('two');
  assert.equal((await s.list({ words: file('one'), bukhari: file('two') })).code, 200);
  assert.deepEqual((await s.ask('/v1/status?words=&bukhari=')).files!.map((f) => f.id), ['words', 'bukhari']);
  assert.deepEqual((await s.ask(`/v1/status?words=${hashOf('one')}&bukhari=`)).files!.map((f) => f.id), ['bukhari']);
  assert.deepEqual((await s.ask(`/v1/status?words=${hashOf('one').slice(0, 16)}&bukhari=${hashOf('two')}`)).files, []);
});
test('no answer holds the key that signs or the one that publishes', async () => {
  const s = made(); await s.put('one'); await s.list({ words: file('one') });
  for (const p of ['/v1/status?words=', '/v1/status', '/', '/v1/list', '/list.json']) { const { text } = await s.ask(p); assert.ok(!text.includes('never-shown') && !text.includes('pppp'), p); }
});
test('without the secret nothing goes in, also when none has been set', async () => {
  const s = made();
  for (const h of [{}, { Authorization: 'Bearer ' }, { Authorization: `Bearer ${'q'.repeat(64)}` }, { Authorization: `Basic ${s.env.PUBLISH}` }]) assert.equal((await s.ask(`/v1/files/${hashOf('x')}`, { method: 'PUT', body: 'x', headers: h as Record<string, string> })).code, 401);
  s.env.PUBLISH = ''; assert.equal((await s.ask('/v1/list', { method: 'POST', body: '{}', headers: { Authorization: 'Bearer ' } })).code, 401);
  s.env.PUBLISH = undefined as never; assert.equal((await s.ask('/v1/list', { method: 'POST', body: '{}', headers: { Authorization: 'Bearer undefined' } })).code, 401);
  assert.equal(s.all.size, 0);
});
test('a file with another fingerprint is refused, and a list with a file that is not there', async () => {
  const s = made();
  assert.equal((await s.ask(`/v1/files/${hashOf('x')}`, { method: 'PUT', body: 'y', headers: { Authorization: `Bearer ${s.env.PUBLISH}` } })).code, 422);
  assert.equal((await s.list({ words: file('x') })).code, 409); assert.equal(s.all.size, 0);
});
test('two that write the list at once do not undo each other', async () => {
  const s = made(2); await s.put('one'); await s.put('two');
  assert.equal((await s.list({ a: file('one') })).code, 200); assert.equal((await s.list({ b: file('two') })).code, 200);
  assert.deepEqual(Object.keys(JSON.parse(s.all.get('list.json')!.text).files), ['a', 'b']);
  const never = made(99); await never.put('one'); assert.equal((await never.list({ a: file('one') })).code, 409);
});
test('a file that was replaced stays for a month, and one that came back stays for good', async () => {
  const s = made(); for (const t of ['one', 'two', 'new']) await s.put(t);
  await s.list({ words: file('one'), other: file('two') }); await s.list({ words: file('new') });
  const l = JSON.parse(s.all.get('list.json')!.text); assert.deepEqual(Object.keys(l.old), [hashOf('one')]);
  l.old[hashOf('one')] = new Date(Date.now() - 31 * 86_400_000).toISOString(); s.all.set('list.json', { text: JSON.stringify(l), etag: 'x' });
  assert.equal((await s.list({ other: file('one') })).removed, 0); assert.ok(s.all.has(`files/${hashOf('one')}`));
  const m = JSON.parse(s.all.get('list.json')!.text); assert.deepEqual(Object.keys(m.old), [hashOf('two')]);
  m.old[hashOf('two')] = new Date(Date.now() - 31 * 86_400_000).toISOString(); s.all.set('list.json', { text: JSON.stringify(m), etag: 'y' });
  assert.equal((await s.list({ words: file('new') })).removed, 1); assert.ok(!s.all.has(`files/${hashOf('two')}`));
});
test('what is taken back is said to whoever has it, until it comes back', async () => {
  const s = made(); await s.put('one'); await s.put('two'); await s.list({ words: file('one'), bukhari: file('two') });
  const has = `/v1/status?words=${hashOf('one').slice(0, 16)}&bukhari=`, gone = async () => JSON.parse((await s.ask(has)).text).gone;
  assert.equal(await gone(), undefined); await s.list({ words: null }); assert.deepEqual(await gone(), ['words']);
  assert.equal(JSON.parse((await s.ask('/v1/status?words=')).text).gone, undefined, 'whoever has none hears nothing of it');
  await s.list({ words: file('one') }); assert.equal(await gone(), undefined);
});
