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
  const env = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.com', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.com', GIT_CONFIG_GLOBAL: '/dev/null', RATTIL_ROOT: here, PATH: `${dir}/bin:${process.env.PATH}` };
  const git = (...a: string[]) => execFileSync('git', ['-C', here, ...a], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  // What GitHub says when it is asked for a release, and for the builds.
  const github = (releases: string | null, builds = '') => { mkdirSync(join(dir, 'bin'), { recursive: true }); writeFileSync(join(dir, 'bin/gh'), releases === null ? '#!/bin/sh\necho not signed in >&2\nexit 1\n' : `#!/bin/sh\ncase "$2" in */releases*) echo "${releases}";; *) echo "${builds}";; esac\n`, { mode: 0o755 }); };
  mkdirSync(here); execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(dir, 'remote')], { env });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', join(dir, 'remote'));
  const make = (what: string, file: string, text: string) => { mkdirSync(join(here, file, '..'), { recursive: true }); writeFileSync(join(here, file), text); git('add', '-A'); git('commit', '-qm', what); };
  make('Start', 'package.json', '{\n  "name": "x",\n  "version": "1.0.0"\n}\n');
  make('Parts', 'package-lock.json', '{\n  "name": "x",\n  "version": "1.0.0",\n  "lockfileVersion": 3,\n  "packages": { "": { "name": "x", "version": "1.0.0" } }\n}\n');
  git('push', '-q', '-u', 'origin', 'main');
  const release = (...a: string[]) => { const r = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/release.mjs', import.meta.url)), '--yes', '--untested', ...a], { env, encoding: 'utf8' }); return { ok: r.status === 0, said: r.stdout + r.stderr }; };
  const out = () => execFileSync('git', ['-C', join(dir, 'remote'), 'tag', '--list'], { env }).toString().trim().split('\n').join(' ');
  const at = (tag: string) => execFileSync('git', ['-C', join(dir, 'remote'), 'rev-parse', tag], { env }).toString().trim();
  return { git, make, release, out, at, github, version: () => (JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')) as { version: string }).version };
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

test('a version that stands elsewhere on GitHub than in this folder does not stop the next one', () => {
  const w = world(), remote = w.git('remote', 'get-url', 'origin');
  assert.ok(w.release().ok);
  const old = w.at('v1.0.0'); w.make('Something new', 'src/a.ts', '1'); w.git('push', '-q', 'origin', 'main');
  execFileSync('git', ['-C', remote, 'tag', '-f', 'v1.0.0', `${old}~1`], { stdio: 'ignore' });
  const r = w.release();
  assert.ok(r.ok, r.said); assert.equal(w.out(), 'v1.0.0 v1.1.0');
  assert.equal(w.git('rev-parse', 'v1.0.0'), w.at('v1.0.0'));
});

test('when git fails, it says why', () => {
  const w = world(); w.git('remote', 'set-url', 'origin', '/nowhere/at/all');
  assert.match(w.release().said, /git fetch did not work\.\s+\S.*nowhere/s);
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

test('a number whose build failed is sent once more, and never one that is out', () => {
  const w = world();
  assert.match(w.release('again').said, /No version has been sent yet/);
  assert.ok(w.release().ok); const first = w.at('v1.0.0');
  w.make('The build put right', '.github/workflows/apps.yml', 'x'); w.git('push', '-q', 'origin', 'main');
  w.github('v1.0.0', 'completed'); assert.match(w.release('again').said, /1\.0\.0 is out already/);
  w.github(null); assert.match(w.release('again').said, /did not say whether/);
  w.github('', 'completed\nin_progress'); assert.match(w.release('again').said, /still being built/);
  assert.equal(w.at('v1.0.0'), first);
  w.github('', 'completed');
  // GitHub refuses: everything is as it was.
  const hook = join(w.git('remote', 'get-url', 'origin'), 'hooks/pre-receive'); writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  assert.match(w.release('again').said, /did not take it/); assert.equal(w.git('rev-parse', 'v1.0.0'), first); rmSync(hook);
  const r = w.release('again');
  assert.ok(r.ok, r.said); assert.match(r.said, /Version 1\.0\.0, the first one/);
  assert.deepEqual([w.out(), w.at('v1.0.0'), w.version()], ['v1.0.0', w.git('rev-parse', 'HEAD'), '1.0.0']); assert.notEqual(w.at('v1.0.0'), first);
  // Later, what is new is counted from the version before.
  w.make('Seen', 'src/a.ts', '1'); assert.ok(w.release().ok); w.make('Also seen', 'src/a.ts', '2');
  const s = w.release('again');
  assert.match(s.said, /Version 1\.1\.0, after 1\.0\.0/); assert.match(s.said, /- Also seen\n- Seen/); assert.equal(w.out(), 'v1.0.0 v1.1.0');
});

test('a phone gets the file for its processor', () => {
  const files = [{ id: 1, name: 'Rattil_1.1.0_amd64.deb' }, { id: 2, name: 'Rattil_1.1.0_android.apk' }, { id: 3, name: 'Rattil_1.1.0_android-old-phones.apk' }];
  assert.equal(fileFor(['arm64-v8a', 'armeabi-v7a'], files), '2');
  assert.equal(fileFor(['armeabi-v7a', 'armeabi'], files), '3');
  assert.equal(fileFor(['x86_64', 'x86'], files), undefined);
  assert.equal(fileFor(['x86_64', 'arm64-v8a'], files), '2');
  assert.match(whyNot(5, 'INSTALL_FAILED').more, /Save a copy of your data/);
});

test('a phone that refuses an update gets the other way to install it, and only when that can help', async () => {
  const bus = new EventTarget(), all = globalThis as unknown as Record<string, unknown>, asked: string[] = [], before = ['Updates', 'addEventListener', 'removeEventListener'].map((k) => [k, all[k]] as const);
  let says: Record<string, object>;
  const say = (k: string) => () => { asked.push(k); setTimeout(() => bus.dispatchEvent(new CustomEvent('release', { detail: says[k] }))); };
  Object.assign(all, { Updates: { kinds: () => '', look: say('look'), load: say('load'), install: say('install'), open: say('open') }, addEventListener: bus.addEventListener.bind(bus), removeEventListener: bus.removeEventListener.bind(bus) });
  try {
    const { apk } = (await import(`../src/lib/apk.ts?${'phone'}`)) as typeof import('../src/lib/apk.ts'), refused = { is: 'failed', code: 1, more: 'INSTALL_FAILED_INTERNAL_ERROR: Permission Denied' };
    const go = async (x: typeof says) => { says = x; asked.length = 0; return [await apk!.install().catch((e: { what: string; more: string }) => `${e.what}: ${e.more}`), asked.join(' ')]; };
    assert.deepEqual(await go({ install: refused, open: { is: 'opened' } }), ['opened', 'install open']);
    assert.deepEqual(await go({ install: { is: 'stopped' } }), ['stopped', 'install'], 'they said no');
    const [why, tried] = await go({ install: refused, open: { is: 'failed', code: 0, more: 'No Activity found' } });
    assert.match(why, /^The phone did not take it: .*Permission Denied\nNo Activity found$/s); assert.equal(tried, 'install open');
    for (const code of [5, 6, 7]) assert.equal((await go({ install: { is: 'failed', code, more: '' } }))[1], 'install');
  } finally { for (const [k, v] of before) if (v === undefined) delete all[k]; else all[k] = v; }
});

test('Windows can hold every file: it knows no "con" or "aux", no "?" in a name, and no two that differ only in their capitals', (t) => {
  const r = spawnSync('git', ['ls-files', '-z'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) return t.skip('not from git');
  const files = r.stdout.split('\0').filter(Boolean), small = files.map((f) => f.toLowerCase());
  assert.deepEqual(files.filter((f) => f.split('/').some((x) => /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x) || /[<>:"|?*\\]|[ .]$/.test(x))), []);
  assert.equal(new Set(small).size, small.length);
});

test('the icon on a Mac has a look of its own for the dark', () => {
  const at = (p: string) => fileURLToPath(new URL(`../src-tauri/${p}`, import.meta.url)), of = (x: { appearance?: string; value: { solid: string } }[], look?: string) => x.find((y) => y.appearance === look)!.value.solid;
  const icon = JSON.parse(readFileSync(at('icons/source/Icon.icon/icon.json'), 'utf8')) as Record<'fill-specializations', Parameters<typeof of>[0]> & { groups: { layers: Record<'fill-specializations', Parameters<typeof of>[0]>[] }[] };
  const light = (c: string) => Number(c.split(':')[1].split(',')[0]), ground = icon['fill-specializations'], ink = icon.groups[0].layers[0]['fill-specializations'];
  assert.ok(light(of(ground)) - light(of(ink)) > .8, 'dark on light'); assert.ok(light(of(ink, 'dark')) - light(of(ground, 'dark')) > .8, 'light on dark');
  // What Apple's tools made of it is in the app, under the name that Info.plist says.
  assert.ok((JSON.parse(readFileSync(at('tauri.conf.json'), 'utf8')) as { bundle: { icon: string[] } }).bundle.icon.includes('icons/Assets.car'));
  assert.ok(readFileSync(at('icons/Assets.car')).includes('NSAppearanceNameDarkAqua'));
  assert.match(readFileSync(at('Info.plist'), 'utf8'), /<key>CFBundleIconName<\/key>\s*<string>Icon<\/string>/);
});
