// Accounts: the data model and the double-entry engine behind it. Pure functions only (no storage, no UI), so every
// figure the app shows can be tested. Invoices and payments are documents; each one posts a balanced voucher to the
// ledgers, and every report (receivables, trial balance, profit and loss, balance sheet) is worked out from vouchers.

export type Id = string;
export const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

import { taxParts, regimeOf, defaultTaxRates, type TaxContext } from './tax';
export type { TaxContext } from './tax';

// ── company ────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Company {
  id: Id; name: string; country: string; currency: string; locale: string;
  /** First month of the financial year (1 = January, 4 = April). */ fyStartMonth: number;
  line1?: string; line2?: string; city?: string; region?: string; postcode?: string;
  email?: string; phone?: string; taxId?: string; logo?: string;
  taxName: string; template: string;
  invoicePrefix: string; nextInvoiceNo: number; paymentTerms: number;
  notes: string; terms: string; createdAt: string;
}

// ── chart of accounts (Tally-style groups) ─────────────────────────────────────────────────────────────────────────
export type Nature = 'asset' | 'liability' | 'income' | 'expense' | 'equity';
export interface Group { id: string; name: string; nature: Nature; parent?: string }
export const GROUPS: Group[] = [
  { id: 'capital', name: 'Capital Account', nature: 'equity' },
  { id: 'reserves', name: 'Reserves & Surplus', nature: 'equity', parent: 'capital' },
  { id: 'loans', name: 'Loans (Liability)', nature: 'liability' },
  { id: 'current-liabilities', name: 'Current Liabilities', nature: 'liability' },
  { id: 'duties-taxes', name: 'Duties & Taxes', nature: 'liability', parent: 'current-liabilities' },
  { id: 'sundry-creditors', name: 'Sundry Creditors', nature: 'liability', parent: 'current-liabilities' },
  { id: 'fixed-assets', name: 'Fixed Assets', nature: 'asset' },
  { id: 'current-assets', name: 'Current Assets', nature: 'asset' },
  { id: 'bank-accounts', name: 'Bank Accounts', nature: 'asset', parent: 'current-assets' },
  { id: 'cash-in-hand', name: 'Cash-in-Hand', nature: 'asset', parent: 'current-assets' },
  { id: 'sundry-debtors', name: 'Sundry Debtors', nature: 'asset', parent: 'current-assets' },
  { id: 'stock-in-hand', name: 'Stock-in-Hand', nature: 'asset', parent: 'current-assets' },
  { id: 'sales', name: 'Sales Accounts', nature: 'income' },
  { id: 'direct-income', name: 'Direct Incomes', nature: 'income' },
  { id: 'indirect-income', name: 'Indirect Incomes', nature: 'income' },
  { id: 'purchases', name: 'Purchase Accounts', nature: 'expense' },
  { id: 'direct-expenses', name: 'Direct Expenses', nature: 'expense' },
  { id: 'indirect-expenses', name: 'Indirect Expenses', nature: 'expense' },
];
export const groupOf = (id: string) => GROUPS.find(g => g.id === id);
export const natureOf = (groupId: string): Nature => groupOf(groupId)?.nature ?? 'asset';

export interface Ledger { id: Id; name: string; group: string; opening: number; /** customer / vendor this ledger belongs to */ contactId?: Id; system?: string }
/** The ledgers every company starts with. `system` marks ledgers the app posts to by itself. */
export function defaultLedgers(): Ledger[] {
  const l = (system: string, name: string, group: string): Ledger => ({ id: system, name, group, opening: 0, system });
  return [
    l('capital', 'Capital', 'capital'), l('cash', 'Cash', 'cash-in-hand'), l('bank', 'Bank', 'bank-accounts'),
    l('sales', 'Sales', 'sales'), l('purchases', 'Purchases', 'purchases'), l('discount-allowed', 'Discount allowed', 'indirect-expenses'),
    l('round-off', 'Rounding', 'indirect-expenses'), l('debtors', 'Customers (control)', 'sundry-debtors'), l('creditors', 'Vendors (control)', 'sundry-creditors'),
  ];
}

