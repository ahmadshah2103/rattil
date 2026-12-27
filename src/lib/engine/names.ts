// The letters that open some surahs are said by their names, and few sounds tell one opening from another: alif lām rā, alif lām mīm.
// Weighed sound by sound, one passes for the other. So they are compared name by name.
import { OPENERS, read } from '../tajweed/phonetize.ts';
import { words, type Word } from '../tajweed/text.ts';
import { SYMBOL_ID, V, type Posterior } from './align.ts';

/** Another name was said, or none. `c`: the letter, by its place in the word. `heard`: the letter whose name was heard, '' for none. */
export interface Misnamed { c: number; heard: string; by: number }

const LETTERS = [...'المصركهيعطسحقن'];
/**
 * The logarithm of how much more likely another opening has to be, and one that no surah has. Eight reciters, clean, muffled and with noise:
 * the others were less likely by 4.6 at least when it was right, and more likely by 4.6 at least when it was not.
 */
const SURE = 5, ODD = 20;
/** Whatever fits worse than this, for each sound, was no opening: those fitted at 0.6 or better, and other words at 11 or worse. */
const OPENING = 4;
/** The model is never quite certain: this share of every frame is spread over all sounds. */
const UNSURE = 1e-4;

const sounds = new Map<string, number[]>();
/** The sounds of some letters, said by their names in one breath. */
export function soundsOf(letters: string): number[] {
  let x = sounds.get(letters);
  if (!x) {
    const w: Word = { ...words(letters)[0], named: true };
    sounds.set(letters, x = read([w]).phones.map((p) => SYMBOL_ID.get(p.s)!));
  }
  return x;
}

/** What it costs to say something else after the last letter, and each frame of that: the beginning of the next word, for example. */
const ON = Math.exp(-2), EACH = Math.exp(-1.5);

/** How likely it is that these sounds were said in frames [a, b), and what else may follow them: the logarithm, over every way to cut them. */
function likely({ lp }: Posterior, ids: number[], a: number, b: number): number {
  const n = ids.length, S = 2 * n + 1;
  let F = new Float64Array(S), G = new Float64Array(S), rest = 0, sum = 0;
  const p = (t: number, v: number) => (1 - UNSURE) * Math.exp(lp[t * V + v]) + UNSURE / V;
  for (let t = a; t < b; t++) {
    const gap = p(t, 0);
    let any = 0;
    for (let v = 1; v < V; v++) any = Math.max(any, p(t, v));
    if (t === a) { F[0] = gap; F[1] = p(t, ids[0]); } else {
      rest = (rest + (F[S - 1] + F[S - 2]) * ON) * Math.max(gap, any * EACH);
      G[0] = F[0] * gap;
      for (let i = 0, s = 1; i < n; i++, s += 2) {
        const own = F[s] + F[s + 1];
        G[s] = (own + F[s - 1] + (i && ids[i] !== ids[i - 1] ? F[s - 2] : 0)) * p(t, ids[i]);
        G[s + 1] = own * gap;
      }
      [F, G] = [G, F];
    }
    let z = rest;
    for (let s = 0; s < S; s++) z += F[s];
    if (!(z > 0)) return -Infinity;
    for (let s = 0; s < S; s++) F[s] /= z;
    rest /= z;
    sum += Math.log(z);
  }
  return sum + Math.log(F[S - 1] + F[S - 2] + rest);
}

/** How much worse these sounds explain the frames than the best reading of them, for each sound. */
export function misfit(post: Posterior, ids: number[], a: number, b: number): number {
  let free = 0;
  for (let t = a; t < b; t++) { let top = -Infinity; for (let v = 0; v < V; v++) top = Math.max(top, post.lp[t * V + v]); free += top; }
  return (free - likely(post, ids, a, b)) / ids.length;
}

/** Whether the letters of an opening were said by other names, in frames [a, b). Null as well if it was no opening at all. */
export function misnamed(word: Word, post: Posterior, a: number, b: number, sure = SURE, odd = ODD): Misnamed | null {
  const own = word.clusters.map((k) => (k.base === 'ى' ? 'ي' : k.base)), right = likely(post, soundsOf(own.join('')), a, b);
  // The other openings, and then this one with one letter less, or with another one in its place.
  const rivals = new Map([...OPENERS].map((x) => [x, sure]));
  const more = (x: string[]) => { const k = x.join(''); if (k && !rivals.has(k)) rivals.set(k, odd); };
  own.forEach((_, c) => { more(own.toSpliced(c, 1)); for (const l of LETTERS) more(own.toSpliced(c, 1, l)); });
  rivals.delete(own.join(''));
  let best = '', by = 0;
  for (const [r, least] of rivals) { const x = likely(post, soundsOf(r), a, b) - right - least; if (x > by) { by = x; best = r; } }
  if (!best || misfit(post, soundsOf(best), a, b) > OPENING) return null;
  const said = [...best], c = own.findIndex((l, i) => said[i] !== l), at = c < 0 ? own.length - 1 : c;
  return { c: at, heard: said.length < own.length && said.slice(at).join('') === own.slice(at + 1).join('') ? '' : said[at] ?? '', by };
}
