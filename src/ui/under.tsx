// Words with what they mean hanging from them. The words go from right to left, each keeps its meaning under it, and so both can be read
// in their own direction. A meaning that is not to be seen yet has its full size already: nothing moves when it comes.
import { Fragment, memo, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { Ar, inkOf, type Lit } from './bits.tsx';
import { centreOf, gripOf, spanOf, type Grip } from './ink.ts';
import { funnelPath, neckPath } from './pour.ts';
import { useSettings, type Settings } from '../lib/store.ts';
import type { Word } from '../lib/tajweed/text.ts';
import type { WordReading } from '../lib/tajweed/phonetize.ts';

/** `empty`: the drop without its text. `ask`: that is what the question is about. `next`: its word is looked for. `new`: the text comes just now. `later`: nothing is to be seen, but the room for it is kept. `none`: nothing will hang there. */
export type State = 'full' | 'empty' | 'ask' | 'next' | 'new' | 'right' | 'wrong' | 'later' | 'none';
/** `a` to `b`: the letters it belongs to, when it is not the whole word. `room`: another text that has its turn in the same place. */
export interface Hang { say: string; state: State; room?: string; a?: number; b?: number }
export interface Col { id: string; word: Word; hangs: Hang[]; lit?: Lit[]; /** For the colours of tajweed. */ reading?: WordReading; /** Not from the Quran: the letters of a book. */ book?: boolean; /** The verse with this number ends here. */ end?: number; name?: string; /** When the word itself is to be said: whether it is hidden, seen for a moment, or was wrong. */ how?: string }

const BITS = /(\*[^*]+\*|~[^~]+~|@[^@]+@|[([][^)\]]*[)\]]|[\u0600-\u06FF]+(?: [\u0600-\u06FF]+)*)/, HUES: Record<string, Lit['hue']> = { '*': 'part', '~': 'whom', '@': 'of' };
/**
 * A meaning. What the Arabic does not say itself is in brackets there, and pale here. What a letter says that is coloured in the word has
 * the same colour: `*we* created`, and `~` for the one it is done to, `@` for whose it is.
 */
export const Say = ({ t }: { t: string }) => <>{t.trim().split(BITS).map((x, i) => (i % 2 === 0 ? <Fragment key={i}>{x}</Fragment> : HUES[x[0]] ? <b key={i} className={`r-${HUES[x[0]]}`}>{x.slice(1, -1)}</b> : /^[([]/.test(x) ? <i key={i}>{x.slice(1, -1)}</i> : <bdi key={i} className="in-ar" lang="ar">{x}</bdi>))}</>;
const R = 14; // how round a drop is
const HIDDEN = new Set<State>(['empty', 'ask', 'later']);

export const Under = memo(function Under({ cols, onTap, k = 1, label }: { cols: Col[]; onTap?: (i: number) => void; k?: number; label?: string }) {
  const root = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), joints = useRef<Joints>(null), { font } = useSettings();
  useLayoutEffect(() => {
    const box = root.current!, all = joints.current ??= new Joints(box, svg.current!), draw = () => all.draw(cols, font);
    draw();
    let size = `${box.offsetWidth}/${box.offsetHeight}`;
    const ro = new ResizeObserver(() => { const now = `${box.offsetWidth}/${box.offsetHeight}`; if (now !== size) { size = now; draw(); } });
    ro.observe(box);
    document.fonts.addEventListener('loadingdone', draw);
    return () => { ro.disconnect(); document.fonts.removeEventListener('loadingdone', draw); };
  }, [cols, font]);
  return (
    <div className="under" ref={root} dir="rtl" role="group" aria-label={label} style={{ '--k': k } as CSSProperties}>
      <svg ref={svg} aria-hidden="true" />
      {cols.map((c, i) => {
        const Tag = onTap ? 'button' : 'span', seen = c.hangs.filter((h) => h.state !== 'none');
        return (
          <Tag key={c.id} className={`uw${seen.some((h) => h.state === 'ask') ? ' asked' : ''}`} data-i={i} onClick={onTap && (() => onTap(i))}>
            <span className={`ar${c.book ? ' of-book' : ''}${c.how ? ` ${c.how}` : ''}`}>{c.how === 'hide' && <span className="sr" dir="ltr">Hidden word</span>}{c.book ? <span lang="ar">{c.word.text}</span> : <Ar word={c.word} lit={c.lit} reading={c.reading} plain={!c.lit && !c.reading} pause={false} />}{c.end !== undefined && <span className="end num">{c.end}</span>}</span>
            {seen.length > 0 && <span className="ups">{seen.map((h, j) => <span key={j} className="up" dir="ltr" data-s={h.state}><span className="say" aria-hidden={HIDDEN.has(h.state)}><Say t={h.say} /></span>{h.room && <span className="room" aria-hidden="true"><Say t={h.room} /></span>}</span>)}</span>}
          </Tag>
        );
      })}
    </div>
  );
});

const make = <K extends keyof SVGElementTagNameMap>(tag: K, to: Element, set: Record<string, string | number> = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in set) e.setAttribute(k, String(set[k])); return to.appendChild(e); };
/** How the colour comes up from the letters to the drop. */
const MIST = [[0, 0], [0.3, 0.16], [0.55, 0.5], [0.8, 0.88], [1, 1]];
interface Joint { g: SVGGElement; path: SVGPathElement; run?: SVGLinearGradientElement }
let ids = 0;

