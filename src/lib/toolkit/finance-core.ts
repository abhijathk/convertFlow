// Pure financial maths (no UI). Rates are annual percentages unless a name says otherwise.

export const monthlyRate = (aprPct: number) => aprPct / 100 / 12;
/** Level payment for a loan; `r` is the periodic rate. */
export function pmt(r: number, n: number, pv: number, fv = 0, due = false): number {
  if (n <= 0) return NaN; if (r === 0) return -(pv + fv) / n;
  const g = Math.pow(1 + r, n), p = (-(pv * g + fv) * r) / (g - 1); return due ? p / (1 + r) : p;
}
export interface Row { n: number; payment: number; interest: number; principal: number; balance: number }
export interface Schedule { rows: Row[]; payment: number; totalInterest: number; totalPaid: number; months: number }
/** Monthly amortisation with optional extra principal each month and one-off lump sum at month `lumpAt`. */
export function amortize(principal: number, aprPct: number, months: number, o: { extra?: number; lump?: number; lumpAt?: number } = {}): Schedule {
  const r = monthlyRate(aprPct), base = Math.abs(pmt(r, months, -principal)), rows: Row[] = []; let bal = principal, totalInterest = 0, paid = 0;
  for (let n = 1; n <= months + 600 && bal > 0.005; n++) {
    const interest = bal * r; let pay = Math.min(bal + interest, base + (o.extra ?? 0) + (o.lumpAt === n ? o.lump ?? 0 : 0));
    if (pay <= interest && r > 0 && n > months) break; const pr = pay - interest; bal = Math.max(0, bal - pr); totalInterest += interest; paid += pay; rows.push({ n, payment: pay, interest, principal: pr, balance: bal });
  }
  return { rows, payment: base, totalInterest, totalPaid: paid, months: rows.length };
}
/** Months to repay a balance with a fixed payment (Infinity if the payment never covers the interest). */
export function monthsToPay(balance: number, aprPct: number, payment: number): number {
  const r = monthlyRate(aprPct); if (balance <= 0) return 0; if (r === 0) return Math.ceil(balance / payment); if (payment <= balance * r) return Infinity;
  return Math.ceil(-Math.log(1 - (balance * r) / payment) / Math.log(1 + r));
}
/** Highest loan for a payment. */
export const loanFromPayment = (payment: number, aprPct: number, months: number) => { const r = monthlyRate(aprPct); return r === 0 ? payment * months : (payment * (1 - Math.pow(1 + r, -months))) / r; };

