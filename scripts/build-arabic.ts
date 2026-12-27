// What the words of the Quran are made of: their parts, their form, their place in the sentence, and the word in the dictionary they
// belong to. Turns two open analyses into public/data/arabic.json. Run once; the result is committed.
// Usage: node scripts/build-arabic.ts <folder with the downloaded sources> <public/data>
// Needs morphology.txt (Quranic Arabic Corpus, GPL) and treebank.csv (Extended Quranic Treebank, CC BY 4.0), see the README.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clusters, splitBasmala, words } from '../src/lib/tajweed/text.ts';
import { isPassage, MOST_NEW, passageOf, PRAYER, ROUNDS } from '../src/lib/arabic/course.ts';

const [src, out] = process.argv.slice(2);
const q = JSON.parse(readFileSync(join(out, 'quran.json'), 'utf8')) as { surahs: { ayahs: number }[]; text: string[] };
/** Tanzil writes these as two words where the corpus has one: the place of the first. */
const SPLIT: Record<string, number> = { '2:181': 2, '8:6': 3, '13:37': 7, '37:130': 2 };
const keys: string[] = [], vs: string[][] = [];
q.surahs.forEach((s, i) => { for (let a = 1; a <= s.ayahs; a++) { keys.push(`${i + 1}:${a}`); vs.push(words(splitBasmala(i + 1, a, q.text[vs.length]).text).map((w) => w.text)); } });
/** The place of our word `j` in the corpus, from 1. */
const there = (k: string, j: number) => (SPLIT[k] !== undefined && j > SPLIT[k] ? j : j + 1);

