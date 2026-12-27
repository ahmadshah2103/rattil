// Openings by several reciters through the listening that goes on, as in Recite: node run.ts <out> <reciter…>   env TEMPO, FILT
import { execFileSync } from 'node:child_process';
import { hear, join, quiet, RATE } from '../fix/lib.ts';
import { run, trimmed } from '../fix/rounds.ts';
const A = '/work/audio/', V = [[2,1],[3,1],[7,1],[10,1],[12,1],[13,1],[15,1],[19,1],[20,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[36,1],[38,1],[40,1],[41,1],[42,1],[42,2],[50,1],[68,1]];
const filt = (x: Float32Array, f: string) => { const b = execFileSync('ffmpeg', ['-v','error','-f','f32le','-ar','16000','-ac','1','-i','-','-af',f,'-f','f32le','-ar','16000','-ac','1','-'], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
import { existsSync } from 'node:fs';
for (const r of process.argv.slice(2)) for (const [s, a] of V) {
  const f = `${A}${r}/${String(s).padStart(3,'0')}${String(a).padStart(3,'0')}.mp3`; if (!existsSync(f)) continue;
  let x = trimmed(r, `${s}:${a}`); if (process.env.FILT) x = filt(x, process.env.FILT);
  const lines: string[] = [];
  const { out } = await run(join(quiet(0.6), x, quiet(2.5)), `${s}:${a}`, { log: (l) => lines.push(l.trim()), count: 3 });
  const over = lines.filter((l) => / over /.test(l));
  console.log(`${r.split('_')[0]} ${s}:${a} ${(x.length / RATE).toFixed(1)}s | ${over.map((l) => l.replace(/^\S+\s+over /, '')).join(' || ') || 'NOTHING'}`);
}
