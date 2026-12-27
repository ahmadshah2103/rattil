// Turns the answers of sunnah.com into one parcel for each book: the list of its chapters, and every chapter with its texts in Arabic and English.
// The texts stay as they are. Only the marks of a web page, and signs that cannot be seen, are left out.
//
// known.json holds what Rattil knows of these texts from elsewhere: how scholars judged their chains, and which entries of HadeethEnc.com
// explain them. A text is recognised by its Arabic letters, so nothing is ever put beside the wrong one: if the text changes, it is dropped.
import { createHash } from 'node:crypto';

/** What the app has of a text. `n`: its number(s). `e`: in English. `g`: who judged its chain, and how. `x`: entries of HadeethEnc.com. */
export interface Text { n: string; t: string; e?: string; g?: [number, string][]; x?: number[] }
export interface Chapter { id: number; en: string; ar: string; n: number; from: string; to: string; x: number }
export interface Index { graders: string[]; chapters: Chapter[] }
/** By the letters of a text: verdicts as [grader, verdict] by their places in the lists, and entries. Equal texts of a book stand one after the other, by the numbers of their chapters. */
export interface Known { graders: string[]; verdicts: string[]; books: Record<string, Record<string, { g?: [number, number][]; x?: number[] }[]>> }

export interface TheirBook { bookNumber: string; book: { lang: string; name: string | null }[] }
export interface TheirHadith { bookNumber: string; hadithNumber: string; hadith: { lang: string; body: string | null; grades: { graded_by: string | null; grade: string | null }[] | null }[] }

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const entities = (t: string) => t.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d: string, h: string, n: string) => (d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : NAMED[n.toLowerCase()] ?? all));
export const tidy = (t: string) => t.replace(/[\u200e\u200f\u202a-\u202e\ufeff\ufffc]/g, '').replace(/[ \t\r\n\u00a0]+/g, ' ').trim();
/** Tags out, and what they said about paragraphs kept when it is wanted. `[quran …]` marks a quotation, `[prematn]` and the like a part of the text. */
const plain = (t: string, paragraphs: boolean) => {
  const x = t.replace(/\[\/?(?:quran|prematn|matn|postmatn|narrator)\b[^\]]*\]/gi, '');
  if (!paragraphs) return tidy(entities(x.replace(/<[^>]*>/g, ' ')));
  return x.replace(/[\r\n]+/g, ' ').replace(/<\s*(?:br\s*\/?|\/p|\/div|\/center)\s*>/gi, '\n').replace(/<[^>]*>/g, '').split('\n').map((l) => tidy(entities(l))).filter(Boolean).join('\n');
};
/** The letters alone, and what they come down to. */
export const lettersOf = (t: string) => t.replace(/[^\u0621-\u063a\u0641-\u064a]/g, '');
export const markOf = (t: string) => createHash('sha256').update(lettersOf(t)).digest('base64url').slice(0, 10);

const SMALL = new Set('a an and the of on in at to for from with by or its his her their is it that what'.split(' '));
/** The names of chapters in English, without what is the same in all of them, and in Arabic without vowel signs. */
export const nice = (t: string) => {
  const n = tidy(t).replace(/^(The )?(Book|Chapters?) (Pertaining to|Regarding|About|of|on)( the)? (?=\S)/i, '').replace(/ ?\(Kitab [^)]*\)/i, '').replace(/''/g, "'").replace(/`/g, 'ʿ').replace(/rasoolullah/gi, 'the Prophet');
  return n.split(' ').map((w, i) => (i && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w)).join(' ').replace(/^\S/, (c) => c.toUpperCase());
};
export const plainly = (t: string) => tidy(t).replace(/^-/, '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').trim();

/** What was said of a chain, in one spelling: “Isnaad Sahih”, “Sahih Isnaad”, “Mauquf Sahih”, “Sahih Muquf” and so on. */
export function verdict(g: string): string {
  const v = tidy(g), has = (r: RegExp) => r.test(v), in_ = (b: string) => [...v.matchAll(new RegExp(`Sahih ${b}(?: \\(([^)]*)\\))?`, 'gi'))].map((m) => m[1] ?? '').join(', ');
  const main = has(/mawdu/i) ? 'Mawḍūʿ (fabricated)' : has(/batil/i) ? 'Bāṭil (baseless)' : has(/munkar/i) ? 'Munkar' : has(/shadh/i) ? 'Shādhdh' : has(/very (daif|da'?if|weak)/i) ? 'Very ḍaʿīf' : has(/da['ʿ`]?if|\bweak/i) ? 'Ḍaʿīf' : has(/hasan/i) ? (has(/sahih/i) ? 'Ḥasan ṣaḥīḥ' : 'Ḥasan') : has(/sahih/i) ? 'Ṣaḥīḥ' : '';
  const more = [
    has(/isnaa?d|sanad/i) && 'its chain', has(/matn/i) && 'its text', has(/gh?airihi/i) && 'through other chains', has(/mutawatir/i) && 'mutawātir', has(/mursal/i) && 'mursal',
    has(/mau?quf|muquf/i) && 'words of a Companion', has(/maqtu/i) && 'words of a Successor',
    has(/agreed upon|bukhari and muslim/i) ? 'in al-Bukhārī and Muslim' : [has(/sahih bukhari/i) && `al-Bukhārī ${in_('Bukhari')}`.trim(), has(/sahih muslim/i) && `Muslim ${in_('Muslim')}`.trim()].filter(Boolean).join(', '),
  ].filter(Boolean).join(', ');
  return main && more ? `${main}: ${more}` : main || more.replace(/^./, (c) => c.toUpperCase());
}
const GRADER: [RegExp, string][] = [[/albani/i, 'al-Albānī'], [/zubair|zai/i, 'Zubayr ʿAlī Zaʾī'], [/arna/i, 'Shuʿayb al-Arnāʾūṭ'], [/shakir/i, 'Aḥmad Shākir'], [/darussalam/i, 'Darussalam']];

