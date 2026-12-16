// Statistical tests and charts. The probability functions are written out here (incomplete gamma and beta, after
// Numerical Recipes) and checked against known values in the tests; no results are looked up from tables.
import { ToolError } from './define';

// ── Probability functions ──
const G = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = G[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += G[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
/** Regularised lower incomplete gamma P(a, x). */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  if (x < a + 1) {
    let sum = 1 / a, term = sum;
    for (let n = 1; n < 1000; n++) {
      term *= x / (a + n);
      sum += term;
      if (Math.abs(term) < Math.abs(sum) * 1e-16) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - lgamma(a));
  }
  let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return 1 - Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}
function betacf(a: number, b: number, x: number): number {
  const tiny = 1e-300;
  let c = 1, d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m < 1000; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return h;
}
/** Regularised incomplete beta I_x(a, b). */
export function betaI(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}
export const erf = (x: number) => (x >= 0 ? 1 : -1) * gammaP(0.5, x * x);
export const normCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));
export const tCdf = (t: number, df: number) => { const p = 0.5 * betaI(df / (df + t * t), df / 2, 0.5); return t > 0 ? 1 - p : p; };
/** Two-sided p-value for a t statistic. */
export const tP2 = (t: number, df: number) => betaI(df / (df + t * t), df / 2, 0.5);
export const chi2Sf = (x: number, k: number) => 1 - gammaP(k / 2, x / 2);
export const fSf = (f: number, d1: number, d2: number) => 1 - betaI((d1 * f) / (d1 * f + d2), d1 / 2, d2 / 2);
/** The t value with cumulative probability p (bisection on the exact CDF). */
export function tQuantile(p: number, df: number): number {
  let lo = -1e3, hi = 1e3;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; tCdf(mid, df) < p ? (lo = mid) : (hi = mid); }
  return (lo + hi) / 2;
}
export function normQuantile(p: number): number {
  let lo = -40, hi = 40;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; normCdf(mid) < p ? (lo = mid) : (hi = mid); }
  return (lo + hi) / 2;
}

