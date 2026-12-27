// From written words to sounds: Hafs ʿan ʿĀsim, by the way of ash-Shāṭibiyyah.
//
// Input: words of the Tanzil Uthmani text, and where the reciter starts and stops.
// Output: the sounds to be said (in the phonetic script the listening model writes), the holds with
// their counts, and for every letter cluster its rule and its transliteration.
//
// The phonetic script follows quran-transcript (MIT, github.com/obadx/quran-transcript); scripts/check-phonetics.ts
// compares this file with it over the whole Quran, in connected reading and at every possible stop.

import { MARK, SMALL_WAW, SMALL_YEH, type Cluster, type Word } from './text.ts';

export type Rule =
  | 'lazim' | 'muttasil' | 'munfasil' | 'arid' | 'lin' | 'tabii'
  | 'ghunnah' | 'ikhfa' | 'iqlab' | 'idgham_ghunnah' | 'ikhfa_shafawi' | 'idgham_shafawi'
  | 'idgham' | 'qalqalah' | 'heavy' | 'shamsi' | 'wasl' | 'silent';

export interface Phone {
  /** Symbol in the phonetic script. */
  s: string;
  /** How many times the script writes it (one per count for a vowel, 2 for a doubled letter…). */
  n: number;
  w: number;
  c: number;
  kind: 'cons' | 'vowel' | 'long' | 'nasal' | 'lin' | 'bounce' | 'sakt';
}

export interface Hold {
  id: number;
  rule: Rule;
  kind: 'madd' | 'nasal';
  w: number;
  c: number;
  /** Phones [p0, p1) that are held (for a madd, its short vowel included). */
  p0: number;
  p1: number;
  target: number;
  allowed: number[];
  /** A madd by exchange, linking madd, etc.: finer name for the lesson text. */
  note?: 'iwad' | 'sila' | 'badal' | 'harfi';
}

export interface Mark {
  rule: Rule;
  hold?: number;
}

export interface ClusterReading {
  /** Main rule, for the colour. */
  rule?: Rule;
  /** All that applies to the letter. */
  marks: Mark[];
  /** Transliteration of what is said on this cluster. */
  say: string;
  /** Where that stands in the transliteration of the word. */
  from: number;
  to: number;
  heavy: boolean;
  doubled: boolean;
}

export interface WordReading {
  w: number;
  clusters: ClusterReading[];
  say: string;
  p0: number;
  p1: number;
}

export interface Reading {
  phones: Phone[];
  holds: Hold[];
  words: WordReading[];
  /** One entry per breath: word range and phone range. */
  breaths: { from: number; to: number; p0: number; p1: number }[];
}

export interface Way {
  munfasil: 2 | 4 | 5;
  muttasil: 4 | 5;
  arid: 2 | 4 | 6;
}
export const DEFAULT_WAY: Way = { munfasil: 4, muttasil: 4, arid: 4 };

type V = '' | 'a' | 'u' | 'i' | 'e';
interface Long { v: 'a' | 'u' | 'i' | 'e'; c: number; madda: boolean; sila: boolean; implicit?: boolean }
interface Item {
  w: number;
  c: number;
  C: string;
  gem: boolean;
  v: V;
  tan: boolean;
  /** Cluster of the alif (or yaa) that carries a tanwin-fath at a stop. */
  iwad: number;
  /** Cluster of an alif said only at a stop (أَنَا۠). */
  rect: number;
  sk: boolean;
  bare: boolean;
  long: Long | null;
  wasl: boolean;
  taMarbuta: boolean;
  stopped: boolean;
  tanwinNun: boolean;
  harfi: boolean;
  art: boolean;
  /** A joining alif that opens the breath: its vowel was only added to begin with. */
  begun?: boolean;
  // set by the rules
  merge?: 'idgham' | 'shamsi' | 'idgham_ghunnah' | 'idgham_shafawi';
  nasal?: Rule;
  /** Written length of a doubled nasal that receives a merged nun or mim. */
  takes?: 'nasal' | 'plain';
}

