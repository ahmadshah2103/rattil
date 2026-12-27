// The way of an update, from the source to the place of the old app: with real repositories, and a stand-in for the long build.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { later, points } from '../src/lib/version.ts';
// @ts-expect-error a script without types
import { plan } from '../scripts/update.mjs';
// @ts-expect-error a script without types
import { latest, notesOf } from '../scripts/latest.mjs';

const HERE = fileURLToPath(new URL('../scripts/update.mjs', import.meta.url)), all: string[] = [];
after(() => { for (const d of all) rmSync(d, { recursive: true, force: true }); });

// An app is a file, or on a Mac a folder with the program in it. `UNIT` is what is replaced, `PROGRAM` is what runs, and both are made in `OUT`.
const MAC = process.platform === 'darwin', UNIT = MAC ? 'Rattil.app' : 'rattil', PROGRAM = MAC ? 'Rattil.app/Contents/MacOS/rattil' : 'rattil';
const OUT = `src-tauri/target/release/${MAC ? 'bundle/macos/' : ''}`;
// The build of the stand-in: the app is a script that knows its version, and whether it works.
const BUILD = `import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname, app = readFileSync(root + 'src/app.txt', 'utf8').trim();
appendFileSync(root + 'src-tauri/target/builds.txt', process.argv.slice(2).join(' ') + '\\n');
if (app === 'endless') { writeFileSync(root + 'src-tauri/target/pid.txt', String(process.pid)); setInterval(() => {}, 1000); }
else if (app === 'broken') { console.error('error: this does not compile'); process.exit(3); }
else { const at = root + '${OUT}${PROGRAM}'; mkdirSync(at.slice(0, at.lastIndexOf('/')), { recursive: true }); writeFileSync(at, '#!/bin/sh\\necho ' + app + '\\n' + (app === 'dead' ? 'exit 1' : ''), { mode: 0o755 }); }
`;
interface Said { news?: { notes: string[]; more: number; day: string } | null; done?: boolean; error?: string; more?: string }
/** A project with a remote, somebody who works on it, and a user who has built it. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'rattil-update-')); all.push(dir);
  const env = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.com', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.com', GIT_CONFIG_GLOBAL: '/dev/null', CARGO_TARGET_DIR: '', PATH: `${dir}/bin:${process.env.PATH}` };
  const git = (at: string, ...a: string[]) => execFileSync('git', ['-C', join(dir, at), ...a], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  const put = (at: string, files: Record<string, string>) => { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, at, f)), { recursive: true }); writeFileSync(join(dir, at, f), t); } };
  mkdirSync(join(dir, 'remote')); git('remote', 'init', '-q', '--bare', '-b', 'main');
  mkdirSync(join(dir, 'maker')); git('maker', 'init', '-q', '-b', 'main'); git('maker', 'remote', 'add', 'origin', join(dir, 'remote'));
  const make = (what: string, files: Record<string, string>) => { put('maker', files); git('maker', 'add', '-A'); git('maker', 'commit', '-qm', what); git('maker', 'push', '-q', '-u', 'origin', 'main'); return git('maker', 'rev-parse', 'HEAD'); };
  const first = make('First', { 'src/app.txt': 'one', 'package-lock.json': '{"a":1}', '.gitignore': 'node_modules\nsrc-tauri/target\n', 'scripts/native.mjs': BUILD, 'scripts/update.mjs': readFileSync(HERE, 'utf8'), 'src-tauri/Cargo.lock': '1' });
  execFileSync('git', ['clone', '-q', join(dir, 'remote'), join(dir, 'user')], { env });
  mkdirSync(join(dir, 'user/node_modules')); mkdirSync(join(dir, 'user/src-tauri/target'), { recursive: true });
  // What npm is asked to do is only written down.
  put('bin', { npm: `#!/bin/sh\necho "$@" >> "${dir}/npm.txt"\n` }); chmodSync(join(dir, 'bin/npm'), 0o755);
  const program = join(dir, 'apps', PROGRAM);
  put('apps', { [PROGRAM]: '#!/bin/sh\necho old\n' }); chmodSync(program, 0o755);
  const start = (...a: string[]) => spawn(process.execPath, [join(dir, 'user/scripts/update.mjs'), ...a], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  const run = (...a: string[]) => new Promise<Said>((ok) => { const p = start(...a); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.on('close', () => ok(JSON.parse(out.trim().split('\n').at(-1)!))); });
  return { dir, git, put, make, first, run, start, program, version: () => execFileSync(program).toString().trim(), npm: () => (existsSync(join(dir, 'npm.txt')) ? readFileSync(join(dir, 'npm.txt'), 'utf8').trim() : '') };
}

test('looks for what is new in the app, not in the notes beside it', async () => {
  const w = world();
  assert.deepEqual(await w.run('look', w.first), { news: null });
  w.make('Notes', { 'research/x.md': 'x' });
  assert.deepEqual(await w.run('look', w.first), { news: null });
  w.make('Something seen', { 'src/app.txt': 'two' }); w.make('Another', { 'public/a.json': '1' });
  const { news } = await w.run('look', w.first);
  assert.deepEqual([news!.notes, news!.more], [['Another', 'Something seen'], 0]);
  assert.match(news!.day, /^\d{4}-\d\d-\d\d$/);
  // Looking changes nothing. An app that was built from a state that the remote does not have yet is newer than all of it.
  assert.equal(w.git('user', 'rev-parse', 'HEAD'), w.first);
  w.git('user', 'merge', '-q', '--ff-only', 'origin/main'); w.put('user', { 'src/app.txt': 'own' }); w.git('user', 'commit', '-qam', 'Own');
  assert.deepEqual(await w.run('look', w.git('user', 'rev-parse', 'HEAD')), { news: null });
  // Pulled by hand, but not built: the app is still the old one.
  assert.equal((await w.run('look', w.first)).news!.notes.length, 2);
});

test('says so when the source cannot be reached', async () => {
  const w = world(); rmSync(join(w.dir, 'remote'), { recursive: true });
  const x = await w.run('look', w.first);
  assert.equal(x.error, 'The source could not be reached'); assert.ok(x.more);
});

test('gets, builds, tries and places the new app', async () => {
  const w = world(); w.make('Two', { 'src/app.txt': 'two' });
  assert.deepEqual(await w.run('run', w.first, w.program), { done: true });
  assert.equal(w.version(), 'two');
  // The parts from others are not known to be there the first time, and are left alone while their list stays the same.
  assert.equal(w.npm(), 'ci --no-audit --no-fund');
  assert.ok(!existsSync(join(w.dir, 'user/src-tauri/target/update.lock')));
  assert.equal(readFileSync(join(w.dir, 'user/src-tauri/target/builds.txt'), 'utf8').split(/\s/)[0], 'build');
});

test('an app that does not build or does not start never replaces the one that works', async () => {
  const w = world(); w.make('Broken', { 'src/app.txt': 'broken' });
  const a = await w.run('run', w.first, w.program);
  assert.equal(a.error, 'The new version could not be built'); assert.match(a.more!, /this does not compile/); assert.equal(w.version(), 'old');
  w.make('Dead', { 'src/app.txt': 'dead' });
  assert.equal((await w.run('run', w.first, w.program)).error, 'The new version does not work on this computer'); assert.equal(w.version(), 'old');
  w.make('Good', { 'src/app.txt': 'three' });
  assert.deepEqual(await w.run('run', w.first, w.program), { done: true }); assert.equal(w.version(), 'three');
});

test('an app that is used right where it was built comes back when the new one does not work', async () => {
  const w = world(), here = OUT + PROGRAM, at = join(w.dir, 'user', here), version = () => execFileSync(at).toString().trim();
  w.put('user', { [here]: '#!/bin/sh\necho one\n' }); chmodSync(at, 0o755);
  w.make('Dead', { 'src/app.txt': 'dead' });
  assert.equal((await w.run('run', w.first, at)).error, 'The new version does not work on this computer'); assert.equal(version(), 'one');
  w.make('Good', { 'src/app.txt': 'two' });
  assert.deepEqual(await w.run('run', w.first, at), { done: true }); assert.equal(version(), 'two');
  assert.deepEqual(readdirSync(join(w.dir, 'user', OUT)), [UNIT]);
});

test('own changes to the source are never lost', async () => {
  const w = world(); w.make('Two', { 'src/app.txt': 'two', 'src-tauri/Cargo.lock': '2' });
  // Tools rewrite their lists by themselves. That is nobody's work.
  w.put('user', { 'src-tauri/Cargo.lock': 'rewritten' });
  assert.deepEqual(await w.run('run', w.first, w.program), { done: true });
  w.make('Three', { 'src/app.txt': 'three' }); w.put('user', { 'src/app.txt': 'mine', 'src-tauri/Cargo.lock': 'rewritten' });
  const x = await w.run('run', w.first, w.program);
  assert.equal(x.error, 'The source has changes of its own, so it was left alone');
  assert.equal(readFileSync(join(w.dir, 'user/src/app.txt'), 'utf8'), 'mine'); assert.equal(w.version(), 'two');
});

test('when the app is closed in the middle, the build ends as well', async () => {
  const w = world(); w.make('Endless', { 'src/app.txt': 'endless' });
  const p = w.start('run', w.first, w.program), pid = join(w.dir, 'user/src-tauri/target/pid.txt'), ended = new Promise((ok) => p.on('close', ok));
  p.stdout.resume();
  for (let i = 0; i < 200 && !existsSync(pid); i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.equal((await w.run('run', w.first, w.program)).error, 'An update is running already');
  p.stdin.end(); await ended;
  await new Promise((ok) => setTimeout(ok, 200));
  // A program that has ended can stay in the list for a while when nobody asks for its result.
  let state = ''; try { state = execFileSync('ps', ['-o', 'stat=', '-p', readFileSync(pid, 'utf8')]).toString().trim(); } catch { /* it is gone */ }
  assert.ok(state === '' || state.startsWith('Z'), state); assert.equal(w.version(), 'old');
  // The same when the build has already taken the old one away.
  const here = join(w.dir, 'user', OUT, PROGRAM); w.put('user', { [OUT + PROGRAM]: 'as it was' }); rmSync(pid);
  const q = w.start('run', w.first, here), over = new Promise((ok) => q.on('close', ok));
  q.stdout.resume();
  for (let i = 0; i < 200 && !existsSync(pid); i++) await new Promise((ok) => setTimeout(ok, 50));
  rmSync(join(w.dir, 'user', OUT, UNIT), { recursive: true }); q.stdin.end(); await over;
  assert.equal(readFileSync(here, 'utf8'), 'as it was');
});

