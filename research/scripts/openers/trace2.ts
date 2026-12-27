// What the display is told in Recite, on a machine that is so slow: node trace2.ts <wav16k f32> <s:a> <ms per pass>
import { readFileSync } from 'node:fs';
import { hear, RATE } from '../fix/lib.ts';
import { Rounds, type Verse } from '/rattil/src/lib/engine/rounds.ts';
import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts';
import * as Q from '/rattil/tests/quran.ts';
const [, , f, v, ms = '0'] = process.argv, [s, a] = v.split(':').map(Number), b = readFileSync(f), pcm = new Float32Array(b.buffer, b.byteOffset, b.length >> 2);
const slow = async (...x: any[]) => { const y = await (hear as any)(...x); return y; };
const list: Verse[] = [0, 1, 2].map((d) => ({ ws: Q.wordsAt(Q.at(s, a) + d), before: 0, opens: d === 0 })), r = new Rounds(list, 0, slow as any, DEFAULT_WAY, undefined, []);
let was = '', wait = 0;
for (let i = 0; i < pcm.length; i += 320) {
  r.push(pcm.subarray(i, i + 320)); wait -= 20;
  if (wait > 0 || !r.due()) continue;
  const x: any = await r.listen(), t = (i + 320) / RATE; wait = +ms;
  const line = `${x.k} w${x.live.word} pace ${x.live.pace.toFixed(2)} ` + x.live.holds.map((h: any) => `${h.rule.slice(0, 6)}${h.c}:${h.counts.toFixed(1)}${h.open ? '…' : ''}`).join(' ');
  if (line !== was) { was = line; console.log(t.toFixed(2), line); }
  if (x.over.length) { console.log('OVER'); break; }
}
