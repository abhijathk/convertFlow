// Radix-2 complex FFT and a few special functions used by the wave, signal and quantum simulations.
export function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length; if (n & (n - 1)) throw new Error('FFT length must be a power of two');
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = ((inverse ? 2 : -2) * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = i + k + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
/** Magnitude spectrum (single-sided) of a real signal, zero padded to a power of two. */
export function spectrum(x: number[], window: 'hann' | 'none' = 'hann'): { f: number[]; mag: number[] } {
  let n = 1; while (n < x.length) n <<= 1; const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < x.length; i++) re[i] = x[i] * (window === 'hann' ? 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (x.length - 1)) : 1);
  fft(re, im); const mag: number[] = [], f: number[] = []; for (let i = 0; i <= n / 2; i++) { mag.push((2 * Math.hypot(re[i], im[i])) / x.length * (window === 'hann' ? 2 : 1)); f.push(i / n); } return { f, mag };
}
/** Bessel function of the first kind J_n(x) (series for small x, asymptotic/recurrence otherwise). */
export function besselJ(n: number, x: number): number {
  if (x === 0) return n === 0 ? 1 : 0; const ax = Math.abs(x);
  if (ax < 12 + n) { let term = Math.pow(ax / 2, n), fact = 1; for (let i = 2; i <= n; i++) fact *= i; term /= fact; let sum = term; for (let k = 1; k < 120; k++) { term *= -((ax / 2) ** 2) / (k * (k + n)); sum += term; if (Math.abs(term) < 1e-18 * Math.abs(sum)) break; } return (x < 0 && n % 2 ? -1 : 1) * sum; }
  const mu = 4 * n * n, chi = ax - (n / 2 + 0.25) * Math.PI; let P = 1, Q = 0, t = 1; for (let k = 1; k < 30; k++) { t *= (mu - (2 * k - 1) ** 2) / (k * 8 * ax); if (k % 2) { Q += (k % 4 === 1 ? 1 : -1) * t; } else { P += (k % 4 === 2 ? -1 : 1) * t; } } return (x < 0 && n % 2 ? -1 : 1) * Math.sqrt(2 / (Math.PI * ax)) * (P * Math.cos(chi) - Q * Math.sin(chi));
}
/** The m-th positive zero of J_n, found by scanning and bisection. */
export function besselZero(n: number, m: number): number { let x = 0.5, count = 0, prev = besselJ(n, x); for (; x < 80; x += 0.01) { const cur = besselJ(n, x + 0.01); if (prev * cur < 0) { count++; if (count === m) { let lo = x, hi = x + 0.01; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; besselJ(n, lo) * besselJ(n, mid) <= 0 ? (hi = mid) : (lo = mid); } return (lo + hi) / 2; } } prev = cur; } return NaN; }
/** Error function (Abramowitz–Stegun 7.1.26 refined with a series for small x). */
export function erf(x: number): number { const s = Math.sign(x); x = Math.abs(x); if (x < 2.5) { let sum = x, term = x; for (let n = 1; n < 80; n++) { term *= (-x * x) / n; sum += term / (2 * n + 1); if (Math.abs(term) < 1e-17) break; } return (s * 2 * sum) / Math.sqrt(Math.PI); } const t = 1 / (1 + 0.3275911 * x), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }
export const sinc = (x: number) => (x === 0 ? 1 : Math.sin(x) / x);
