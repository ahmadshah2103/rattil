// The cities of the world, to choose where the prayer times are for (`scripts/build-places.ts`).
import type { City } from '../store.ts';

/** Letters that are another letter with something on them, although Unicode does not say so. */
const LIKE: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th', ə: 'a', ک: 'ك', ی: 'ي', ى: 'ي', ہ: 'ه', ۃ: 'ه', ة: 'ه' };
/** A name as it is looked for: small letters without anything on them. */
export const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[øłđðıßæœþəکیىہۃة]/g, (c) => LIKE[c]).replace(/[ʿʾʻʼ'’‘`´ـ]/g, '').replace(/[-‐–]/g, ' ');

export interface Place extends City { region: string; cc: string; tz: string }
interface Places { zones: string[]; regions: string[]; names: string[]; facts: string[]; keys: string[] | null; lat: Float32Array | null; lon: Float32Array | null }
let all: Places | null = null, coming: Promise<Places> | null = null;
export function setPlaces(x: { zones: string[]; regions: string[]; names: string; facts: string }): Places {
  return all = { zones: x.zones, regions: x.regions, names: x.names.split('\n'), facts: x.facts.split('\n'), keys: null, lat: null, lon: null };
}
export const loadPlaces = () => coming ??= fetch(new URL('data/places.json', document.baseURI)).then(async (r) => setPlaces(await r.json())).catch((e) => { coming = null; throw e; });
const here = () => { if (!all) throw new Error('The cities are not loaded yet.'); return all; };

/** Number `i` of the list, which begins with the largest cities. */
export function placeAt(i: number): Place {
  const p = here(), [cc, region, lat, lon, zone] = p.facts[i].split(' ');
  return { name: p.names[i].split('|')[0], region: p.regions[+region], cc, lat: +lat, lon: +lon, tz: p.zones[+zone] };
}

/** Time zones under an older name, as some devices still call them, and under the one that is used here. */
const RENAMED: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Dacca': 'Asia/Dhaka', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Europe/Kiev': 'Europe/Kyiv', 'America/Godthab': 'America/Nuuk',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'Africa/Asmera': 'Africa/Asmara', 'Atlantic/Faeroe': 'Atlantic/Faroe', 'Asia/Ulan_Bator': 'Asia/Ulaanbaatar', 'Asia/Macao': 'Asia/Macau',
};
export const deviceZone = () => { const z = new Intl.DateTimeFormat().resolvedOptions().timeZone; return RENAMED[z] ?? z; };
/** The name under which this device knows a time zone. */
export function zoneHere(tz: string): string | undefined {
  for (const z of [tz, ...Object.keys(RENAMED).filter((k) => RENAMED[k] === tz)]) try { new Intl.DateTimeFormat('en', { timeZone: z }); return z; } catch { /* not under this one */ }
}

/** The largest cities that keep this time, most of all the one that gave the time zone its name. */
export function citiesIn(zone: string, most: number): Place[] {
  const p = here(), z = p.zones.indexOf(zone), found: Place[] = [], own = plain(zone.split('/').at(-1)!.replace(/_/g, ' '));
  if (z >= 0) for (let i = 0, end = ` ${z}`; i < p.facts.length && found.length < most; i++) if (p.facts[i].endsWith(end)) found.push(placeAt(i));
  return found.sort((a, b) => +(plain(b.name) === own) - +(plain(a.name) === own));
}

/** The places whose name begins like that, or a word of it. The whole name comes first, then the time zone of this device, then the larger ones. */
export function findPlaces(q: string, most: number, zone = ''): Place[] {
  const p = here(), want = plain(q).trim().replace(/\s+/g, ' '), z = ` ${p.zones.indexOf(zone)}`;
  if (!want) return [];
  p.keys ??= plain(p.names.join('\n')).split('\n');
  const found: [rank: number, i: number][] = [];
  for (let i = 0; i < p.keys.length; i++) {
    const k = p.keys[i], at = k.indexOf(want);
    if (at < 0) continue;
    let rank = 9;
    for (let j = at; j >= 0; j = k.indexOf(want, j + 1)) {
      const before = j === 0 || k[j - 1] === '|', after = k[j + want.length], whole = after === undefined || after === '|';
      if (before) rank = Math.min(rank, whole ? 0 : j ? 2 : 1); else if (k[j - 1] === ' ') rank = Math.min(rank, 3);
    }
    if (rank < 9) found.push([rank * 2 + (p.facts[i].endsWith(z) ? 0 : 1), i]);
  }
  return found.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, most).map(([, i]) => placeAt(i));
}

/** The nearest city in the list. One that keeps the time of this device is preferred: just behind a border, other times are used. */
export function nearest(lat: number, lon: number, zone = ''): Place {
  const p = here(), n = p.facts.length, z = ` ${p.zones.indexOf(zone)}`;
  if (!p.lat || !p.lon) { p.lat = new Float32Array(n); p.lon = new Float32Array(n); p.facts.forEach((f, i) => { const x = f.split(' '); p.lat![i] = +x[2]; p.lon![i] = +x[3]; }); }
  const east = Math.cos((lat * Math.PI) / 180), far = (i: number) => (p.lat![i] - lat) ** 2 + ((((p.lon![i] - lon + 540) % 360) - 180) * east) ** 2;
  let any = 0, same = -1;
  for (let i = 0; i < n; i++) { const d = far(i); if (d < far(any)) any = i; if (p.facts[i].endsWith(z) && (same < 0 || d < far(same))) same = i; }
  // About a hundred kilometres.
  return placeAt(same >= 0 && far(same) < 1 ? same : any);
}