const HAMZAS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ']);
const HEAVY = new Set([...'خصضغطقظ']);
const THROAT = new Set([...'ءهعحغخ']);
const QALQALAH = new Set([...'قطبجد']);
const item = (w: number, c: number, C: string, x: Partial<Item> = {}): Item => ({
  w, c, C, gem: false, v: '', tan: false, iwad: -1, rect: -1, sk: false, bare: false, long: null, wasl: false,
  taMarbuta: false, stopped: false, tanwinNun: false, harfi: false, art: false, ...x,
});

/** The letters that open some surahs, said by their names. 6 = held six counts, 2 = two, 'ع' is a lin. */
const NAMES: Record<string, [string, V, boolean][]> = {
  ا: [['ء', 'a', false], ['ل', 'i', false], ['ف', '', false]],
  ل: [['ل', 'a', true], ['م', '', false]],
  م: [['م', 'i', true], ['م', '', false]],
  ص: [['ص', 'a', true], ['د', '', false]],
  ر: [['ر', 'a', true]],
  ك: [['ك', 'a', true], ['ف', '', false]],
  ه: [['ه', 'a', true]],
  ي: [['ي', 'a', true]],
  ى: [['ي', 'a', true]],
  ع: [['ع', 'a', false], ['ي', '', false], ['ن', '', false]],
  ط: [['ط', 'a', true]],
  س: [['س', 'i', true], ['ن', '', false]],
  ح: [['ح', 'a', true]],
  ق: [['ق', 'a', true], ['ف', '', false]],
  ن: [['ن', 'u', true], ['ن', '', false]],
};
export const OPENERS = new Set(['الم', 'المص', 'الر', 'المر', 'كهيعص', 'طه', 'طسم', 'طس', 'يس', 'ص', 'حم', 'عسق', 'ق', 'ن']);

const harakaOf = (m: string): [V, boolean] =>
  m.includes(MARK.fatha) ? ['a', false] : m.includes(MARK.damma) ? ['u', false] : m.includes(MARK.kasra) ? ['i', false]
    : m.includes(MARK.fathatan) ? ['a', true] : m.includes(MARK.dammatan) ? ['u', true] : m.includes(MARK.kasratan) ? ['i', true]
      : ['', false];

export function isOpener(word: Word): boolean {
  return !!word.named || (OPENERS.has(word.clusters.map((c) => c.base).join('')) && !/[\u064B-\u0652]/.test(word.text));
}

