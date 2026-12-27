// Whether it is somebody reciting whose sounds are heard, or a cough, music, or the street. The listening model knows only the sounds of
// recitation, and finds some of them in any noise. But what it has made of the sound inside, before it settles on letters, tells a voice
// that recites from everything else: one weight for each of these numbers is enough. How they were found: research/noise.md.

import { INNER } from './decide.ts';
import { V } from './align.ts';

/** The rows before and after one that are looked at with it: a long stretch, and a short one. */
const LONG = [40, 10], SHORT = [10, 10];
/** So many rows are kept from before a recitation. */
const LEAD = LONG[0];
/** No number counts for more than this. */
const MOST = 4;
/** One weight for each number of the row itself, of the middle of the long stretch, and of the short one. And one more to begin with. */
const WEIGHTS = (() => { const s = atob(DATA()), b = Uint8Array.from(s, (c) => c.charCodeAt(0)); return new Float32Array(b.buffer); })();

/** Goes along with the rows that are heard, and hushes those in which nobody recites. */
export class Reciter {
  /** What each row says by itself, as a row, as part of a long stretch, and of a short one. */
  private own = new Float32Array(3 * 512);
  /** Up to this row, something is known. */
  private to = 0;

  /** Takes in what the model has made of the sound inside in some rows, from row `at` on. */
  take(at: number, inner: Float32Array) {
    const n = inner.length / INNER, need = 3 * (at + LEAD + n);
    if (need > this.own.length) { const d = new Float32Array(Math.max(2 * this.own.length, need)); d.set(this.own); this.own = d; }
    for (let r = 0; r < n; r++) for (let k = 0; k < 3; k++) {
      let s = 0;
      for (let i = 0, a = r * INNER, b = k * INNER; i < INNER; i++) s += Math.max(-MOST, Math.min(MOST, inner[a + i])) * WEIGHTS[b + i];
      this.own[3 * (at + LEAD + r) + k] = s;
    }
    this.to = at + n;
  }
  /** How surely it is somebody who recites in row `t`: above 0, more likely than not. */
  sure(t: number) {
    const mean = ([before, after]: number[], k: number) => {
      const a = Math.max(this.from, t - before), b = Math.min(this.to, t + after + 1);
      let s = 0;
      for (let i = a; i < b; i++) s += this.own[3 * (i + LEAD) + k];
      return s / Math.max(1, b - a);
    };
    return this.own[3 * (t + LEAD)] + mean(LONG, 1) + mean(SHORT, 2) + WEIGHTS[3 * INNER];
  }
  /** The first row of which something is known. */
  private from = 0;

  /** Makes the sounds in rows [a, b) less likely by as much as it is unlikely that somebody recites there. `ease`: the more, the less is hushed. */
  hush(lp: Float32Array, a: number, b: number, ease: number) {
    for (let t = a; t < b; t++) {
      const o = t * V, none = Math.exp(lp[o]);
      if (none > 0.999) continue;
      const is = 1 / (1 + Math.exp(-this.sure(t) - ease)), less = Math.log(Math.max(1e-7, is));
      if (is > 0.999) continue;
      lp[o] = Math.log(1 - (1 - none) * is);
      for (let v = 1; v < V; v++) lp[o + v] = Math.max(-16.1, lp[o + v] + less);
    }
  }

  /** The same from row `a` on, for another recitation. */
  split(a: number): Reciter {
    const r = new Reciter(), back = Math.min(LEAD, a - this.from);
    r.own = this.own.slice(3 * Math.max(0, a), 3 * (this.to + LEAD));
    r.from = -back; r.to = Math.max(0, this.to - a);
    return r;
  }
}

function DATA() {
  return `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`;
}
