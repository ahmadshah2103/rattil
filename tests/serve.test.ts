// The small server: right headers, and nothing outside its folders.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';

const PORT = 4871;
let server: ChildProcess;
before(async () => {
  server = spawn(process.execPath, [fileURLToPath(new URL('../serve.mjs', import.meta.url)), String(PORT)], { stdio: 'pipe' });
  await new Promise<void>((ok, no) => { server.stdout!.once('data', () => ok()); server.stderr!.once('data', (d) => no(new Error(String(d)))); });
});
after(() => { server.kill(); });
const get = (path: string) => new Promise<{ status: number; headers: Record<string, unknown> }>((ok, no) => {
  request({ port: PORT, path, host: '127.0.0.1' }, (r) => { r.resume(); ok({ status: r.statusCode!, headers: r.headers }); }).on('error', no).end();
});

test('sends the page, the model and the data with the headers for several threads', async () => {
  for (const [path, type] of [['/', 'text/html'], ['/model/tajweed-v2-int7.onnx', 'application/octet-stream'], ['/data/quran.json', 'application/json'], ['/sw.js', 'text/javascript'], ['/ort/ort-wasm-simd-threaded.wasm', 'application/wasm']]) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.match(String(r.headers['content-type']), new RegExp(type));
    assert.equal(r.headers['cross-origin-embedder-policy'], 'require-corp');
    assert.equal(r.headers['cross-origin-opener-policy'], 'same-origin');
  }
});
test('does not reach outside', async () => {
  for (const path of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/data/../../package.json', '/nothing-here']) assert.equal((await get(path)).status, 404, path);
});
