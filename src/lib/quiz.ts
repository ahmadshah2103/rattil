// Questions for the reading course, made fresh each time from the letters, their syllables and the words that the teacher says (voice.ts).
import { told, type Text } from './told.ts';
import { ALIKE, LETTERS, type Letter } from './letters.ts';
import { doubles, nameOf, plainly, spoken, syllablesOf, type Kind, type Spoken } from './voice.ts';

export interface Option { ar?: string; la?: string }
export interface Question {
  ask: string;
  /** What is shown large: Arabic, or transliteration. */
  ar?: string;
  la?: string;
  /** Which recording says the right answer. With `listen`, the sound is the question itself. */
  sound: string;
  listen?: boolean;
  options: Option[];
  right: number;
  /** Shown after answering. */
  note?: Text;
}

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
export function shuffle<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
/** The right answer among up to three wrong ones that differ from it and from each other. */
function among(right: Option, wrong: Option[]): { options: Option[]; right: number } {
  const key = (o: Option) => o.ar ?? o.la ?? '', seen = new Set([key(right)]), out: Option[] = [right];
  for (const o of wrong) { if (out.length === 4) break; if (!seen.has(key(o))) { seen.add(key(o)); out.push(o); } }
  const options = shuffle(out);
  return { options, right: options.indexOf(right) };
}
const LONE = LETTERS.filter((l) => l.ar !== 'ء' && l.ar !== 'ا');
const near = (l: Letter): Letter[] => shuffle([...new Set([...ALIKE.filter((g) => g.includes(l.ar)).flat(), ...(TWINS.find((g) => g.includes(l.ar)) ?? '')])].filter((x) => x !== l.ar)).map((x) => LETTERS.find((y) => y.ar === x)!).filter(Boolean);
/** Letters that share a shape. */
const TWINS = ['بتثني', 'جحخ', 'دذ', 'رز', 'سش', 'صض', 'طظ', 'عغ', 'فق', 'كل'];

/** Three kinds of questions take turns: read it, find it, hear it. */
const letterQ = (l: Letter, n: number): Question => {
  const wrong = [...near(l), ...shuffle(LONE)].filter((x) => x.la !== l.la), sound = nameOf(l).id;
  if (n % 3 === 0) return { ask: 'Which sound is this?', ar: l.ar, sound, ...among({ la: l.la }, wrong.map((x) => ({ la: x.la }))), note: told`${l.name}. ${l.how}` };
  const ar = among({ ar: l.ar }, wrong.map((x) => ({ ar: x.ar })));
  return n % 3 === 1 ? { ask: `Which one is ${l.name}?`, la: l.la, sound, ...ar, note: l.how } : { ask: 'Which letter do you hear?', listen: true, sound, ...ar, note: told`${l.name}. ${l.how}` };
};
export const FORMS = (l: Letter): { name: string; ar: string }[] => l.ar === 'ء' ? [{ name: 'alone', ar: 'ء' }] : [
  { name: 'alone', ar: l.ar }, { name: 'beginning', ar: l.joins === false ? l.ar : `${l.ar}\u0640` },
  { name: 'middle', ar: l.joins === false ? `\u0640${l.ar}` : `\u0640${l.ar}\u0640` }, { name: 'end', ar: `\u0640${l.ar}` },
];
const shapeQ = (l: Letter): Question => {
  const f = pick(FORMS(l).slice(1)), wrong = [...near(l), ...shuffle(LONE)];
  return { ask: 'Which letter is this?', ar: f.ar, sound: nameOf(l).id, ...among({ ar: l.ar }, wrong.map((x) => ({ ar: x.ar }))), note: `${l.name}, ${l.la}` };
};
/** A syllable among others that differ in one thing: how long the vowel is, which one it is, or the letter. */
const syllableQ = (l: Letter, kind: Kind, n: number): Question => {
  const mine = syllablesOf(l, kind), i = Math.floor(Math.random() * mine.length), x = mine[i], other = near(l)[0] ?? pick(LONE);
  const brief = syllablesOf(l, 'short'), length = kind === 'short' ? [] : [kind === 'glide' ? syllablesOf(l, 'long')[0] : brief[i]];
  const wrong = [...length, syllablesOf(other, kind)[i], ...shuffle(mine.filter((y) => y !== x)), syllablesOf(pick(LONE), kind)[i]];
  if (n % 3 === 0) return { ask: 'How is this read?', ar: x.ar, sound: x.id, ...among({ la: x.la }, wrong.map((y) => ({ la: y.la }))) };
  const ar = among({ ar: x.ar }, wrong.map((y) => ({ ar: y.ar })));
  return n % 3 === 1 ? { ask: 'Which one reads', la: x.la, sound: x.id, ...ar } : { ask: 'Which one do you hear?', listen: true, sound: x.id, ...ar, note: x.la };
};

