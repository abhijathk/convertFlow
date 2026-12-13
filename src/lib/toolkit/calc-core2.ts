// Maths for statistics/probability, matrices, number formatting, fitness and construction calculators.
// Pure functions — unit-tested.

// ── Distributions ────────────────────────────────────────────────────────
/** erf with |error| < 1.2e-7 (Numerical Recipes erfc). */
export function erf(x: number): number { const z = Math.abs(x), t = 1 / (1 + 0.5 * z); const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? 1 - r : r - 1; }
/** Standard normal CDF to double precision (Hart 1968 as given by West 2005). */
export function normCdf(x: number): number {
  const a = Math.abs(x); let c: number;
  if (a > 37) c = 0;
  else { const e = Math.exp((-a * a) / 2);
    if (a < 7.07106781186547) { let b = 3.52624965998911e-2 * a + 0.700383064443688; b = b * a + 6.37396220353165; b = b * a + 33.912866078383; b = b * a + 112.079291497871; b = b * a + 221.213596169931; b = b * a + 220.206867912376; c = e * b; b = 8.83883476483184e-2 * a + 1.75566716318264; b = b * a + 16.064177579207; b = b * a + 86.7807322029461; b = b * a + 296.564248779674; b = b * a + 637.333633378831; b = b * a + 793.826512519948; b = b * a + 440.413735824752; c /= b; }
    else { let b = a + 0.65; b = a + 4 / b; b = a + 3 / b; b = a + 2 / b; b = a + 1 / b; c = e / b / 2.506628274631; } }
  return x > 0 ? 1 - c : c;
}
/** Inverse standard normal CDF (Acklam, refined with one Halley step; ~1e-15). */
export function normInv(p: number): number {
  if (!(p > 0 && p < 1)) throw new Error('Probability must be between 0 and 1.');
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425; let x: number;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else { const q = p - 0.5, r = q * q; x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  const e = normCdf(x) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2); return x - u / (1 + (x * u) / 2);
}
function lgamma(x: number): number { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x; const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5); let s = 1.000000000190015; for (const c of g) s += c / ++y; return -t + Math.log((2.5066282746310005 * s) / x); }
/** Regularised incomplete beta I_x(a, b) via Lentz's continued fraction. */
export function ibeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  const cf = (x2: number, a2: number, b2: number) => { let c = 1, d = 1 - ((a2 + b2) * x2) / (a2 + 1); if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d; for (let m = 1; m <= 300; m++) { const m2 = 2 * m; let aa = (m * (b2 - m) * x2) / ((a2 + m2 - 1) * (a2 + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c; aa = (-(a2 + m) * (a2 + b2 + m) * x2) / ((a2 + m2) * (a2 + m2 + 1)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-14) break; } return h; };
  return x < (a + 1) / (a + b + 2) ? (bt * cf(x, a, b)) / a : 1 - (bt * cf(1 - x, b, a)) / b;
}
export const tCdf = (t: number, df: number) => { const x = df / (df + t * t), p = 0.5 * ibeta(x, df / 2, 0.5); return t >= 0 ? 1 - p : p; };
export function tInv(p: number, df: number): number { let lo = -1e3, hi = 1e3; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (tCdf(mid, df) < p) lo = mid; else hi = mid; } return (lo + hi) / 2; }
export function choose(n: number, k: number): number { if (k < 0 || k > n) return 0; k = Math.min(k, n - k); let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; }
export const binomPmf = (n: number, k: number, p: number) => choose(n, k) * p ** k * (1 - p) ** (n - k);
export const poissonPmf = (k: number, l: number) => Math.exp(-l + k * Math.log(l) - lgamma(k + 1));

