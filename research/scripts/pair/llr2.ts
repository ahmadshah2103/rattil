// Weighs every expected sound against what could have been said in its place, over all ways the recording can be cut into sounds
// (segmentation-free goodness of pronunciation, Cao et al. 2025), with one forward and one backward pass.
export const V = 35; type Posterior = { lp: Float32Array; T: number };
export interface Weigh { /** log ratio alternative : expected, for each symbol said instead */ sub: Float64Array; /** the same when nothing was said */ del: number }
export function weigh(post: Posterior, ids: number[], a: number, b: number, eps = 1e-4, reach = 30, spots?: { a: number; b: number }[]): Weigh[] {
  const N = ids.length, T = b - a, S = 2 * N + 1; const out: Weigh[] = [];
  const P = (t: number, v: number) => (1 - eps) * Math.exp(post.lp[(a + t) * V + v]) + eps / V;
  const A = new Float64Array(T * S), B = new Float64Array(T * S), c = new Float64Array(T);
  for (let t = 0; t < T; t++) {
    const bl = P(t, 0); let sum = 0; const o = t * S, q = o - S;
    if (!t) { A[0] = bl; A[1] = P(0, ids[0]); sum = A[0] + A[1]; }
    else {
      A[o] = A[q] * bl; sum = A[o];
      for (let i = 0; i < N; i++) {
        const s = 2 * i + 1;
        let x = A[q + s] + A[q + s + 1] + A[q + s - 1]; if (i && ids[i] !== ids[i - 1]) x += A[q + s - 2];
        if (x > 0) { x *= P(t, ids[i]); A[o + s] = x; sum += x; }
        const y = (A[q + s] + A[q + s + 1]) * bl; if (y > 0) { A[o + s + 1] = y; sum += y; }
      }
    }
    c[t] = sum || 1e-300; for (let s = 0; s < S; s++) A[o + s] /= c[t];
  }
  const e = (T - 1) * S, F = A[e + S - 1] + A[e + S - 2] || 1e-300; B[e + S - 1] = B[e + S - 2] = 1 / F;
  for (let t = T - 2; t >= 0; t--) {
    const o = t * S, q = o + S, bl = P(t + 1, 0), k = 1 / c[t + 1];
    for (let i = N - 1; i >= 0; i--) {
      const s = 2 * i + 1, me = P(t + 1, ids[i]) * B[q + s], blk = bl * B[q + s + 1], nx = i + 1 < N ? P(t + 1, ids[i + 1]) * B[q + s + 2] : 0;
      B[o + s] = (me + blk + (i + 1 < N && ids[i] !== ids[i + 1] ? nx : 0)) * k; B[o + s + 1] = (me + blk + nx) * k;
    }
    B[o] = (bl * B[q] + P(t + 1, ids[0]) * B[q + 1]) * k;
  }
  for (let i = 0; i < N; i++) {
    const s = 2 * i + 1, prev = i ? ids[i - 1] : -1, next = i + 1 < N ? ids[i + 1] : -1;
    const lo = Math.max(0, (spots ? spots[Math.max(0, i - 1)].a - a : 0) - reach), hi = i + 1 < N ? Math.min(T, (spots ? spots[i + 1].b - a : T) + reach) : T;
    const sub = new Float64Array(V).fill(-60);
    for (let v = 1; v < V; v++) {
      if (v === ids[i] || v === prev || v === next) continue;
      let x = 0, y = 0, r = 0;
      for (let t = lo; t < hi; t++) {
        const q = (t - 1) * S, k = 1 / c[t]; let inn = 0;
        if (t) { inn = A[q + s - 1]; if (i) inn += A[q + s - 2]; } else if (!i) inn = 1;
        const nx = (x + y + inn) * P(t, v) * k, ny = (x + y) * P(t, 0) * k; x = nx; y = ny;
        if (i + 1 < N) { if (t + 1 < T) r += ((x + y) * P(t + 1, next) * B[(t + 1) * S + s + 2]) / c[t + 1]; }
        else if (t === T - 1) r = (x + y) / F;
      }
      sub[v] = Math.log(Math.max(r, 1e-26));
    }
    let r = 0;
    if (i + 1 < N) for (let t = Math.max(0, lo - 1); t < hi && t + 1 < T; t++) { let inn = A[t * S + s - 1]; if (i && prev !== next) inn += A[t * S + s - 2]; r += (inn * P(t + 1, next) * B[(t + 1) * S + s + 2]) / c[t + 1]; }
    else { const q = e; r = (A[q + s - 1] + (i ? A[q + s - 2] : 0)) / F; }
    out.push({ sub, del: Math.log(Math.max(r, 1e-26)) });
  }
  return out;
}
