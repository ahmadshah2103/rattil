// Every piece of Arabic that the app can show, for scripts/fonts.py. `print`: on the pages of the mushaf. `text`: everywhere else, in the
// same hand and spelt the same way. `flow`: in the two other reading fonts, and as single letters. `book`: in the library and the course.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { headOf, mark, PAGES, printed, rowsOf, spellOf, spelt, written } from '../src/lib/print.ts';
import { basmalaOf, Q, setQuran, wordsOf } from '../src/lib/quran.ts';
import { save } from '../src/lib/store.ts';
import { signs } from '../src/lib/tajweed/text.ts';
import { allSyllables } from '../src/lib/voice.ts';

const root = join(import.meta.dirname, '..');
setQuran(JSON.parse(readFileSync(join(root, 'public/data/quran.json'), 'utf8')));
const flow = new Set<string>(), print = new Set<string>(), text = new Set<string>([' ']);
for (const s of Q.surahs) { flow.add(s.ar); text.add(s.ar); }
const each = (f: (edition: '1441' | '1405') => void) => { for (const edition of ['1441', '1405'] as const) { save({ edition }); f(edition); } };
if (process.argv[2] === 'lines') { // the words of every line of every page, for scripts/lines.py
  const out: Record<string, string[][][] | string[]> = { heads: Q.surahs.map((_, k) => headOf(k + 1)) };
  each((edition) => { out[edition] = Array.from({ length: PAGES }, (_, p) => rowsOf(p + 1).map((r) => (r.is === 'words' ? r.pieces.map(written) : []))); });
  writeFileSync(1, JSON.stringify(out));
  process.exit();
}
each(() => {
  for (let v = 0; v < Q.text.length; v++) { print.add(mark(v)); for (const w of wordsOf(v)) { const t = spellOf(w).join(''); text.add(t).add(t + signs(w)); flow.add(w.text); if (signs(w)) flow.add(signs(w)); } }
});
for (let s = 1; s <= 114; s++) for (const w of `${spelt(basmalaOf(s))} ${headOf(s)}`.split(' ')) if (w) text.add(w);
for (const x of ['\u06DE', '\u06E9']) text.add(x);
// what the source quotes
const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
for (const f of files(join(root, 'src'))) if (!f.endsWith('names.ts')) for (const m of readFileSync(f, 'utf8').matchAll(/[\u0621-\u06FF][\u0621-\u06FF]*/g)) if (/[\u0621-\u063A\u0641-\u064A\u0671]/.test(m[0])) { flow.add(m[0]); text.add(printed(m[0], '').join('')); }
// the syllables that the teacher says
for (const kind of ['short', 'long', 'glide', 'tanwin'] as const) for (const x of allSyllables(kind)) { flow.add(x.ar); text.add(printed(x.ar, '').join('')); }
// every letter in every form with every sign, so that nothing is left to chance
const LETTERS = 'ءأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىيٱ', SIGNS = ['\u064E', '\u064F', '\u0650', '\u0652', '\u064B', '\u064C', '\u064D', '\u0651\u064E', '\u0651\u064F', '\u0651\u0650', '\u0651\u064B', '\u0651\u064C', '\u0651\u064D', '\u0670', '\u064E\u0670', '\u0651\u064E\u0670'];
for (const l of LETTERS) for (const m of SIGNS) for (const [a, b] of [['', ''], ['ل', ''], ['', 'ل'], ['ل', 'ل'], ['ب', 'م']]) flow.add(a + l + m + b);

each(() => {
  for (let p = 1; p <= PAGES; p++) for (const r of rowsOf(p)) {
    if (r.is !== 'words') { print.add(r.text); for (const w of r.text.split(' ')) print.add(w); continue; }
    for (const p of r.pieces) print.add(written(p)).add(p.spell.join(''));
  }
});
const book = new Set<string>([' ', ...flow]), data = join(root, 'public');
const take = (x: unknown): void => {
  if (typeof x === 'string') { for (const w of x.split(/\s+/)) if (/[\u0600-\u08ff\ufb50-\ufeff]/.test(w)) book.add(w); }
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { take(k); take(v); }
};
for (const f of readdirSync(join(data, 'books'), { recursive: true, encoding: 'utf8' })) if (f.endsWith('.pack')) take(JSON.parse(gunzipSync(readFileSync(join(data, 'books', f))).toString()));
for (const f of ['books/index.json', 'data/arabic.json']) take(JSON.parse(readFileSync(join(data, f), 'utf8')));
process.stdout.write(JSON.stringify({ flow: [...flow], print: [...print], text: [...text], book: [...book] }));
