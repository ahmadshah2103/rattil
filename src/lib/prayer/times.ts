// The six times of a day by one of the tables in methods.json: the adhan library, and the rules of the authorities that it does not have.
import { CalculationMethod, CalculationParameters, Coordinates, Madhab, PolarCircleResolution, PrayerTimes, Rounding } from 'adhan';
import { europe } from './europe.ts';

export const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Prayer = (typeof PRAYERS)[number];
/** Milliseconds since 1970. */
export type Day = Record<Prayer, number>;
/** When asr begins: with the first shadow of a thing as long as it, or with the second. */
export type School = 'standard' | 'hanafi';
type List = [day: string, minutes: number][];

/** How an authority, or a mosque, works out its times. What it has to say about itself stands in methods.json next to the numbers. */
export interface Method {
  id?: string;
  /** Whose times they are, and where they are published. */
  by: string;
  page?: string;
  /** Where in the country this one is usual. */
  area?: { latMin?: number; latMax?: number; lonMin?: number; lonMax?: number };
  /** Everything as in europe.ts. The other numbers only tell what is in there. */
  engine?: 'diyanet';
  /** How far the sun is below the horizon, in degrees. */
  fajr: number;
  isha?: number;
  maghribAngle?: number;
  /** Minutes after the maghrib that is shown, instead of an angle, and in Ramadan. */
  ishaMinutes?: number;
  ishaMinutesRamadan?: number;
  /** Minutes before sunrise, instead of an angle. */
  fajrMinutes?: number;
  /** These follow the seasons, as the Moonsighting Committee describes it. */
  seasonal?: ('fajr' | 'isha')[];
  /** Minutes on top, for some from a day of the year on. */
  adjust?: Partial<Record<Prayer, number | List>>;
  /** A time of the clock that never changes. */
  fixed?: Partial<Record<Prayer, string>>;
  /** Not later than this, in winter time and in summer time. A time after midnight stays. */
  latest?: Partial<Record<Prayer, [string, string]>>;
  asr: School;
  /** The one outside of summer time, where the table changes it. */
  asrWinter?: School;
  rounding?: 'up' | 'down';
  /** The authority works with these places. What is near them takes their times. */
  points?: [number, number][];
  /**
   * When the sun does not get low enough in summer. Without a rule, no time is further from sunrise or sunset than half of the night.
   * `angle60`: than a sixtieth of the night for each degree. `fraction`: these shares of the night, on days without a dawn at `angle`.
   * `fixed`: so many minutes, when `angle` is not reached in that night. `table`: so many on given days, and in between in straight lines.
   * `norway`: isha goes in a straight line from the day on which it reaches `ishaFrom` (UTC) to `ishaMinutes` after maghrib on 21 June; fajr stands
   * still once it would move by more than `fajrStep` minutes a day, until it is `fajrMinutes` before sunrise. For the others nothing more is to be done.
   */
  high?:
    | { rule: 'angle60' | 'middle' | 'moonsighting' | 'congress2021' }
    | { rule: 'fraction'; angle: number; fajr: number; isha: number }
    | { rule: 'fixed'; angle: number; fajrMinutes: number; ishaMinutes: number }
    | { rule: 'table'; fajr: List; isha: List }
    | { rule: 'norway'; ishaFrom: string; ishaMinutes: number; fajrStep: number; fajrMinutes: number };
  /** Compared with what is published there, stated by somebody, or only likely. */
  sure: 'checked' | 'documented' | 'guess';
}

