// A page of the printed mushaf. Its lines are written as text, all at once, and the browser spreads each over the width of the page. What
// moves over them, like the word that is recited, lies on top: then nothing has to be drawn again for it.
import { memo, useLayoutEffect, useMemo, useRef, type AnimationEvent, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { inked, paintOver, type Piece as Hued } from './bits.tsx';
import { Heading } from './heading.tsx';
import { SignOn } from './sign.tsx';
import { joined } from './letters.ts';
import { arrive, arrived, BETWEEN, lineOf, spaced } from './pen.ts';
import { rowsOf, WIDE, type Piece } from '../lib/print.ts';
import { bows, edition, eighthOn, firstOf, juzOf, nameOfEighth, place, readingOf, ref, wordsOf } from '../lib/quran.ts';
import { shadesOf, useSections, type Shade } from '../lib/sections.ts';
import type { Family } from '../lib/rules.ts';
import { useSettings } from '../lib/store.ts';
import type { Way } from '../lib/tajweed/phonetize.ts';

/** By heart: how a word stands on the page, in one character, so that a page can tell by a text what has changed. ' ': as it is. */
export type Veil = ' ' | 'h' | 'n' | 'p' | 'q' | 's' | 'x' | 'k' | 'm';
/** `n`: the next one to be said. `q`: that one, at a peek. `x`: came out wrong. `k`: was left out. `m`: was put right. */
export const VEIL: Record<Veil, string> = { ' ': '', h: ' hide', n: ' hide next', p: ' peek', q: ' peek next', s: ' said', x: ' said slip', k: ' said slip left-out', m: ' said mended' };
export type Veiled = (v: number, w: number) => Veil;
const veils = (c: string) => c === 'h' || c === 'n';
/** It has faded out, and does not come again when the page is left and seen once more. */
const done = (e: AnimationEvent) => { (e.currentTarget as HTMLElement).dataset.done = ''; };

interface Written {
  /** The words of each line. A line without any is a head, or a basmala. */
  lines: ({ html: { __html: string }; style?: CSSProperties; middle: boolean } | null)[];
  /** The words of the page, in the order in which they stand there. */
  words: Piece[];
  /** Their colours, for browsers that do not take them as elements. */
  over: Hued[][] | null;
}
const cache = new Map<string, Written>(), NOTHING = { __html: '' };
function write(page: number, way: Way, off: Family[]): Written {
  const key = JSON.stringify([edition(), page, way, off]), hit = cache.get(key);
  if (hit) return hit;
  const parts = joined(), words: Piece[] = [], over: Hued[][] = [];
  const one = (p: Piece) => {
    if (p.w === -2) return `<span class="mark" aria-hidden="true">${p.spell[0]}</span>`;
    if (p.w < 0) return `<span class="mark" role="button" tabindex="0" data-v="${p.v}" aria-label="Verse ${ref(p.v)}">${p.spell[0]}</span>`;
    const text = p.spell.join('') + p.after, ps = inked(wordsOf(p.v)[p.w], readingOf(p.v, way).words[p.w], off, p);
    if (!parts) over.push(ps);
    // One word of a page can be reached with Tab, and from there the arrow keys lead to the others.
    return `<span class="vw" role="button"${words.push(p) === 1 ? ' tabindex="0"' : ''} data-v="${p.v}" data-w="${p.w}">${parts ? ps.map(([a, b, f]) => (f ? `<span class="r-${f}">${text.slice(a, b)}</span>` : text.slice(a, b))).join('') : text}</span>`;
  };
  const lines = rowsOf(page).map((r, l) => {
    if (r.is !== 'words') return null;
    const { k, gap, middle } = lineOf(page, l, r.pieces.length - 1, r.middle);
    // The words of a prostration that stand side by side have one line over them.
    const html = r.pieces.map((p, i) => { const on = (q?: Piece) => !!q && q.w >= 0 && bows(q.v, q.w), text = one(p); return on(p) ? `${on(r.pieces[i - 1]) ? '' : '<span class="bow">'}${text}${on(r.pieces[i + 1]) ? '' : '</span>'}` : text; }).join(' ');
    return { html: { __html: html }, middle, style: middle ? { wordSpacing: spaced(gap) } : k === 1 ? undefined : { width: `${100 / k}%`, transform: `scaleX(${k})` } };
  });
  const out = { lines, words, over: parts ? null : over };
  cache.set(key, out);
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  return out;
}

/** What is at this place of a page: a word, or the number of a verse. The space beside a word belongs to it. */
export function at(leaf: Element, x: number, y: number): HTMLElement | null {
  for (const line of leaf.querySelectorAll('.ln')) {
    const b = line.getBoundingClientRect();
    if (y < b.top || y >= b.bottom) continue;
    let best: HTMLElement | null = null, far = b.height * 0.5;
    for (const w of line.querySelectorAll<HTMLElement>('[data-v]')) {
      const c = w.getBoundingClientRect(), d = Math.max(c.left - x, x - c.right, 0);
      if (d < far) { far = d; best = w; }
    }
    return best;
  }
  return null;
}
/** Lays something over the words from one to another of the same line. In parts of the size of the letters: so it stays right when the page grows. */
function lay(mark: HTMLElement, print: HTMLElement, from: Element, to = from) {
  const b = print.getBoundingClientRect(), em = b.width / WIDE;
  if (!em) return;
  const p = from.getBoundingClientRect(), q = to.getBoundingClientRect(), l = from.closest('.ln')!.getBoundingClientRect();
  const left = Math.min(p.left, q.left), y = (l.top - b.top) / em, same = mark.style.getPropertyValue('--y') === y.toFixed(3);
  mark.toggleAttribute('data-glide', same); // from word to word, but not from line to line
  mark.style.setProperty('--x', ((left - b.left) / em).toFixed(3)); mark.style.setProperty('--y', y.toFixed(3)); mark.style.setProperty('--w', ((Math.max(p.right, q.right) - left) / em).toFixed(3));
}

/** Where a section that is shaded begins or ends within a line: between the number of the verse before and the next word, counted from the right edge in the size of the letters. */
function edge(print: HTMLElement, v: number): number {
  const m = print.querySelector(`.mark[data-v="${v}"]`), b = print.getBoundingClientRect(), n = m?.nextElementSibling?.getBoundingClientRect(), c = m?.getBoundingClientRect();
  return c && b.width ? ((b.right - (n ? (c.left + n.right) / 2 : c.left)) / b.width) * WIDE : 0;
}
/** The boxes of a section that is shaded: what is left of its first line, the whole lines, and what it has of its last one. */
function boxesOf(s: Shade): { l: number; n: number; is: 'first' | 'whole' | 'last' | 'only' }[] {
  if (s.from === s.to) return [{ l: s.from, n: 1, is: 'only' }];
  const a = s.after < 0 ? s.from : s.from + 1, b = s.until < 0 ? s.to : s.to - 1, out: ReturnType<typeof boxesOf> = [];
  if (a > s.from) out.push({ l: s.from, n: 1, is: 'first' });
  if (b >= a) out.push({ l: a, n: b - a + 1, is: 'whole' });
  if (b < s.to) out.push({ l: s.to, n: 1, is: 'last' });
  return out;
}
/** Lies under the words. Its boxes touch, so only the corners at which nothing goes on are round. */
function Shades({ page, now, upto }: { page: number; now: unknown; upto: number }) {
  const all = useMemo(() => { const v = shadesOf(page); return { v, now }; }, [page, now]).v, box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const put = () => {
      const print = box.current!.parentElement!, els = [...box.current!.children] as HTMLElement[];
      let i = 0;
      for (const s of all) {
        const from = s.after < 0 ? 0 : edge(print, s.after), to = s.until < 0 ? WIDE : edge(print, s.until), parts = boxesOf(s), has = (x: string) => parts.some((p) => p.is === x);
        const meet = has('whole') || to > from; // the first line and the last one lie one over the other
        for (const p of parts) {
          const el = els[i++], begins = p.is === 'first' || p.is === 'only', ends = p.is === 'last' || p.is === 'only';
          if (begins && s.after >= 0) el.style.right = `${from.toFixed(3)}em`;
          if (ends && s.until >= 0) el.style.left = `${(WIDE - to).toFixed(3)}em`;
          const round = { first: [1, 1, !meet, !has('whole')], whole: [!has('first'), 1, !has('last'), 1], last: [!meet, !has('whole'), 1, 1], only: [1, 1, 1, 1] }[p.is];
          el.style.borderRadius = round.map((r) => (r ? 'var(--round)' : '0')).join(' ');
        }
      }
    };
    put();
    if (arrived()) return;
    let on = true;
    void arrive().then(() => { if (on) put(); });
    return () => { on = false; };
  }, [all, upto]);
  return <div ref={box} className="shades" aria-hidden="true">{all.flatMap((s, k) => boxesOf(s).map((p) => <i key={`${k}${p.is}`} style={{ '--l': p.l, '--n': p.n } as CSSProperties} />))}</div>;
}
/** A page that is not written yet. */
export const Blank = () => <section className="leaf"><header /><div className="print" /><footer /></section>;

