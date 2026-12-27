// The privacy policy and the terms of use: every link leads somewhere, and nothing is left of the way they are written.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bitsOfText, htmlOf, LEGAL, SINCE } from '../src/lib/legal.ts';
import { screenOf } from '../src/lib/nav.ts';

const texts = LEGAL.flatMap((x) => x.parts.flatMap((p) => [...(p.p ?? []), ...(p.l ?? [])]));
test('links lead to a screen of the app, or outside', () => {
  const to = texts.flatMap(bitsOfText).flatMap((x) => (typeof x === 'object' && 'to' in x ? [x.to] : []));
  assert.ok(to.length > 9);
  for (const x of to) assert.ok(x.startsWith('#') ? screenOf(x) !== 'today' : /^(https:\/\/|%REPO%\/)/.test(x), x);
});
test('nothing is left of the signs they are written with', () => {
  for (const x of LEGAL) { const h = htmlOf(x); assert.ok(h.includes(SINCE)); assert.doesNotMatch(h.replace(/<[^>]*>/g, ''), /[*[\]<>]/); assert.doesNotMatch(h, /href="#/); }
});
test('whoever the app loads something from is named in the privacy policy', () => {
  // Every address that the app itself asks. A new one has to be added here, and to the text.
  const said = htmlOf(LEGAL[0]), known: Record<string, string> = { 'everyayah.com': 'EveryAyah', 'raw.githubusercontent.com': 'GitHub', 'api.github.com': 'GitHub', 'rattil.ahmad1911491.workers.dev': 'Cloudflare' };
  const conf = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8')) as { app: { security: { csp: Record<string, string> | string } } };
  const all = new Set((JSON.stringify(conf.app.security.csp).match(/https:\/\/[a-z0-9.*-]+/g) ?? []).map((x) => x.slice(8)));
  assert.ok(all.size > 2);
  for (const x of all) { const name = known[x] ?? (x.endsWith('.r2.cloudflarestorage.com') ? 'Cloudflare' : undefined); assert.ok(name && said.includes(name), x); }
});
test('no whole book of hadith and no words of Quran.com lie in the repository', () => {
  assert.deepEqual(readdirSync(new URL('../server/jobs', import.meta.url)).filter((f) => f.endsWith('.pack')), []);
  assert.ok(!readdirSync(new URL('../public/data', import.meta.url)).includes('gloss.json'));
});