const MIN = 6e4, DAY = 864e5, HOUR = 36e5;
/** The moment at which a clock there shows `hh:mm` on that day. */
export function zoned(iso: string, hhmm: string, tz?: string): number {
  const [y, m, d] = iso.split('-').map(Number), [h, min] = hhmm.split(':').map(Number), want = Date.UTC(y, m - 1, d, h, min);
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  let t = want;
  for (let i = 0; i < 2; i++) { const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, +x.value])); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
  return t;
}
export const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const hijriMonth = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', timeZone: 'UTC' });
const isRamadan = (iso: string) => parseInt(hijriMonth.format(new Date(`${iso}T12:00:00Z`)), 10) === 9;
const isSummerTime = (iso: string, tz?: string) => { const off = (d: string) => Date.parse(`${d}T12:00:00Z`) - zoned(d, '12:00', tz), y = iso.slice(0, 4); return off(iso) > Math.min(off(`${y}-01-01`), off(`${y}-07-01`)); };
const round = (t: number, how: Method['rounding']) => (how === 'up' ? Math.ceil(t / MIN - 1e-6) : how === 'down' ? Math.floor(t / MIN + 1e-6) : Math.round(t / MIN)) * MIN;
const minutes = (v: number | List | undefined, iso: string) => (Array.isArray(v) ? (v.filter(([d]) => d <= iso.slice(5)).at(-1) ?? v.at(-1)!)[1] : v ?? 0) * MIN;
/** What a list gives for a day between two of its days. */
function between(list: List, iso: string): number | undefined {
  const day = (md: string) => Date.UTC(2026, +md.slice(0, 2) - 1, +md.slice(3)) / DAY, x = day(iso.slice(5) === '02-29' ? '02-28' : iso.slice(5));
  for (let i = 1; i < list.length; i++) { const a = day(list[i - 1][0]), b = day(list[i][0]); if (x >= a && x <= b) return list[i - 1][1] + ((list[i][1] - list[i - 1][1]) * (x - a)) / (b - a); }
}

/** adhan reads the date as it is on this device. */
const local = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
/** By the angles alone, not rounded. Fajr or isha is NaN when the sun does not get that low. */
function plain(c: Coordinates, iso: string, fajr: number, isha: number, maghrib?: number, asr?: School) {
  const p = new CalculationParameters('Other', fajr, isha, 0, maghrib);
  p.rounding = Rounding.None; p.madhab = asr === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  p.nightPortions = () => ({ fajr: 5, isha: 5 }); // so that the library does not set a limit: a time that does not exist is then five nights away
  let t = new PrayerTimes(c, local(iso), p);
  // Where the sun does not rise or set, as at the nearest latitude where it does.
  if (!Number.isFinite(+t.sunrise + +t.sunset)) { p.polarCircleResolution = PolarCircleResolution.AqrabBalad; t = new PrayerTimes(c, local(iso), p); }
  const r = { fajr: +t.fajr, sunrise: +t.sunrise, dhuhr: +t.dhuhr, asr: +t.asr, maghrib: +t.maghrib, isha: +t.isha, sunset: +t.sunset };
  if (!(r.dhuhr - r.fajr < 12.5 * HOUR)) r.fajr = NaN;
  if (!(r.isha - r.dhuhr < 12.5 * HOUR)) r.isha = NaN;
  return r;
}
/** Norway: the two days on which its rules begin or end, per place and half of the year. */
const turns = new Map<string, { isha: number; fajr: number; ishaAt: number; fajrAt: number; top: number }>();