export type TvmVar = 'pv' | 'fv' | 'pmt' | 'rate' | 'n';
export interface Tvm { pv: number; fv: number; pmt: number; rate: number; n: number } // rate = periodic rate (fraction)
const fvOf = (t: Tvm, due: boolean) => (t.rate === 0 ? -(t.pv + t.pmt * t.n) : -(t.pv * Math.pow(1 + t.rate, t.n) + t.pmt * (1 + (due ? t.rate : 0)) * ((Math.pow(1 + t.rate, t.n) - 1) / t.rate)));
/** Solve one unknown of the time-value-of-money equation. Cash out is negative (like a spreadsheet). */
export function solveTvm(t: Partial<Tvm>, v: TvmVar, due = false): number {
  const T = { pv: 0, fv: 0, pmt: 0, rate: 0, n: 0, ...t } as Tvm;
  if (v === 'fv') return fvOf(T, due);
  if (v === 'pv') { if (T.rate === 0) return -(T.fv + T.pmt * T.n); const g = Math.pow(1 + T.rate, T.n); return -(T.fv + T.pmt * (1 + (due ? T.rate : 0)) * ((g - 1) / T.rate)) / g; }
  if (v === 'pmt') { if (T.rate === 0) return -(T.pv + T.fv) / T.n; const g = Math.pow(1 + T.rate, T.n); return -(T.fv + T.pv * g) / ((1 + (due ? T.rate : 0)) * ((g - 1) / T.rate)); }
  if (v === 'n') { if (T.rate === 0) return -(T.pv + T.fv) / T.pmt; const pm = T.pmt * (1 + (due ? T.rate : 0)), a = pm - T.fv * T.rate, b = pm + T.pv * T.rate; if (b === 0 || a / b <= 0) return NaN; return Math.log(a / b) / Math.log(1 + T.rate); }
  // rate: bisection on f(rate) = fvOf - fv
  // over many periods (n = 600 months) a high rate overflows (1 + r)^n to Infinity, and Infinity × 0 deposits gives NaN,
  // which stalled the search at its top end (a 12,000% answer); start from the highest rate that still gives a number
  let lo = -0.99, hi = 10; const f = (r: number) => fvOf({ ...T, rate: r }, due) - T.fv;
  while (!Number.isFinite(f(hi)) && hi > 1e-6) hi /= 2;
  let flo = f(lo), fhi = f(hi); if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) { lo = 1e-9; flo = f(lo); if (flo * fhi > 0) return NaN; }
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2, fm = f(mid); if (Math.abs(fm) < 1e-9) return mid; if (flo * fm < 0) { hi = mid; } else { lo = mid; flo = fm; } } return (lo + hi) / 2;
}
export const npv = (rate: number, flows: number[]) => flows.reduce((s, c, i) => s + c / Math.pow(1 + rate, i), 0);
export function irr(flows: number[]): number {
  if (!(flows.some(f => f < 0) && flows.some(f => f > 0))) return NaN; let lo = -0.9999, hi = 1; while (npv(hi, flows) > 0 && hi < 1e6) hi *= 2; let flo = npv(lo, flows);
  for (let i = 0; i < 300; i++) { const mid = (lo + hi) / 2, fm = npv(mid, flows); if (Math.abs(fm) < 1e-10) return mid; if (flo * fm < 0) hi = mid; else { lo = mid; flo = fm; } } return (lo + hi) / 2;
}
export function paybackPeriod(flows: number[]): number {
  let cum = 0; for (let i = 0; i < flows.length; i++) { const prev = cum; cum += flows[i]; if (cum >= 0 && i > 0) return i - 1 + (flows[i] === 0 ? 0 : -prev / flows[i]); } return Infinity;
}
/** Bond price from yield (annual coupons freq times a year). */
export function bondPrice(face: number, couponPct: number, ytmPct: number, years: number, freq = 2): number {
  const n = Math.round(years * freq), c = (face * couponPct) / 100 / freq, y = ytmPct / 100 / freq; if (y === 0) return c * n + face; return (c * (1 - Math.pow(1 + y, -n))) / y + face / Math.pow(1 + y, n);
}
export function bondYield(face: number, couponPct: number, price: number, years: number, freq = 2): number {
  let lo = -0.5, hi = 1; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (bondPrice(face, couponPct, mid * 100, years, freq) > price) lo = mid; else hi = mid; } return ((lo + hi) / 2) * 100;
}
/** Future value of a lump sum plus regular deposits with a tax drag and fee drag applied to the rate. */
export function growth(start: number, deposit: number, aprPct: number, years: number, o: { perYear?: number; depositsPerYear?: number; taxPct?: number; feePct?: number; inflationPct?: number } = {}) {
  const net = aprPct * (1 - (o.taxPct ?? 0) / 100) - (o.feePct ?? 0), m = o.depositsPerYear ?? 12, steps = Math.round(years * 12), r = Math.pow(1 + net / 100 / (o.perYear ?? 12), (o.perYear ?? 12) / 12) - 1; let bal = start, contributed = start; const per = deposit * (m / 12);
  const rows: { year: number; balance: number; contributed: number }[] = [];
  for (let i = 1; i <= steps; i++) { bal = bal * (1 + r) + per; contributed += per; if (i % 12 === 0 || i === steps) rows.push({ year: +(i / 12).toFixed(2), balance: bal, contributed }); }
  const real = o.inflationPct ? bal / Math.pow(1 + o.inflationPct / 100, years) : bal; return { balance: bal, contributed, interest: bal - contributed, real, rows };
}
export const effectiveRate = (aprPct: number, perYear: number) => (Math.pow(1 + aprPct / 100 / perYear, perYear) - 1) * 100;
/** APR including upfront fees: the rate that makes the PV of payments equal the amount actually received. */
export function trueApr(principal: number, aprPct: number, months: number, fees: number): number {
  const p = Math.abs(pmt(monthlyRate(aprPct), months, -principal)), got = principal - fees; if (got <= 0) return NaN; let lo = 0, hi = 1;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2, pv = mid === 0 ? p * months : (p * (1 - Math.pow(1 + mid, -months))) / mid; if (pv > got) lo = mid; else hi = mid; } return ((lo + hi) / 2) * 12 * 100;
}
/** Progressive tax over [upTo, rate] brackets (last upTo = Infinity). */
export function bracketTax(taxable: number, brackets: [number, number][]): { tax: number; marginal: number; parts: { from: number; to: number; rate: number; amount: number }[] } {
  let prev = 0, tax = 0, marginal = brackets[0][1]; const parts = [];
  for (const [upTo, rate] of brackets) { if (taxable <= prev) break; const amt = (Math.min(taxable, upTo) - prev) * rate; tax += amt; marginal = rate; parts.push({ from: prev, to: Math.min(taxable, upTo), rate, amount: amt }); prev = upTo; }
  return { tax, marginal, parts };
}
export const TAX_YEAR = 2026;
export const FED: Record<string, { label: string; std: number; brackets: [number, number][] }> = {
  single: { label: 'Single', std: 16100, brackets: [[12400, 0.1], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [640600, 0.35], [Infinity, 0.37]] },
  joint: { label: 'Married filing jointly', std: 32200, brackets: [[24800, 0.1], [100800, 0.12], [211400, 0.22], [403550, 0.24], [512450, 0.32], [768700, 0.35], [Infinity, 0.37]] },
  separate: { label: 'Married filing separately', std: 16100, brackets: [[12400, 0.1], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [384350, 0.35], [Infinity, 0.37]] },
};
type Fed = Record<string, { label: string; std: number; brackets: [number, number][] }>;
/** Federal brackets by tax year: IRS Rev. Proc. 2024-40 with the 2025 standard deduction from the One, Big, Beautiful Bill;
 *  2026 from Rev. Proc. 2025-32; 2027 from Rev. Proc. 2026-35 (irs.gov). */
