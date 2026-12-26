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
    // checked by hand on 25 Dec 2026 (payment formula P·r ÷ (1 − (1 + r)^−n), and the rules each tool names)
    // interest added daily, as card companies do: (1 + 22.9%/365)^(365/12) − 1 = 1.926% a month
    { name: 'credit card payoff: interest actually paid', tool: 'debt-calculators', mode: 'card', expect: ['3 y 1 m', '$2,604.22', 'added daily'] },
    { name: 'repayment time: interest at the payment given', tool: 'debt-calculators', mode: 'repay', opts: { 'repay.solve': 'time', 'repay.pay': 500 }, expect: ['$2,651.65'] },
    { name: 'refinance payments', tool: 'home-finance', mode: 'refi', expect: ['$1,719.54', '$1,458.93'] },
    { name: 'FHA payment with financed upfront premium', tool: 'home-finance', mode: 'fha', expect: ['$2,115.98', '$154.80'] },
    { name: 'VA payment with funding fee', tool: 'home-finance', mode: 'va', expect: ['$2,515.82', '2.15%'] },
    { name: 'debt-to-income', tool: 'home-finance', mode: 'dti', expect: ['24.0%', '33.6%'] },
    { name: 'auto loan', tool: 'auto-finance', mode: 'loan', expect: ['$613.58', '$30,840'] },
    { name: 'auto lease', tool: 'auto-finance', mode: 'lease', expect: ['$436.32', '6.00%'] },
    { name: 'auto loan down payment above the price', tool: 'auto-finance', mode: 'loan', opts: { 'loan.down': 40000 }, expect: [/more than the car costs/] },
    { name: 'finance solver future value', tool: 'finance-calculators', mode: 'tvm', expect: ['$50,969.84'] },
    { name: 'bond price', tool: 'finance-calculators', mode: 'bond', expect: ['$1,039.91'] },
    { name: 'savings with deposits', tool: 'finance-calculators', mode: 'savings', expect: ['$53,194'] },
    { name: 'required minimum distribution', tool: 'retirement-calculators', mode: 'rmd', expect: ['24.6', '$20,325.20'] },
    { name: 'stock gain shows money', tool: 'money-tools', mode: 'stock', expect: ['$1,190.00', '$5,005.00'] },
    { name: 'APR asks for fees below the loan', tool: 'home-finance', mode: 'apr', opts: { 'apr.fees': 400000 }, expect: [/fees must be less than the loan amount/] },
  ],
  chemistry: [
    { name: 'dilution', tool: 'solutions-lab', mode: 'solution-calculators--dil', expect: ['41.67'] },
    { name: 'dilution cannot concentrate', tool: 'solutions-lab', mode: 'solution-calculators--dil', opts: { 'solution-calculators--dil.c1': '1', 'solution-calculators--dil.c2': '12' }, expect: [/can only lower the concentration/] },
    { name: 'negative concentration refused', tool: 'solutions-lab', mode: 'solution-calculators--dil', opts: { 'solution-calculators--dil.c1': '-3' }, expect: [/can't be negative/] },
    // 37% HCl, density 1.18 g/mL: 11.98 mol/L; 41.75 mL for 500 mL of 1 M
    { name: 'stock wizard', tool: 'solutions-lab', mode: 'solution-calculators--wizard', expect: ['11.98', '41.75 mL'] },
    // CO₂, 1 mol in 0.5 L at 300 K: 39.22 atm (van der Waals), 49.23 atm ideal
    { name: 'van der Waals', tool: 'physical-chemistry', mode: 'gas-laws--vdw', expect: ['39.22 atm', '49.23 atm'] },
    { name: 'Nernst', tool: 'physical-chemistry', mode: 'electrochemistry--nernst', expect: ['1.1592 V'] },
    { name: 'electrolysis', tool: 'physical-chemistry', mode: 'electrochemistry--electrolysis', expect: ['2.371 g'] },
    { name: 'temperature below 0 K refused', tool: 'physical-chemistry', mode: 'thermochemistry--gibbs', opts: { 'thermochemistry--gibbs.t': '-5' }, expect: [/above 0 K/] },
    { name: 'PbI₂ solubility', tool: 'analysis-spectroscopy', mode: 'solubility-tools--ksp', expect: ['0.001348 mol/L'] },
    // H₂O 18.015, C₆H₁₂O₆ 180.156 g/mol (IUPAC standard atomic weights)
    { name: 'molar mass', tool: 'stoichiometry-tools', mode: 'molar-mass--molar', input: 'H2O\nC6H12O6', expect: [/18\.01[45]/, /180\.1[56]/] },
    // 10 g NaCl ÷ 58.44 g/mol = 0.1711 mol
    { name: 'grams to moles', tool: 'stoichiometry-tools', mode: 'molar-mass--moles', expect: [/0\.171/] },
    // 0.1 M acetic acid, pKa 4.76: pH 2.88
    { name: 'weak acid pH', tool: 'acids-titration', mode: 'ph-buffer-tools--ph', expect: [/2\.8[78]/] },
    // 0.01 M HCl: pH 2.00
    { name: 'strong acid pH', tool: 'acids-titration', mode: 'ph-buffer-tools--ph', opts: { 'ph-buffer-tools--ph.kind': 'sa', 'ph-buffer-tools--ph.c': 0.01 }, expect: [/pH\s+2\.000?\b/] },
  ],
  security: [
    // Vigenère, key LEMON: ATTACK AT DAWN → LXFOPV EF RNHR (the textbook example)
    { name: 'Vigenère', tool: 'classic-ciphers', mode: 'vigenere', input: 'Attack at dawn', expect: ['Lxfopv ef rnhr'] },
    // Atbash mirrors the alphabet: HELLO → SVOOL
    { name: 'Atbash', tool: 'classic-ciphers', mode: 'atbash', input: 'HELLO', expect: ['SVOOL'] },
    // CVSS 3.1 AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H scores 9.8, Critical (FIRST's own example)
    { name: 'CVSS 3.1 base score', tool: 'security-analysis', mode: 'cvss', opts: { 'cvss.AV': 'N', 'cvss.AC': 'L', 'cvss.PR': 'N', 'cvss.UI': 'N', 'cvss.S': 'U', 'cvss.C': 'H', 'cvss.I': 'H', 'cvss.A': 'H' }, expect: ['9.8', /Critical/] },
    // MD5 of "password" is 32 hex digits, identified as MD5
    { name: 'hash identifier', tool: 'security-analysis', mode: 'hash', input: '5f4dcc3b5aa765d61d8327deb882cf99', expect: ['MD5'] },
    // Cryptopals set 1, challenge 3: single-byte XOR with key 'X' (0x58)
    { name: 'single-byte XOR', tool: 'security-analysis', mode: 'xor', expect: [/Cooking MC's like a pound of bacon/] },
    // IPv4 192.168.0.1 → 192.168.0.199, UDP 8080 → 53
    { name: 'packet decoder', tool: 'security-analysis', mode: 'packet', expect: ['192.168.0.1', '192.168.0.199', /8080/, /\b53\b/] },
  ],
  hardware: [
    { name: 'LM317 output', tool: 'power-batteries', mode: 'power-design--regs', expect: ['13.870 V'] },
    { name: 'linear regulator needs Vin above Vout', tool: 'power-batteries', mode: 'power-design--regs', opts: { 'power-design--regs.type': 'lin', 'power-design--regs.vin': '4', 'power-design--regs.vout': '5' }, expect: [/input voltage above the output/] },
    { name: 'buck converter', tool: 'power-batteries', mode: 'power-design--conv', expect: ['41.7%', '9.722 µH', '3 µF'] },
    { name: '555 astable', tool: 'circuit-design', mode: 'electronics-calculators--t555', expect: ['68.71 Hz'] },
    { name: 'NTC thermistor', tool: 'circuit-design', mode: 'analog-design--sensors', expect: ['41.46 °C'] },
    { name: 'series RLC impedance', tool: 'circuit-design', mode: 'electronics-calculators--react', expect: ['1.532 kΩ', '-86.26°'] },
    { name: 'UART divisor', tool: 'digital-embedded', mode: 'mcu-timing--baud', expect: ['111111.11', '-3.55%'] },
    { name: 'cache bits', tool: 'pc-hardware', mode: 'computer-hardware-calculators--cache', expect: ['6 / 6 / 20', '1.25 KiB'] },
    { name: 'PCB trace width (IPC-2221)', tool: 'components-wiring', mode: 'electronics-calculators--trace', expect: ['11.8 mil'] },
    { name: 'negative resistance refused', tool: 'circuit-design', mode: 'electronics-calculators--ohm', opts: { 'electronics-calculators--ohm.r': '-470' }, expect: [/can't be negative/] },
    { name: 'letters refused', tool: 'circuit-design', mode: 'electronics-calculators--divider', opts: { 'electronics-calculators--divider.load': 'ten' }, expect: [/Enter a number/] },
    { name: 'SI shorthand accepted', tool: 'circuit-design', mode: 'electronics-calculators--rc', opts: { 'electronics-calculators--rc.r': '4k7' }, expect: [/τ/] },
    { name: 'ADC reading above full scale refused', tool: 'digital-embedded', mode: 'electronics-calculators--adc', opts: { 'electronics-calculators--adc.code': 5000 }, expect: [/reads 0 to 4,095/] },
    { name: 'whole number of LEDs', tool: 'circuit-design', mode: 'electronics-calculators--led', opts: { 'electronics-calculators--led.n': 1.4 }, expect: ['150 Ω'] },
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
      // exact or NIST SP 811 factors
      const q = (id: string) => all.find(x => x.id === id)!;
      const cases: [string, string, string, number][] = [
        ['mass', 'lb', 'kg', 0.45359237], ['mass', 'oz', 'g', 28.349523125], ['volume', 'gal', 'L', 3.785411784],
        ['area', 'ft²', 'm²', 0.09290304], ['area', 'ac', 'm²', 4046.8564224], ['length', 'nmi', 'm', 1852],
        ['speed', 'mph', 'km/h', 1.609344], ['pressure', 'psi', 'kPa', 6.894757293], ['pressure', 'atm', 'Pa', 101325],
        ['energy', 'kWh', 'MJ', 3.6], ['energy', 'cal', 'J', 4.184], ['energy', 'BTU', 'J', 1055.05585262], ['power', 'hp', 'W', 745.69987158],
      ];
      for (const [id, a, b, f] of cases) expect(convert(q(id), 1, a, b), `${a} → ${b}`).toBeCloseTo(f, 6);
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
