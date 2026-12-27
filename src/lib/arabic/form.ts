// A meaning in the form in which its word stands. كَفَرُوا۟ is not “to disbelieve” but “they disbelieved”, and قُلُوبِهِمْ is not “heart” but
// “their hearts”. All answers to choose from take the same form, so that it does not tell which of them is right.
import type { Item } from './passage.ts';
import { isName, otherName, sayName } from './names.ts';
import { mayStand, mayStandWith, toneOf, type Whose } from './tone.ts';
import { A, brief, clause, does, done, entriesOf, isStem, label, nounOf, OBJECT, OWNER, partsOf, past, place, roleOf, stemOf, SUBJECT, verbOf, type Verb } from './word.ts';

interface Doing {
  verb: Verb;
  /** How English calls the one who does it. '': he is named beside the verb, and “said” is all it says. */
  he: string;
  /** What is joined to it and changes it. */
  by: '' | 'will' | 'let';
  whom: string;
  doer: Whose;
  him: Whose;
}
interface Thing { many: 1 | 2 | 3; whose: string; owner: Whose; the: boolean; /** ٱلَّذِينَ and أُو۟لَـٰٓئِكَ. */ those: boolean }
/** A name of Allah. */
interface Name { name: true; the: boolean }
export type Shape = Doing | Thing | Name | null;
const isDoing = (s: Shape): s is Doing => !!s && 'verb' in s, isOfAllah = (s: Shape): s is Name => !!s && 'name' in s;

/** The words of the prayer that are not from the Quran, with the codes that the others have from the analysis. */
const BY_HAND: Record<string, string> = {
  سمع: 'V.past.1.3ms..', أشهد: 'V.now.4.1s..', وأشهد: 'V.now.4.1s..', صل: 'V.do.2.2ms..', صليت: 'V.past.2.2ms..', بارك: 'V.do.3.2ms..', باركت: 'V.past.3.2ms..',
  ربي: 'N..m -1s', ربنا: 'N..m -1p', التحيات: '+the N..fp', والصلوات: '+the N..fp', والطيبات: '+the N..fp', وبركاته: 'N..fp -3ms', عباد: 'N..mp', الصالحين: '+the N..mp', عبده: 'N..m -3ms', ورسوله: 'N..ms -3ms',
};
const bare = (t: string) => t.replace(/[^\u0621-\u064A\u0671]/g, '').replace(/\u0671/g, 'ا');
type Asked = Pick<Item, 'v' | 'w' | 'keys' | 'word' | 'say'>;
/** The part that a word of the dictionary is, with what is joined to it on both sides. */
function around(x: Asked, k: number) {
  const all = x.v < 0 ? (BY_HAND[bare(x.word.text)] ?? '').split(' ').filter(Boolean).map((code) => ({ a: 0, b: 0, code: code.replace(/^N\.\.\w+$/, '$&.....') })) : partsOf(x.v, x.w);
  const stems = all.flatMap((p, i) => (isStem(p) ? [i] : [])), at = stems[x.keys.indexOf(k)];
  if (at === undefined) return null;
  const last = stems.filter((i) => i < at).pop() ?? -1, next = stems.find((i) => i > at) ?? all.length;
  return { part: all[at], before: all.slice(last + 1, at).map((p) => p.code), after: all.slice(at + 1, next).map((p) => p.code) };
}
/** The one who does it, when he is named beside the verb. */
function doerOf(v: number, w: number): { of: Whose; many: boolean } | null {
  for (let i = Math.max(0, w - 6), n = Math.min(partsCount(v), w + 12); i < n; i++) {
    const r = i === w ? null : roleOf(v, i);
    if (!r || r.to !== w || !/[dy]/.test(r.role)) continue;
    const p = stemOf(v, i), noun = nounOf(p), who = entriesOf(v, i).map((k) => A.words[k][3]);
    return { of: who.some((m) => m === 'Allah' || m === 'lord' || m === 'the Most Gracious') ? 'His' : 'no', many: !!noun && /p$/.test(noun.size) };
  }
  return null;
}
const partsCount = (v: number) => A.of[v].split(' ').length;
/** The one of some words that stands in a translation, written as it is there. */
const found = (say: string, words: string) => new RegExp(`\\b(${words})\\b`, 'i').exec(say)?.[0] ?? '';
const HIM: Record<string, string> = { '3ms': 'him|it|his', '3fs': 'her|it|them|its' }, HIS: Record<string, string> = { '3ms': 'his|its', '3fs': 'her|its|their' };
/** “They (both)” and “you all” explain the Arabic. An answer is plain English. */
const plainly = (t: string) => t.replace(/\byou all\b/g, 'you').replace(/\bthey both\b/g, 'they').replace(/\bthem both\b/g, 'them').replace(/\byou both\b/g, 'you').replace(/ \((all|both)\)/g, '');
/** Whether that may be Allah. */
const his = (code: string, said: string, told: boolean): Whose => (/^(1p|1s|2ms)$/.test(code) ? 'maybe' : code !== '3ms' ? 'no' : !told ? 'maybe' : said[0] < 'a' ? 'His' : 'no');
const low = (code: string, t: string) => (/^(1p|1s|2ms|3ms)$/.test(code) ? t : t.toLowerCase());

