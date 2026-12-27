// Makes the two keys that new versions are signed with, and gives them to GitHub, which then signs every release: npm run keys
// This is done once. Everything stays in one folder on this computer, and GitHub shows a secret to nobody, not even to its owner. Only
// whoever has these keys can bring an update to people. So nothing is ever replaced here: what is there already is only handed on again.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), folder = process.env.RATTIL_KEYS || join(homedir(), '.rattil-keys');
const stop = (what, how) => { console.error(`\n${what}\n${how ? `\n  ${how}\n` : ''}`); process.exit(1); };
/** Runs a program. What goes into it by `input` is not seen by other programs, as arguments would be. */
const run = (cmd, args, { input, env } = {}) => { const r = spawnSync(cmd, args, { cwd: root, input, encoding: 'utf8', env: { ...process.env, ...env } }); return { ok: !r.error && r.status === 0, out: (r.stdout ?? '').trim(), said: r.error ? r.error.message : (r.stderr ?? '').trim() }; };
const must = (what, r) => (r.ok ? r.out : stop(`${what} did not work.`, r.said));
const at = (name) => join(folder, name), read = (name) => readFileSync(at(name), 'utf8').trim();
/** Only the owner of this computer may read it. */
const keep = (name, text) => { writeFileSync(at(name), text, { mode: 0o600 }); chmodSync(at(name), 0o600); };

mkdirSync(folder, { recursive: true, mode: 0o700 });
if (!existsSync(at('password.txt'))) {
  if (existsSync(at('android.p12')) || existsSync(at('update.key'))) stop(`The password is missing: ${at('password.txt')}`, 'Without it, the keys beside it cannot be used. Bring it back from your copy.');
  keep('password.txt', `${randomBytes(24).toString('base64url')}\n`);
}
const password = read('password.txt');

if (!existsSync(at('android.p12'))) {
  console.log('Making the key for Android …');
  if (!run('openssl', ['version']).ok) stop('OpenSSL is missing. On a Mac and on Linux it is usually there.');
  must('Making the key', run('openssl', ['req', '-x509', '-newkey', 'rsa:4096', '-sha256', '-days', '10950', '-nodes', '-subj', '/CN=Rattil', '-keyout', at('new.key'), '-out', at('new.crt')]));
  chmodSync(at('new.key'), 0o600);
  must('Putting it together', run('openssl', ['pkcs12', '-export', '-name', 'rattil', '-inkey', at('new.key'), '-in', at('new.crt'), '-out', at('android.p12'), '-passout', 'env:PASSWORD'], { env: { PASSWORD: password } }));
  chmodSync(at('android.p12'), 0o600);
  rmSync(at('new.key')); rmSync(at('new.crt'));
}
if (!existsSync(at('update.key'))) {
  console.log('Making the key for updates …');
  const tauri = join(root, 'node_modules/@tauri-apps/cli/tauri.js');
  if (!existsSync(tauri)) stop('First install the parts:', 'npm ci');
  must('Making the key', run(process.execPath, [tauri, 'signer', 'generate', '--ci', '-p', password, '-w', at('update.key')]));
  chmodSync(at('update.key'), 0o600);
}

// Every app holds the half that everybody may see, and only takes what was signed with the other one.
const config = join(root, 'src-tauri/tauri.conf.json'), text = readFileSync(config, 'utf8'), half = read('update.key.pub'), [, now] = text.match(/"pubkey": "([^"]*)"/) ?? [];
if (now === undefined) stop(`There is no place for the key in ${config}.`);
if (now && now !== half) stop('The apps out there hold another key for updates than the one in your folder.', `Look for the right one. It ends with ${now.slice(-12)}, and yours with ${half.slice(-12)}.`);
if (!now) {
  writeFileSync(config, text.replace('"pubkey": ""', `"pubkey": "${half}"`));
  const file = 'src-tauri/tauri.conf.json';
  must('Noting the open half of the key', run('git', ['commit', '--quiet', '-m', 'The open half of the key for updates', '--', file]));
}

const safe = `Now copy the folder ${folder} to a safe place, such as a password manager or a USB stick. If it is lost, everybody has to install Rattil anew.`;
if (process.argv.includes('--here')) { console.log(`\nThe keys are ready. ${safe}`); process.exit(0); }
if (!run('gh', ['auth', 'status']).ok) stop('The keys are ready, but GitHub does not have them yet. Its program for the terminal is missing, or nobody is signed in. On a Mac, do this, and then run npm run keys again:', 'brew install gh && gh auth login');
const secrets = { ANDROID_KEY: readFileSync(at('android.p12')).toString('base64'), ANDROID_KEY_PASSWORD: password, UPDATE_KEY: read('update.key'), UPDATE_KEY_PASSWORD: password };
for (const [name, value] of Object.entries(secrets)) must(`Giving ${name} to GitHub`, run('gh', ['secret', 'set', name], { input: value }));
console.log(`\nGitHub has the keys. From now on every release is signed.\n${safe}\n\nPublish the next version with: npm run release`);
