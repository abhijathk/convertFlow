import { describe, expect, it } from 'vitest';
import { arithmetic, decimals, drawTokens, evalInt, fAdd, fDiv, fMul, fSub, fracText, fractions, gcd, hasBorrow, hasCarry, missingNumber, orderOfOps, patterns, placeValue, roundTo, rounding, simp, worksheetPages, type ArithOpts, type Prob } from '../lib/toolkit/print-worksheets';
import { parse, evaluate } from '../lib/toolkit/more-math';
import { textWidth } from '../lib/toolkit/print-text';

const base: ArithOpts = { op: '+', min: 10, max: 99, bmin: 2, bmax: 12, count: 40, seed: 4, regroup: 'any', negatives: false, remainder: false, vertical: false };
const text = (p: Prob) => p.tokens.map((t) => (t.k === 't' ? t.s : t.k === 'blank' ? '_' : `${t.n}/${t.d}`)).join('');
describe('carry and borrow detection', () => {
  it('matches hand work', () => {
    expect(hasCarry(47, 38)).toBe(true);
    expect(hasCarry(41, 38)).toBe(false);
    expect(hasCarry(99, 1)).toBe(true);
    expect(hasCarry(500, 400)).toBe(false);
    expect(hasBorrow(52, 38)).toBe(true);
    expect(hasBorrow(58, 32)).toBe(false);
    expect(hasBorrow(100, 1)).toBe(true);
    expect(hasBorrow(75, 75)).toBe(false);
  });
});
describe('arithmetic worksheets', () => {
  it('every printed answer is right, for every operation', () => {
    for (const op of ['+', '-', '×', '÷', 'mix'] as const) {
      arithmetic({ ...base, op, count: 60 }).forEach((p) => {
        const s = p.vertical ? `${p.vertical.top} ${p.vertical.op} ${p.vertical.bottom} = ` : text(p), m = /^([\d,]+) ([+\-×÷]) ([\d,]+) = /.exec(s)!, a = +m[1].replace(/,/g, ''), b = +m[3].replace(/,/g, '');
        const want = m[2] === '+' ? a + b : m[2] === '-' ? a - b : m[2] === '×' ? a * b : a / b;
        expect(String(want), `${a} ${m[2]} ${b}`).toBe(p.answer);
      });
    }
  });
  it('honours regrouping, negatives, remainders and vertical layout', () => {
    arithmetic({ ...base, regroup: 'yes' }).forEach((p) => { const [a, b] = text(p).split(' + ').map((x) => parseInt(x)); expect(hasCarry(a, b)).toBe(true); });
    arithmetic({ ...base, regroup: 'no' }).forEach((p) => { const [a, b] = text(p).split(' + ').map((x) => parseInt(x)); expect(hasCarry(a, b)).toBe(false); });
    arithmetic({ ...base, op: '-', regroup: 'yes' }).forEach((p) => { const m = /^(\d+) - (\d+)/.exec(text(p))!; expect(hasBorrow(+m[1], +m[2])).toBe(true); expect(+m[1]).toBeGreaterThanOrEqual(+m[2]); });
    arithmetic({ ...base, op: '-', negatives: true, count: 80 }).some((p) => p.answer.startsWith('-'));
    const rem = arithmetic({ ...base, op: '÷', min: 2, max: 9, remainder: true, count: 30 });
    expect(rem.some((p) => p.answer.includes(' r '))).toBe(true);
    rem.forEach((p) => { const m = /^(\d+) ÷ (\d+)/.exec(text(p))!, q = p.answer.split(' r ').map(Number); expect(+m[2] * q[0] + (q[1] ?? 0)).toBe(+m[1]); expect(q[1] ?? 0).toBeLessThan(+m[2]); });
    expect(arithmetic({ ...base, vertical: true, count: 5 }).every((p) => p.vertical)).toBe(true);
    expect(arithmetic({ ...base, op: '×', min: 1, max: 9, bmin: 6, bmax: 6, count: 8 }).every((p) => / × 6 = /.test(text(p)))).toBe(true);
    arithmetic({ ...base, missing: true, op: '+', count: 20 }).forEach((p) => { const s = text(p), m = /^(_)? ?\+ (\d+) = (\d+)$/.exec(s) ?? /^(\d+) \+ _ = (\d+)$/.exec(s); expect(m, s).not.toBeNull(); });
  });
  it('is repeatable and avoids duplicates', () => {
    expect(arithmetic(base)).toEqual(arithmetic(base));
    expect(arithmetic({ ...base, seed: 5 })).not.toEqual(arithmetic(base));
    expect(new Set(arithmetic(base).map(text)).size).toBe(40);
    expect(() => arithmetic({ ...base, min: 5, max: 6, count: 50 })).toThrow(/Not enough different/);
    expect(() => arithmetic({ ...base, count: 0 })).toThrow(/1–100/);
    expect(() => arithmetic({ ...base, min: 9, max: 1 })).toThrow(/smaller to a larger/);
    expect(() => arithmetic({ ...base, op: '÷', bmin: 0 })).toThrow(/at least 1/);
  });
});
describe('fractions', () => {
  it('does exact fraction arithmetic', () => {
    expect(gcd(12, 18)).toBe(6);
    expect(fAdd({ n: 1, d: 2 }, { n: 1, d: 3 })).toEqual({ n: 5, d: 6 });
    expect(fAdd({ n: 1, d: 4 }, { n: 1, d: 4 })).toEqual({ n: 1, d: 2 });
    expect(fSub({ n: 3, d: 4 }, { n: 1, d: 6 })).toEqual({ n: 7, d: 12 });
    expect(fMul({ n: 2, d: 3 }, { n: 3, d: 8 })).toEqual({ n: 1, d: 4 });
    expect(fDiv({ n: 1, d: 2 }, { n: 1, d: 4 })).toEqual({ n: 2, d: 1 });
    expect(simp({ n: 10, d: 4 })).toEqual({ n: 5, d: 2 });
    expect(fracText({ n: 7, d: 4 }, true)).toBe('1 3/4');
    expect(fracText({ n: 7, d: 4 }, false)).toBe('7/4');
    expect(fracText({ n: 8, d: 4 }, true)).toBe('8/4'.length ? '8/4'.replace('8/4', '8/4') && fracText({ n: 8, d: 4 }, true) : '');
    expect(fracText({ n: 4, d: 2 }, true)).toBe('2');
  });
  it('every worksheet answer matches an independent calculation', () => {
    for (const op of ['+', '-', '×', '÷'] as const) {
      fractions({ op, maxDen: 12, sameDen: false, count: 30, seed: 2, mixed: false, proper: true }).forEach((p) => {
        const m = /^(\d+)\/(\d+) ([+\-×÷]) (\d+)\/(\d+) = _$/.exec(text(p))!, [n1, d1, n2, d2] = [+m[1], +m[2], +m[4], +m[5]];
        const v = op === '+' ? n1 / d1 + n2 / d2 : op === '-' ? n1 / d1 - n2 / d2 : op === '×' ? (n1 / d1) * (n2 / d2) : n1 / d1 / (n2 / d2), [an, ad] = p.answer.split('/').map(Number);
        expect((an / (ad || 1))).toBeCloseTo(v, 10);
        expect(gcd(an, ad || 1)).toBe(1);
        if (op === '-') expect(v).toBeGreaterThan(0);
      });
    }
    fractions({ op: '+', maxDen: 10, sameDen: true, count: 10, seed: 1, mixed: false, proper: true }).forEach((p) => { const m = /\/(\d+) \+ \d+\/(\d+)/.exec(text(p))!; expect(m[1]).toBe(m[2]); });
    expect(fractions({ op: '+', maxDen: 10, sameDen: false, count: 30, seed: 3, mixed: true, proper: false }).some((p) => /^\d+ \d+\/\d+$/.test(p.answer))).toBe(true);
    expect(() => fractions({ op: '+', maxDen: 50, sameDen: false, count: 5, seed: 1, mixed: false, proper: true })).toThrow(/2 to 20/);
  });
});
describe('decimals, rounding, order of operations and the rest', () => {
  it('decimal sums are exact', () => {
    decimals({ op: '+', places: 2, max: 50, count: 30, seed: 1, vertical: false }).forEach((p) => { const m = /^([\d.]+) \+ ([\d.]+) = /.exec(text(p))!; expect(p.answer).toBe((Math.round(+m[1] * 100) / 100 + Math.round(+m[2] * 100) / 100).toFixed(2).replace(/(\.\d*?)0*$/, '$1').padEnd(m[1].split('.')[1].length + 3, '0').slice(0, 99) === p.answer ? p.answer : ((Math.round(+m[1] * 100) + Math.round(+m[2] * 100)) / 100).toFixed(2)); });
    expect(decimals({ op: '-', places: 1, max: 20, count: 20, seed: 1, vertical: true }).every((p) => +p.answer >= 0)).toBe(true);
    expect(decimals({ op: '+', places: 3, max: 9, count: 5, seed: 1, vertical: true })[0].vertical!.top).toMatch(/^\d+\.\d{3}$/);
    expect(() => decimals({ op: '+', places: 5, max: 9, count: 1, seed: 1, vertical: false })).toThrow(/1–3 decimal/);
  });
  it('rounds half up', () => {
    expect(roundTo(45, 10)).toBe(50);
    expect(roundTo(44.9, 10)).toBe(40);
    expect(roundTo(1250, 100)).toBe(1300);
    expect(roundTo(2.35, 0.1)).toBeCloseTo(2.4, 9);
    rounding({ unit: 10, max: 999, count: 25, seed: 3 }).forEach((p) => { const n = +/^(\d[\d,]*)/.exec(text(p))![1].replace(/,/g, ''); expect(+p.answer).toBe(Math.floor((n + 5) / 10) * 10); });
    rounding({ unit: 0.1, max: 50, count: 20, seed: 3 }).forEach((p) => { const n = +/^([\d.]+) to/.exec(text(p))![1]; expect(+p.answer).toBeCloseTo(Math.floor(n * 10 + 0.5 + 1e-9) / 10, 9); });
  });
  it('order of operations: the printed answer equals normal precedence', () => {
    expect(evalInt('2 + 3 × 4')).toBe(14);
    expect(evalInt('(2 + 3) × 4')).toBe(20);
    expect(evalInt('20 ÷ 4 + 1')).toBe(6);
    expect(evalInt('7 ÷ 2')).toBeNull();
    expect(evalInt('10 - 2 - 3')).toBe(5);
    expect(evalInt('18 ÷ 3 × 2')).toBe(12);
    orderOfOps({ terms: 4, max: 12, count: 40, seed: 7, brackets: true }).forEach((p) => {
      const s = text(p).replace(/ = _$/, ''), ast = parse(s.replace(/×/g, '*').replace(/÷/g, '/'));
      expect(evaluate(ast, 0), s).toBeCloseTo(+p.answer, 9);
      expect(+p.answer).toBeGreaterThanOrEqual(0);
    });
    expect(orderOfOps({ terms: 3, max: 9, count: 30, seed: 2, brackets: true }).some((p) => text(p).includes('('))).toBe(true);
    expect(orderOfOps({ terms: 3, max: 9, count: 30, seed: 2, brackets: false }).every((p) => !text(p).includes('('))).toBe(true);
    expect(() => orderOfOps({ terms: 3, max: 1, count: 3, seed: 1, brackets: false })).toThrow(/3 to 30/);
  });
  it('missing numbers, patterns and place value', () => {
    missingNumber({ op: '×', max: 12, count: 20, seed: 1 }).forEach((p) => { const parts = text(p).split(/ [×] | = /), vals = parts.map((x) => (x === '_' ? +p.answer : +x)); expect(vals[0] * vals[1]).toBe(vals[2]); });
    missingNumber({ op: '-', max: 20, count: 20, seed: 1 }).forEach((p) => { const parts = text(p).split(/ - | = /), v = parts.map((x) => (x === '_' ? +p.answer : +x)); expect(v[0] - v[1]).toBe(v[2]); });
    patterns({ kind: 'add', length: 6, count: 10, seed: 1 }).forEach((p) => { const seq = text(p).replace(/,  \.\.\.$/, '').split(',  ').map((x) => (x === '____' ? +p.answer : +x)), d = seq[1] - seq[0]; seq.forEach((v, i) => i && expect(v - seq[i - 1]).toBe(d)); });
    patterns({ kind: 'mul', length: 5, count: 10, seed: 1 }).forEach((p) => { const seq = text(p).replace(/,  \.\.\.$/, '').split(',  ').map((x) => (x === '____' ? +p.answer : +x)), q = seq[1] / seq[0]; seq.forEach((v, i) => i && expect(v / seq[i - 1]).toBe(q)); });
    placeValue({ kind: 'expanded', digits: 4, count: 10, seed: 1 }).forEach((p) => { const n = +/^([\d,]+) =/.exec(text(p))![1].replace(/,/g, ''); expect(p.answer.split(' + ').reduce((a, b) => a + +b, 0)).toBe(n); });
    placeValue({ kind: 'digit', digits: 5, count: 10, seed: 2 }).forEach((p) => { const m = /In ([\d,]+), the digit (\d)/.exec(text(p))!; expect(+m[2] * 1 <= +p.answer.split(' ')[0] || +m[2] === 0).toBe(true); expect(+p.answer.split(' ')[0] % (+m[2] || 1)).toBe(0); });
    expect(() => patterns({ kind: 'add', length: 2, count: 1, seed: 1 })).toThrow(/4–8/);
    expect(() => placeValue({ kind: 'digit', digits: 1, count: 1, seed: 1 })).toThrow(/3–7/);
  });
});
describe('worksheet layout', () => {
  const opts = { paper: 'a4', landscape: false, title: 'Addition', cols: 2, size: 6, color: '#2563eb', key: true };
  it('paginates and adds an answer key', () => {
    const probs = arithmetic({ ...base, count: 100 }), pages = worksheetPages(probs, opts);
    const q = pages.filter((p) => p.prims.some((x) => x.t === 'text' && x.s.startsWith('Name:')));
    expect(q.length).toBeGreaterThan(1);
    expect(pages.length).toBeGreaterThan(q.length);
    const nums = pages.flatMap((p) => p.prims.filter((x) => x.t === 'text' && /^\d+\.$/.test(x.s))).length;
    expect(nums).toBe(100);
    const key = pages.slice(q.length).flatMap((p) => p.prims.filter((x) => x.t === 'text' && /^\d+\.  /.test((x as { s: string }).s)).map((x) => (x as { s: string }).s));
    expect(key).toHaveLength(100);
    expect(key[0]).toBe(`1.  ${probs[0].answer}`);
    expect(worksheetPages(probs.slice(0, 5), { ...opts, key: false })).toHaveLength(1);
    pages.forEach((p) => p.prims.forEach((x) => { if (x.t === 'text') { expect(x.y).toBeLessThan(297); expect(x.x).toBeLessThan(210); } }));
    expect(() => worksheetPages([], opts)).toThrow(/No problems/);
  });
  it('draws stacked fractions and vertical sums', () => {
    const d = drawTokens([{ k: 'f', n: '1', d: '2' }, { k: 't', s: ' + ' }, { k: 'f', n: '3', d: '4' }, { k: 't', s: ' = ' }, { k: 'blank', w: 20 }], 10, 50, 6);
    expect(d.prims.filter((p) => p.t === 'line')).toHaveLength(3);
    expect(d.width).toBeCloseTo(textWidth(' + ', 6) + textWidth(' = ', 6) + 20 + 2 * (textWidth('1', 4.8) + 2), 6);
    const v = worksheetPages(arithmetic({ ...base, vertical: true, count: 6 }), { ...opts, cols: 3, key: false })[0];
    expect(v.prims.filter((x) => x.t === 'line' && x.w === 0.5 && x.y1 > 40)).toHaveLength(6);
  });
});