let firsts: { of: typeof A; all: string[] } | null = null;
/** The first meaning of a word, worked out once. */
const firstOf = (k: number): string => { if (firsts?.of !== A) firsts = { of: A, all: [] }; return (firsts.all[k] ??= brief(A.words[k][3])); };

/** Arabic tells what is always so, and what “if” begins, in its past as well: مَن كَفَرَ is “who disbelieves”. */
const inPresent = (t: string, say: string) => { const has = (x: string) => new RegExp(`\\b${x.split(' ')[0]}\\b`, 'i').test(say.replace(/[[\]]/g, '')); return !/\b(has|have|had|was|were|did|been)\b/i.test(say) && !has(past(t)) && !has(done(t)) && (has(does(t)) || has(t)); };

/** How the word `k` stands there: who does it and when, or how many there are and whose. `null`: as in the dictionary. */
export function shapeOf(x: Asked, k: number): Shape {
  const it = around(x, k), say = x.say ?? '', kind = A.words[k][4];
  if (!it) return null;
  const { part, before, after } = it, verb = verbOf(part), noun = nounOf(part), end = after.find((c) => /^-\d/.test(c))?.slice(1) ?? '', more = verb && end === '2d' && /d$/.test(verb.who) ? '' : end; // تَجْرِيَانِ has no “you”
  if (verb) {
    if (more === '1s') verb.passive = false; // أَتُحَـٰٓجُّوٓنِّى stands in the analysis as a passive
    if (!A.words[k][3].startsWith('to ') || (verb.passive && (more ? !GIVEN.has(brief(A.words[k][3], say)) : NOBODY.has(brief(A.words[k][3], say))))) return null;
    const { who, passive } = verb, whom = more && low(more, found(say, HIM[more] ?? plainly(OBJECT[more])).replace(/(?<=[Hh]i)s$/, 'm').replace(/^its$/i, 'it') || (HIM[more] && say ? 'it' : plainly(OBJECT[more]))), him = his(more, whom, !!say);
    if (verb.tense === 'past' && !verb.passive && inPresent(brief(A.words[k][3], say), say)) verb.tense = 'now';
    const by = before.includes('+will') || (verb.tense !== 'do' && /\bwill\b/i.test(say)) ? 'will' : before.includes('+let') && verb.tense === 'now' ? 'let' : '', all = { by, whom, him } as const;
    if (!/^3(ms|fs)$/.test(who)) return { ...all, verb, he: low(who, found(say, plainly(SUBJECT[who])) || plainly(SUBJECT[who])), doer: passive ? 'no' : his(who, 'x', !!say) };
    const doer = x.v < 0 ? { of: 'His' as Whose, many: false } : doerOf(x.v, x.w);
    if (doer) return { ...all, verb: doer.many ? { ...verb, who: '3mp' } : verb, he: '', doer: passive ? 'no' : doer.of };
    const lead = /^(?:\W|\b(?:and|so|then|that|when|if|surely|indeed|or|not|will|let|would|may|who|what)\b)*(he|she|it|they)\b/i.exec(say)?.[1] ?? '', his3 = who === '3ms' && (/^He/.test(lead) || toneOf(k) === 'his');
    if (/^they$/i.test(lead)) return { ...all, verb: { ...verb, who: '3mp' }, he: 'they', doer: 'no' };
    return { ...all, verb, he: his3 && !passive && (lead || !say) ? 'He' : lead.toLowerCase() || (say ? '' : who === '3ms' ? 'he' : 'it'), doer: passive || who === '3fs' ? 'no' : his3 ? 'His' : lead ? 'no' : 'maybe' };
  }
  if (!noun) return null;
  const many = /p$/.test(noun.size) ? 3 : /d$/.test(noun.size) ? 2 : 1, those = many === 3 && /^(rel|dem)$/.test(noun.kind);
  if (many === 1 && !more && isName(k, x.v, say)) return { name: true, the: before.includes('+the') };
  if (!those && (!/[na]/.test(kind) || /^(pron|rel|dem|cond|int)$/.test(noun.kind))) return null;
  const whose = more && low(more, found(say, HIS[more] ?? plainly(OWNER[more])) || plainly(OWNER[more])), the = before.includes('+the') && (!say || /\bthe\b/i.test(say));
  const t = brief(A.words[k][3], say);
  if (whose && (LIKE.has(t) || /^(the|this|what|all|those|one) /.test(t))) return null; // “one who hates you”
  if (kind === 'a') return the ? { many: 1, whose: '', owner: 'no', the, those } : null; // “great” is the same for one and for many
  return many === 1 && !whose && !the ? null : { many, whose, owner: his(more, whose, !!say), the, those };
}

