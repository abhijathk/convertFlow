import { describe, expect, it } from 'vitest';
import { anova, betaI, binCount, boxStats, boxplotSvg, chi2Sf, chiSquareFit, chiSquareIndependence, correlation, fSf, gammaP, histogram, histogramSvg, lgamma, mannWhitney, normCdf, normQuantile, parseGroups, parseNumbers, pearson, proportionZ, quantile, ranks, stemLeaf, tCdf, tOneSample, tPaired, tQuantile, tTwoSample } from '../lib/toolkit/more-stats';

describe('probability functions', () => {
  it('match known values', () => {
    expect(lgamma(5)).toBeCloseTo(Math.log(24), 10);
    expect(lgamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 10);
    expect(normCdf(0)).toBeCloseTo(0.5, 12);
    expect(normCdf(1.96)).toBeCloseTo(0.9750021048517795, 10);
    expect(normCdf(-1)).toBeCloseTo(0.15865525393145707, 10);
    expect(normQuantile(0.975)).toBeCloseTo(1.959963984540054, 8);
    expect(tCdf(2.228138851986274, 10)).toBeCloseTo(0.975, 8);
    expect(tQuantile(0.975, 10)).toBeCloseTo(2.228138851986274, 7);
    expect(tQuantile(0.975, 1)).toBeCloseTo(12.706204736174694, 5);
    expect(chi2Sf(3.841458820694124, 1)).toBeCloseTo(0.05, 9);
    expect(chi2Sf(13.4, 5)).toBeCloseTo(0.019905, 5);
    expect(fSf(3, 2, 6)).toBeCloseTo(0.125, 12); // exact: (1 + 2F/d2)^(-d2/2)
    expect(betaI(0.5, 2, 2)).toBeCloseTo(0.5, 12);
    expect(betaI(0.3, 1, 1)).toBeCloseTo(0.3, 12);
    expect(gammaP(1, 2)).toBeCloseTo(1 - Math.exp(-2), 12);
  });
});

describe('parsing', () => {
  it('reads numbers and named groups, with clear errors', () => {
    expect(parseNumbers('1, 2.5  3\n-4e1')).toEqual([1, 2.5, 3, -40]);
    expect(() => parseNumbers('1 two 3')).toThrow(/“two” is not a number/);
    expect(parseGroups('Control: 1 2 3\nTreated: 4 5 6\n7 8 9')).toEqual([{ name: 'Control', v: [1, 2, 3] }, { name: 'Treated', v: [4, 5, 6] }, { name: 'Group 3', v: [7, 8, 9] }]);
    expect(() => parseGroups('1 2 3', 2)).toThrow(/at least 2 groups/);
  });
});