test('each system has its own thing to build and to replace', () => {
  const root = '/r', mac = plan(root, '/Applications/Rattil.app/Contents/MacOS/rattil', 'darwin', '');
  assert.deepEqual([mac.from, mac.to], ['/r/src-tauri/target/release/bundle/macos/Rattil.app', '/Applications/Rattil.app']);
  assert.equal(plan(root, '/x/target/release/rattil', 'linux', '').to, '/x/target/release/rattil');
  assert.equal(plan(root, '/tmp/.mount/usr/bin/rattil', 'linux', '/home/x/Rattil.AppImage').to, '/home/x/Rattil.AppImage');
});

test('what a release says to the apps: each system finds its own file, and only signed ones', () => {
  const w = world(), files = { 'Rattil_1.1.0_amd64.AppImage': 'a', 'Rattil_1.1.0_amd64.deb': 'd', 'Rattil-1.1.0-1.x86_64.rpm': 'r', 'Rattil_1.1.0_x64-setup.exe': 'w', 'Rattil_1.1.0_aarch64.app.tar.gz': 'm', 'Rattil_1.1.0_x64.app.tar.gz': 'i' };
  assert.equal(latest(join(w.dir, 'apps'), 'a/b', 'v1.1.0', ''), null);
  w.put('files', { ...files, ...Object.fromEntries(Object.entries(files).map(([f, t]) => [`${f}.sig`, `of ${t}\n`])), 'Rattil_1.1.0_aarch64.dmg': 'x' });
  const x = latest(join(w.dir, 'files'), 'a/b', 'v1.1.0', '- One') as { version: string; platforms: Record<string, { signature: string; url: string }> };
  assert.equal(x.version, '1.1.0');
  assert.deepEqual(Object.fromEntries(Object.entries(x.platforms).map(([k, v]) => [k, v.signature])), { 'linux-x86_64-rpm': 'of r', 'darwin-aarch64': 'of m', 'linux-x86_64-appimage': 'of a', 'linux-x86_64': 'of a', 'linux-x86_64-deb': 'of d', 'windows-x86_64': 'of w', 'darwin-x86_64': 'of i' });
  assert.equal(x.platforms['darwin-aarch64'].url, 'https://github.com/a/b/releases/download/v1.1.0/Rattil_1.1.0_aarch64.app.tar.gz');
  w.git('maker', 'tag', 'v1.0.0'); w.make('Notes', { 'research/x.md': 'x' }); w.make('Two', { 'src/app.txt': 'two' }); w.git('maker', 'tag', 'v1.1.0');
  assert.deepEqual([notesOf('v1.0.0', join(w.dir, 'maker')), notesOf('v1.1.0', join(w.dir, 'maker'))], ['The first release.', '- Two']);
});

test('versions and notes of a release', () => {
  assert.ok(later('v1.0.1', '1.0.0') && later('1.10.0', '1.9.3') && later('2.0.0', '1.99.0'));
  assert.ok(!later('v1.0.0', '1.0.0') && !later('1.0.0', '1.0.1') && !later('nonsense', '1.0.0'));
  assert.deepEqual(points('## New\n\n- One\n* Two by @x in https://y\ntext\n'), ['One', 'Two']);
});

// The data of the app belongs to its name in the system. With another one, all of it would seem to be gone.
test('the name by which the system knows the app stays the same', () => {
  const conf = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8')) as { identifier: string };
  assert.equal(conf.identifier, 'io.github.ahmadshah2103.rattil');
});
