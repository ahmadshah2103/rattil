import { memo, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { WordReading } from '../lib/tajweed/phonetize.ts';
import { heardOn } from '../lib/tajweed/course.ts';
import { signs, spell, type Word } from '../lib/tajweed/text.ts';
import { wordsOf } from '../lib/quran.ts';
import { FAMILIES, familyOf, type Family } from '../lib/rules.ts';
import { useSettings, type Settings } from '../lib/store.ts';
import type { Text, Twin } from '../lib/told.ts';
import { spellOf, spelt, type Piece as Printed } from '../lib/print.ts';
import { joined } from './letters.ts';

// Every coloured piece of a word is an element of its own, so that its signs are painted whole, also where they hang over the
// next letter. That takes a browser that joins Arabic letters across elements (see letters.ts). In the others the colours are painted
// over the word as highlights: the letters stay joined there too, but a sign may be cut at the edge of its letter.
const painter = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';
/** Letters of a word in a colour of their own, from one to another: what a rule of the language is about. */
export interface Lit { a: number; b: number; hue: 'part' | 'whom' | 'of' }
type Hue = Family | Lit['hue'];
const groups = new Map<Hue, Highlight>();
const group = (f: Hue) => { let h = groups.get(f); if (!h) { h = new Highlight(); groups.set(f, h); CSS.highlights.set(`r-${f}`, h); } return h; };
const NONE: Family[] = [];

type Letters = Settings['font'] | 'print';
/** In the clear letters, lam and the alif after it are one shape. This is the alif of such a pair. */
const paired = (w: Word, i: number, font: Letters) => font === 'clear' && w.clusters[i - 1]?.base === 'ل' && /[اأإآٱ]/.test(w.clusters[i].base);
/** Where each character of ours begins in a text that is spelt in another way. */
const places = (spell: string[]) => { const at = [0]; for (const c of spell) at.push(at[at.length - 1] + c.length); return at; };
/** From where to where a letter reaches in the text of its word, with all of the shape it is part of. */
export function inkOf(w: Word, i: number, font: Settings['font']): [number, number] {
  const a = w.clusters[paired(w, i, font) ? i - 1 : i].from, b = w.clusters[i].to;
  if (font !== 'madinah') return [a, b];
  const at = places(spellOf(w));
  return [at[a], at[b]];
}
/** Quran text in the letters the reader chose: some words, a whole verse with its signs, or anything quoted. */
export function useQuran() {
  const { font } = useSettings();
  return useMemo(() => {
    const as = (w: Word) => (font === 'madinah' ? spellOf(w).join('') : w.text);
    return {
      words: (ws: Word[]) => ws.map(as).join(' '),
      verse: (v: number) => (font === 'madinah' ? wordsOf(v).map((w) => as(w) + signs(w)).join(' ') : spell(wordsOf(v))),
      text: (t: string) => (font === 'madinah' ? spelt(t) : t),
    };
  }, [font]);
}

export type Piece = [from: number, to: number, hue: Hue | null];
/** A word in pieces of one colour. Lam and alif in one shape share the colour of the alif, unless it is silent. */
function pieces(word: Word, of: WordReading | Lit[], off: Family[], font: Letters): Piece[] {
  const hue = word.clusters.map((_, i): Hue | null => { if (Array.isArray(of)) return of.find((l) => i >= l.a && i <= l.b)?.hue ?? null; const r = of.clusters[i]?.rule, f = r ? familyOf[r] : null; return f && !off.includes(f) ? f : null; });
  word.clusters.forEach((_, i) => { if (paired(word, i, font)) { const a = hue[i]; hue[i] = hue[i - 1] = a && a !== 'silent' ? a : hue[i - 1]; } });
  return word.clusters.reduce<Piece[]>((out, c, i) => { const last = out[out.length - 1]; if (last && last[2] === hue[i]) last[1] = c.to; else out.push([c.from, c.to, hue[i]]); return out; }, []);
}
const paint = (text: string, ps: Piece[]) => ps.map(([a, b, f]) => (f ? <span key={a} className={`r-${f}`}>{text.slice(a, b)}</span> : text.slice(a, b)));

/** The same pieces of a word that is spelt as in the print, with the sign after it. */
function inPrint(ps: Piece[], spell: string[], after: string): Piece[] {
  const at = places(spell), end = at[at.length - 1], out = ps.map(([a, b, f]): Piece => [at[a], at[b], f]).filter(([a, b]) => b > a);
  return after ? [...out, [end, end + after.length, null]] : out;
}

/** A word of the printed page, with its sign, in pieces of one colour. The page writes its words itself (leaf.tsx). */
export const inked = (word: Word, reading: WordReading, off: Family[], { spell, after }: Printed): Piece[] => inPrint(pieces(word, reading, off, 'print'), spell, after);
/** The colours of a text, painted over it. Gives back what takes them away again. */
export function paintOver(t: Node, ps: Piece[]): () => void {
  if (!painter) return () => {};
  const made = ps.flatMap(([a, b, f]): [Hue, StaticRange][] => { if (!f) return []; const r = new StaticRange({ startContainer: t, startOffset: a, endContainer: t, endOffset: b }); group(f).add(r); return [[f, r]]; });
  return () => made.forEach(([f, r]) => group(f).delete(r));
}

export const Ar = memo(function Ar({ word, reading, lit, plain, only, pause = true }: { word: Word; reading?: WordReading; lit?: Lit[]; plain?: boolean; /** No other colour than this one. */ only?: Family; pause?: boolean }) {
  const { hidden, font } = useSettings();
  const ref = useRef<HTMLSpanElement>(null);
  const off = useMemo(() => (plain ? null : only ? FAMILIES.map((f) => f.id).filter((f) => f !== only) : hidden ?? NONE), [plain, only, hidden]);
  const spell = font === 'madinah' ? spellOf(word) : null, after = spell && pause ? signs(word) : '';
  const text = spell ? spell.join('') + after : word.text;
  const ps = useMemo(() => {
    const of = lit ?? reading;
    if (!of || !off) return null;
    const p = pieces(word, of, off, font);
    return spell ? inPrint(p, spell, after) : p;
  }, [word, reading, lit, off, font, spell, after]);
  useLayoutEffect(() => {
    const t = ref.current?.firstChild;
    return joined() || !ps || !t ? undefined : paintOver(t, ps);
  }, [ps]);
  return <><span ref={ref} lang="ar">{ps && joined() ? paint(text, ps) : text}</span>{pause && !spell && signs(word) ? <span className="faint"> {signs(word)}</span> : null}</>;
});

/** The word in Latin letters. Sounds that are held, hummed or bounced have the colour of their rule. */
export const La = memo(function La({ reading, plain }: { reading: WordReading; plain?: boolean }) {
  const { hidden } = useSettings();
  const ps = useMemo(() => {
    const out: Piece[] = [];
    let at = 0;
    if (!plain) for (const c of reading.clusters) {
      const f = c.rule && familyOf[c.rule];
      if (!f || f === 'heavy' || f === 'silent' || hidden.includes(f)) continue;
      const [a, b] = heardOn(c, c.rule!);
      if (a > at) out.push([at, a, null]);
      out.push([a, b, f]); at = b;
    }
    if (at < reading.say.length) out.push([at, reading.say.length, null]);
    return out;
  }, [reading, hidden, plain]);
  return <span>{paint(reading.say, ps)}</span>;
});

/** A letter by itself, or a sign on a stretch. */
const LONE = /^[\u0621-\u064A\u0671][\u064B-\u0655\u0670]*$|(^| )\u0640|\u0640( |$)/;
/** A letter, one of its forms, or a word, each in the letters that show it best. */
export function Arabic({ t }: { t: string }) {
  const quran = useQuran(), lone = LONE.test(t);
  return <span className={lone ? 'ar sole' : 'ar'}>{lone ? t : quran.text(t)}</span>;
}
/** Some Arabic in a sentence, or under a name. */
export function Quoted({ t }: { t: string }) {
  const quran = useQuran(), lone = LONE.test(t);
  return <bdi className={lone ? 'quote sole' : 'quote'} lang="ar" dir="rtl">{lone ? t : quran.text(t)}</bdi>;
}
/** Something quoted: always in Arabic, and beside it how it is read, for those who want that. */
export function Quote({ x }: { x: Twin }) {
  const { showLatin } = useSettings();
  // A letter and its reading stay on one line.
  return <><Quoted t={x.ar} />{showLatin && <>{x.ar.length < 12 ? '\u00A0' : ' '}<span className="aloud">{x.la.replace(/[“”]/g, '')}</span></>}</>;
}
const RUN = /([\u0600-\u06FF]+(?: [\u0600-\u06FF]+)*)/;
/** A sentence with what it quotes. */
export const Told = ({ t }: { t: Text }) => <>{(typeof t === 'string' ? [t] : t).map((x, i) => (typeof x !== 'string' ? <Quote key={i} x={x} /> : x.split(RUN).map((y, k) => (k % 2 ? <Quoted key={`${i}/${k}`} t={y} /> : y))))}</>;

const onResize = (f: () => void) => { addEventListener('resize', f); return () => removeEventListener('resize', f); };
/** The width of the window, also after it was turned or pulled. */
/** What one does to a button: with a finger, or with a mouse. */
export const TAP = typeof matchMedia !== 'undefined' && matchMedia('(hover: none)').matches ? 'Tap' : 'Click';
export const useWidth = () => useSyncExternalStore(onResize, () => innerWidth);

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { id: T; name: string; /** When the name is only a sign. */ label?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button type="button" key={o.id} aria-pressed={o.id === value} aria-label={o.label} onClick={() => onChange(o.id)}>{o.label ? <Arabic t={o.name} /> : o.name}</button>)}
    </div>
  );
}
export const Switch = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
);

/** The mark: a shadda, the sign that doubles a letter. */
export const Mark = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4.5 9.5c-.9 7 .9 13 5.6 13 3.9 0 5.7-3.700 5.700-9 0 5.300 1.900 9 5.800 9 4.700 0 6.600-6 5.900-13.500" fill="none" stroke="currentColor" strokeWidth="4.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