// --- the parts of each word
interface Seg { form: string; pos: string; tags: string[]; n: number }
const segs = new Map<string, Seg[]>();
/** Mistakes in the corpus. They were found by holding each verb against its own letters and against the word by word translation. */
const FIX: Record<string, string> = {
  '2:186:11:1': 'PERF|VF:1|ROOT:دعو|LEM:دَعا|3MS', '7:17:2:2': 'IMPF|VF:1|ROOT:أتي|LEM:أَتَى|1S|MOOD:IND', '7:189:13:1': 'PERF|VF:5|ROOT:غشو|LEM:تَغَشَّى|3MS',
  ...Object.fromEntries(['7:190:2:1', '7:190:8:1', '9:75:6:1', '65:7:20:1'].map((k) => [k, 'PERF|VF:4|ROOT:أتي|LEM:آتَى|3MS'])), '7:190:4:1': 'PERF|VF:1|ROOT:جعل|LEM:جَعَلَ|3MD',
  ...Object.fromEntries(['3:152:18:1', '4:105:10:1', '8:43:8:1', '79:20:1:2'].map((k) => [k, 'PERF|VF:4|ROOT:رأي|LEM:أَرَيْ|3MS'])), '59:7:29:1': 'PERF|VF:1|ROOT:نهي|LEM:نَهَى|3MS',
  '69:25:9:1': 'IMPF|VF:4|PASS|ROOT:أتي|LEM:آتَى|1S|MOOD:JUS', '9:84:2:1': 'IMPF|VF:2|ROOT:صلو|LEM:صَلَّى|2MS|MOOD:JUS', '33:37:20:2': 'IMPF|VF:1|ROOT:خشي|LEM:خَشِيَ|2MS|MOOD:IND',
  '46:17:6:2': 'IMPF|VF:1|ROOT:وعد|LEM:وَعَدَ|2MD|MOOD:IND', '46:17:6:3': 'PRON|SUFF|2MD', '94:7:3:2': 'IMPV|VF:1|ROOT:نصب|LEM:نَصِبَ|2MS', '39:73:18:1': 'PERF|VF:1|ROOT:طيب|LEM:طابَ|2MP',
  // Verbs with a weak middle letter: مِتْنَا is “we died”, not a passive.
  ...Object.fromEntries(['16:88:7:1', '17:97:26:1', '18:13:10:2'].map((k) => [k, 'PERF|VF:1|ROOT:زيد|LEM:زادَ|1P'])), ...Object.fromEntries(['23:82:3:1', '37:16:2:1', '37:53:2:1', '50:3:2:1', '56:47:4:1'].map((k) => [k, 'PERF|VF:1|ROOT:موت|LEM:ماتَ|1P'])),
  '23:35:4:1': 'PERF|VF:1|ROOT:موت|LEM:ماتَ|2MP', '26:21:4:1': 'PERF|VF:1|ROOT:خوف|LEM:خافَ|1S', '17:35:4:1': 'PERF|VF:1|ROOT:كيل|LEM:كالُ|2MP', '3:159:5:1': 'PERF|VF:1|ROOT:لين|LEM:لِن|2MS', '11:55:3:2': 'IMPV|VF:1|ROOT:كيد|LEM:كِيدُ|2MP', '11:55:3:3': 'PRON|SUFF|2MP',
  // Two words that the corpus takes for one, because they are spelled alike or share a plural: غُلّ “shackle” is not غِلّ “ill will”.
  ...Object.fromEntries(Object.entries({ '7:157:27:3': 'MP|ACC', '13:5:17:2': 'MP|NOM', '34:33:24:2': 'MP|ACC', '36:8:5:1': 'MP|INDEF|ACC', '40:71:2:2': 'MP|NOM', '76:4:5:2': 'MP|INDEF|ACC' }).map(([k, t]) => [k, `ROOT:غلل|LEM:غُلّ|${t}`])),
  '38:33:5:3': 'ROOT:سوق|LEM:ساق|MP|GEN', '48:29:39:1': 'ROOT:سوق|LEM:ساق|MP|GEN', '34:19:5:1': 'ROOT:سفر|LEM:سَفَر|MP|GEN', '88:5:4:1': 'ACT_PCPL|VF:1|ROOT:أني|LEM:آن|F|INDEF|GEN|ADJ', '16:80:21:2': 'ROOT:شعر|LEM:شَعْر|MP|GEN',
  '52:32:3:1': 'ROOT:حلم|LEM:حِلْم|MP|NOM', '25:23:1:2': 'PERF|VF:1|ROOT:قدم|LEM:قَدِمَ|1P', '11:95:9:1': 'PERF|VF:1|ROOT:بعد|LEM:بَعِدَتْ|3FS',
  ...Object.fromEntries(['7:92:6:1', '11:68:3:1', '11:95:3:1'].map((k) => [k, 'IMPF|VF:1|ROOT:غني|LEM:غَنِيَ|3MP|MOOD:JUS'])), '10:24:37:1': 'IMPF|VF:1|ROOT:غني|LEM:غَنِيَ|3FS|MOOD:JUS',
  '19:23:1:2': 'PERF|VF:4|ROOT:جيأ|LEM:أَجاءَ|3MS', '33:59:8:1': 'IMPF|VF:4|ROOT:دنو|LEM:يُدْنِي|3FP|MOOD:IND', '58:22:8:1': 'IMPF|VF:3|ROOT:ودد|LEM:يُوادُّ|3MP|MOOD:IND',
  '42:18:17:1': 'IMPF|VF:3|ROOT:مري|LEM:تُمارِ|3MP|MOOD:IND', '53:12:1:3': 'IMPF|VF:3|ROOT:مري|LEM:تُمارِ|2MP|MOOD:IND', '53:55:4:1': 'IMPF|VF:6|ROOT:مري|LEM:تَمارَ|2MS|MOOD:IND', '54:36:4:2': 'PERF|VF:6|ROOT:مري|LEM:تَمارَ|3MP',
  '53:53:2:1': 'PERF|VF:4|ROOT:هوي|LEM:أَهْوَى|3MS',
  // ٱلسَّمَآءَ ٱلدُّنْيَا is “the nearest heaven”, not “the heaven of this world”.
  ...Object.fromEntries(['37:6:4:2', '41:12:13:2', '67:5:4:2'].map((k) => [k, 'ROOT:دنو|LEM:أَدْنَى|FS|ACC|ADJ'])), '8:42:4:2': 'ROOT:دنو|LEM:أَدْنَى|FS|GEN|ADJ',
  // Past taken for present, and the other way round.
  '9:74:20:1': 'PERF|VF:4|ROOT:غني|LEM:أَغْنَى|3MS', '79:32:2:1': 'PERF|VF:4|ROOT:رسو|LEM:أَرْسَى|3MS', '26:61:2:1': 'PERF|VF:6|ROOT:رأي|LEM:تَراءَتِ|3MS', '79:22:3:1': 'IMPF|VF:1|ROOT:سعي|LEM:سَعَى|3MS|MOOD:IND',
  '59:9:2:1': 'PERF|VF:5|ROOT:بوأ|LEM:يَتَبَوَّأُ|3MP', '59:9:2:2': 'PRON|SUFF|3MP',
};
/** Passive verbs without their mark (تُظْلَمُ “is wronged”), and active ones that carry it. */
const PASSIVE = new Set('9:35:7 18:29:20 21:47:7 28:58:10 36:54:3 37:47:7'.split(' ')), ACTIVE = new Set('5:31:7 7:27:14 29:18:2'.split(' '));
/** Whose verb it is, where the corpus errs: تَفْعَلُ is “you” as well as “she”, and تَفْعَلَا “you both” as well as “they both”. */
const WHOSE = new Map(Object.entries({
  '2MS': '4:105:13 4:113:28 7:23:9 7:150:32 9:40:20 9:49:7 10:42:6 10:43:6 10:78:3 10:94:20 10:95:2 10:99:11 11:17:27 11:36:14 11:46:12 16:127:7 20:131:2 21:89:7 23:27:27 25:45:2 25:52:2 26:87:2 26:213:2 27:70:2 27:80:3 27:88:3 28:19:14 28:45:13 28:56:3 28:76:24 28:86:3 28:86:13 28:87:14 28:88:2 29:8:15 31:15:13 36:10:6 37:56:5 38:22:19 39:19:7 39:46:10 41:39:4',
  '3FS': '3:120:2 3:120:6 9:50:2 9:50:6 9:55:2 9:85:2 11:87:4 11:113:6 21:80:5 21:103:5 48:25:22 58:1:6 60:3:2 63:4:3 63:9:5 69:18:4 88:11:2',
  '3FD': '3:122:6 28:23:15 35:41:7', '2MP': '4:171:4 5:77:5',
}).flatMap(([who, at]) => at.split(' ').map((k) => [k, who] as const)));
/** The analysis of one part of a word, put right. */
function tagsOf(k: string, n: string, pos: string, noted: string): string[] {
  const t = (FIX[`${k}:${n}`] ?? noted).split('|'), who = WHOSE.get(k), i = t.findIndex((x) => /^[123][MF]?[SDP]$/.test(x));
  if (pos === 'V' && PASSIVE.has(k)) t.splice(2, 0, 'PASS');
  if (pos === 'V' && ACTIVE.has(k)) t.splice(t.indexOf('PASS'), 1);
  // The ending of two or of many goes with its verb; whoever it happens to stays.
  if (who && i >= 0 && (pos === 'V' || (t[i] === '2D' && /[DP]$/.test(who)))) t[i] = who;
  return t;
}
for (const l of readFileSync(join(src, 'morphology.txt'), 'utf8').split('\n')) {
  const p = l.split('\t');
  if (p.length < 4) continue;
  const [s, a, w, n] = p[0].split(':'), k = `${s}:${a}:${w}`;
  if (!segs.has(k)) segs.set(k, []);
  segs.get(k)!.push({ form: p[1], pos: p[2], tags: tagsOf(k, n, p[2], p[3]), n: +n });
}
const tag = (g: Seg, name: string) => g.tags.find((t) => t.startsWith(`${name}:`))?.slice(name.length + 1) ?? '';
const pre = (g: Seg) => g.tags.includes('PREF'), suf = (g: Seg) => g.tags.includes('SUFF'), stem = (g: Seg) => !pre(g) && !suf(g);
/** مَا makes one new word of the one before it: إِنَّمَا is “only”, not “indeed” and “what”. Or it only strengthens it, as in إِمَّا “if”, and belongs to it. */
{
  const NEW: Record<string, string> = { 'إِنّ': 'إِنَّما', 'أَنّ': 'أَنَّما', 'كَأَنّ': 'كَأَنَّما', 'أَيْن': 'أَيْنَما', 'رُب': 'رُبَما' };
  for (const l of segs.values()) for (let i = l.length - 1; i > 0; i--) {
    const a = l[i - 1], b = l[i], of = tag(a, 'LEM').normalize(), own = NEW[of];
    if (!stem(a) || !stem(b) || tag(b, 'LEM').normalize() !== 'ما' || !(/^(PREV|SUP)$/.test(b.tags[0]) || of === 'أَيْن' || of === 'كُلَّما')) continue;
    l.splice(i - 1, 2, { ...a, form: a.form + b.form, tags: !own ? a.tags : a.tags.map((t) => (t.startsWith('LEM:') ? `LEM:${own}` : t === 'ACC' && /^[أإ]/.test(own) ? 'ONLY' : t)) });
  }
}
// Where the letters of an ending say something else than the case noted for it, the letters are right: أَبَا is never who does it.
{
  const RIGHT: Record<string, string> = { '9:10:10': 'NOM', '49:9:2': 'NOM', '7:160:18': 'NOM', '16:7:7': 'ACC', '17:16:7': 'ACC', '23:64:4': 'ACC', '38:45:6': 'ACC' };
  const OF = new Set('9:52:7 10:37:14 11:24:2 12:111:16 13:11:5 13:14:14 18:33:2 18:82:5 18:93:5 18:96:8 25:48:7 27:61:13 27:63:12 28:28:6 34:12:16 34:31:11 34:46:22 35:31:11 41:42:6 43:38:9 46:21:13 46:30:13 49:1:7 49:10:6 53:9:3 55:17:2 55:17:4 58:12:9'.split(' '));
  for (const [k, l] of segs) for (const g of l) {
    const i = g.tags.findIndex((t) => t === 'NOM' || t === 'ACC' || t === 'GEN');
    if (!stem(g) || g.pos !== 'N' || i < 0) continue;
    const f = g.form.replace(/[\u06D6-\u06ED\u0651\u0640]/g, ''), five = /^(أَب|أَخ|ذُو)$/.test(tag(g, 'LEM')), last = f.replace(/[\u064B-\u0652\u0670]/g, '').slice(-1);
    if (RIGHT[k]) g.tags[i] = RIGHT[k];
    else if (g.tags[i] === 'NOM' && g.tags.some((t) => /^[MF]?D$/.test(t)) && /\u064E[يى]\u0652?[\u0650ن]*$/.test(f)) g.tags[i] = OF.has(k) ? 'GEN' : 'ACC';
    else if (g.tags[i] === 'NOM' && five && !g.tags.some((t) => /^[MF]?D$/.test(t))) g.tags[i] = /[يى]/.test(last) ? 'GEN' : last === 'ا' && !/و\u0652?ا$/.test(f) ? 'ACC' : 'NOM';
  }
}
/** Letters that both spellings write. A stretched line that only carries a small alif is none. */
const letters = (t: string) => clusters(t).filter((c) => !(c.base === 'ـ' && c.marks.includes('\u0670') && !c.marks.includes('\u0654')));

