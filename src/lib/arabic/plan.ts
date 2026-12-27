// What to do next, and how far somebody has come.
import { getSettings, save } from '../store.ts';
import { jot } from '../journal.ts';
import { leave } from '../way.ts';
import { place, Q, VERSES } from '../quran.ts';
import { AGAIN, isRule, linkOf, nextOf, passageOf, PRAYER, ROUNDS } from './course.ts';
import { due, hasRead, knows, wordsKnown } from './memory.ts';
import { later, open } from './passage.ts';
import { nameOfRule } from './rules.ts';
import { A, lemOf } from './word.ts';

/** So many things come back in one sitting. */
export const SITTING = 10;
/** When more than this waits to come back, nothing new is added before. */
const FULL = 20;
/** What to do next. `words`: all steps are done, and only words of the dictionary are left. */
export type Next = { kind: 'review'; n: number } | { kind: 'step'; id: string } | { kind: 'words' } | { kind: 'done' };
export function whatNext(now = Date.now()): Next {
  const { steps, route } = getSettings(), n = due(now).length, id = nextOf(steps, route);
  if (n > FULL) return { kind: 'review', n };
  return id ? { kind: 'step', id } : later().length ? { kind: 'words' } : n ? { kind: 'review', n } : { kind: 'done' };
}
export const linkTo = (x: Next) => (x.kind === 'step' ? linkOf(x.id) : x.kind === 'review' ? '#/learn/arabic/review' : x.kind === 'words' ? '#/learn/arabic/words' : '#/learn');

/** A step is done. Doing it again does not change when that was. */
export function doneWith(id: string) { leave(id, null); jot({ kind: 'done', id }); const { steps } = getSettings(); if (!steps[id]) save({ steps: { ...steps, [id]: Date.now() } }); }
/** The state of the dictionary: what was written down with the numbers of its words is only good for that. */
export const edition = () => `${A.words.length}/${A.taught}`;

/** What a step is called. */
export function titleOf(id: string): string {
  if (isRule(id)) return nameOfRule(id)?.title ?? '';
  const p = passageOf(id);
  if (!p) return PRAYER[id]?.title ?? AGAIN[id]?.title ?? '';
  const parts = p.words ? ROUNDS.flatMap((r) => r.steps).filter((x) => x.startsWith(`${p.s}:${p.from}/`)) : [];
  return `${Q.surahs[p.s - 1].name.replace('-', '-\u2060')} ${p.from}${p.to > p.from ? `–${p.to}` : ''}${parts.length > 1 ? `, ${parts.indexOf(id) + 1} of ${parts.length}` : ''}`;
}

/** Of all words of the Quran, the share that is known; and the verses in which nothing is unknown, with those that were not read yet. */
export function reached(): { share: number; words: number; open: number[]; fresh: number[] } {
  const yes = A.words.map((w) => knows(w[0]));
  let n = 0, all = 0;
  for (let v = 0; v < VERSES; v++) for (const ks of lemOf(v)) { all++; if (ks.length && ks.every((k) => yes[k])) n++; }
  const o = open();
  return { share: n / all, words: wordsKnown(), open: o, fresh: o.filter((v) => !hasRead(v)) };
}
/** In whole percent, but never “0 %” for somebody who knows something. */
export const percent = (x: number) => (x > 0 && x < 0.01 ? '<1' : String(Math.floor(x * 100)));
export const verseName = (v: number) => { const { s, a } = place(v); return `${Q.surahs[s - 1].name} ${a}`; };
