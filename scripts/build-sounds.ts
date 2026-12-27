// Works out the sounds of every verse, for finding a verse by its sound. Run it again after a change in src/lib/tajweed.
// Usage: node scripts/build-sounds.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { pack } from '../src/lib/engine/find.ts';
import { splitBasmala, words } from '../src/lib/tajweed/text.ts';

const data = new URL('../public/data/', import.meta.url);
const q = JSON.parse(readFileSync(new URL('quran.json', data), 'utf8')) as { surahs: { ayahs: number }[]; text: string[] };
export const verses = q.surahs.flatMap((s, i) => Array.from({ length: s.ayahs }, (_, a) => [i + 1, a + 1] as const)).map(([s, a], i) => words(splitBasmala(s, a, q.text[i]).text));
if (process.argv[1] === import.meta.filename) {
  const b = pack(verses);
  writeFileSync(new URL('sounds.bin', data), b);
  console.log('sounds.bin', (b.length / 1e6).toFixed(2), 'MB');
}
