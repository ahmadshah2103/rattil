// What is done in a passage, move by move: its new words are met, asked for soon after, and once more when all have been met. Then the
// meanings are put back in their places, it is read without help and said from its meaning, and a book of tafsir says what it teaches.
import { idx } from '../quran.ts';
import { begin, put, type Way } from '../way.ts';
import { AGAIN, isPassage, passageOf, PRAYER, ROUNDS } from './course.ts';
import { freshOf, optionsOf, shuffle, type Fresh, type Unit } from './passage.ts';
import { indexOf, lemOf } from './word.ts';

/** `last`: how it is answered goes into the memory. `recall`: it is asked in the second round. */
export interface WordMove { kind: 'meet' | 'ask' | 'tap' | /** Kept from before: now it is asked like the others. */ 'which'; k: number; unit: number; item: number; last?: boolean; recall?: boolean; options?: number[]; test?: boolean }
/** `test`: somebody shows that they know it already. */
export type Move = WordMove | { kind: 'place'; unit: number; test?: boolean } | { kind: 'read' } | { kind: 'say' } | { kind: 'note' };
const isTest = (m: Move | undefined) => !!m && 'test' in m && !!m.test;
export const stageOf = (m: Move) => (isTest(m) ? 'Test' : m.kind === 'place' ? 'Match' : m.kind === 'read' ? 'Read' : m.kind === 'say' ? 'Say' : m.kind === 'note' ? 'Tafsir' : m.recall ? 'Recall' : 'Words');

/** What is done with new words, a few at a time. */
export function drill(units: Unit[], fresh: Fresh, rnd: () => number): Move[] {
  const out: Move[] = [], n = Math.max(1, Math.round(fresh.length / 4)), near = fresh.map((x) => x.k);
  const choices = (x: Fresh[number]) => optionsOf(units[x.unit].items[x.item], x.k, near, rnd);
  for (let g = 0; g < n && fresh.length; g++) {
    const some = fresh.slice(Math.round((g * fresh.length) / n), Math.round(((g + 1) * fresh.length) / n));
    out.push(...some.map((x): Move => ({ kind: 'meet', ...x })), ...shuffle(some, rnd).map((x): Move => ({ kind: 'ask', ...x, last: fresh.length < 3, options: choices(x) })));
  }
  if (fresh.length > 2) out.push(...shuffle(fresh, rnd).map((x, i): Move => (i % 2 && units[x.unit].items.length > 2 ? { kind: 'tap', ...x, last: true, recall: true } : { kind: 'ask', ...x, last: true, recall: true, options: choices(x) })));
  return out;
}
const linesOf = (units: Unit[]): Move[] => units.flatMap((u, unit): Move[] => (u.items.length > 1 ? [{ kind: 'place', unit }] : []));
/** Lines are put together when they have a word in them that the lines before did not have. */
function puzzles(units: Unit[]): Move[] {
  const seen = new Set<number>();
  return linesOf(units.map((u) => { const more = u.items.some((x) => x.keys.some((k) => !seen.has(k))); u.items.forEach((x) => x.keys.forEach((k) => seen.add(k))); return more ? u : { ...u, items: [] }; }));
}
/** A passage of the Quran ends with what a book of tafsir says. */
const endOf = (id: string): Move[] => (PRAYER[id] ? [] : [{ kind: 'note' }]);
export const movesOf = (id: string, units: Unit[], fresh: Fresh, rnd: () => number): Move[] =>
  AGAIN[id] ? [...linesOf(units.map((u) => (u.items[0].hangs ? u : { ...u, items: [] }))), { kind: 'read' }] : [...drill(units, fresh, rnd), ...puzzles(units), { kind: 'read' }, ...(PRAYER[id] ? [] : [{ kind: 'say' } as const]), ...endOf(id)];

