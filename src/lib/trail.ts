// What is written down while somebody recites on and on in the mushaf: how each verse was said, the recordings that are kept, and what was
// doubted in them. They may turn to another place in between, and only then it can turn out that the last words belong there.
import type { Aside, Live } from './engine/live.ts';
import type { ListenOptions } from './engine/client.ts';
import { RATE } from './engine/measure.ts';
import { PAD } from './engine/mel.ts';
import { NOWHERE, type Course } from './heart.ts';
import { quietOf, type Quiet } from './journal.ts';
import { doubted, keepSample, type Doubt, type Heard, type Sample } from './samples.ts';
import { getSettings, tally } from './store.ts';

export type Kept = Parameters<NonNullable<ListenOptions['onKept']>>[0];
/** The second of a recording that belongs to a row of what was heard. */
const secondsAt = (row: number) => Math.max(0, (2 * row - PAD) / 100);

export class Trail {
  /** Where they were expected, one place after the other. Of the words from `end` on, it turned out that they belong elsewhere. */
  private places: { c: Course; end: number }[];
  private notes: { from: number; round: number; said: Quiet }[] = [];
  private sound: Promise<{ id: number; from: number; to: number }>[] = [];
  private doubts: Doubt[] = [];
  private kind: Sample['kind'];
  constructor(kind: Sample['kind'], c: Course = NOWHERE) { this.kind = kind; this.places = [{ c, end: Infinity }]; }
  /** They are at another place, and the words of the last one belong there from number `begins` on. */
  turned(c: Course, begins = Infinity) { this.places[this.places.length - 1].end = begins; this.places.push({ c, end: Infinity }); }
  /** How a verse was said. */
  aside({ from, result }: Aside, round: number) {
    const { c } = this.places[round];
    this.notes.push({ from, round, said: quietOf(result, c.words[from].v, (w) => c.words[from + w.w].w, tally(result, result.words.map((w) => w.bounces.length))) });
  }
  /** The verses that were said since the last time, without what belongs elsewhere. */
  said(): Quiet[] { return this.notes.splice(0).filter((x) => x.from < this.places[x.round].end).map((x) => x.said); }
  /** Keeps a stretch of the recording. */
  store(x: Kept, pace: number) {
    const words = x.words.flatMap(([round, w, a, b, share]): Heard[] => { const y = this.places[round]?.c.words[w]; return y ? [[y.v, y.w, a, b, share]] : []; });
    this.sound.push(keepSample({ kind: this.kind, way: getSettings().way, pace, words, doubts: [] }, x.pcm).then((id) => ({ id, from: x.from, to: x.from + x.pcm.length / RATE })));
  }
  /** The words that were wrong or left out, in this place. */
  doubt(slips: Live['slips'], c: Course) {
    for (const x of slips ?? []) { const y = c.words[x.w]; if (y) this.doubts.push({ v: y.v, w: y.w, t: secondsAt(x.t), kind: x.odd ? 'letter' : x.kind, mended: x.mended, ...(x.odd ? { letter: x.odd.c, heard: x.odd.other } : {}) }); }
  }
  /** It is over: what was doubted goes to the recordings, of which the last may still be on its way into the store. */
  settle() {
    const all = this.doubts;
    if (all.length) for (const x of this.sound) void x.then(({ id, from, to }) => { const mine = all.filter((d) => d.t >= from && d.t < to); if (id && mine.length) doubted(id, mine.map((d) => ({ ...d, t: Math.round((d.t - from) * 100) / 100 }))); });
  }
}
/** Words that were wrong or left out, as they are noted in the journal. */
export type Wrong = [v: number, w: number, how: 'skipped' | 'other', mended: boolean, letter?: number, heard?: string];
export const wrongOf = (live: Live, c: Course) => [...new Map((live.slips ?? []).map((x) => [x.w, x])).values()].flatMap((x): Wrong[] => {
  const y = c.words[x.w];
  return !y || y.w < 0 ? [] : [x.odd ? [y.v, y.w, x.kind, x.mended, x.odd.c, x.odd.other] : [y.v, y.w, x.kind, x.mended]];
});
