// What was recited from memory, how often, and where the memory failed. It is read from the journal, so it also knows what was recited
// before this was written. How something was pronounced does not matter here: that is tajweed, and stands under Progress.
import { useEffect, useState } from 'react';
import { journalFrom, type Entry } from './journal.ts';
import { place, Q, startOf, VERSES, wordsOf } from './quran.ts';
import { dayOf } from './store.ts';

/** `left`: left out. `other`: another word. `letter`: another letter or ending. `look`: looked at. `mixed`: they went on in a verse that is alike. */
export type Lapse = 'left' | 'other' | 'letter' | 'look' | 'mixed';
export const LAPSES: Record<Lapse, string> = { left: 'Left out', other: 'Another word', letter: 'Another letter', look: 'Looked up', mixed: 'Mixed up' };
export interface Slip {
  v: number; w: number;
  /** Each time, the oldest first. */
  log: { is: Lapse; at: number }[];
  /** What was heard for the letter, and the verse they went on in. */
  heard?: string; to?: number;
  /** So many times the verse was said since, and this word was right. */
  since: number;
}
/** `times`: said from its first word to its last. `clean`: all of it right, without a look. `days`: on so many days. */
export interface Past { times: number; clean: number; days: number; last: number }
/** After so many times without it, a mistake is overcome. */
const OVER = 3;
/** So many times of one word are remembered. */
const MANY = 30;

export class Recall {
  readonly verses = new Map<number, Past>();
  private readonly slips = new Map<number, Map<number, Slip>>();

  add(e: Entry) {
    if (e.kind === 'hifz') this.said(e.v, e.how === 'clean' && !e.slips && !e.peeks, e.at);
    else if (e.kind === 'heart') for (const [v, w, how, , letter] of e.wrong) this.slip(v, w, letter !== undefined ? 'letter' : how === 'skipped' ? 'left' : 'other', e.at, { heard: letter !== undefined ? e.wrong.find((x) => x[0] === v && x[1] === w)?.[5] : undefined });
    else if (e.kind === 'peek') this.slip(e.v, e.w, 'look', e.at);
    else if (e.kind === 'strayed') this.slip(e.v, e.w, 'mixed', e.at, { to: e.to });
    else if (e.kind === 'wrong') this.slip(e.v, e.w, 'other', e.at);
    else if (e.kind === 'right') for (const [v, w] of e.words) this.undo(v, w);
    else if (e.kind === 'recite' && e.heart && e.fit >= 0.45 && !e.some) {
      const wrong = e.wrong.filter(([, how]) => how !== 'unsaid');
      if (e.from === 0 && e.to >= wordsOf(e.v).length - 1 && wrong.length === e.wrong.length) this.said(e.v, !wrong.length, e.at);
      for (const [w, how] of wrong) this.slip(e.v, w, how === 'missed' ? 'left' : 'other', e.at);
    }
  }
  private said(v: number, clean: boolean, at: number) {
    const p = this.verses.get(v), day = dayOf(at);
    if (p) { p.times++; if (clean) p.clean++; if (dayOf(p.last) !== day) p.days++; p.last = at; } else this.verses.set(v, { times: 1, clean: clean ? 1 : 0, days: 1, last: at });
    this.slips.get(v)?.forEach((s) => { s.since++; });
  }
  private slip(v: number, w: number, is: Lapse, at: number, more: Pick<Slip, 'heard' | 'to'> = {}) {
    if (!(v >= 0 && v < VERSES) || !(w >= 0 && w < wordsOf(v).length)) return;
    let m = this.slips.get(v);
    if (!m) this.slips.set(v, m = new Map());
    const s = m.get(w) ?? { v, w, log: [], since: 0 };
    s.log.push({ is, at }); if (s.log.length > MANY) s.log.shift();
    s.since = 0;
    if (more.heard) s.heard = more.heard;
    if (more.to !== undefined) s.to = more.to;
    m.set(w, s);
  }
  /** It had been right after all. */
  private undo(v: number, w: number) {
    const m = this.slips.get(v), s = m?.get(w), k = s ? s.log.findLastIndex((x) => x.is !== 'look') : -1;
    if (!s || k < 0) return;
    s.log.splice(k, 1);
    if (!s.log.length) m!.delete(w);
  }
  /** What still goes wrong, the most often first. `over`: what does not any more. */
  weak(): { open: Slip[]; over: number } {
    const all = [...this.slips.values()].flatMap((m) => [...m.values()]), open = all.filter((s) => s.since < OVER);
    return { open: open.sort((a, b) => b.log.length - a.log.length || b.log.at(-1)!.at - a.log.at(-1)!.at), over: all.length - open.length };
  }
  /** What still goes wrong in one verse, from its first word on. */
  weakIn(v: number): Slip[] { return [...(this.slips.get(v)?.values() ?? [])].filter((s) => s.since < OVER).sort((a, b) => a.w - b.w); }
  /** A stretch of verses, together. `times`: how often it was said, on the average. */
  across(from: number, to: number): Past & { verses: number } {
    const out = { verses: 0, times: 0, clean: 0, days: 0, last: 0 };
    for (let v = from; v <= to; v++) { const p = this.verses.get(v); if (!p) continue; out.verses++; out.times += p.times; out.clean += p.clean; out.days = Math.max(out.days, p.days); out.last = Math.max(out.last, p.last); }
    return out;
  }
}

let all = new Recall(), next = 0, turn = 0, reading: Promise<unknown> = Promise.resolve();
/** Reads what the journal has got since the last time. One after the other, or else something would be counted twice. */
const read = () => { const p = reading.then(readOn); reading = p.catch(() => {}); return p; };
async function readOn(): Promise<Recall> {
  const x = await journalFrom(next, turn);
  if (x.fresh) all = new Recall();
  for (const e of x.list) all.add(e);
  next = x.next; turn = x.turn;
  return all;
}
/** What was recited from memory. It is read again whenever `sign` changes, and nothing is there before it was read. */
export function useRecall(sign: unknown): Recall | null {
  const [now, setNow] = useState<{ r: Recall } | null>(null);
  useEffect(() => { let on = true; void read().then((r) => { if (on) setNow({ r }); }); return () => { on = false; }; }, [sign]);
  return now?.r ?? null;
}

// --- verses that are alike
/** So many words before and after a place are compared. */
const NEAR = 7;
const around = (v: number, w: number) => {
  const out: string[] = [], { s } = place(v), first = startOf[s - 1], last = first + Q.surahs[s - 1].ayahs - 1;
  for (let x = Math.max(first, v - 2); x <= Math.min(last, v + 1); x++) wordsOf(x).forEach((y, k) => out.push(`${x === v ? k - w : x < v ? -99 : 99}`, y.clusters.map((c) => c.base).join('')));
  const words: string[] = [], at = out.findIndex((x, i) => i % 2 === 0 && x === '0') / 2;
  for (let i = 1; i < out.length; i += 2) words.push(out[i]);
  return words.slice(Math.max(0, at - NEAR), at + NEAR);
};
/** Near both places the same two words stand one after the other: that is how one gets from one verse into another. */
export function alike(a: { v: number; w: number }, b: { v: number; w: number }): boolean {
  const pairs = (x: string[]) => x.slice(1).map((y, k) => `${x[k]} ${y}`), there = new Set(pairs(around(b.v, b.w)));
  return pairs(around(a.v, a.w)).some((x) => there.has(x));
}