/** Words to read. The name of Allah is not misread for an exercise. */
const words = (): Spoken[] => spoken().filter((x) => x.word.clusters.length > 1 && x.word.clusters.length < 8 && x.la.length < 11 && !/ل\u0651[\u064E\u0670]*ه/.test(x.ar));
const SWAP: [string, string][] = [['ḥ', 'h'], ['ṣ', 's'], ['ḍ', 'd'], ['ṭ', 't'], ['q', 'k'], ['dh', 'z'], ['th', 's'], ['kh', 'ḥ'], ['gh', 'ʿ'], ['sh', 's'], ['ẓ', 'dh'], ['n', 'l'], ['m', 'n'], ['b', 't'], ['f', 'q'], ['r', 'z'], ['j', 'ḥ'], ['y', 'b'], ['w', 'r'], ['l', 'k'], ['k', 'l'], ['d', 'dh'], ['h', 'm'], ['s', 'sh'], ['t', 'n']];
/** Ways a word could be misread: a length, a vowel, a doubling or a letter changed. */
function misread(say: string): string[] {
  const out: string[] = [], put = (i: number, n: number, t: string) => out.push(say.slice(0, i) + t + say.slice(i + n));
  for (let i = 0; i < say.length; i++) {
    const c = say[i], long = 'āīū'.indexOf(c), short = 'aiu'.indexOf(c);
    if (long >= 0) { put(i, 1, 'aiu'[long]); put(i, 1, 'āīū'[(long + 1) % 3]); }
    if (short >= 0) { put(i, 1, 'aiu'[(short + 1) % 3]); put(i, 1, 'aiu'[(short + 2) % 3]); put(i, 1, 'āīū'[short]); }
    if (c === say[i + 1]) put(i, 1, '');
    for (const [a, b] of SWAP) if (say.startsWith(a, i) && !(a.length === 1 && say[i + 1] === 'h' && 'dtskg'.includes(a)) && !(a === 'h' && i > 0 && 'dtskg'.includes(say[i - 1]))) put(i, a.length, b);
  }
  return shuffle(out.filter((x) => x !== say));
}
const wordQ = (x: Spoken, listen: boolean): Question => {
  if (!listen) return { ask: 'How is this read?', ar: x.ar, sound: x.id, ...among({ la: x.la }, misread(x.la).map((la) => ({ la }))) };
  const like = shuffle(words()).filter((y) => y.la !== x.la).sort((a, b) => Math.abs(a.la.length - x.la.length) - Math.abs(b.la.length - x.la.length)).slice(0, 3);
  return { ask: 'Which word do you hear?', listen: true, sound: x.id, ...among({ ar: x.ar }, like.map((y) => ({ ar: y.ar }))), note: x.la };
};

export function quiz(unit: string, n = 8): Question[] {
  const ls = shuffle(LONE).slice(0, n), some = (of: Spoken[], k: number, from: number) => shuffle(of).slice(0, k).map((x, i) => wordQ(x, (i + from) % 2 === 1));
  const parts = (kinds: Kind[], of: (x: Spoken) => boolean): Question[] => [...kinds.map((k, i) => syllableQ(ls[i], k, i)), ...some(words().filter((x) => plainly(x) && of(x)), n - kinds.length, kinds.length)];
  switch (unit) {
    case 'letters': return ls.map(letterQ);
    case 'shapes': return ls.map(shapeQ);
    case 'short': return ls.map((l, i) => syllableQ(l, 'short', i));
    case 'long': return parts(['long', 'long', 'long', 'glide'], (x) => !doubles(x));
    case 'double': return parts(['tanwin', 'tanwin', 'tanwin'], doubles);
    default: return some(words(), n, 0);
  }
}
