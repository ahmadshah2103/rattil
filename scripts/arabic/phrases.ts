// The word-by-word translation puts one phrase under two words now and then, “Allah has promised” under وَعَدَ and under ٱللَّهُ.
// Whoever learns words would learn the wrong ones from it, so each word gets its share: by what it means, and by hand (phrases.tsv).
import { readFileSync } from 'node:fs';
import { ref, wordsOf } from '../../src/lib/quran.ts';
import { A, brief, does, done, entriesOf, isStem, nounOf, OBJECT, OWNER, partsOf, past, SUBJECT, verbOf } from '../../src/lib/arabic/word.ts';

export interface Phrase { v: number; a: number; b: number; say: string }
const flat = (t: string) => t.replace(/[()[\]!,.?"“”;:']/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const letters = (t: string) => t.normalize('NFC').replace(/[^\u0621-\u064A\u0670\u0671]/g, '');
/** The phrases that stand under more than one word. A word that the verse itself says twice is none. */
export function phrasesOf(gloss: string[][]): Phrase[] {
  const out: Phrase[] = [];
  gloss.forEach((g, v) => {
    const ws = wordsOf(v);
    for (let a = 0; a < g.length; a++) {
      const t = flat(g[a]);
      let b = a;
      while (t && b + 1 < g.length && flat(g[b + 1]) === t) b++;
      if (b > a && !(b === a + 1 && letters(ws[a].text) === letters(ws[b].text))) out.push({ v, a, b, say: g[a] });
      a = b;
    }
  });
  return out;
}

const stem = (t: string) => { const x = t.toLowerCase().replace(/[^a-z']/g, '').replace(/'s?$/, ''); return x.length > 4 ? x.replace(/ies$/, 'y').replace(/(ing|ed|es|s|ly)$/, '').replace(/e$/, '') : x.replace(/s$/, ''); };
const LIGHT = new Set('the a an of is are was were be been am has have had will would shall do does did may let'.split(' '));
const NAMES: Record<string, string> = Object.fromEntries('musa moses,isa jesus,ibrahim abraham,nuh noah,dawud david,sulaiman solomon,yusuf joseph,yaqub jacob,harun aaron,firaun pharaoh,maryam mary,ishaq isaac,yahya john,zakariya zechariah,shaitaan devil'.split(',').map((x) => x.split(' ').map(stem)));
const FRONT: Record<string, string> = { and: 'and', then: 'so then and', while: 'while and', with: 'with in by for of to', surely: 'surely indeed', so: 'that to so', for: 'for to', like: 'like as', ask: 'do did is are will', o: 'o', oath: 'by', will: 'will', let: 'let' };
/** English words that may stand for a word: those that tell it from others, and small ones. */
function tellsOf(v: number, w: number) {
  const strong = new Set<string>(), weak = new Set<string>(), all = partsOf(v, w), at = all.findIndex(isStem), verb = verbOf(all[at]), noun = nounOf(all[at]);
  for (const k of entriesOf(v, w)) for (const one of A.words[k][3].replace(/\(.*?\)/g, ' ').split(/[;,]/)) {
    const t = one.trim().replace(/^to /, '');
    for (const x of t.split(' ')) if (x && !/^allah$/i.test(x)) (LIGHT.has(x) || (t.includes(' ') && /^(to|in|on|from|with|for|by|not|what|who|that|when|oneself)$/.test(x)) ? weak : strong).add(stem(x));
    if (one.trim().startsWith('to ')) for (const f of [past, done, does]) strong.add(stem(f(t).split(' ')[0]));
  }
  if (entriesOf(v, w).some((k) => A.words[k][3] === 'Allah')) strong.add('allah');
  for (const x of (SUBJECT[verb?.who ?? ''] ?? '').split(' ')) if (x) weak.add(x);
  for (const p of all) {
    if (p.code[0] === '+') for (const x of (FRONT[p.code.slice(1)] ?? '').split(' ')) if (x) weak.add(x);
    if (/^[-=]\d/.test(p.code)) for (const T of p.code[0] === '=' ? [SUBJECT] : noun && !noun.kind ? [OWNER] : [OBJECT, SUBJECT]) for (const x of (T[p.code.slice(1)] ?? '').replace(/[()]/g, '').split(' ')) weak.add(x);
  }
  return { strong, weak };
}
/** What a word says by itself, where the phrase has nothing for it. */
function alone(v: number, w: number): string {
  const all = partsOf(v, w), at = all.findIndex(isStem), verb = verbOf(all[at]), noun = nounOf(all[at]), e = A.words[entriesOf(v, w)[0]], one = /s$/.test(verb?.who ?? '') && verb!.who[0] !== '2';
  if (verb && e?.[1] === 'كَانَ') return verb.tense === 'past' ? (one ? 'was' : 'were') : verb.who === '1s' ? 'am' : one ? 'is' : 'are';
  const front = all.slice(0, Math.max(0, at)).filter((p) => p.code !== '+the').map((p) => ({ and: 'and', then: 'so', with: 'with', for: 'for', surely: 'surely', like: 'like', o: 'O', so: 'so that' })[p.code.slice(1)] ?? ''), end = all.slice(at + 1).find((p) => /^-\d/.test(p.code)), say = e ? brief(e[3]) : '';
  return [...front, ...(noun && end && !noun.kind ? [OWNER[end.code.slice(1)], say] : [say, end ? OBJECT[end.code.slice(1)] : ''])].filter(Boolean).join(' ');
}
const BY_HAND = new Map(readFileSync(new URL('phrases.tsv', import.meta.url), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => { const [k, say] = l.split('\t'); return [k.normalize('NFC'), say.split('|').map((x) => x.trim())] as const; }));
export const used = new Set<string>();
/** The phrase, shared out among its words. */
export function share({ v, a, b, say }: Phrase): string[] {
  const n = b - a + 1, place = `${ref(v)}/${a + 1}`, key = wordsOf(v).slice(a, b + 1).map((x) => letters(x.text)).join(' '), hand = BY_HAND.has(place) ? place : BY_HAND.has(key) ? key : '';
  if (hand) { used.add(hand); const l = BY_HAND.get(hand)!; if (l.length !== n) throw new Error(`${hand}: ${n} words, ${l.length} meanings`); return l; }
  const bits = say.replace(/[,.]+$|\.'$/, '').match(/\([^)]*\)|\[[^\]]*\]|[^\s()[\]]+/g) ?? [], tells = Array.from({ length: n }, (_, i) => tellsOf(v, a + i)), words = bits.map((t) => t.replace(/[()[\]]/g, '').split(' ').map((x) => x.toLowerCase()));
  // “after it” for مِنۢ بَعْدِهِۦ: “from” is not there in English.
  if (A.words[entriesOf(v, a)[0]]?.[1] === 'مِن' && !words.some((l) => /^(from|any)$/.test(l[0]))) { const and = partsOf(v, a).some((p) => p.code === '+and'), one = say.replace(/[,. ]+$/, ''); return [and ? 'and from' : 'from', ...(n === 2 ? [and ? one.replace(/^and /i, '') : one] : /^((?:other than|instead of|\S+)) ?(.*)$/i.exec(one)!.slice(1).map((x) => x || '(what)'))]; }
  // First the words that can only be the one of them, then pronouns and small words that are joined to one of them.
  const to = words.map((l) => { for (const x of l) if (!LIGHT.has(x)) { const i = tells.findIndex((s) => s.strong.has(NAMES[stem(x)] ?? stem(x)) || s.strong.has(stem(x))); if (i >= 0) return i; } return -1; });
  words.forEach((l, j) => { const x = l.join(' ').replace(/[^a-z]/g, ''); if (to[j] >= 0 || LIGHT.has(x)) return; const hits = tells.flatMap((s, i) => (s.weak.has(x) ? [i] : [])); if (hits.length) to[j] = j === 0 ? hits[0] : hits[hits.length - 1]; });
  // What nobody claims belongs to the word that has nothing yet.
  const none = tells.flatMap((_, i) => (to.includes(i) ? [] : [i])), heavy = words.flatMap((l, j) => (to[j] < 0 && !l.every((x) => LIGHT.has(x)) ? [j] : []));
  if (none.length) heavy.forEach((j, i) => { to[j] = none[Math.min(none.length - 1, i)]; });
  // The rest goes with the word that follows it, or else with the one before.
  for (let j = to.length - 1; j >= 0; j--) if (to[j] < 0) to[j] = to[j + 1] ?? -1;
  for (let j = 0; j < to.length; j++) if (to[j] < 0) to[j] = j ? to[j - 1] : 0;
  return tells.map((_, i) => bits.filter((_, j) => to[j] === i).join(' ') || alone(v, a + i));
}
export const unused = () => [...BY_HAND.keys()].filter((k) => !used.has(k));