function parse(word: Word, w: number): Item[] {
  const out: Item[] = [];
  const cl = word.clusters;
  if (isOpener(word)) {
    cl.forEach((k, c) => {
      for (const [C, v, long] of NAMES[k.base]) {
        out.push(item(w, c, C, {
          v, harfi: true, sk: v === '',
          long: long ? { v: v as 'a' | 'u' | 'i', c, madda: k.marks.includes(MARK.madda), sila: false } : null,
        }));
      }
    });
    return out;
  }

  cl.forEach((k, c) => {
    const m = k.marks;
    const prev = out[out.length - 1] as Item | undefined;
    const has = (x: string) => m.includes(x);
    const [v, tan] = harakaOf(m);
    const voiced = v !== '' || has(MARK.shadda) || has(MARK.sukun);
    const madda = has(MARK.madda);
    const lengthen = (lv: Long['v'], sila = false) => { if (prev) prev.long = { v: lv, c, madda, sila }; };
    const push = (C: string, x: Partial<Item> = {}) => {
      const it = item(w, c, C, { v, tan, gem: has(MARK.shadda), sk: has(MARK.sukun), bare: !voiced, ...x });
      if (has(MARK.dagger)) { it.v = 'a'; it.long = { v: 'a', c, madda, sila: false }; it.bare = false; }
      out.push(it);
    };

    if (has(MARK.zero)) return; // written, never said
    if (k.base === 'ٱ') return void out.push(item(w, c, 'ء', { wasl: true }));
    if (HAMZAS.has(k.base)) return push('ء');
    if (k.base === 'ر' && has(MARK.hamzaAbove)) { // فَٱدَّٰرَْٰٔتُمْ: raa with its vowel, then a hamza at rest
      out.push(item(w, c, 'ر', { v }), item(w, c, 'ء', { sk: true }));
      return;
    }
    if (k.base === 'ا') {
      if (has(MARK.tashil)) return push('ٲ', { v: 'a', bare: false });
      if (has(MARK.rect)) { if (prev) prev.rect = c; return; }
      if (prev?.tan) { prev.iwad = c; return; }
      if (prev?.v === 'a' && !prev.long) lengthen('a');
      return;
    }
    if (k.base === 'ـ') {
      if (has(MARK.hamzaAbove)) return push('ء');
      if (has(MARK.noonHigh)) return push('ن', { bare: true });
      if (has(MARK.yehHigh)) return v ? push('ي') : lengthen('i');
      if (has(MARK.dagger)) lengthen('a');
      return;
    }
    if (k.base === SMALL_WAW) return lengthen('u', prev?.C === 'ه' && c === cl.length - 1);
    if (k.base === SMALL_YEH) return v ? push('ي') : lengthen('i', prev?.C === 'ه' && c === cl.length - 1);
    if (k.base === 'و') {
      if (has(MARK.dagger) && !voiced) return lengthen('a');
      if (!voiced && prev?.v === 'u' && !prev.long) return lengthen('u');
      return push('و');
    }
    if (k.base === 'ى' || k.base === 'ي') {
      if (has(MARK.hamzaAbove)) return push('ء');
      if (!voiced && cl[c + 1]?.base === 'ي' && cl[c + 1].marks.includes(MARK.shadda)) return; // بِأَييِّكُمُ
      if (has(MARK.dagger) && !voiced) return lengthen(prev?.v === 'e' ? 'e' : 'a');
      if (!voiced && prev) {
        if (prev.tan) { prev.iwad = c; return; }
        if (prev.v === 'i' && !prev.long) return lengthen('i');
        if (prev.v === 'a' && !prev.long) return lengthen('a');
      }
      return push('ي');
    }
    if (k.base === 'ة') return push('ت', { taMarbuta: true });
    if (k.base === 'ص' && has(MARK.seenHigh)) return push('س');
    if (has(MARK.imala)) return push(k.base, { v: 'e', bare: false });
    push(k.base);
  });

  // The name of Allah is written without its long alif.
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i], h = out[i + 1];
    if (a.C === 'ل' && b.C === 'ل' && b.gem && b.v === 'a' && !b.long && h?.C === 'ه' && h.v !== '' &&
      (i + 2 === out.length || (i + 3 === out.length && out[i + 2].C === 'م' && out[i + 2].gem))) {
      b.long = { v: 'a', c: b.c, madda: false, sila: false, implicit: true };
    }
  }
  const first = out.findIndex((x) => x.wasl);
  if (first >= 0 && out[first + 1]?.C === 'ل' && isArticle(cl, out[first].c)) out[first + 1].art = true;
  return out;
}

function isArticle(cl: Cluster[], at: number): boolean {
  const lam = cl[at + 1], next = cl[at + 2];
  if (lam?.base !== 'ل') return false;
  // «ٱلْتَقَى»: a lam that keeps its sukun before a taa belongs to the verb, the article's would have merged.
  return !(lam.marks.includes(MARK.sukun) && next?.base === 'ت');
}

const ARID_DAMMA = /^ٱ(مْشُ|قْضُ|بْنُ|ئْتُ|مْضُ)/;
const NOUN = /^ٱ(سْم|بْن|مْر|ثْن)/;
function waslVowel(word: Word, items: Item[]): V {
  if (isArticle(word.clusters, 0)) return 'a';
  if (NOUN.test(word.text) || ARID_DAMMA.test(word.text)) return 'i';
  return items.find((x, i) => i > 0 && x.v !== '')?.v === 'u' ? 'u' : 'i';
}

const VOWEL: Record<string, string> = { a: MARK.fatha, u: MARK.damma, i: MARK.kasra, e: MARK.imala };
const LONG: Record<string, string> = { a: 'ا', u: 'ۥ', i: 'ۦ', e: 'ـ' };

