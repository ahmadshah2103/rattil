// Starts Tauri, after a look at whether this computer has what the app of its own needs: node scripts/native.mjs <dev|build> […]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lockOf, noteOf } from './update.mjs';
import { state } from './state.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), win = process.platform === 'win32', env = { ...process.env };
/** What a command says, or null if it is missing or fails. */
const run = (cmd, ...args) => { const r = spawnSync(cmd, args, { env, encoding: 'utf8' }); return r.error || r.status !== 0 ? null : r.stdout; };
const stop = (what, how, then = 'Then open a new terminal window and run this again.') => {
  console.error(`\n${what}\n\n  ${how}\n\n${then}\nIn the browser, Rattil needs none of this: npm run build, then npm start.\n`); process.exit(1);
};
const rust = win ? 'winget install --id Rustlang.Rustup' : "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh";

// A terminal that was open while Rust was installed does not know where it is.
const home = join(env.CARGO_HOME || join(homedir(), '.cargo'), 'bin'), path = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
if (run('cargo', '--version') === null && existsSync(join(home, win ? 'cargo.exe' : 'cargo'))) env[path] = `${home}${delimiter}${env[path] ?? ''}`;

if (process.platform === 'darwin' && run('xcode-select', '-p') === null) stop('Apple’s command line tools are missing. Install them with', 'xcode-select --install');
const has = run('cargo', '--version')?.match(/(\d+)\.(\d+)/), need = readFileSync(join(root, 'src-tauri/Cargo.toml'), 'utf8').match(/^rust-version = "(\d+)\.(\d+)/m);
if (!has) stop('Rust is missing. The app of its own is built with it. Install it with', rust);
if (+has[1] < +need[1] || (+has[1] === +need[1] && +has[2] < +need[2])) stop(`This computer has Rust ${has[1]}.${has[2]}, and Rattil needs ${need[1]}.${need[2]} or newer. Update it with`, run('rustup', '--version') === null ? rust : 'rustup update stable');
if (process.platform === 'linux' && run('pkg-config', '--version') !== null && run('pkg-config', '--exists', 'webkit2gtk-4.1') === null) stop('The web view of Linux is missing (webkit2gtk 4.1). What to install:', 'https://v2.tauri.app/start/prerequisites/#linux');

// An app that was built here can bring itself up to date from here (update.mjs). For that it has to know where the source is, from which state
// of it the app was built, and where its tools are: an app that is opened with a click does not know the paths of the terminal.
const builds = process.argv[2] === 'build', since = Date.now();
if (builds && !win) { env.RATTIL_SOURCE = root; env.RATTIL_COMMIT = state().commit; env.RATTIL_PATH = env[path]; }

const tauri = spawn(process.execPath, [join(root, 'node_modules/@tauri-apps/cli/tauri.js'), ...process.argv.slice(2)], { cwd: root, env, stdio: 'inherit' });
process.on('SIGINT', () => {}); // Ctrl+C reaches Tauri by itself, which then closes the app and the server
process.on('SIGTERM', () => tauri.kill('SIGTERM'));
tauri.on('exit', (code) => {
  // What an update needs to know: how long it takes, and which parts from others are installed.
  if (builds && code === 0) try { writeFileSync(noteOf(root), JSON.stringify({ seconds: Math.round((Date.now() - since) / 1000), lock: lockOf(root) })); } catch { /* it works without */ }
  process.exit(code ?? 1);
});
