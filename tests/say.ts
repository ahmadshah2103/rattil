// Made-up recitations: what the model would hear, and a sound that is loud where someone speaks.
import { frameOf, SYMBOL_ID, V, type Posterior } from '../src/lib/engine/align.ts';
import type { Hear } from '../src/lib/engine/live.ts';
import { PAD } from '../src/lib/engine/mel.ts';
import { read } from '../src/lib/tajweed/phonetize.ts';
import type { Word } from '../src/lib/tajweed/text.ts';

const PACE = 0.25;
/** Says these words. `counts` gives the length of a hold where it differs from the rule. `rest`: seconds of quiet, after word `w` or at the end. `pace`: seconds to a count. `open`: the last breath runs on, as when the next ayah follows without a stop. */
export function say(ws: Word[], counts: (rule: string) => number | undefined = () => undefined, rest: { w?: number; secs: number } = { secs: 1 }, pace = PACE, open = false): { post: Posterior; pcm: Float32Array } {
  const r = read(ws, open ? { open: true } : {}), at: [number, number][] = [], end = rest.w === undefined ? rest.secs : 1;
  let t = 0.5, gap = [-1, -1];
  r.phones.forEach((p, i) => {
    const h = r.holds.find((x) => i >= x.p0 && i < x.p1);
    if (i && r.phones[i - 1].w === rest.w && p.w !== rest.w) { gap = [t, t + rest.secs]; t += rest.secs; }
    at.push([SYMBOL_ID.get(p.s)!, t]);
    t += h ? ((counts(h.rule) ?? h.target) * pace + (h.kind === 'nasal' ? 0.1 : 0)) / (h.p1 - h.p0) : (p.kind === 'cons' ? 0.44 : 0.64) * pace;
  });
  const T = Math.ceil(frameOf(t + end)), lp = new Float32Array(T * V).fill(Math.log(1e-7));
  for (let f = 0; f < T; f++) lp[f * V] = Math.log(0.97);
  for (const [id, x] of at) { const f = Math.round(frameOf(x + 0.03)); lp[f * V] = Math.log(0.01); lp[f * V + id] = Math.log(0.97); }
  const loud = (x: number) => x > 0.5 && x < t && !(x > gap[0] && x < gap[1]);
  const pcm = Float32Array.from({ length: Math.ceil((t + end) * 16000) }, (_, i) => (loud(i / 16000) ? 0.3 : 0.0005) * Math.sin(i * 0.09));
  return { post: { lp, T }, pcm };
}

export type Sound = ReturnType<typeof say>;
/** Several recitations, one after the other. */
export function after(...parts: Sound[]): Sound {
  const rows: Float32Array[] = [], sounds: Float32Array[] = [];
  parts.forEach(({ post, pcm }, i) => {
    const n = Math.floor(pcm.length / 320), lp = new Float32Array(n * V).fill(Math.log(1e-7));
    for (let t = 0; t < n; t++) lp[t * V] = 0;
    lp.set(post.lp.subarray((PAD / 2) * V, Math.min(post.T, PAD / 2 + n) * V));
    if (!i) rows.push(post.lp.subarray(0, (PAD / 2) * V));
    rows.push(lp); sounds.push(pcm.subarray(0, n * 320));
  });
  const join = (xs: Float32Array[]) => { const out = new Float32Array(xs.reduce((a, x) => a + x.length, 0)); let n = 0; for (const x of xs) { out.set(x, n); n += x.length; } return out; };
  const lp = join(rows);
  return { post: { lp, T: lp.length / V }, pcm: join(sounds) };
}
/** The first `secs` of it. */
export const until = ({ post, pcm }: Sound, secs: number): Sound => ({ post: { lp: post.lp.subarray(0, (Math.round(secs * 50) + PAD / 2) * V), T: Math.round(secs * 50) + PAD / 2 }, pcm: pcm.subarray(0, Math.round(secs * 50) * 320) });

/** The model, given what it would hear in the whole recording: a window shows it that part, and nothing of what comes after. */
export const model = (post: Posterior): Hear => async (_, a, b) => {
  const T = (b - a) / 2 + PAD, lp = new Float32Array(T * V).fill(Math.log(1e-7));
  for (let t = 0; t < T; t++) {
    const row = a / 2 + t;
    if (t >= PAD / 2 && row < Math.min(post.T, (b + PAD) / 2)) lp.set(post.lp.subarray(row * V, (row + 1) * V), t * V);
    else lp[t * V] = 0;
  }
  return { lp, T };
};