// ── masters ────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface TaxRate { id: Id; name: string; rate: number; /** US: the state this rate is collected for */ jurisdiction?: string }
export interface Contact {
  id: Id; kind: 'customer' | 'vendor'; name: string; company?: string; email?: string; phone?: string;
  line1?: string; line2?: string; city?: string; region?: string; postcode?: string; country: string; taxId?: string;
  paymentTerms?: number; notes?: string; opening?: number; createdAt: string;
  /** US: holds a resale or exemption certificate, so no sales tax is charged. */ taxExempt?: boolean;
}
export interface Item { id: Id; name: string; sku?: string; kind: 'service' | 'goods'; unit: string; rate: number; taxRateId?: Id; description?: string; incomeLedger?: Id;
  /** India: HSN code (goods) or SAC code (services). */ hsn?: string; /** US: false when the item is not subject to sales tax. */ taxable?: boolean }

// ── documents ──────────────────────────────────────────────────────────────────────────────────────────────────────
export interface InvoiceLine { itemId?: Id; desc: string; qty: number; rate: number; discountPct?: number; taxRateId?: Id }
export interface Invoice {
  id: Id; number: string; date: string; due: string; customerId: Id; lines: InvoiceLine[];
  reference?: string; notes?: string; terms?: string; shipping?: number;
  status: 'draft' | 'sent' | 'void'; template?: string; createdAt: string; updatedAt: string;
}
export interface PaymentAllocation { invoiceId: Id; amount: number }
export interface Payment { id: Id; number: string; date: string; contactId: Id; amount: number; ledger: Id; method?: string; reference?: string; notes?: string; allocations: PaymentAllocation[]; createdAt: string }

// ── vouchers: the double-entry record ───────────────────────────────────────────────────────────────────────────────
export type VoucherType = 'sales' | 'receipt' | 'payment' | 'purchase' | 'journal' | 'contra' | 'credit-note' | 'debit-note';
export interface VoucherLine { ledger: Id; debit: number; credit: number }
export interface Voucher { id: Id; type: VoucherType; number: string; date: string; lines: VoucherLine[]; narration?: string; source?: { kind: 'invoice' | 'payment'; id: Id } }

export interface Books {
  company: Company; ledgers: Ledger[]; taxRates: TaxRate[]; contacts: Contact[]; items: Item[];
  invoices: Invoice[]; payments: Payment[]; vouchers: Voucher[];
}

// ── money ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export function minorDigits(cur: string): number { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } }
export const roundTo = (x: number, dp = 2) => { const f = 10 ** dp; return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f; };
export const fmtMoney = (n: number, cur: string, loc = 'en-US') => { try { return new Intl.NumberFormat(loc, { style: 'currency', currency: cur }).format(n); } catch { return `${cur} ${n.toFixed(2)}`; } };

// ── invoice maths ──────────────────────────────────────────────────────────────────────────────────────────────────
export interface InvoiceTotals { lines: { net: number; tax: number }[]; subtotal: number; discount: number; taxByRate: { id: string; name: string; rate: number; tax: number; ledger: string; kind: string }[]; tax: number; shipping: number; total: number }
/** Each line is rounded to the currency's minor unit, then summed, so the printed figures always add up. Taxes follow
 *  the company's country rules when a context is given (see tax.ts), otherwise one rate per line. */
export function invoiceTotals(inv: Pick<Invoice, 'lines' | 'shipping'>, taxRates: TaxRate[], dp = 2, ctx: TaxContext = { regime: 'vat', companyCountry: '' }): InvoiceTotals {
  const r = (x: number) => roundTo(x, dp), byKey = new Map<string, InvoiceTotals['taxByRate'][number]>();
  let subtotal = 0, discount = 0;
  const lines = inv.lines.map(l => {
    const gross = r(l.qty * l.rate), disc = r(gross * ((l.discountPct ?? 0) / 100)), net = r(gross - disc);
    const tr = taxRates.find(t => t.id === l.taxRateId), parts = tr ? taxParts(tr, net, ctx, ctx.items?.find(i => i.id === l.itemId), dp) : [];
    subtotal = r(subtotal + gross); discount = r(discount + disc);
    for (const p of parts) { const e = byKey.get(p.key) ?? { id: p.key, name: p.name, rate: p.rate, tax: 0, ledger: p.ledger, kind: p.kind }; e.tax = r(e.tax + p.amount); byKey.set(p.key, e); }
    return { net, tax: r(parts.reduce((a, p) => a + p.amount, 0)) };
  });
  const taxByRate = [...byKey.values()], tax = r(taxByRate.reduce((a, t) => a + t.tax, 0)), shipping = r(inv.shipping ?? 0);
  return { lines, subtotal, discount, taxByRate, tax, shipping, total: r(subtotal - discount + tax + shipping) };
}
/** The tax rules for one invoice: the company's country and state, and the customer's. */
export function taxContext(books: Pick<Books, 'company' | 'contacts' | 'items'>, inv: Pick<Invoice, 'customerId'>): TaxContext {
  const c = books.contacts.find(x => x.id === inv.customerId);
  return { regime: regimeOf(books.company.country), companyCountry: books.company.country, companyRegion: books.company.region, customerCountry: c?.country, customerRegion: c?.region, exempt: c?.taxExempt, items: books.items };
}
/** Totals for an invoice in these books, with the country rules applied. */
export const totalsOf = (books: Books, inv: Invoice, dp = minorDigits(books.company.currency)) => invoiceTotals(inv, books.taxRates, dp, taxContext(books, inv));

