// What stands on each line of our own pages, for the scripts that look for it on those of the print.
import { readFileSync, writeFileSync } from 'node:fs';
import { save } from '../../src/lib/store.ts';
import { PAGES, rowsOf, written } from '../../src/lib/print.ts';
import { place, setQuran } from '../../src/lib/quran.ts';
setQuran(JSON.parse(readFileSync(new URL('../../public/data/quran.json', import.meta.url), 'utf8')));
save({ edition: '1441' });
const at: { page: number; from: number; to: number; text: string }[] = [];
const sheet: any[] = [];
for (let p = 1; p <= PAGES; p++) {
  const rows = rowsOf(p);
  sheet.push(rows.map((r) => r.is === 'words' ? { middle: r.middle, p: r.pieces.map((x) => [x.v, x.w, written(x)]) } : { is: r.is, text: r.text, surah: r.surah }));
  rows.forEach((r, l) => { if (r.is === 'words') for (const x of r.pieces) { const a = at[x.v] ??= { page: p, from: l + 1, to: l + 1, text: '' }; if (a.page !== p) console.log('verse on two pages', place(x.v)); a.to = l + 1; if (x.w >= 0) a.text += (a.text ? ' ' : '') + written(x); } });
}
writeFileSync(`${process.env.PLATES}/work/lines.json`, JSON.stringify({ at, sheet }));