// ── Matrices ─────────────────────────────────────────────────────────────
export type M = number[][];
export function parseMatrix(s: string): M {
  const rows = s.trim().split(/\r?\n|;/).map(r => r.trim()).filter(Boolean).map(r => r.replace(/[[\]]/g, '').split(/[\s,]+/).filter(Boolean).map(x => { const v = Number(x.includes('/') ? Number(x.split('/')[0]) / Number(x.split('/')[1]) : x); if (!Number.isFinite(v)) throw new Error(`“${x}” is not a number.`); return v; }));
  if (!rows.length) throw new Error('Enter a matrix, one row per line.'); if (rows.some(r => r.length !== rows[0].length)) throw new Error('Every row needs the same number of entries.'); return rows;
}
export const transpose = (a: M): M => a[0].map((_, j) => a.map(r => r[j]));
export function mmul(a: M, b: M): M { if (a[0].length !== b.length) throw new Error(`Cannot multiply ${a.length}×${a[0].length} by ${b.length}×${b[0].length}: inner sizes differ.`); return a.map(r => b[0].map((_, j) => r.reduce((s, x, k) => s + x * b[k][j], 0))); }
export function madd(a: M, b: M, sign = 1): M { if (a.length !== b.length || a[0].length !== b[0].length) throw new Error('Both matrices must be the same size.'); return a.map((r, i) => r.map((x, j) => x + sign * b[i][j])); }
/** Row-reduce with partial pivoting; returns the reduced matrix, rank, determinant and pivot columns. */
export function rref(a: M): { r: M; rank: number; det: number; pivots: number[] } {
  const m = a.map(r => [...r]), rows = m.length, cols = m[0].length; let det = 1, row = 0; const pivots: number[] = [];
  for (let c = 0; c < cols && row < rows; c++) {
    let best = row; for (let i = row + 1; i < rows; i++) if (Math.abs(m[i][c]) > Math.abs(m[best][c])) best = i;
    if (Math.abs(m[best][c]) < 1e-12) { det = 0; continue; }
    if (best !== row) { [m[best], m[row]] = [m[row], m[best]]; det = -det; }
    const pv = m[row][c]; det *= pv; m[row] = m[row].map(x => x / pv);
    for (let i = 0; i < rows; i++) if (i !== row && m[i][c]) { const f = m[i][c]; m[i] = m[i].map((x, j) => x - f * m[row][j]); }
    pivots.push(c); row++;
  }
  if (rows !== cols || pivots.length < rows) det = 0;
  return { r: m.map(r => r.map(x => (Math.abs(x) < 1e-12 ? 0 : x))), rank: pivots.length, det, pivots };
}
export function inverse(a: M): M { const n = a.length; if (n !== a[0].length) throw new Error('Only square matrices have an inverse.'); const aug = a.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => +(i === j))]); const { r, rank } = rref(aug); if (rank < n || r.slice(0, n).some((row, i) => Math.abs(row[i] - 1) > 1e-9)) throw new Error('The matrix is singular (determinant 0), so it has no inverse.'); return r.map(row => row.slice(n)); }
export function solveLinear(a: M, b: number[]): number[] { const { r, rank } = rref(a.map((row, i) => [...row, b[i]])); const n = a[0].length; if (r.slice(rank).some(row => Math.abs(row[n]) > 1e-9)) throw new Error('The system has no solution (it is inconsistent).'); if (rank < n) throw new Error('The system has infinitely many solutions.'); return r.slice(0, n).map(row => row[n]); }
/** Real eigenvalues by shifted QR iteration (symmetric or well-behaved matrices). Returns null if they appear complex. */
export function eigen(a: M): number[] | null {
  let m = a.map(r => [...r]); const n = m.length; if (n !== m[0].length) throw new Error('Eigenvalues need a square matrix.');
  if (n === 2) { const tr = m[0][0] + m[1][1], det = m[0][0] * m[1][1] - m[0][1] * m[1][0], disc = tr * tr - 4 * det; if (disc < -1e-12) return null; const s = Math.sqrt(Math.max(0, disc)); return [(tr + s) / 2, (tr - s) / 2]; }
  for (let it = 0; it < 500; it++) {
    const mu = m[n - 1][n - 1]; const sh = m.map((r, i) => r.map((x, j) => x - (i === j ? mu : 0)));
    // Gram–Schmidt QR
    const Q: M = Array.from({ length: n }, () => Array(n).fill(0)), R: M = Array.from({ length: n }, () => Array(n).fill(0));
    for (let j = 0; j < n; j++) { const v = sh.map(r => r[j]); for (let k = 0; k < j; k++) { const d = sh.reduce((s, r, i) => s + Q[i][k] * r[j], 0); R[k][j] = d; for (let i = 0; i < n; i++) v[i] -= d * Q[i][k]; } const nr = Math.hypot(...v); R[j][j] = nr; for (let i = 0; i < n; i++) Q[i][j] = nr ? v[i] / nr : 0; }
    m = mmul(R, Q).map((r, i) => r.map((x, j) => x + (i === j ? mu : 0)));
    if (m.every((r, i) => r.every((x, j) => j >= i || Math.abs(x) < 1e-10))) break;
  }
  if (m.some((r, i) => i > 0 && Math.abs(r[i - 1]) > 1e-6)) return null;
  return m.map((r, i) => r[i]).sort((x, y) => y - x);
}

