// Professional mode in the tools: tax years, tolerance ranges, molar mass uncertainty and "How this was worked out".
// Every check computes the expected answer itself, and the mode-off checks prove nothing changes for everyone else.
import { describe, it, expect, vi, afterEach } from 'vitest';
vi.setConfig({ testTimeout: 60000 });
import { getTool, defaultOpts, runTool } from '../lib/toolkit/registry';
import { setRegion } from '../lib/toolkit/countries';
import { bracketTax, FED_YEARS, AU_YEARS } from '../lib/toolkit/finance-core';
import type { ToolOutput } from '../lib/toolkit/types';

type O = Record<string, string | number | boolean>;
async function run(id: string, mode: string, set: O = {}, input = '', pro = false): Promise<ToolOutput> {
  const def = getTool(id)!; const full = def.modes?.find(m => m.value === mode || m.value.endsWith('--' + mode))?.value ?? mode;
  const o: O = { ...defaultOpts(def), mode: full };
  for (const [k, v] of Object.entries(set)) o[k === 'country' ? k : `${full}.${k}`] = v;
  if (pro) o.__pro = true;
  return runTool(def, input, o);
}
const stat = (r: ToolOutput, k: string) => [...(r.calc?.headline ? [[r.calc.headline.label, r.calc.headline.value]] : []), ...(r.calc?.tables?.flatMap(t => t.rows.map(x => x.cells)) ?? [])].find(c => c[0] === k)?.[1];
const money = (x: number) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
afterEach(() => setRegion('US'));

