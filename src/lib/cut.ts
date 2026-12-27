// Stretches that are taken out of a recording.
import { RATE } from './engine/measure.ts';

export type Span = [from: number, until: number];
/** In order, and without any that overlap. */
const inOrder = (gone: Span[]) => gone.filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]).reduce<Span[]>((out, [a, b]) => { const l = out[out.length - 1]; if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, b]); return out; }, []);
export function without(pcm: Int16Array, gone: Span[]): Int16Array {
  const left: Int16Array[] = [];
  let at = 0;
  for (const [a, b] of inOrder(gone)) { left.push(pcm.subarray(at, Math.max(at, Math.round(a * RATE)))); at = Math.min(pcm.length, Math.max(at, Math.round(b * RATE))); }
  left.push(pcm.subarray(at));
  const out = new Int16Array(left.reduce((n, x) => n + x.length, 0));
  left.reduce((n, x) => { out.set(x, n); return n + x.length; }, 0);
  return out;
}
/** So many seconds are left. */
export const rest = (seconds: number, gone: Span[]) => inOrder(gone).reduce((n, [a, b]) => n - Math.max(0, Math.min(b, seconds) - a), seconds);
/** The second at which something is afterwards, or null when it is gone. */
export function moved(t: number, gone: Span[]): number | null {
  let less = 0;
  for (const [a, b] of inOrder(gone)) { if (t >= b) less += b - a; else if (t > a) return null; else break; }
  return Math.round((t - less) * 1000) / 1000;
}
