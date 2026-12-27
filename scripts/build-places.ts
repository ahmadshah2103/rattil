// The cities of the world for the prayer times: name, country, where they are and which clock they keep. Run once; the result is committed.
// Usage: node scripts/build-places.ts <folder with the downloaded sources> <public/data>
// Sources: cities5000.txt, alternateNamesV2.txt, countryInfo.txt and admin1CodesASCII.txt from https://download.geonames.org/export/dump/
// (GeoNames, CC BY 4.0, the first two unzipped).
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { plain } from '../src/lib/prayer/places.ts';

const [src, out] = process.argv.slice(2);
const rows = (f: string) => readFileSync(join(src, f), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'));

/** Languages that are asked for in larger cities everywhere, next to the ones of the country. */
const WIDE = ['ar', 'en', 'ur', 'fa', 'tr', 'id', 'bn', 'de', 'fr', 'es', 'ru'], LARGE = 300_000, MIDDLE = 40_000, EACH = 2;
/** As they are called in this app. */
const ours = (t: string) => t.replace('Mecca', 'Makkah').replace('Medina', 'Madinah');
/** Another name in Latin letters, that the source has only in Arabic ones. */
const MORE: Record<string, string> = { Jerusalem: 'Al-Quds', Hebron: 'Al-Khalil' };
const spoken = new Map(rows('countryInfo.txt').map((r) => [r[0], r[15].split(',').map((x) => x.split('-')[0])]));
const regionOf = new Map(rows('admin1CodesASCII.txt').map((r) => [r[0], r[0].startsWith('SA.') ? ours(r[1]) : r[1]]));

interface Row { id: string; name: string; also: Map<string, string>; cc: string; region: string; lat: number; lon: number; tz: string; people: number }
// Parts of cities, and places that are no longer there, are left out.
const places = new Map(rows('cities5000.txt').filter((r) => !['PPLX', 'PPLH', 'PPLQ', 'PPLW'].includes(r[7])).map((r): [string, Row] => {
  const name = (r[8] === 'SA' ? ours(r[1]) : r[1]).replace(/[‘’]/g, 'ʿ'), other = MORE[name] ?? r[1];
  return [r[0], { id: r[0], name, also: new Map(plain(other) === plain(name) ? [] : [[plain(other), other]]), cc: r[8], region: regionOf.get(`${r[8]}.${r[10]}`) ?? '', lat: +r[4], lon: +r[5], tz: r[17], people: +r[14] }];
}));

const names = new Map<string, { lang: string; name: string; first: boolean }[]>();
for await (const line of createInterface({ input: createReadStream(join(src, 'alternateNamesV2.txt')) })) {
  const [, id, lang, name, preferred, , slang, old] = line.split('\t'), p = places.get(id);
  if (!p || slang === '1' || old === '1' || !/^[a-z]{2,3}$/.test(lang) || /[|;,]/.test(name)) continue;
  const own = spoken.get(p.cc)?.slice(0, 4).includes(lang);
  if (own || (lang === 'ar' && p.people >= MIDDLE) || (p.people >= LARGE && WIDE.includes(lang))) names.set(id, [...(names.get(id) ?? []), { lang, name, first: preferred === '1' }]);
}
for (const [id, list] of names) {
  const p = places.get(id)!, langs = [...(spoken.get(p.cc) ?? []), ...WIDE], rank = (x: (typeof list)[number]) => langs.indexOf(x.lang) * 2 + (x.first ? 0 : 1);
  const taken: Record<string, number> = {};
  for (const x of list.sort((a, b) => rank(a) - rank(b))) {
    const k = plain(x.name);
    if (k && k !== plain(p.name) && !p.also.has(k) && (taken[x.lang] ?? 0) < EACH) { taken[x.lang] = (taken[x.lang] ?? 0) + 1; p.also.set(k, x.name); }
  }
}

const sorted = [...places.values()].sort((a, b) => b.people - a.people || a.name.localeCompare(b.name));
const table = (f: (r: Row) => string) => { const all = [...new Set(sorted.map(f))]; const at = new Map(all.map((x, i) => [x, i])); return { all, of: (r: Row) => at.get(f(r))! }; };
const zones = table((r) => r.tz), regions = table((r) => (plain(r.region).includes(plain(r.name)) ? '' : r.region));
const file = JSON.stringify({
  zones: zones.all, regions: regions.all,
  names: sorted.map((r) => [r.name, ...r.also.values()].join('|')).join('\n'),
  facts: sorted.map((r) => [r.cc, regions.of(r), r.lat.toFixed(2), r.lon.toFixed(2), zones.of(r)].join(' ')).join('\n'),
});
writeFileSync(join(out, 'places.json'), file);
console.log(sorted.length, 'places,', zones.all.length, 'time zones,', (file.length / 1e6).toFixed(2), 'M chars');
