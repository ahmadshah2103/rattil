// Two fingers on a trackpad, told from what the system sends. When they are lifted, what they pushed goes on rolling for most of a second,
// and a page is only told how far it went. Our app for the Mac says itself what the fingers do (`src-tauri/src/fingers.rs`), so there is
// nothing to guess. Elsewhere it has to be read from the speed: what only rolls gets slower and slower, and a new push gets faster.
// It is always the speed that is looked at, never the way of one event: a busy page is told late, and then of many of them in one.

/** Pixels for each millisecond. Slower than this, fingers that are lifted have not thrown it. */
export const FLICK = 0.3;
/** So long ago, in milliseconds, nothing can roll any more. */
const GONE = 450;

/** What is done with a push to the side. */
export interface Hand { take: (x: number, y: number) => void; move: (dx: number, dy: number) => void; lift: (speed: number) => void }
/** What the app for the Mac tells. `x`, `y`: where the pointer is. `speed`: of the fingers at the moment when they are lifted. */
export type Told = { is: 'down'; x: number; y: number } | { is: 'move'; dx: number; dy: number } | { is: 'up'; speed: number } | { is: 'rolls' } | { is: 'rests' };

export class Push {
  private hand: Hand;
  /** Is called once for each push up or down, with the way it goes. */
  private over: (d: number) => void;
  /** Whether a push may begin at that place. */
  private here: (x: number, y: number) => boolean;
  private later: (f: () => void, ms: number) => number;
  private never: (id: number) => void;
  /** The push that goes on now. `along`: it goes to the side, or it goes up or down, or that is not known yet. `was`: how fast the last of it went. */
  private on: { x: number; y: number; dx: number; dy: number; along: 'side' | 'up' | ''; was: number; speed: number; peak: number; fade: number; done: boolean } | null = null;
  /** The slowest it has rolled since the last push, and when it was last heard of. */
  private low = 0; private last = -1e9;
  private timer = 0;
  /** The app tells what the fingers do. `quiet`: until then, what the page hears of besides is the same once more. `rolls`: so long it may roll on. */
  private told = false; private quiet = 0; private rolls = 0;

  constructor(hand: Hand, over: (d: number) => void, here: (x: number, y: number) => boolean, later = (f: () => void, ms: number): number => window.setTimeout(f, ms), never = (id: number) => { clearTimeout(id); }) {
    this.hand = hand; this.over = over; this.here = here; this.later = later; this.never = never;
  }
  get busy() { return this.on?.along === 'side' && !this.on.done; }

  private begin(x: number, y: number) { this.on = { x, y, dx: 0, dy: 0, along: '', was: 0, speed: 0, peak: 0, fade: 0, done: false }; }
  /** They have moved. */
  private go(dx: number, dy: number) {
    const p = this.on!;
    p.dx += dx; p.dy += dy;
    if (!p.along && Math.max(Math.abs(p.dx), Math.abs(p.dy)) >= 3) {
      p.along = Math.abs(p.dx) >= Math.abs(p.dy) ? 'side' : 'up';
      if (p.along === 'side') this.hand.take(p.x, p.y);
    }
    if (p.along === 'side') { if (!p.done) this.hand.move(p.dx, p.dy); } else if (p.along && !p.done && Math.abs(p.dy) >= 30) { p.done = true; this.over(-Math.sign(p.dy)); }
  }
  /** They are gone, or are taken to be. */
  private end(speed: number) {
    const p = this.on;
    this.never(this.timer);
    if (!p) return;
    this.on = null;
    if (p.along === 'side' && !p.done) this.hand.lift(speed);
  }
  /** The page has been turned as far as it goes, or somebody took it away from them. What they still do in this push means nothing. */
  drop() { if (this.on) this.on.done = true; }

  /** What the app tells. `now`: the time. */
  tell(e: Told, now: number) {
    this.told = true; this.quiet = now + GONE;
    if (e.is === 'down') { this.end(0); this.rolls = 0; if (this.here(e.x, e.y)) this.begin(e.x, e.y); } else if (e.is === 'move') { if (this.on) this.go(e.dx, e.dy); } else if (e.is === 'up') this.end(e.speed); else this.rolls = e.is === 'rolls' ? now + 4000 : 0;
  }

  /** What a page is told anywhere: they moved by `dx`, `dy` until `t`. Says whether that was a push, and not a wheel that is turned. */
  heard(x: number, y: number, dx: number, dy: number, t: number, now: number) {
    if (this.told && (this.on || now < Math.max(this.rolls, this.quiet))) return true;
    if (!this.on && Math.abs(dx) <= Math.abs(dy)) return false; // up and down: a wheel does the same
    const since = t - this.last, far = Math.hypot(dx, dy), speed = far / Math.max(8, Math.min(120, since));
    this.last = t;
    if (!this.on) {
      if (since < GONE && speed <= 1.4 * this.low + 0.25) { this.low = Math.min(this.low, speed); return true; }
      if (!this.here(x, y)) return true;
      this.begin(x, y);
    }
    const p = this.on!;
    p.speed = p.speed * 0.5 + (Math.sign(dx) * speed) * 0.5;
    p.fade = speed <= p.was ? p.fade + 1 : 0; p.was = speed; p.peak = Math.max(p.peak, speed);
    this.go(dx, dy);
    this.never(this.timer);
    this.low = speed;
    // It has been getting slower for a while, as it does when it only rolls on. Or it stops at once, or rests.
    if (p.done || (p.peak > 1.2 && p.fade >= 5 && speed < p.peak * 0.7)) this.end(Math.sign(p.speed) * Math.max(Math.abs(p.speed), 2 * FLICK));
    else this.timer = this.later(() => this.end(Math.abs(p.speed) > FLICK ? p.speed : 0), Math.abs(p.speed) > 0.25 ? 130 : 420);
    return true;
  }
  stop() { this.never(this.timer); this.on = null; }
}
