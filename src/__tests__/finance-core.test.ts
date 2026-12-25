import { describe, it, expect } from 'vitest';
import * as F from '../lib/toolkit/finance-core';

describe('loans', () => {
  it('payment, schedule and extra payments', () => {
    const p = Math.abs(F.pmt(0.06 / 12, 360, -200000)); expect(p).toBeCloseTo(1199.1, 1);
    const s = F.amortize(200000, 6, 360); expect(s.months).toBe(360); expect(s.rows[359].balance).toBeCloseTo(0, 1); expect(s.totalInterest).toBeCloseTo(231676, -2); expect(s.rows[0].interest).toBeCloseTo(1000, 1);
    const e = F.amortize(200000, 6, 360, { extra: 200 }); expect(e.months).toBeLessThan(260); expect(e.totalInterest).toBeLessThan(s.totalInterest - 60000);
    expect(F.amortize(1200, 0, 12).payment).toBeCloseTo(100, 6);
  });
  it('months to pay, loan from payment', () => { expect(F.monthsToPay(5000, 18, 200)).toBeGreaterThan(30); expect(F.monthsToPay(5000, 18, 50)).toBe(Infinity); expect(F.monthsToPay(1000, 0, 100)).toBe(10); expect(F.loanFromPayment(1199.1, 6, 360)).toBeCloseTo(200000, -2); });
  it('true APR is higher than the rate when fees apply', () => { expect(F.trueApr(10000, 6, 36, 0)).toBeCloseTo(6, 2); expect(F.trueApr(10000, 6, 36, 300)).toBeGreaterThan(7.5); });
});
describe('time value of money', () => {
  it('solves each unknown consistently', () => {
    const fv = F.solveTvm({ pv: -1000, pmt: 0, rate: 0.05, n: 10 }, 'fv'); expect(fv).toBeCloseTo(1628.89, 2);
    expect(F.solveTvm({ fv: 1628.89, rate: 0.05, n: 10 }, 'pv')).toBeCloseTo(-1000, 1); expect(F.solveTvm({ pv: -1000, fv: 1628.89, n: 10 }, 'rate')).toBeCloseTo(0.05, 4); expect(F.solveTvm({ pv: -1000, fv: 1628.89, rate: 0.05 }, 'n')).toBeCloseTo(10, 2);
    expect(F.solveTvm({ pv: 0, fv: 100000, rate: 0.06 / 12, n: 240 }, 'pmt')).toBeCloseTo(-216.4, 1);
    expect(F.solveTvm({ pv: -200000, rate: 0.06 / 12, n: 360 }, 'pmt')).toBeCloseTo(1199.1, 1); expect(F.solveTvm({ pv: 0, pmt: -100, rate: 0.01, n: 12 }, 'fv', true)).toBeGreaterThan(F.solveTvm({ pv: 0, pmt: -100, rate: 0.01, n: 12 }, 'fv', false));
  });
  it('IRR, NPV, payback', () => { expect(F.irr([-1000, 300, 400, 500])).toBeCloseTo(0.0889, 3); expect(F.npv(0.1, [-100, 110])).toBeCloseTo(0, 6); expect(F.irr([100, 200])).toBeNaN(); expect(F.paybackPeriod([-1000, 400, 400, 400])).toBeCloseTo(2.5, 6); expect(F.paybackPeriod([-1000, 100])).toBe(Infinity); });
  it('bonds', () => { expect(F.bondPrice(1000, 5, 5, 10)).toBeCloseTo(1000, 6); expect(F.bondPrice(1000, 5, 6, 10)).toBeLessThan(1000); expect(F.bondYield(1000, 5, F.bondPrice(1000, 5, 6, 10), 10)).toBeCloseTo(6, 3); });
  it('growth with deposits, tax, fees and inflation', () => { const g = F.growth(10000, 500, 7, 10); expect(g.balance).toBeCloseTo(10000 * Math.pow(1 + 0.07 / 12, 120) + 500 * ((Math.pow(1 + 0.07 / 12, 120) - 1) / (0.07 / 12)), -2); expect(F.growth(1000, 0, 10, 5, { taxPct: 20 }).balance).toBeLessThan(F.growth(1000, 0, 10, 5).balance); expect(g.real).toBe(g.balance); expect(F.growth(1000, 0, 5, 10, { inflationPct: 3 }).real).toBeLessThan(F.growth(1000, 0, 5, 10).balance); expect(F.effectiveRate(12, 12)).toBeCloseTo(12.683, 2); });
});
describe('tax & retirement', () => {
  it('2026 federal brackets', () => { const t = F.bracketTax(50000 - 16100, F.FED.single.brackets); expect(t.tax).toBeCloseTo(1240 + (33900 - 12400) * 0.12, 2); expect(t.marginal).toBe(0.12); expect(F.bracketTax(1_000_000, F.FED.joint.brackets).marginal).toBe(0.37); expect(F.bracketTax(0, F.FED.single.brackets).tax).toBe(0); });
  it('FICA', () => { expect(F.ficaTax(100000).ss).toBeCloseTo(6200, 2); expect(F.ficaTax(300000).ss).toBeCloseTo(F.SS_WAGE_BASE * 0.062, 2); expect(F.ficaTax(250000).med).toBeCloseTo(250000 * 0.0145 + 50000 * 0.009, 2); });
  it('RMD divisors', () => { expect(F.rmdDivisor(73)).toBe(26.5); expect(F.rmdDivisor(120)).toBe(4.6); expect(F.rmdDivisor(60)).toBeNaN(); });
  it('social security', () => { expect(F.pia(1000)).toBeCloseTo(900, 6); expect(F.pia(5000)).toBeCloseTo(0.9 * 1286 + 0.32 * (5000 - 1286), 6); expect(F.ssAdjust(67, 67)).toBe(1); expect(F.ssAdjust(62, 67)).toBeCloseTo(0.7, 6); expect(F.ssAdjust(70, 67)).toBeCloseTo(1.24, 6); expect(F.ssAdjust(72, 67)).toBeCloseTo(1.24, 6); });
});
describe('debts, depreciation, leases', () => {
  it('avalanche costs less interest than snowball when rates and balances differ', () => { const d = [{ name: 'A', balance: 1000, apr: 10, min: 25 }, { name: 'B', balance: 5000, apr: 24, min: 100 }]; const av = F.debtPlan(d, 500, 'avalanche'), sn = F.debtPlan(d, 500, 'snowball'); expect(av.interest).toBeLessThanOrEqual(sn.interest); expect(av.order).toHaveLength(2); expect(F.debtPlan(d, 50, 'avalanche').error).toMatch(/minimum/); });
  it('depreciation methods sum to cost − salvage', () => { for (const m of ['sl', 'ddb', 'syd'] as const) { const r = F.depreciation(10000, 1000, 5, m); expect(r[4].accumulated).toBeCloseTo(9000, 4); expect(r[4].book).toBeCloseTo(1000, 4); } expect(F.depreciation(10000, 1000, 5, 'ddb')[0].expense).toBeCloseTo(4000, 6); expect(F.depreciation(10000, 1000, 5, 'syd')[0].expense).toBeCloseTo(3000, 6); });
  it('lease', () => { expect(F.leasePayment(30000, 18000, 36, 0.0025)).toBeCloseTo(12000 / 36 + 48000 * 0.0025, 6); });
});