/** One breath, from word `from` to word `to`, both included. */
function breath(ws: Word[], from: number, to: number, way: Way, startsClean: boolean, stops: boolean): {
  items: Item[]; silent: { w: number; c: number; rule: Rule }[];
} {
  const silent: { w: number; c: number; rule: Rule }[] = [];
  let its: Item[] = [];
  for (let w = from; w <= to; w++) {
    const p = parse(ws[w], w);
    if (w === from && startsClean && p.length) {
      const f = p[0];
      if (f.wasl) {
        f.v = waslVowel(ws[w], p);
        f.wasl = false;
        f.begun = true;
        const h = p[1];
        if (h?.C === 'ء' && h.v === '' && h.sk) { // two hamzas meet: ٱئْتِ → īti
          f.long = { v: f.v as 'i' | 'u', c: h.c, madda: false, sila: false };
          p.splice(1, 1);
        }
      } else {
        f.gem = false; // the shadda came from merging with the word before
        if (f.C === 'ل' && f.sk && p[1]?.C === 'ء') p.unshift(item(w, f.c, 'ء', { v: 'a' })); // لْـَٔيْكَةِ → al-ʾaykah
        else if (f.v === '' && !f.harfi) f.v = 'i';
      }
    }
    its = its.concat(p);
  }

  // Stopping: the last letter rests.
  if (stops && its.length) {
    const z = its[its.length - 1], y = its[its.length - 2] as Item | undefined;
    if (z.rect >= 0) { z.v = 'a'; z.long = { v: 'a', c: z.rect, madda: false, sila: false }; }
    else if (z.long?.sila) { silent.push({ w: z.w, c: z.long.c, rule: 'silent' }); z.long = null; z.v = ''; z.stopped = true; }
    else if (z.long) { z.long.madda = false; }
    else if (/\u064F\u062D\u0652\u0649\u0650$/.test(ws[to].text)) z.long = { v: 'i', c: z.c, madda: false, sila: false, implicit: true }; // يُحْىِ → yuḥyī
    else if (z.tan && z.v === 'a' && !z.taMarbuta) {
      z.tan = false;
      z.long = { v: 'a', c: z.iwad >= 0 ? z.iwad : z.c, madda: false, sila: false, implicit: z.iwad < 0 };
    } else if (y && !z.gem && !y.long && z.v !== '' && z.w === y.w &&
      ((z.C === 'ي' && y.v === 'i') || (z.C === 'و' && y.v === 'u'))) { // هُوَ → hū
      y.long = { v: y.v as 'i' | 'u', c: z.c, madda: false, sila: false };
      its.pop();
    } else {
      if (z.v !== '') z.stopped = true;
      z.v = ''; z.tan = false; z.bare = false;
      if (z.taMarbuta) z.C = 'ه';
    }
  }

  // Joining: hamzat al-wasl falls, and what meets it changes.
  for (let i = 0; i < its.length; i++) {
    const it = its[i];
    if (!it.wasl) continue;
    const p = its[i - 1];
    if (p) {
      if (p.tan) p.tanwinNun = true; // marked: its nun takes a kasra
      if (p.long) { silent.push({ w: p.w, c: p.long.c, rule: 'silent' }); p.long = null; }
      if (p.rect >= 0) silent.push({ w: p.w, c: p.rect, rule: 'silent' });
    }
    silent.push({ w: it.w, c: it.c, rule: 'wasl' });
    its.splice(i--, 1);
  }

  // Tanwin is a nun that is said and not written.
  for (let i = 0; i < its.length; i++) {
    const it = its[i];
    if (!it.tan) continue;
    if (it.iwad >= 0) silent.push({ w: it.w, c: it.iwad, rule: 'silent' });
    its.splice(i + 1, 0, item(it.w, it.c, 'ن', { v: it.tanwinNun ? 'i' : '', tanwinNun: true }));
    it.tan = false; it.tanwinNun = false;
    i++;
  }

  // Nun, mim, and letters that merge.
  for (let i = 0; i < its.length; i++) {
    const it = its[i], nx = its[i + 1] as Item | undefined;
    const cut = ws[it.w].sakt && nx && nx.w !== it.w; // a sakt keeps the two letters apart
    if (it.C === 'ن' && it.gem) it.nasal = 'ghunnah';
    if (it.C === 'م' && it.gem) it.nasal = 'ghunnah';
    if (it.v !== '' || it.long || it.gem || !nx || cut) continue;
    if (it.C === 'ن') {
      const L = nx.C, joined = nx.w === it.w && !it.tanwinNun;
      if (THROAT.has(L)) continue;
      if (L === 'ب') { it.nasal = 'iqlab'; continue; }
      if ('يومن'.includes(L)) {
        if (joined && !(it.harfi && L === 'م')) continue; // دُنْيَا: clear inside one word
        if (it.harfi && L === 'و') continue; // يسٓ وَٱلْقُرْءَانِ
        it.merge = 'idgham_ghunnah';
        nx.takes = 'nasal';
        if (L === 'م' || L === 'ن') nx.gem = true;
        continue;
      }
      if (L === 'ل' || L === 'ر') { it.merge = 'idgham'; nx.gem = true; continue; }
      it.nasal = 'ikhfa';
    } else if (it.C === 'م') {
      if (nx.C === 'ب') it.nasal = 'ikhfa_shafawi';
      else if (nx.C === 'م') { it.merge = 'idgham_shafawi'; nx.gem = true; nx.takes = 'nasal'; }
    } else if (it.bare && nx.gem) {
      it.merge = it.C === 'ل' && it.art ? 'shamsi' : 'idgham';
    }
  }
  return { items: its, silent };
}

