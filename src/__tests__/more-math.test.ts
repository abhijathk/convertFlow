import { describe, expect, it } from 'vitest';
import { cabs, cdiv, cmul, cpow, derive, differentiate, evaluate, findRoots, integrate, nthRoots, parse, parseComplex, polyRoots, show, showComplex, simplify, solveLinear, toFraction, unitCircle } from '../lib/toolkit/more-math';

const f = (src: string) => (x: number) => evaluate(parse(src), x);
describe('expression parser', () => {
  it('follows precedence, implicit multiplication and constants', () => {
    expect(f('2 + 3 * 4')(0)).toBe(14);
    expect(f('-x^2')(3)).toBe(-9);
    expect(f('2^3^2')(0)).toBe(512);
    expect(f('2x + 3(x+1)')(2)).toBe(13);
    expect(f('x sin(x)')(Math.PI / 2)).toBeCloseTo(Math.PI / 2, 12);
    expect(f('pi * e')(0)).toBeCloseTo(Math.PI * Math.E, 12);
    expect(f('6/2*3')(0)).toBe(9);
    expect(f('10 - 4 - 3')(0)).toBe(3);
    expect(f('sqrt(16) + abs(-2) + ln(e)')(0)).toBe(7);
  });
  it('gives clear errors', () => {
    expect(() => parse('2 +')).toThrow(/ends too early/);
    expect(() => parse('(1+2')).toThrow(/bracket/);
    expect(() => parse('sin x')).toThrow(/brackets/);
    expect(() => parse('2 $ 3')).toThrow(/Unexpected character/);
    expect(() => parse('y + 1')).toThrow(/Unknown name “y”/);
    expect(() => parse('')).toThrow(/Enter an expression/);
    expect(() => parse('1 2 )')).toThrow(/Unexpected/);
  });
});
describe('derivatives', () => {
  it('match central differences on many functions at many points', () => {
    const fns = ['x^3 - 2x + 1', 'sin(x)*cos(x)', 'exp(2x)/x', 'ln(x^2 + 1)', 'x^x', '2^x', 'sqrt(x)*tan(x)', 'atan(x)/(1+x^2)', 'sinh(x)*cosh(x)', 'abs(x-1)*x', 'asin(x/3)', 'x/(x^2+1)', 'log(x+5)', 'sec(x)+csc(x)', 'cot(x)*x', 'tanh(x)^2', 'acos(x/4)*3', '(x+1)^(x-2)', '1/x^3', '-x^2 + 4x'];
    for (const src of fns) {
      const ast = parse(src), d = simplify(derive(ast));
      for (const x of [0.37, 1.21, 2.05, 0.83]) {
        const h = 1e-6, num = (evaluate(ast, x + h) - evaluate(ast, x - h)) / (2 * h), sym = evaluate(d, x);
        if (!Number.isFinite(num) || !Number.isFinite(sym)) continue;
        expect(sym, `${src} at ${x}`).toBeCloseTo(num, 4);
      }
    }
  });
  it('writes readable results', () => {
    expect(differentiate('x^3 - 2x + 1', 1)).toEqual(['3x^2 - 2']);
    expect(differentiate('sin(x)', 2)).toEqual(['cos(x)', '-sin(x)']);
    expect(differentiate('x^2', 3)).toEqual(['2x', '2', '0']);
    expect(show(simplify(derive(parse('5')))) ).toBe('0');
    expect(differentiate('exp(x)', 1)).toEqual(['exp(x)']);
    expect(differentiate('ln(x)', 1)).toEqual(['1 / x']);
  });
});
describe('integrals and roots', () => {
  it('integrates with a small error', () => {
    expect(integrate(f('sin(x)'), 0, Math.PI).value).toBeCloseTo(2, 9);
    expect(integrate(f('x^2'), 0, 1).value).toBeCloseTo(1 / 3, 10);
    expect(integrate(f('1/x'), 1, Math.E).value).toBeCloseTo(1, 9);
    expect(integrate(f('exp(-x^2)'), -6, 6).value).toBeCloseTo(Math.sqrt(Math.PI), 8);
    expect(integrate(f('x'), 3, 1).value).toBeCloseTo(-4, 10);
    expect(integrate(f('sin(50x)'), 0, Math.PI).value).toBeCloseTo((1 - Math.cos(50 * Math.PI)) / 50, 8);
    expect(() => integrate(f('1/x'), -1, 1)).toThrow(/not defined at x = 0/);
  });
  it('finds every real root, including double roots, and ignores jumps', () => {
    expect(findRoots(f('x^3 - 6x^2 + 11x - 6'), -10, 10).map((r) => +r.toFixed(8))).toEqual([1, 2, 3]);
    expect(findRoots(f('sin(x)'), 0, 10).map((r) => +r.toFixed(6))).toEqual([0, 3.141593, 6.283185, 9.424778]);
    expect(findRoots(f('(x-2)^2'), 0, 5).map((r) => +r.toFixed(4))).toEqual([2]);
    expect(findRoots(f('1/x'), -1, 1)).toEqual([]);
    expect(findRoots(f('x^2 + 1'), -5, 5)).toEqual([]);
    expect(() => findRoots(f('x'), 2, 1)).toThrow(/larger than the start/);
  });
});
describe('linear systems', () => {
  it('solves, detects contradictions and free variables', () => {
    const r = solveLinear([[2, 1, -1, 8], [-3, -1, 2, -11], [-2, 1, 2, -3]]);
    expect(r.kind).toBe('unique');
    expect(r.solution.map((v) => +v.toFixed(9))).toEqual([2, 3, -1]);
    expect(solveLinear([[1, 1, 2], [2, 2, 5]]).kind).toBe('none');
    const inf = solveLinear([[1, 1, 2], [2, 2, 4]]);
    expect(inf.kind).toBe('infinite');
    expect(inf.text).toContain('y can be any value');
    expect(solveLinear([[3, 2, 1], [1, -1, 2]]).text).toContain('x = 1');
    expect(() => solveLinear([[1, 2, 3], [1, 2]])).toThrow(/same number of values/);
    expect(toFraction(0.333333333333)).toBe('1/3');
    expect(toFraction(2.5)).toBe('5/2');
    expect(toFraction(4)).toBe('4');
    expect(solveLinear([[3, 1], ]).kind).toBe('unique');
  });
});
describe('complex numbers', () => {
  it('parses and prints', () => {
    expect(parseComplex('3+4i')).toEqual({ re: 3, im: 4 });
    expect(parseComplex('-2i')).toEqual({ re: 0, im: -2 });
    expect(parseComplex('i')).toEqual({ re: 0, im: 1 });
    expect(parseComplex('5')).toEqual({ re: 5, im: 0 });
    expect(parseComplex('(1.5 - 2.5j)')).toEqual({ re: 1.5, im: -2.5 });
    expect(parseComplex('-i')).toEqual({ re: 0, im: -1 });
    expect(() => parseComplex('3+')).toThrow(/not a complex number/);
    expect(() => parseComplex('abc')).toThrow(/not a complex number/);
    expect(showComplex({ re: 3, im: -4 })).toBe('3 − 4i');
    expect(showComplex({ re: 0, im: 1 })).toBe('i');
    expect(showComplex({ re: -2, im: 0 })).toBe('-2');
  });
  it('does arithmetic, powers and roots', () => {
    expect(cmul(parseComplex('3+4i'), parseComplex('1-2i'))).toEqual({ re: 11, im: -2 });
    expect(cabs(parseComplex('3+4i'))).toBe(5);
    const q = cdiv(parseComplex('1+2i'), parseComplex('3-4i'));
    expect(q.re).toBeCloseTo(-0.2, 12);
    expect(q.im).toBeCloseTo(0.4, 12);
    const sq = cpow(parseComplex('1+i'), parseComplex('2'));
    expect(sq.re).toBeCloseTo(0, 12);
    expect(sq.im).toBeCloseTo(2, 12);
    const r = nthRoots(parseComplex('1'), 3);
    expect(r).toHaveLength(3);
    expect(r[1].re).toBeCloseTo(-0.5, 12);
    expect(r[1].im).toBeCloseTo(Math.sqrt(3) / 2, 12);
    expect(nthRoots(parseComplex('-4'), 2).map((z) => showComplex(z))).toEqual(['2i', '-2i']);
    expect(() => nthRoots(parseComplex('1'), 0)).toThrow(/whole number/);
  });
  it('finds polynomial roots, real and complex', () => {
    expect(polyRoots([1, -6, 11, -6]).map((z) => +z.re.toFixed(8))).toEqual([1, 2, 3]);
    expect(polyRoots([1, 0, 1]).map((z) => showComplex(z))).toEqual(['-i', 'i']);
    expect(polyRoots([1, 0, 0, 0, -1]).map((z) => showComplex(z))).toEqual(['-1', '-i', 'i', '1']);
    expect(polyRoots([2, -4]).map((z) => z.re)).toEqual([2]);
    expect(polyRoots([0, 1, -3]).map((z) => z.re)).toEqual([3]);
    expect(() => polyRoots([5])).toThrow(/at least two/);
  });
});
describe('unit circle', () => {
  it('gives exact values with the right signs', () => {
    expect(unitCircle(30)).toMatchObject({ sin: '1/2', cos: '√3/2', tan: '√3/3', quadrant: 'I', reference: 30, exact: true });
    expect(unitCircle(150)).toMatchObject({ sin: '1/2', cos: '-√3/2', tan: '-√3/3', quadrant: 'II' });
    expect(unitCircle(225)).toMatchObject({ sin: '-√2/2', cos: '-√2/2', tan: '1', quadrant: 'III' });
    expect(unitCircle(300)).toMatchObject({ sin: '-√3/2', cos: '1/2', tan: '-√3', quadrant: 'IV' });
    expect(unitCircle(90)).toMatchObject({ sin: '1', cos: '0', tan: 'undefined' });
    expect(unitCircle(270)).toMatchObject({ sin: '-1', cos: '0', tan: 'undefined' });
    expect(unitCircle(-30)).toMatchObject({ deg: 330, quadrant: 'IV' });
    expect(unitCircle(750).deg).toBe(30);
    expect(unitCircle(75).tan).toBe('2 + √3');
  });
  it('falls back to decimals and names radians', () => {
    expect(unitCircle(10)).toMatchObject({ exact: false, sin: '0.173648', cos: '0.984808' });
    expect(unitCircle(60).radians).toBe('π/3');
    expect(unitCircle(180).radians).toBe('π');
    expect(unitCircle(270).radians).toBe('3π/2');
    expect(unitCircle(0).radians).toBe('0');
    expect(() => unitCircle(NaN)).toThrow(/Enter an angle/);
  });
});