export const FED_YEARS: Record<number, Fed> = {
  2025: {
    single: { label: 'Single', std: 15750, brackets: [[11925, 0.1], [48475, 0.12], [103350, 0.22], [197300, 0.24], [250525, 0.32], [626350, 0.35], [Infinity, 0.37]] },
    joint: { label: 'Married filing jointly', std: 31500, brackets: [[23850, 0.1], [96950, 0.12], [206700, 0.22], [394600, 0.24], [501050, 0.32], [751600, 0.35], [Infinity, 0.37]] },
    separate: { label: 'Married filing separately', std: 15750, brackets: [[11925, 0.1], [48475, 0.12], [103350, 0.22], [197300, 0.24], [250525, 0.32], [375800, 0.35], [Infinity, 0.37]] },
  },
  2026: FED,
  2027: {
    single: { label: 'Single', std: 16600, brackets: [[12800, 0.1], [52025, 0.12], [109125, 0.22], [208325, 0.24], [264550, 0.32], [661375, 0.35], [Infinity, 0.37]] },
    joint: { label: 'Married filing jointly', std: 33200, brackets: [[25600, 0.1], [104050, 0.12], [218250, 0.22], [416650, 0.24], [529100, 0.32], [793650, 0.35], [Infinity, 0.37]] },
    separate: { label: 'Married filing separately', std: 16600, brackets: [[12800, 0.1], [52025, 0.12], [109125, 0.22], [208325, 0.24], [264550, 0.32], [396825, 0.35], [Infinity, 0.37]] },
  },
};
export const ESTATE_EXCLUSION = 15_000_000, ESTATE_RATE = 0.4;
export const SS_WAGE_BASE = 184_500; // 2026
export function ficaTax(wages: number) { const ss = Math.min(wages, SS_WAGE_BASE) * 0.062, med = wages * 0.0145 + Math.max(0, wages - 200000) * 0.009; return { ss, med, total: ss + med }; }
export const RMD_DIVISORS: Record<number, number> = { 72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0, 79: 21.1, 80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0, 86: 15.2, 87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8, 93: 10.1, 94: 9.5, 95: 8.9, 96: 8.4, 97: 7.8, 98: 7.3, 99: 6.8, 100: 6.4, 101: 6.0, 102: 5.6, 103: 5.2, 104: 4.9, 105: 4.6 };
export const rmdDivisor = (age: number) => (age < 72 ? NaN : RMD_DIVISORS[Math.min(105, Math.floor(age))]);
/** Straight-line, double-declining, sum-of-years or units depreciation per year. */
export function depreciation(cost: number, salvage: number, life: number, method: 'sl' | 'ddb' | 'syd'): { year: number; expense: number; accumulated: number; book: number }[] {
  const rows = []; let book = cost, acc = 0; const base = cost - salvage, syd = (life * (life + 1)) / 2;
  for (let y = 1; y <= life; y++) { let e = method === 'sl' ? base / life : method === 'syd' ? (base * (life - y + 1)) / syd : book * (2 / life); if (book - e < salvage) e = Math.max(0, book - salvage); if (method === 'ddb' && y === life) e = Math.max(0, book - salvage); book -= e; acc += e; rows.push({ year: y, expense: e, accumulated: acc, book }); } return rows;
}
/** Payoff plan for several debts. Strategy 'avalanche' pays highest rate first, 'snowball' smallest balance first. */
export function debtPlan(debts: { name: string; balance: number; apr: number; min: number }[], monthly: number, strategy: 'avalanche' | 'snowball') {
  const d = debts.map(x => ({ ...x })); let months = 0, interest = 0; const order: string[] = [], timeline: number[] = [d.reduce((s, x) => s + x.balance, 0)], totalMin = d.reduce((s, x) => s + x.min, 0);
  if (monthly < totalMin) return { months: Infinity, interest: NaN, order, timeline, error: `The monthly budget must cover the minimum payments (${totalMin.toFixed(2)}).` };
  while (d.some(x => x.balance > 0.005) && months < 1200) {
    months++; for (const x of d) if (x.balance > 0) { const i = (x.balance * x.apr) / 1200; x.balance += i; interest += i; }
    let pool = monthly; for (const x of d) if (x.balance > 0) { const p = Math.min(x.balance, x.min); x.balance -= p; pool -= p; }
    const live = d.filter(x => x.balance > 0.005).sort((a, b) => (strategy === 'avalanche' ? b.apr - a.apr : a.balance - b.balance));
    for (const x of live) { if (pool <= 0) break; const p = Math.min(x.balance, pool); x.balance -= p; pool -= p; }
    for (const x of d) if (x.balance <= 0.005 && x.balance !== -1) { if (!order.includes(x.name)) order.push(x.name); }
    timeline.push(Math.max(0, d.reduce((t, x) => t + Math.max(0, x.balance), 0)));
  }
  return { months: months >= 1200 ? Infinity : months, interest, order, timeline, error: months >= 1200 ? 'These debts would not be paid off within 100 years at this budget.' : '' };
}
/** Lease payment: depreciation + finance charge (money factor). */
export const leasePayment = (cap: number, residual: number, months: number, moneyFactor: number, taxPct = 0) => ((cap - residual) / months + (cap + residual) * moneyFactor) * (1 + taxPct / 100);
export const SS_BEND = [1286, 7749]; // 2026 PIA bend points
export function pia(aime: number): number { const [b1, b2] = SS_BEND; return 0.9 * Math.min(aime, b1) + 0.32 * Math.max(0, Math.min(aime, b2) - b1) + 0.15 * Math.max(0, aime - b2); }
/** Share of the primary benefit at a claiming age (full retirement age `fra`; early −5/9% (first 36 mo) then −5/12%, delayed +8%/yr to 70). */
export function ssAdjust(claimAge: number, fra: number): number {
  const m = Math.round((claimAge - fra) * 12); if (m >= 0) return 1 + Math.min(m, Math.round((70 - fra) * 12)) * (0.08 / 12); const e = -m; return 1 - Math.min(e, 36) * (5 / 900) - Math.max(0, e - 36) * (5 / 1200);
}

