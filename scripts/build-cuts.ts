// Where long verses are cut into the parts in which they are recited: node scripts/build-cuts.ts
// The signs for stopping in both prints say where it is good, and the timings of eleven reciters where they do. Among all ways to cut a
// verse the best one is taken: parts of about a breath, each a phrase of its own. build-data.ts runs this after everything else.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { splitBasmala, words, type Word } from '../src/lib/tajweed/text.ts';

const at = (p: string) => new URL(`../public/data/${p}`, import.meta.url);
const Q = JSON.parse(readFileSync(at('quran.json'), 'utf8')) as { surahs: { ayahs: number }[]; text: string[]; prints: Record<string, { signs: [number, number, string][] }>; cuts?: number[][] };
/** Verses of up to so many words stay whole. */
const WHOLE = 14, MOST = 24;

/** After which words a reciter pauses: there is quiet, or they go back. */
function pauses(file: string): number[][] {
  const b = readFileSync(at(`timing/${file}`)), all: number[][] = [];
  let p = 0;
  const u = () => { let n = 0, k = 1, c: number; do { c = b[p++]; n += (c & 127) * k; k *= 128; } while (c > 127); return n; };
  const z = () => { const n = u(); return n % 2 ? -(n + 1) / 2 : n / 2; };
  while (p < b.length) {
    const n = u(), out = new Set<number>();
    let w = 0, t = 0;
    for (let i = 0; i < n; i++) {
      const a = w + z(), c = a + u(), s = t + z(), e = s + u();
      if (i && (s - t > 30 || a < w)) out.add(w - 1);
      w = c; t = e;
    }
    all.push([...out]);
  }
  return all;
}
const reciters = readdirSync(at('timing')).filter((f) => f.endsWith('.bin')).map(pauses);

/** The letters alone. */
const bare = (t: string) => t.normalize('NFC').replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF]/g, '').replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي');
/** Words that belong to the next one. */
const BINDS = new Set(`او ام لا ما من عن في الي علي ان انما الا ثم لم لن قد هل بل لو اذا اذ حتي كما لما يا ولا وما فلا فما ومن وان فان كل بين عند غير ذلك هذا هذه الذين الذي التي الاتي قال قالوا يقول لكن ولكن مع بعد قبل واذا واذ فاذا
  هو هم كان كانوا سوف ليس مثل بما مما فيما وهو وهم الله انا ومما وفي وعلي والي والذين قل وقال نبذ`.split(/\s+/));
/** With these a phrase begins, also where there is no sign. */
const OPENS = new Set('ان انا انه انهم ثم الا او حتي الي بعد من بل كما كان لما لو اذ اذا الذين الذي'.split(' ')), JOINS = /^(وَ|فَ|يَـٰ|لِ)/, NOUNS = new Set(['فريق', 'فوق', 'فتنه', 'فضل', 'وجه', 'واحد', 'واحده', 'ولد', 'وصيه']);
/** What a part costs that has so many words. */
const long = (n: number) => (n < 3 ? 7 : n < 5 ? [3, 1.4][n - 3] : n <= 11 ? 0.3 : n <= 18 ? [0.6, 1.1, 1.8, 2.7, 3.8, 5.2, 7][n - 12] : 7 + 3.5 * (n - 18));
/** What it costs to stop after word `k`. */
function stop(ws: Word[], k: number, votes: number[], other?: string): number {
  if (k === ws.length - 1) return 0;
  const p = ws[k].pause, v = votes[k], next = ws[k + 1].text;
  if (/\u06D9/.test(p + (other ?? ''))) return 30; // no stop, says either print
  if (/[\u06D7\u06D8]/.test(p)) return 1 - 0.12 * v;
  if (/\u06DA/.test(p)) return 1.2 - 0.12 * v;
  if (/\u06D6/.test(p)) return 2 - 0.15 * v;
  if (/\u06DB/.test(p)) return 2.6 - 0.15 * v;
  const opens = (JOINS.test(next) && !NOUNS.has(bare(next))) || OPENS.has(bare(next));
  return Math.max(2.4, opens ? 8.5 - 1.6 * v : 15 - 2.6 * v) + (BINDS.has(bare(ws[k].text)) ? 6 : 0);
}

const theirs = new Map(Q.prints['1441'].signs.map(([v, w, t]) => [`${v}.${w}`, t])), cuts: number[][] = [];
let i = 0;
Q.surahs.forEach((s, su) => {
  for (let a = 1; a <= s.ayahs; a++, i++) {
    const ws = words(splitBasmala(su + 1, a, Q.text[i]).text), n = ws.length;
    if (n <= WHOLE) continue;
    const first = ws.map((w) => w.pause), votes = new Array<number>(n).fill(0);
    ws.forEach((w, k) => { w.pause = theirs.get(`${i}.${k}`) ?? w.pause; });
    for (const r of reciters) for (const w of r[i]) if (w < n) votes[w]++;
    const best = new Array<number>(n + 1).fill(Infinity), from = new Array<number>(n + 1).fill(0);
    best[0] = 0;
    for (let b = 1; b <= n; b++) for (let x = Math.max(0, b - MOST); x < b; x++) {
      const c = best[x] + long(b - x) + stop(ws, b - 1, votes, first[b - 1]);
      if (c < best[b]) { best[b] = c; from[b] = x; }
    }
    const ends: number[] = [];
    for (let b = from[n]; b > 0; b = from[b]) ends.unshift(b - 1);
    if (ends.length) cuts.push([i, ...ends]);
  }
});
Q.cuts = cuts;
writeFileSync(at('quran.json'), JSON.stringify(Q));
console.log(`${cuts.length} verses in ${cuts.reduce((n, c) => n + c.length, 0)} parts`);
