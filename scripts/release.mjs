// Publishes a version: npm run release [1.2.0 | patch | minor | major | again]
// It looks whether everything is in order, runs the tests, gives this state its number, and sends it to GitHub. There the apps are built,
// tried out, signed and published (.github/workflows/apps.yml), and the apps that people have find the new version by themselves.
// Without a number it takes the one in package.json, or the next minor one when that has been published already. “again” sends the last
// number once more, when GitHub could not build it and so nothing was published under it.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { notesOf } from './latest.mjs';

const root = process.env.RATTIL_ROOT || fileURLToPath(new URL('..', import.meta.url)), args = process.argv.slice(2), sure = args.includes('--yes'), word = args.find((a) => !a.startsWith('-'));
const stop = (what, how = '') => { console.error(`\n${what}\n${how ? `\n  ${how}\n` : ''}`); process.exit(1); };
const run = (cmd, a, show = false) => { const r = spawnSync(cmd, a, { cwd: root, encoding: 'utf8', stdio: show ? 'inherit' : 'pipe' }); return { ok: !r.error && r.status === 0, out: (r.stdout ?? '').trim(), said: r.error ? r.error.message : (r.stderr ?? '').trim() }; };
const git = (...a) => { const r = run('git', a); return r.ok ? r.out : stop(`git ${a[0]} did not work.`, r.said); };

/** The number of the next version. `tags`: those that are out. */
export function next(version, tags, word) {
  const out = tags.includes(`v${version}`), [a, b, c] = version.split('.').map(Number);
  if (word && /^\d+\.\d+\.\d+$/.test(word)) return word;
  if (word === 'major') return `${a + 1}.0.0`;
  if (word === 'patch') return `${a}.${b}.${c + 1}`;
  if (word === 'minor' || (!word && out)) return `${a}.${b + 1}.0`;
  return word ? null : version;
}
const later = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

/** Stops unless the number can be used once more: nothing is out under it, and nothing that is still being built could be. */
function free(version) {
  if (!version) stop('No version has been sent yet.', 'npm run release');
  const ask = (what, jq) => { const r = run('gh', ['api', `repos/{owner}/{repo}/${what}`, '--jq', jq]); return r.ok ? r.out.split('\n').filter(Boolean) : stop(`GitHub did not say whether version ${version} is out.`, r.said); };
  if (ask('releases?per_page=100', '.[].tag_name').includes(`v${version}`)) stop(`Version ${version} is out already.`, 'npm run release');
  if (ask(`actions/runs?branch=v${version}`, '.workflow_runs[].status').some((s) => s !== 'completed')) stop(`Version ${version} is still being built. Wait until that has ended.`);
}

async function release() {
  if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'main') stop('A version is published from the branch main.', 'git switch main');
  if (git('status', '--porcelain', '--untracked-files=no')) stop('There are changes that are not committed.', 'git status');
  // Where a version stands on GitHub counts, also when this folder still has it somewhere else. Not quiet: then git would not say why it failed.
  git('fetch', '--tags', '--force', 'origin');
  if (!run('git', ['merge', '--ff-only', '--quiet', 'origin/main']).ok) stop('Your main and the one on GitHub have gone different ways.', 'git pull --rebase');
  const now = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, tags = git('tag', '--list', 'v*').split('\n').filter(Boolean), again = word === 'again';
  const sentBefore = tags.map((t) => t.slice(1)).filter((t) => /^\d+\.\d+\.\d+$/.test(t)).sort((a, b) => (later(a, b) ? 1 : -1));
  const version = again ? sentBefore.pop() : next(now, tags, word), last = sentBefore.at(-1);
  if (again) free(version);
  else if (!version) stop(`“${word}” is no version.`, 'npm run release 1.2.0, or patch, minor, major or again');
  else if (tags.includes(`v${version}`)) stop(`Version ${version} is out already.`);
  // Phones and computers only take a version that is higher than the one they have.
  if (last && !later(version, last)) stop(`Version ${version} is not higher than ${last}, which is out.`);
  const notes = last ? notesOf('HEAD', root, `v${last}`) : 'The first release.';
  if (!notes) stop(`Nothing in the app has changed since version ${last}.`);
  console.log(`\nVersion ${version}${last ? `, after ${last}` : ', the first one'}\n\n${notes}\n`);
  if (!sure) {
    const io = createInterface({ input: process.stdin, output: process.stdout }), said = await io.question('Test it and publish it? [y/N] ');
    io.close();
    if (!/^y(es)?$/i.test(said.trim())) return;
  }
  if (!args.includes('--untested')) for (const a of [['ci', '--no-audit', '--no-fund'], ['run', 'typecheck'], ['test']]) if (!run('npm', a, true).ok) stop('So nothing was published.');
  if (version !== now) {
    if (!run('npm', ['version', version, '--no-git-tag-version', '--allow-same-version']).ok) stop('The number could not be changed.');
    git('commit', '--quiet', '-m', `Version ${version}`, '--', 'package.json', 'package-lock.json');
  }
  const tag = `v${version}`, was = again ? git('rev-parse', `refs/tags/${tag}`) : '';
  git('tag', ...(again ? ['--force'] : []), tag);
  // Both or neither. When GitHub refuses, the tag is as it was, so that this can simply be repeated.
  const sent = run('git', ['push', '--quiet', '--atomic', 'origin', 'main', `${again ? '+' : ''}refs/tags/${tag}`]);
  if (!sent.ok) { run('git', again ? ['tag', '--force', tag, was] : ['tag', '-d', tag]); stop('GitHub did not take it.', sent.said); }
  const home = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).repository?.url.replace(/^git\+|\.git$/g, '') ?? '';
  console.log(`\nGitHub is building version ${version} now, and publishes it when all of it works. You can watch it here:\n${home}/actions`);
}
if (process.argv[1]?.endsWith('release.mjs')) await release();