/** Amount paid against an invoice so far, from payment allocations. */
export const paidOn = (invoiceId: Id, payments: Payment[]) => roundTo(payments.reduce((a, p) => a + p.allocations.filter(x => x.invoiceId === invoiceId).reduce((b, x) => b + x.amount, 0), 0));

export type InvoiceStatus = 'draft' | 'void' | 'paid' | 'partial' | 'overdue' | 'unpaid';
export function invoiceStatus(inv: Invoice, books: Pick<Books, 'payments' | 'taxRates'> & Partial<Books>, today = isoToday(), dp = 2): { status: InvoiceStatus; total: number; paid: number; balance: number; daysOverdue: number } {
  const total = (books.company && books.contacts ? invoiceTotals(inv, books.taxRates, dp, taxContext(books as Books, inv)) : invoiceTotals(inv, books.taxRates, dp)).total, paid = paidOn(inv.id, books.payments), balance = roundTo(total - paid, dp);
  const daysOverdue = Math.max(0, daysBetween(inv.due, today));
  const status: InvoiceStatus = inv.status === 'draft' ? 'draft' : inv.status === 'void' ? 'void' : balance <= 0 ? 'paid' : daysOverdue > 0 ? 'overdue' : paid > 0 ? 'partial' : 'unpaid';
  return { status, total, paid, balance: Math.max(0, balance), daysOverdue: status === 'overdue' ? daysOverdue : 0 };
}

// ── dates ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (iso: string, n: number) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
/** The financial year that contains a date, e.g. April 2026 – March 2027. */
export function financialYear(iso: string, startMonth: number): { from: string; to: string; label: string } {
  const [y, m] = iso.split('-').map(Number), start = m >= startMonth ? y : y - 1;
  const from = `${start}-${String(startMonth).padStart(2, '0')}-01`, to = addDays(`${startMonth === 1 ? start + 1 : start + 1}-${String(startMonth).padStart(2, '0')}-01`, -1);
  return { from, to, label: startMonth === 1 ? String(start) : `${start}-${String((start + 1) % 100).padStart(2, '0')}` };
}

// ── posting documents to the ledgers ───────────────────────────────────────────────────────────────────────────────
/** The ledger that holds a contact's balance, created on first use. */
export function contactLedger(books: Books, c: Contact): Ledger {
  const found = books.ledgers.find(l => l.contactId === c.id);
  if (found) { found.name = c.name; return found; }
  const l: Ledger = { id: newId(), name: c.name, group: c.kind === 'customer' ? 'sundry-debtors' : 'sundry-creditors', opening: c.opening ?? 0, contactId: c.id };
  books.ledgers.push(l); return l;
}
/** The ledger a tax is owed to (Output CGST, GST collected, Sales tax payable CA, Output VAT 20%), created on first use. */
export function taxLedger(books: Books, name: string): Ledger {
  const sys = `tax-out:${name}`, found = books.ledgers.find(l => l.system === sys);
  if (found) return found;
  const l: Ledger = { id: newId(), name, group: 'duties-taxes', opening: 0, system: sys };
  books.ledgers.push(l); return l;
}

