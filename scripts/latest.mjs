// Makes what an installed app reads to learn of a new release: node scripts/latest.mjs <folder with the files> <owner/name> <tag>
// The file latest.json names a download for each system, with the signature that lies beside it (<file>.sig). Without signatures there is
// none, and the apps only say that there is a new version. notes.md is what is new, for people: the changes since the release before.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP } from './update.mjs';

/** Which file is for whom. On Linux, each kind of package gets its own kind. */
const FOR = [
  [/\.AppImage$/, ['linux-x86_64-appimage', 'linux-x86_64']], [/\.deb$/, ['linux-x86_64-deb']], [/\.rpm$/, ['linux-x86_64-rpm']],
  [/-setup\.exe$/, ['windows-x86_64']], [/_aarch64\.app\.tar\.gz$/, ['darwin-aarch64']], [/_x64\.app\.tar\.gz$/, ['darwin-x86_64']],
];
export function latest(folder, repository, tag, notes, now = new Date()) {
  const platforms = {};
  for (const name of readdirSync(folder).sort()) {
    const sig = join(folder, `${name}.sig`), whom = FOR.find(([test]) => test.test(name))?.[1];
    if (whom && existsSync(sig)) for (const w of whom) platforms[w] = { signature: readFileSync(sig, 'utf8').trim(), url: `https://github.com/${repository}/releases/download/${tag}/${name}` };
  }
  return Object.keys(platforms).length ? { version: tag.replace(/^v/, ''), notes, pub_date: now.toISOString(), platforms } : null;
}
/** What changed in the app since the tag before this one, or since `before`. */
export function notesOf(tag, cwd, before = '') {
  const git = (...a) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : ''; };
  before ||= git('describe', '--tags', '--abbrev=0', '--match', 'v*', `${tag}^`);
  return before ? git('log', '--no-merges', '--invert-grep', '--extended-regexp', '--grep=^Version [0-9.]+$', '--format=- %s', `${before}..${tag}`, '--', ...APP) : 'The first release.';
}

/** Under the notes on GitHub: people download there too, and a Mac does not simply open it. The website and the apps leave this line out. */
export const firstTime = (repository) => { const [owner, name] = repository.split('/'); return `[If it does not open the first time](https://${owner}.github.io/${name}/help.html)`; };

if (process.argv[1]?.endsWith('latest.mjs')) {
  const [folder, repository, tag] = process.argv.slice(2), notes = notesOf(tag), x = latest(folder, repository, tag, notes);
  writeFileSync('notes.md', `${notes}\n\n${firstTime(repository)}\n`);
  if (x) writeFileSync(join(folder, 'latest.json'), JSON.stringify(x, null, 1));
  console.log(x ? `For ${Object.keys(x.platforms).join(', ')}` : 'Not signed: the apps can only say that there is a new version.');
}
