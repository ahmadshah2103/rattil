// What can be wrong with a sound or a word, for those who review recordings. The names are those of the judge (engine/judge.ts) and of what
// watches over words recited from memory (engine/mind.ts). Both call some things differently, and `Group` brings them together. Three were
// missing there: a bounce where none belongs, a word too many, and anything else, with a note.
import type { Doubt, Sample } from '../samples.ts';
import { RULES } from '../rules.ts';
import type { Rule } from '../tajweed/phonetize.ts';

export type Group = 'short' | 'long' | 'nasal' | 'bounce' | 'bounced' | 'letter' | 'vowel' | 'missed' | 'changed' | 'extra' | 'note';
/** `on`: whether it belongs to one letter, to a whole word, or to either. */
export const GROUPS: { id: Group; name: string; on: 'letter' | 'word' | 'any' }[] = [
  { id: 'short', name: 'Hold too short', on: 'letter' },
  { id: 'long', name: 'Hold too long', on: 'letter' },
  { id: 'nasal', name: 'Hum missing', on: 'letter' },
  { id: 'bounce', name: 'Bounce missing', on: 'letter' },
  { id: 'bounced', name: 'Bounce added', on: 'letter' },
  { id: 'letter', name: 'Wrong letter', on: 'letter' },
  { id: 'vowel', name: 'Wrong vowel', on: 'letter' },
  { id: 'missed', name: 'Word left out', on: 'word' },
  { id: 'changed', name: 'Word changed', on: 'word' },
  { id: 'extra', name: 'Word added', on: 'word' },
  { id: 'note', name: 'Something else', on: 'any' },
];
const OTHER: Record<string, Group> = { skipped: 'missed', unsaid: 'missed', other: 'changed' }, IDS = new Set<string>(GROUPS.map((g) => g.id));
/** The rule of a hold, in a name like `ikhfa short`. */
export const ruleIn = (kind: string): Rule | undefined => { const [r, how] = kind.split(' '); return how && Object.hasOwn(RULES, r) ? (r as Rule) : undefined; };
/** What it comes to, or null for a name that nobody uses. */
export function groupOf(kind: string): Group | null {
  const [a, how, more] = kind.split(' ');
  if (more !== undefined) return null;
  if (how !== undefined) return (how === 'short' || how === 'long') && ruleIn(kind) ? how : null;
  return IDS.has(a) ? (a as Group) : Object.hasOwn(OTHER, a) ? OTHER[a] : null;
}
/** The name for a mark that a person makes. `rule`: that of the hold on this letter, if there is one. */
export const kindOf = (g: Group, rule?: Rule) => ((g === 'short' || g === 'long') && rule ? `${rule} ${g}` : g);
const HUMS = new Set<Rule>(['ghunnah', 'ikhfa', 'iqlab', 'idgham_ghunnah', 'ikhfa_shafawi', 'idgham_shafawi']);
/** In words. */
export function nameOf(kind: string): string {
  const g = groupOf(kind), rule = ruleIn(kind);
  if (kind === 'unsaid') return 'Not said any more';
  return rule && HUMS.has(rule) ? `Hum too ${g}` : GROUPS.find((x) => x.id === g)?.name ?? kind;
}

/** A mark of the app by itself: it has no number, and this never changes. */
export const nameOfMark = (d: Doubt) => `${d.v}/${d.w}/${d.letter ?? ''}/${d.kind}/${d.t.toFixed(2)}`;
export type Moment = [from: number, to: number];
/** The part of the recording that a mark is about. A word that was left out would have been between its neighbours. */
export function momentOf(s: Pick<Sample, 'words' | 'seconds'>, m: { v: number; w: number; kind: string; t?: number }): Moment {
  const said = s.words.filter((x) => x[0] === m.v && x[1] === m.w), { t } = m, one = said.find((x) => t !== undefined && t >= x[2] - 0.05 && t < x[3]) ?? said[said.length - 1], g = groupOf(m.kind);
  const fit = (a: number, b: number): Moment => { const from = Math.min(Math.max(0, a), Math.max(0, s.seconds - 0.1)); return [from, Math.min(s.seconds, Math.max(from + 0.1, b))]; };
  if (one) return fit(t !== undefined && (g === 'short' || g === 'long') && t > one[2] ? t : one[2], one[3]);
  const early = (x: Sample['words'][number]) => x[0] < m.v || (x[0] === m.v && x[1] < m.w);
  const before = s.words.filter(early).at(-1), after = s.words.find((x) => !early(x) && (!before || x[2] >= before[2]));
  if (before || after) return fit(before ? before[3] - 0.1 : 0, after ? after[2] + 0.1 : s.seconds);
  return fit(t ?? 0, (t ?? 0) + 1);
}
