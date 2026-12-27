// Where one word ends and the next one begins inside a recitation. Reciters run them together: a cut that is a little off lets a piece of
// the neighbour be heard. The model knows which sound is where, and the sound itself shows the moment at which it changes.
import { MELS, MelStream } from './engine/mel.ts';

export type Span = [from: number, to: number];
/** `end`: where the first of two words is over. `begin`: where the second one sets in. */
export interface Edge { end: number; begin: number }

const RATE = 16000;
/** Tenths of a second heard on both sides of the stretch that is searched. */
const AROUND = 0.1;
/** Frames of 10 ms that are compared on each side of a moment. */
const SIDE = 3;
/**
 * A change counts if it is this large a part of the largest one. The first word ends at the first of them: the consonant that follows closes,
 * and then opens again.
 */
const CLEAR = 0.6;
/** Seconds of quiet between two words that are a pause: then the first one may die away. */
const PAUSE = 0.15, QUIET = 20;

/** The edge between two sounds. `a`: a moment at which the first one is surely heard, `b`: the first moment of the second one, in seconds. */
export function between(pcm: Float32Array, a: number, b: number): Edge {
  const from = Math.max(0, Math.floor((a - AROUND) * 100)), mel = new MelStream();
  mel.push(pcm.subarray(from * RATE / 100, Math.max(0, Math.ceil((b + 2 * AROUND) * RATE))));
  mel.push(new Float32Array(400));
  const row = (f: number) => Math.max(0, Math.min(mel.frames - 1, f)) * MELS;
  const change = (f: number) => {
    let sum = 0;
    for (let m = 0; m < MELS; m++) {
      let x = 0;
      for (let i = 0; i < SIDE; i++) x += Math.max(-7, mel.data[row(f + i) + m]) - Math.max(-7, mel.data[row(f - 1 - i) + m]);
      sum += Math.abs(x);
    }
    return sum;
  };
  const loud = (f: number) => { let s = 0; for (let m = 0; m < MELS; m++) s += 10 ** mel.data[row(f) + m]; return 10 * Math.log10(s + 1e-9); };
  const f0 = Math.round(a * 100) + 2 - from, f1 = Math.max(f0 + 1, Math.round(b * 100) + 3 - from), D: number[] = [];
  for (let f = f0; f <= f1; f++) D.push(change(f));
  const top = Math.max(...D), peaks = D.flatMap((x, i) => (x >= (D[i - 1] ?? -1) && x >= (D[i + 1] ?? -1) && x >= CLEAR * top ? [i] : [])), at = (i: number) => (from + f0 + i) / 100;
  const most = D.lastIndexOf(top), first = Math.min(most, peaks.find((i) => i <= f1 - f0 - 2) ?? most), last = peaks[peaks.length - 1] ?? most;
  if (last - first > PAUSE * 100) {
    let low = Infinity;
    for (let i = first; i < last; i++) low = Math.min(low, loud(f0 + i));
    if (low < loud(f0) - QUIET) return { end: at(last) - 0.03, begin: at(last) - 0.01 };
  }
  return { end: at(first), begin: at(most) };
}
