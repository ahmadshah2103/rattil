// Photographs all 604 pages of the mushaf, in every way the app can show them, and compares each word with the pages that were accepted
// last. So no page of the Quran can change without somebody noticing.
//   npm run pages          says which words look different, and puts pictures of their pages into pages-changed/
//   npm run pages accept   takes the pages as they are now, after somebody has looked at those pictures
// It needs Chrome or Chromium. CHROME=/path/to/it names another one than the usual.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync, inflateSync } from 'node:zlib';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url)), record = join(root, 'scripts/pages/accepted.bin'), out = join(root, 'pages-changed');
const accept = process.argv.includes('accept');
const PAGES = 604, TOGETHER = 4, WINDOWS = 4, MARGIN = 16, LOOKS = { plates: '1441H, letters of the King Fahd Complex', 1441: '1441H, written with the font', 1405: '1405H, written with the font' };
/** What is written down of a word, or of a whole line: where it begins and how wide it is, how much ink there is, and where the middle of the ink lies. */
const FIELDS = 5, STEP = [4, 4, 4, 16, 16];
/** By how much each may differ, in pixels: browsers do not smooth edges all alike. The ink may also differ by this part of it. */
const MAY = [1, 1, 4, 0.6, 0.6], PART = 0.012;

const chrome = [process.env.CHROME, '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find((p) => p && existsSync(p));
if (!chrome) { console.error('Chrome was not found. Name it with CHROME=/path/to/chrome.'); process.exit(1); }

/** A picture in shades of grey, 0 for white. Only for what Chrome writes: 8 bits, three or four colours, in one piece. */
function darkness(png) {
  let at = 8, w = 0, h = 0, n = 0;
  const parts = [];
  while (at < png.length) {
    const long = png.readUInt32BE(at), kind = png.toString('latin1', at + 4, at + 8), d = png.subarray(at + 8, at + 8 + long);
    if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); n = d[9] === 6 ? 4 : d[9] === 2 ? 3 : 0; if (d[8] !== 8 || !n || d[12]) throw new Error('an unknown kind of picture'); }
    if (kind === 'IDAT') parts.push(d);
    at += 12 + long;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = w * n, px = new Uint8Array(row * h), dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const how = raw[y * (row + 1)], from = y * (row + 1) + 1, to = y * row;
    for (let i = 0; i < row; i++) {
      const a = i >= n ? px[to + i - n] : 0, b = y ? px[to + i - row] : 0, c = i >= n && y ? px[to + i - row - n] : 0;
      let guess = 0;
      if (how === 1) guess = a; else if (how === 2) guess = b; else if (how === 3) guess = (a + b) >> 1;
      else if (how === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[to + i] = raw[from + i] + guess;
    }
    for (let x = 0; x < w; x++) dark[y * w + x] = 255 - ((px[to + x * n] * 77 + px[to + x * n + 1] * 151 + px[to + x * n + 2] * 28) >> 8);
  }
  return { w, h, dark };
}
/** What there is of each piece of a page. The last fifteen are its whole lines, with the heads and the basmalas. */
function measure({ w, h, dark }, sheet) {
  const all = [...sheet.pieces, ...Array.from({ length: 15 }, (_, line) => ({ line, v: -3, w: line, left: -8, right: sheet.width + 8 }))];
  return all.map((p) => {
    const x0 = Math.max(0, Math.round(sheet.left + p.left)), x1 = Math.min(w, Math.round(sheet.left + p.right)), y0 = Math.max(0, Math.round(MARGIN + p.line * sheet.line - 4)), y1 = Math.min(h, Math.round(MARGIN + (p.line + 1) * sheet.line + 4));
    let ink = 0, sx = 0, sy = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const d = dark[y * w + x]; if (d > 24) { ink += d; sx += d * (x - x0); sy += d * (y - y0); } }
    return { ...p, box: [x0, y0, x1, y1], is: [p.left, p.right - p.left, ink / 255, ink ? sx / ink : 0, ink ? sy / ink : 0] };
  });
}

