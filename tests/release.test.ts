// Publishing a version, with a real repository and a stand-in for GitHub.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fileFor, whyNot } from '../src/lib/apk.ts';
// @ts-expect-error a script without types
import { next } from '../scripts/release.mjs';

const all: string[] = [];
after(() => { for (const d of all) rmSync(d, { recursive: true, force: true }); });

function world() {
  const dir = mkdtempSync(join(tmpdir(), 'rattil-release-')), here = join(dir, 'maker'); all.push(dir);
  const env = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.com', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.com', GIT_CONFIG_GLOBAL: '/dev/null', RATTIL_ROOT: here };
  const git = (...a: string[]) => execFileSync('git', ['-C', here, ...a], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  mkdirSync(here); execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(dir, 'remote')], { env });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', join(dir, 'remote'));
  const make = (what: string, file: string, text: string) => { mkdirSync(join(here, file, '..'), { recursive: true }); writeFileSync(join(here, file), text); git('add', '-A'); git('commit', '-qm', what); };
  make('Start', 'package.json', '{\n  "name": "x",\n  "version": "1.0.0"\n}\n');
  make('Parts', 'package-lock.json', '{\n  "name": "x",\n  "version": "1.0.0",\n  "lockfileVersion": 3,\n  "packages": { "": { "name": "x", "version": "1.0.0" } }\n}\n');
  git('push', '-q', '-u', 'origin', 'main');
  const release = (...a: string[]) => { const r = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/release.mjs', import.meta.url)), '--yes', '--untested', ...a], { env, encoding: 'utf8' }); return { ok: r.status === 0, said: r.stdout + r.stderr }; };
  const out = () => execFileSync('git', ['-C', join(dir, 'remote'), 'tag', '--list'], { env }).toString().trim().split('\n').join(' ');
  return { git, make, release, out, version: () => (JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')) as { version: string }).version };
}

test('the next number', () => {
  assert.equal(next('1.0.0', []), '1.0.0');
  assert.equal(next('1.0.0', ['v1.0.0']), '1.1.0');
  assert.equal(next('1.2.3', ['v1.2.3'], 'patch'), '1.2.4');
  assert.equal(next('1.2.3', ['v1.2.3'], 'major'), '2.0.0');
  assert.equal(next('1.2.3', [], '1.5.0'), '1.5.0');
  assert.equal(next('1.2.3', [], 'soon'), null);
});

test('one command publishes, and each time a higher number', () => {
  const w = world();
  assert.match(w.release().said, /Version 1\.0\.0, the first one/);
  assert.equal(w.out(), 'v1.0.0');
  assert.match(w.release().said, /Nothing in the app has changed/);
  w.make('Something new', 'src/a.ts', '1');
  const r = w.release();
  assert.ok(r.ok, r.said); assert.match(r.said, /- Something new/);
  assert.deepEqual([w.version(), w.out(), w.git('log', '-1', '--format=%s', 'origin/main')], ['1.1.0', 'v1.0.0 v1.1.0', 'Version 1.1.0']);
  w.make('More', 'src/a.ts', '2');
  assert.match(w.release('1.0.5').said, /not higher than 1\.1\.0/);
  assert.equal(w.out(), 'v1.0.0 v1.1.0');
});

test('nothing is published from a state that is not in order', () => {
  const w = world();
  w.make('New', 'src/a.ts', '1'); writeFileSync(join(w.git('rev-parse', '--show-toplevel'), 'src/a.ts'), '2');
  assert.match(w.release().said, /not committed/);
  w.git('checkout', '-q', '--', '.'); w.git('switch', '-qc', 'other');
  assert.match(w.release().said, /branch main/);
  assert.equal(w.out(), '');
});

test('when GitHub refuses, it can simply be repeated', () => {
  const w = world(), remote = w.git('remote', 'get-url', 'origin');
  writeFileSync(join(remote, 'hooks/pre-receive'), '#!/bin/sh\necho no tags here\nexit 1\n', { mode: 0o755 });
  const r = w.release();
  assert.equal(r.ok, false); assert.match(r.said, /GitHub did not take it/);
  assert.equal(w.git('tag', '--list'), '');
  rmSync(join(remote, 'hooks/pre-receive'));
  assert.ok(w.release().ok); assert.equal(w.out(), 'v1.0.0');
});

test('a phone gets the file for its processor', () => {
  const files = [{ id: 1, name: 'Rattil_1.1.0_amd64.deb' }, { id: 2, name: 'Rattil_1.1.0_android.apk' }, { id: 3, name: 'Rattil_1.1.0_android-old-phones.apk' }];
  assert.equal(fileFor(['arm64-v8a', 'armeabi-v7a'], files), '2');
  assert.equal(fileFor(['armeabi-v7a', 'armeabi'], files), '3');
  assert.equal(fileFor(['x86_64', 'x86'], files), undefined);
  assert.equal(fileFor(['x86_64', 'arm64-v8a'], files), '2');
  assert.match(whyNot(5, 'INSTALL_FAILED').more, /Save a copy of your data/);
});
