// Openings with shorter holds, as ordinary people say them, after the basmala and before the next verse: node short.ts <reciter…>
import { execFileSync } from 'node:child_process';
import { hear, join, quiet, RATE } from '../fix/lib.ts';
import { run, trimmed } from '../fix/rounds.ts';
import { Session } from '/rattil/src/lib/engine/live.ts';
import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts';
import { counts } from '/rattil/src/lib/engine/measure.ts';
import { existsSync } from 'node:fs';
import * as Q from '/rattil/tests/quran.ts';
const V = (process.env.V ?? '2:1,3:1,7:1,10:1,36:1,40:1,20:1').split(',');
const stretch = (x: Float32Array, k: number) => { if (x.length < 800) return x; const b = execFileSync('ffmpeg', ['-v','error','-f','f32le','-ar','16000','-ac','1','-i','-','-af',`rubberband=tempo=${k}`,'-f','f32le','-ar','16000','-ac','1','-'], { input: Buffer.from(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength)), maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
/** The holds of the first word brought to so many counts. */
/** Seconds for so many counts, as the app counts. */
const secsFor = (kind: 'madd' | 'nasal', n: number, u: number) => { let a = 0, b = 6; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (counts(kind, m, u) < n) a = m; else b = m; } return a; };
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const noise = (n: number, k: number) => { seed = 7; return Float32Array.from({ length: n }, () => (rnd() - 0.5) * k); };
async function held(r: string, v: string, madd: number, hum: number, gap = 0) {
  const [s, a] = v.split(':').map(Number), ws = Q.wordsAt(Q.at(s, a)), x = join(quiet(0.3), trimmed(r, v), quiet(1)), ses = new Session(ws, hear, DEFAULT_WAY);
  ses.push(x); await ses.listen(); const res: any = await ses.finish(), u = res.pace, parts: Float32Array[] = []; let at = 0;
  for (const h of res.words[0].holds) { const long = h.rule === 'lazim', want = h.kind === 'nasal' ? hum : long ? madd : 0; if (!want) continue; const now = h.t1 - h.t0, to = secsFor(h.kind, want, u); const mid = Math.round((h.t0 + h.t1) / 2 * RATE); if (gap && h.kind === 'nasal') { parts.push(x.subarray(at, mid), quiet(gap)); at = mid; continue; } if (to >= now) continue;
    const i = Math.round((h.t0 + 0.04) * RATE), j = Math.round((h.t1 - 0.04) * RATE); if (i <= at || j <= i) continue; parts.push(x.subarray(at, i), stretch(x.slice(i, j), (now - 0.08) / Math.max(0.03, to - 0.08))); at = j; }
  parts.push(x.subarray(at, x.length - RATE)); return { x: join(...parts), u, was: res.words[0].holds.map((h: any) => `${h.rule}${h.counts.toFixed(1)}`).join() };
}
const WAYS: [string, number, number, number][] = process.env.WAYS ? JSON.parse(process.env.WAYS) : [['six and two', 6, 2, 0], ['four and a half', 4.5, 1.6, 0], ['four', 4, 1.3, 0], ['pause .15', 6, 2, 0.15], ['pause .35', 5, 2, 0.35], ['pause .6', 5, 2, 0.6]];
const db = +(process.env.NOISE ?? 0), F = process.env.FILT;
const filt = (x: Float32Array, f: string) => { const b = execFileSync('ffmpeg', ['-v','error','-f','f32le','-ar','16000','-ac','1','-i','-','-af',f,'-f','f32le','-ar','16000','-ac','1','-'], { input: Buffer.from(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength)), maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
for (const r of process.argv.slice(2)) for (const v of V) { let head = '';
  for (const [name, m, h, gap] of WAYS) {
    const { x, u, was } = await held(r, v, m, h, gap), lines: string[] = []; if (!head) console.log(head = `${r.split('_')[0]} ${v} pace ${u.toFixed(2)} was ${was}`);
    const nx = v === '2:1' ? trimmed(r, '2:2') : quiet(0.1), raw = join(quiet(0.5), trimmed(r, '1:1'), quiet(0.5), x, quiet(0.35), nx, quiet(2)), pcm = F ? filt(raw, F) : raw; if (db) { const e = Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length) * 10 ** (-db / 20) * Math.sqrt(12); noise(pcm.length, e).forEach((n, i) => { pcm[i] += n; }); }
    await run(pcm, v, { log: (l) => lines.push(l.trim()), count: 3 });
    const over = lines.filter((l) => / over /.test(l)).map((l) => l.replace(/^\S+\s+over /, '')).filter((l) => l.startsWith(v + ' '));
    console.log(`   ${name.padEnd(16)} → ${over.join(' || ') || 'NOTHING ' + lines.filter((l) => /over|→/.test(l)).join(' ; ').slice(0, 160)}`);
  } }
