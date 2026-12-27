// The times of this app next to those that the authorities publish themselves: see prayer-times.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { due, qibla, tableOf, tablesAt, timesFor } from '../src/lib/prayer.ts';
import { astray } from '../src/lib/prayer/north.ts';
import { citiesIn, findPlaces, nearest, placeAt, setPlaces } from '../src/lib/prayer/places.ts';
import { zoned } from '../src/lib/prayer/times.ts';
import type { City } from '../src/lib/store.ts';

interface Published { place: string; cc: string; lat: number; lon: number; tz: string; table?: string; asr?: 'hanafi'; days: Record<string, string> }
const read = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const usual = { table: '', asr: '', tune: {} } as const;

/** Tables that change in steps or are not known well enough, and one mosque with an isha of its own. For all the others two minutes is the most. */
const WITHIN: Record<string, number> = { 'Dushanbe': 20, 'Kosovo (takvim reference)': 7, 'Hong Kong': 4, 'Karachi': 3, 'Constantine': 4, 'Toronto': 9 };
test('the times are those that are published', () => {
  const all: number[] = [];
  for (const p of read('prayer-times.json') as Published[]) for (const [day, list] of Object.entries(p.days)) {
    const ours = timesFor({ name: p.place, ...p }, day, { ...usual, table: p.table ?? '', asr: p.asr ?? '' });
    list.split(' ').forEach((hhmm, i) => {
      if (hhmm === '-') return;
      let by = (zoned(day, hhmm, p.tz) - +ours[i].at) / 60_000;
      if (Math.abs(by) > 1080) by -= Math.sign(by) * 1440; // after midnight
      all.push(Math.abs(by));
      assert.ok(Math.abs(by) <= (WITHIN[p.place] ?? 2), `${p.place}, ${day}, ${ours[i].name}: published ${hhmm}, ours is ${-by} minutes later`);
    });
  }
  const share = (most: number) => all.filter((x) => x <= most).length / all.length;
  assert.ok(all.length > 1800 && share(0) > 0.77 && share(1) > 0.96, `${all.length} times, ${share(0)} equal, ${share(1)} within a minute`);
});

const at = (name: string, cc: string | undefined, lat: number, lon: number, tz: string): City => ({ name, cc, lat, lon, tz });
test('every place has the table that is usual there, and others to choose from', () => {
  for (const [c, by] of [
    [at('Karachi', 'PK', 24.86, 67, 'Asia/Karachi'), 'University of Karachi'], [at('London', 'GB', 51.51, -0.13, 'Europe/London'), 'London Unified Timetable'], [at('Leeds', 'GB', 53.8, -1.55, 'Europe/London'), 'Moonsighting Committee'],
    [at('Kazan', 'RU', 55.79, 49.12, 'Europe/Moscow'), 'DUM RT, Kazan'], [at('San Juan', 'PR', 18.47, -66.1, 'America/Puerto_Rico'), 'ISNA, Fiqh Council'], [at('Lima', 'PE', -12.04, -77.03, 'America/Lima'), 'Muslim World League'], [at('From an earlier version', undefined, 52.5, 13.4, 'Europe/Berlin'), 'Muslim World League'],
  ] as const) assert.equal(tableOf(c, '').by, by, c.name);
  const london = at('London', 'GB', 51.51, -0.13, 'Europe/London'), t = tablesAt(london);
  assert.ok(t.here.some((m) => m.by === 'Moonsighting Committee') && t.world.some((m) => m.id === 'makkah') && ![t.usual, ...t.here].some((m) => t.world.some((w) => w.by === m.by)), 'no table is there twice');
  for (const m of [t.usual, ...t.here, ...t.world]) assert.equal(tableOf(london, m.id).by, m.by);
});
test('asr by the other school, and minutes on top', () => {
  const c = at('Karachi', 'PK', 24.86, 67, 'Asia/Karachi'), [a, b, more] = [usual, { ...usual, asr: 'standard' }, { ...usual, tune: { fajr: 4, isha: -2 } }].map((s) => timesFor(c, '2026-12-25', s as never).map((t) => +t.at / 60_000));
  assert.ok(a[3] - b[3] > 35, 'in Pakistan, asr is the later one unless the other is chosen'); assert.deepEqual(a.map((x, i) => more[i] - x), [4, 0, 0, 0, 0, -2]);
});
test('the next prayer, around midnight too', () => {
  const next = (c: City, iso: string) => { const d = due(c, new Date(iso), usual); return [d.next.name, d.times.includes(d.next)]; };
  const makkah = at('Makkah', 'SA', 21.42, 39.83, 'Asia/Riyadh'), reykjavik = at('Reykjavik', 'IS', 64.15, -21.94, 'Atlantic/Reykjavik'), apia = at('Apia', 'WS', -13.83, -171.76, 'Pacific/Apia');
  assert.deepEqual(next(makkah, '2026-12-25T13:00:00Z'), ['Maghrib', true]);
  assert.deepEqual(next(makkah, '2026-12-25T18:00:00Z'), ['Fajr', true], 'after isha it is the one of tomorrow');
  assert.deepEqual(next(makkah, '2026-12-25T03:20:00Z'), ['Dhuhr', true], 'sunrise is no prayer');
  // In Reykjavik, isha of 20 June is a minute after midnight.
  assert.deepEqual(next(reykjavik, '2026-06-20T23:58:00Z'), ['Isha', true]); assert.deepEqual(next(reykjavik, '2026-06-21T00:00:30Z'), ['Isha', true], 'still the one of yesterday'); assert.deepEqual(next(reykjavik, '2026-06-21T00:02:00Z'), ['Fajr', true]);
  assert.deepEqual(next(apia, '2026-12-25T12:00:00Z'), ['Fajr', true], 'where it is already tomorrow');
});

