import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { COMMANDS, STRUCTURES, STRUCTURE_GROUPS, cleanJustify, linearToLatex, normalText, toLatex, toUnicode } from '../lib/writer-equations';

const renders = (latex: string) => katex.renderToString(latex, { throwOnError: true, trust: false, displayMode: true });

describe('structure galleries', () => {
  it('cover the WordCraft groups', () => {
    expect(STRUCTURE_GROUPS).toEqual(expect.arrayContaining(['Fraction', 'Script', 'Radical', 'Integral', 'Large operator', 'Bracket', 'Function', 'Accent', 'Limit and log', 'Operator', 'Matrix']));
  });
  it('every structure renders without error', () => {
    for (const [group, items] of Object.entries(STRUCTURES)) {
      expect(items.length, group).toBeGreaterThan(2);
      for (const s of items) expect(() => renders(s.latex), group + ' / ' + s.name).not.toThrow();
    }
  });
  it('names are unique within a group', () => {
    for (const items of Object.values(STRUCTURES)) expect(new Set(items.map((s) => s.name)).size).toBe(items.length);
  });
  it('matrices have the right shape', () => {
    const m = STRUCTURES.Matrix.find((s) => s.name === '3 × 3 matrix')!.latex;
    expect(m.split('\\\\')).toHaveLength(3);
    expect(m.split('\\\\')[0].split('&')).toHaveLength(3);
    expect(STRUCTURES.Matrix.find((s) => s.name === 'Identity 3 × 3')!.latex).toContain('1&0&0');
  });
  it('the command list renders too (where it is a formula)', () => {
    expect(COMMANDS.length).toBeGreaterThan(10);
    for (const [cmd] of COMMANDS.filter(([c]) => !c.includes('…'))) expect(() => renders(cmd)).not.toThrow();
  });
});

describe('Unicode and LaTeX', () => {
  it('commands become characters', () => {
    expect(toUnicode('\\alpha+\\beta\\leq\\pi r^2')).toBe('α+β≤πr²');
    expect(toUnicode('\\frac{a}{b}')).toBe('\\frac{a}{b}');
    expect(toUnicode('\\sqrt{x}')).toBe('\\sqrt{x}');
  });
  it('characters become commands', () => {
    expect(toLatex('α+β≤πr²')).toBe('\\alpha+\\beta\\leq\\pi r^{2}');
    expect(toLatex('a→b')).toBe('a\\to b');
  });
  it('the round trip keeps the formula meaning (both render)', () => {
    for (const f of ['\\alpha+\\beta\\leq\\pi r^2', 'x\\to\\infty', '\\forall x\\in A']) {
      const there = toUnicode(f);
      expect(() => renders(there)).not.toThrow();
      expect(() => renders(toLatex(there))).not.toThrow();
    }
  });
  it('linear text becomes structures', () => {
    expect(linearToLatex('(a+b)/c')).toBe('\\frac{a+b}{c}');
    expect(linearToLatex('sqrt(x+1)')).toBe('\\sqrt{x+1}');
    expect(linearToLatex('sin x')).toBe('\\sin x');
    expect(() => renders(linearToLatex('(α+β)/2'))).not.toThrow();
  });
  it('normal text is escaped', () => {
    expect(normalText('if x')).toBe('\\text{if x}');
    expect(normalText('a{b}\\c')).toBe('\\text{a\\{b\\}\\textbackslash{}c}');
    expect(normalText('  ')).toBe('');
    expect(() => renders(normalText('50% off {now} a_b #1 & $5 ^ ~'))).not.toThrow();
  });
  it('justify only accepts the known values', () => {
    expect(cleanJustify('left')).toBe('left');
    expect(cleanJustify('diagonal')).toBe('center');
  });
});
