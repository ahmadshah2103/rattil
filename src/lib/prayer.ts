// Prayer times and the direction of the Qibla, worked out on the device. Every country has its own table: see prayer/methods.json.
import { Coordinates, Qibla } from 'adhan';
import type { City, Settings } from './store.ts';
import { PRAYERS, schoolOf, shift, timesOf, type Method, type Prayer } from './prayer/times.ts';
import DATA from './prayer/methods.json' with { type: 'json' };

type Named = Method & { id: string };
interface Country extends Method { cc: string; /** Areas with a code of their own that go along. */ also?: string[]; variants?: Named[] }
const { world: WORLD, countries: COUNTRIES } = DATA as unknown as { world: Named[]; countries: Country[] };

const countryOf = (cc?: string) => COUNTRIES.find((c) => c.cc === cc || c.also?.includes(cc!)) ?? COUNTRIES.at(-1)!;
/** The tables to choose from at a place: the usual one, the others of that country, and the ones that are known everywhere. */
export function tablesAt(c: City) {
  const own = countryOf(c.cc), all: Named[] = [{ ...own, id: 'country' }, ...(own.variants ?? [])];
  const inside = (a: Method['area']) => !!a && c.lat >= (a.latMin ?? -90) && c.lat <= (a.latMax ?? 90) && c.lon >= (a.lonMin ?? -180) && c.lon <= (a.lonMax ?? 180);
  const usual = all.find((m) => inside(m.area)) ?? all[0], here = all.filter((m) => m !== usual), known = new Set([usual, ...here].map((m) => m.by));
  return { usual, here, world: WORLD.filter((m) => !known.has(m.by)) };
}
export function tableOf(c: City, id: string): Named {
  const t = tablesAt(c);
  return [...t.here, ...t.world].find((m) => m.id === id) ?? t.usual;
}
/** Where people pray by different tables, and none of them is the usual one. */
export const mustAsk = (c: City) => c.cc === 'IQ' || c.cc === 'LB';
/** When asr begins by that table: in Norway it changes with the seasons. */
export const asrOf = (m: Method, c: City, iso: string) => schoolOf(m, iso, c.tz);

export const NAMES: Record<Prayer, string> = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
export interface Time { id: Prayer; name: string; at: Date }
type How = Pick<Settings, 'table' | 'asr' | 'tune'>;

/** The times of the day `iso` ("2026-06-21") there. */
export function timesFor(c: City, iso: string, s: How): Time[] {
  const t = timesOf(tableOf(c, s.table), c.lat, c.lon, iso, c.tz, s.asr || undefined);
  return PRAYERS.map((id) => ({ id, name: NAMES[id], at: new Date(t[id] + (s.tune[id] ?? 0) * 60_000) }));
}
/** Which day it is there. */
export function dayAt(c: City, now: Date): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: c.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
/** The next prayer, and the times of its day. After isha that is tomorrow. After midnight it can still be yesterday: in summer, isha is late in the north. */
export function due(c: City, now: Date, s: How): { times: Time[]; next: Time } {
  const today = dayAt(c, now);
  for (const d of [-1, 0, 1]) { const times = timesFor(c, shift(today, d), s), next = times.find((t) => t.id !== 'sunrise' && t.at > now); if (next) return { times, next }; }
  const times = timesFor(c, shift(today, 2), s);
  return { times, next: times[0] };
}
export const clock = (d: Date, c: City) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: c.tz }).format(d);
export const qibla = (c: City) => Qibla(new Coordinates(c.lat, c.lon));
export const towards = (deg: number) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8];
