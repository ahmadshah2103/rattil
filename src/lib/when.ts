// How long ago something was, in words.
import { dayOf } from './store.ts';

export const daysAgo = (t: number) => Math.round((dayOf(Date.now()) - dayOf(t)) / 86_400_000);
export function when(t: number): string {
  const d = daysAgo(t);
  return d === 0 ? 'today' : d === 1 ? 'yesterday' : d > 0 && d < 7 ? `${d} days ago` : new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: d > 300 ? 'numeric' : undefined }).format(t);
}
