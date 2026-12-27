// One page of the mushaf while it is turned: it is held at a corner, or falls to one side or the other. The page that is left does not
// change at all. The one that comes lies over it, and only as much of it is shown as the fold has laid bare. While this goes on nothing
// is drawn anew: what was drawn before is moved and cut off, which costs next to nothing.
import { cornerOf, foldAt, landed, turned, wayTo, within, type Fold, type Paper, type Spot } from './fold.ts';

/** So many places on the way of a corner that falls by itself. */
const STEPS = 30;
/** The shadow at the fold reaches this far, in parts of a page. */
const SHADE = 0.24;
const soft = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 3 / 2), fall = (t: number) => 1 - (1 - t) ** 3;
const find = (el: Element | null | undefined, what: string) => el?.querySelector<HTMLElement>(`:scope > ${what}`) ?? null;

/** Something that moves, and how. */
interface Part { el: HTMLElement; is: (f: Fold, q: number) => Keyframe }

export class Turn {
  /** 1 goes on in the book, -1 goes back. */
  readonly dir: number;
  /** Where the corner is held. */
  at: Spot;
  private running: Animation[] = [];
  readonly to: number;
  private paper: Paper;
  private low: boolean;
  private parts: Part[];
  private constructor(to: number, paper: Paper, low: boolean, parts: Part[], dir: number) {
    this.to = to; this.paper = paper; this.low = low; this.parts = parts;
    this.dir = dir; this.at = cornerOf(paper, low);
  }