// --- what hangs from its own letters
/** A part of a word with what it says. `keys`: its words of the dictionary, and none for the small ones that are written together with the next word. */
export interface Bit { say: string; a: number; b: number; keys: number[] }
/** How a translation says what is joined to the front of a word. */
const FRONT: Record<string, string> = {
  and: 'and|while|but|or', then: 'so|then|and|but|for|thus', while: 'while|and|when|as', with: 'with|and', surely: 'surely|indeed|certainly|verily', so: 'so that|that|in order to|to|so', o: 'O', oath: 'by', like: 'like|as',
  by: 'with|in|by|of|to|at|on|for|from|about|because of|upon|through', for: 'for|to|of|belongs to|belong to|on|that|from', ask: 'do|does|did|are|is|am|was|were|have|has|had|will|would|can|should|shall|what|when|if',
};
/** What a translation may leave out: then it is said here. */
const ALWAYS = /^\+(and|while|surely|o)$/, INSIDE = /^\+(the|will|let|look)$/;
/** One of some words at the beginning, with what is in brackets before it. */
const leading = (say: string, words: string) => new RegExp(`^((?:\\s|\\([^)]*\\))*)(${words})\\b\\s*`, 'i').exec(say.replace(/^[([](\w+)[)\]](?= )/, (t, y: string) => (new RegExp(`^(${words})$`, 'i').test(y) ? ` ${y} ` : t)));
const meansOf = (k: number) => A.words[k][3].split(/[,;]/).map((t) => t.replace(/\(.*?\)|^.*?:/g, '').trim()).filter(Boolean).join('|');
/** The word parted into its own meaning and those of the small words that are joined to it: وَ is “and”, and only كَفَرَ is “he disbelieved”.
 *  `null`: nothing is joined to it, or the translation does not say it apart. */
