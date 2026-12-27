// Tries the server out on this machine, with a storage that Wrangler makes up: nothing goes online. Usage: node server/try.mjs
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const PORT = 8791, HOME = `http://localhost:${PORT}`, PUBLISH = randomBytes(32).toString('hex'), dir = mkdtempSync(join(tmpdir(), 'rattil-server-'));
const vars = { STORAGE: `${HOME}/cdn-cgi/local/r2/s3/rattil`, READ_ID: 'only-here', READ_SECRET: 'only-here-too', PUBLISH };
const server = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--persist-to', dir, '--show-interactive-dev-session=false', ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { cwd: import.meta.dirname, detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
let said = ''; server.stdout.on('data', (d) => { said += d; }); server.stderr.on('data', (d) => { said += d; });
const stop = () => { try { process.kill(-server.pid); } catch { /* it has stopped already */ } rmSync(dir, { recursive: true, force: true }); };

const hashOf = (b) => createHash('sha256').update(b).digest('hex'), auth = { Authorization: `Bearer ${PUBLISH}` };
const put = (b, name = hashOf(b), headers = auth) => fetch(`${HOME}/v1/files/${name}`, { method: 'PUT', body: b, headers });
const list = (files, headers = auth) => fetch(`${HOME}/v1/list`, { method: 'POST', body: JSON.stringify({ files }), headers });
const status = async (q) => { const r = await fetch(`${HOME}/v1/status?${q}`); return { code: r.status, open: r.headers.get('access-control-allow-origin'), ...(await r.json()) }; };
const file = (b, more = {}) => ({ hash: hashOf(b), size: b.length, ...more });
let n = 0; const ok = (what) => console.log(`${String(++n).padStart(2)} ${what}`);
try {
  for (let i = 0; ; i++) { try { await fetch(HOME); break; } catch { if (i > 80) throw new Error(`It did not start:\n${said}`); await new Promise((r) => setTimeout(r, 500)); } }
  const one = randomBytes(300_000), two = randomBytes(5000), three = randomBytes(41 * 1024 * 1024);

  assert.equal((await put(one, hashOf(one), {})).status, 401); assert.equal((await put(one, hashOf(one), { Authorization: `Bearer ${randomBytes(32).toString('hex')}` })).status, 401); assert.equal((await list({ a: null }, {})).status, 401); ok('nobody puts anything in without the secret');
  assert.equal((await put(one, hashOf(two))).status, 422); assert.equal((await put(one, 'words')).status, 400); ok('a file that is not what its name says is refused');
  assert.equal((await list({ words: file(one) })).status, 409); ok('a list cannot name a file that is not there');
  assert.equal((await put(one)).status, 201); assert.equal((await put(two)).status, 201); assert.equal((await (await put(one)).json()).there, true); ok('files go in once');
  assert.equal((await list({ words: file(one), bukhari: file(two, { about: { from: 'sunnah.com' } }) })).status, 200); ok('the list is written');

  let s = await status('words=&bukhari=&nothing='); assert.equal(s.code, 200); assert.equal(s.open, '*'); assert.deepEqual(s.files.map((f) => f.id).sort(), ['bukhari', 'words']); ok('somebody new gets everything');
  const words = s.files.find((f) => f.id === 'words'), got = await fetch(words.url); assert.equal(got.status, 200); assert.equal(hashOf(Buffer.from(await got.arrayBuffer())), words.hash); ok('a signed link brings the right file, straight from the storage');
  assert.deepEqual(s.files.find((f) => f.id === 'bukhari').about, { from: 'sunnah.com' });
  s = await status(`words=${words.hash.slice(0, 16)}&bukhari=${hashOf(two)}`); assert.deepEqual(s.files, []); ok('who has everything gets an empty list');
  const bad = async (f) => { const u = new URL(words.url); f(u); const r = await fetch(u); await r.arrayBuffer(); return r.status; };
  assert.equal(await bad((u) => { u.pathname = u.pathname.replace(words.hash, hashOf(two)); }), 403); assert.equal(await bad((u) => u.searchParams.set('X-Amz-Expires', '604800')), 403); assert.notEqual(await bad((u) => { u.search = ''; }), 200); assert.notEqual(await bad((u) => { u.pathname = u.pathname.replace(/files\/.*/, 'list.json'); }), 200); ok('a link opens nothing else, not for longer, and not without its signature');
  assert.equal((await fetch(words.url, { method: 'DELETE' })).ok, false); ok('and it can delete nothing');

  const next = randomBytes(300_500); await put(next); await list({ words: file(next) });
  s = await status(`words=${words.hash}&bukhari=${hashOf(two)}`); assert.deepEqual(s.files.map((f) => [f.id, f.hash]), [['words', hashOf(next)]]); ok('after a change only the changed one is on the list');
  assert.equal((await fetch(words.url)).status, 200); ok('whoever is loading the old one can finish');

  assert.equal((await put(three, `${hashOf(three)}?name=Rattil_1.1.0.apk`)).status, 201); assert.equal((await put(two, `${hashOf(two)}?name=../x`)).status, 400); await list({ 'app.android-arm64': file(three, { about: { version: '1.1.0' } }) });
  s = await status('app.android-arm64='); const app = await fetch(s.files[0].url); assert.match(app.headers.get('content-disposition') ?? '', /Rattil_1\.1\.0\.apk/); assert.equal(hashOf(Buffer.from(await app.arrayBuffer())), hashOf(three)); ok('a large package too, with its name');

  for (const q of ['', 'words=xyz', '../x=', 'WORDS=', Array.from({ length: 61 }, (_, i) => `a${i}=`).join('&')]) assert.equal((await status(q)).code, 400); assert.deepEqual((await status('constructor=&__proto__x=').catch(() => ({}))).files ?? [], []); ok('nonsense is turned away');
  assert.equal((await fetch(HOME)).status, 404); assert.equal((await fetch(`${HOME}/v1/files/${hashOf(one)}`)).status, 404); ok('there is no other door');
  await list({ bukhari: null }); assert.deepEqual((await status('bukhari=')).files, []); ok('a file can be taken off the list');
  let calm = 0; for (let i = 0; i < 90; i++) calm += (await fetch(`${HOME}/v1/status?words=`, { headers: { 'CF-Connecting-IP': '203.0.113.9' } })).status === 429 ? 1 : 0; console.log(`   of 90 questions at once, ${calm} were told to wait`);
  console.log('all right');
} catch (e) { console.error(e, said.slice(-1500)); process.exitCode = 1; } finally { stop(); }
