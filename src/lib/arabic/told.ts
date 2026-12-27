// Whether somebody who writes or says what a word means is right. Right is what the dictionary says, what stands under the word in this verse,
// and how it is translated in others: عَذَاب is “punishment”, and “torment” just as well. The form does not matter, nor does a slip of the pen.
import { A, does, done, FORMS, past, placesOf, lemOf } from './word.ts';
import type { Gloss } from './passage.ts';
import { OTHERS, SAME } from './same.ts';

// --- English words
/** Words that somebody may add or leave out. A meaning that has no others is made of them: “from”, “those who”. */
const SMALL = new Set('the a an of to in on at by for from with and or is are was were be been being am it its he him his she her they them their you your we us our i my me mine who whom whose which what that this these those one ones will would shall should may might can could let lets letting make makes making made do does did done doing have has had all any some every most very so then but as if when up upon into than himself herself themselves yourself yourselves ourselves itself myself oneself own thing things something someone people both indeed surely'.split(' '));
const LEAD = new Set(['the', 'a', 'an']);
const NOT = new Set('not no never none nothing nobody without nor neither'.split(' '));
/** They change what a verb means: to send is not to send down, and with some verbs to go is not to go in. */
const WHERE = new Set('away back out down off over forth together apart aside forward'.split(' ')), PART = new Set('in into on up with'.split(' '));
const LIGHT = new Set('go goes going went gone come comes coming came give gives giving gave given take takes taking took taken get gets getting got bring brings bringing brought set sets setting put puts putting keep keeps keeping kept make makes making made look looks looking looked hold holds holding held call calls calling called stand stands standing stood'.split(' '));
/** To make somebody know is not to know. */
const cause = (l: string[]) => l.some((w, i) => /^(makes?|made|making|lets?|letting|causes?|caused|causing)$/.test(w) && i < l.length - 1 && !LEAD.has(l[i + 1]));
const SHORT: [RegExp, string][] = [[/\bcan't\b/g, 'can not'], [/\bwon't\b/g, 'will not'], [/n't\b/g, ' not'], [/\bi'm\b/g, 'i am'], [/'re\b/g, ' are'], [/'ll\b/g, ' will'], [/'ve\b/g, ' have'], [/'d\b/g, ' would'], [/'s?\b/g, '']];
/** Whoever speaks to the keyboard of a phone gets a word that sounds the same. */
const HEARD = new Map('hart heart|strait straight|profit prophet|sole soul|knight night|prays praise|preys praise|prey pray|piece peace|rite right|thrown throne|steel steal|flour flower|grate great|mail male|cent sent|scent sent|tail tale|week weak|would wood|alter altar|brake break|dye die|flea flee|hire higher|wholly holy|mourning morning|pour poor|pore poor|rout route|vane vain|vein vain|vale veil|waist waste|pear pair|hare hair|fare fair|hoarse horse|rein reign|raze raise|rays raise|counsel council|bare bear|heel heal|sees seas'.split('|').map((l): [string, string] => { const [a, b] = l.split(' '); return [spelled(a), spelled(b)]; }));
/** One spelling for the English and the American one. */
function spelled(w: string) { return w.replace(/^(.{3,})our(?=$|s$|ed$|ing$|er$|able$|ite$)/, '$1or').replace(/is(e|ed|es|ing|er|ers|ation)$/, 'iz$1').replace('dgement', 'dgment').replace(/ph/g, 'f').replace(/ll/g, 'l').replace(/ae/g, 'e'); }
/** Names without the dots and lines that only books have: “Hud” for “Hūd”. */
const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`´]/g, "'").replace(/[ʿʾ“”"]/g, '');
/** The words of a text, without signs and without what stands in brackets. */
export function tokens(t: string): string[] {
  let x = plain(t).toLowerCase();
  const open = x.replace(/\(.*?\)|\[.*?\]/g, ' ');
  if (/[a-z]/.test(open)) x = open;
  for (const [a, b] of SHORT) x = x.replace(a, b);
  return x.split(/[^a-z]+/).filter(Boolean).map(spelled);
}

/** Forms that no rule leads to. The first of each row is the one that they are all taken for. */
const KIN = `die dead death died dying|live life lives alive lived living|strong strength stronger strongest strengthen|long length|deep depth|true truth truly|know knowledge known knew knowing knower|obey obedient obedience|see sight seen saw|speak speech spoke spoken
proud pride|wide width|high height|poor poverty|wise wisdom|hot heat|advise advice|choose choice chose chosen|lose loss lost|serve service servant|give gift gave given|hunger hungry|anger angry|born birth|believe belief|prove proof|relieve relief|grieve grief|thieve thief thieves
man men|woman women|child children|foot feet|tooth teeth|wife wives|half halves|leaf leaves|shelf shelves|wolf wolves|calf calves|think thought|sell sale sold|laugh laughter|humble humility|just justice|noble nobility|able ability|certain certainty|enter entrance|judge judgment|free freedom
please pleasure pleased|sit seat|weigh weight|fly flight|clear clarity|clean cleanliness|destroy destruction|describe description|receive reception|decide decision|divide division|permit permission|admit admission|submit submission|provide provision|deceive deception|follow follower|guard guardian|govern governor|beautiful beauty beautify|pray prayer prayers`
  .split(/[|\n]/).map((l) => l.trim().split(' ').map(spelled));
const BASE = new Map([...FORMS].map(([a, b]) => [spelled(a), spelled(b)]));
const FEW = ['s', 'es', 'ed', 'ing', 'ings', 'er', 'ers', 'est'], ENDS = [...FEW, 'or', 'ors', 'y', 'ly', 'ness', 'ful', 'fully', 'less', 'ment', 'ments', 'ion', 'ions', 'ation', 'ations', 'ance', 'ence', 'ity', 'al', 'able', 'ible', 'ous', 'ive', 'en', 'hood', 'dom', 'ship'];
/** They only look as if they belonged together: no word of one row is taken for the one that begins it. */
const APART = new Map('arm army armor|bit bitter|cover covert|even evening|ever every|fast fasten|final fine|find foundation foundations|flow flower|form former|found foundation foundations|hard hardly|hide hideous|hole holy holiness|late lately|lay layer layers|let letter letters|like likely|lot lote|good goods|man manner|mind mindful mindfulness|on one|new news|off offer offering offerings|out outer|part party partiality|pass passion|sand sandal|star stare staring|store story stories|success successor successors succession|with wither'.split('|').map((l) => { const [a, ...b] = l.split(' '); return [a, new Set(b)]; }));
const parted = (a: string, b: string) => [[a, b], [b, a]].some(([x, y]) => !!APART.get(x.replace(/s$/, ''))?.has(y) || !!APART.get(x)?.has(y));
const cache = new Map<string, Set<string>>();
/** What a word may come from: “denied” from “deny”, “creation” from “create”. */
export function roots(w: string, deep = true): Set<string> {
  const had = deep ? cache.get(w) : undefined;
  if (had) return had;
  const out = new Set([w]), own = BASE.get(w), kin = KIN.find((l) => l.includes(w));
  if (own) out.add(own);
  if (kin) out.add(kin[0]);
  for (const e of ENDS) {
    const few = FEW.includes(e), r = w.slice(0, -e.length);
    if (!w.endsWith(e) || r.length < 3) continue;
    for (const x of [r, ...(/^[aeioy]/.test(e) ? [`${r}e`] : []), ...(r.endsWith('i') && !/^i/.test(e) ? [`${r.slice(0, -1)}y`] : []), ...(few && r.length > 3 && r[r.length - 1] === r[r.length - 2] ? [r.slice(0, -1)] : [])]) if (few || x.length > 3) out.add(x);
  }
  const t = /^(.{3,}[ae]n)(t|ce|cy|ces)$/.exec(w);
  if (t) out.add(`${t[1]}t`);
  if (deep) { for (const x of [...out]) if (x !== w && x.length > 4) for (const y of roots(x, false)) out.add(y); cache.set(w, out); }
  return out;
}
/** The forms of verbs that are too short for the rules. */
const SHORTEST = 'go goes going went gone|use used using|do does did done doing|lie lied lying|tie tied tying'.split('|').map((l) => new Set(l.split(' ')));
/** Whether two words are forms of one: “merciful” and “mercy”, but not “heart” and “hear”. */
export function kindred(a: string, b: string): boolean {
  if (a === b || SHORTEST.some((l) => l.has(a) && l.has(b))) return true;
  if (parted(a, b) || Math.min(a.length, b.length) < 3) return false;
  const x = roots(a), y = roots(b), all = vocabulary();
  for (const r of x) if (y.has(r) && (r === a || r === b || (r.length > 3 && all.has(r)))) return true;
  return false;
}
/** How many letters are missing, too many, wrong or in the wrong order. */
function slips(a: string, b: string): number {
  let p: number[] = [], q = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const r = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      r[j] = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + +!same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p[j - 2] + 1);
    }
    p = q; q = r;
  }
  return q[b.length];
}
/** Every word of the dictionary's meanings, and in how many of them it is. */
let own: { of: typeof A; many: Map<string, number> } | null = null;
function vocabulary() {
  if (own?.of === A) return own.many;
  const many = new Map<string, number>();
  for (const w of A.words) for (const t of new Set(tokens(w[3]))) many.set(t, (many.get(t) ?? 0) + 1);
  own = { of: A, many };
  return many;
}
const opposed = (a: string, b: string) => [[a, b], [b, a]].some(([x, y]) => /^(un|dis|in|im|ir|mis|non)/.test(x) && x.replace(/^(un|dis|in|im|ir|mis|non)/, '') === y);
/** Whether `a` could be `b` with a slip of the pen, by its looks. */
export function slipped(a: string, b: string): boolean {
  if (b.length < 4 || opposed(a, b) || SMALL.has(a) || NOT.has(a)) return false;
  const n = slips(a, b);
  return n <= (b.length > 7 ? 2 : 1) && (a[0] === b[0] || (n === 1 && b.length > 5)) && ![...roots(a)].some((r) => vocabulary().has(r));
}
/** Whoever writes a word that exists means that word: “heat” is no slip of the pen for “heart”. */
const REAL = new Set(OTHERS.split(/\s+/));
/** The same word, with a slip of the pen. */
const written = (a: string, b: string) => a === b || HEARD.get(a) === b || (slipped(a, b) && ![...roots(a)].some((r) => REAL.has(r)));

// --- meanings
export interface Phrase { text: string; /** Its words in their order. */ all: string[]; /** The same with the words in brackets. */ open: string; /** Those of them that carry the meaning. */ main: string[]; not: boolean; /** It is the translation of a place, not the plain word. */ here?: boolean }
const BEGIN = new Set(['and', 'so', 'then', 'but', 'to', 'o', 'surely', 'indeed', 'of', 'is', 'are', 'was', 'were', 'be']);
/** Without articles, and without what only leads up to it. */
const bare = (l: string[]) => { const x = l.filter((w) => !LEAD.has(w)); let i = 0; while (i < x.length - 1 && BEGIN.has(x[i])) i++; return x.slice(i); };
/** The words that carry the meaning, and of the small ones those that change it. */
const carry = (l: string[]) => l.filter((w, i) => !NOT.has(w) && (!SMALL.has(w) || (PART.has(w) && LIGHT.has(l[i - 1])))).map((w) => (w === 'into' ? 'in' : w));
function phrase(text: string): Phrase | null {
  const all = tokens(text), main = carry(all);
  return all.length ? { text: text.trim(), all, open: tokens(text.replace(/[()[\]]/g, ' ')).join(''), main, not: all.some((w) => NOT.has(w)) } : null;
}
const parts = (t: string) => t.split(/[;,]/).map((x) => x.replace(/^.*?: ?/, '').replace(/\s+/g, ' ').trim()).filter((x) => /[a-z]/i.test(x));
/** The senses in the dictionary, one by one, without remarks: “to come”, “to bring”. */
export function senses(mean: string): string[] {
  const open = mean.replace(/\[.*?\]/g, ' '), plain = open.replace(/\(.*?\)/g, ' ');
  return parts(/[a-z]/i.test(plain) ? plain : open.replace(/[()]/g, ' '));
}
const ALSO = new Map(SAME.trim().split('\n').map((l) => { const i = l.indexOf(': '); return [l.slice(0, i), parts(l.slice(i + 2))]; }));
/** Names are known in both languages. */
const NAMES = new Map(`allah god|abraham ibrahim|moses musa|jesus isa eesa|mary maryam mariam|noah nuh nooh|joseph yusuf yousuf|jacob yaqub yaqoob|isaac ishaq|ishmael ismail|david dawud dawood|solomon sulayman sulaiman|aaron harun haroon|zachariah zakariya zakariyya|john yahya|job ayyub ayub|jonah yunus younus|lot lut loot|adam aadam|gabriel jibril jibreel|pharaoh firaun firawn|satan shaytan shaitan devil iblis|torah tawrat|gospel injil bible|psalms zabur|gog yajuj|magog majuj|korah qarun qaroon|goliath jalut|saul talut|elijah ilyas|elisha alyasa|sinai sina|thamud thamood samood|ad aad|muhammad mohammed mohammad|hell jahannam|quran koran|paradise jannah|hud hood|shuayb shuaib|luqman lukman|quraysh quraish|midian madyan`.split('|').map((l) => { const [a, ...b] = l.split(' '); return [spelled(a), b]; }));

const seen = new Map<number, Phrase[]>();
let glossOf: Gloss | null = null;
/** What it is called in the translations of all verses, the most frequent first. What is there only once may be about something else. */
function elsewhere(k: number, gloss: Gloss): Phrase[] {
  if (glossOf !== gloss) { glossOf = gloss; seen.clear(); }
  const had = seen.get(k);
  if (had) return had;
  const all = placesOf(k), step = Math.max(1, Math.floor(all.length / 400)), by = new Map<string, { n: number; p: Phrase }>();
  let many = 0;
  for (let i = 0; i < all.length; i += step) {
    const [v, w] = all[i];
    if (lemOf(v)[w].length > 1) continue;
    many++;
    const p = phrase(gloss(v, w));
    if (!p?.main.length) continue;
    const key = [...(p.not ? ['not'] : []), ...p.main].join(' '), had = by.get(key);
    if (had) had.n++; else by.set(key, { n: 1, p: { ...p, here: true } });
  }
  const out = [...by.values()].filter((x) => many < 4 || x.n >= Math.max(2, many * 0.03)).sort((a, b) => b.n - a.n).slice(0, 12).map((x) => x.p);
  seen.set(k, out);
  return out;
}
/** All that is right for word `k` of the dictionary. `say`: what stands under it here. */
export function rights(k: number, say: string | undefined, gloss: Gloss): Phrase[] {
  const mean = A.words[k][3], own = senses(mean), inner = [...mean.matchAll(/\[(.*?)\]/g)].flatMap((m) => parts(m[1]));
  const list = [...own, ...own.flatMap((x) => [...(ALSO.get(x.toLowerCase()) ?? []), ...(NAMES.get(tokens(x).join('')) ?? [])])].flatMap((t) => phrase(t) ?? []);
  for (const t of inner) { const p = phrase(t); if (p) list.push({ ...p, here: true }); } // as it is there, in no other form
  const here = say ? phrase(say) : null;
  if (here) list.push({ ...here, here: true });
  // Small words like “from” are too often translated together with what follows them.
  return own.some((x) => phrase(x)?.main.length) ? [...list, ...elsewhere(k, gloss)] : list;
}
/** Whether one says what the other does. `around`: words that stand beside it in the verse and may come with it. `plain`: only this word, in no other form. */
function fits(told: string[], p: Phrase, around: Set<string>, plain: boolean): boolean {
  if (told.join('') === p.all.join('') || told.join('') === p.open || bare(told).join('') === bare(p.all).join('')) return true;
  if (!p.main.length || told.some((w) => NOT.has(w)) !== p.not || cause(told) !== cause(p.all)) return false;
  const many = vocabulary(), left = carry(told), where = (w: string) => WHERE.has(w) || PART.has(w);
  let sum = 0, hit = 0;
  for (const w of p.main) {
    const i = left.findIndex((x) => written(x, w) || (!plain && !where(w) && kindred(x, w))), much = w === 'alah' || w === 'god' ? 0.1 : 1 / Math.sqrt(many.get(w) ?? 1);
    sum += much;
    if (i >= 0) { left.splice(i, 1); hit += much; } else if (where(w)) return false;
  }
  // Something may be missing, or be there from the words beside it; but nothing in place of another.
  return hit / sum > 0.6 && left.every((w) => hit === sum && !where(w) && around.has(w));
}
/** What people say before the answer itself. */
const BEFORE = /^\s*((um+|uh+|er+|hm+|well|so|ok(ay)?|maybe|perhaps|probably|i (think|guess|believe)|(it|this|that|which|the word) means?|means?|meaning|it's|it is|that is|that's)\b[\s,.:]*)+/i;
/** Is that what the word means? Of several things in a row one has to be right. `beside`: the translation of the words around it. */
export function isMeant(text: string, k: number, say: string | undefined, gloss: Gloss, beside = ''): boolean {
  const all = rights(k, say, gloss), around = new Set(tokens(beside.replace(/[()[\]]/g, ''))), plain = A.words[k][4] === 'p';
  const says = (t: string) => [t, ...t.split(/[,;/]|\bor\b/)].map(tokens).filter((l) => l.length > 0).some((l) => all.some((p) => fits(l, p, around, plain))), bare = text.replace(BEFORE, '');
  return says(text) || (bare !== text && says(bare));
}
/** What somebody may say who knows the word, for the microphone. */
export function sayings(k: number, say: string | undefined, gloss: Gloss): string[] {
  const out = new Set<string>(), kind = A.words[k][4];
  const add = (t: string) => { const x = plain(t).replace(/[^A-Za-z' ]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase(); if (x) out.add(x); };
  for (const { text, main, here } of rights(k, say, gloss)) {
    const t = text.replace(/\(.*?\)|\[.*?\]|[!?]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^to /, '');
    if (here) { add(text); add(t); add(t.replace(/^(and|so|then|but|the|a|an|O|that|to) (?=\S)/i, '')); continue; }
    add(t);
    if (!main.length) continue;
    if (kind === 'v') for (const x of /^not /.test(t) ? [`to ${t}`, `does ${t}`, `did ${t}`] : /^(may|he|the|most|good|how|very|no)\b/i.test(t) ? [] : [`to ${t}`, does(t), past(t), done(t)]) add(x);
    else if ((kind === 'n' || kind === 'a') && !/^(the|a|an) /i.test(t)) add(`the ${t}`);
  }
  return [...out];
}
