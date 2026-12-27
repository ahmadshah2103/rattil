// Brings an app that was built from this source to the newest state of it. The app starts this by itself (src-tauri/src/update.rs):
//
//   node scripts/update.mjs look <commit>            what is new since the commit that the app was built from
//   node scripts/update.mjs run <commit> <program>   gets it, builds it, tries it, and puts it in the place of the program
//
// Every line it prints is JSON: {"news": …}, {"share": 0.4} while it works, {"done": true}, or {"error": "…", "more": "…"} at the end.
// The app that runs stays as it is until the new one has been built and has shown that it works. Data is not touched here at all.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const targetOf = (root) => process.env.CARGO_TARGET_DIR || join(root, 'src-tauri/target');
export const noteOf = (root) => join(targetOf(root), 'built.json');
/** A fingerprint of the list of parts from others. */
export const lockOf = (root) => createHash('sha256').update(readFileSync(join(root, 'package-lock.json'))).digest('hex');

/** Only what is in these makes another app. Notes, tests and the website do not. */
export const APP = ['src', 'public', 'src-tauri', 'index.html', 'vite.config.ts', 'package.json', 'package-lock.json'];
/** Files that npm and cargo change by themselves. */
const LOCKS = ['package-lock.json', 'src-tauri/Cargo.lock'];
const NOTES = 12;

class Stop extends Error { constructor(what, more = '') { super(what); this.more = more; } }
const say = (x) => { try { process.stdout.write(`${JSON.stringify(x)}\n`); } catch { /* nobody listens any more */ } };

/** What runs now. It ends with this script. */
const running = new Set();
const endAll = () => { for (const p of running) try { process.kill(-p.pid, 'SIGTERM'); } catch { /* it is over already */ } };
/** Runs a program to its end, and gives back what it said. `log`: a file that gets all of it. */
function run(cmd, args, { cwd, env, seconds = 0, log = '' }) {
  return new Promise((ok, no) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let out = '', all = '';
    const timer = seconds ? setTimeout(() => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* over */ } }, seconds * 1000) : null;
    const take = (own) => (d) => { const t = d.toString(); if (own) out += t; all = (all + t).slice(-6000); if (log) appendFileSync(log, t); };
    p.stdout.on('data', take(true)); p.stderr.on('data', take(false));
    running.add(p);
    const end = (code, e) => { clearTimeout(timer); running.delete(p); if (code === 0) ok(out.trim()); else no(new Stop(e ? `${cmd}: ${e.message}` : `${cmd} ended with ${code}`, tail(all))); };
    p.on('error', (e) => end(1, e)); p.on('close', (code) => end(code ?? 'a signal'));
  });
}
/** The last lines, without colours. */
const tail = (t) => t.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').split(/[\r\n]+/).filter((l) => l.trim()).slice(-14).join('\n');

/** Git must never stop to ask for a password: nobody could see the question. */
const QUIET = { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_SSH_COMMAND: `${process.env.GIT_SSH_COMMAND || 'ssh'} -o BatchMode=yes`, LC_ALL: 'C' };
const git = (root, ...args) => run('git', ['-C', root, ...args], { env: QUIET, seconds: 90 });
const yes = (p) => p.then(() => true, () => false);

/** The state that the source should have: that of the branch it follows. Null when it follows none. */
async function newest(root) {
  const up = await git(root, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}').catch(() => '');
  if (!up) return null;
  try { await git(root, 'fetch', '--quiet'); } catch (e) { throw new Stop('The source could not be reached', e.more); }
  return git(root, 'rev-parse', '@{upstream}');
}
/** What is new since the app was built, or null. */
export async function look(root, commit) {
  const to = await newest(root);
  // Whoever works on the app has states of it that are newer than all others.
  if (!to || to === commit || (await yes(git(root, 'merge-base', '--is-ancestor', to, commit)))) return null;
  // A state that is not known here any more was replaced. Then all that can be said is that there is another one.
  const known = await yes(git(root, 'merge-base', '--is-ancestor', commit, to));
  const list = known ? (await git(root, 'log', '--no-merges', '--format=%s', `${commit}..${to}`, '--', ...APP)).split('\n').filter(Boolean) : [];
  if (known && !list.length) return null;
  return { day: await git(root, 'log', '-1', '--format=%cs', to), notes: list.slice(0, NOTES), more: Math.max(0, list.length - NOTES) };
}

/** Brings the source to the newest state, but only when it has no changes of its own that would be lost. */
async function get(root) {
  const to = await newest(root);
  if (!to) throw new Stop('The source follows no branch', root);
  const on = () => git(root, 'merge', '--ff-only', '--quiet', to);
  if (await yes(on())) return;
  const changed = (await git(root, 'diff', '--name-only', 'HEAD')).split('\n').filter(Boolean);
  if (changed.length && changed.every((f) => LOCKS.includes(f))) await git(root, 'checkout', 'HEAD', '--', ...changed);
  try { await on(); } catch (e) { throw new Stop('The source has changes of its own, so it was left alone', `${root}\n${e.more}`); }
}