// ── Descriptive ──
export const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
export const mean = (a: number[]) => sum(a) / a.length;
export const variance = (a: number[]) => { const m = mean(a); return sum(a.map((x) => (x - m) ** 2)) / (a.length - 1); };
export const sd = (a: number[]) => Math.sqrt(variance(a));
/** Percentile by linear interpolation between ranks (R type 7, the default in R, Excel's PERCENTILE.INC and NumPy). */
export function quantile(sorted: number[], p: number): number {
  const h = (sorted.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}
export function parseNumbers(s: string, what = 'numbers'): number[] {
  const toks = s.split(/[\s,;]+/).filter(Boolean);
  const out = toks.map(Number);
  const bad = toks.find((_, i) => !Number.isFinite(out[i]));
  if (bad !== undefined) throw new ToolError(`“${bad}” is not a number. Enter ${what} separated by spaces, commas or new lines.`);
  return out;
}
/** Groups from lines: "name: 1 2 3" or just "1 2 3" (named Group 1, Group 2…). */
export function parseGroups(s: string, min = 1): { name: string; v: number[] }[] {
  const lines = s.split('\n').map((l) => l.trim()).filter(Boolean);
  const g = lines.map((l, i) => { const m = /^([^:\d.+-][^:]*|\d[^:]*[A-Za-z][^:]*):\s*(.*)$/.exec(l); return { name: m ? m[1].trim() : `Group ${i + 1}`, v: parseNumbers(m ? m[2] : l, `the numbers for group ${i + 1}`) }; });
  if (g.length < min) throw new ToolError(`Enter at least ${min} group${min > 1 ? 's' : ''}, one per line.`);
  return g;
}
const need = (a: number[], n: number, what: string) => { if (a.length < n) throw new ToolError(`${what} needs at least ${n} values; you gave ${a.length}.`); };

export interface Result {
  title: string;
  rows: [string, string][];
  p: number;
  alpha: number;
  verdict: string;
}
const f = (x: number, d = 4) => (Number.isFinite(x) ? (Math.abs(x) < 1e-4 && x !== 0 ? x.toExponential(3) : String(+x.toFixed(d))) : '—');
const pfmt = (p: number) => (p < 0.0001 ? '< 0.0001' : p.toFixed(4));
const finish = (title: string, rows: [string, string][], p: number, alpha: number, what: string): Result => ({ title, rows: [...rows, ['p-value', pfmt(p)]], p, alpha, verdict: p < alpha ? `Significant at the ${alpha} level: ${what}` : `Not significant at the ${alpha} level: no clear evidence that ${what.charAt(0).toLowerCase() + what.slice(1)}` });

export function tOneSample(x: number[], mu: number, alpha: number): Result {
  need(x, 2, 'The t-test');
  const n = x.length, m = mean(x), s = sd(x), se = s / Math.sqrt(n), t = (m - mu) / se, df = n - 1, p = tP2(t, df), tc = tQuantile(1 - alpha / 2, df);
  return finish('One-sample t-test', [['n', String(n)], ['Mean', f(m)], ['Std. deviation', f(s)], ['Hypothesised mean', f(mu)], ['t', f(t)], ['df', String(df)], [`${(1 - alpha) * 100}% confidence interval`, `${f(m - tc * se)} to ${f(m + tc * se)}`], ['Cohen’s d', f((m - mu) / s)]], p, alpha, `the mean differs from ${mu}.`);
}
export function tTwoSample(x: number[], y: number[], pooled: boolean, alpha: number): Result {
  need(x, 2, 'Each group'); need(y, 2, 'Each group');
  const n1 = x.length, n2 = y.length, m1 = mean(x), m2 = mean(y), v1 = variance(x), v2 = variance(y);
  let se: number, df: number;
  if (pooled) { const sp2 = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2); se = Math.sqrt(sp2 * (1 / n1 + 1 / n2)); df = n1 + n2 - 2; }
  else { se = Math.sqrt(v1 / n1 + v2 / n2); df = (v1 / n1 + v2 / n2) ** 2 / ((v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1)); }
  const diff = m1 - m2, t = diff / se, p = tP2(t, df), tc = tQuantile(1 - alpha / 2, df);
  const spd = Math.sqrt(((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2));
  return finish(pooled ? 'Two-sample t-test (equal variances)' : 'Welch’s t-test (unequal variances)', [['n (group 1, group 2)', `${n1}, ${n2}`], ['Means', `${f(m1)}, ${f(m2)}`], ['Std. deviations', `${f(Math.sqrt(v1))}, ${f(Math.sqrt(v2))}`], ['Difference of means', f(diff)], ['t', f(t)], ['df', f(df, 2)], [`${(1 - alpha) * 100}% confidence interval of the difference`, `${f(diff - tc * se)} to ${f(diff + tc * se)}`], ['Cohen’s d', f(diff / spd)]], p, alpha, 'the two group means differ.');
}
export function tPaired(x: number[], y: number[], alpha: number): Result {
  if (x.length !== y.length) throw new ToolError(`A paired test needs the same number of values in both lists (you gave ${x.length} and ${y.length}).`);
  const d = x.map((v, i) => v - y[i]);
  const r = tOneSample(d, 0, alpha);
  return { ...r, title: 'Paired t-test', rows: r.rows.map(([k, v]) => [k === 'Mean' ? 'Mean difference' : k === 'Std. deviation' ? 'Std. deviation of differences' : k === 'Hypothesised mean' ? 'Hypothesised difference' : k, v] as [string, string]), verdict: r.verdict.replace('the mean differs from 0.', 'the two measurements differ on average.').replace('the mean differs from 0', 'the two measurements differ on average') };
}
export function anova(groups: { name: string; v: number[] }[], alpha: number): Result & { table: string[][] } {
  if (groups.length < 2) throw new ToolError('ANOVA compares at least two groups.');
  groups.forEach((g) => need(g.v, 2, `Group “${g.name}”`));
  const all = groups.flatMap((g) => g.v), N = all.length, k = groups.length, gm = mean(all);
  const ssb = sum(groups.map((g) => g.v.length * (mean(g.v) - gm) ** 2)), ssw = sum(groups.map((g) => sum(g.v.map((x) => (x - mean(g.v)) ** 2))));
  const dfb = k - 1, dfw = N - k, msb = ssb / dfb, msw = ssw / dfw, F = msb / msw, p = fSf(F, dfb, dfw);
  const r = finish('One-way ANOVA', [['Groups', String(k)], ['Observations', String(N)], ['Group means', groups.map((g) => `${g.name} ${f(mean(g.v))}`).join(', ')], ['F', f(F)], ['df (between, within)', `${dfb}, ${dfw}`], ['Effect size η²', f(ssb / (ssb + ssw))]], p, alpha, 'at least one group mean differs.');
  return { ...r, table: [['Source', 'SS', 'df', 'MS', 'F', 'p'], ['Between groups', f(ssb), String(dfb), f(msb), f(F), pfmt(p)], ['Within groups', f(ssw), String(dfw), f(msw), '', ''], ['Total', f(ssb + ssw), String(N - 1), '', '', '']] };
}
export function chiSquareFit(obs: number[], expected: number[] | null, alpha: number): Result {
  need(obs, 2, 'The test');
  if (obs.some((o) => o < 0)) throw new ToolError('Counts cannot be negative.');
  const n = sum(obs);
  let exp: number[];
  if (expected) {
    if (expected.length !== obs.length) throw new ToolError(`Give one expected value for each of the ${obs.length} observed counts.`);
    const scale = n / sum(expected);
    exp = expected.map((e) => e * scale);
  } else exp = obs.map(() => n / obs.length);
  const stat = sum(obs.map((o, i) => (o - exp[i]) ** 2 / exp[i])), df = obs.length - 1, p = chi2Sf(stat, df);
  const small = exp.filter((e) => e < 5).length;
  return finish('Chi-square goodness-of-fit', [['Categories', String(obs.length)], ['Total', f(n)], ['Expected', exp.map((e) => f(e, 2)).join(', ')], ['χ²', f(stat)], ['df', String(df)], ...(small ? [['Warning', `${small} expected count${small > 1 ? 's are' : ' is'} below 5, so the result is approximate.`] as [string, string]] : [])], p, alpha, 'the counts do not follow the expected proportions.');
}
export function chiSquareIndependence(table: number[][], yates: boolean, alpha: number): Result {
  if (table.length < 2 || table[0].length < 2) throw new ToolError('Enter a table with at least 2 rows and 2 columns of counts.');
  if (table.some((r) => r.length !== table[0].length)) throw new ToolError('Every row must have the same number of columns.');
  if (table.some((r) => r.some((c) => c < 0))) throw new ToolError('Counts cannot be negative.');
  const R = table.map(sum), C = table[0].map((_, j) => sum(table.map((r) => r[j]))), N = sum(R);
  if (R.some((x) => x === 0) || C.some((x) => x === 0)) throw new ToolError('A row or column with a total of zero cannot be tested. Remove it.');
  const use = yates && table.length === 2 && table[0].length === 2;
  let stat = 0, small = 0;
  table.forEach((r, i) => r.forEach((o, j) => { const e = (R[i] * C[j]) / N; if (e < 5) small++; stat += ((use ? Math.max(0, Math.abs(o - e) - 0.5) : Math.abs(o - e)) ** 2) / e; }));
  const df = (table.length - 1) * (table[0].length - 1), p = chi2Sf(stat, df), V = Math.sqrt(stat / (N * Math.min(table.length - 1, table[0].length - 1)));
  return finish(use ? 'Chi-square test of independence (Yates-corrected)' : 'Chi-square test of independence', [['Table', `${table.length} × ${table[0].length}`], ['Total', f(N)], ['χ²', f(stat)], ['df', String(df)], ['Cramér’s V', f(V)], ...(small ? [['Warning', `${small} expected count${small > 1 ? 's are' : ' is'} below 5; consider Fisher’s exact test.`] as [string, string]] : [])], p, alpha, 'the two variables are associated.');
}
export function ranks(a: number[]): number[] {
  const idx = a.map((v, i) => [v, i] as const).sort((x, y) => x[0] - y[0]), r = Array(a.length).fill(0);
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; }
  return r;
}
export function pearson(x: number[], y: number[]): number {
  const mx = mean(x), my = mean(y);
  const sxy = sum(x.map((v, i) => (v - mx) * (y[i] - my))), sxx = sum(x.map((v) => (v - mx) ** 2)), syy = sum(y.map((v) => (v - my) ** 2));
  if (sxx === 0 || syy === 0) throw new ToolError('One of the lists has no variation (all values equal), so a correlation cannot be computed.');
  return sxy / Math.sqrt(sxx * syy);
}
export function correlation(x: number[], y: number[], spearman: boolean, alpha: number): Result {
  if (x.length !== y.length) throw new ToolError(`The two lists must have the same length (you gave ${x.length} and ${y.length}).`);
  need(x, 3, 'A correlation test');
  const r = spearman ? pearson(ranks(x), ranks(y)) : pearson(x, y), n = x.length, df = n - 2;
  const t = r * Math.sqrt(df / Math.max(1e-300, 1 - r * r)), p = Math.abs(r) === 1 ? 0 : tP2(t, df);
  const rows: [string, string][] = [['n', String(n)], [spearman ? 'Spearman’s ρ' : 'Pearson’s r', f(r)], ['R²', f(r * r)], ['t', f(t)], ['df', String(df)]];
  if (!spearman && n > 3 && Math.abs(r) < 1) { const z = Math.atanh(r), se = 1 / Math.sqrt(n - 3), zc = normQuantile(1 - alpha / 2); rows.push([`${(1 - alpha) * 100}% confidence interval`, `${f(Math.tanh(z - zc * se))} to ${f(Math.tanh(z + zc * se))}`]); }
  const slope = pearson(x, y) * (sd(y) / sd(x)), icpt = mean(y) - slope * mean(x);
  if (!spearman) rows.push(['Regression line', `y = ${f(slope)}·x ${icpt < 0 ? '−' : '+'} ${f(Math.abs(icpt))}`]);
  return finish(spearman ? 'Spearman rank correlation' : 'Pearson correlation', rows, p, alpha, `there is a ${r > 0 ? 'positive' : 'negative'} relationship between the two lists.`);
}
export function mannWhitney(x: number[], y: number[], alpha: number): Result {
  need(x, 2, 'Each group'); need(y, 2, 'Each group');
  const n1 = x.length, n2 = y.length, N = n1 + n2, rk = ranks([...x, ...y]);
  const R1 = sum(rk.slice(0, n1)), U1 = R1 - (n1 * (n1 + 1)) / 2, U2 = n1 * n2 - U1, U = Math.min(U1, U2);
  const counts = new Map<number, number>();
  [...x, ...y].forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const tie = sum([...counts.values()].map((t) => t ** 3 - t));
  const sigma = Math.sqrt(((n1 * n2) / 12) * (N + 1 - tie / (N * (N - 1))));
  if (sigma === 0) throw new ToolError('All values are identical, so the groups cannot be compared.');
  const z = (Math.abs(U1 - (n1 * n2) / 2) - 0.5) / sigma, p = Math.min(1, 2 * (1 - normCdf(z)));
  return finish('Mann–Whitney U test (normal approximation)', [['n (group 1, group 2)', `${n1}, ${n2}`], ['Median (group 1, group 2)', `${f(quantile([...x].sort((a, b) => a - b), 0.5))}, ${f(quantile([...y].sort((a, b) => a - b), 0.5))}`], ['U', f(U)], ['z (continuity-corrected)', f(z)]], p, alpha, 'the two groups differ in their typical values.');
}
export function proportionZ(x1: number, n1: number, x2: number | null, n2: number | null, p0: number, alpha: number): Result {
  if (!(n1 > 0) || x1 < 0 || x1 > n1) throw new ToolError('Successes must be between 0 and the number of trials.');
  if (x2 === null) {
    const ph = x1 / n1, z = (ph - p0) / Math.sqrt((p0 * (1 - p0)) / n1), p = 2 * (1 - normCdf(Math.abs(z)));
    const zc = normQuantile(1 - alpha / 2), se = Math.sqrt((ph * (1 - ph)) / n1);
    return finish('One-proportion z-test', [['Sample proportion', f(ph)], ['Hypothesised proportion', f(p0)], ['z', f(z)], [`${(1 - alpha) * 100}% confidence interval (Wald)`, `${f(Math.max(0, ph - zc * se))} to ${f(Math.min(1, ph + zc * se))}`]], p, alpha, `the proportion differs from ${p0}.`);
  }
  if (!n2 || n2 <= 0 || x2 < 0 || x2 > n2) throw new ToolError('Successes in group 2 must be between 0 and its number of trials.');
  const p1 = x1 / n1, p2 = x2 / n2, pp = (x1 + x2) / (n1 + n2), se = Math.sqrt(pp * (1 - pp) * (1 / n1 + 1 / n2));
  if (se === 0) throw new ToolError('Both groups have the same all-or-nothing result, so the test cannot be computed.');
  const z = (p1 - p2) / se, p = 2 * (1 - normCdf(Math.abs(z)));
  return finish('Two-proportion z-test', [['Proportions', `${f(p1)}, ${f(p2)}`], ['Difference', f(p1 - p2)], ['Pooled proportion', f(pp)], ['z', f(z)]], p, alpha, 'the two proportions differ.');
}

