// Puts the server online and gives everything its keys: npm run server
//
// What is entered here goes straight to Cloudflare and GitHub, which keep it as secrets and show it to nobody again. It is written into no
// file and shown on no screen. Run it again whenever something is missing; what is there already is not asked for. --again asks for all of it.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dirname, root = join(here, '..'), again = process.argv.includes('--again');
const stop = (what, how) => { console.error(`\n${what}\n${how ? `\n  ${how}\n` : ''}`); process.exit(1); };
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 19)) stop(`Node ${process.versions.node} is too old for Cloudflare's program.`, 'brew upgrade node');
const { signed } = await import('./src/sign.ts'), { SERVER } = await import('../src/lib/server.ts');

/** What goes into a program by `input` is not seen by other programs, as arguments would be. */
const run = (cmd, args, { input, cwd = here, show } = {}) => { const r = spawnSync(cmd, args, { cwd, input, encoding: 'utf8', stdio: show ? 'inherit' : undefined, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' } }); return { ok: !r.error && r.status === 0, out: r.stdout ?? '', said: `${r.stderr ?? ''}${r.stdout ?? ''}`.trim() }; };
const wrangler = (args, how) => run(process.execPath, [join(here, 'node_modules/wrangler/bin/wrangler.js'), ...args], how), gh = (args, input) => run('gh', args, { input, cwd: root });

/** Asks for a line. What is secret is not shown while it is pasted. */
function ask(what, secret = true) {
  process.stdout.write(`${what}: `);
  return new Promise((done) => {
    const i = process.stdin; let line = '';
    if (i.isTTY) i.setRawMode(true); i.resume(); i.setEncoding('utf8');
    const on = (t) => { for (const c of t.replace(/\u001b\[20[01]~/g, '')) {
      if (c === '\u0003') { process.stdout.write('\n'); process.exit(130); }
      if (c === '\r' || c === '\n') { i.off('data', on); if (i.isTTY) i.setRawMode(false); i.pause(); process.stdout.write('\n'); done(line.trim()); return; }
      if (c === '\u007f' || c === '\b') { if (line) { line = line.slice(0, -1); process.stdout.write('\b \b'); } } else if (c >= ' ') { line += c; process.stdout.write(secret ? '•' : c); }
    } };
    i.on('data', on);
  });
}
/** Asks until what was entered works. `skip`: Enter leaves it out for now. */
async function until(asks, works, skip) {
  for (;;) {
    const got = []; for (const [i, a] of asks.entries()) { const x = await ask(`  ${a}${skip && !i ? ' (Enter: later)' : ''}`); if (!x && skip && !i) return null; got.push(x); }
    const why = got.every(Boolean) ? await works(...got).catch((e) => `It could not be tried out: ${e.message}`) : 'Something is missing.';
    if (!why) { console.log('  It works.'); return got; }
    console.log(`  ${why} Once more, please.\n`);
  }
}

if (!existsSync(join(here, 'node_modules/wrangler'))) { console.log('Loading Cloudflare\'s program …'); if (!run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['ci', '--no-audit', '--no-fund'], { show: true }).ok) stop('Loading it did not work.'); }
if (!gh(['auth', 'status']).ok) stop('GitHub\'s program is missing, or nobody is signed in. On a Mac:', 'brew install gh && gh auth login');
const config = readFileSync(join(here, 'wrangler.jsonc'), 'utf8'), account = /"account_id": "(\w+)"/.exec(config)[1], storage = /"STORAGE": "([^"]+)"/.exec(config)[1];
if (!wrangler(['whoami']).said.includes(account)) { console.log('\nYour browser opens now. Allow Cloudflare\'s program to use your account.'); wrangler(['login'], { show: true }); if (!wrangler(['whoami']).said.includes(account)) stop('This Cloudflare account is not the one with the storage “rattil”.', 'Sign in with the other one, and run it again.'); }

const names = (r) => new Set(r.ok ? [...r.out.matchAll(/"name":\s*"(\w+)"/g)].map((m) => m[1]) : []);
const online = names(wrangler(['secret', 'list', '--format', 'json'])), job = names(gh(['secret', 'list', '--json', 'name'])), lacks = (set, ...n) => again || n.some((x) => !set.has(x));
const toServer = {}, toJob = {};
if (lacks(online, 'READ_ID', 'READ_SECRET')) {
  console.log(`\n1. A key that can read the storage. The app's links are signed with it.\n   Open https://dash.cloudflare.com/${account}/r2/api-tokens\n   Create Account API token → name “rattil read” → Object Read only → only the bucket “rattil” → Create`);
  const [id, secret] = await until(['Access Key ID', 'Secret Access Key'], async (a, b) => { const r = await fetch(await signed(`${storage}/files/${'0'.repeat(64)}`, { id: a, secret: b }, 60)); return r.status === 404 ? '' : `Cloudflare says ${r.status}: that key does not open the storage.`; });
  Object.assign(toServer, { READ_ID: id, READ_SECRET: secret });
}
if (lacks(job, 'QF_ID', 'QF_SECRET')) {
  console.log('\n2. The English words, from Quran.com.\n   Open https://dev-console.quran.foundation/projects/new\n   Backend/server app → Production');
  const got = await until(['Client ID', 'Client secret'], async (a, b) => { const r = await fetch('https://oauth2.quran.foundation/oauth2/token', { method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${a}:${b}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials&scope=content.sync.read' }); return r.ok ? '' : `Quran.com says ${r.status}. Is it the one for Production?`; }, true);
  if (got) Object.assign(toJob, { QF_ID: got[0], QF_SECRET: got[1] });
}
if (lacks(job, 'SUNNAH_KEY')) {
  console.log('\n3. The books of hadith: the key that sunnah.com sent you.');
  const got = await until(['API key'], async (a) => { const r = await fetch('https://api.sunnah.com/v1/collections?limit=1', { headers: { 'X-API-Key': a } }); return r.ok ? '' : `sunnah.com says ${r.status}.`; }, true);
  if (got) toJob.SUNNAH_KEY = got[0];
}
// Whoever puts files in proves with this that they may. Nobody has to know it: it is made here, and only the two that need it have it.
if (lacks(online, 'PUBLISH') || lacks(job, 'RATTIL_PUBLISH')) toServer.PUBLISH = toJob.RATTIL_PUBLISH = randomBytes(32).toString('hex');

console.log('\nPutting the server online …');
const up = wrangler(['deploy']); if (!up.ok) stop('That did not work.', up.said.slice(-1200));
if (Object.keys(toServer).length) { const r = wrangler(['secret', 'bulk'], { input: JSON.stringify(toServer) }); if (!r.ok) stop('Cloudflare did not take the keys.', r.said.slice(-600)); }
for (const [name, value] of Object.entries(toJob)) { const r = gh(['secret', 'set', name], value); if (!r.ok) stop(`GitHub did not take ${name}.`, r.said.slice(-600)); }

// A new address takes a moment until it can be reached.
let code = 0; for (let i = 0; i < 30 && code !== 200; i++) { if (i) await new Promise((r) => setTimeout(r, 2000)); code = await fetch(`${SERVER}/v1/status?words=`).then((r) => ((r.headers.get('content-type') ?? '').includes('json') ? r.status : 0), () => 0); }
if (code !== 200) stop(`The server is online, but ${SERVER} does not answer yet (${code}).`, 'Look at the address that Cloudflare shows for the Worker “rattil”, and tell Claude if it is another one.');
const has = (n) => job.has(n) || n in toJob, news = (n) => has(n) && (n in toJob || 'RATTIL_PUBLISH' in toJob), words = news('QF_ID'), hadith = news('SUNNAH_KEY'), what = words && hadith ? 'all' : words ? 'words' : hadith ? 'hadith' : '';
console.log(`\nThe server is online: ${SERVER}`);
if (what) { const r = gh(['workflow', 'run', 'data.yml', '-f', `what=${what}`]); console.log(r.ok ? `GitHub is filling the storage now.${hadith ? ' The hadith books take about half an hour.' : ''}` : `The job that fills the storage did not start: ${r.said.slice(-300)}`); }
if (!has('QF_ID') || !has('SUNNAH_KEY')) console.log('Something was left for later. Run this again when you have it: npm run server');