/** Is the raa heavy? */
function heavyRaa(its: Item[], i: number): boolean {
  const r = its[i];
  if (r.v === 'e') return false;
  if (r.v === 'a' || r.v === 'u') return true;
  if (r.v === 'i') return false;
  let k = i - 1;
  if (k < 0) return true;
  if (its[k].long) return its[k].long!.v !== 'i';
  if (its[k].v === '' ) {
    if (its[k].C === 'ي') return false;
    k--;
    if (k < 0) return true;
  }
  if (its[k].v !== 'i' || its[k].begun) return true;
  const nx = its[i + 1];
  if (nx && nx.w === r.w && HEAVY.has(nx.C) && nx.v !== 'i') return true; // قِرْطَاس
  return its[k].w !== r.w; // an incidental kasra
}

const LATIN: Record<string, string> = {
  ء: 'ʾ', ٲ: 'ʾ', ب: 'b', ت: 't', ث: 'th', ج: 'j', ح: 'ḥ', خ: 'kh', د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 'ṣ',
  ض: 'ḍ', ط: 'ṭ', ظ: 'ẓ', ع: 'ʿ', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'w', ي: 'y',
};
const LATIN_LONG: Record<string, string> = { a: 'ā', u: 'ū', i: 'ī', e: 'ē' };

export interface ReadOptions {
  way?: Way;
  /** Breaths as [first word, last word] pairs, in the order recited. Default: everything in one breath. */
  breaths?: [number, number][];
  /** The last breath runs on (the reciter has not stopped yet): keep the connected form at its end. */
  open?: boolean;
  /** Cluster indices, per word, where a prefix ends: a hyphen in the transliteration. */
  hyphens?: (number[] | undefined)[];
}

