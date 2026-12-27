// Words said one by one, for the Arabic course: node scripts/build-words.ts <recordings>
// Writes public/words/. Needs ffmpeg.
//
// <recordings> holds the files of the QuranHive Word-by-Word Audio Dataset with the names they have there, 001_002_001.mp3 for the first
// word of 1:2: https://huggingface.co/datasets/quranhive/quran_word_by_word_audio. Licence: CC BY 4.0, © QuranHive, https://quranhive.com
// Which of them are taken is in src/lib/spoken.json: the words of word-list.ts, without the recordings in which the listening model heard
// another word (research/arabic.md).
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [src] = process.argv.slice(2), root = join(import.meta.dirname, '..'), to = join(root, 'public/words');
if (!src) throw new Error('node scripts/build-words.ts <recordings>');
const RATE = 22050;
/** How loud the voice is, in decibels: like the reciters. And how loud a single peak may get. */
const LOUD = -18, PEAK = -1;
/** What is this much softer than the voice is silence. Seconds that are left of it, and in which the sound swells and dies away. */
const SOFT = 38, BEFORE = 0.05, AFTER = 0.12, RISE = 0.01, FALL = 0.06;

const ffmpeg = (args: string[], input?: Buffer): Promise<Buffer> => new Promise((ok, no) => {
  const p = execFile('ffmpeg', ['-v', 'error', ...args], { encoding: 'buffer', maxBuffer: 1 << 28 }, (e, out) => (e ? no(e) : ok(out)));
  if (input) p.stdin!.end(input);
});
const db = (x: number) => 10 * Math.log10(x + 1e-12);
async function make(id: string): Promise<{ size: number; secs: number }> {
  const [s, a, w] = id.split('-').map(Number), file = [s, a, w + 1].map((n) => `${n}`.padStart(3, '0')).join('_');
  const raw = await ffmpeg(['-f', 'mp3', '-i', join(src, `${file}.mp3`), '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', '-']), all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const n = Math.round(RATE * 0.01), p: number[] = [];
  for (let i = 0; i + n <= all.length; i += n) { let q = 0; for (let k = i; k < i + n; k++) q += all[k] * all[k]; p.push(q / n); }
  const top = [...p].sort((x, y) => x - y)[Math.floor(p.length * 0.95)], heard = p.map((x) => db(x) > db(top) - SOFT), voice = p.filter((x) => db(x) > db(top) - 25);
  const from = Math.max(0, heard.indexOf(true) * n - Math.round(BEFORE * RATE)), till = Math.min(all.length, (heard.lastIndexOf(true) + 1) * n + Math.round(AFTER * RATE));
  const x = all.slice(from, till), rise = Math.round(RISE * RATE), fall = Math.round(FALL * RATE);
  for (let i = 0; i < rise; i++) x[i] *= i / rise;
  for (let i = 0; i < fall; i++) x[x.length - 1 - i] *= Math.sin((i / fall) * (Math.PI / 2)) ** 2;
  const gain = Math.min(10 ** ((LOUD - db(voice.reduce((q, y) => q + y, 0) / voice.length)) / 20), 10 ** (PEAK / 20) / x.reduce((m, y) => Math.max(m, Math.abs(y)), 0));
  for (let i = 0; i < x.length; i++) x[i] *= gain;
  const mp3 = await ffmpeg(['-f', 'f32le', '-ac', '1', '-ar', `${RATE}`, '-i', '-', '-c:a', 'libmp3lame', '-b:a', '24k', '-map_metadata', '-1', '-id3v2_version', '0', '-fflags', '+bitexact', '-f', 'mp3', '-'], Buffer.from(x.buffer, x.byteOffset, x.byteLength));
  writeFileSync(join(to, `${id}.mp3`), mp3);
  return { size: mp3.length, secs: x.length / RATE };
}
const ids: string[] = JSON.parse(readFileSync(join(root, 'src/lib/spoken.json'), 'utf8')), done: { size: number; secs: number }[] = [];
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < ids.length) done.push(await make(ids[next++])); }));
console.log(`${done.length} words, ${(done.reduce((n, d) => n + d.size, 0) / 1e6).toFixed(1)} MB, ${Math.round(done.reduce((n, d) => n + d.secs, 0) / 60)} minutes`);