export function bitsOf(x: Item): Bit[] | null {
  if (x.hangs || !x.say || !x.keys.length) return null;
  const last = x.word.clusters.length - 1;
  if (x.v < 0) { const m = /^(and|\(?are\)? for) (.+)$/.exec(x.say); return m && /^[ول]/.test(x.word.text) && last ? [{ say: m[1], a: 0, b: 0, keys: [] }, { say: m[2], a: 1, b: last, keys: x.keys }] : null; }
  const all = partsOf(x.v, x.w), stems = all.flatMap((p, i) => (isStem(p) ? [i] : [])), out: Bit[] = [];
  let say = x.say, i = 0, from = 0;
  for (; i < stems[0] && !INSIDE.test(all[i].code); i++) {
    const a = all[i].a, more = all[i].code === '+ask' && /^\+(then|and)$/.test(all[i + 1].code) ? FRONT.ask : ''; // أَفَلَا: “Then will not”
    if (more) i++;
    const code = all[i].code, words = FRONT[code.slice(1)], m = leading(say, more ? `${words}|${more}` : words);
    // What it does not say apart stays with the word: فَبِأَىِّ is “so” and “which”, وَلَقَدْ is “and” and “indeed”.
    if ((!m && !ALWAYS.test(code)) || (m && !/[a-z]/i.test(say.slice(m[0].length))) || (code === '+o' && /\bO you$/.test(A.words[x.keys[0]][3]))) { from = a; break; }
    if (m) say = say.slice(m[0].length);
    out.push({ say: m ? `${m[1].trim()} ${m[2]}`.trim() : words.split('|')[0], a, b: all[i].b, keys: [] }); from = all[i].b + 1;
  }
  const end = stems[stems.length - 1], own = all.findIndex((p, n) => n > end && /^-\d/.test(p.code));
  let till = last, tail: Bit | null = null;
  if (own > 0 && !shapeOf(x, x.keys[stems.length - 1])) { // “on” and “them”, but “their hearts”
    const code = all[own].code.slice(1), words = `${(HIM[code] ?? plainly(OBJECT[code])).replace('|his', '')}|${plainly(SUBJECT[code])}|${plainly(OWNER[code])}`, m = new RegExp(`\\s*\\b(${words})\\b((?:\\s|[.,!?]|\\([^)]*\\))*)$`, 'i').exec(say);
    if (m && m.index) { say = say.slice(0, m.index); till = all[own].a - 1; tail = { say: `${m[1]}${m[2].trimEnd()}`, a: all[own].a, b: last, keys: [] }; }
  }
  // Two words in one, as فِيمَا, “in what”.
  let a = from, keys = x.keys;
  for (let n = 0; n + 1 < stems.length && keys.length > 1; n++) {
    const m = leading(say, meansOf(keys[0]));
    if (!m || !say.slice(m[0].length).trim()) break;
    out.push({ say: `${m[1].trim()} ${m[2]}`.trim(), a, b: all[stems[n + 1]].a - 1, keys: [keys[0]] }); say = say.slice(m[0].length); a = all[stems[n + 1]].a; keys = keys.slice(1);
  }
  out.push({ say, a, b: till, keys }); if (tail) out.push(tail);
  for (const y of out) y.say = y.say.replace(/^[\s,]+|[\s,]+$/g, '');
  const whole = out.every((y, n) => y.b >= y.a && y.a === (n ? out[n - 1].b + 1 : 0) && /[a-z]/i.test(y.say.replace(/\(.*?\)/g, '')));
  return whole && out.length > 1 ? out : null;
}

// --- in English
const MEN: Record<string, string> = { man: 'men', woman: 'women', child: 'children', foot: 'feet', wife: 'wives', self: 'selves', life: 'lives', leaf: 'leaves', calf: 'calves' };
const of = (t: string) => new Set(t.split('|').map((x) => x.replace(/\s+/g, ' ').trim()));
/** There is no “two wealths” in English. */
const MASS = of(`people | wealth | livestock | news | sight | understanding | offspring | humankind | charity | knowledge | provision |
  magic | meat | flesh | blood | enjoyment | goods | testimony | speech | strength | resurrection | clothing | companions | family | forces |
  bones | limits | darkness | light | idle talk | guidance | worship | faith | disbelief | death | life | praise | peace | help | dust | soil
  | clay | gold | wool | water | patience`);
/** What people are like: the word is the same for one and for many. */
const PEOPLE = of(`truthful | arrogant | rebellious | righteous | dead | patient | rightly guided | heedless | astray | successful | needy | deaf |
  thankful | victorious | ignorant | blind | humble | sincere | poor | devoutly obedient | sick | weak | living | innocent | humiliated |
  conceited | safe`);
/** Other words that say what something is like, and small words. None of them is anybody’s. */
const LIKE = of(`staying forever | anyone | best | all together | turning away | standing | raised from the dead | brought forward | brought near | able |
  double | alive | rich | free of need | severe | strong | supremely great | good | better | noble | generous | humbled | driven back |
  lasting | mighty | free of | different | staying | kind | turned to Allah alone | bad | impure | in separate groups | all-knowing | lowest |
  low | lower | apparent | ever accepting repentance | greater | greatest | little | few | confirming | worse | evil | harsh | heavy | nearer
  | closer | stronger | swift | more deserving | more unjust | pure | chosen | first | last | other | both of | two | three | four | seven |
  boastful | barren | forbidden | sacred | white | hundred | thousand | highest | great | big | clear | near | far | alone | glorious | wise |
  painful | straight | sitting | most generous | closed in | east | west | right | worn out | blessed | known | surrounding | suddenly |
  before | after | with | from | under | besides | other than | every | all | some | which | enough for | like | most | many | much | one |
  equal | the best | glory be to | woe`);
