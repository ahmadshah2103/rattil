// What keeps coming back in how somebody recites. The check is wrong at times, and everybody slips at times: only what happens again and
// again, over several words, says something about them.
import type { Quiet, Said } from './journal.ts';
import type { Rule } from './tajweed/phonetize.ts';
import { wordsOf } from './quran.ts';

export type Heard = Quiet | Said;
export interface Habit {
  /** A rule that is not kept, or a letter that is said otherwise. */
  rule?: Rule; letter?: string;
  /** The rule: too short, or too long. The letter: what is mostly heard in its place, or '' when it goes missing. */
  how: string;
  /** So often, of the last times it was asked for. */
  off: number; asked: number;
  /** Where, the last time first. */
  at: [v: number, w: number][];
}
/** So many of the last times count. Who has put something right soon does not find it here any more. */
const LAST = 20;
/** It keeps coming back when it was so often, and for such a share of the times. A single letter is misheard more easily than a hold. */
const OFTEN = 4, SHARE = { rule: 0.4, letter: 0.5 };
/** Below this it was something else that was said. */
const FITS = 0.45;

/** The rules that a hum may belong to, by the sound that was asked for: a hidden n, a hidden m, or an open one. */
const HUMS: Record<string, Rule[]> = { ں: ['ikhfa'], '۾': ['iqlab', 'ikhfa_shafawi'] }, OPEN: Rule[] = ['ghunnah', 'idgham_ghunnah', 'idgham_shafawi'];
/** The letter that a sign stands for: every seat of a hamza is a hamza. */
export const seat = (base: string) => (/[أإؤئٱآ]/.test(base) ? 'ء' : base);
interface Count { asked: number; off: { how: string; at: [number, number] }[] }

/** `list`: the oldest first. */
export function habits(list: Heard[]): Habit[] {
  const rules = new Map<Rule, Count>(), letters = new Map<string, Count>();
  const of = <K,>(m: Map<K, Count>, k: K) => { let c = m.get(k); if (!c) m.set(k, c = { asked: 0, off: [] }); return c; };
  for (const e of [...list].reverse()) {
    if (e.fit < FITS) continue;
    const wrong = new Set(e.kind === 'recite' ? e.wrong.map(([w]) => w) : []), all = wordsOf(e.v), open = new Set<Rule>();
    const said = e.kind === 'recite' ? all.map((_, w) => w).slice(e.from, e.to + 1).filter((w) => !wrong.has(w)) : e.words;
    for (const [rule, [, asked]] of Object.entries(e.rules) as [Rule, [number, number]][]) { const c = of(rules, rule); if (c.asked < LAST) { c.asked += asked; open.add(rule); } }
    for (const [w, rule, asked, heard] of e.holds) if (!wrong.has(w) && open.has(rule)) of(rules, rule).off.push({ how: heard < asked ? 'short' : 'long', at: [e.v, w] });
    const here = new Map<string, number>();
    for (const w of said) for (const c of all[w]?.clusters ?? []) here.set(seat(c.base), (here.get(seat(c.base)) ?? 0) + 1);
    const full = new Set<string>();
    for (const [l, n] of here) { const c = of(letters, l); if (c.asked >= LAST) full.add(l); else c.asked += n; }
    for (const [w, kind, expected, heard] of e.letters) {
      if (wrong.has(w)) continue;
      if (kind === 'bounce' && open.has('qalqalah')) of(rules, 'qalqalah').off.push({ how: 'short', at: [e.v, w] });
      else if (kind === 'letter' && here.has(expected) && !full.has(expected)) of(letters, expected).off.push({ how: heard, at: [e.v, w] });
      else if (kind === 'nasal') {
        const rule = (HUMS[expected] ?? OPEN).find((r) => open.has(r) && e.rules[r]![0] < e.rules[r]![1]);
        if (rule && !e.holds.some((h) => h[0] === w && h[1] === rule)) of(rules, rule).off.push({ how: 'short', at: [e.v, w] });
      }
    }
  }
  const out: Habit[] = [];
  const add = (what: Pick<Habit, 'rule' | 'letter'>, how: string, { asked }: Count, off: Count['off']) => {
    const at = off.map((x) => x.at).filter((x, i, all) => wordsOf(x[0])[x[1]] && all.findIndex((y) => y[0] === x[0] && y[1] === x[1]) === i);
    const word = new Set(at.map(([v, w]) => wordsOf(v)[w].text));
    if (off.length >= OFTEN && off.length / asked >= SHARE[what.rule ? 'rule' : 'letter'] && word.size > 1) out.push({ ...what, how, off: off.length, asked, at });
  };
  for (const [rule, c] of rules) for (const how of ['short', 'long']) add({ rule }, how, c, c.off.filter((x) => x.how === how));
  for (const [letter, c] of letters) {
    const by = new Map<string, number>();
    for (const x of c.off) by.set(x.how, (by.get(x.how) ?? 0) + 1);
    add({ letter }, [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '', c, c.off);
  }
  return out.sort((a, b) => b.off / b.asked - a.off / a.asked || b.off - a.off);
}
