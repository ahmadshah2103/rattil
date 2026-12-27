// How far the borders between hums and vowels are off in spoiled sound, for many ways of finding them: node borders.ts <reciter…> → rows of numbers
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { hear, join, quiet, RATE } from '../fix/lib.ts';
import { trimmed } from '../fix/rounds.ts';
import { Session } from '/rattil/src/lib/engine/live.ts';
import { DEFAULT_WAY, read } from '/rattil/src/lib/tajweed/phonetize.ts';
import { timeBreath, levels } from '/rattil/src/lib/engine/measure.ts';
import { V } from '/rattil/src/lib/engine/align.ts';
import * as Q from '/rattil/tests/quran.ts';
const VS = (process.env.V ?? '2:1,3:1,7:1,29:1,30:1,31:1,68:1,36:1,26:1').split(',');
const filt = (x: Float32Array, f: string) => { const b = execFileSync('ffmpeg', ['-v','error','-f','f32le','-ar','16000','-ac','1','-i','-','-af',f,'-f','f32le','-ar','16000','-ac','1','-'], { input: Buffer.from(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength)), maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const noisy = (x: Float32Array, db: number) => { const e = Math.sqrt(x.reduce((p, q) => p + q * q, 0) / x.length) * 10 ** (-db / 20) * Math.sqrt(12); return x.map((q) => q + (rnd() - 0.5) * e); };
const WAYS: [string, (x: Float32Array) => Float32Array][] = [['clean', (x) => x], ['n12', (x) => noisy(x, 12)], ['n5', (x) => noisy(x, 5)], ['muff', (x) => noisy(filt(x, 'lowpass=f=1800,volume=0.08'), 25)], ['echo', (x) => noisy(filt(x, 'aecho=0.8:0.8:60|110|180:0.45|0.35|0.25,highpass=f=250'), 20)]];
const out: any[] = [];
for (const r of process.argv.slice(2)) for (const v of VS) { const [s, a] = v.split(':').map(Number); if (!existsSync(`/work/audio/${r}/${String(s).padStart(3,'0')}${String(a).padStart(3,'0')}.mp3`)) continue;
  let x = trimmed(r, v); if (x.length > 11 * RATE) x = x.slice(0, 11 * RATE);
  const ws = Q.wordsAt(Q.at(s, a)).slice(0, 1), R = read(ws, { open: true } as any), all = Q.wordsAt(Q.at(s, a)), full = read(all), n = full.words[0].p1;
  for (const [name, f] of WAYS) { const ses: any = new Session(all, hear, DEFAULT_WAY), pcm = join(quiet(0.3), f(x), quiet(0.8)); ses.push(pcm); await ses.listen(); await ses.finish();
    const post = ses.posterior(), ah = ses.ahead, t = timeBreath(post, levels(pcm), full.phones, 0, post.T); if (!t) continue;
    const T = Math.min(post.T, ah.to), kinds = Array.from({ length: T }, (_, i) => ah.kinds(i).map((z: number) => +z.toFixed(2)));
    out.push({ r: r.slice(0, 4), v, name, phones: full.phones.slice(0, n + 1).map((p: any) => [p.kind, p.s]), on: t.on.slice(0, n + 1), kinds, lp: Array.from({ length: T }, (_, i) => Array.from(post.lp.subarray(i * V, i * V + V) as Float32Array, (z) => +z.toFixed(2))) }); } }
writeFileSync(`/work/alm/bord-${process.argv[2].slice(0, 5)}.json`, JSON.stringify(out)); console.log(out.length);