export function read(ws: Word[], opts: ReadOptions = {}): Reading {
  const way = opts.way ?? DEFAULT_WAY;
  const spans = opts.breaths ?? [[0, ws.length - 1]];
  const phones: Phone[] = [], holds: Hold[] = [], out: WordReading[] = [], breaths: Reading['breaths'] = [];

  spans.forEach(([from, to], bi) => {
    const { items: its, silent } = breath(ws, from, to, way, true, !(opts.open && bi === spans.length - 1));
    const p00 = phones.length, base = out.length;
    for (let w = from; w <= to; w++) {
      out.push({
        w, p0: -1, p1: -1, say: '',
        clusters: ws[w].clusters.map(() => ({ marks: [], say: '', from: 0, to: 0, heavy: false, doubled: false })),
      });
    }
    const at = (w: number, c: number) => out[base + w - from].clusters[c];
    const mark = (w: number, c: number, rule: Rule, hold?: number) => { at(w, c).marks.push({ rule, hold }); };
    const add = (s: string, n: number, it: { w: number; c: number }, kind: Phone['kind']) =>
      phones.push({ s, n, w: it.w, c: it.c, kind }) - 1;
    const hold = (rule: Rule, kind: Hold['kind'], w: number, c: number, p0: number, target: number, allowed: number[], note?: Hold['note']) => {
      const id = holds.length;
      holds.push({ id, rule, kind, w, c, p0, p1: phones.length, target, allowed, note });
      mark(w, c, rule, id);
    };
    const say = (w: number, c: number, t: string) => { at(w, c).say += t; };

    its.forEach((it, i) => {
      const nx = its[i + 1] as Item | undefined, pv = its[i - 1] as Item | undefined;
      const heavy = HEAVY.has(it.C) || (it.C === 'ر' && heavyRaa(its, i)) ||
        (it.C === 'ل' && it.long?.implicit === true && it.v === 'a' && it.gem && allahHeavy(its, i));
      const cr = at(it.w, it.c);
      const start = phones.length;

      if (it.merge) {
        // Said as the first half of the letter it merges into.
        mark(it.w, it.c, it.merge);
        if (nx) say(it.w, it.c, LATIN[nx.C]);
        return;
      }

      // --- the consonant
      const merged = pv?.merge;
      let n = it.gem ? 2 : 1;
      let sym = it.C;
      let kind: Phone['kind'] = 'cons';
      if (it.nasal === 'ikhfa') { sym = 'ں'; n = 3; kind = 'nasal'; }
      else if (it.nasal === 'iqlab' || it.nasal === 'ikhfa_shafawi') { sym = '۾'; n = 3; kind = 'nasal'; }
      else if (it.gem && (it.C === 'ن' || it.C === 'م')) { n = it.v === '' ? 3 : 4; kind = 'nasal'; }
      else if (it.takes === 'nasal') { n = 3; kind = 'nasal'; }

      const lin = it.v === '' && (it.C === 'و' || it.C === 'ي') && !it.gem && !it.long && pv && pv.v === 'a' && !pv.long &&
        pv.w === it.w && nx && nx.v === '' && !nx.long && !nx.gem && (it.harfi || (i + 2 === its.length && nx.stopped));
      if (lin) {
        const c = it.harfi ? 6 : way.arid;
        const p = add(sym, c - 1, it, 'lin');
        // A lin is held on its waw or yaa, together with the short vowel before it.
        hold(it.harfi ? 'lazim' : 'lin', 'madd', it.w, it.c, p - 1, c, it.harfi ? [4, 6] : [2, 4, 6], it.harfi ? 'harfi' : undefined);
      } else {
        const p = add(sym, n, it, kind);
        if (kind === 'nasal') {
          const rule: Rule = it.nasal && it.nasal !== 'ghunnah' ? it.nasal
            : merged === 'idgham_ghunnah' || merged === 'idgham_shafawi' ? merged : 'ghunnah';
          // Written on the nun or tanwin that merged, heard on the letter that follows.
          const src = (merged === 'idgham_ghunnah' || merged === 'idgham_shafawi') && pv ? pv : it;
          if (src !== it) at(src.w, src.c).marks = at(src.w, src.c).marks.filter((m) => m.rule !== rule);
          hold(rule, 'nasal', src.w, src.c, p, 2, [2]);
          if (src !== it) mark(it.w, it.c, rule, holds.length - 1);
        }
      }
      if (it.gem && !merged) cr.doubled = true;
      if (heavy) { cr.heavy = true; mark(it.w, it.c, 'heavy'); }

      const roman = sym === '۾' ? 'm' : sym === 'ں' ? 'n' : LATIN[it.C];
      const twice = it.gem && !merged;
      say(it.w, it.c, twice ? roman + roman : roman);

      // --- the bounce
      const cut = it.v === '' && !it.long && QALQALAH.has(it.C) && !(it.bare && nx && nx.w === it.w);
      if (cut) { add('ڇ', 1, it, 'bounce'); mark(it.w, it.c, 'qalqalah'); }

      // --- the vowel
      if (it.C === 'ٲ') say(it.w, it.c, 'a'); // the eased hamza and its vowel are one sound in the script
      else if (it.v !== '') {
        const p = add(VOWEL[it.v], 1, it, 'vowel');
        if (!it.long) { say(it.w, it.c, it.v === 'e' ? 'e' : it.v); }
        else {
          const L = it.long, same = nx && nx.w === it.w;
          let rule: Rule = 'tabii', target = 2, allowed = [2];
          let note: Hold['note'] = L.implicit && it.v === 'a' && !(it.C === 'ل' && it.gem) ? 'iwad' : it.iwad === L.c && it.iwad >= 0 ? 'iwad'
            : L.sila ? 'sila' : it.C === 'ء' ? 'badal' : undefined;
          if (nx) {
            const last = i + 2 === its.length;
            if (nx.C === 'ء' && same && !callParticle(ws[it.w], L.c)) {
              rule = 'muttasil'; target = way.muttasil; allowed = nx.stopped && last ? [4, 5, 6] : [4, 5];
            } else if (nx.C === 'ء' && !nx.harfi) {
              rule = 'munfasil'; target = way.munfasil; allowed = way.munfasil === 2 ? [2] : [4, 5];
            } else if (it.harfi && L.madda && nx.v === '' && nx.harfi && same) {
              rule = 'lazim'; target = 6; allowed = [6]; note = 'harfi';
            } else if (same && (nx.gem || (nx.v === '' && !nx.stopped && !nx.harfi))) {
              rule = 'lazim'; target = 6; allowed = [6];
            } else if (last && nx.stopped && same) {
              rule = 'arid'; target = way.arid; allowed = [2, 4, 6];
            }
          }
          add(LONG[L.v], target, { w: it.w, c: L.c }, 'long');
          hold(rule, 'madd', it.w, L.c, p, target, allowed, note);
          say(it.w, L.c, LATIN_LONG[L.v]);
        }
      }

      // --- the sakt
      if (ws[it.w].sakt && nx && nx.w !== it.w) add('ۜ', 1, it, 'sakt');

      const wr = out[base + it.w - from];
      if (wr.p0 < 0) wr.p0 = start;
      wr.p1 = phones.length;
    });

    for (const s of silent) if (!at(s.w, s.c).marks.length) mark(s.w, s.c, s.rule);

    // Letters that are written and that no sound came from.
    for (let w = from; w <= to; w++) {
      const wr = out[base + w - from];
      wr.clusters.forEach((cr) => {
        if (!cr.say && !cr.marks.length) cr.marks.push({ rule: 'silent' });
        cr.rule = mainRule(cr);
      });
      wr.say = romanWord(wr.clusters, isOpener(ws[w]) ? 'all' : opts.hyphens?.[w]);
      if (wr.p0 < 0) { // a word whose every sound merged into its neighbours
        const prevEnd = w > from ? out[base + w - from - 1].p1 : p00;
        wr.p0 = wr.p1 = prevEnd;
      }
    }
    breaths.push({ from, to, p0: p00, p1: phones.length });
  });
  return { phones, holds, words: out, breaths };
}

