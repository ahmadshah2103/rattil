// Where the sounds of a word fall: in time, for following a reciter, and in the transliteration, for pointing at them.

import type { ClusterReading, Reading, Rule } from './phonetize.ts';

/** `w`: the word it is heard in. `a` to `b`: from when to when, as shares of that word. */
export interface Moment { w: number; a: number; b: number; /** The word and letter it is written on. */ at: number; c: number }
export interface Course {
  holds: Moment[]; bounces: Moment[];
  /** The short vowels, one beat each. */
  beats: Moment[];
  /** For every word, when each of its sounds is over. */
  sounds: number[][];
}

/** Works out when each hold and bounce is due, from how long sounds usually take (seconds at an even pace). */
export function course(r: Reading): Course {
  const len: number[] = r.phones.map((p) => (p.kind === 'cons' ? (p.n > 1 ? 0.2 : 0.11) : p.kind === 'bounce' ? 0.09 : p.kind === 'sakt' ? 0 : 0.17));
  r.holds.forEach((h) => {
    for (let p = h.p0; p < h.p1; p++) len[p] = 0;
    len[h.p0] = h.kind === 'nasal' ? 0.86 : 0.4 + (h.target - 2) * 0.46;
  });
  const sum = new Map<number, number>(), at: number[] = [];
  r.phones.forEach((p, i) => { const t = sum.get(p.w) ?? 0; at.push(t); sum.set(p.w, t + len[i]); });
  const share = (p: number, over: number): Omit<Moment, 'at' | 'c'> => { const w = r.phones[p].w, all = sum.get(w) || 1; return { w, a: at[p] / all, b: Math.min(1, (at[p] + over) / all) }; };
  const held = new Set(r.holds.flatMap((h) => Array.from({ length: h.p1 - h.p0 }, (_, i) => h.p0 + i)));
  return {
    beats: r.phones.flatMap((p, i) => (p.kind === 'vowel' && !held.has(i) ? [{ ...share(i, len[i]), at: p.w, c: p.c }] : [])),
    sounds: r.words.map((w) => r.phones.flatMap((p, i) => (p.w === w.w ? [share(i, len[i]).b] : []))),
    holds: r.holds.map((h) => ({ ...share(h.p0, len[h.p0]), at: h.w, c: h.c })),
    bounces: r.phones.flatMap((p, i) => (p.kind === 'bounce' ? [{ ...share(i, len[i]), at: p.w, c: p.c }] : [])),
  };
}

/** The vowel of a letter in the transliterated word, as a range of it. */
export function vowelOf(c: ClusterReading): [number, number] {
  const m = /[aiuāīūē](?!.*[aiuāīūē])/.exec(c.say);
  return m ? [c.to - c.say.length + m.index, c.to - c.say.length + m.index + 1] : [c.from, c.to];
}
/** The Latin letters a rule is heard on, as a range of the transliterated word. */
export function heardOn(c: ClusterReading, rule: Rule): [number, number] {
  const say = c.say.slice(c.say.length - (c.to - c.from));
  const nasal = /^(ghunnah|ikhfa|iqlab|idgham_ghunnah|ikhfa_shafawi|idgham_shafawi)$/.test(rule);
  const m = nasal ? /(n+|m+|w+|y+)(?=[aiuāīū]?$)/.exec(say) : rule === 'qalqalah' ? /(q+|ṭ+|b+|j+|d+)$/.exec(say) : /[āīūē]$/.exec(say);
  return m ? [c.from + m.index, c.from + m.index + m[0].length] : [c.from, c.to];
}
