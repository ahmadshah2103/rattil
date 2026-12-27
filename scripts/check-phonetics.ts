// Compares our phonetizer with quran-transcript over the Quran: every verse in connected reading, and a stop at every word.
// Usage: node scripts/check-phonetics.ts <tanzil-uthmani.txt> <oracle.json...> [--show N]
import { readFileSync } from 'node:fs';
import { words, splitBasmala } from '../src/lib/tajweed/text.ts';
import { read, script } from '../src/lib/tajweed/phonetize.ts';

const args = process.argv.slice(2);
const show = Number(args[args.indexOf('--show') + 1] || 20) || 20;
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--show');
const text = new Map<string, string>();
for (const l of readFileSync(files[0], 'utf8').split('\n')) {
  const m = /^(\d+)\|(\d+)\|(.*)$/.exec(l.trim());
  if (m) text.set(`${m[1]}:${m[2]}`, splitBasmala(+m[1], +m[2], m[3]).text);
}
// Places where the reference is wrong, looked up one by one:
// a tanwin with an iqlab sign on a taa marbuta still stops as "h" (رَحْمَةًۢ → raḥmah), 36:52 has a sakt,
// and لَمُحْىِ gets its yaa back at a stop, as يُحْىِ does.
const known = (s: string, a: string, w: string) => w.endsWith('ةًۢ') || w === 'لَمُحْىِ' || (s === '36' && a === '52');
let excused = 0;
let full = 0, fullOk = 0, stop = 0, stopOk = 0, wc = 0;
const bad: string[] = [];
const kinds = new Map<string, number>();
for (const f of files.slice(1)) {
  const R = JSON.parse(readFileSync(f, 'utf8'));
  for (const s of Object.keys(R)) for (const a of Object.keys(R[s])) {
    const o = R[s][a], ws = words(text.get(`${s}:${a}`)!);
    if (ws.length !== o.n) { wc++; if (wc < 8) bad.push(`WORDS ${s}:${a} ours ${ws.length} ref ${o.n}  ${ws.map((w) => w.text).join('·')}  <>  ${o.u.join('·')}`); }
    const mine = script(read(ws)), ref = o.full.replaceAll(' ', '');
    full++;
    if (mine === ref) fullOk++;
    else if (known(s, a, '')) excused++;
    else bad.push(`FULL ${s}:${a}\n   ${ws.map((w) => w.text).join(' ')}\n   ours ${mine}\n   ref  ${ref}`);
    if (ws.length === o.n) o.stop.forEach((r: string, k: number) => {
      stop++;
      const from = Math.max(0, k - 1);
      const m = script(read(ws, { breaths: [[from, k]] })), rf = r.replaceAll(' ', '');
      if (m === rf) stopOk++;
      else if (known(s, a, ws[k].text)) excused++;
      else {
        const key = `${ws.slice(from, k + 1).map((w) => w.text).join(' ')}  ours ${m}  ref ${rf}`;
        kinds.set(key, (kinds.get(key) ?? 0) + 1);
      }
    });
  }
}
console.log(bad.slice(0, show).join('\n'));
[...kinds].sort((x, y) => y[1] - x[1]).slice(0, show).forEach(([k, n]) => console.log(`STOP ×${n}  ${k}`));
console.log(`connected ${fullOk}/${full} (${(100 * fullOk / full).toFixed(2)}%)   stops ${stopOk}/${stop} (${(100 * stopOk / stop).toFixed(2)}%)   word-count differences ${wc}   reference known to be wrong ${excused}`);
if (fullOk + stopOk + excused < full + stop || wc) process.exitCode = 1;
