// Holds that teachers counted, and how long they are here: node qd.ts <part> <parts>
import { readFileSync, readdirSync } from 'node:fs';
import { hear, join, quiet, wav } from '../fix/lib.ts';
import { Session } from '/rattil/src/lib/engine/live.ts';
import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts';
import * as Q from '/rattil/tests/quran.ts';
const D = '/work/qdat/', L = JSON.parse(readFileSync(D + 'labels.json', 'utf8')), F = readdirSync(D + 'wav').sort(), [, , part, parts] = process.argv.map(Number);
const all = Q.wordsAt(Q.at(5, 109)), i0 = all.findIndex((w: any) => w.text.startsWith('قَالُوا')), ws = all.slice(i0);
if (!part) console.error(ws.map((w: any) => w.text).join(' '), F[0]);
for (let n = part; n < L.length; n += parts) { const ses = new Session(ws, hear, DEFAULT_WAY); ses.push(join(quiet(0.2), wav(D + 'wav/' + F[n]), quiet(0.6))); await ses.listen(); const r: any = await ses.finish(); if (!r) { console.log(JSON.stringify({ n, none: 1 })); continue; }
  console.log(JSON.stringify({ n, fit: +r.fit.toFixed(2), fits: r.words.map((w: any) => w.fit), u: r.pace, holds: r.words.flatMap((w: any) => w.holds.map((h: any) => [w.w, h.rule, +(h.t1 - h.t0).toFixed(3), +h.counts.toFixed(2), h.verdict])), L: { sep: L[n].separate_madd, arid: L[n].madd_aared_len, nn: L[n].noon_moshaddadah_len } })); }