// ── Other countries' income tax ─────────────────────────────────────────
export interface TaxResult { tax: number; extra: { label: string; amount: number }[]; total: number; net: number; effective: number; marginal: number; parts: { from: number; to: number; rate: number; amount: number }[]; taxable: number; notes: string[] }
const done = (gross: number, taxable: number, br: { tax: number; marginal: number; parts: TaxResult['parts'] }, tax: number, extra: TaxResult['extra'], marginal: number, notes: string[]): TaxResult => {
  const total = tax + extra.reduce((s, e) => s + e.amount, 0); return { tax, extra, total, net: gross - total, effective: gross ? (total / gross) * 100 : 0, marginal, parts: br.parts, taxable, notes };
};

/** Australia, resident individual, 2026–27: 15% from 1 July 2026 (14% from 2027), plus the 2% Medicare levy. */
export const AU_BRACKETS: [number, number][] = [[18200, 0], [45000, 0.15], [135000, 0.3], [190000, 0.37], [Infinity, 0.45]];
/** Resident rates by income year (ATO, Tax rates – Australian residents): 2025 = 2025–26, 2026 = 2026–27. */
export const AU_YEARS: Record<number, [number, number][]> = { 2025: [[18200, 0], [45000, 0.16], [135000, 0.3], [190000, 0.37], [Infinity, 0.45]], 2026: AU_BRACKETS };
// Medicare levy for singles: none up to the lower threshold, 10c per dollar above it up to the upper threshold, then 2%.
// ATO 2025–26 thresholds, the latest it has published (ato.gov.au, Medicare levy reduction for low-income earners).
export const AU_MEDICARE_LOW = 28011, AU_MEDICARE_HIGH = 35013;
export const auMedicare = (taxable: number) => (taxable <= AU_MEDICARE_LOW ? 0 : taxable <= AU_MEDICARE_HIGH ? (taxable - AU_MEDICARE_LOW) * 0.1 : taxable * 0.02);
export function taxAU(income: number, deductions = 0, medicare = true, year = 2026): TaxResult {
  const taxable = Math.max(0, income - deductions), br = bracketTax(taxable, AU_YEARS[year] ?? AU_BRACKETS), med = medicare ? auMedicare(taxable) : 0;
  const shading = medicare && taxable > AU_MEDICARE_LOW && taxable <= AU_MEDICARE_HIGH;
  return done(income, taxable, br, br.tax, med ? [{ label: shading ? 'Medicare levy (reduced)' : 'Medicare levy (2%)', amount: med }] : [], br.marginal + (med ? (shading ? 0.1 : 0.02) : 0), [year === 2025 ? 'Resident rates for 2025–26, with the 2025–26 Medicare levy low-income thresholds for singles; the surcharge, HELP repayments and offsets are not included.' : 'Resident rates for 2026–27. The Medicare levy uses the 2025–26 low-income thresholds for singles; the surcharge, HELP repayments and offsets are not included.']);
}
/** United Kingdom (England, Wales, Northern Ireland), 2026–27: allowance £12,570, tapered above £100,000; employee National Insurance 8% / 2%. */
export function taxUK(gross: number, pensionPct = 0, ni = true): TaxResult {
  const pension = (gross * pensionPct) / 100, ani = gross - pension, pa = Math.max(0, 12570 - Math.max(0, (ani - 100000) / 2)), taxable = Math.max(0, ani - pa);
  const br = bracketTax(taxable, [[37700, 0.2], [125140, 0.4], [Infinity, 0.45]]), niAmt = ni ? Math.max(0, Math.min(gross, 50270) - 12570) * 0.08 + Math.max(0, gross - 50270) * 0.02 : 0;
  const margin = ani > 100000 && ani < 125140 ? 0.6 : br.marginal;
  return done(gross, taxable, br, br.tax, [...(ni ? [{ label: 'National Insurance (employee)', amount: niAmt }] : [])], margin + (ni ? (gross > 50270 ? 0.02 : gross > 12570 ? 0.08 : 0) : 0), [`Personal allowance used: £${pa.toLocaleString('en-GB', { maximumFractionDigits: 0 })}.`, 'England, Wales and Northern Ireland rates; Scotland has different bands. Student loan and other deductions are not included.']);
}
/** India, FY 2026–27 (AY 2027–28), resident individual. */
export const IN_NEW: [number, number][] = [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [Infinity, 0.3]];
export const IN_OLD: Record<string, [number, number][]> = {
  under60: [[250000, 0], [500000, 0.05], [1000000, 0.2], [Infinity, 0.3]],
  senior: [[300000, 0], [500000, 0.05], [1000000, 0.2], [Infinity, 0.3]],
  super: [[500000, 0], [1000000, 0.2], [Infinity, 0.3]],
};
export function taxIN(gross: number, o: { regime: 'new' | 'old'; age?: 'under60' | 'senior' | 'super'; salaried?: boolean; deductions?: number } = { regime: 'new' }): TaxResult {
  const isNew = o.regime === 'new', std = o.salaried ? (isNew ? 75000 : 50000) : 0, ded = isNew ? 0 : o.deductions ?? 0, taxable = Math.max(0, gross - std - ded);
  const br = bracketTax(taxable, isNew ? IN_NEW : IN_OLD[o.age ?? 'under60']); let tax = br.tax; const notes: string[] = [];
  const limit = isNew ? 1200000 : 500000, rebate = isNew ? 60000 : 12500;
  if (taxable <= limit) { const r = Math.min(tax, rebate); if (r > 0) notes.push(`Section 87A rebate of ₹${r.toLocaleString('en-IN')} applied.`); tax -= r; }
  else if (isNew && tax > taxable - limit) { notes.push('Marginal relief applied so tax does not exceed the income above ₹12 lakh.'); tax = taxable - limit; }
  const sRate = taxable > 50_000_000 ? (isNew ? 0.25 : 0.37) : taxable > 20_000_000 ? 0.25 : taxable > 10_000_000 ? 0.15 : taxable > 5_000_000 ? 0.1 : 0, sur = tax * sRate, cess = (tax + sur) * 0.04;
  const extra = [...(sur ? [{ label: `Surcharge (${(sRate * 100).toFixed(0)}%)`, amount: sur }] : []), { label: 'Health & education cess (4%)', amount: cess }];
  notes.push(isNew ? 'New regime: standard deduction ₹75,000 for salaried income; most other deductions are not allowed.' : 'Old regime: enter your total deductions (80C, 80D, HRA, home-loan interest…) in the deductions box.');
  return done(gross, taxable, { ...br, tax }, tax, extra, br.marginal * (1 + 0.04), [...notes, 'Surcharge marginal relief is not modelled.']);
}