const PRE: Record<string, string> = { CONJ: 'and', REM: 'and', CIRC: 'while', SUP: 'and', COM: 'with', DET: 'the', EMPH: 'surely', PRP: 'so', IMPV: 'let', FUT: 'will', INTG: 'ask', EQ: 'ask', ATT: 'look', VOC: 'o', RSLT: 'then', CAUS: 'then' };
function prefix(g: Seg): string {
  const c = g.form.replace(/[\u064B-\u0652\u0670\u0653]/g, ''), t = g.tags[0];
  if (c === 'ف') return 'then';
  if (t === 'P') return c === 'ب' ? 'by' : c === 'ك' ? 'like' : c === 'و' || c === 'ت' ? 'oath' : 'for';
  return PRE[t] ?? t.toLowerCase();
}
const CASE: Record<string, string> = { NOM: 'u', ACC: 'a', GEN: 'i' }, MOOD: Record<string, string> = { IND: 'u', SUBJ: 'a', JUS: 'o' }, TENSE: Record<string, string> = { PERF: 'past', IMPF: 'now', IMPV: 'do' };
const WHO = /^[123][MF]?[SDP]$/, SIZE = /^[MF]?[SDP]?$/;
/** Everything about the word itself, in a few letters: see src/lib/arabic/word.ts, which reads it. */
function core(g: Seg): string {
  const t = g.tags;
  if (g.pos === 'V') {
    const tense = TENSE[t.find((x) => TENSE[x])!], who = t.find((x) => WHO.test(x)) ?? '';
    return ['V', tense, tag(g, 'VF') || '1', who.toLowerCase(), MOOD[tag(g, 'MOOD')] ?? '', t.includes('PASS') ? 'p' : ''].join('.');
  }
  if (g.pos === 'P') return `P.${t[0].toLowerCase()}`;
  const kind = ['PN', 'PRON', 'DEM', 'REL', 'INTG', 'COND', 'T', 'LOC', 'IMPN'].find((x) => t.includes(x)) ?? '', from = t.includes('ACT_PCPL') ? 'doer' : t.includes('PASS_PCPL') ? 'done' : t.includes('VN') ? 'act' : '';
  const who = t.find((x) => WHO.test(x)) ?? '', size = t.find((x) => x && SIZE.test(x)) ?? '';
  return ['N', kind.toLowerCase(), (who || size).toLowerCase(), t.includes('INDEF') ? 'n' : '', CASE[t.find((x) => CASE[x])!] ?? '', t.includes('ADJ') ? 'adj' : '', from, from ? tag(g, 'VF') || '1' : ''].join('.');
}
const SUBJECT = new RegExp(/^(وا۟|وٓا۟|وْا۟|وُا۟|ون|وْن|و|وْ|تُم|تُمُ|تَ|تُ|تِ|تُما|تُنّ|نَ|نَا|نَٰ|نَآ|نَّا|نَّآ|نَّٰ|ا|آ|ىٰ|انِ|ا۟|ى|ىٓ|ي|ين|ينَ|ۥٓ?ا۟|ءُو)/.source.normalize());
const analyses: string[] = [], idOf = new Map<string, number>(), of: string[] = [];
const dict = new Map<string, { n: number; pos: string; places: [number, number][]; root: string }>(), lem: string[][][] = [];
let bent = 0;
keys.forEach((k, v) => {
  const L: string[][] = [];
  of.push(vs[v].map((text, j) => {
    const g = segs.get(`${k}:${there(k, j)}`) ?? [], second = SPLIT[k] !== undefined && j === SPLIT[k] + 1, first = SPLIT[k] === j;
    // Two words here and one there: each has a part of its own.
    const mine = first ? g.slice(0, -1) : second ? g.slice(-1) : g;
    const whole = clusters(text), real = whole.flatMap((c, i) => (c.base === 'ـ' && c.marks.includes('\u0670') && !c.marks.includes('\u0654') ? [] : [i]));
    const parts: [number, string][] = [], verb = mine.find((x) => stem(x) && x.pos === 'V'), who = verb?.tags.find((x) => WHO.test(x)) ?? '';
    let at = 0, own = false;
    for (const x of mine) {
      const from = real[Math.min(at, real.length - 1)];
      at += letters(x.form).length;
      if (pre(x)) parts.push([from, `+${prefix(x)}`]);
      else if (stem(x)) parts.push([from, core(x)]);
      else if (x.tags.includes('PRON')) {
        const p = x.tags.find((y) => WHO.test(y))!.toLowerCase(), doer = !!verb && !own && (p === who.toLowerCase() || (/D$/.test(who) && p === `${who[0]}d`)) && (SUBJECT.test(x.form.normalize()) || !x.form);
        if (doer) own = true;
        if (letters(x.form).length || x.form === '') parts.push([x.form ? from : -1, `${doer ? '=' : '-'}${p}`]);
      } else if (x.tags[0] === 'EMPH') parts.push([from, '-sure']);
      // The other endings belong to the word: ذَٰلِكَ, أَيُّهَا.
    }
    if (at !== real.length && !first && !second) bent++;
    const words_ = mine.filter(stem).map((x) => `${tag(x, 'LEM') || x.form}|${tag(x, 'ROOT')}`);
    words_.forEach((key, i) => { const e = dict.get(key) ?? { n: 0, pos: mine.filter(stem)[i].pos, places: [], root: key.split('|')[1] }; e.n++; e.places.push([v, j]); dict.set(key, e); });
    L.push(words_);
    const a = parts.map(([f, c]) => `${f}:${c}`).join(' ');
    if (!idOf.has(a)) { idOf.set(a, analyses.length); analyses.push(a); }
    return idOf.get(a)!.toString(36);
  }).join(' '));
  lem.push(L);
});
console.log('ways to be built', analyses.length, 'words whose letters differ in number', bent, 'words in the dictionary', dict.size);