describe('tests', () => {
  const A = [27.5, 21.0, 19.0, 23.6, 17.0, 17.9, 16.9, 20.1, 21.9, 22.6, 23.1, 19.6, 19.0, 21.7, 21.4];
  const B = [27.1, 22.0, 20.8, 23.4, 23.4, 23.5, 25.8, 22.0, 24.8, 20.2, 21.9, 22.1, 22.9, 20.5, 24.4];
  const get = (r: { rows: [string, string][] }, k: string) => r.rows.find((x) => x[0] === k)![1];
  it('Welch t-test matches the published example (Wikipedia)', () => {
    const r = tTwoSample(A, B, false, 0.05);
    expect(Number(get(r, 't'))).toBeCloseTo(-2.46, 2);
    expect(Number(get(r, 'df'))).toBeCloseTo(24.99, 1);
    expect(r.p).toBeCloseTo(0.0209, 3);
    expect(r.verdict).toMatch(/^Significant/);
  });
  it('pooled t-test uses n1 + n2 − 2 degrees of freedom', () => {
    const r = tTwoSample([1, 2, 3, 4, 5], [2, 4, 6, 8, 10], true, 0.05);
    expect(get(r, 'df')).toBe('8');
    expect(Number(get(r, 't'))).toBeCloseTo(-1.8974, 3);
    expect(r.p).toBeCloseTo(0.0943, 3);
  });
  it('one-sample and paired t-tests', () => {
    const r = tOneSample([5.1, 4.9, 5.6, 5.8, 6.0, 5.4], 5, 0.05);
    expect(Number(get(r, 't'))).toBeCloseTo(2.7351, 3);
    expect(r.p).toBeCloseTo(0.041, 3);
    expect(get(r, '95% confidence interval')).toMatch(/^5\.0\d* to 5\.9\d*$/);
    const p = tPaired([10, 12, 14, 16], [9, 11, 12, 13], 0.05);
    expect(get(p, 'Mean difference')).toBe('1.75');
    expect(() => tPaired([1, 2], [1, 2, 3], 0.05)).toThrow(/same number/);
    expect(() => tOneSample([1], 0, 0.05)).toThrow(/at least 2/);
  });
  it('ANOVA reproduces a hand-worked example exactly', () => {
    const r = anova([{ name: 'A', v: [1, 2, 3] }, { name: 'B', v: [2, 3, 4] }, { name: 'C', v: [3, 4, 5] }], 0.05);
    expect(get(r, 'F')).toBe('3');
    expect(get(r, 'df (between, within)')).toBe('2, 6');
    expect(r.p).toBeCloseTo(0.125, 10);
    expect(r.table[1].slice(1, 5)).toEqual(['6', '2', '3', '3']);
    expect(r.verdict).toMatch(/^Not significant/);
  });
  it('chi-square tests', () => {
    const fit = chiSquareFit([5, 8, 9, 8, 10, 20], null, 0.05);
    expect(get(fit, 'χ²')).toBe('13.4');
    expect(fit.p).toBeCloseTo(0.019905, 5);
    expect(chiSquareFit([30, 10], [3, 1], 0.05).rows.find((x) => x[0] === 'χ²')![1]).toBe('0');
    expect(() => chiSquareFit([1, 2, 3], [1, 1], 0.05)).toThrow(/one expected value/);
    const ind = chiSquareIndependence([[20, 30], [30, 20]], false, 0.05);
    expect(get(ind, 'χ²')).toBe('4');
    expect(ind.p).toBeCloseTo(0.0455, 4);
    expect(get(ind, 'Cramér’s V')).toBe('0.2');
    expect(chiSquareIndependence([[20, 30], [30, 20]], true, 0.05).title).toMatch(/Yates/);
    expect(() => chiSquareIndependence([[1, 2]], false, 0.05)).toThrow(/2 rows/);
    expect(() => chiSquareIndependence([[0, 0], [1, 2]], false, 0.05)).toThrow(/total of zero/);
  });
  it('correlation: Pearson, Spearman, ranks with ties', () => {
    expect(ranks([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]);
    expect(pearson([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])).toBeCloseTo(0.7746, 4);
    const r = correlation([1, 2, 3, 4, 5], [2, 4, 5, 4, 5], false, 0.05);
    expect(r.p).toBeCloseTo(0.12403, 4);
    expect(get(r, 'Regression line')).toBe('y = 0.6·x + 2.2');
    expect(Number(get(correlation([1, 2, 3, 4], [1, 8, 27, 64], true, 0.05), 'Spearman’s ρ'))).toBe(1);
    expect(correlation([1, 2, 3, 4], [1, 8, 27, 64], true, 0.05).p).toBe(0);
    expect(() => correlation([1, 1, 1], [1, 2, 3], false, 0.05)).toThrow(/no variation/);
    expect(() => correlation([1, 2], [1, 2, 3], false, 0.05)).toThrow(/same length/);
  });
  it('Mann–Whitney and proportion tests', () => {
    const m = mannWhitney([1, 2, 3, 4, 5], [6, 7, 8, 9, 10], 0.05);
    expect(get(m, 'U')).toBe('0');
    expect(m.p).toBeCloseTo(0.0122, 3);
    expect(() => mannWhitney([1, 1], [1, 1], 0.05)).toThrow(/identical/);
    const z = proportionZ(60, 100, null, null, 0.5, 0.05);
    expect(Number(get(z, 'z'))).toBeCloseTo(2, 3);
    expect(z.p).toBeCloseTo(0.0455, 4);
    const two = proportionZ(45, 100, 30, 100, 0, 0.05);
    expect(Number(get(two, 'z'))).toBeCloseTo(2.1909, 3);
    expect(() => proportionZ(11, 10, null, null, 0.5, 0.05)).toThrow(/between 0 and/);
  });
});

describe('descriptive and charts', () => {
  it('percentiles use linear interpolation (R type 7)', () => {
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([1, 2, 3, 4, 5], 0.9)).toBeCloseTo(4.6, 10);
  });
  it('box statistics find outliers by the 1.5 IQR rule', () => {
    const b = boxStats('x', [1, 2, 3, 4, 5, 6, 7, 8, 9, 40]);
    expect(b).toMatchObject({ n: 10, q1: 3.25, median: 5.5, q3: 7.75, highWhisker: 9, outliers: [40], min: 1, max: 40 });
    expect(boxplotSvg([b, boxStats('y', [2, 3, 4])], 'T', ['#48f'])).toMatch(/^<svg[\s\S]*<\/svg>$/);
  });
  it('histograms put every value in a bin, with the maximum in the last', () => {
    const h = histogram([1, 2, 2, 3, 3, 3, 4, 4, 4, 4], 3);
    expect(h.counts.reduce((a, b) => a + b, 0)).toBe(10);
    expect(h.edges).toHaveLength(4);
    expect(h.edges[0]).toBe(1);
    expect(h.edges[3]).toBe(4);
    expect(h.counts[2]).toBeGreaterThan(0);
    expect(histogramSvg(h, 'A & B', '#4f7cff')).toContain('A &amp; B');
    expect(binCount(Array.from({ length: 100 }, (_, i) => i), 'sturges')).toBe(8);
    expect(binCount([5, 5, 5], 'scott')).toBe(1);
    expect(() => histogram([1], 3)).toThrow(/at least 2/);
  });
  it('stem-and-leaf plots lay values out in order', () => {
    expect(stemLeaf([12, 15, 21, 23, 23, 38]).split('\n').slice(0, 3)).toEqual(['1 | 2 5', '2 | 1 3 3', '3 | 8']);
  });
});
