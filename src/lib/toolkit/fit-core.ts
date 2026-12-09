// Data parsing and least-squares curve fitting for the plot tool.
export interface Pt { x: number; y: number }
export type FitKind = 'linear' | 'poly2' | 'poly3' | 'poly4' | 'exp' | 'power' | 'log' | 'inverse';
export interface Fit { kind: FitKind; coef: number[]; r2: number; rmse: number; eq: string; f: (x: number) => number; note?: string }
export const FIT_NAMES: Record<FitKind, string> = { linear: 'Linear  y = a + bx', poly2: 'Quadratic', poly3: 'Cubic', poly4: 'Quartic', exp: 'Exponential  y = a·e^(bx)', power: 'Power  y = a·x^b', log: 'Logarithmic  y = a + b·ln x', inverse: 'Inverse  y = a + b/x' };
export function parseData(text: string): Pt[] {
  const pts: Pt[] = []; let auto = 0;
  for (const line of text.split('\n')) { const t = line.trim(); if (!t || t.startsWith('#')) continue; const p = t.split(/[\s,;\t]+/).map(Number); if (p.some(Number.isNaN)) { if (pts.length === 0) continue; throw new Error(`Could not read “${t}” as numbers.`); } if (p.length === 1) pts.push({ x: ++auto, y: p[0] }); else pts.push({ x: p[0], y: p[1] }); }
  return pts;
}
function solve(A: number[][], b: number[]): number[] {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-14) throw new Error('These points cannot be fitted by this curve (not enough distinct values).'); [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
  return M.map((r, i) => r[n] / r[i]);
}
function polyFit(pts: Pt[], deg: number): number[] {
  if (pts.length <= deg) throw new Error(`Need at least ${deg + 1} points for this fit.`); const xm = pts.reduce((s, p) => s + p.x, 0) / pts.length, sc = Math.max(...pts.map(p => Math.abs(p.x - xm))) || 1;
  const A = Array.from({ length: deg + 1 }, (_, i) => Array.from({ length: deg + 1 }, (_, j) => pts.reduce((s, p) => s + ((p.x - xm) / sc) ** (i + j), 0))), b = Array.from({ length: deg + 1 }, (_, i) => pts.reduce((s, p) => s + p.y * ((p.x - xm) / sc) ** i, 0)), c = solve(A, b);
  // expand the scaled polynomial back to powers of x
  let out = Array(deg + 1).fill(0); for (let k = 0; k <= deg; k++) { let term = [1]; for (let j = 0; j < k; j++) { const nx = Array(term.length + 1).fill(0); term.forEach((v, i) => { nx[i] += (v * -xm) / sc; nx[i + 1] += v / sc; }); term = nx; } term.forEach((v, i) => { out[i] += c[k] * v; }); } return out;
}
const sup = (n: number) => String(n).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]), g = (v: number) => { const a = Math.abs(v); return a !== 0 && (a >= 1e5 || a < 1e-3) ? v.toExponential(4) : String(+v.toPrecision(5)); };
export function fit(pts: Pt[], kind: FitKind): Fit {
  if (pts.length < 2) throw new Error('Enter at least two points.'); let coef: number[], f: (x: number) => number, eq: string, note: string | undefined;
  const lin = (xs: number[], ys: number[]) => { const n = xs.length, sx = xs.reduce((a, b) => a + b, 0), sy = ys.reduce((a, b) => a + b, 0), sxx = xs.reduce((a, b) => a + b * b, 0), sxy = xs.reduce((a, b, i) => a + b * ys[i], 0), d = n * sxx - sx * sx; if (Math.abs(d) < 1e-14) throw new Error('All x values are the same — a curve cannot be fitted.'); const b = (n * sxy - sx * sy) / d; return [(sy - b * sx) / n, b]; };
  switch (kind) {
    case 'linear': coef = lin(pts.map(p => p.x), pts.map(p => p.y)); f = x => coef[0] + coef[1] * x; eq = `y = ${g(coef[0])} ${coef[1] < 0 ? '−' : '+'} ${g(Math.abs(coef[1]))}x`; break;
    case 'poly2': case 'poly3': case 'poly4': { const d = +kind.slice(4); coef = polyFit(pts, d); f = x => coef.reduce((s, c, i) => s + c * x ** i, 0); eq = 'y = ' + coef.map((c, i) => `${i ? (c < 0 ? ' − ' : ' + ') : c < 0 ? '−' : ''}${g(Math.abs(c))}${i ? 'x' + (i > 1 ? sup(i) : '') : ''}`).join(''); break; }
    case 'exp': { if (pts.some(p => p.y <= 0)) throw new Error('Exponential fit needs every y value to be positive.'); const [a, b] = lin(pts.map(p => p.x), pts.map(p => Math.log(p.y))); coef = [Math.exp(a), b]; f = x => coef[0] * Math.exp(coef[1] * x); eq = `y = ${g(coef[0])}·e^(${g(coef[1])}x)`; note = `Doubling/half time ${g(Math.log(2) / Math.abs(b))} x-units; rate constant b = ${g(b)}.`; break; }
    case 'power': { if (pts.some(p => p.x <= 0 || p.y <= 0)) throw new Error('Power fit needs every x and y to be positive.'); const [a, b] = lin(pts.map(p => Math.log(p.x)), pts.map(p => Math.log(p.y))); coef = [Math.exp(a), b]; f = x => coef[0] * x ** coef[1]; eq = `y = ${g(coef[0])}·x^${g(coef[1])}`; break; }
    case 'log': { if (pts.some(p => p.x <= 0)) throw new Error('Logarithmic fit needs every x to be positive.'); coef = lin(pts.map(p => Math.log(p.x)), pts.map(p => p.y)); f = x => coef[0] + coef[1] * Math.log(x); eq = `y = ${g(coef[0])} ${coef[1] < 0 ? '−' : '+'} ${g(Math.abs(coef[1]))}·ln x`; break; }
    case 'inverse': { if (pts.some(p => p.x === 0)) throw new Error('Inverse fit cannot use x = 0.'); coef = lin(pts.map(p => 1 / p.x), pts.map(p => p.y)); f = x => coef[0] + coef[1] / x; eq = `y = ${g(coef[0])} ${coef[1] < 0 ? '−' : '+'} ${g(Math.abs(coef[1]))}/x`; break; }
  }
  const my = pts.reduce((s, p) => s + p.y, 0) / pts.length, ssRes = pts.reduce((s, p) => s + (p.y - f(p.x)) ** 2, 0), ssTot = pts.reduce((s, p) => s + (p.y - my) ** 2, 0);
  return { kind, coef, r2: ssTot === 0 ? 1 : 1 - ssRes / ssTot, rmse: Math.sqrt(ssRes / pts.length), eq, f, note };
}
export function bestFit(pts: Pt[]): Fit { const out: Fit[] = []; for (const k of Object.keys(FIT_NAMES) as FitKind[]) { try { const f = fit(pts, k); const n = pts.length, p = k.startsWith('poly') ? +k.slice(4) + 1 : 2, adj = n - p - 1 > 0 ? 1 - ((1 - f.r2) * (n - 1)) / (n - p - 1) : -1; if (Number.isFinite(adj)) out.push({ ...f, note: `adj:${adj}` }); } catch { /* not applicable */ } } if (!out.length) throw new Error('No curve could be fitted.'); out.sort((a, b) => Number(b.note!.slice(4)) - Number(a.note!.slice(4))); const best = out[0]; return { ...best, note: fit(pts, best.kind).note }; }
/** Slope and intercept with standard errors, for linear calibration curves. */
export function linearStats(pts: Pt[]) {
  const f = fit(pts, 'linear'), n = pts.length, mx = pts.reduce((s, p) => s + p.x, 0) / n, sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0), se = n > 2 ? Math.sqrt(pts.reduce((s, p) => s + (p.y - f.f(p.x)) ** 2, 0) / (n - 2)) : NaN;
  return { slope: f.coef[1], intercept: f.coef[0], r2: f.r2, seSlope: se / Math.sqrt(sxx), seIntercept: se * Math.sqrt(1 / n + (mx * mx) / sxx), xAt: (y: number) => (y - f.coef[0]) / f.coef[1] };
}