export interface LeafProps {
  page: number; way: Way;
  /** What is being recited on this page, or −1. */
  verse?: number; word?: number;
  /** Another number when they come to that word once more. */
  beat?: number;
  /** The verse that was looked for, or −1. */
  found?: number;
  /** The word there is a card about, as `verse/word`. */
  picked?: string;
  /** The words there that are lit, each as `verse/word`, and the one among them that the reader has come to. */
  lights?: string; light?: string;
  /** By heart: how each word stands there. */
  veil?: Veiled;
  /** A bookmark that hangs over its edge. */
  ribbons?: ReactNode;
  /** It has its sign itself. */
  signed?: boolean;
  /** So many of its lines are written. */
  upto?: number;
}
export const Leaf = memo(function Leaf({ page, way, verse = -1, word = -1, beat = 0, found = -1, picked = '', lights = '', light = '', veil, ribbons, signed, upto = 15 }: LeafProps) {
  const { hidden, edition, sections } = useSettings(), parts = useSections(), first = firstOf(page), print = useRef<HTMLDivElement>(null);
  const page_ = useMemo(() => write(page, way, hidden), [page, way, hidden, edition]); // eslint-disable-line react-hooks/exhaustive-deps
  const { lines, words, over } = page_, rows = rowsOf(page), sign = eighthOn(page);

  // How each word stands there.
  const now = veil ? words.map((p) => veil(p.v, p.w)).join('') : '';
  const stand = useRef<{ of: Written | null; upto: number; as: string; els: HTMLElement[]; off: (() => void)[] }>({ of: null, upto: 0, as: '', els: [], off: [] });
  useLayoutEffect(() => {
    const s = stand.current;
    if (s.of !== page_) Object.assign(s, { of: page_, upto: 0, as: '' });
    if (s.upto !== upto) Object.assign(s, { upto, els: [...print.current!.querySelectorAll<HTMLElement>('.vw')] });
    s.els.forEach((el, i) => {
      const c = (now[i] ?? ' ') as Veil, was = (s.as[i] ?? ' ') as Veil;
      if (c === was) return;
      el.className = `vw${VEIL[c]}`;
      if (veils(c)) el.setAttribute('aria-label', 'Hidden word'); else el.removeAttribute('aria-label');
    });
    s.as = now.slice(0, s.els.length);
  }, [page_, now, upto]);
  // Their colours, where they are painted over them.
  useLayoutEffect(() => {
    const { els, off } = stand.current;
    if (over) for (let i = off.length; i < els.length; i++) off.push(paintOver(els[i].firstChild!, over[i]));
  }, [over, upto]);
  useLayoutEffect(() => () => { for (const f of stand.current.off.splice(0)) f(); }, [over]);

  // --- what lies on top
  const play = useRef<HTMLElement>(null), pick = useRef<HTMLElement>(null), hover = useRef<HTMLElement>(null);
  const wordOf = (key: string) => print.current!.querySelector(`.vw[data-v="${key.split('/')[0]}"][data-w="${key.split('/')[1]}"]`);
  const put = useRef(() => {});
  put.current = () => {
    for (const [mark, key] of [[play, verse >= 0 && word >= 0 ? `${verse}/${word}` : ''], [pick, picked]] as const) {
      const el = key ? wordOf(key) : null;
      mark.current!.toggleAttribute('data-on', !!el);
      if (el) lay(mark.current!, print.current!, el); else mark.current!.style.removeProperty('--y');
    }
    for (const el of print.current!.querySelectorAll<HTMLElement>('.lit')) { const w = wordOf(el.dataset.at!); if (w) lay(el, print.current!, w); }
    for (const band of print.current!.querySelectorAll<HTMLElement>('.found')) {
      const of = [...print.current!.children[+band.dataset.l!].querySelectorAll(`.vw[data-v="${found}"]`)];
      if (of.length) lay(band, print.current!, of[0], of[of.length - 1]);
    }
  };
  useLayoutEffect(() => {
    put.current();
    if (arrived()) return;
    let on = true;
    void arrive().then(() => { if (on) put.current(); });
    return () => { on = false; };
  }, [page_, verse, word, picked, found, lights, upto]);
  useLayoutEffect(() => { if (beat) play.current!.animate({ opacity: [0, 1] }, { duration: 320, easing: 'ease-out' }); }, [beat]);
  const over_ = (e: PointerEvent) => {
    const el = e.pointerType === 'mouse' && e.type === 'pointermove' ? at(e.currentTarget, e.clientX, e.clientY) : null, m = hover.current;
    if (!m || el === seen.current) return; // without a mark, the page is gone already
    seen.current = el;
    m.toggleAttribute('data-on', !!el?.classList.contains('vw'));
    (e.currentTarget as HTMLElement).style.cursor = el ? 'pointer' : '';
    if (el) lay(m, print.current!, el);
  };
  const seen = useRef<HTMLElement | null>(null);

  return (
    <section className={`leaf${page < 3 ? ' brief' : ''}`} data-page={page} aria-label={`Page ${page}`} onPointerMove={over_} onPointerLeave={over_}>
      <header><span>{place(first).surah.name}</span><span className="num" dir="ltr">{sign ? nameOfEighth(sign) : `Juz ${juzOf(first)}`}</span></header>
      {ribbons}{signed && <SignOn page={page} />}
      <div ref={print} className="print" lang="ar" dir="rtl">
        {rows.map((r, l) => { const t = lines[l]; return t ? <div key={l} className={t.middle ? 'ln mid' : 'ln'} style={t.style} dangerouslySetInnerHTML={l < upto ? t.html : NOTHING} /> : r.is === 'name' ? <Heading key={l} surah={r.surah} /> : <div key={l} className="ln mid" style={{ wordSpacing: spaced(BETWEEN) }}>{r.is === 'basmala' && r.text}</div>; })}
        {sections && <Shades key={edition} page={page} now={parts} upto={upto} />}
        <div className="marks" aria-hidden="true">
          {lights && lights.split(' ').map((x) => <i key={x} className={x === light ? 'lit now' : 'lit'} data-at={x} data-on="" />)}
          <i ref={hover} className="hover" /><i ref={pick} className="picked" /><i ref={play} className="play" />
          {found >= 0 && rows.map((r, l) => (r.is === 'words' && r.pieces.some((p) => p.v === found && p.w >= 0) ? <i key={`${found}/${l}`} className="found" data-l={l} data-on="" onAnimationEnd={done} /> : null))}
        </div>
      </div>
      <footer className="num">{page}</footer>
    </section>
  );
});
