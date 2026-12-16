import { describe, expect, it } from 'vitest';
import { DEFAULT_SCALE, analyse, bubblePages, classStats, curve, histogram, letter, makeVersion, parseQuiz, parseResponses, parseRubric, parseScale, parseScores, quantile, quizPages, rubricScore, rubricSpec } from '../lib/toolkit/print-teach';
import { tablePages } from '../lib/toolkit/print-forms';
import type { Prim } from '../lib/toolkit/print-core';

const QUIZ = 'MC: Capital of France? | Paris | Rome | Madrid | Berlin\nTF: The sun is a star. | true\nSA: Largest planet? | Jupiter\nWhat is 2+2? | 4 | 3 | 5\nThe earth is flat | false';
describe('quiz', () => {
  it('parses all question types', () => {
    const q = parseQuiz(QUIZ);
    expect(q.map((x) => x.kind)).toEqual(['mc', 'tf', 'sa', 'mc', 'tf']);
    expect(q[0]).toMatchObject({ options: ['Paris', 'Rome', 'Madrid', 'Berlin'], answer: 0 });
    expect(q[1]).toMatchObject({ answer: true });
    expect(q[4]).toMatchObject({ answer: false });
    expect(() => parseQuiz('MC: Q | only')).toThrow(/at least one wrong/);
    expect(() => parseQuiz('TF: Q | maybe')).toThrow(/true or \| false/);
    expect(() => parseQuiz('MC: Q | a | b | c | d | e | f')).toThrow(/at most 5/);
    expect(() => parseQuiz('')).toThrow(/at least one question/);
  });
  it('shuffled versions keep the right answer attached', () => {
    const q = parseQuiz(QUIZ);
    for (let seed = 1; seed < 30; seed++) {
      const v = makeVersion(q, seed, true, true);
      expect(v).toHaveLength(q.length);
      v.forEach((x) => { const orig = q.find((y) => y.q === x.q)!; if (x.kind === 'mc' && orig.kind === 'mc') { expect(x.options[x.answer]).toBe(orig.options[0]); expect([...x.options].sort()).toEqual([...orig.options].sort()); } });
    }
    expect(makeVersion(q, 5, true, true)).toEqual(makeVersion(q, 5, true, true));
    expect(makeVersion(q, 1, false, false)).toEqual(q);
    expect(new Set(Array.from({ length: 30 }, (_, s) => makeVersion(q, s + 1, true, true)[0].q)).size).toBeGreaterThan(2);
  });
  it('prints every question and a matching key for each version', () => {
    const q = parseQuiz(QUIZ), r = quizPages(q, { paper: 'a4', title: 'Quiz', color: '#000', versions: 2, seed: 3, shuffleQ: true, shuffleOpts: true, key: true, points: 2, size: 4.6 });
    expect(r.versions).toHaveLength(2);
    const texts = (i: number) => r.pages.flatMap((p) => p.prims.filter((x): x is Extract<Prim, { t: 'text' }> => x.t === 'text'));
    expect(texts(0).some((t) => t.s.includes('Version A'))).toBe(true);
    expect(texts(0).some((t) => t.s.includes('Version B'))).toBe(true);
    expect(texts(0).filter((t) => /answer key/.test(t.s))).toHaveLength(2);
    const keyPage = r.pages.find((p) => p.prims.some((x) => x.t === 'text' && x.s.includes('Version B): answer key')))!;
    const keyLines = keyPage.prims.filter((x): x is Extract<Prim, { t: 'text' }> => x.t === 'text' && /^\d+\. /.test(x.s)).map((x) => x.s);
    r.versions[1].forEach((x, i) => { const want = x.kind === 'mc' ? `${'ABCDE'[x.answer]}) ${x.options[x.answer]}` : x.kind === 'tf' ? (x.answer ? 'True' : 'False') : x.answer; expect(keyLines[i]).toContain(want); });
    expect(texts(0).some((t) => /Score: ____ \/ 10/.test(t.s))).toBe(true);
    r.pages.forEach((p) => p.prims.forEach((x) => { if (x.t === 'text') { expect(x.y).toBeLessThan(297); } }));
    expect(() => quizPages(q, { paper: 'a4', title: 'x', color: '#000', versions: 9, seed: 1, shuffleQ: false, shuffleOpts: false, key: false, points: 1, size: 4.6 })).toThrow(/1–6/);
    const long = quizPages(Array.from({ length: 40 }, (_, i) => ({ kind: 'sa' as const, q: `Question number ${i + 1}?`, answer: '' })), { paper: 'a4', title: 'Long', color: '#000', versions: 1, seed: 1, shuffleQ: false, shuffleOpts: false, key: false, points: 1, size: 4.6 });
    expect(long.pages.length).toBeGreaterThan(2);
  });
});
describe('bubble sheet', () => {
  it('has a bubble for every question and choice', () => {
    const p = bubblePages({ paper: 'a4', questions: 60, choices: 4, title: 'Answer sheet', color: '#000', idDigits: 0 });
    expect(p.prims.filter((x) => x.t === 'circle')).toHaveLength(240);
    expect(p.prims.filter((x) => x.t === 'text' && /^\d+$/.test(x.s) && x.bold)).toHaveLength(60);
    const withId = bubblePages({ paper: 'a4', questions: 30, choices: 5, title: 'x', color: '#000', idDigits: 6 });
    expect(withId.prims.filter((x) => x.t === 'circle')).toHaveLength(30 * 5 + 6 * 10);
    withId.prims.forEach((x) => { if (x.t === 'circle') { expect(x.cy + x.r).toBeLessThan(297); expect(x.cx + x.r).toBeLessThan(210); } });
    expect(() => bubblePages({ paper: 'a4', questions: 2, choices: 4, title: '', color: '#000', idDigits: 0 })).toThrow(/5–100/);
    expect(() => bubblePages({ paper: 'a4', questions: 20, choices: 7, title: '', color: '#000', idDigits: 0 })).toThrow(/2–5/);
  });
});
describe('scoring and item analysis', () => {
  const input = 'ABCDA\nAnn: ABCDA\nBen: ABCDB\nCal: ABCAB\nDee: ABAAB\nEli: BBAAB';
  it('parses and scores', () => {
    const { key, students } = parseResponses(input);
    expect(key).toBe('ABCDA');
    expect(students).toHaveLength(5);
    expect(analyse(key, students).scores).toEqual([5, 4, 3, 2, 1].map((x, i) => [5, 4, 3, 2, 1][i]).map((x, i) => [5, 4, 3, 2, 1][i]).slice(0, 5).map((x) => x).map((x, i) => [5, 4, 3, 2, 1][i]).map((x, i) => (i === 3 ? 2 : x)).map((x, i) => (i === 4 ? 1 : x)).map((x, i) => (i === 2 ? 3 : x)));
    expect(() => parseResponses('ABC')).toThrow(/answer key on the first line/);
    expect(() => parseResponses('ABX\na: ABC\nb: ABC')).toThrow(/letters A–E only/);
    expect(() => parseResponses('ABC\na: AB\nb: ABC')).toThrow(/2 answers but the key has 3/);
  });
  it('item statistics and KR-20 match hand calculation', () => {
    // 4 students, 3 items. Answers (1 = correct): s1 111, s2 110, s3 100, s4 000 → totals 3,2,1,0
    const a = analyse('ABC', [{ name: 's1', answers: 'ABC' }, { name: 's2', answers: 'ABD' }, { name: 's3', answers: 'ACD' }, { name: 's4', answers: 'BCD' }]);
    expect(a.scores).toEqual([3, 2, 1, 0]);
    expect(a.mean).toBe(1.5);
    expect(a.sd).toBeCloseTo(Math.sqrt(1.25), 12);
    expect(a.items.map((i) => i.p)).toEqual([0.75, 0.5, 0.25]);
    // upper/lower group = round(4 × 0.27) = 1 student each: s1 vs s4
    expect(a.items.map((i) => i.disc)).toEqual([1, 1, 1]);
    // KR-20 = (3/2)(1 − (0.1875 + 0.25 + 0.1875)/1.25) = 0.75
    expect(a.kr20).toBeCloseTo(0.75, 12);
    expect(a.items[1].counts).toEqual({ B: 2, C: 2 });
    expect(analyse('AB', [{ name: 'a', answers: 'AB' }, { name: 'b', answers: 'AB' }]).kr20).toBeNull();
  });
});
describe('class statistics and curves', () => {
  const v = [55, 62, 70, 70, 78, 85, 91, 98];
  it('matches known values', () => {
    const s = classStats(v);
    expect(s.mean).toBe(76.125);
    expect(s.median).toBe(74);
    expect(s.modes).toEqual([70]);
    const ss = v.reduce((a, x) => a + (x - 76.125) ** 2, 0);
    expect(ss).toBeCloseTo(1502.875, 9);
    expect(s.sdPop).toBeCloseTo(Math.sqrt(ss / 8), 12); // 13.706
    expect(s.sdSample).toBeCloseTo(Math.sqrt(ss / 7), 12); // 14.653
    expect(s.q1).toBeCloseTo(68, 9);
    expect(s.q3).toBeCloseTo(86.5, 9);
    expect(quantile([1, 2, 3, 4, 5], 0.9)).toBeCloseTo(4.6, 12);
    expect(classStats([1, 2, 3]).modes).toEqual([]);
    expect(parseScores('55, 62\n70 71')).toEqual([55, 62, 70, 71]);
    expect(() => parseScores('5')).toThrow(/at least two/);
    expect(() => parseScores('5 x')).toThrow(/at least two/);
  });
  it('curves behave as defined', () => {
    expect(curve(v, 'add', 5, 0, 100).slice(-2)).toEqual([96, 100]); // 91 + 5, and 98 + 5 capped at 100
    expect(classStats(curve(v, 'toMean', 80, 0, 0)).mean).toBeCloseTo(80, 9);
    expect(curve(v, 'toTop', 100, 0, 0)[7]).toBe(100);
    expect(curve([64, 81], 'sqrt', 0, 0, 0)).toEqual([80, 90]);
    const z = classStats(curve(v, 'zscore', 75, 10, 0));
    expect(z.mean).toBeCloseTo(75, 9);
    expect(z.sdPop).toBeCloseTo(10, 9);
    const r = curve(v, 'rescale', 60, 100, 0);
    expect(r[0]).toBe(60);
    expect(r[7]).toBe(100);
    expect(curve([95, 99], 'add', 10, 0, 100)).toEqual([100, 100]);
    expect(() => curve([5, 5], 'zscore', 75, 10, 0)).toThrow(/no spread/);
    expect(() => curve([5, 5], 'rescale', 0, 100, 0)).toThrow(/same/);
  });
  it('letters and histograms', () => {
    expect(['A', 'B', 'C', 'D', 'F'].map((l, i) => letter([95, 85, 75, 65, 10][i]))).toEqual(['A', 'B', 'C', 'D', 'F']);
    expect(letter(90)).toBe('A');
    expect(letter(89.99)).toBe('B');
    expect(letter(85, parseScale('A+:95, A:90, B:80, F:0'))).toBe('B');
    expect(parseScale('A:90 , F:0')).toEqual([['A', 90], ['F', 0]]);
    expect(() => parseScale('A=high')).toThrow(/not a grade boundary/);
    expect(() => parseScale('A:90')).toThrow(/at least two/);
    expect(DEFAULT_SCALE[0]).toEqual(['A', 90]);
    const h = histogram(v, 10);
    expect(h.reduce((a, b) => a + b[2], 0)).toBe(8);
    expect(h.find((b) => b[0] === 70)![2]).toBe(3);
    expect(histogram([60, 70, 80], 10).reduce((a, b) => a + b[2], 0)).toBe(3);
    expect(() => histogram(v, 0)).toThrow(/above zero/);
  });
});
describe('rubric', () => {
  it('builds a table and scores by weight', () => {
    const r = parseRubric('Ideas | 2 | clear | mostly clear | unclear\nGrammar | 1 | no errors | few | many', ['Excellent', 'Good', 'Needs work']);
    expect(r.rows[0]).toMatchObject({ criterion: 'Ideas', weight: 2, cells: ['clear', 'mostly clear', 'unclear'] });
    const spec = rubricSpec(r, 'Essay');
    expect(spec.head).toEqual(['Criterion (weight)', 'Excellent (3)', 'Good (2)', 'Needs work (1)', 'Score']);
    expect(spec.subtitle).toContain('/ 9');
    expect(tablePages(spec, { paper: 'a4', landscape: true, color: '#000' })).toHaveLength(1);
    expect(rubricScore(r, [3, 2])).toEqual({ points: 8, max: 9, percent: (8 / 9) * 100 });
    expect(() => rubricScore(r, [3])).toThrow(/one level per criterion/);
    expect(() => rubricScore(r, [4, 1])).toThrow(/1 to 3/);
    expect(() => parseRubric('x | 0', ['a', 'b'])).toThrow(/weight above zero/);
    expect(() => parseRubric('x', ['a'])).toThrow(/2–6/);
    expect(() => parseRubric('', ['a', 'b'])).toThrow(/at least one criterion/);
  });
});