// ── Charts ──
export function binCount(data: number[], rule: string): number {
  const n = data.length, s = [...data].sort((a, b) => a - b), range = s[n - 1] - s[0];
  if (!range) return 1;
  const iqr = quantile(s, 0.75) - quantile(s, 0.25);
  let w: number;
  switch (rule) {
    case 'sturges': return Math.ceil(Math.log2(n) + 1);
    case 'scott': w = (3.49 * sd(data)) / Math.cbrt(n); break;
    default: w = (2 * iqr) / Math.cbrt(n);
  }
  return w > 0 ? Math.max(1, Math.min(200, Math.ceil(range / w))) : Math.ceil(Math.log2(n) + 1);
}
export interface Hist {
  edges: number[];
  counts: number[];
}
export function histogram(data: number[], bins: number): Hist {
  need(data, 2, 'A histogram');
  const lo = Math.min(...data), hi = Math.max(...data), k = Math.max(1, Math.round(bins)), w = (hi - lo) / k || 1;
  const edges = Array.from({ length: k + 1 }, (_, i) => lo + i * w), counts = Array(k).fill(0);
  for (const x of data) counts[Math.min(k - 1, Math.floor((x - lo) / w))]++;
  return { edges, counts };
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const nice = (x: number) => (Math.abs(x) >= 1000 || (Math.abs(x) < 0.01 && x !== 0) ? x.toExponential(1) : String(+x.toFixed(2)));
export function histogramSvg(h: Hist, title: string, color: string): string {
  const W = 640, H = 360, L = 52, R = 16, T = 36, B = 44, max = Math.max(...h.counts), pw = W - L - R, ph = H - T - B, bw = pw / h.counts.length;
  const bars = h.counts.map((c, i) => `<rect x="${(L + i * bw + 1).toFixed(1)}" y="${(T + ph - (c / max) * ph).toFixed(1)}" width="${Math.max(0, bw - 2).toFixed(1)}" height="${((c / max) * ph).toFixed(1)}" fill="${color}"><title>${nice(h.edges[i])} to ${nice(h.edges[i + 1])}: ${c}</title></rect>`).join('');
  const yt = [0, 0.25, 0.5, 0.75, 1].map((q) => `<g><line x1="${L}" x2="${W - R}" y1="${T + ph - q * ph}" y2="${T + ph - q * ph}" stroke="#d4d9e0"/><text x="${L - 6}" y="${T + ph - q * ph + 4}" text-anchor="end" font-size="11" fill="#556">${Math.round(q * max)}</text></g>`).join('');
  const step = Math.max(1, Math.ceil(h.edges.length / 8)), xt = h.edges.map((e, i) => (i % step === 0 || i === h.edges.length - 1 ? `<text x="${(L + i * bw).toFixed(1)}" y="${H - B + 16}" text-anchor="middle" font-size="11" fill="#556">${nice(e)}</text>` : '')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="system-ui,sans-serif"><rect width="${W}" height="${H}" fill="#fff"/><text x="${W / 2}" y="22" text-anchor="middle" font-size="15" font-weight="600" fill="#223">${esc(title)}</text>${yt}${bars}<line x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}" stroke="#556"/>${xt}</svg>`;
}
export interface Box {
  name: string;
  n: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  lowWhisker: number;
  highWhisker: number;
  outliers: number[];
  mean: number;
}
export function boxStats(name: string, v: number[]): Box {
  need(v, 2, `Group “${name}”`);
  const s = [...v].sort((a, b) => a - b), q1 = quantile(s, 0.25), q3 = quantile(s, 0.75), iqr = q3 - q1, lo = q1 - 1.5 * iqr, hi = q3 + 1.5 * iqr;
  const inside = s.filter((x) => x >= lo && x <= hi);
  return { name, n: s.length, min: s[0], q1, median: quantile(s, 0.5), q3, max: s[s.length - 1], lowWhisker: inside[0], highWhisker: inside[inside.length - 1], outliers: s.filter((x) => x < lo || x > hi), mean: mean(s) };
}
export function boxplotSvg(boxes: Box[], title: string, colors: string[]): string {
  const W = Math.max(420, 120 + boxes.length * 110), H = 380, L = 56, T = 40, B = 48, R = 16, ph = H - T - B;
  let lo = Math.min(...boxes.map((b) => Math.min(b.lowWhisker, ...b.outliers))), hi = Math.max(...boxes.map((b) => Math.max(b.highWhisker, ...b.outliers)));
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const y = (v: number) => T + ph - ((v - lo) / (hi - lo)) * ph, slot = (W - L - R) / boxes.length;
  const ticks = Array.from({ length: 6 }, (_, i) => lo + ((hi - lo) * i) / 5).map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#e1e5ea"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end" font-size="11" fill="#556">${nice(t)}</text>`).join('');
  const body = boxes.map((b, i) => { const cx = L + slot * (i + 0.5), w = Math.min(60, slot * 0.5), c = colors[i % colors.length]; return `<g><line x1="${cx}" x2="${cx}" y1="${y(b.lowWhisker)}" y2="${y(b.q1)}" stroke="#334"/><line x1="${cx}" x2="${cx}" y1="${y(b.q3)}" y2="${y(b.highWhisker)}" stroke="#334"/><line x1="${cx - w / 4}" x2="${cx + w / 4}" y1="${y(b.lowWhisker)}" y2="${y(b.lowWhisker)}" stroke="#334"/><line x1="${cx - w / 4}" x2="${cx + w / 4}" y1="${y(b.highWhisker)}" y2="${y(b.highWhisker)}" stroke="#334"/><rect x="${cx - w / 2}" y="${y(b.q3)}" width="${w}" height="${Math.max(1, y(b.q1) - y(b.q3))}" fill="${c}" fill-opacity=".55" stroke="#334"/><line x1="${cx - w / 2}" x2="${cx + w / 2}" y1="${y(b.median)}" y2="${y(b.median)}" stroke="#112" stroke-width="2.5"/><circle cx="${cx}" cy="${y(b.mean)}" r="3.5" fill="#fff" stroke="#112"/>${b.outliers.map((o) => `<circle cx="${cx}" cy="${y(o)}" r="3" fill="none" stroke="#c0392b"/>`).join('')}<text x="${cx}" y="${H - B + 18}" text-anchor="middle" font-size="12" fill="#223">${esc(b.name)}</text><text x="${cx}" y="${H - B + 33}" text-anchor="middle" font-size="10" fill="#778">n=${b.n}</text></g>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="system-ui,sans-serif"><rect width="${W}" height="${H}" fill="#fff"/><text x="${W / 2}" y="22" text-anchor="middle" font-size="15" font-weight="600" fill="#223">${esc(title)}</text>${ticks}${body}</svg>`;
}
export function stemLeaf(data: number[], decimals = 0): string {
  need(data, 2, 'A stem-and-leaf plot');
  const scale = 10 ** decimals, vals = data.map((x) => Math.round(x * scale)).sort((a, b) => a - b), m = new Map<number, number[]>();
  for (const v of vals) { const stem = Math.trunc(v / 10), leaf = Math.abs(v % 10); (m.get(stem) ?? m.set(stem, []).get(stem)!).push(leaf); }
  const lo = Math.trunc(vals[0] / 10), hi = Math.trunc(vals[vals.length - 1] / 10), w = String(Math.max(Math.abs(lo), Math.abs(hi))).length + (lo < 0 ? 1 : 0), out: string[] = [];
  for (let s = lo; s <= hi; s++) out.push(`${String(s).padStart(w)} | ${(m.get(s) ?? []).join(' ')}`);
  return `${out.join('\n')}\n\nKey: ${(vals[0] < 0 ? '-' : '') + '1 | 2'} means ${decimals ? (1.2).toFixed(1).replace('1.2', '1.2') : '12'}`;
}
