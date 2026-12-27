// The way through a lesson: its moves one after another, where somebody is, how far they came, and what they answered. What was tried
// stays open, so they can look at it again. Lessons that were left in the middle go on there, also after the app was closed.

export interface Way<M> { moves: M[]; /** What was answered in each move; nothing yet where it is null. */ got: (number | null)[]; /** Where somebody is. After the last move comes the end. */ n: number; /** How far they have been. */ far: number }
/** `all`: everything is open, as in a lesson that is done. */
export const begin = <M,>(moves: M[], all = false): Way<M> => ({ moves, got: moves.map(() => null), n: 0, far: all ? moves.length : 0 });
/** To a move they have been at. */
export const to = <M,>(w: Way<M>, n: number): Way<M> => ({ ...w, n: Math.max(0, Math.min(n, w.far)) });
export const on = <M,>(w: Way<M>): Way<M> => { const n = Math.min(w.n + 1, w.moves.length); return { ...w, n, far: Math.max(w.far, n) }; };
/** What was answered here. */
export const got = <M,>(w: Way<M>, x: number | null): Way<M> => ({ ...w, got: w.got.map((y, i) => (i === w.n ? x : y)) });
/** One more move, before the one that has this number now. */
export const put = <M,>(w: Way<M>, m: M, at: number): Way<M> => ({ ...w, moves: [...w.moves.slice(0, at), m, ...w.moves.slice(at)], got: [...w.got.slice(0, at), null, ...w.got.slice(at)], far: w.far >= at ? w.far + 1 : w.far });

/** Moves of the same kind that follow each other, `from` the first `to` the last. */
export interface Stage { name: string; from: number; to: number }
export function stagesOf<M>(moves: M[], name: (m: M) => string): Stage[] {
  const out: Stage[] = [];
  moves.forEach((m, i) => { const l = out[out.length - 1], t = name(m); if (l?.name === t) l.to = i; else out.push({ name: t, from: i, to: i }); });
  return out;
}
/** Where a stage opens: where somebody stopped, when that is in it, and otherwise at its beginning. */
export const doorOf = (w: Way<unknown>, s: Stage) => (w.n !== w.far && w.far >= s.from && w.far <= s.to ? w.far : s.from);
/** How much of a stage was tried, and how much of it lies behind the place where somebody is, both from 0 to 1. */
export function shareOf(w: Way<unknown>, s: Stage): { far: number; at: number | null } {
  const of = s.to - s.from + 1, part = (n: number) => Math.max(0, Math.min(1, (n - s.from) / of)), here = w.n >= s.from && w.n <= s.to;
  return { far: part(w.far + (w.got[w.far] == null ? 0 : 1)), at: here ? part(w.n + (w.got[w.n] == null ? 0 : 1)) : null };
}

// --- what was left in the middle
const KEY = 'rattil.left', MANY = 8;
interface Left { when: number; /** The state of the data it belongs to. */ of: string; it: unknown }
let all: Record<string, Left> = {}, raw: string | null = null;
/** As it is stored now: another tab may have written there. */
function read(): Record<string, Left> {
  try {
    const now = localStorage.getItem(KEY);
    if (now !== raw) { raw = now; const x: unknown = JSON.parse(now ?? '{}'); all = typeof x === 'object' && x && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => typeof y === 'object' && y && 'it' in y)) as Record<string, Left> : {}; }
  } catch { /* damaged, or a private window: what this tab knows counts */ }
  return all;
}
const write = () => { try { const now = JSON.stringify(all); localStorage.setItem(KEY, now); raw = now; } catch { /* private window, or no room: it lasts until the app is closed */ } };
/** Writes down how a lesson was left, or with null that nothing is left of it. */
export function leave(id: string, it: unknown, of = '') {
  const l = read();
  if (it === null) { if (!l[id]) return; delete l[id]; } else l[id] = { when: Date.now(), of, it };
  const old = Object.keys(l).sort((a, b) => l[b].when - l[a].when).slice(MANY);
  for (const x of old) delete l[x];
  write();
}
export const leftAt = <T,>(id: string, of = ''): T | null => { const x = read()[id]; return x && x.of === of ? (x.it as T) : null; };
export const isLeft = (id: string) => !!read()[id];
export function forgetLeft() { all = {}; write(); }
