// What `npm run app` says when something is missing. The programs it asks are stand-ins.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const skip = process.platform === 'win32';
/** Runs the script on a computer of the kind `on` that has only these programs: what each says, or null if it fails, or its lines. `home`: only in the folder of Rust. */
function start(on: string, has: Record<string, string | null>, home: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rattil-')), bin = join(dir, 'bin'), own = join(dir, 'home/.cargo/bin'); mkdirSync(bin); mkdirSync(own, { recursive: true });
  for (const [to, all] of [[bin, has], [own, home]] as const) for (const [name, says] of Object.entries(all)) { writeFileSync(join(to, name), `#!/bin/sh\n${says === null ? 'exit 1' : says.includes('$1') ? says : `echo "${says}"`}\n`); chmodSync(join(to, name), 0o755); }
  try {
    const r = spawnSync(process.execPath, ['--import', `data:text/javascript,Object.defineProperty(process,'platform',{value:'${on}'})`, 'scripts/native.mjs', '--version'], { encoding: 'utf8', env: { PATH: bin, HOME: join(dir, 'home') } });
    return { code: r.status, says: r.stderr + r.stdout };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const NEW = 'cargo 1.99.0 (abc 2026-10-01)', XCODE = '/Library/Developer/CommandLineTools';

test('without Rust it says how to install it', { skip }, () => {
  const mac = start('darwin', { 'xcode-select': XCODE }); assert.equal(mac.code, 1); assert.match(mac.says, /Rust is missing[\s\S]*sh\.rustup\.rs \| sh[\s\S]*npm start/);
  assert.match(start('linux', {}).says, /Rust is missing/);
});
test('a Mac without the command line tools', { skip }, () => assert.match(start('darwin', { 'xcode-select': null, cargo: NEW }).says, /xcode-select --install/));
test('Rust that is too old', { skip }, () => {
  assert.match(start('darwin', { 'xcode-select': XCODE, cargo: 'cargo 1.80.1 (abc)', rustup: 'rustup 1.28' }).says, /has Rust 1\.80, and Rattil needs 1\.\d+ or newer[\s\S]*rustup update stable/);
  assert.match(start('darwin', { 'xcode-select': XCODE, cargo: 'cargo 1.80.1 (abc)' }).says, /1\.80[\s\S]*sh\.rustup\.rs/);
});
test('Linux without its web view', { skip }, () => assert.match(start('linux', { cargo: NEW, 'pkg-config': '[ "$1" = --version ] && echo 2.1' }).says, /webkit2gtk 4\.1[\s\S]*prerequisites\/#linux/));
test('Rust that this terminal does not know of yet is found', { skip }, () => {
  const r = start('darwin', { 'xcode-select': XCODE }, { cargo: NEW }); assert.equal(r.code, 0, r.says); assert.match(r.says, /^tauri-cli 2\./);
});
