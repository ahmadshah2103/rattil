// Which of the holds that were heard is the one that was planned.
import type { Hold } from './tajweed/phonetize.ts';

type Held = Pick<Hold, 'w' | 'c' | 'rule' | 'kind'>;
/**
 * What was heard of a hold. One letter may have two of them: a vowel and a hum in the letters that open a surah, and two hums in صُمٌّۢ بُكْمٌ.
 * Where somebody stops, a hold goes by another rule than planned, and then it is the one that no other hold of the letter lays claim to.
 */
export const heardOf = <T extends Held>(h: Held, heard: Iterable<T>, plan: Held[]): T | undefined => {
  const list = [...heard].filter((k) => k.w === h.w && k.c === h.c && k.kind === h.kind);
  return list.find((k) => k.rule === h.rule) ?? list.find((k) => !plan.some((p) => p.w === k.w && p.c === k.c && p.rule === k.rule));
};
