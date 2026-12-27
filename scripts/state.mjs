// Which state of the source this is: the commit, and its day. Without Git, as in a downloaded archive, it is the version.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const git = (...args) => { try { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
/** `commit` is empty without Git. */
export function state() {
  const [commit = '', day = ''] = git('log', '-1', '--format=%H %cs').split(' ');
  return { commit, build: commit.slice(0, 10) || JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, day: day || new Date().toISOString().slice(0, 10) };
}