  /** Takes page `from` at the corner that is nearest to `y`, to turn it to page `to`. Null, if one of them is not there yet. */
  static take(box: HTMLElement, from: number, to: number, y: number): Turn | null {
    const pane = (k: number) => find(box, `.pane[data-k="${k}"]`), next = pane(to), dir = Math.sign(to - from);
    // Is a page still growing or shrinking, because the bars came or went, it is done with that now.
    for (const e of box.querySelectorAll('.shifts, .spread')) for (const a of e.getAnimations()) a.finish();
    const leaves = [...(pane(from)?.querySelectorAll('.leaf') ?? [])].map((e) => e.getBoundingClientRect());
    const flap = find(box, '.flap'), gloss = find(box, '.gloss'), dim = find(box, '.dim');
    if (!next?.querySelector('.leaf') || !leaves.length || !leaves[0].width || !flap || !gloss || !dim) return null;
    const o = box.getBoundingClientRect(), leaf = leaves.reduce((a, b) => (dir * (b.left - a.left) < 0 ? b : a)), left = leaf.left - o.left, right = leaf.right - o.left;
    // Without the bars, a page on a phone is all there is: then the whole screen is the paper.
    const all = leaf.width > o.width - 2, top = all ? 0 : leaf.top - o.top, bottom = all ? o.height : leaf.bottom - o.top;
    const paper: Paper = dir > 0 ? { out: left, spine: right, top, bottom } : { out: right, spine: left, top, bottom }, w = right - left, low = y - o.top > (top + bottom) / 2, two = leaves.length > 1;
    // In a book with two pages side by side, the other side of the page that is turned is the next page, and what it lays bare is the one after that.
    const below = find(next, two ? `.cut[data-side="${dir > 0 ? 'left' : 'right'}"]` : '.cut'), above = two ? find(next, `.cut[data-side="${dir > 0 ? 'right' : 'left'}"]`) : null;
    if (!below || (two && !above)) return null;
    const blank = find(find(flap, '.lies'), 'i')!, over = find(find(gloss, '.lies'), 'div')!, edge = all ? 0 : 14 * Math.min(1, w / 400), round = !two ? `${edge}px` : dir > 0 ? `0 ${edge}px ${edge}px 0` : `${edge}px 0 0 ${edge}px`;
    for (const e of [blank, over]) Object.assign(e.style, { left: `${left + dir * w}px`, top: `${top}px`, width: `${w}px`, height: `${bottom - top}px`, borderRadius: round });
    Object.assign(dim.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${bottom - top}px`, borderRadius: `${edge}px` });
    const dark = find(dim, 'i')!, light = find(over, 'i')!, faint = (from: number) => (q: number) => Math.max(0, Math.min(1, (1 - q) / from));
    for (const e of [dark, light]) e.style.width = `${w * SHADE}px`;
    const land = faint(two ? 0.12 : 0.3), last = faint(0.35);
    const parts: Part[] = [
      { el: below, is: (f) => ({ transform: f.below[0] }) }, { el: find(below, '.lies')!, is: (f) => ({ transform: f.below[1] }) },
      ...(above ? [{ el: above, is: (f: Fold) => ({ transform: f.above[0] }) }, { el: find(above, '.lies')!, is: (f: Fold) => ({ transform: f.above[1] }) }] : []),
      { el: flap, is: (f, q) => ({ transform: f.above[0], opacity: land(q) }) }, { el: find(flap, '.lies')!, is: (f) => ({ transform: f.above[1] }) },
      { el: gloss, is: (f, q) => ({ transform: f.above[0], opacity: last(q) }) }, { el: find(gloss, '.lies')!, is: (f) => ({ transform: f.above[1] }) },
      { el: dim, is: (_, q) => ({ opacity: last(q) }) },
      { el: dark, is: (f) => ({ transform: `translate(${-left}px, ${-top}px) ${f.dim}` }) },
      { el: light, is: (f) => ({ transform: `translate(${-left - dir * w}px, ${-top}px) ${f.gloss}` }) },
    ];
    const t = new Turn(to, paper, low, parts, dir);
    t.hold(t.at);
    box.toggleAttribute('data-turning', true);
    next.style.opacity = '.999';
    blank.toggleAttribute('data-empty', !two);
    blank.style.setProperty('--to', dir > 0 ? 'right' : 'left'); // where its free edge is
    return t;
  }

  /** Nobody holds it any more. */
  get falls() { return this.running.length > 0; }
  /** How far it is turned, from 0 to 1. */
  get far() { return turned(this.paper, this.at); }
  private keys(at: Spot): Keyframe[] { const f = foldAt(this.paper, this.low, at, Math.abs(this.paper.spine - this.paper.out) * SHADE), q = turned(this.paper, at); return this.parts.map((p) => p.is(f, q)); }
  /** Holds the corner there, or as near as the paper lets it. */
  hold(at: Spot) {
    this.at = within(this.paper, this.low, at);
    this.keys(this.at).forEach((k, i) => Object.assign(this.parts[i].el.style, k));
  }
  /**
   * The corner goes along with a finger that came down at `x`, `y` in the box and has moved by `dx`, `dy`. At first it only starts to move.
   * Then it catches up, until it is under the finger. Its height follows less, so that the page is turned and not crumpled.
   */
  follow(x: number, y: number, dx: number, dy: number) {
    const [a, b] = cornerOf(this.paper, this.low), apart = Math.max(0, this.dir * (x - a)), t = Math.max(0, Math.min(1, (this.dir * dx) / Math.max(110, apart * 0.9))), e = t * t * (3 - 2 * t);
    const high = (this.paper.bottom - this.paper.top) * 0.3, lift = (this.low ? -1 : 1) * Math.sin(Math.PI * Math.min(1, Math.max(0, this.far))) * high * 0.4;
    this.hold([a + dx + this.dir * apart * e, b + Math.max(-high, Math.min(high, dy * 0.7 + (y - b) * 0.25 * e)) + lift]);
  }

  /** The same for two fingers on a trackpad, which are nowhere on the page: the corner goes as far as they do. */
  pull(dx: number, dy: number) {
    const [a, b] = cornerOf(this.paper, this.low), high = (this.paper.bottom - this.paper.top) * 0.3, q = Math.min(1, Math.max(0, (this.dir * dx) / (2 * Math.abs(this.paper.spine - this.paper.out))));
    this.hold([a + dx, b + Math.max(-high, Math.min(high, dy * 0.6)) + (this.low ? -1 : 1) * Math.sin(Math.PI * q) * high * 0.5]);
  }

  /** Lets go of it. It falls to the other side, or back, and `then` it lies flat. `by`: nobody held it. */
  fall(there: boolean, then: () => void, by = false) {
    this.stop();
    const end = there ? landed(this.paper, this.low) : cornerOf(this.paper, this.low), far = there ? 1 - this.far : this.far, ms = by ? 340 : 160 + 220 * Math.max(0, far);
    const keys = wayTo(this.paper, this.low, this.at, end, STEPS, by ? soft : fall).map((s) => this.keys(s));
    this.running = this.parts.map((p, i) => p.el.animate(keys.map((k) => k[i]), { duration: ms, easing: 'linear', fill: 'forwards' }));
    this.at = end;
    this.running[0].onfinish = then;
  }
  private stop() { for (const a of this.running) { a.onfinish = null; a.cancel(); } this.running = []; }
  /** Nothing is held or falls any more. Where the pages are then is up to whoever turns them. */
  end(box: HTMLElement) {
    this.stop();
    for (const p of this.parts) { p.el.style.transform = ''; p.el.style.opacity = ''; }
    box.toggleAttribute('data-turning', false);
  }
}