describe('tax year picker', () => {
  it('uses each year’s IRS brackets and standard deduction', async () => {
    setRegion('US');
    for (const year of [2025, 2026, 2027]) {
      const f = FED_YEARS[year].single, taxable = 95000 - 6000 - f.std, expected = bracketTax(taxable, f.brackets).tax;
      const r = await run('tax-calculators', 'income', { country: 'US', income: 95000, pretax: 6000, status: 'single', year: String(year) }, '', true);
      expect(stat(r, 'Federal income tax'), String(year)).toBe(money(expected));
      expect(r.calc?.schedule?.title).toContain(`United States ${year}`);
    }
    // hand check for 2027 single: taxable 95,000 − 6,000 − 16,600 = 72,400
    expect(bracketTax(72400, FED_YEARS[2027].single.brackets).tax).toBeCloseTo(1280 + 0.12 * (52025 - 12800) + 0.22 * (72400 - 52025), 6);
  });
  it('uses Australia’s 2025–26 16% rate and the 2026–27 15% rate', async () => {
    setRegion('AU');
    for (const [year, rate] of [[2025, 0.16], [2026, 0.15]] as const) {
      const r = await run('tax-calculators', 'income', { country: 'AU', income: 60000, pretax: 0, au_ded: 0, au_med: false, year: String(year) }, '', true);
      const expected = (45000 - 18200) * rate + (60000 - 45000) * 0.3;
      expect(stat(r, 'Income tax')).toBe(money(expected)); expect(bracketTax(60000, AU_YEARS[year]).tax).toBeCloseTo(expected, 6);
      expect(r.calc?.schedule?.title).toContain(`Australia ${year}–${String(year + 1).slice(2)}`);
    }
  });
  it('says so when a country has not published a year yet', async () => {
    setRegion('AU');
    await expect(run('tax-calculators', 'income', { country: 'AU', income: 60000, year: '2027' }, '', true)).rejects.toThrow(/hasn't published its 2027–28 rates/);
  });
  it('with the mode off the result is exactly the current year', async () => {
    setRegion('US');
    const off = await run('tax-calculators', 'income', { country: 'US', income: 95000, pretax: 6000, status: 'single' });
    const on2026 = await run('tax-calculators', 'income', { country: 'US', income: 95000, pretax: 6000, status: 'single', year: '2026' }, '', true);
    expect(off.text).toBe(on2026.text);
  });
});

describe('tolerance ranges', () => {
  it('555 astable: the frequency range is the true worst case and the nominal value sits inside it', async () => {
    const r = await run('circuit-design', 't555', { r1: 1, u1: '1e3', r2: 10, u2: '1e3', c: 1, uc: '1e-6', tolr: 5, tolc: 10 }, '', true);
    const f = (a: number, b: number, c: number) => 1 / (0.693 * (a + 2 * b) * c);
    const lo = f(1050, 10500, 1.1e-6), hi = f(950, 9500, 0.9e-6);
    const row = stat(r, 'Frequency with ±5% R, ±10% C')!;
    const [a, b] = row.split(' – ');
    const hz = (s: string) => Number(s.replace(/\s?Hz$/, '').replace(/\s?k$/, 'e3'));
    expect(hz(a)).toBeCloseTo(lo, 1); expect(hz(b)).toBeCloseTo(hi, 1);
    expect(lo).toBeLessThan(f(1000, 10000, 1e-6)); expect(hi).toBeGreaterThan(f(1000, 10000, 1e-6));
  });
  it('voltage divider and LED: ranges match a direct calculation', async () => {
    const d = await run('circuit-design', 'divider', { vin: 12, r1: 10, u1: '1e3', r2: 4.7, u2: '1e3', load: '', tolr: 1 }, '', true);
    const v = (r1: number, r2: number) => (12 * r2) / (r1 + r2);
    expect(stat(d, 'Output with ±1% resistors')).toBe(`${v(10100, 4653).toFixed(4)} – ${v(9900, 4747).toFixed(4)} V`);
    const l = await run('circuit-design', 'led', { vs: 5, vf: 2, ma: 20, n: 1, series: 'E12', tolr: 5 }, '', true);
    expect(stat(l, 'LED current with a ±5% resistor')).toBe(`${(3 / (150 * 1.05) * 1000).toFixed(1)} – ${(3 / (150 * 0.95) * 1000).toFixed(1)} mA`);
  });
  it('RC: τ range is R and C at their limits', async () => {
    const r = await run('circuit-design', 'rc', { kind: 'rc', r: 10, ur: '1e3', c: 100, uc: '1e-9', tolr: 5, tolc: 10 }, '', true);
    expect(stat(r, 'τ with ±5% R, ±10% C')).toBe('855 µs – 1.155 ms');
  });
  it('with the mode off no range rows appear and the rest is unchanged', async () => {
    const off = await run('circuit-design', 't555', { r1: 1, u1: '1e3', r2: 10, u2: '1e3', c: 1, uc: '1e-6' });
    expect(off.text).not.toMatch(/±5% R/); expect(off.calc?.working).toBeUndefined();
    const on = await run('circuit-design', 't555', { r1: 1, u1: '1e3', r2: 10, u2: '1e3', c: 1, uc: '1e-6' }, '', true);
    expect(stat(on, 'Frequency')).toBe(stat(off, 'Frequency'));
  });
});

describe('how it was worked out', () => {
  it('555 steps use the same numbers as the result', async () => {
    const r = await run('circuit-design', 't555', { r1: 2.2, u1: '1e3', r2: 47, u2: '1e3', c: 10, uc: '1e-9' }, '', true);
    expect(r.calc?.working?.steps.join(' ')).toContain(stat(r, 'Frequency')!);
    // the step's own arithmetic gives the shown frequency: f = 1 ÷ (0.693 × (R1 + 2·R2) × C)
    const step = r.calc!.working!.steps.find(x => x.startsWith('f = '))!;
    expect(step).toMatch(/^f = 1 ÷ \(0\.693 × 96\.2 kΩ × 10 nF\) = /);
    const f = 1 / (0.693 * 96200 * 10e-9), shown = stat(r, 'Frequency')!, v = Number(shown.split(' ')[0]) * (shown.includes('kHz') ? 1e3 : 1);
    expect(v).toBeCloseTo(f, 0); expect(step.endsWith(shown)).toBe(true);
  });
  it('molar mass: steps add up to the headline, and the uncertainty is in the result', async () => {
    const r = await run('stoichiometry-tools', 'molar', {}, 'NaCl', true);
    const head = stat(r, 'Molar mass')!; expect(r.calc?.working?.steps.at(-2)).toBe(`M = ${head}`);
    // Na 22.989 769 28(2) + Cl midpoint of [35.446, 35.457] = 58.441 269 28; u = 0.0055 ÷ √3 = 0.0032
    expect(head).toBe('58.4413 g/mol'); expect(stat(r, 'Molar mass ± u (k = 1)')).toBe('58.4413 ± 0.0032 g/mol');
    const pct = r.calc!.tables!.find(t => t.title === 'Mass contribution')!.rows.map(x => parseFloat(x.cells[4]));
    expect(pct.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 1);
    const tc = await run('stoichiometry-tools', 'molar', {}, 'KTcO4', true);
    expect(stat(tc, 'Uncertainty')).toMatch(/Tc has no standard atomic weight/);
    const off = await run('stoichiometry-tools', 'molar', {}, 'NaCl');
    expect(off.calc?.working).toBeUndefined(); expect(stat(off, 'Molar mass ± u (k = 1)')).toBeUndefined();
  });
});
