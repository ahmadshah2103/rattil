/**
 * Where the voice begins and ends in a recording of 16 kHz, in seconds, with a little room around it.
 * Nobody recites the moment the microphone opens, and nobody wants to hear that pause again.
 */
export function voiced(pcm: Int16Array): [number, number] {
  const STEP = 320, level: number[] = []; // 20 ms
  for (let i = 0; i + STEP <= pcm.length; i += STEP) { let s = 0; for (let k = i; k < i + STEP; k++) s += pcm[k] * pcm[k]; level.push(Math.sqrt(s / STEP)); }
  const all = pcm.length / 16000, sorted = [...level].sort((a, b) => a - b), at = (q: number) => sorted[Math.floor(q * (sorted.length - 1))] ?? 0;
  const bar = at(0.1) + 0.1 * (at(0.95) - at(0.1)), said = (i: number) => level[i] > bar && level[i + 1] > bar && level[i + 2] > bar; // a click is no voice
  let a = 0, z = level.length - 3;
  while (a <= z && !said(a)) a++;
  while (z >= a && !said(z)) z--;
  return a > z ? [0, all] : [Math.max(0, a * 0.02 - 0.25), Math.min(all, (z + 3) * 0.02 + 0.4)];
}