// --- the place of a word in its sentence. The treebank says what it is, and the ending of the word, from the other source, has to
// agree. What does not agree is left out: a quiz must not ask about it.
interface Tok { s: string; t: number; loc: string; rel: string; ref: string }
const sentences = new Map<string, Map<number, Tok>>(), byLoc = new Map<string, Tok>();
{
  const [head, ...rows] = new TextDecoder('utf-16').decode(readFileSync(join(src, 'treebank.csv'))).split(/\r?\n/), at = head.split('\t'), col = (n: string) => at.indexOf(n);
  const S = col('sentence_id'), T = col('token_id'), L = col('location'), R = col('rel_label'), H = col('ref_token_id');
  for (const row of rows) {
    const x = row.split('\t');
    if (x.length < at.length) continue;
    const t: Tok = { s: x[S], t: +x[T], loc: x[L].replace(/[()]/g, ''), rel: x[R], ref: x[H] };
    if (!sentences.has(t.s)) sentences.set(t.s, new Map());
    sentences.get(t.s)!.set(t.t, t);
    if (t.loc !== '_') byLoc.set(t.loc, t);
  }
}
const INNA = new Set(['in', 'an', 'en', "'n", 'yin', "ka'ana", 'lakin', 'layt', 'la', 'lel']);
/** d doer, y the one it is done to in the passive, o object, g the second of two nouns (“of”), j after a small word, a describes,
 *  n what is said, t what it is said about; i and I the two with إِنَّ, k and K the two with كَانَ; h how, z in what, m truly. */
