// The teacher's voice for letters, syllables and first words: node scripts/build-voice.ts <sources>
// Writes public/voice/. Needs ffmpeg.
//
// <sources> holds the sound files of two books for beginners by Qamar Apps, Auckland, recited by Mufti Mohammed Ghiyas Mohiuddin, in
// one folder each: nooraniarab (Al Qaida Al Nooraniya) and ahsanulqawaid (Ahsanul Qawaid), with the names they have in the app of the
// book: …/book/Audio/default/02003.mp3. Licence: CC BY-SA 4.0, https://qamarapps.com/license
//
// In the books a letter is spelt first and then said. voice.tsv says from when to when each sound is heard on its own. A word stands
// under its place in the Quran, surah-verse-word, and is shown as it is written there.
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [src] = process.argv.slice(2), root = join(import.meta.dirname, '..'), to = join(root, 'public/voice');
if (!src) throw new Error('node scripts/build-voice.ts <sources>');
const RATE = 22050;
/** How loud the voice is, in decibels: like the reciters. And how loud a single peak may get. */
const LOUD = -18, PEAK = -1;
/** Seconds in which a sound swells and dies away, and of silence at both ends. */
const RISE = 0.012, FALL = 0.08, QUIET = 0.03;

const ffmpeg = (args: string[], input?: Buffer): Promise<Buffer> => new Promise((ok, no) => {
  const p = execFile('ffmpeg', ['-v', 'error', ...args], { encoding: 'buffer', maxBuffer: 1 << 28 }, (e, out) => (e ? no(e) : ok(out)));
  if (input) p.stdin!.end(input);
});
const files = new Map<string, string>();
for (const book of ['nooraniarab', 'ahsanulqawaid']) for (const f of readdirSync(join(src, book), { recursive: true, encoding: 'utf8' })) { const m = /(\d{5})\.mp3$/.exec(f); if (m) files.set(`${book}/${m[1]}`, join(src, book, f)); }

/** How loud the voice is where there is any. */
function level(x: Float32Array): number {
  const n = Math.round(RATE * 0.02), p: number[] = [];
  for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let k = i; k < i + n; k++) s += x[k] * x[k]; p.push(s / n); }
  const top = [...p].sort((a, b) => a - b)[Math.floor(p.length * 0.98)], on = p.filter((v) => v > top * 10 ** -2.5);
  return 10 * Math.log10(on.reduce((a, b) => a + b, 0) / on.length);
}
async function make([id, book, file, from, till]: string[]) {
  const path = files.get(`${book}/${file}`);
  if (!path) throw new Error(`${book}/${file} is missing`);
  const raw = await ffmpeg(['-i', path, '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', '-']), all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const x = all.slice(Math.round(+from * RATE), Math.round(+till * RATE)), rise = Math.round(RISE * RATE), fall = Math.min(Math.round(FALL * RATE), Math.floor(x.length / 3));
  for (let i = 0; i < rise; i++) x[i] *= i / rise;
  for (let i = 0; i < fall; i++) x[x.length - 1 - i] *= Math.sin((i / fall) * (Math.PI / 2)) ** 2;
  const loud = 10 ** ((LOUD - level(x)) / 20), top = x.reduce((a, b) => Math.max(a, Math.abs(b)), 0), gain = Math.min(loud, 10 ** (PEAK / 20) / top), pad = Math.round(QUIET * RATE);
  const y = new Float32Array(x.length + 2 * pad);
  for (let i = 0; i < x.length; i++) y[pad + i] = x[i] * gain;
  const mp3 = await ffmpeg(['-f', 'f32le', '-ac', '1', '-ar', `${RATE}`, '-i', '-', '-c:a', 'libmp3lame', '-b:a', '40k', '-map_metadata', '-1', '-id3v2_version', '0', '-fflags', '+bitexact', '-f', 'mp3', '-'], Buffer.from(y.buffer));
  writeFileSync(join(to, `${id}.mp3`), mp3);
  return { size: mp3.length, quiet: gain < loud * 0.9 ? id : '' };
}
const rows = readFileSync(join(root, 'scripts/voice.tsv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t')), done: { size: number; quiet: string }[] = [];
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < rows.length) done.push(await make(rows[next++])); }));
const quiet = done.map((d) => d.quiet).filter(Boolean);
console.log(`${done.length} sounds, ${(done.reduce((a, d) => a + d.size, 0) / 1e6).toFixed(1)} MB${quiet.length ? `; softer than the others, or a peak would crack: ${quiet.join(' ')}` : ''}`);
