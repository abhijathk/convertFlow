// Tiny dense linear algebra for control and least-squares simulations.
export type Mat = number[][];
export const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
export const mul = (a: Mat, b: Mat): Mat => a.map(r => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));
export const add = (a: Mat, b: Mat): Mat => a.map((r, i) => r.map((v, j) => v + b[i][j]));
export const sub = (a: Mat, b: Mat): Mat => a.map((r, i) => r.map((v, j) => v - b[i][j]));
export const scale = (a: Mat, k: number): Mat => a.map(r => r.map(v => v * k));
export const T = (a: Mat): Mat => a[0].map((_, j) => a.map(r => r[j]));
export function inv(a: Mat): Mat {
  const n = a.length, m = a.map((r, i) => [...r, ...eye(n)[i]]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r; if (Math.abs(m[p][c]) < 1e-14) throw new Error('Matrix is singular'); [m[c], m[p]] = [m[p], m[c]]; const d = m[c][c]; for (let j = 0; j < 2 * n; j++) m[c][j] /= d; for (let r = 0; r < n; r++) if (r !== c) { const f = m[r][c]; for (let j = 0; j < 2 * n; j++) m[r][j] -= f * m[c][j]; } }
  return m.map(r => r.slice(n));
}
export function solve(a: Mat, b: number[]): number[] { const x = mul(inv(a), b.map(v => [v])); return x.map(r => r[0]); }
/** Matrix exponential of A·dt by scaling and squaring of a Taylor series. */
export function expm(A: Mat, dt: number): Mat { const n = A.length; let k = 0, norm = Math.max(...A.map(r => r.reduce((s, v) => s + Math.abs(v), 0))) * dt; while (norm > 0.5) { norm /= 2; k++; } const X = scale(A, dt / 2 ** k); let term = eye(n), out = eye(n); for (let i = 1; i < 14; i++) { term = scale(mul(term, X), 1 / i); out = add(out, term); } for (let i = 0; i < k; i++) out = mul(out, out); return out; }
/**
 * Discrete-time LQR gain for dx = A x + B u sampled every dt, using the structure-preserving doubling algorithm
 * (quadratically convergent, no long Riccati iteration needed).
 */
export function lqr(A: Mat, B: Mat, Q: Mat, R: Mat, dt = 0.01): Mat {
  const n = A.length, Ad = expm(A, dt); // exact discretisation of the input matrix via the augmented exponential
  const m = B[0].length, aug: Mat = Array.from({ length: n + m }, (_, i) => Array.from({ length: n + m }, (_, j) => (i < n && j < n ? A[i][j] : i < n && j >= n ? B[i][j - n] : 0))), E = expm(aug, dt), Bd = Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => E[i][n + j]));
  const Ri = inv(R); let Ak = Ad, Gk = mul(mul(Bd, Ri), T(Bd)), Hk = Q;
  for (let i = 0; i < 60; i++) { const W = inv(add(eye(n), mul(Gk, Hk))), AW = mul(Ak, W), An = mul(AW, Ak), Gn = add(Gk, mul(mul(AW, Gk), T(Ak))), Hn = add(Hk, mul(mul(T(Ak), Hk), mul(W, Ak))); let d = 0; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) d = Math.max(d, Math.abs(Hn[r][c] - Hk[r][c])); Ak = An; Gk = Gn; Hk = Hn; if (d < 1e-12 * (1 + Math.max(...Hn.map(r => Math.max(...r.map(Math.abs)))))) break; }
  const P = Hk, BtP = mul(T(Bd), P); return mul(inv(add(R, mul(BtP, Bd))), mul(BtP, Ad));
}