import { ALL_TOOLS, defaultOpts, runTool } from '../lib/toolkit/registry';
describe('finance calculators run with their defaults', () => {
  const ids = ['home-finance', 'auto-finance', 'finance-calculators', 'retirement-calculators', 'tax-calculators', 'debt-calculators', 'money-tools'];
  for (const id of ids) {
    const def = ALL_TOOLS.find(t => t.id === id)!;
    for (const m of def.modes!) {
      if (m.value === 'currency') continue;
      it(`${id} → ${m.value}`, async () => {
        const o = { ...defaultOpts(def), mode: m.value }, r = await runTool(def, def.examples?.[m.value] ?? '', o);
        expect(r.text.length).toBeGreaterThan(20); expect(r.text).not.toMatch(/NaN|undefined|Infinity/);
        expect(def.aboutByMode?.[m.value]?.text.length ?? 0).toBeGreaterThan(1);
        const NO_CHART = ['dti-none', 'pension', 'marriage', 'budget-none', 'rmd-none']; const c = r.calc; if (!NO_CHART.includes(m.value)) expect(!!(c?.donut || c?.line || c?.schedule), `${id}.${m.value} has no chart or table`).toBe(true);
      });
    }
  }
  it('known answers', async () => {
    const home = ALL_TOOLS.find(t => t.id === 'home-finance')!, o = { ...defaultOpts(home), mode: 'amort', 'amort.amount': 200000, 'amort.rate': 6, 'amort.years': 30, 'amort.extra': 0, 'amort.lump': 0 };
    expect((await runTool(home, '', o)).text).toMatch(/Monthly payment\s+\$1,199\.10/);
    const tax = ALL_TOOLS.find(t => t.id === 'tax-calculators')!, t = await runTool(tax, '', { ...defaultOpts(tax), mode: 'income', 'income.status': 'single', 'income.income': 70100, 'income.pretax': 0, 'income.itemized': 0, 'income.credits': 0, 'income.state': 0 });
    expect(t.text).toMatch(/Federal income tax\s+\$6,592/); expect(t.text).toMatch(/Marginal rate\s+22\.0%/);
    await expect(runTool(tax, '', { ...defaultOpts(tax), mode: 'sales', 'sales.dir': 'rate', 'sales.amount': 0 })).rejects.toThrow();
  });
});

