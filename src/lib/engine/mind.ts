// Minds a recitation by heart while it goes on: tells which words were left out, or came out as something else.
// It speaks up as soon as what follows makes it certain, and it does not say the same thing twice.

import { isOpener, type Phone } from '../tajweed/phonetize.ts';
import type { Word } from '../tajweed/text.ts';
import { alike, type Posterior, type Spot } from './align.ts';
import type { Heard, Track, Visit } from './track.ts';
import { misnamed } from './names.ts';
import { weigh } from './weigh.ts';
import type { Odd } from './decide.ts';

export interface Slip {
  /** The word that should have come. */
  w: number;
  /** The frame where it went wrong. */
  t: number;
  kind: 'skipped' | 'other';
  /** The reciter went back and said it right. */
  mended: boolean;
  /** What the second model heard instead of one of its sounds, with the number of the letter. */
  odd?: { c: number; other: string };
}

/** What is expected of a recitation by heart. */
export interface Plan {
  /** Words that may be left out: what is said before a recitation, and the basmala between two surahs. */
  free: number[];
  /** The word that comes next. Those before it were said the last time, and may be said again. */
  first: number;
  /** The words with which a surah begins. When one is over, the reciter may go anywhere. */
  heads: number[];
  /** The words with which a verse begins. */
  starts?: number[];
}

/** Set on 6,500 right words and 4,300 replaced ones, see research/heart.md. */
export const SURE = {
  /** A word was another one when it fits as badly as this, see `score`. */
  other: 7,
  /** The same while the voice goes on, when there is less to go by. */
  soon: 8,
  /** The same where it sounded like the words of another verse. */
  mixed: 3.5,
  /** Sounds of the next words that have to follow before a word is judged. */
  next: 3,
  /** One of its sounds was another one, by the second model: by this much, and while the voice goes on. */
  odd: 7,
  oddSoon: 8,
  /** Seconds of quiet before the last word of a breath is judged. */
  pause: 0.6,
  /** Sounds that have to follow in the right order before a jump over some words is one. */
  after: 6,
  /** And so many more, one for every other word that lies between, for a jump that goes far. */
  far: 5,
  /** Right sounds of the words before a recitation that show that they were said. */
  opening: 8,
  /** How badly these may fit at the most. */
  fits: 1.5,
  /** Sounds after the last word that was certain which belong nowhere: something else is being said. In a pause, there will be no more of them. */
  lost: 7,
  lostInPause: 6,
  /** Sounds after the last word that was certain: the reciter is somewhere else. After other letters than those that open the surah, it also takes so many right ones to believe that this is the one. */
  astray: 12,
  /** How much likelier a word that has only half been said must be than any other. */
  lead: 8,
};
/** No single sound counts for more than this, or than that if it was nearly the right one. */
const MOST = 13, NEARLY = 3;
/** What the frames of a word say against it, next to its single sounds. */
const LOSS = 0.77;
/** The score of an opening that was another one. */
const WRONG = 99;
/** So many visits to words are looked at again each time, and this many in a row are certain. */
export const LATELY = 16;
const LONG = 12;
const VOWELS = '\u064E\u064F\u0650';

/** A breath as it was said: its sounds in order, and the frames in which each was heard. */
export interface Said { phones: Phone[]; spots: Spot[]; a: number; b: number; /** Its last word. */ to: number; /** It is being said now. */ now: boolean }
/** `sure`: judged in a pause. */
interface Fit { w: number; a: number; score: number; sure: boolean }
/** What the second model says about a word: the sound that speaks most against it, and which letter of the word that is. */
export interface Second extends Odd { w: number; a: number; c: number; sure: boolean; /** They seemed to stop after it, so its last vowel was not expected. */ stop: boolean }
/** Sounds [i, j) of a breath are a word. */
export interface Part { v: Visit; i: number; j: number; sure: boolean }