/** Sales voucher for an invoice: debit the customer with the total; credit sales (net of discount), each tax, shipping. */
export function postInvoice(books: Books, inv: Invoice, dp = 2): Voucher | null {
  if (inv.status !== 'sent') return null;
  const c = books.contacts.find(x => x.id === inv.customerId); if (!c) return null;
  const t = invoiceTotals(inv, books.taxRates, dp, taxContext(books, inv)), r = (x: number) => roundTo(x, dp), lines: VoucherLine[] = [];
  lines.push({ ledger: contactLedger(books, c).id, debit: t.total, credit: 0 });
  const income = new Map<Id, number>();
  inv.lines.forEach((l, i) => { const it = books.items.find(x => x.id === l.itemId), led = it?.incomeLedger ?? 'sales'; income.set(led, r((income.get(led) ?? 0) + t.lines[i].net)); });
  for (const [ledger, amount] of income) if (amount) lines.push({ ledger, debit: 0, credit: amount });
  for (const tx of t.taxByRate) if (tx.tax) lines.push({ ledger: taxLedger(books, tx.ledger).id, debit: 0, credit: tx.tax });
  if (t.shipping) lines.push({ ledger: 'sales', debit: 0, credit: t.shipping });
  return balance({ id: `v-${inv.id}`, type: 'sales', number: inv.number, date: inv.date, lines, narration: `Invoice ${inv.number} to ${c.name}`, source: { kind: 'invoice', id: inv.id } }, dp);
}
/** Receipt voucher for a customer payment: debit bank or cash, credit the customer. */
export function postPayment(books: Books, p: Payment, dp = 2): Voucher | null {
  const c = books.contacts.find(x => x.id === p.contactId); if (!c || !(p.amount > 0)) return null;
  return balance({ id: `v-${p.id}`, type: 'receipt', number: p.number, date: p.date, lines: [{ ledger: p.ledger, debit: roundTo(p.amount, dp), credit: 0 }, { ledger: contactLedger(books, c).id, debit: 0, credit: roundTo(p.amount, dp) }], narration: `Payment ${p.number} from ${c.name}`, source: { kind: 'payment', id: p.id } }, dp);
}
/** Any rounding difference goes to the Rounding ledger so every voucher balances to the cent. */
function balance(v: Voucher, dp: number): Voucher {
  const diff = roundTo(v.lines.reduce((a, l) => a + l.debit - l.credit, 0), dp);
  if (diff) v.lines.push(diff > 0 ? { ledger: 'round-off', debit: 0, credit: diff } : { ledger: 'round-off', debit: -diff, credit: 0 });
  return v;
}
/** Rebuild every system voucher from the documents (manual vouchers are kept), so the ledgers always match them. */
export function repost(books: Books, dp = minorDigits(books.company.currency)): void {
  const manual = books.vouchers.filter(v => !v.source);
  for (const c of books.contacts) { const l = books.ledgers.find(x => x.contactId === c.id); if (l) { l.name = c.name; l.opening = c.opening ?? 0; } }
  const posted = [...books.invoices.map(i => postInvoice(books, i, dp)), ...books.payments.map(p => postPayment(books, p, dp))].filter((v): v is Voucher => !!v);
  books.vouchers = [...manual, ...posted].sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
}

// ── reports ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Debit-positive balance of every ledger up to a date (opening balances are debit-positive for assets and expenses). */
export function ledgerBalances(books: Books, to = '9999-12-31', from = '0000-01-01'): Map<Id, { opening: number; debit: number; credit: number; closing: number }> {
  const out = new Map<Id, { opening: number; debit: number; credit: number; closing: number }>();
  for (const l of books.ledgers) { const n = natureOf(l.group), sign = n === 'asset' || n === 'expense' ? 1 : -1; out.set(l.id, { opening: roundTo(sign * l.opening), debit: 0, credit: 0, closing: 0 }); }
  for (const v of books.vouchers) for (const ln of v.lines) {
    const e = out.get(ln.ledger) ?? { opening: 0, debit: 0, credit: 0, closing: 0 }; out.set(ln.ledger, e);
    if (v.date < from) e.opening = roundTo(e.opening + ln.debit - ln.credit); else if (v.date <= to) { e.debit = roundTo(e.debit + ln.debit); e.credit = roundTo(e.credit + ln.credit); }
  }
  for (const e of out.values()) e.closing = roundTo(e.opening + e.debit - e.credit);
  return out;
}
export interface TrialRow { ledger: Ledger; debit: number; credit: number }
/** Closing balances as debit and credit columns; the two totals are equal when the books balance. */
export function trialBalance(books: Books, to?: string): { rows: TrialRow[]; debit: number; credit: number } {
  const bal = ledgerBalances(books, to), rows: TrialRow[] = [];
  for (const l of books.ledgers) { const c = bal.get(l.id)?.closing ?? 0; if (Math.abs(c) >= 0.005) rows.push({ ledger: l, debit: c > 0 ? c : 0, credit: c < 0 ? -c : 0 }); }
  return { rows, debit: roundTo(rows.reduce((a, r) => a + r.debit, 0)), credit: roundTo(rows.reduce((a, r) => a + r.credit, 0)) };
}

