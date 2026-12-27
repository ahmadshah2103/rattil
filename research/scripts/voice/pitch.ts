// The melody of a voice: its pitch every 10 ms, by YIN (de Cheveigné and Kawahara, 2002) with a smooth path through the candidates.
const R = 8000, HOP = 80, WIN = 320, LO = 11, HI = 115; // 8 kHz; from 70 to 727 Hz
export interface Pitch { hz: Float32Array; /** 0 to 1: how regular the sound is. */ clear: Float32Array }
export function pitch(x16: Float32Array): Pitch {
  // half the rate, after a short low pass
  const n = x16.length >> 1, x = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = 2 * i; let s = 0.5 * x16[c]; for (const [d, w] of [[1, 0.3154], [3, -0.0934], [5, 0.0418], [7, -0.0138]] as const) s += w * ((x16[c - d] ?? 0) + (x16[c + d] ?? 0)); x[i] = s; }
  const T = Math.max(0, Math.floor((n - WIN - HI) / HOP)), K = 6;
  const cl = new Float32Array(T * K), cc = new Float32Array(T * K).fill(1);
  const d = new Float32Array(HI + 1);
  for (let t = 0; t < T; t++) {
    const o = t * HOP; let e = 0;
    for (let j = 0; j < WIN; j++) e += x[o + j] * x[o + j];
    if (e / WIN < 1e-7) continue;
    let run = 0; d[0] = 1;
    for (let l = 1; l <= HI; l++) { let s = 0; for (let j = 0; j < WIN; j++) { const q = x[o + j] - x[o + j + l]; s += q * q; } run += s; d[l] = run ? (s * l) / run : 1; }
    const c: [number, number][] = [];
    for (let l = LO; l < HI; l++) if (d[l] < 0.6 && d[l] <= d[l - 1] && d[l] < d[l + 1]) {
      const a = d[l - 1], b = d[l], g = d[l + 1], q = a - 2 * b + g, s = q ? (a - g) / (2 * q) : 0;
      c.push([l + s, b - ((a - g) * s) / 4]);
    }
    c.sort((a, b) => a[1] - b[1]);
    c.slice(0, K - 1).forEach(([l, v], k) => { cl[t * K + k + 1] = l; cc[t * K + k + 1] = Math.max(0, v); });
  }
  // Viterbi: slot 0 is "no pitch"
  const sc = new Float32Array(T * K).fill(1e9), bk = new Uint8Array(T * K);
  for (let t = 0; t < T; t++) for (let k = 0; k < K; k++) {
    const own = k === 0 ? 0.34 : cl[t * K + k] ? cc[t * K + k] + 0.04 * Math.log2(cl[t * K + k] / LO) : 1e9;
    if (own >= 1e9) continue;
    if (!t) { sc[k] = own; continue; }
    let b = 1e9, from = 0;
    for (let q = 0; q < K; q++) { const was = sc[(t - 1) * K + q]; if (was >= 1e9) continue; const jump = !q !== !k ? 0.12 : q && k ? Math.min(1.2, 1.5 * Math.abs(Math.log2(cl[t * K + k] / cl[(t - 1) * K + q]))) : 0; if (was + jump < b) { b = was + jump; from = q; } }
    sc[t * K + k] = b + own; bk[t * K + k] = from;
  }
  const hz = new Float32Array(T), clear = new Float32Array(T);
  let k = 0; if (T) for (let q = 1; q < K; q++) if (sc[(T - 1) * K + q] < sc[(T - 1) * K + k]) k = q;
  for (let t = T - 1; t >= 0; t--) { if (k) { hz[t] = R / cl[t * K + k]; clear[t] = 1 - cc[t * K + k]; } k = bk[t * K + k]; }
  return { hz, clear };
}
/** Centre of step t in seconds. */
export const at = (t: number) => (t * HOP + (WIN + HI / 2) / 2) / R;