/** Chrome, and one of its windows. */
async function open() {
  const home = mkdtempSync(join(tmpdir(), 'rattil-pages-'));
  const run = spawn(chrome, ['--headless', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--hide-scrollbars', '--force-device-scale-factor=1', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((ok, no) => { let s = ''; run.stderr.on('data', (d) => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) ok(m[0]); }); run.on('exit', () => no(new Error(`Chrome did not start: ${s.slice(-400)}`))); });
  const ws = new WebSocket(address), waits = new Map();
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('Chrome does not answer')); });
  let id = 0;
  ws.onmessage = (e) => { const m = JSON.parse(e.data), w = waits.get(m.id); if (!w) return; waits.delete(m.id); if (m.error) w[1](new Error(m.error.message)); else w[0](m.result); };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waits.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const window_ = async (url) => {
    // Each has a storage of its own. In a shared one, a window that goes on to the next print would change the settings of the others.
    const { browserContextId } = await send('Target.createBrowserContext'), { targetId } = await send('Target.createTarget', { url, newWindow: true, browserContextId }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), s = (m, p) => send(m, p, sessionId);
    // Chrome lets a page rest that it takes for one in the background.
    await s('Emulation.setFocusEmulationEnabled', { enabled: true });
    await s('Emulation.setDeviceMetricsOverride', { width: 560, height: 960 * TOGETHER, deviceScaleFactor: 1, mobile: false });
    const ask = async (expression) => { const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
    await ask('new Promise((ok, no) => { const t = setInterval(() => { if (window.draw) { clearInterval(t); ok(1); } }, 20); setTimeout(() => no(new Error("the page did not load")), 60000); })');
    return { ask, shot: async (clip) => Buffer.from((await s('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 }, captureBeyondViewport: true })).data, 'base64') };
  };
  return { window_, close: () => { ws.close(); run.once('exit', () => rmSync(home, { recursive: true, force: true, maxRetries: 5 })); run.kill(); } };
}

const began = Date.now(), server = await createServer({ root, logLevel: 'error', cacheDir: 'node_modules/.vite-pages', optimizeDeps: { entries: ['scripts/pages/index.html'] }, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const browser = await open(), url = `http://127.0.0.1:${server.httpServer.address().port}/scripts/pages/index.html`, seen = {};
const jobs = Object.keys(LOOKS).flatMap((look) => Array.from({ length: PAGES / TOGETHER }, (_, k) => [look, k * TOGETHER + 1]));
let failed = null;
await Promise.all(Array.from({ length: WINDOWS }, async () => {
  const w = await browser.window_(url);
  for (let job; !failed && (job = jobs.shift());) for (const sheet of await w.ask(`draw(${JSON.stringify(job[0])}, ${job[1]}, ${TOGETHER})`)) {
    const png = await w.shot({ x: 0, y: sheet.top - MARGIN, width: 544, height: Math.round(sheet.height) + 2 * MARGIN });
    (seen[job[0]] ??= [])[sheet.page] = { png, all: measure(darkness(png), sheet) };
  }
}).map((p) => p.catch((e) => { failed ??= e; })));
browser.close(); await server.close();
if (failed) { console.error(failed); process.exit(1); }

// --- the record: how many pieces each page has, and then each of their measures one after another
const looks = Object.keys(LOOKS), pages = looks.flatMap((look) => seen[look].slice(1)), pieces = pages.flatMap((p) => p.all);
const write = (to) => {
  const b = new Int16Array(pages.length + pieces.length * FIELDS);
  pages.forEach((p, i) => { b[i] = p.all.length; });
  for (let f = 0; f < FIELDS; f++) pieces.forEach((p, i) => { b[pages.length + f * pieces.length + i] = Math.round(p.is[f] * STEP[f]); });
  writeFileSync(to, gzipSync(Buffer.from(b.buffer), { level: 9 }));
};
if (accept) {
  write(record);
  rmSync(out, { recursive: true, force: true });
  console.log(`Accepted: ${pages.length} pages, ${pieces.length} words and lines.`);
  process.exit(0);
}
if (!existsSync(record)) { console.error('No pages were accepted yet: npm run pages accept'); process.exit(1); }
const kept = gunzipSync(readFileSync(record)), was = new Int16Array(kept.buffer.slice(kept.byteOffset, kept.byteOffset + kept.length)), many = was.slice(0, pages.length).reduce((x, y) => x + y, 0);
const changed = [];
let first = 0;
looks.forEach((look, l) => seen[look].slice(1).forEach((p, i) => {
  const k = l * PAGES + i, bad = was[k] !== p.all.length ? p.all : p.all.filter((x, j) => x.is.some((v, f) => { const w = was[pages.length + f * many + first + j] / STEP[f]; return Math.abs(v - w) > MAY[f] + (f === 2 ? PART * w : 0); }));
  first += was[k];
  if (bad.length) changed.push({ look, page: i + 1, bad, png: p.png, all: p.all.length, had: was[k] });
}));
const time = `${Math.round((Date.now() - began) / 1000)} s`;
if (!changed.length) { console.log(`All ${PAGES} pages look as they were accepted, in ${looks.length} ways. ${pieces.length} words and lines were compared (${time}).`); process.exit(0); }
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
const list = [];
for (const c of changed) {
  const words = c.bad.filter((x) => x.v >= 0), name = `${c.look}-${String(c.page).padStart(3, '0')}`;
  list.push(`${name}: ${c.all === c.had ? '' : `${c.all} pieces, before ${c.had}; `}${words.slice(0, 8).map((x) => `line ${x.line + 1}${x.w >= 0 ? `, word ${x.w + 1} of its verse` : ', verse sign'}`).join('; ')}${words.length > 8 ? `; and ${words.length - 8} more` : ''}${words.length ? '' : `line ${c.bad.map((x) => x.line + 1).join(', ')}`}`);
  // The picture, and boxes around what is different.
  writeFileSync(join(out, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="1088" viewBox="0 0 544 ${c.png.readUInt32BE(20)}"><image width="544" href="data:image/png;base64,${c.png.toString('base64')}"/>${(words.length ? words : c.bad).map(({ box: [x, y, X, Y] }) => `<rect x="${x}" y="${y}" width="${X - x}" height="${Y - y}" fill="none" stroke="#d00"/>`).join('')}</svg>`);
}
write(join(out, 'measured.bin'));
writeFileSync(join(out, 'list.txt'), `${list.join('\n')}\n`);
console.error(`${changed.length} pages look different (${time}):\n${list.slice(0, 20).join('\n')}${list.length > 20 ? `\nand ${list.length - 20} more, see pages-changed/list.txt` : ''}\n\nLook at the pictures in pages-changed/. If the pages should look like that: npm run pages accept`);
process.exit(1);
