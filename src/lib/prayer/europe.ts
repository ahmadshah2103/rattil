// The prayer times of Diyanet, for any place on earth. With 16° for isha it is also the common European calendar of DITIB, IGMG, IGGÖ,
// FIDS, Islamiska Förbundet and others. It follows the rule of the congress on prayer times in Istanbul, September 2021:
//
// - All times of a day are worked out with one place of the sun, that of 0 h UT. Fajr 18°, isha 17°, in Europe and Canada 16°.
// - Sunrise −7, dhuhr +5, asr +4 and maghrib +7 minutes. Day and night are never shorter than 5 hours.
// - From 44.5° on, while there is no dawn at 18°, isha takes a fixed share of the night after maghrib: a third of the time from maghrib to dawn
//   on the last day that still had a dawn. Fajr lies 18/16 of that before sunrise. Where dawn never fails, this holds for midsummer day only.
// - Before and after that, once the ordinary time comes within 20 minutes of this estimate, it goes there in a straight line.
import type { Day, School } from './times.ts';

const RAD = Math.PI / 180, DAY = 864e5, MIN = 6e4, HOUR = 36e5;
/** Days since 1970. */
const number = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / DAY;

/** The sun at 0 h UT of day `n`: how far north it stands, in radians, and the moment of noon at that longitude. */
function sun(lon: number, n: number) {
  const d = n - 10957.5, g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD;
  const equation = ((((q - Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD + 180) % 360) + 360) % 360) - 180; // of time, in degrees
  return { north: Math.asin(Math.sin(e) * Math.sin(l)), noon: n * DAY + 12 * HOUR - (lon + equation) * 4 * MIN };
}

/** The six times of the day `iso` ("2026-06-21"), not rounded. */
export function europe(lat: number, lon: number, iso: string, isha: number, asr: School): Day {
  const [y, mo, d] = iso.split('-').map(Number), n = number(y, mo, d), f = lat * RAD, known = new Map<number, ReturnType<typeof sun>>();
  const at = (m: number) => { let s = known.get(m); if (!s) known.set(m, (s = sun(lon, m))); return s; };
  /** Time from noon until the sun is `alt` radians high. 0 when it stays below; NaN when it stays above, or `whole`. */
  const half = (m: number, alt: number, whole = NaN) => { const x = (Math.sin(alt) - Math.sin(f) * Math.sin(at(m).north)) / (Math.cos(f) * Math.cos(at(m).north)); return x > 1 ? 0 : x < -1 ? whole : (Math.acos(x) / RAD) * 4 * MIN; };
  const june = number(y, 6, 21), mid = lat >= 0 ? june : number(n > june ? y : y - 1, 12, 21), since = (m: number) => (m - mid) * DAY; // the midsummer day that is nearest
  const five = (x: number) => Math.min(Math.max(x, 2.5 * HOUR), 9.5 * HOUR), up = (m: number) => half(m, -0.833 * RAD, 12 * HOUR), noon = (m: number) => at(m).noon + 5 * MIN;
  const rises = (m: number) => noon(m) - five(up(m) + 12 * MIN), sets = (m: number) => noon(m) + five(up(m) + 2 * MIN);
  // In the far north the night is held at 5 hours. There, no day goes beyond the clock times of midsummer day.
  const short = sets(mid) - noon(mid) >= 9.5 * HOUR - MIN / 4;
  const held = (g: (m: number) => number, s: 1 | -1) => (m: number) => (short ? s * Math.min(s * g(m), s * (g(mid) + since(m))) : g(m));
  const rise = held(rises, -1), set = held(sets, 1), night = (m: number) => rise(m) + DAY - set(m);
  const dawn = (m: number) => at(m).noon - half(m, -18 * RAD), dusk = (m: number) => at(m).noon + half(m, -isha * RAD);
  const lean = Math.abs(f - at(n).north), shadow = lean < 90 * RAD ? half(n, Math.atan(1 / ((asr === 'hanafi' ? 2 : 1) + Math.tan(lean)))) : 0;
  const out: Day = { fajr: dawn(n), sunrise: rise(n), dhuhr: noon(n), asr: Math.max(noon(n), shadow > 0 ? at(n).noon + shadow + 4 * MIN : 0), maghrib: set(n), isha: dusk(n) };
  if (Math.abs(lat) < 44.5) return out;

  const edge = (s: 1 | -1) => { let m = mid; while (!Number.isFinite(half(m, -18.01 * RAD)) && Math.abs(m - mid) < 180) m += s; return m; }; // 18.01: London stands right on the limit
  const last = edge(-1), a = Math.min(last + 1, mid), b = Math.max(edge(1) - 1, mid), share = (dawn(last) + DAY - set(last)) / 3 / night(last);
  const ishaLate = held((m) => set(m) + share * night(m), 1), fajrLate = held((m) => rise(m) - (18 / 16) * share * night(m), -1);
  for (const [k, real, late, s] of [['fajr', dawn, fajrLate, -1], ['isha', dusk, ishaLate, 1]] as const) {
    if (n >= a && n <= b) { out[k] = late(n); continue; }
    const side = n < a ? -1 : 1, ref = side < 0 ? a : b, end = late(ref) - ref * DAY, from = end - s * 20 * MIN; // times of the clock
    let z = ref;
    while (Math.abs(z - ref) < 180 && !((from - real(z) + z * DAY) * s >= 0)) z += side; // the nearest day that is still 20 minutes short of the estimate
    const first = z - side;
    if (side < 0 ? n >= first : n <= first) out[k] = n * DAY + (first === ref ? end : from + ((end - from) * (n - first)) / (ref - first));
  }
  return out;
}