const SAME = { has: (t: string) => MASS.has(t) || PEOPLE.has(t) || LIKE.has(t) };
const DO: Record<string, string> = { is: 'are', has: 'have', does: 'do' };
const infinitive = (v: string) => DO[v] ?? (/[^aeiou]ies$/.test(v) ? `${v.slice(0, -3)}y` : /(sh|ch|x|z|ss|o)es$/.test(v) ? v.slice(0, -2) : v.replace(/s$/, ''));
/** More than one of them: “those who deny”, “bringers of good news”, “wives”. */
export function several(t: string): string {
  const one = /^(?:the )?one (who|that) (\w+)(.*)$/.exec(t);
  if (one) return `those ${one[1]} ${infinitive(one[2])}${one[3]}`;
  if (/^one /.test(t)) return t.replace(/^one/, 'those');
  if (SAME.has(t) || /^(what|this|the|all|those) /.test(t) || /-/.test(t)) return t;
  const [, a, b] = /^(.*?)((?: (?:of|in|to|for|who|from|with)(?: .*)?)?)$/.exec(t)!, i = a.lastIndexOf(' ') + 1, w = a.slice(i);
  const more = MEN[w] ?? (/[^s]s$/.test(w) || /^(men|women|people)$/.test(w) ? w : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : /(s|x|sh|ch)$/.test(w) ? `${w}es` : `${w}s`);
  return a.slice(0, i) + more + b;
}
/** What the word `n` of the dictionary says in this form. `say`: what stands under it in the verse, if it is the word there. */
export function says(n: number, s: Shape, say?: string): string {
  const mean = A.words[n][3];
  if (!s || (isDoing(s) && !mean.startsWith('to '))) return label(mean, say).replace(/^lord$/, /\bLord\b/.test(say ?? '') ? 'Lord' : 'lord');
  if (isOfAllah(s)) return `${s.the ? 'the ' : ''}${sayName(n)}`;
  if (isDoing(s)) {
    const { verb, he, by, whom } = s, t = brief(mean, say), act = t === 'make heir' && whom === 'it' ? 'give it as inheritance' : t === 'worship others beside Allah' && whom && verb.tense === 'do' ? `let ${whom} share` : place((verb.passive && PASSIVE[t]) || t, whom), said = (v: string) => clause(v, verb);
    if (by === 'let') return plainly(`let ${he === 'it' || he === 'they' ? { it: 'it', they: 'them' }[he] : OBJECT[verb.who] ?? 'him'} ${clause(act, verb, 'لن').replace(/^.*? will not /, '')}`);
    const out = plainly(by === 'will' ? clause(act, verb, 'لن').replace(' will not ', ' will ') : said(act));
    return verb.tense === 'do' ? out : out.replace(/^\w+ /, he && `${he} `);
  }
  if (s.those) return /^the one who/.test(mean) ? 'those who' : /^this, that/.test(mean) ? (/\bthese\b/i.test(say ?? '') ? 'these' : 'those') : label(mean, say);
  const fits = brief(mean, say), one = s.many > 1 && several(fits) !== fits && new RegExp(`\\b${fits}\\b`, 'i').test(say ?? ''); // “the universe” is said of a word that has many
  const t = (one ? firstOf(n) : fits).replace(/^lord$/, s.many === 1 ? 'Lord' : 'lord').replace(/^pair$/, s.whose ? 'spouse' : 'pair'), all = s.many === 1 ? t : several(t), two = s.many === 2 && !/^(two|both|those)\b/.test(all) && !SAME.has(t) ? `two ${all}` : all;
  return s.whose ? `${s.whose} ${two}` : s.the && !/^(the|this|what|all|those|other than) /.test(two) ? `the ${two}` : two;
}
/** Where English has no passive of the verb. */
const PASSIVE: Record<string, string> = { 'let enjoy': 'give enjoyment', 'have mercy on': 'show mercy', 'be bad': 'distress', 'favour over': 'favour', disbelieve: 'deny', 'load on': 'load', lie: 'lie to', 'be bad to': 'distress' };
/** Nobody can be said to have that done to him, in English. */
const NOBODY = of('worship others beside Allah | go astray | differ | appear | come true | answer | respond'), GIVEN = of('give | deny | disbelieve | repay | make heir');