/** The words of the dictionary in a passage. */
function keysOf(id: string): number[] {
  if (PRAYER[id]) return PRAYER[id].lines.flatMap((l) => l.keys.split(' / ').filter(Boolean).map(indexOf));
  const p = passageOf(AGAIN[id] ? '1:1-7' : id);
  return p ? Array.from({ length: p.to - p.from + 1 }, (_, i) => lemOf(idx(p.s, p.from + i))).flatMap((l) => (p.words ? l.slice(p.words[0] - 1, p.words[1]) : l)).flat() : [];
}
/** The words that no passage before this one has. */
export function broughtBy(id: string): Set<number> {
  const seen = new Set<number>();
  for (const x of ROUNDS.flatMap((r) => r.steps).filter(isPassage)) {
    const all = keysOf(x);
    if (x === id) return new Set(all.filter((k) => !seen.has(k)));
    all.forEach((k) => seen.add(k));
  }
  return new Set();
}
/** `first`: the words whose meaning is not given away. `news`: those of them that were not known before; only they go into the memory. */
export interface Start { way: Way<Move>; first: number[]; news: number[] }
/** A passage from its beginning. When it is `done`, its words are there again, to look at and to practise. */
export function startOf(id: string, units: Unit[], done: boolean, rnd: () => number): Start {
  if (AGAIN[id]) return { way: begin(movesOf(id, units, [], rnd), done), first: [], news: [] };
  const news = freshOf(units).map((x) => x.k), old = done ? broughtBy(id) : new Set<number>(), fresh = freshOf(units, (k) => old.has(k));
  return { way: begin(movesOf(id, units, fresh, rnd), done), first: fresh.map((x) => x.k), news };
}

/** For whoever knows a passage: all its meanings are put in their places, line by line. Then only the tafsir is left. */
export function testOf(id: string, units: Unit[], rnd: () => number): Way<Move> {
  const near = units.flatMap((u) => u.items.flatMap((x) => x.keys));
  const asks = units.flatMap((u, unit): Move[] => {
    if (u.items.length > 1) return [{ kind: 'place', unit, test: true }];
    const k = u.items[0].keys[0]; // a line of one word is asked for
    return k === undefined ? [] : [{ kind: 'ask', k, unit, item: 0, test: true, options: optionsOf(u.items[0], k, near, rnd) }];
  });
  return begin([...asks, ...endOf(id)]);
}
/** After the test. The words that were `missed` are learned as in any passage, and their lines are read again. */
export function afterTest(id: string, w: Way<Move>, units: Unit[], missed: number[], rnd: () => number): Way<Move> {
  if (!missed.length || isTest(w.moves[w.n + 1])) return w;
  const fresh = freshOf(units, (k) => missed.includes(k)).filter((x) => missed.includes(x.k)), again = new Set(fresh.map((x) => x.unit));
  const more: Move[] = [...drill(units, fresh, rnd), ...linesOf(units).filter((m) => 'unit' in m && again.has(m.unit)), { kind: 'read' }, ...(PRAYER[id] ? [] : [{ kind: 'say' } as const])];
  return { ...w, moves: [...w.moves.slice(0, w.n + 1), ...more, ...endOf(id)], got: [...w.got.slice(0, w.n + 1), ...more.map(() => null), ...endOf(id).map(() => null)] };
}

/** What was wrong comes back a little later in the same stage. At the end of the first round it does not have to: the second one asks for it. */
export function repeat(w: Way<Move>, m: WordMove, by = 4): Way<Move> {
  let at = Math.min(w.moves.length, w.n + by);
  while (at > w.n + 1 && (stageOf(w.moves[at - 1]) !== stageOf(m) || w.moves[at - 1].kind === 'meet')) at--;
  return at === w.n + 1 && !m.last ? w : put(w, m, at);
}
/** Whoever did not understand it puts all its lines together again. */
export function anew(w: Way<Move>, units: Unit[]): Way<Move> {
  const lines = linesOf(units), rest = w.moves.map((m, i) => ({ m, got: w.got[i] })).filter((x) => x.m.kind !== 'place'), first = w.moves.findIndex((m) => m.kind === 'place'), at = first < 0 ? w.n : first;
  if (!lines.length) return { ...w, n: 0 };
  const all = [...rest.slice(0, at), ...lines.map((m) => ({ m, got: null })), ...rest.slice(at)];
  return { moves: all.map((x) => x.m), got: all.map((x) => x.got), n: at, far: w.far + all.length - w.moves.length };
}
/** The questions that are still to come get their answers to choose from anew. An older version may have chosen them otherwise. */
export function renewed(w: Way<Move>, units: Unit[], rnd: () => number): Way<Move> {
  const near = units.flatMap((u) => u.items.flatMap((x) => x.keys));
  return { ...w, moves: w.moves.map((m, i) => ('k' in m && m.options && w.got[i] === null ? { ...m, options: optionsOf(units[m.unit].items[m.item], m.k, near, rnd) } : m)) };
}
/** Whether moves that were kept still fit the lines. */
export const fits = (moves: Move[], units: Unit[]) => moves.every((m) => !('unit' in m) || (!!units[m.unit] && (!('k' in m) || !!units[m.unit].items[m.item]?.keys.includes(m.k))));