// ── Number formatting & rounding ─────────────────────────────────────────
export function sigFigs(str: string): number {
  let s = str.trim().replace(/^[+-]/, '').toLowerCase(); const e = s.indexOf('e'); if (e >= 0) s = s.slice(0, e);
  if (!/^\d*\.?\d*$/.test(s) || !/\d/.test(s)) throw new Error('Enter a plain number such as 0.004560 or 1.20e5.');
  if (s.includes('.')) { const d = s.replace('.', '').replace(/^0+/, ''); return d.length || 1; }
  const t = s.replace(/^0+/, ''); return t.replace(/0+$/, '').length || 1; // trailing zeros without a decimal point are ambiguous: not counted
}
export function roundMode(x: number, decimals: number, mode: 'half-up' | 'half-even' | 'half-down' | 'up' | 'down' | 'ceil' | 'floor'): number {
  const f = 10 ** decimals, y = x * f, eps = 1e-9 * Math.max(1, Math.abs(y)), fl = Math.floor(y), frac = y - fl;
  let r: number;
  switch (mode) {
    case 'half-up': r = Math.abs(frac - 0.5) < eps ? (y >= 0 ? fl + 1 : fl) : Math.round(y); if (y < 0 && Math.abs(frac - 0.5) < eps) r = fl; break;
    case 'half-down': r = Math.abs(frac - 0.5) < eps ? (y >= 0 ? fl : fl + 1) : Math.round(y); break;
    case 'half-even': r = Math.abs(frac - 0.5) < eps ? (fl % 2 === 0 ? fl : fl + 1) : Math.round(y); break;
    case 'up': r = y >= 0 ? Math.ceil(y - eps) : Math.floor(y + eps); break; case 'down': r = Math.trunc(y + (y >= 0 ? eps : -eps)); break;
    case 'ceil': r = Math.ceil(y - eps); break; case 'floor': r = Math.floor(y + eps); break;
  }
  return r / f;
}
export function engineering(x: number, digits = 4): { mant: number; exp: number; prefix: string } {
  if (x === 0) return { mant: 0, exp: 0, prefix: '' };
  let e = Math.floor(Math.log10(Math.abs(x)) / 3) * 3; let m = +(x / 10 ** e).toPrecision(digits); if (Math.abs(m) >= 1000) { m /= 1000; e += 3; }
  const P: Record<number, string> = { 24: 'Y', 21: 'Z', 18: 'E', 15: 'P', 12: 'T', 9: 'G', 6: 'M', 3: 'k', 0: '', [-3]: 'm', [-6]: 'µ', [-9]: 'n', [-12]: 'p', [-15]: 'f', [-18]: 'a', [-21]: 'z', [-24]: 'y' };
  return { mant: m, exp: e, prefix: P[e] ?? '' };
}

// ── Fitness ──────────────────────────────────────────────────────────────
export const ONE_RM: [string, (w: number, r: number) => number][] = [['Epley', (w, r) => (r === 1 ? w : w * (1 + r / 30))], ['Brzycki', (w, r) => (w * 36) / (37 - r)], ['Lombardi', (w, r) => w * r ** 0.1], ["O'Conner", (w, r) => w * (1 + r / 40)], ['Lander', (w, r) => (100 * w) / (101.3 - 2.67123 * r)], ['Mayhew', (w, r) => (100 * w) / (52.2 + 41.9 * Math.exp(-0.055 * r))], ['Wathan', (w, r) => (100 * w) / (48.8 + 53.8 * Math.exp(-0.075 * r))]];
export const lbm = { boer: (m: boolean, kg: number, cm: number) => (m ? 0.407 * kg + 0.267 * cm - 19.2 : 0.252 * kg + 0.473 * cm - 48.3), james: (m: boolean, kg: number, cm: number) => (m ? 1.1 * kg - 128 * (kg / cm) ** 2 : 1.07 * kg - 148 * (kg / cm) ** 2), hume: (m: boolean, kg: number, cm: number) => (m ? 0.3281 * kg + 0.33929 * cm - 29.5336 : 0.29569 * kg + 0.41813 * cm - 43.2933) };

// ── Construction ─────────────────────────────────────────────────────────
export const BAG_YIELD_FT3: Record<string, number> = { '80lb': 0.6, '60lb': 0.45, '50lb': 0.375, '40lb': 0.3, '25kg': 0.0125 / 0.028316846592, '20kg': 0.01 / 0.028316846592 };
/** Stairs: riser count, actual riser and tread, run, stringer length and angle. */
export function stairs(totalRise: number, maxRiser: number, tread: number) {
  const n = Math.ceil(totalRise / maxRiser - 1e-9), riser = totalRise / n, treads = n - 1, run = treads * tread;
  return { risers: n, riser, treads, run, stringer: Math.hypot(totalRise, run + tread * 0), angle: (Math.atan2(riser, tread) * 180) / Math.PI };
}
/** 1D cut-list optimisation: first-fit decreasing with saw kerf. Returns the boards and the cuts on each. */
export function cutList(stock: number, kerf: number, pieces: { len: number; qty: number; label: string }[]): { boards: { cuts: { len: number; label: string }[]; waste: number }[] } {
  const all = pieces.flatMap(p => Array.from({ length: p.qty }, () => ({ len: p.len, label: p.label }))).sort((a, b) => b.len - a.len);
  if (all.some(p => p.len > stock)) throw new Error(`A ${Math.max(...all.map(p => p.len))} piece is longer than the stock length.`);
  const boards: { cuts: { len: number; label: string }[]; used: number }[] = [];
  for (const p of all) { const b = boards.find(x => x.used + (x.cuts.length ? kerf : 0) + p.len <= stock + 1e-9); if (b) { b.used += (b.cuts.length ? kerf : 0) + p.len; b.cuts.push(p); } else boards.push({ cuts: [p], used: p.len }); }
  return { boards: boards.map(b => ({ cuts: b.cuts, waste: stock - b.used })) };
}