/** United States federal income tax (plus an optional flat state rate) as a TaxResult. */
export function taxUS(income: number, o: { pretax?: number; status?: string; itemized?: number; credits?: number; statePct?: number; year?: number } = {}): TaxResult & { deduction: number; itemised: boolean } {
  const Y = FED_YEARS[o.year ?? TAX_YEAR] ?? FED, f = Y[o.status ?? 'single'] ?? Y.single, ded = Math.max(f.std, o.itemized ?? 0), taxable = Math.max(0, income - (o.pretax ?? 0) - ded), br = bracketTax(taxable, f.brackets), fed = Math.max(0, br.tax - (o.credits ?? 0)), st = (Math.max(0, income - (o.pretax ?? 0)) * (o.statePct ?? 0)) / 100;
  const r = done(income, taxable, br, fed, st ? [{ label: 'State & local income tax', amount: st }] : [], br.marginal + (o.statePct ?? 0) / 100, [`${o.year ?? TAX_YEAR} US federal brackets and ${(o.itemized ?? 0) > f.std ? 'itemised' : 'standard'} deduction of $${ded.toLocaleString('en-US')}. Ignores capital gains, AMT, self-employment tax and phase-outs.`]);
  return { ...r, deduction: ded, itemised: (o.itemized ?? 0) > f.std };
}
/** Parse "10000:0, 40000:20, :30" into [upperLimit, rate][] (blank limit = no upper limit). */
export function parseBands(text: string): [number, number][] {
  const out: [number, number][] = []; for (const part of text.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean)) {
    const m = part.match(/^([\d.,_ ]*)\s*[:=@]\s*(-?[\d.]+)\s*%?$/); if (!m) throw new Error(`Could not read “${part}”. Use limit:rate%, for example 10000:0, 40000:20, :30.`);
    const lim = m[1].replace(/[,_ ]/g, ''), rate = Number(m[2]); if (!(rate >= 0 && rate <= 100)) throw new Error('Rates must be between 0 and 100.'); out.push([lim === '' ? Infinity : Number(lim), rate / 100]);
  }
  if (!out.length) throw new Error('Enter at least one tax band.'); for (let i = 1; i < out.length; i++) if (!(out[i][0] > out[i - 1][0])) throw new Error('Band limits must increase from one band to the next, and only the last band can be open-ended.');
  if (out[out.length - 1][0] !== Infinity) out.push([Infinity, out[out.length - 1][1]]); return out;
}
export function taxCustom(income: number, o: { bands: [number, number][]; allowance?: number; socialPct?: number; pretax?: number }): TaxResult {
  const taxable = Math.max(0, income - (o.pretax ?? 0) - (o.allowance ?? 0)), br = bracketTax(taxable, o.bands), soc = (income * (o.socialPct ?? 0)) / 100;
  return done(income, taxable, br, br.tax, soc ? [{ label: 'Social contributions', amount: soc }] : [], br.marginal + (o.socialPct ?? 0) / 100, ['Bands, allowance and contributions are the ones you entered — take them from your tax authority’s current published rates.']);
}
