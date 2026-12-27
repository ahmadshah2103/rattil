// The sections of the Quran, as the app brings them. Usage: node scripts/build-sections.ts <unwan.json>, which is data/unwan.json of
// https://github.com/ashamsITQAN/unwan. The app looks for later versions by itself (src/lib/sections.ts), so this is only a start.
import { readFileSync, writeFileSync } from 'node:fs';
import { sectionsIn } from '../src/lib/sections.ts';

const read = (f: string | URL) => JSON.parse(readFileSync(f, 'utf8')) as unknown;
const { surahs } = read(new URL('../public/data/quran.json', import.meta.url)) as { surahs: { ayahs: number }[] };
const x = sectionsIn(read(process.argv[2]), surahs.map((s) => s.ayahs));
if (!x) throw new Error('these are no sections');
writeFileSync(new URL('../src/lib/sections.json', import.meta.url), JSON.stringify(x) + '\n');
console.log('version', x.version, 'sections', x.starts.flat().length);