import { niceStep, plot, ticks } from '../lib/toolkit/more-math';
describe('plotting', () => {
  it('chooses tidy ticks', () => {
    expect(niceStep(10)).toBe(2);
    expect(niceStep(1)).toBe(0.2);
    expect(niceStep(100)).toBe(20);
    expect(ticks(0, 10, 2)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticks(-1, 1, 0.5)).toEqual([-1, -0.5, 0, 0.5, 1]);
  });
  it('breaks lines at asymptotes and keeps smooth curves whole', () => {
    expect(plot(['sin(x)'], { xmin: -6, xmax: 6 }).pieces).toEqual([1]);
    expect(plot(['1/x'], { xmin: -5, xmax: 5, ymin: -5, ymax: 5 }).pieces[0]).toBe(2);
    expect(plot(['tan(x)'], { xmin: -4, xmax: 4, ymin: -5, ymax: 5 }).pieces[0]).toBeGreaterThanOrEqual(3);
    expect(plot(['sqrt(x)'], { xmin: -4, xmax: 4 }).pieces).toEqual([1]);
  });
  it('picks a sensible range and validates', () => {
    const r = plot(['x^2'], { xmin: -3, xmax: 3 });
    expect(r.ymin).toBeLessThan(0.2);
    expect(r.ymax).toBeGreaterThan(8.5);
    expect(r.svg).toContain('y = x^2');
    expect(plot(['x', 'x^2'], { xmin: 0, xmax: 1 }).svg.match(/<path/g)).toHaveLength(2);
    expect(() => plot([], { xmin: 0, xmax: 1 })).toThrow(/at least one/);
    expect(() => plot(['x'], { xmin: 1, xmax: 1 })).toThrow(/larger than x min/);
    expect(() => plot(['sqrt(x)'], { xmin: -5, xmax: -1 })).toThrow(/no real values/);
    expect(() => plot(Array(7).fill('x'), { xmin: 0, xmax: 1 })).toThrow(/up to 6/);
  });
});
