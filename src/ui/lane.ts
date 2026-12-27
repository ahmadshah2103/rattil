// How high the things in a long list are, one below the other. Only those near the view are written, and only of those is it known. The
// others are guessed, as well as those that were measured allow.
export class Lane {
  private readonly high = new Map<number, number>();
  /** What was measured of them, and what had been guessed. */
  private real = 0;
  private thought = 0;
  readonly count: number;
  /** Each is guessed once: how long the list is, is asked again with every step, and that is the sum of all of them. */
  private readonly guessed: Float32Array;
  constructor(count: number, guess: (i: number) => number) { this.count = count; this.guessed = Float32Array.from({ length: count }, (_, i) => guess(i)); }

  size(i: number) { return this.high.get(i) ?? this.guessed[i] * (this.thought ? this.real / this.thought : 1); }
  measured(i: number, h: number) {
    const was = this.high.get(i);
    if (was === h) return;
    if (was === undefined) this.thought += this.guessed[i]; else this.real -= was;
    this.real += h;
    this.high.set(i, h);
  }
  /** They are set anew, with other lines. What was measured says roughly how high they are, until it is measured again. */
  forget() { this.high.clear(); }
  /** From the top of `a` to the top of `b`. */
  between(a: number, b: number) { let n = 0; for (let i = a; i < b; i++) n += this.size(i); return n; }
  /** Those that lie within so many points above and below a place, which is `off` points above the top of `i`, when that is negative within it. */
  around(i: number, off: number, above: number, below: number): [number, number] {
    let a = i, b = i;
    for (let y = off; a > 0 && y > -above; ) y -= this.size(--a);
    for (let y = off + this.size(i); b < this.count - 1 && y < below; ) y += this.size(++b);
    return [a, b];
  }
  /** What lies so far below the top of the first one. */
  at(y: number) { let i = 0; for (; i < this.count - 1 && y >= this.size(i); i++) y -= this.size(i); return i; }
}
