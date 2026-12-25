// Calculator results checked against reference values worked out by hand or from standard tables.
// Run per app like the other e2e checks: FLAVOR=business npx vitest run -c vitest.e2e.config.ts e2e/reference-values.test.ts
import { describe, it, expect } from 'vitest';
import { loadToolDef } from '../src/lib/toolkit/loader';
import { defaultOpts, runTool } from '../src/lib/toolkit/run';
import { convert } from '../src/lib/toolkit/units-core';
import * as U from '../src/lib/toolkit/units-data';
import { polyfill } from './shell-sweep';

const flavor = process.env.FLAVOR || 'units';
type Case = { name: string; tool: string; mode: string; opts?: Record<string, unknown>; input?: string; expect: (string | RegExp)[] };
const pay = (P: number, aprPct: number, months: number) => { const r = aprPct / 1200; return (P * r) / (1 - Math.pow(1 + r, -months)); };
const money = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CASES: Record<string, Case[]> = {
  business: [
    // $320,000 (400,000 less 20%) at 6.5% for 30 years: $2,022.62 a month
    { name: 'mortgage principal and interest', tool: 'home-finance', mode: 'mortgage', opts: { 'mortgage.costs': false }, expect: [money(pay(320000, 6.5, 360))] },
    // personal loan $20,000 at 10.5% over 60 months: $429.88 a month
    { name: 'loan payment', tool: 'debt-calculators', mode: 'loan', expect: [money(pay(20000, 10.5, 60))] },
    // $10,000 at 5% compounded monthly for 10 years: $16,470.09
    { name: 'future value', tool: 'finance-calculators', mode: 'fvpv', expect: [money(10000 * Math.pow(1 + 0.05 / 12, 120))] },
    // $10,000 to $18,000 in 50 years: 1.176% a year (monthly compounding); was 12,000% before the fix
    { name: 'rate needed over 50 years', tool: 'finance-calculators', mode: 'rate', opts: { 'rate.years': 50 }, expect: ['1.176%'] },
    { name: 'APR asks for fees below the loan', tool: 'home-finance', mode: 'apr', opts: { 'apr.fees': 400000 }, expect: [/fees must be less than the loan amount/] },
  ],
  chemistry: [
    // H₂O 18.015, C₆H₁₂O₆ 180.156 g/mol (IUPAC standard atomic weights)
    { name: 'molar mass', tool: 'stoichiometry-tools', mode: 'molar-mass--molar', input: 'H2O\nC6H12O6', expect: [/18\.01[45]/, /180\.1[56]/] },
    // 10 g NaCl ÷ 58.44 g/mol = 0.1711 mol
    { name: 'grams to moles', tool: 'stoichiometry-tools', mode: 'molar-mass--moles', expect: [/0\.171/] },
    // 0.1 M acetic acid, pKa 4.76: pH 2.88
    { name: 'weak acid pH', tool: 'acids-titration', mode: 'ph-buffer-tools--ph', expect: [/2\.8[78]/] },
    // 0.01 M HCl: pH 2.00
    { name: 'strong acid pH', tool: 'acids-titration', mode: 'ph-buffer-tools--ph', opts: { 'ph-buffer-tools--ph.kind': 'sa', 'ph-buffer-tools--ph.c': 0.01 }, expect: [/pH\s+2\.000?\b/] },
  ],
  hardware: [
    // 12 V across 470 Ω: 25.53 mA, 306.4 mW
    { name: "Ohm's law", tool: 'circuit-design', mode: 'electronics-calculators--ohm', expect: [/25\.5\d? ?mA/, /306(\.\d)? ?mW/] },
    // 12 V × 4.7k ÷ (10k + 4.7k) = 3.8367 V
    { name: 'voltage divider', tool: 'circuit-design', mode: 'electronics-calculators--divider', expect: ['3.8367 V'] },
    { name: 'divider ratio at 0 V', tool: 'circuit-design', mode: 'electronics-calculators--divider', opts: { 'electronics-calculators--divider.vin': 0 }, expect: ['0.3197'] },
    // 255 = FF = 377 octal = 1111 1111
    { name: 'base converter', tool: 'digital-embedded', mode: 'number-systems--convert', expect: [/0xFF\b/, /0o377\b/, /1111 ?1111/] },
    // (5 − 2) V ÷ 20 mA = 150 Ω
    { name: 'LED resistor', tool: 'circuit-design', mode: 'electronics-calculators--led', expect: [/150 ?Ω/] },
  ],
};

describe(`${flavor}Flow reference values`, () => {
  if (flavor === 'units') {
    it('unit conversions match the defined factors', () => {
      const all = Object.values(U).filter((x): x is typeof U.LENGTH => !!x && typeof x === 'object' && 'units' in (x as object));
      const len = all.find(x => x.id === 'length'), tmp = all.find(x => x.id === 'temperature');
      expect(len && tmp).toBeTruthy();
      expect(len && convert(len, 1, 'in', 'cm')).toBeCloseTo(2.54, 10);
      expect(len && convert(len, 1, 'mi', 'km')).toBeCloseTo(1.609344, 10);
      expect(tmp && convert(tmp, 100, 'C', 'F')).toBeCloseTo(212, 10);
      expect(tmp && convert(tmp, 0, 'K', 'C')).toBeCloseTo(-273.15, 10);
    });
    return;
  }
  for (const c of CASES[flavor] ?? []) {
    it(c.name, async () => {
      polyfill();
      const d = await loadToolDef(c.tool);
      let text = '';
      try {
        const r = await runTool(d, c.input ?? d.examples?.[c.mode] ?? d.example ?? '', { ...defaultOpts(d), mode: c.mode, ...c.opts });
        text = JSON.stringify({ t: r.text, c: r.calc, s: r.stats });
      } catch (e) { text = e instanceof Error ? e.message : String(e); }
      for (const want of c.expect) typeof want === 'string' ? expect(text).toContain(want) : expect(text).toMatch(want);
    });
  }
});
