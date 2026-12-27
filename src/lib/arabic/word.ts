// What scripts/build-arabic.ts found out about every word of the Quran: its parts, its form, its place in the sentence and its entry
// in the dictionary. And the same in English, word for word: خَلَقْنَا is “we created”.
import { english, type English, useLazy, useMissing, wordsOf } from '../quran.ts';
import { useRemote, WORDS } from '../remote.ts';

/** `key` is `lemma|root`, `now` the present form of a verb, `ex` a place where it stands among known words. Their order is that of the course. */
export type Row = [key: string, show: string, now: string, mean: string, kind: 'v' | 'n' | 'a' | 'm' | 'p', count: number, ex?: string];
export interface Data { forms: string[]; of: string[]; role: string[]; lem: string[]; taught: number; alone: number; words: Row[] }
export let A: Data = null!;
export const setArabic = (d: Data) => (A = d);
export function useArabic(wanted = true): Data | null { const d = useLazy<Data>(wanted ? 'data/arabic.json' : null); if (d && A !== d) A = d; return d; }
/** What the course needs did not come: this asks for it again. */
export function useNoCourse(): (() => void) | null { const data = useMissing('data/arabic.json'), words = useRemote(WORDS); return data || words.is === 'failed' ? () => { data?.(); words.bring(); } : null; }

// --- the parts of a word
/** From letter `a` to letter `b` of the word. `code`: see `core` in scripts/build-arabic.ts. */
export interface Part { a: number; b: number; code: string }
export type Tense = 'past' | 'now' | 'do';
export interface Verb { tense: Tense; form: number; who: string; mood: string; passive: boolean }
export interface Noun { kind: string; size: string; indefinite: boolean; ending: '' | 'u' | 'a' | 'i'; adj: boolean; from: '' | 'doer' | 'done' | 'act'; form: number }
const cache = new Map<number, Part[][]>();
export function partsOf(v: number, w: number): Part[] {
  let all = cache.get(v);
  if (!all) {
    const ws = wordsOf(v), ids = A.of[v].split(' ');
    all = ws.map((x, j) => {
      const list = A.forms[parseInt(ids[j], 36)].split(' ').flatMap((p) => { const i = p.indexOf(':'), at = +p.slice(0, i); return p && at >= 0 ? [{ at, code: p.slice(i + 1) }] : []; });
      return list.map((p, k) => { const next = list.slice(k + 1).find((y) => y.at > p.at); return { a: k ? p.at : 0, b: next ? next.at - 1 : x.clusters.length - 1, code: p.code }; });
    });
    if (cache.size > 400) cache.clear();
    cache.set(v, all);
  }
  return all[w];
}
export const lettersOf = (v: number, w: number, p: Part) => { const x = wordsOf(v)[w]; return x.text.slice(x.clusters[p.a].from, x.clusters[p.b].to); };
export const isStem = (p: Part) => /^[VNP]/.test(p.code);
export const stemOf = (v: number, w: number) => partsOf(v, w).find(isStem);
export function verbOf(p: Part | undefined): Verb | null { if (p?.code[0] !== 'V') return null; const [, tense, form, who, mood, passive] = p.code.split('.'); return { tense: tense as Tense, form: +form, who, mood, passive: passive === 'p' }; }
export function nounOf(p: Part | undefined): Noun | null { if (p?.code[0] !== 'N') return null; const [, kind, size, n, ending, adj, from, form] = p.code.split('.'); return { kind, size, indefinite: n === 'n', ending: ending as Noun['ending'], adj: adj === 'adj', from: from as Noun['from'], form: +form || 1 }; }
/** The words of the dictionary in it: mostly one, two in مِمَّا. */
export const entriesOf = (v: number, w: number): number[] => (lemOf(v)[w] ?? []);
const lems = new Map<number, number[][]>();
export function lemOf(v: number): number[][] {
  let l = lems.get(v);
  if (!l) { l = A.lem[v].split(' ').map((x) => (x ? x.split('+').map((y) => parseInt(y, 36)) : [])); if (lems.size > 7000) lems.clear(); lems.set(v, l); }
  return l;
}
/** Its place in the sentence, and the word that it belongs to. Letters: see `roleOf` in scripts/build-arabic.ts. */
export function roleOf(v: number, w: number): { role: string; to: number } | null { const r = A.role[v].split(' ')[w]; return !r || r === '-' ? null : { role: r[0], to: w + (r.length > 1 ? +r.slice(1) : 0) }; }

