// What was stored is looked at before the app builds on it: a file can be damaged, and another version of the app may have written it.
// What does not fit is left out, one thing at a time, so that nobody loses their progress because of a colour.

type Check<T> = (x: unknown) => T | undefined;
const is = <T,>(f: (x: unknown) => boolean): Check<T> => (x) => (f(x) ? (x as T) : undefined);
export const oneOf = <T,>(...list: readonly T[]) => is<T>((x) => list.includes(x as T));
export const yesNo = is<boolean>((x) => typeof x === 'boolean');
export const text = is<string>((x) => typeof x === 'string');
export const between = (a: number, b: number) => is<number>((x) => typeof x === 'number' && x >= a && x <= b);
export const whole = (a: number, b: number) => is<number>((x) => Number.isInteger(x) && (x as number) >= a && (x as number) <= b);
const plain = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** The entries that fit. */
export const listOf = <T,>(f: Check<T>): Check<T[]> => (x) => (Array.isArray(x) ? x.map(f).filter((y): y is T => y !== undefined) : undefined);
export const eachOf = <T,>(f: Check<T>): Check<Record<string, T>> => (x) => (plain(x) ? (Object.fromEntries(Object.entries(x).filter(([k, y]) => k !== '__proto__' && f(y) !== undefined)) as Record<string, T>) : undefined);
/** Every part has to be there, apart from those named in `free`. */
export const shaped = <T extends object>(f: { [K in keyof T]-?: Check<T[K]> }, free: (keyof T)[] = []): Check<T> => (x) => {
  if (!plain(x)) return undefined;
  const out: Partial<T> = {};
  for (const k of Object.keys(f) as (keyof T & string)[]) {
    const y = f[k](x[k]);
    if (y !== undefined) out[k] = y; else if (!free.includes(k)) return undefined;
  }
  return out as T;
};
export const orNull = <T,>(f: Check<T>): Check<T | null> => (x) => (x === null ? null : f(x));

/** `kept`, with the default for everything that is missing or does not fit. */
export function checked<T extends object>(kept: unknown, defaults: T, f: { [K in keyof T]-?: Check<T[K]> }): T {
  const out = { ...defaults };
  if (plain(kept)) for (const k of Object.keys(f) as (keyof T & string)[]) { const y = k in kept ? f[k](kept[k]) : undefined; if (y !== undefined) out[k] = y; }
  return out;
}