setPlaces(read('../public/data/places.json'));
test('cities are found by any of their names, and the larger ones first', () => {
  for (const [q, zone, name, cc] of [
    ['makkah', '', 'Makkah', 'SA'], ['Mecca', '', 'Makkah', 'SA'], ['مكة', '', 'Makkah', 'SA'], ['medina', '', 'Madinah', 'SA'], ['القدس', '', 'Jerusalem', 'IL'], ['al-quds', '', 'Jerusalem', 'IL'], ['münchen', '', 'Munich', 'DE'], ['koln', '', 'Köln', 'DE'],
    ['کراچی', '', 'Karachi', 'PK'], ['tromso', '', 'Tromsø', 'NO'], ['lodz', '', 'Łódź', 'PL'], ['hyderabad', 'Asia/Karachi', 'Hyderabad', 'PK'], ['hyderabad', 'Asia/Kolkata', 'Hyderabad', 'IN'], ['  new  york', '', 'New York City', 'US'], ['birm', 'Europe/London', 'Birmingham', 'GB'],
  ] as const) { const [p] = findPlaces(q, 5, zone); assert.deepEqual([p?.name, p?.cc], [name, cc], q); }
  assert.equal(findPlaces(' ', 5).length, 0); assert.equal(findPlaces('qqqq', 5).length, 0);
  assert.equal(citiesIn('Asia/Karachi', 3)[0].name, 'Karachi'); assert.equal(citiesIn('Etc/UTC', 3).length, 0);
});
test('every city has a time zone and a country', () => {
  for (let i = 0; i < 64_000; i += 37) { const p = placeAt(i); assert.ok(p.name && /^[A-Z]{2}$/.test(p.cc) && p.tz.includes('/') && Math.abs(p.lat) < 90 && Math.abs(p.lon) <= 180, `number ${i}`); }
});
test('the nearest city, on this side of the border', () => {
  for (const [lat, lon, zone, name] of [[33.68, 73.05, 'Asia/Karachi', 'Islamabad'], [47.56, 7.59, 'Europe/Zurich', 'Basel'], [47.56, 7.59, 'Europe/Berlin', 'Weil am Rhein'], [51.5, -0.12, 'America/New_York', 'London']] as const) assert.equal(nearest(lat, lon, zone).name, name);
});

test('the Qibla', () => {
  for (const [lat, lon, deg] of [[30.04, 31.24, 136], [51.51, -0.13, 119], [40.71, -74.01, 58], [-6.21, 106.85, 295]]) assert.ok(Math.abs(qibla({ name: '', lat, lon }) - deg) < 1);
});
test('a compass is put right by what it is beside north there', () => {
  // The World Magnetic Model 2025, for the beginning of 2028.
  for (const [name, lat, lon, deg] of [['Newark', 40.74, -74.17, -12.4], ['Long Beach', 33.77, -118.19, 11.2], ['Leeds', 53.8, -1.55, 0.6], ['Makkah', 21.42, 39.83, 3.7], ['Auckland, over the date line', -36.85, -179.9, 20.6]] as const)
    assert.ok(Math.abs(astray(lat, lon) - deg) <= 1.5, `${name}: ${astray(lat, lon)}`);
});