describe('income tax by country', () => {
  it('Australia 2026–27', () => { const t = F.taxAU(100000); expect(t.tax).toBeCloseTo((45000 - 18200) * 0.15 + (100000 - 45000) * 0.3, 2); expect(t.extra[0].amount).toBeCloseTo(2000, 2); expect(F.taxAU(18000).total).toBe(0); expect(F.taxAU(250000).marginal).toBeCloseTo(0.47, 6); expect(F.taxAU(100000, 20000).taxable).toBe(80000); });
  it('Australian Medicare levy follows the ATO low-income thresholds', () => { expect(F.auMedicare(28011)).toBe(0); expect(F.auMedicare(30000)).toBeCloseTo(198.9, 2); expect(F.auMedicare(35013)).toBeCloseTo(700.2, 1); expect(F.auMedicare(50000)).toBeCloseTo(1000, 2); });
  it('UK 2026–27', () => { const t = F.taxUK(50000); expect(t.tax).toBeCloseTo((50000 - 12570) * 0.2, 2); expect(t.extra[0].amount).toBeCloseTo((50000 - 12570) * 0.08, 2); expect(F.taxUK(12570).total).toBe(0);
    const hi = F.taxUK(125140, 0, false); expect(hi.taxable).toBeCloseTo(125140, 2); expect(hi.tax).toBeCloseTo(37700 * 0.2 + (125140 - 37700) * 0.4, 2); expect(F.taxUK(110000, 0, false).marginal).toBe(0.6); expect(F.taxUK(60000, 10, false).taxable).toBeCloseTo(60000 * 0.9 - 12570, 2); });
  it('India FY 2026–27', () => { const a = F.taxIN(1275000, { regime: 'new', salaried: true }); expect(a.taxable).toBe(1200000); expect(a.total).toBe(0); const b = F.taxIN(1500000, { regime: 'new', salaried: true }); expect(b.tax).toBeCloseTo(60000 + 0.15 * 225000 - 0 > 0 ? (20000 + 40000 + (1425000 - 1200000) * 0.15) : 0, 2); expect(b.extra.at(-1)!.amount).toBeCloseTo(b.tax * 0.04, 2);
    const o = F.taxIN(1000000, { regime: 'old', age: 'under60', salaried: true, deductions: 150000 }); expect(o.taxable).toBe(800000); expect(o.tax).toBeCloseTo(12500 + 0.2 * 300000, 2); expect(F.taxIN(450000, { regime: 'old', salaried: false }).total).toBe(0);
    expect(F.taxIN(1210000, { regime: 'new', salaried: false }).tax).toBeCloseTo(10000, 2); expect(F.taxIN(60_000_000, { regime: 'new' }).extra[0].label).toContain('25%'); });
});

describe('income tax calculator by country', () => {
  const tax = ALL_TOOLS.find(t => t.id === 'tax-calculators')!, run = (country: string, o: Record<string, unknown> = {}) => runTool(tax, '', { ...defaultOpts(tax), mode: 'income', country, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`income.${k}`, v])) });
  it('each built-in country uses its own rules and currency', async () => {
    const au = await run('AU'); expect(au.text).toMatch(/Medicare levy/); expect(au.text).toContain('$');
    const uk = await run('GB'); expect(uk.text).toContain('£'); expect(uk.text).toMatch(/National Insurance/);
    const inr = await run('IN', { income: 5000000 }); expect(inr.text).toContain('₹'); expect(inr.text).toMatch(/cess/); expect(inr.text).toMatch(/\d{2},\d{2},\d{3}/); // Indian digit grouping
    expect((await run('IN', { in_regime: 'old' })).calc?.schedule).toBeTruthy(); expect((await run('US')).text).toMatch(/Federal income tax/);
  });
  it('any other country takes the bands you enter and formats in its own currency', async () => {
    const de = await run('DE', { income: 60000, pretax: 0, bands: '12000:0, 50000:30, :42', allowance: 0, social: 20 }); expect(de.text).toMatch(/€/); expect(de.text).toMatch(/Social contributions/); expect(de.text).toMatch(/Marginal rate\s+62\.0%/);
    const jp = await run('JP', { income: 5000000, pretax: 0, bands: '1950000:5, 3300000:10, :20', allowance: 480000, social: 0 }); expect(jp.text).toMatch(/￥|¥/);
    await expect(run('FR', { bands: 'nonsense' })).rejects.toThrow(/Could not read/); await expect(run('FR', { bands: '100:10, 50:20' })).rejects.toThrow(/increase/);
  });
  it('sales tax uses the country standard rate and name', async () => {
    const st = (country: string, o: Record<string, unknown>) => runTool(tax, '', { ...defaultOpts(tax), mode: 'sales', country, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`sales.${k}`, v])) });
    expect((await st('DE', { dir: 'add', rateMode: 'std', amount: 100 })).text).toMatch(/119,00/); expect((await st('GB', { dir: 'remove', rateMode: 'std', amount: 120 })).text).toMatch(/£100\.00/); expect((await st('US', { dir: 'add', rateMode: 'std', amount: 100 })).text).toMatch(/no single national rate/);
    expect((await st('AU', { dir: 'add', rateMode: 'std', amount: 100 })).text).toMatch(/GST/);
  });
  it('property tax projects the yearly bill', async () => { const r = await runTool(tax, '', { ...defaultOpts(tax), mode: 'property', country: 'GB', 'property.value': 300000, 'property.rate': 1, 'property.years': 5 }); expect(r.text).toMatch(/£3,000\.00/); expect(r.calc?.line).toBeTruthy(); });
});