export class Mind {
  readonly slips: Slip[] = [];
  /** The words that were said for certain. They are shown, so none is ever taken back. */
  readonly said = new Set<number>();
  /** The frame from which on the reciter has been somewhere else, or −1 if they are where they should be. */
  astray: number;
  /** Nothing has been said yet, or a surah has just ended: they may be anywhere. */
  anywhere = true;
  /** The word said last, as far as that is certain. */
  place = -1;
  /** The first word of a surah of which only a few sounds have been said, or −1: they may be in another one. */
  begins = -1;
  /** Where they last left the text, once that has been noted. */
  private left = -99;
  /** Words that seemed to be left out, but were not: something like the words of a later verse was said there. */
  private mixed = new Set<number>();
  private free: Set<number>;
  private first: number;
  private heads: number[];
  private starts: Set<number>;
  /** How badly each word fitted when it was said. */
  private fits: Fit[] = [];
  /** The same by the second model. */
  readonly seconds: Second[] = [];
  /** Words after which it seemed as if they had stopped, that it has been asked about. */
  private seams: { w: number; b: number }[] = [];
  /** Where a run of words began that was not simply the next one, and was certain. */
  private begun: { w: number; a: number }[] = [];

  /** The frame it begins with. */
  private from: number;
  /** The place was only found by what was said there: its first word may have been cut. */
  private cut: number;

  private ws: Word[];
  /** The verse each word belongs to: from one word to another. */
  private verses: ([from: number, to: number] | null)[] = [];

  /** `from`: the frame from which on the reciter has been at this place, when they were expected at another. */
  constructor(ws: Word[], { free, first, heads, starts = [] }: Plan, from = -1) {
    this.ws = ws;
    this.free = new Set(free); this.first = first; this.heads = heads; this.starts = new Set(starts);
    this.astray = this.from = Math.max(0, from);
    this.cut = from < 0 ? -1 : first;
    let verse: [number, number] | null = null;
    for (let w = 0; w < ws.length; w++) {
      if (this.free.has(w)) verse = null; else if (!verse || this.starts.has(w)) verse = [w, w + 1]; else verse[1] = w + 1;
      this.verses.push(verse);
    }
  }
  /** The verse that a word belongs to, or null for what is said before one. */
  verse(w: number) { return this.verses[w]; }

  /** Which of the surahs a word is in. */
  private surah(w: number) { return this.heads.findLastIndex((h) => h <= w); }
  /** Before this word the reciter could have gone anywhere: it is the first of a surah, or of what is said before one. */
  private opens(w: number) { return this.free.has(w) !== this.free.has(w - 1) || this.heads.includes(w); }
  /** The word that has to come after this one. */
  private after(w: number) { do w++; while (this.free.has(w)); return w; }

  private fit(v: Visit) { return this.fits.findLast((x) => x.w === v.w && Math.abs(x.a - v.a) < 25); }
  /** The letters that open a surah. Until the last of them has been said, nobody knows which these are. */
  private opening(w: number) { return !this.free.has(w) && isOpener(this.ws[w]); }
  /** Other letters than those that open this surah: it may be another one. */
  private misread(v: Visit) { const f = this.opening(v.w) && this.fit(v); return !!f && f.sure && f.score > SURE.other; }

