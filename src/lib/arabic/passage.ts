// What a step of the course consists of: words with their meanings, in lines of about a breath, and which of them are new.
import { idx, pieces, wordsOf } from '../quran.ts';
import { words, type Word } from '../tajweed/text.ts';
import { AGAIN, passageOf, PRAYER } from './course.ts';
import { knows, traceOf } from './memory.ts';
import { says, shapeOf, suits, type Shape } from './form.ts';
import { mayStand, nearly } from './tone.ts';
import { A, brief, indexOf, label, lemOf, placesOf } from './word.ts';

/** A word where it stands. `v` is -1 for the words of the prayer that are not in the Quran. */
export interface Item { word: Word; v: number; w: number; keys: number[]; say: string; /** What hangs from it instead of its meaning, each from its own letters. */ hangs?: { say: string; a: number; b: number }[] }
export interface Unit { items: Item[]; v: number; /** What the whole line says, where no translation of the Quran does. */ whole?: string; from?: [book: string, n: string] }
export type Gloss = (v: number, w: number) => string;

const MOST = 11; // words in a line
const lineOf = (v: number, a: number, b: number, gloss: Gloss): Unit => { const ws = wordsOf(v), ks = lemOf(v); return { v, items: ws.slice(a, b + 1).map((word, i) => ({ word, v, w: a + i, keys: ks[a + i], say: gloss(v, a + i) })) }; };
/** Some words of a verse, cut where one breathes. */
function linesOf(v: number, a: number, b: number, gloss: Gloss): Unit[] {
  if (b - a < MOST) return [lineOf(v, a, b, gloss)];
  return pieces(v).flatMap(([x, y]) => (y < a || x > b ? [] : [lineOf(v, Math.max(a, x), Math.min(b, y), gloss)]));
}
/** A whole verse. */
export const versesOf = (v: number, gloss: Gloss) => linesOf(v, 0, wordsOf(v).length - 1, gloss);
/** `3 only|You`: three letters say “only”, the rest “You”. */
function apart(t: string, n: number) { let at = 0; return t.split('|').map((x) => { const m = /^(\d+) (.*)$/.exec(x), a = at; at = m ? a + +m[1] : n; return { say: m ? m[2] : x, a, b: at - 1 }; }); }
export function unitsOf(id: string, gloss: Gloss): Unit[] {
  const p = passageOf(AGAIN[id] ? '1:1-7' : id), said = PRAYER[id];
  if (said) return said.lines.map((l) => { const say = l.say.split(' / '), keys = l.keys.split(' / '); return { v: -1, whole: l.whole, from: l.from, items: words(l.ar).map((word, i) => ({ word, v: -1, w: i, keys: keys[i] ? [indexOf(keys[i])] : [], say: say[i] })) }; });
  if (!p) return [];
  const out: Unit[] = [];
  for (let y = p.from; y <= p.to; y++) {
    const v = idx(p.s, y), more = AGAIN[id]?.lines[y]?.split(' / '), lines = linesOf(v, p.words ? p.words[0] - 1 : 0, p.words ? p.words[1] - 1 : wordsOf(v).length - 1, gloss);
    if (more) for (const u of lines) for (const x of u.items) x.hangs = apart(more[x.w], x.word.clusters.length);
    out.push(...lines);
  }
  return out;
}
export const known = (k: number) => knows(A.words[k][0]);
/** Words that are not known yet, each where it is met first. `too`: others that count as such. */
export type Fresh = { k: number; unit: number; item: number }[];
export function freshOf(units: Unit[], too?: (k: number) => boolean): Fresh {
  const seen = new Set<number>(), out: Fresh = [];
  units.forEach((u, unit) => u.items.forEach((x, item) => { for (const k of x.keys) if (!seen.has(k) && (!known(k) || too?.(k))) { seen.add(k); out.push({ k, unit, item }); } }));
  return out;
}
/** Verses whose every word is known. */
export function open(): number[] {
  const yes = A.words.map((w) => knows(w[0])), out: number[] = [];
  for (let v = 0; v < A.lem.length; v++) if (lemOf(v).every((w) => w.every((k) => yes[k]))) out.push(v);
  return out;
}
/** The words of the course that come after the passages, the next ones first. */
export const later = () => { const out: number[] = []; for (let k = A.alone; k < A.taught; k++) if (!known(k)) out.push(k); return out; };
/** The line of a verse in which a word is shown when no passage does: its own example first. */
export function exampleOf(k: number, gloss: Gloss): Unit { const [v, w] = A.words[k][6]!.split('.').map(Number); return around(v, w, gloss); }
export function around(v: number, w: number, gloss: Gloss): Unit {
  const [a, b] = pieces(v).find(([x, y]) => w >= x && w <= y)!;
  return lineOf(v, a, b, gloss);
}
/** A line to recall a word in: with as few unknown words around it as there are, and not always the same. */
export function reviewOf(k: number, gloss: Gloss, rnd: () => number): Unit {
  const all = placesOf(k), step = Math.max(1, Math.floor(all.length / 300)), from = Math.floor(rnd() * step), best: { cost: number; v: number; w: number }[] = [];
  for (let i = from; i < all.length; i += step) {
    const [v, w] = all[i], [a, b] = pieces(v).find(([x, y]) => w >= x && w <= y)!, ks = lemOf(v).slice(a, b + 1), n = b - a + 1;
    best.push({ cost: ks.filter((x, j) => a + j !== w && !x.every(known)).length * 6 + Math.max(0, n - 8) + Math.max(0, 3 - n) * 2 + rnd() * 3, v, w });
  }
  const hit = best.reduce((x, y) => (y.cost < x.cost ? y : x));
  return around(hit.v, hit.w, gloss);
}