/** Customers' unpaid invoices grouped by how late they are. */
export const AGEING = [{ label: 'Current', max: 0 }, { label: '1–30 days', max: 30 }, { label: '31–60 days', max: 60 }, { label: '61–90 days', max: 90 }, { label: 'Over 90 days', max: Infinity }];
export function receivables(books: Books, today = isoToday(), dp = 2) {
  const rows = books.contacts.filter(c => c.kind === 'customer').map(c => {
    const buckets = AGEING.map(() => 0); let total = 0;
    for (const inv of books.invoices.filter(i => i.customerId === c.id)) {
      const s = invoiceStatus(inv, books, today, dp); if (s.status === 'draft' || s.status === 'void' || s.balance <= 0) continue;
      const late = Math.max(0, daysBetween(inv.due, today)), b = AGEING.findIndex(a => late <= a.max);
      buckets[b] = roundTo(buckets[b] + s.balance, dp); total = roundTo(total + s.balance, dp);
    }
    // payments not yet allocated to an invoice reduce what the customer owes
    const unallocated = roundTo(books.payments.filter(p => p.contactId === c.id).reduce((a, p) => a + p.amount - p.allocations.reduce((b, x) => b + x.amount, 0), 0), dp);
    return { contact: c, buckets, total: roundTo(total - unallocated, dp), credit: unallocated };
  }).filter(r => r.total !== 0 || r.credit !== 0);
  return { rows, totals: AGEING.map((_, i) => roundTo(rows.reduce((a, r) => a + r.buckets[i], 0), dp)), total: roundTo(rows.reduce((a, r) => a + r.total, 0), dp) };
}

/** New, empty books for a company, with the standard ledgers and its country's tax rate. */
export function newBooks(company: Company, taxRate?: number): Books {
  return { company, ledgers: defaultLedgers(), taxRates: defaultTaxRates(company.country, company.region, company.taxName, taxRate), contacts: [], items: [], invoices: [], payments: [], vouchers: [] };
}

/** The next document number in a series, keeping its prefix and zero padding (INV-0009 → INV-0010). */
export function nextNumber(prefix: string, n: number, width = 4) { return `${prefix}${String(n).padStart(width, '0')}`; }

// ── phase 2: ledgers, manual vouchers and statements ───────────────────────────────────────────────────────────────
export const VOUCHER_TYPES: { type: VoucherType; name: string; prefix: string; hint: string }[] = [
  { type: 'payment', name: 'Payment', prefix: 'PMT-', hint: 'Money paid out of cash or bank (expenses, suppliers, drawings).' },
  { type: 'receipt', name: 'Receipt', prefix: 'RCT-', hint: 'Money received into cash or bank (other than invoice payments).' },
  { type: 'contra', name: 'Contra', prefix: 'CTR-', hint: 'Between cash and bank: deposits, withdrawals, transfers.' },
  { type: 'journal', name: 'Journal', prefix: 'JNL-', hint: 'Adjustments that do not move cash: depreciation, accruals, corrections.' },
];
/** Cash and bank ledgers (what Payment, Receipt and Contra vouchers move money through). */
export const isCashOrBank = (books: Pick<Books, 'ledgers'>, id: Id) => { const g = books.ledgers.find(l => l.id === id)?.group; return g === 'cash-in-hand' || g === 'bank-accounts'; };
export function nextVoucherNumber(books: Books, type: VoucherType): string {
  const prefix = VOUCHER_TYPES.find(t => t.type === type)?.prefix ?? 'V-'; let n = books.vouchers.filter(v => !v.source && v.type === type).length + 1;
  let num = nextNumber(prefix, n); while (books.vouchers.some(v => v.number === num)) num = nextNumber(prefix, ++n); return num;
}
/** Problems that stop a manual voucher being saved; an empty list means it can be posted. */
export function validateVoucher(books: Books, v: Voucher): string[] {
  const e: string[] = [], lines = v.lines.filter(l => l.ledger && (l.debit || l.credit));
  if (!v.date) e.push('Choose a date.');
  if (lines.length < 2) e.push('A voucher needs at least one debit and one credit.');
  if (lines.some(l => l.debit < 0 || l.credit < 0 || (l.debit && l.credit))) e.push('Each line is either a debit or a credit, and not negative.');
  if (lines.some(l => !books.ledgers.some(x => x.id === l.ledger))) e.push('A line uses a ledger that no longer exists.');
  const dr = roundTo(lines.reduce((a, l) => a + l.debit, 0)), cr = roundTo(lines.reduce((a, l) => a + l.credit, 0));
  if (dr !== cr) e.push(`Debits (${dr}) and credits (${cr}) must be equal.`); else if (!dr) e.push('Enter the amounts.');
  const cb = (l: VoucherLine) => isCashOrBank(books, l.ledger);
  if (v.type === 'contra' && !lines.every(cb)) e.push('A contra voucher only moves money between cash and bank ledgers.');
  if (v.type === 'payment' && !lines.some(l => l.credit && cb(l))) e.push('A payment is credited to a cash or bank ledger.');
  if (v.type === 'receipt' && !lines.some(l => l.debit && cb(l))) e.push('A receipt is debited to a cash or bank ledger.');
  return e;
}