/** “272, 273” is “272–273”, “80 b” is “80b”, and what stands in an introduction says so. */
export function numberOf(theirs: string, intro: boolean): string {
  const l = theirs.split(',').map((x) => x.replace(/introduction/i, '').replace(/\s+/g, '')).filter(Boolean);
  if (!l.length) return '';
  const v = l.map(Number), row = l.length > 1 && v.every((x, i) => !i || x === v[i - 1] + 1), n = row ? `${l[0]}–${l.at(-1)}` : l.join(', ');
  return intro || /introduction/i.test(theirs) ? `Introduction ${n}` : n;
}
/** Chapters that the app numbers in another way than they do. Places that people have kept point to its own numbers. */
const PLACES: Record<string, Record<string, number>> = { shamail: { '8b': 99 }, qudsi: { '2': 0 } };
const digits = (n: string) => n.match(/\d+/g) ?? [];
/** The books that come without an English translation for a good part, or without numbers, would say so here: nothing is made up. */
export function bookOf(id: string, parts: TheirBook[], texts: Map<string, TheirHadith[]>, known: Known): { index: Index; chapters: Map<number, Text[]>; lost: number } {
  const graders = [...known.graders], waiting = new Map(Object.entries(known.books[id] ?? {}).map(([k, l]) => [k, [...l]])), chapters = new Map<number, Text[]>();
  const grader = (n: string) => { const i = graders.indexOf(n); return i < 0 ? graders.push(n) - 1 : i; };
  const idOf = (p: TheirBook) => PLACES[id]?.[p.bookNumber] ?? (/^\d+$/.test(p.bookNumber) ? +p.bookNumber : 0);
  // The introduction of Muslim counts from 1, and so does the book after it. Elsewhere the numbers just go on, and need no word before them.
  const isIntro = (p: TheirBook) => p.bookNumber === 'introduction', rest = new Set(parts.filter((p) => !isIntro(p)).flatMap((p) => (texts.get(p.bookNumber) ?? []).flatMap((h) => digits(h.hadithNumber ?? ''))));
  const anew = parts.some((p) => isIntro(p) && (texts.get(p.bookNumber) ?? []).some((h) => digits(h.hadithNumber ?? '').some((n) => rest.has(n))));
  // Equal texts get what is known of them in the order of the chapters, whatever order these come in.
  const list = [...parts].sort((a, b) => idOf(a) - idOf(b)).map((p): Chapter => {
    const num = idOf(p), name = (l: string) => p.book.find((b) => b.lang === l)?.name ?? '';
    const out = (texts.get(p.bookNumber) ?? []).flatMap((h): Text[] => {
      const say = (l: string) => h.hadith.find((x) => x.lang === l), t = plain(say('ar')?.body ?? '', false), e = plain(say('en')?.body ?? '', true);
      if (!t && !e) return [];
      const k = t ? waiting.get(markOf(t))?.shift() : undefined;
      // Al-Bukhari and Muslim took in only what they judged sound themselves: the app says so once, and not beside each text.
      const own = id === 'bukhari' || id === 'muslim' ? [] : (say('en')?.grades ?? []).flatMap((g): [number, string][] => { const who = GRADER.find(([r]) => r.test(`${g.graded_by ?? ''} ${g.grade ?? ''}`))?.[1], v = verdict(g.grade ?? ''); return who && v ? [[grader(who), v]] : []; });
      const g = k?.g?.map(([a, b]): [number, string] => [a, known.verdicts[b]]) ?? own;
      return [{ n: numberOf(h.hadithNumber ?? '', anew && isIntro(p)), t, ...(e ? { e } : {}), ...(g.length ? { g } : {}), ...(k?.x ? { x: k.x } : {}) }];
    });
    if (chapters.has(num)) throw new Error(`${id} has two parts ${num}`);
    chapters.set(num, out);
    const ns = out.map((h) => h.n).filter((n) => /^\d/.test(n));
    return { id: num, en: nice(name('en')), ar: plainly(name('ar')), n: out.length, from: ns[0]?.split(/[–,]/)[0] ?? '', to: ns.at(-1)?.split(/[–, ]+/).at(-1) ?? '', x: out.filter((h) => h.x).length };
  });
  let lost = 0; for (const l of waiting.values()) lost += l.length;
  return { index: { graders, chapters: list.filter((c) => c.n).sort((a, b) => (parseInt(a.from) || 0) - (parseInt(b.from) || 0)) }, chapters, lost };
}