// --- in English
/** The first meaning, without remarks: “to come; with بِ: to bring” is “come”. Where `say` stands under the word, the one that fits there. */
export function brief(mean: string, say?: string): string {
  const { all, at } = sense(mean, say), verb = all[0].startsWith('to '), means = all[at].replace(/^.*?: ?/, '').replace(/\(.*?\)/g, '').split(',').map((x) => (verb ? `to ${x.trim().replace(/^to /, '')}` : x));
  return means[fitting(means, say)].replace(/^to (?=(hard|ashamed)$)/, 'be ').replace(/^to /, '').replace(/ +/g, ' ').trim(); // “to be great, hard”
}
/** The senses of a word, one after another: “eye; spring”. What only holds in some phrase begins with it: “with بِ: to bring”. */
const sensesOf = (mean: string) => mean.split(';').map((x) => x.trim());
const PAST: Record<string, string> = Object.fromEntries('bear bore borne,become became become,beget begot begotten,begin began begun,bring brought brought,break broke broken,build built built,buy bought bought,cast cast cast,choose chose chosen,come came come,cut cut cut,do did done,drink drank drunk,eat ate eaten,fall fell fallen,feed fed fed,feel felt felt,fight fought fought,find found found,forbid forbade forbidden,forget forgot forgotten,forgive forgave forgiven,get got got,give gave given,go went gone,grow grew grown,have had had,hear heard heard,hide hid hidden,hold held held,hurt hurt hurt,keep kept kept,know knew known,lead led led,leave left left,let let let,lie lied lied,lose lost lost,make made made,meet met met,overcome overcame overcome,pay paid paid,put put put,read read read,repay repaid repaid,ride rode ridden,say said said,see saw seen,seek sought sought,send sent sent,set set set,shake shook shaken,show showed shown,sit sat sat,speak spoke spoken,spend spent spent,split split split,spread spread spread,stand stood stood,strike struck struck,strive strove striven,swear swore sworn,take took taken,teach taught taught,tell told told,think thought thought,throw threw thrown,understand understood understood,write wrote written,blow blew blown,flee fled fled,sleep slept slept,drive drove driven,sell sold sold,steal stole stolen,arise arose arisen,beat beat beaten,bind bound bound,bite bit bitten,burst burst burst,catch caught caught,cling clung clung,dig dug dug,draw drew drawn,fly flew flown,forsake forsook forsaken,hamstring hamstrung hamstrung,hang hung hung,lay laid laid,lend lent lent,overtake overtook overtaken,rise rose risen,run ran run,shed shed shed,shine shone shone,shrink shrank shrunk,sink sank sunk,slit slit slit,swim swam swum,tear tore torn,tread trod trodden,weep wept wept,win won won,withdraw withdrew withdrawn'.split(',').map((x) => { const [a, b, c] = x.split(' '); return [a, `${b} ${c}`]; }));
/** From the forms of these verbs to the verb. */
export const FORMS = new Map(Object.entries(PAST).flatMap(([a, x]) => x.split(' ').map((y): [string, string] => [y, a])));
const TWICE = new Set('stop plot permit submit commit admit rebel travel fulfil stir worship bar compel confer drag eavesdrop emit equip flog lag level plan prefer quarrel repel sin slip spur strip wrap'.split(' '));
const ed = (v: string) => (v.endsWith('e') ? `${v}d` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ied` : TWICE.has(v) ? `${v}${v[v.length - 1]}ed` : `${v}ed`);
const parted = (v: string): [string, string] => { const i = v.indexOf(' '); return i < 0 ? [v, ''] : [v.slice(0, i), v.slice(i)]; };
export const past = (v: string) => { const [a, r] = parted(v); return (a === 'be' ? 'was' : PAST[a]?.split(' ')[0] ?? ed(a)) + r; };
export const done = (v: string) => { const [a, r] = parted(v); return (a === 'be' ? 'been' : PAST[a]?.split(' ')[1] ?? ed(a)) + r; };
export const does = (v: string) => { const [a, r] = parted(v); return (a === 'be' ? 'is' : a === 'have' ? 'has' : /[^aeiou]y$/.test(a) ? `${a.slice(0, -1)}ies` : /(s|sh|ch|x|z|o)$/.test(a) ? `${a}es` : `${a}s`) + r; };

const SMALL = new Set('the a an of to in on at by for from with and or is are was be been it its he him his she her they them their you your we us our i my me one who that this these those which what will would may let make made give gave take do does did have has had all as'.split(' '));
const stemmed = (w: string) => (w.length > 4 ? w.replace(/(?<=...)(ies|ing|ed|es|s|ly|e)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
const near = (a: string, b: string) => { let n = 0; while (n < a.length && a[n] === b[n]) n++; return a === b || n > 6 || n >= Math.max(3, Math.min(a.length, b.length) - 1); };
const wordsIn = (t: string) => t.toLowerCase().split(/[^a-z'’]+/).filter((x) => x && !SMALL.has(x)).map((x) => (/^(no|none|nothing|unless)$/.test(x) ? 'not' : x));
/** The one of several senses that a verse is about: it shares the most words with what stands under it there, and the same word
 *  counts for more than a similar one. What stands in [ ] only helps to find it. */
function fitting(all: string[], say = ''): number {
  const told = wordsIn(say).map(stemmed), verb = all[0].startsWith('to ');
  if (all.length < 2 || !told.length) return 0;
  const fits = all.map((m) => {
    const own = m.replace(/^.*?:/, '').replace(/\(.*?\)/g, '').split(/[,[\]]/).flatMap((x) => { const w = wordsIn(x.replace(/^ *to /, '')); return verb || / *to /.test(x) ? w.flatMap((y) => [y, past(y), done(y)]) : w; }).map(stemmed);
    return told.reduce((n, x) => n + (own.includes(x) ? 1.5 : own.some((y) => near(x, y)) ? 1 : 0), 0);
  });
  return fits.indexOf(Math.max(...fits));
}
/** Which of the senses of a word is meant where `say` stands under it, and all of them. */
export function sense(mean: string, say?: string): { all: string[]; at: number } { const all = sensesOf(mean); return { all: all.map((x) => x.replace(/ ?\[.*?\]/g, '')), at: fitting(all, say) }; }
/** On a button: what is meant there, but no remarks about forms. */
export const label = (mean: string, say?: string) => { const { all, at } = sense(mean, say); return all[at].replace(/^.*?: ?/, '').replace(/ ?\((plural |[^)]*[\u0600-\u06FF]).*?\)/, '').trim(); };

/** Who does it, whose it is, and whom. The same letters as in the analysis: 3mp is “they”. */
export const SUBJECT: Record<string, string> = { '3ms': 'he', '3fs': 'she', '3mp': 'they', '3fp': 'they', '3d': 'they both', '3md': 'they both', '3fd': 'they both', '2ms': 'you', '2fs': 'you', '2mp': 'you all', '2fp': 'you all', '2d': 'you both', '2md': 'you both', '2fd': 'you both', '1s': 'I', '1p': 'we' };
export const OBJECT: Record<string, string> = { ...SUBJECT, '3ms': 'him', '3fs': 'her', '3mp': 'them', '3fp': 'them', '3d': 'them both', '3md': 'them both', '3fd': 'them both', '1s': 'me', '1p': 'us' };
export const OWNER: Record<string, string> = { ...SUBJECT, '3ms': 'his', '3fs': 'her', '3mp': 'their', '3fp': 'their', '3d': 'their (both)', '3md': 'their (both)', '3fd': 'their (both)', '2ms': 'your', '2fs': 'your', '2mp': 'your (all)', '2fp': 'your (all)', '2d': 'your (both)', '2md': 'your (both)', '1s': 'my', '1p': 'our' };
const SELF: Record<string, string> = { '3ms': 'himself', '3fs': 'herself', '2ms': 'yourself', '2fs': 'yourself', '1s': 'myself', '1p': 'ourselves' };
const self = (t: string, who: string) => t.replace('oneself', SELF[who] ?? (who[0] === '2' ? 'yourselves' : 'themselves')).replace(/one[’']s\b/, (OWNER[who] ?? 'his').replace(/ \(.*/, ''));
const APART = /^(make|let|give|bring|take|push|throw|stir|send|turn|put|wipe|pay|lead|measure|mix|cut|hold|pull|keep|drive|spread|explain|do) /, AFTER = / (with|on|from|of|to|for|in|over|into|before|by)$/;
const WITH: Record<string, string> = { 'let in': 'let * in', 'ask forgiveness': 'ask * for forgiveness', 'ask permission': 'ask * for permission', 'ask for help': 'ask * for help', 'ask for water': 'ask * for water', 'ask for food': 'ask * for food', 'make a covenant': 'make a covenant with *', 'bestow a favour': 'bestow a favour on *', 'have power': 'have power over *', 'be certain': 'be certain of *',
  come: 'come to *', 'call out': 'call out to *', 'take for oneself': 'take * for oneself', 'give good news': 'give * good news', 'give shelter': 'give * shelter', 'give time': 'give * time', 'take in death': 'take * in death', 'take to task': 'take * to task',
  'be pleased': 'be pleased with *', 'be of use': 'be of use to *', 'be enough': 'be enough for *', 'favour over': 'favour *', 'want it sooner': 'ask * to hurry', 'feel safe': 'feel safe from *', 'speak the truth': 'tell * the truth', look: 'look at *', listen: 'listen to *', disbelieve: 'disbelieve in *',
  believe: 'believe in *', 'make up': 'make * up', 'make a duty': 'make * a duty', 'make last forever': 'make * last forever', 'bear witness': 'be there to see *', 'say farewell': 'say farewell to *', hope: 'hope for *', 'keep up': 'keep * up', 'have mercy': 'have mercy on *', 'be bad': 'distress *', 'be just': 'balance *', 'use reason': 'understand *', 'be ungrateful': 'be ungrateful to *', 'go beyond the limits': 'go beyond *',
  argue: 'argue with *', strive: 'strive against *', appear: 'climb over *', 'spread corruption': 'corrupt *', 'count over': 'count * over', 'worship others beside Allah': 'worship * beside Allah' };
/** The verb with the one it is done to where English has them: “bring them out”, “have mercy on them”, “ask him for water”. */
export const place = (verb: string, whom: string): string => (!whom ? verb : WITH[verb] ? WITH[verb].replace('*', whom) : /^be (?!mindful)/.test(verb) && !AFTER.test(verb) ? verb : APART.test(verb) && !AFTER.test(verb) ? verb.replace(' ', ` ${whom} `) : `${verb} ${whom}`);
const many = (who: string) => !/s$/.test(who) || who[0] === '2';
/** `not`: the small word before the verb, in Arabic letters without signs. */
export function clause(says: string, { tense, who, passive }: Pick<Verb, 'tense' | 'who' | 'passive'>, not = ''): string {
  const verb = self(says, who), he = SUBJECT[who] ?? '', [a, r] = parted(verb), be = a === 'be', was = many(who) ? 'were' : 'was', is = who === '1s' ? 'am' : many(who) ? 'are' : 'is';
  if (tense === 'do') return `${verb}!`;
  if (not === 'لا' && who[0] === '2' && tense === 'now') return `do not ${verb}!`;
  if (not === 'لن') return `${he} will not ${passive ? `be ${done(verb)}` : verb}`;
  const old = tense === 'past' || not === 'لم';
  if (passive) return `${he} ${old ? was : is}${not ? ' not' : ''} ${done(verb)}`;
  if (be) return `${he} ${old ? was : is}${not ? ' not' : ''}${r}`;
  if (not) return `${he} ${old ? 'did' : who[0] === '3' && /s$/.test(who) ? 'does' : 'do'} not ${verb}`;
  return `${he} ${old ? past(verb) : who[0] === '3' && /s$/.test(who) ? does(verb) : verb}`;
}
const JOINED: Record<string, string> = { and: 'and', then: 'so', while: 'while', with: 'with', the: 'the', surely: 'surely', so: 'so that', let: 'let', will: 'will', ask: '(question)', look: 'look:', o: 'O', by: 'by, with', like: 'like', oath: 'by', for: 'for, to' };
/** What a part means on its own. `say`: what the whole word says there. */
export function meant(v: number, w: number, p: Part, say?: string): string {
  const code = p.code;
  if (code[0] === '+') return JOINED[code.slice(1)] ?? code.slice(1);
  if (code === '-sure') return 'surely';
  const all = partsOf(v, w), verb = verbOf(all.find(isStem)), noun = nounOf(all.find(isStem));
  if (code[0] === '=') return SUBJECT[code.slice(1)] ?? '';
  if (code[0] === '-') return (noun && !noun.kind ? OWNER : all.some((x) => x.code === 'P.acc') ? SUBJECT : OBJECT)[code.slice(1)] ?? '';
  const k = all.filter(isStem).indexOf(p), e = A.words[entriesOf(v, w)[k]];
  if (!e) return '';
  if (e[4] !== 'v') return label(e[3], say);
  if (!verb || !e[3].startsWith('to ')) return brief(e[3], say);
  const own = all.some((x) => x.code[0] === '='), said = clause(brief(e[3], say), verb);
  return own && verb.tense !== 'do' ? said.replace(SUBJECT[verb.who], '').trim() : said;
}
/** What a whole verb says, with who does it and whom: “he created them”. */
export function saysVerb(v: number, w: number, change: Partial<Verb> = {}, not = ''): string | null {
  const all = partsOf(v, w), at = all.findIndex(isStem), verb = verbOf(all[at]), e = A.words[entriesOf(v, w)[0]];
  if (!verb || !e?.[3].startsWith('to ')) return null;
  const whom = all.slice(at + 1).find((p) => /^-\d/.test(p.code));
  return clause(place(brief(e[3]), whom ? OBJECT[whom.code.slice(1)] : ''), { ...verb, ...change }, not);
}

// --- where a word stands
let index: { of: Data; places: number[][]; byKey: Map<string, number> } | null = null;
const lookup = () => {
  if (index?.of === A) return index;
  const places: number[][] = A.words.map(() => []);
  for (let v = 0; v < A.lem.length; v++) lemOf(v).forEach((ks, w) => { for (const k of ks) places[k].push(v * 1000 + w); });
  return (index = { of: A, places, byKey: new Map(A.words.map((x, i) => [x[0].normalize(), i])) });
};
/** All places of a word of the dictionary. */
let shares: { of: English; own: Map<number, string> } | null = null;
/** What each word says by itself: its share, where the word-by-word translation has one phrase for some of them. */
export function eachBy(gloss: (v: number, w: number) => string): (v: number, w: number) => string {
  if (english && shares?.of !== english) { shares = { of: english, own: new Map() }; for (const [k, t] of Object.entries(english.said)) { const [v, a] = k.split('.').map(Number); t.split('|').forEach((x, i) => shares!.own.set(v * 1000 + a + i, x)); } }
  const own = shares?.own;
  return (v, w) => own?.get(v * 1000 + w) ?? gloss(v, w);
}
export const placesOf = (k: number): [v: number, w: number][] => lookup().places[k].map((x) => [Math.floor(x / 1000), x % 1000]);
export const indexOf = (key: string) => lookup().byKey.get(key.normalize()) ?? -1;