function roleOf(rel: string): string {
  const with_ = /<<(.*?)>>/.exec(rel)?.[1] ?? '';
  if (rel.startsWith('subj')) return INNA.has(with_) ? 'i' : 'k';
  if (rel.startsWith('pred')) return INNA.has(with_) ? 'I' : 'K';
  return { Subj: 'd', Pass: 'y', Obj: 'o', Poss: 'g', gen: 'j', Adj: 'a', Pred: 'n', circ: 'h', Spec: 'z', cog: 'm' }[rel] ?? '';
}
const ENDING: Record<string, string> = { d: 'u', y: 'u', o: 'a', g: 'i', j: 'i', n: 'u', t: 'u', i: 'a', I: 'u', k: 'u', K: 'a', h: 'a', z: 'a', m: 'a' };
const ours = (loc: string) => { const [s, a, w] = loc.split(':'), k = `${s}:${a}`, n = +w - 1; return { k, w: SPLIT[k] !== undefined && n > SPLIT[k] ? n + 1 : n }; };
const told = new Map<string, number>();
const role = keys.map((k, v) => vs[v].map((_, j) => {
  if (SPLIT[k] === j || SPLIT[k] === j - 1) return '-';
  const g = (segs.get(`${k}:${there(k, j)}`) ?? []).find(stem);
  if (!g || g.pos !== 'N') return '-';
  const t = byLoc.get(`${k}:${there(k, j)}:${g.n}`), all = t && sentences.get(t.s)!;
  if (!t || !all) return '-';
  let r = roleOf(t.rel), head: Tok | undefined = all.get(+t.ref);
  // What a sentence is about has no name there: it is the word that something is said of.
  if (!r && ['root', 'conj', 'sub', 'cond', 'rslt'].includes(t.rel)) { const news = [...all.values()].find((x) => x.rel === 'Pred' && +x.ref === t.t && x !== t); if (news) { r = 't'; head = news; } }
  if (!r) return '-';
  const ending = CASE[g.tags.find((x) => CASE[x])!];
  if (ending ? ENDING[r] && ENDING[r] !== ending : ENDING[r] && r !== 't' && r !== 'g' && r !== 'd') return '-';
  const h = head && head.loc !== '_' ? ours(head.loc) : null, by = h && h.k === k ? h.w - j : null;
  if (by === null && r !== 't') return '-'; // what it belongs to is not in this verse
  told.set(r, (told.get(r) ?? 0) + 1);
  return r + (by ?? '');
}).join(' '));
console.log('places in the sentence', [...told].sort((a, b) => b[1] - a[1]).map((x) => x.join(' ')).join(', '));