  /**
   * Weighs the words of a breath: each one once, when the next has begun, and once more in the pause, when all has been heard in one go.
   * `loss`: how much worse a visit explains its frames than the best reading of them. `settled`: there is a pause, `quiet` seconds long.
   */
  weigh(post: Posterior, { phones, spots, a, b, to, now }: Said, visits: Visit[], loss: (v: Visit) => number, settled: boolean, quiet: number) {
    const sure = settled || !now, todo: { v: Visit; i: number; j: number }[] = [];
    for (let i = 0; i < phones.length && phones[i].w <= to;) {
      const w = phones[i].w;
      let j = i + 1;
      while (j < phones.length && phones[j].w === w) j++;
      const v = visits.findLast((x) => x.w === w), last = now && w === to, rests = settled && quiet > SURE.pause;
      const over = !!v && (last ? rests && v.got >= v.of - 1 : sure || phones.length - j >= SURE.next);
      if (v && this.opening(w)) {
        // It is shown as soon as its last letter has been said, and called wrong only when it is over.
        const old = this.fit(v), next = visits[visits.indexOf(v) + 1], done = v.got >= v.of - 1;
        if (!old?.sure && (done || (last && rests))) {
          const m = misnamed(this.ws[w], post, Math.max(a, spots[i].a - 3), next ? next.a : b);
          if (done || m?.heard) { // whoever has only said the first letters will go on
            const f = { w, a: v.a, score: m ? WRONG : 0, sure: over || (last && rests) };
            if (old) Object.assign(old, f); else this.fits.push(f);
          }
        }
      } else if (v && over) {
        const old = this.fit(v);
        if (!old || (sure && !old.sure)) todo.push({ v, i, j });
      }
      i = j;
    }
    if (!todo.length) return;
    // What is said after a surah does not speak against its last word.
    const ends = this.surah(this.after(to)) !== this.surah(to), z = ends ? Math.min(b, spots[spots.length - 1].b + 8) : b;
    const from = todo[0].i, doubts = weigh(post, phones, spots, a, z, from, todo[todo.length - 1].j);
    for (const { v, i, j } of todo) {
      let sum = 0, n = 0;
      for (let k = i; k < j; k++) {
        const x = phones[k], d = doubts[k - from], next = phones[k + 1];
        if (x.kind === 'sakt' || x.kind === 'bounce') continue;
        n++;
        // A long vowel that is missing before or after another vowel is no other word.
        if (d.other || !(!next || next.kind === 'bounce' || next.kind === 'long' || x.kind === 'long')) sum += Math.min(d.other && alike(x.s, d.other) ? NEARLY : MOST, Math.max(0, d.by));
      }
      const score = sum / Math.max(1, n) + LOSS * loss(v.b > z ? { ...v, b: z } : v) / Math.max(1, v.of), old = this.fit(v);
      if (old) { old.score = score; old.sure = sure; old.a = v.a; } else this.fits.push({ w: v.w, a: v.a, score, sure });
    }
  }

  private second(v: Visit) { return this.seconds.findLast((x) => x.w === v.w && Math.abs(x.a - v.a) < 25); }
  /** The words of a breath that the second model has not been asked about: as in `weigh`, once when the next has begun, and once more in the pause. */
  unasked({ phones, to, now }: Said, visits: Visit[], settled: boolean, quiet: number): Part[] {
    const out: Part[] = [], sure = settled || !now;
    for (let i = 0, j = 1; i < phones.length && phones[i].w <= to; i = j++) {
      const w = phones[i].w;
      while (j < phones.length && phones[j].w === w) j++;
      const v = visits.findLast((x) => x.w === w), last = now && w === to;
      if (!v || this.free.has(w) || this.opening(w) || !(last ? settled && quiet > SURE.pause && v.got >= v.of - 1 : sure || phones.length - j >= SURE.next)) continue;
      const old = this.second(v);
      if (!old || (sure && !old.sure) || (old.stop && w !== to)) out.push({ v, i, j, sure });
    }
    return out;
  }
  /** Takes in what it says. `odds`: of each sound from number `from` on. Whether there is anything new. */
  answer({ phones, spots, to, now }: Said, parts: Part[], odds: (Odd | null)[], from: number): boolean {
    let news = false;
    for (const { v, i, j, sure } of parts) {
      // The follower may be ahead of the voice. What has not been said yet must not count as missing: two sounds after the word have to be right ones.
      if (now || v.w !== to) { const after = odds.slice(j - from).filter((x) => x); if ((!sure || v.w !== to) && after.slice(0, SURE.next + 1).filter((x) => x!.by < 0).length < 2) continue; }
      let most: Second = { w: v.w, a: spots[i].a, c: -1, by: -Infinity, other: '', sure, stop: v.w === to };
      for (let k = i; k < j; k++) { const x = odds[k - from]; if (x && x.by > most.by) most = { ...most, ...x, c: phones[k].c }; }
      const old = this.second(v);
      if (old) Object.assign(old, most); else this.seconds.push(most);
      news = true;
    }
    return news;
  }