/** A ledger's entries in a period with a running balance (debit-positive). */
export function ledgerStatement(books: Books, ledgerId: Id, from: string, to: string) {
  const opening = ledgerBalances(books, to, from).get(ledgerId)?.opening ?? 0, rows: { date: string; type: VoucherType; number: string; narration: string; against: string; debit: number; credit: number; balance: number; source?: Voucher['source'] }[] = [];
  let bal = opening;
  for (const v of books.vouchers) {
    if (v.date < from || v.date > to) continue;
    for (const l of v.lines.filter(x => x.ledger === ledgerId)) {
      bal = roundTo(bal + l.debit - l.credit);
      const others = v.lines.filter(x => x.ledger !== ledgerId && (l.debit ? x.credit : x.debit)).map(x => books.ledgers.find(y => y.id === x.ledger)?.name ?? '');
      rows.push({ date: v.date, type: v.type, number: v.number, narration: v.narration ?? '', against: others.length > 1 ? `${others[0]} and ${others.length - 1} more` : others[0] ?? '', debit: l.debit, credit: l.credit, balance: bal, source: v.source });
    }
  }
  return { opening, rows, debit: roundTo(rows.reduce((a, r) => a + r.debit, 0)), credit: roundTo(rows.reduce((a, r) => a + r.credit, 0)), closing: bal };
}
/** Opening balances that do not balance (Tally shows this as "Difference in opening balances"). Debit-positive. */
export function openingDifference(books: Books): number {
  return roundTo(books.ledgers.reduce((a, l) => { const n = natureOf(l.group); return a + (n === 'asset' || n === 'expense' ? 1 : -1) * l.opening; }, 0));
}
/** Why a ledger cannot be deleted, or null when it can. */
export function ledgerInUse(books: Books, id: Id): string | null {
  const l = books.ledgers.find(x => x.id === id); if (!l) return null;
  if (l.system) return 'Built-in ledgers cannot be deleted.'; if (l.contactId) return 'This ledger belongs to a customer; delete the customer instead.';
  if (books.vouchers.some(v => v.lines.some(x => x.ledger === id))) return 'This ledger has entries; it cannot be deleted.';
  if (books.items.some(i => i.incomeLedger === id)) return 'Items post to this ledger.';
  return null;
}
/** Group totals (closing, debit-positive) for the chart of accounts. */
export function groupTotals(books: Books, to?: string): Map<string, number> {
  const bal = ledgerBalances(books, to), out = new Map<string, number>();
  for (const l of books.ledgers) { let g: string | undefined = l.group; const v = bal.get(l.id)?.closing ?? 0; while (g) { out.set(g, roundTo((out.get(g) ?? 0) + v)); g = groupOf(g)?.parent; } }
  return out;
}

/** A customer's account: every invoice and payment in the period with a running balance, and what is owed now. */
export function customerStatement(books: Books, contactId: Id, from: string, to: string) {
  const l = books.ledgers.find(x => x.contactId === contactId);
  if (!l) return { opening: 0, rows: [] as ReturnType<typeof ledgerStatement>['rows'], debit: 0, credit: 0, closing: 0 };
  return ledgerStatement(books, l.id, from, to);
}