/** `mac`: where the new app is once it is built, which program is in it, and how to build it. `program`: the one that runs. */
export function plan(root, program, platform = process.platform, appimage = process.env.APPIMAGE) {
  const out = join(targetOf(root), 'release'), inside = '/Contents/MacOS/';
  if (platform === 'darwin') { const app = join(out, 'bundle/macos/Rattil.app'); return { args: ['build'], from: app, to: program.includes(inside) ? program.slice(0, program.lastIndexOf(inside)) : app, tries: join(app, inside, 'rattil') }; }
  if (appimage) return { args: ['build', '--bundles', 'appimage'], from: join(out, 'bundle/appimage'), to: appimage, tries: join(out, 'rattil') };
  return { args: ['build', '--no-bundle'], from: join(out, 'rattil'), to: program, tries: join(out, 'rattil') };
}
const same = (a, b) => { try { return realpathSync(a) === realpathSync(b); } catch { return false; } };
const gone = (p) => rmSync(p, { recursive: true, force: true });
/** An app is a file, or on a Mac a folder. */
const copy = (from, to) => (process.platform === 'darwin' ? run('/usr/bin/ditto', [from, to], {}) : run('cp', ['-a', from, to], {}));
/** Puts `fresh` in the place of `to`. Both are in the same folder, so that there is always a whole one in the place. */
function swap(fresh, to) {
  const old = join(dirname(to), `.${basename(to)}.old`);
  gone(old);
  if (existsSync(to)) renameSync(to, old);
  try { renameSync(fresh, to); } catch (e) { if (existsSync(old)) renameSync(old, to); throw e; }
  gone(old);
}
/** Puts the new app where the old one is, when that is not where it was built. */
export async function place(from, to) {
  if (same(from, to)) return;
  const fresh = join(dirname(to), `.${basename(to)}.new`);
  try { gone(fresh); await copy(from, fresh); swap(fresh, to); } catch (e) {
    try { gone(fresh); } catch { /* it is only in the way */ }
    throw new Stop('The new version is ready, but the system did not let it into its place', `Quit Rattil, and move it there yourself.\nFrom: ${from}\nTo: ${to}\n${e.message}`);
  }
}

/** Brings the old app back. Only set while its place may be empty, or hold one that has not been tried. */
let undo = () => {};
/** The app was closed. Everything ends, and what was there before is there again. */
async function quit() {
  endAll();
  for (let i = 0; i < 60 && running.size; i++) await new Promise((ok) => setTimeout(ok, 50));
  try { undo(); } catch { /* the place is not ours to write to */ }
  process.exit(1);
}
async function update(root, program) {
  const target = targetOf(root), lock = join(target, 'update.lock'), log = join(target, 'update.log'), node = process.execPath;
  mkdirSync(target, { recursive: true });
  const other = existsSync(lock) ? Number(readFileSync(lock, 'utf8')) : 0;
  if (other) { let alive = true; try { process.kill(other, 0); } catch { alive = false; } if (alive) throw new Stop('An update is running already'); }
  writeFileSync(lock, String(process.pid)); writeFileSync(log, '');
  let note = {};
  try { note = JSON.parse(readFileSync(noteOf(root), 'utf8')); } catch { /* not built with this yet */ }
  const since = Date.now(), timer = setInterval(() => say({ share: Math.min(0.97, (Date.now() - since) / 1000 / (note.seconds || 300)) }), 1000);
  try {
    await get(root);
    const { args, from, to, tries } = plan(root, program);
    // An app that is used right where it was built is replaced by the build itself. So the old one is kept until the new one has shown that it works.
    const kept = same(from, to) ? join(dirname(to), `.${basename(to)}.kept`) : '';
    if (kept) { gone(kept); await copy(to, kept); undo = () => { undo = () => {}; swap(kept, to); }; }
    try {
      if (note.lock !== lockOf(root) || !existsSync(join(root, 'node_modules'))) await run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: root, log }).catch((e) => { throw new Stop('The parts it needs could not be installed', e.more); });
      // Whoever recites meanwhile comes first.
      await run('nice', ['-n', '10', node, join(root, 'scripts/native.mjs'), ...args], { cwd: root, log }).catch((e) => { throw new Stop('The new version could not be built', e.more); });
      await run(tries, ['--check'], { seconds: 120, log }).catch((e) => { throw new Stop('The new version does not work on this computer', e.more); });
      if (from.endsWith('appimage')) { const f = readdirSync(from).find((x) => x.endsWith('.AppImage')); await place(join(from, f), to); } else await place(from, to);
    } catch (e) { undo(); throw e; }
    undo = () => {};
    if (kept) gone(kept);
  } finally { clearInterval(timer); rmSync(lock, { force: true }); }
}

if (process.argv[1] && same(process.argv[1], fileURLToPath(import.meta.url))) {
  const [what, commit, program] = process.argv.slice(2), root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
  // When the app is closed, so is the pipe from it, and the work ends too.
  process.stdin.on('end', () => void quit()).on('error', () => {}).resume();
  process.stdout.on('error', () => void quit());
  try {
    if (what === 'look') say({ news: await look(root, commit) });
    else if (what === 'run') { await update(root, program); say({ done: true }); }
    else throw new Stop('look or run');
    process.exitCode = 0;
  } catch (e) { say({ error: e.message, more: e.more ?? '' }); process.exitCode = 1; }
  process.stdin.destroy();
}
