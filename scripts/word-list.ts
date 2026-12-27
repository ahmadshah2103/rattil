// Which words the Arabic course may play one by one, told apart by how they sound on their own. From them the recordings in
// src/lib/spoken.json were chosen.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setQuran, VERSES, wordsOf } from '../src/lib/quran.ts';
import { A, lemOf, setArabic } from '../src/lib/arabic/word.ts';
import { PRAYER, ROUNDS } from '../src/lib/arabic/course.ts';
import { exampleOf, unitsOf } from '../src/lib/arabic/passage.ts';
import { ruleOf } from '../src/lib/arabic/rules.ts';
import { words } from '../src/lib/tajweed/text.ts';
import { alone } from '../src/lib/spoken.ts';

const root = join(import.meta.dirname, '..'), data = (n: string) => JSON.parse(readFileSync(join(root, `public/data/${n}.json`), 'utf8'));
export interface Wanted { say: string; /** Where the word stands, the first places. */ at: [v: number, w: number][]; /** The course itself shows it. */ must: boolean }
/** All words of the course, and then the most frequent forms of the words it teaches, `many` in all. */
export function wanted(many: number): Wanted[] {
  setQuran(data('quran')); setArabic(data('arabic'));
  const all = new Map<string, Wanted & { n: number; taught: boolean }>(), gloss = () => '';
  for (let v = 0; v < VERSES; v++) wordsOf(v).forEach((x, w) => {
    const say = alone(x), it = all.get(say) ?? { say, at: [], must: false, n: 0, taught: false };
    if (it.at.length < 12) it.at.push([v, w]);
    it.n++; it.taught ||= lemOf(v)[w].some((k) => k < A.taught);
    all.set(say, it);
  });
  const need = (v: number, w: number) => { all.get(alone(wordsOf(v)[w]))!.must = true; };
  for (const id of ROUNDS.flatMap((r) => r.steps)) {
    for (const u of unitsOf(id, gloss)) for (const x of u.items) if (x.v >= 0) need(x.v, x.w);
    const r = ruleOf(id);
    for (const p of r ? [...r.show, ...r.bank.slice(0, 40)] : []) for (let w = p.a; w <= p.b; w++) need(p.v, w);
  }
  for (let k = A.alone; k < A.taught; k++) for (const x of exampleOf(k, gloss).items) need(x.v, x.w);
  for (const p of Object.values(PRAYER)) for (const l of p.lines) for (const x of words(l.ar)) { const it = all.get(alone(x)); if (it) it.must = true; }
  const list = [...all.values()], must = list.filter((x) => x.must), more = list.filter((x) => !x.must && x.taught).sort((a, b) => b.n - a.n);
  return [...must, ...more.slice(0, Math.max(0, many - must.length))].map(({ say, at, must }) => ({ say, at, must }));
}