// --- the dictionary, written by hand: the words that the course can use, and in rest.tsv all the others.
interface Entry { show: string; now: string; mean: string }
const mine = new Map<string, Entry>(), rest = new Map<string, Entry>(), same = new Map<string, string>();
for (const [file, into] of [['words', mine], ['rest', rest]] as const) for (const l of readFileSync(new URL(`./arabic/${file}.tsv`, import.meta.url), 'utf8').split('\n')) {
  const [key, show, now, mean] = l.split('\t');
  if (!show) continue;
  if (!dict.has(key)) throw new Error(`${key} is not in the Quran`);
  if (show.startsWith('=')) same.set(key, show.slice(1)); else into.set(key, { show, now, mean });
}
const main = (key: string) => same.get(key) ?? key;
const count = new Map<string, number>(), seen: string[] = [];
for (const v of lem) for (const w of v) for (const key of new Set(w.map(main))) { if (!count.has(key)) seen.push(key); count.set(key, (count.get(key) ?? 0) + 1); }

// --- the order in which the words are met: first in the passages of the course, then those that open the most verses
const startOf = new Map(keys.map((k, i) => [k, i])), order: string[] = [], met = new Set<string>();
const meet = (list: string[]) => { const now = [...new Set(list.map(main))].filter((k) => !met.has(k)); for (const k of now) { if (!mine.has(k)) throw new Error(`${k} has no meaning written by hand`); met.add(k); order.push(k); } return now.length; };
for (const r of ROUNDS) for (const id of r.steps.filter(isPassage)) {
  const p = passageOf(id), said = PRAYER[id];
  let n = 0;
  if (p) for (let y = p.from; y <= p.to; y++) { const v = startOf.get(`${p.s}:${y}`)!; n += meet((p.words ? lem[v].slice(p.words[0] - 1, p.words[1]) : lem[v]).flat()); }
  else if (said) n = meet(said.lines.flatMap((l) => l.keys.split(' / ').filter(Boolean)));
  if (n > MOST_NEW) throw new Error(`${id} brings ${n} new words`);
}
const inPassages = order.length, open_ = lem.map((v) => new Set(v.flat().map(main).filter((k) => !met.has(k)))), of_ = new Map<string, number[]>();
open_.forEach((s, v) => s.forEach((k) => { const l = of_.get(k); if (l) l.push(v); else of_.set(k, [v]); }));
/** Words that stand in fewer places only have their meaning written by hand, for the examples of the rules. */
const OFTEN = 8;
const left = new Set([...mine.keys()].filter((k) => !met.has(k) && !same.has(k) && count.get(k)! >= OFTEN)), example = new Map<string, [number, number]>();
while (left.size) {
  // A word counts for a verse the more, the less is missing there.
  let best = '', top = -1;
  for (const k of left) { let s = 0; for (const v of of_.get(k) ?? []) s += 1 / open_[v].size ** 3; if (s > top) { top = s; best = k; } }
  left.delete(best); met.add(best); order.push(best);
  for (const v of of_.get(best) ?? []) open_[v].delete(best);
  // It is shown where the words around it are known, and in few words.
  let ex: [number, number] = [-1, -1], cost = 1e9;
  for (const v of of_.get(best) ?? []) { const n = lem[v].length, c = open_[v].size * 9 + Math.max(0, n - 9) * 1.5 + Math.max(0, 4 - n) * 4; if (c < cost) { cost = c; ex = [v, lem[v].findIndex((w) => w.some((k) => main(k) === best))]; } }
  example.set(best, ex);
}
const taught = order.length;
for (const k of [...new Set([...dict.keys()].map(main))].filter((k) => !met.has(k)).sort((a, b) => count.get(b)! - count.get(a)!)) order.push(k);
const at36 = new Map(order.map((k, i) => [k, i.toString(36)]));
const kind = (k: string) => { const e = dict.get(k)!, [v, j] = e.places[0], g = (segs.get(`${keys[v]}:${there(keys[v], j)}`) ?? []).find((x) => stem(x) && `${tag(x, 'LEM') || x.form}|${tag(x, 'ROOT')}` === k); return e.pos === 'V' ? 'v' : e.pos === 'P' ? 'p' : g?.tags.includes('PN') ? 'm' : ['PRON', 'DEM', 'REL', 'INTG', 'COND', 'T', 'LOC'].some((x) => g?.tags.includes(x)) ? 'p' : g?.tags.includes('ADJ') ? 'a' : 'n'; };
const entries = order.map((k) => { const e = mine.get(k) ?? rest.get(k), ex = example.get(k); if (!e) throw new Error(`${k} has no entry in rest.tsv`); return [k, e.show, e.now, e.mean, kind(k), count.get(k), ...(ex ? [ex.join('.')] : [])]; });
const data = {
  forms: analyses, of, role, lem: lem.map((v) => v.map((w) => w.map((k) => at36.get(main(k))).join('+')).join(' ')),
  /** So many words are in the course, and from here on they come by themselves and not in a passage. */
  taught, alone: inPassages,
  words: entries,
};
writeFileSync(join(out, 'arabic.json'), JSON.stringify(data));
const opened = (n: number) => { const s = new Set(order.slice(0, n)); return lem.filter((v) => v.every((w) => w.every((k) => s.has(main(k))))).length; };
console.log(`${inPassages} words in passages, ${taught} in the course, ${order.length} in all`);
console.log('verses open after so many words', [50, 100, 200, 300, inPassages, 800, 1000, taught].map((n) => `${n}: ${opened(n)}`).join(', '));
console.log('places covered', (order.slice(0, taught).reduce((n, k) => n + count.get(k)!, 0) / order.reduce((n, k) => n + count.get(k)!, 0) * 100).toFixed(1) + ' %');
