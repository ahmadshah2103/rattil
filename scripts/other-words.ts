// Collects the English words that exist and look like a word of one of the course's meanings: “heat” and “heart”. Whoever writes one of them did not
// make a slip of the pen. Needs a list of English words, one per line, such as Debian's package wamerican-small (SCOWL):
//   node scripts/other-words.ts /usr/share/dict/american-english-small > words.txt
// The result is `OTHERS` in src/lib/arabic/same.ts.
import { readFileSync } from 'node:fs';
import { A, setArabic, eachBy } from '../src/lib/arabic/word.ts';
import { setEnglish, setQuran } from '../src/lib/quran.ts';
import { englishWords } from '../tests/private.ts';
import { kindred, rights, roots, slipped, tokens } from '../src/lib/arabic/told.ts';

const load = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
setQuran(load('quran.json')); setArabic(load('arabic.json'));
const e = await englishWords(), g = e.words;
setEnglish(e);
const gloss = eachBy((v, w) => g[v].split('|')[w]);
const right = new Set<string>();
for (let k = 0; k < A.taught; k++) for (const p of rights(k, undefined, gloss)) for (const w of p.main) right.add(w);
const byLength = new Map<number, string[]>();
for (const w of right) byLength.set(w.length, [...(byLength.get(w.length) ?? []), w]);
const words = new Set(readFileSync(process.argv[2], 'utf8').split('\n').filter((w) => /^[a-z]{3,7}$/.test(w)).flatMap(tokens));
const near = [...words].filter((w) => !right.has(w) && [-2, -1, 0, 1, 2].some((d) => byLength.get(w.length + d)?.some((r) => slipped(w, r) && !kindred(w, r))));
// One form of each is enough.
const all = new Set(near);
console.log(near.filter((w) => ![...roots(w)].some((r) => r !== w && all.has(r))).sort().join(' '));