// --- which wrong answers suit a form
/** Verbs that English can say of somebody: “we helped them”. */
const TO_ONE = of(`come | give | make | see | ask | guide | create | provide for | touch | strike | call | rescue | show | follow | tell |
  bring out | help | promise | teach | test | let in | punish | send down | lead astray | deny | command | leave | kill | gather | obey |
  fight | benefit | send | find | worship | know | give good news | destroy | warn | give life | curse | repay | harm | carry | have mercy on
  | deceive | bring back | purify | call out | choose | protect | wrong | turn back | speak to | fear | throw | shape | raise | remember |
  disgrace | delay | recognise | please | admonish | argue with | hold back | grieve | count | support | love | change | hear | take to task |
  seek | prevent | forget | drown | glorify | throw aside | give time | return | cover | meet | reach | want | disobey | feed | multiply |
  take away | instruct | distract | look | hurt | understand | give shelter | address | make serve | buy | dislike | keep company with |
  remind | scold | listen | envy | find fault with | hide | bless | turn away | name | weigh on | scatter | surround | forgive | pardon |
  visit | answer | let enjoy | bestow a favour | let taste | give to drink | come before | bring into being | enter | be of use | make known`);
/** What can be done to somebody or something that is not told: “they were created”. */
const DONE = of(`give | send down | return | promise | wrong | command | repay | kill | ask | send | help | bring out | call | raise | throw
  | remember | create | remind | take | forbid | show | strike | test | provide for | hurt | admonish | guide | let in | mock | destroy |
  leave | warn | carry | curse | teach | surround | fight | tell | follow | change | bring back | gather | recognise | see | protect | scatter
  | feed | deceive | rescue | bless | hide | cover | turn away | delay | drown | name | forget | find | know | prepare | reveal | answer |
  turn back | recite | write | build | buy | count | purify | separate | open`);
/** Things that can be counted, and be somebody’s. */
const THINGS = of(`sign | believer | sky | soul | disbeliever | wrongdoer | heart | servant | hand | son | messenger | garden | angel |
  world | father | good deed | river | sinner | ally | deed | eye | face | house | partner | bad deed | chest | man | mountain | loser | day |
  hypocrite | sin | liar | brother | child | witness | prophet | town | daughter | fruit | home | generation | orphan | gate | word | rank |
  foot | ear | belly | name | party | back | head | helper | mother | guardian | worshipper | wind | warner | tongue | way | trace | magician
  | month | star | sea | mistake | enemy | group | successor | neck | human being | mosque | book | sister | message | burden | judge | leader
  | grave | living creature | throne | night | pen | king | wing | boy | rope | lamp | surah | reward | promise | blessing | punishment |
  prayer | path | judgement | staff | tree | drink | food | voice | colour | dwelling | gathering | army | covenant | cave | ship`);
/** What English does not count. */
const STUFF = of(`people | wealth | knowledge | light | provision | praise | help | guidance | mercy | life | faith | patience | strength |
  family | charity | magic | water | wisdom | forgiveness | permission | creation`);
/** Whether the word `x` may be a wrong answer where `k` is asked for in this form: whether English can say it, and whether it is proper to say. */
export function suits(k: number, x: number, s: Shape): boolean {
  const [, , , mean, kind] = A.words[x], t = firstOf(x), own = A.words[k], its = firstOf(k), open = / (to|on|over|with|for|of|in)$/;
  if (!s) return own[4] === 'v' ? own[3].startsWith('to ') || !mean.startsWith('to ') : own[4] !== 'n' || LIKE.has(its) || !LIKE.has(t);
  if (isOfAllah(s)) return otherName(k, x, s.the);
  if (isDoing(s)) return mean.startsWith('to ') && t !== 'be' && (s.whom ? TO_ONE.has(t) : !open.test(t) || open.test(its)) && (!s.verb.passive || DONE.has(t)) && mayStandWith(k, x, { doer: s.doer, whom: s.him, lone: !/p$/.test(s.verb.who) });
  if (s.those) return kind !== 'n' && kind !== 'v';
  if (own[4] === 'a') return kind === 'a' && mayStand(k, x);
  if (kind !== 'n' || !mayStandWith(k, x, { owner: s.owner, lone: s.many === 1 && !!s.whose })) return false;
  const thing = THINGS.has(t) || (/^one who /.test(t) && !s.whose);
  return thing || (s.many === 1 && STUFF.has(t)) || (s.many > 1 && !s.whose && (PEOPLE.has(its) || LIKE.has(its)) && PEOPLE.has(t));
}