/** What joins the words and their meanings. A whole word gathers into its meaning, and from a single letter hangs a thin neck. */
class Joints {
  private made = new Map<string, Joint>();
  private box: HTMLElement; private svg: SVGSVGElement; private begun = false;
  constructor(box: HTMLElement, svg: SVGSVGElement) { this.box = box; this.svg = svg; }

  draw(cols: Col[], font: Settings['font']) {
    const left = new Set(this.made.keys());
    if (!this.box.offsetWidth) return;
    hug([...this.box.querySelectorAll<HTMLElement>('.up')]);
    this.box.querySelectorAll<HTMLElement>('.uw').forEach((el, i) => {
      const c = cols[i], host = el.querySelector<HTMLElement>('.ar > span[lang]'), ups = el.querySelectorAll<HTMLElement>('.up');
      if (!c || !host) return;
      c.hangs.filter((h) => h.state !== 'none').forEach((h, j) => {
        if (h.state === 'later') return;
        const key = `${i}/${c.id}/${j}`, one = h.a !== undefined && h.a === h.b, joint = this.made.get(key) ?? this.add(key, one);
        left.delete(key);
        joint.g.dataset.s = h.state;
        this.put(joint, c, h, host, ups[j], one, font);
      });
    });
    for (const k of left) { this.made.get(k)!.g.remove(); this.made.delete(k); }
    this.begun = true;
  }
  private add(key: string, one: boolean): Joint {
    // What is there from the beginning is there at once, as its drop is. What is added later comes up softly.
    const g = make('g', this.svg, this.begun ? {} : { class: 'still' }), id = `u${ids++}`, run = one ? undefined : make('linearGradient', g, { id, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0 });
    if (run) for (const [at, o] of MIST) make('stop', run, { offset: at, 'stop-opacity': o });
    const joint: Joint = { g, run, path: make('path', g, run ? { fill: `url(#${id})` } : { class: 'thin' }) };
    this.made.set(key, joint);
    return joint;
  }
  /** Draws one of them, from the letters to the drop. */
  private put(joint: Joint, c: Col, h: Hang, host: HTMLElement, up: HTMLElement, one: boolean, font: Settings['font']) {
    const at = this.box.getBoundingClientRect(), r = up.getBoundingClientRect(), side = parseFloat(up.style.getPropertyValue('--in')), x = r.left + side, w = r.width - 2 * side, high = r.height - parseFloat(up.style.getPropertyValue('--low')), mid = r.top + high / 2, round = Math.min(R, high / 2, w / 2);
    const top = (y: number) => -high / 2 + (y < round ? round - Math.sqrt(Math.max(0, round * round - (round - y) ** 2)) : y > w - round ? round - Math.sqrt(Math.max(0, round * round - (y - w + round) ** 2)) : 0), on = { a: 0, b: w, r0: round, r1: round, top };
    let d = '';
    if (one) {
      const grip = holdOf(c, host, h.a!, h.b!, x + w / 2, font);
      if (grip) {
        const m = (grip.edge[0][0] + grip.edge[grip.edge.length - 1][0]) / 2 - x, foot = Math.max(Math.min(round * 0.8, w / 2), Math.min(Math.max(w - round * 0.8, w / 2), w / 2 + (m - w / 2) * 0.72));
        d = neckPath({ grip: { ...grip, edge: grip.edge.map(([a, b]) => [a - x, b - mid]) }, foot, on, waist: 2.7, flare: 7 });
      }
    } else {
      const all = host.textContent!.length, s = spanOf(host, h.a ? letters(c, h.a, font)[0] : 0, h.b === undefined || h.b >= c.word.clusters.length - 1 ? all : letters(c, h.b, font)[1]);
      if (s) {
        const y = s.line - (c.how === 'hide' ? 0 : 0.42) * s.size - mid; // under a word that is hidden there is only its line
        d = funnelPath(s.l - x, s.r - x, y, s.line - mid, on);
        joint.run!.setAttribute('y1', y.toFixed(1)); joint.run!.setAttribute('y2', (-high / 2).toFixed(1));
      }
    }
    joint.path.setAttribute('d', d);
    // A drawing is moved to whole pixels, so it reaches a little into the drop. Else a step could be seen where they meet.
    joint.g.setAttribute('transform', `translate(${(x - at.left).toFixed(1)} ${(mid - at.top + 0.6).toFixed(1)})`);
  }
}
/** Where the letters of one cluster are in the text of its word. */
const letters = (c: Col, i: number, font: Settings['font']): [number, number] => (c.book ? [c.word.clusters[i].from, c.word.clusters[i].to] : inkOf(c.word, i, font));
const wide = (el: Element | null) => { if (!el) return 0; const r = new Range(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
/** A meaning of several lines takes as much room as the longest of them, and not as much as it might. Where two texts have their turns, the drop is as large as the one that is there. */
function hug(ups: HTMLElement[]) {
  for (const up of ups) up.style.width = '';
  const all = ups.map((up) => { const say = up.firstElementChild as HTMLElement, own = wide(say); return { up, say, own, most: Math.max(own, wide(up.querySelector('.room'))), css: getComputedStyle(up) }; }).map((x) => ({ ...x, pad: 2 * parseFloat(x.css.paddingLeft), box: x.up.offsetWidth }));
  for (const { up, own, most, pad, box } of all) { if (most && most + pad < box - 1) up.style.width = `${Math.ceil(most + pad)}px`; up.style.setProperty('--in', `${own && most - own > 1 ? ((most - own) / 2).toFixed(1) : 0}px`); }
  for (const { up, say, css } of all) { const low = up.offsetHeight - say.offsetHeight - 2 * parseFloat(css.paddingTop); up.style.setProperty('--low', `${low > 1 ? low : 0}px`); }
}
/** The letter nearest to the middle of what it hangs under, of those that have a body to hold on to. */
function holdOf(c: Col, host: HTMLElement, a: number, b: number, middle: number, font: Settings['font']): Grip | null {
  const text = (i: number) => letters(c, i, font), all = Array.from({ length: b - a + 1 }, (_, k) => a + k).map((i) => ({ i, d: Math.abs((centreOf(host, ...text(i)) ?? 1e6) - middle) })).sort((x, y) => x.d - y.d);
  let spare: Grip | null = null;
  for (const { i, d } of all) {
    if (d > 1e5) continue;
    const g = gripOf(host, ...text(i), true);
    if (g && g.edge[g.edge.length - 1][0] - g.edge[0][0] > 3.5) return g;
    spare ??= g;
  }
  return spare;
}