export const schoolOf = (m: Method, iso: string, tz?: string): School => (m.asrWinter && !isSummerTime(iso, tz) ? m.asrWinter : m.asr);
/** The six times on the full minute, for the day `iso` ("2026-06-21") at that place. Isha may lie after midnight, and in the far north fajr before it. */
export function timesOf(m: Method, lat: number, lon: number, iso: string, tz?: string, school?: School): Day {
  const asr = school ?? schoolOf(m, iso, tz), h = m.high;
  const point = m.points?.find(([a, b]) => Math.abs(a - lat) < 0.15 && Math.abs(b - lon) < 0.3);
  if (point) [lat, lon] = point;
  const full = (d: Day): Day => { for (const k of PRAYERS) d[k] = round(d[k], m.rounding); return d; };
  if (m.engine === 'diyanet') return full(europe(lat, lon, iso, m.isha!, asr));

  const c = new Coordinates(lat, lon), fa = m.fajr, ia = m.isha ?? 15, t = plain(c, iso, fa, ia, m.maghribAngle, asr), before = plain(c, shift(iso, -1), fa, ia), after = plain(c, shift(iso, 1), fa, ia);
  const adj = Object.fromEntries(PRAYERS.map((k) => [k, minutes(m.adjust?.[k], iso)])) as Day;
  if (Array.isArray(m.adjust?.asr) && asr !== schoolOf(m, iso, tz)) adj.asr = 0; // steps through the year only fit the asr that they were made for
  const nightF = t.sunrise - before.sunset, nightI = after.sunrise - t.sunset, [mostF, mostI] = h?.rule === 'angle60' ? [fa / 60, ia / 60] : [0.5, 0.5];
  const { sunset, ...out } = t;
  if (!(t.sunrise - t.fajr <= mostF * nightF)) out.fajr = t.sunrise - mostF * nightF;
  if (!(t.isha - sunset <= mostI * nightI)) out.isha = sunset + mostI * nightI;
  const dark = (d: string) => h !== undefined && 'angle' in h && !Number.isFinite(plain(c, d, h.angle, ia).fajr), noDawn = dark(iso), noDusk = dark(shift(iso, 1)); // none this morning, none after this evening
  if (h?.rule === 'fixed') { if (noDawn) out.fajr = t.sunrise - h.fajrMinutes * MIN; if (noDusk) out.isha = sunset + h.ishaMinutes * MIN; }
  if (h?.rule === 'table') { const f = between(h.fajr, iso), i = between(h.isha, iso); if (f !== undefined) out.fajr = t.sunrise - f * MIN; if (i !== undefined) out.isha = sunset + i * MIN; }
  if (m.seasonal) {
    const p = CalculationMethod.MoonsightingCommittee();
    p.methodAdjustments = { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }; p.rounding = Rounding.None; p.polarCircleResolution = PolarCircleResolution.AqrabBalad;
    const s = new PrayerTimes(c, local(iso), p);
    for (const k of m.seasonal) out[k] = +s[k];
  }
  if (m.fajrMinutes) out.fajr = t.sunrise - m.fajrMinutes * MIN;
  for (const k of PRAYERS) out[k] += adj[k];
  if (h?.rule === 'fraction' && noDawn) { const less = adj.maghrib - adj.sunrise; out.fajr = out.sunrise - h.fajr * (nightF - less); out.isha = out.maghrib + h.isha * (nightI - less); }
  if (h?.rule === 'norway') {
    const mid = `${iso.slice(0, 4)}-06-21`, way = iso <= mid ? 1 : -1, key = [lat, lon, mid, way].join(), at = (d: string) => plain(c, d, fa, ia), clock = (x: number, d: string) => x - Date.parse(d);
    let k = turns.get(key);
    if (!k) {
      let i = iso.slice(0, 4) + (way > 0 ? '-03-01' : '-10-15'), f = i;
      const dawn = (d: string) => clock(at(d).fajr, d);
      while (i !== mid && at(i).isha < Date.parse(`${i}T${h.ishaFrom}Z`)) i = shift(i, way);
      while (f !== mid && Math.abs(dawn(shift(f, way)) - dawn(f)) <= h.fajrStep * MIN) f = shift(f, way);
      turns.set(key, k = { isha: Date.parse(i), fajr: Date.parse(f), ishaAt: clock(at(i).isha, i), fajrAt: dawn(f), top: clock(at(mid).sunset, mid) + adj.maghrib + h.ishaMinutes * MIN });
    }
    const day = Date.parse(iso);
    if ((day - k.isha) * way > 0) out.isha = Math.max(day + k.ishaAt + ((k.top - k.ishaAt) * (day - k.isha)) / (Date.parse(mid) - k.isha), out.maghrib + h.ishaMinutes * MIN);
    if ((day - k.fajr) * way > 0) out.fajr = Math.min(day + k.fajrAt, out.sunrise - h.fajrMinutes * MIN);
  }
  const extra = (m.ishaMinutesRamadan && isRamadan(iso) && m.ishaMinutesRamadan) || m.ishaMinutes;
  if (extra) out.isha = round(out.maghrib, m.rounding) + extra * MIN + adj.isha;
  full(out);
  for (const [k, v] of Object.entries(m.fixed ?? {})) out[k as Prayer] = zoned(iso, v, tz);
  for (const [k, v] of Object.entries(m.latest ?? {}) as [Prayer, [string, string]][]) if (out[k] < zoned(shift(iso, 1), '00:00', tz)) out[k] = Math.min(out[k], zoned(iso, v[+isSummerTime(iso, tz)], tz));
  return out;
}