  /** Whether nothing was said yet about the end of this word, where it seemed as if they had stopped. */
  seamed(w: number, b: number) { return !this.free.has(w) && !this.free.has(w + 1) && !this.seams.some((x) => x.w === w && Math.abs(x.b - b) < 25); }
  /** Takes in what the second model says about the last vowel of a word after which they went on. Only another vowel counts: without one, they did stop. */
  join({ phones, k, w, a, b, start }: { phones: Phone[]; k: number; w: number; a: number; b: number; start: string }, odds: (Odd | null)[]): boolean {
    if (odds.slice(1).filter((x) => x && x.by < 0).length < 2) return false; // that is not where they are
    const x = odds[0], old = this.seconds.findLast((x) => x.w === w && Math.abs(x.a - a) < 25);
    this.seams.push({ w, b });
    if (!x?.other || !VOWELS.includes(x.other) || x.other === start || (old && old.by >= x.by)) return false;
    if (old) Object.assign(old, x, { c: phones[k].c }); else this.seconds.push({ ...x, w, a, c: phones[k].c, sure: true, stop: true });
    return true;
  }

  /** Decides which words have been said, which were wrong or left out, and which of these have been put right. */
  look({ visits, at }: Track, heard: Heard[], loss: (v: Visit) => number, settled: boolean, lead: (w: number) => number) {
    if (!at || !visits.length) return;
    // Two verses can go on alike. What comes next may show that the reciter was never at the later one, and left nothing out.
    for (let k = this.slips.length - 1; k >= 0; k--) {
      const { w, t, kind } = this.slips[k];
      if (kind === 'skipped' && !visits.some((v, j) => j > 0 && v.w > w && visits[j - 1].w < w && Math.abs(v.a - t) < 40)) { this.slips.splice(k, 1); this.mixed.add(w); }
    }
    let i = Math.max(0, visits.length - LATELY), sureTo = i ? visits[i].a : -1, here: Visit | null = i ? visits[i - 1] : null;
    const runs = (k: number) => k > 0 && k < visits.length && visits[k].w === visits[k - 1].w + 1 && !this.opens(visits[k].w);
    // A run of words is seen from its beginning on. One that is this long is certain.
    let k0 = i;
    while (runs(k0) && i - k0 < LONG) k0--;
    if (!runs(k0)) i = k0;
    const sure: Visit[] = [];
    // `opened`: where what is said before a recitation ended. `early`: where a surah began of which only a few sounds have been said.
    let opened = this.from, early = -1, lastRight = sureTo;
    while (i < visits.length) {
      const v = visits[i], was = visits[i - 1], run = i;
      const misread = this.misread(v), doubt = !!was && this.misread(was);
      let to = i;
      while (!misread && runs(to + 1)) to++;
      i = to + 1;
      // The first words, also those of a surah, and what follows a step back or over some words, are only certain when enough of them has been heard in the right order.
      if (was ? doubt || !runs(run) : !this.said.size) {
        const over = to < visits.length - 1, b = over ? visits[to].b : Infinity;
        // What may stand before any recitation says nothing about the place. But the search for that can begin after it.
        const all = heard.filter((x) => x.a >= v.a && x.a < b), h = all.filter((x) => !this.free.has(x.w)), ok = h.filter((x) => x.ok).length;
        const opening = all.filter((x) => this.free.has(x.w)), right = opening.filter((x) => x.ok);
        if (right.length >= SURE.opening && right.length >= 0.7 * opening.length) opened = right[right.length - 1].b;
        const said = visits.slice(run, to + 1), fit = said.reduce((n, x) => n + loss(x), 0) / said.reduce((n, x) => n + x.got, 0);
        const far = Math.abs(v.w - (here ? here.w + 1 : this.first)), next = !!was && v.w === was.w + 1;
        // There is no hurry to notice a step back: those words are shown already.
        const few = doubt ? SURE.astray : next ? Math.min(4, said.reduce((n, x) => n + x.of, 0)) : (settled || !here || (over && v.w > here.w) ? 4 : SURE.after) + Math.min(SURE.far, far >> 1);
        // Once certain, it stays so. What comes later may be something else, and would speak against it.
        if (!misread && !this.begun.some((x) => x.w === v.w && Math.abs(x.a - v.a) < 25)) {
          if (ok < few || ok < 0.7 * h.length || fit >= SURE.fits) continue;
          this.begun.push({ w: v.w, a: v.a });
        }
        // What was left out is what comes after the last word that was certain.
        if (here && v.w > here.w + 1) for (let w = Math.max(this.first, here.w + 1); w < v.w; w++) if (this.missed(here.w, w, v.w) && !visits.some((x) => x.w === w && x.got >= x.of - 1)) this.note(w, v.a, 'skipped');
      }
      // A word is shown when half of it has been said. At the beginning of a verse, and after a pause, it must not be one that sounds like it: they may be saying the last verse again.
      const goesOn = (k: number) => k > 0 && visits[k].w === visits[k - 1].w + 1 && !visits[k].opens && !this.starts.has(visits[k].w), half = at.k + 1 >= at.of / 2;
      for (let k = run; k <= to; k++) if (k < visits.length - 1 || this.said.has(visits[k].w) || (half && (goesOn(k) || lead(visits[k].w) >= (settled ? SURE.lead / 2 : SURE.lead))) || (settled && at.k + 1 >= at.of - 1)) {
        const x = visits[k], f = this.opening(x.w) ? this.fit(x) : null;
        if (this.opening(x.w) && (!f || (f.score > SURE.other && !f.sure))) continue;
        this.said.add(x.w); here = x; sure.push(x);
      }
      let right = 0;
      heard.forEach((x, k) => {
        if (!x.ok || x.a < v.a || x.a >= visits[to].b) return;
        right++; lastRight = x.b;
        if (!k || heard[k - 1].ok) sureTo = x.b; // among sounds that belong nowhere, a single right one is chance
      });
      early = this.opens(v.w) && right < SURE.astray ? v.a : -1;
      this.begins = early >= 0 && !this.free.has(v.w) ? v.w : -1;
    }
    if (!here) { this.astray = opened; return; } // whoever has not found the place yet has made no mistake
    this.place = here.w;
    const next = this.after(here.w), since = heard.filter((x) => x.a >= Math.max(sureTo, opened));
    // Several surahs begin with the same word: that one belongs to whichever it turns out to be.
    this.anywhere = early >= 0 || opened > sureTo || this.free.has(here.w) || this.surah(next) !== this.surah(here.w);
    const over = at.done && at.w === this.ws.length - 1;
    this.astray = !over && since.length >= SURE.astray ? (opened > sureTo ? opened : early >= 0 ? early : sureTo) : -1;
    const fits = (v: Visit) => sure.includes(v) && this.fit(v);
    for (const v of sure) {
      const f = this.fit(v), x = this.second(v);
      if (this.free.has(v.w) || v.w === this.cut) continue;
      if (f && f.score > (this.mixed.has(v.w) ? SURE.mixed : f.sure ? SURE.other : SURE.soon)) this.note(v.w, f.a, 'other');
      else if (x && x.by > (x.sure ? SURE.odd : SURE.oddSoon)) this.note(v.w, x.a, 'other', { c: x.c, other: x.other });
    }
    if (heard.filter((x) => !x.ok && x.a >= lastRight).length >= (settled ? SURE.lostInPause : SURE.lost) && !over && Math.abs(lastRight - this.left) > 10) {
      this.left = lastRight; // once for each time they leave
      if (!this.anywhere) this.note(here.got >= here.of - 1 ? next : here.w, lastRight, 'other');
    }
    for (const s of this.slips) if (!s.mended) s.mended = visits.some((v) => {
      const f = v.w === s.w && v.a > s.t + 25 && v.got >= v.of - 1 && fits(v), x = f && this.second(v);
      return f && f.score < SURE.other && (s.odd ? !!x && x.by < SURE.odd / 2 : !(x && x.by > SURE.odd)); // the one who found it also has to hear that it is right now
    });
  }

  /** Whether word `w` should have come between two others. A whole surah may be passed over. */
  private missed(from: number, w: number, to: number) {
    const s = this.surah(w);
    return !this.free.has(w) && (s === this.surah(from) || s === this.surah(to));
  }

  private note(w: number, t: number, kind: Slip['kind'], odd?: Slip['odd']) {
    // One mistake shows in more than one word, and more than once.
    if (this.slips.some((x) => Math.abs(x.t - t) < 75 && !(kind === 'skipped' && x.kind === 'skipped' && x.t === t && x.w !== w))) return;
    if (this.slips.some((x) => x.w === w && !x.mended && Math.abs(x.t - t) < 150)) return;
    this.slips.push({ w, t, kind, mended: false, ...(odd && { odd }) });
  }
}