// --- questions
export const shuffle = <T,>(l: T[], rnd: () => number): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Always the same numbers from the same seed. */
export const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const bare = (t: string) => t.replace(/[^\u0621-\u064A]/g, '').replace(/[آأإٱ]/g, 'ا').replace(/ى/g, 'ي');
/** From 0 to 1: how much two words look alike. */
export function alike(a: string, b: string): number { const x = bare(a), y = [...bare(b)]; let n = 0; for (const c of x) { const i = y.indexOf(c); if (i >= 0) { n++; y.splice(i, 1); } } return (2 * n) / Math.max(1, x.length + bare(b).length); }
const wordsIn = (mean: string) => new Set(mean.toLowerCase().replace(/\(.*?\)/g, '').split(/[^a-z]+/).filter((x) => x.length > 2 && !['the', 'one', 'who', 'for', 'and', 'that', 'with', 'not'].includes(x)));
/** What is asked of every word again and again, worked out once. */
const kept = <T,>(f: (k: number) => T) => { let of: typeof A | null = null, all: T[] = []; return (k: number) => { if (of !== A) { of = A; all = []; } return (all[k] ??= f(k)); }; };
const meansOf = kept((k) => { const m = A.words[k][3]; return { words: wordsIn(m), label: label(m), brief: brief(m) }; });
/** Whether somebody who picks one of them for the other would be right as well. */
export const same = (a: number, b: number) => { const x = meansOf(a), y = meansOf(b); return a === b || x.label === y.label || x.brief === y.brief || [...y.words].some((w) => x.words.has(w)); };
/** Other words to choose from: of the same kind, met before or beside it, and one that looks alike. All of them can stand in the form `s`
 *  that the word has in its verse, and none says anything improper there. */
export function others(k: number, near: number[], n: number, rnd: () => number, s: Shape = null): number[] {
  const kindOf = (x: number) => { const w = A.words[x]; return w[4] === 'v' && !w[3].startsWith('to ') ? 'p' : w[4]; }, kind = kindOf(k), from = (many: number) => A.words.slice(0, A.taught).flatMap((w, i) => ((i < many || (kind === 'm' && w[4] === 'm') || near.includes(i) || knows(w[0])) && (s ? suits(k, i, s) : mayStand(k, i) && suits(k, i, s)) && !same(i, k) && !nearly(i, k) && meansOf(i).label.length < 34 ? [i] : []));
  // Beside some words few may stand among the first ones: then there are more to choose from.
  const pool = [70, 420, A.taught].map(from).find((l) => l.filter((x) => kindOf(x) === kind).length >= 10) ?? from(A.taught);
  const fit = (x: number) => (kindOf(x) === kind ? 1 : 'nam'.includes(kind) && 'nam'.includes(A.words[x][4]) ? 0.5 : 0) + (near.includes(x) ? 0.5 : 0) + rnd() * 0.9;
  const by = pool.map((x) => ({ x, f: fit(x) })).sort((a, b) => b.f - a.f), like = by.filter((o) => kindOf(o.x) === kind).map((o) => ({ ...o, l: alike(A.words[o.x][1], A.words[k][1]) })).sort((a, b) => b.l - a.l)[0];
  const out: number[] = [], told = new Set([says(k, s)]); // “grave” and “graves” are two words, but both are “the graves”
  for (const o of like && like.l > 0.55 ? [like, ...by] : by) { if (out.length >= n) break; const t = says(o.x, s); if (!told.has(t) && !out.some((y) => same(y, o.x) || nearly(y, o.x))) { out.push(o.x); told.add(t); } }
  return out.slice(0, n);
}
/** The right answer among three others, for the word `k` where it stands. */
export const optionsOf = (x: Item, k: number, near: number[], rnd: () => number): number[] => shuffle([k, ...others(k, near, 3, rnd, shapeOf(x, k))], rnd);
/** Whether a word is still new enough to be chosen from a few, and not recalled by itself. */
export const young = (k: number) => (traceOf(`w:${A.words[k][0]}`)?.n ?? 0) < 3;