/** The lam of the name of Allah is heavy after a or u, light after i. */
function allahHeavy(its: Item[], i: number): boolean {
  let k = i - 1;
  while (k >= 0 && its[k].C === 'ل' && its[k].merge) k--;
  if (k < 0) return true;
  return (its[k].long?.v ?? its[k].v) !== 'i';
}

/** يَـٰٓأَيُّهَا, هَـٰٓؤُلَآءِ: written as one word, but the call and the "ha" are words of their own. */
function callParticle(word: Word, longCluster: number): boolean {
  const cl = word.clusters;
  if (cl[longCluster].base !== 'ـ') return false;
  const k = longCluster - 1;
  if (k < 0 || !(cl[k].base === 'ي' || cl[k].base === 'ه')) return false;
  return k === 0 || (k === 1 && 'وفأ'.includes(cl[0].base));
}

const ORDER: Rule[] = ['lazim', 'muttasil', 'munfasil', 'arid', 'lin', 'ghunnah', 'ikhfa', 'iqlab', 'idgham_ghunnah',
  'ikhfa_shafawi', 'idgham_shafawi', 'qalqalah', 'tabii', 'idgham', 'shamsi', 'wasl', 'silent', 'heavy'];
function mainRule(cr: ClusterReading): Rule | undefined {
  for (const r of ORDER) if (cr.marks.some((m) => m.rule === r)) return r;
  return undefined;
}

/** Joins what the letters say, and notes where each of them stands. The letters that open a surah are kept apart. */
function romanWord(cl: ClusterReading[], cuts?: number[] | 'all'): string {
  let t = '';
  cl.forEach((c, i) => {
    if (t) t += cuts === 'all' ? ' ' : cuts?.includes(i) ? '-' : '';
    c.from = t.length;
    t += t ? c.say : c.say.replace(/^ʾ/, '');
    c.to = t.length;
  });
  return t;
}

/** The sounds as one string in the phonetic script (what the model would write for a correct recitation). */
export const script = (r: Reading): string => r.phones.map((p) => p.s.repeat(p.n)).join('');
