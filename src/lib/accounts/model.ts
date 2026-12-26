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
  /** entries on or before this date cannot be added, changed or deleted */ lockedUntil?: string;
  /** how customers can pay: printed on invoices (a UPI QR when the company bills in INR and has a UPI ID) */ pay?: PayDetails;
}
export interface PayDetails { upiId?: string; bankName?: string; accountName?: string; accountNo?: string; /** IFSC, BSB, routing number or sort code */ bankCode?: string; swift?: string; iban?: string; note?: string }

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
export interface Item { id: Id; name: string; sku?: string; kind: 'service' | 'goods'; unit: string; rate: number; taxRateId?: Id; description?: string; incomeLedger?: Id; /** where purchases of this item are posted */ expenseLedger?: Id;
  /** India: HSN code (goods) or SAC code (services). */ hsn?: string; /** US: false when the item is not subject to sales tax. */ taxable?: boolean;
  /** goods: keep stock levels and value */ trackStock?: boolean; openingQty?: number; /** total cost of the opening stock */ openingValue?: number;
  /** warn when stock falls to this level */ reorderLevel?: number; /** usual cost price, filled in on bills */ purchaseRate?: number }
export interface StockAdjustment { id: Id; date: string; itemId: Id; /** + found or produced, − damaged, lost or used */ qty: number; /** cost of stock added (for + only); removals use the average cost */ value?: number; reason: string }

// ── documents ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** Every business document. Sales: quote → (proforma) → invoice or sales receipt, credit note. Purchases: purchase
 *  order → bill, expense, vendor credit. Quotes, proformas and purchase orders never post to the books. */
export type DocType = 'invoice' | 'quote' | 'proforma' | 'sales-receipt' | 'credit-note' | 'purchase-order' | 'bill' | 'expense' | 'vendor-credit';
export interface DocTypeInfo { type: DocType; name: string; plural: string; side: 'sales' | 'purchase'; posts: boolean; prefix: string; title: string; party: string; dueLabel: string; paidNow?: boolean; reverses?: boolean }
export const DOC_TYPES: Record<DocType, DocTypeInfo> = {
  quote: { type: 'quote', name: 'Quote', plural: 'Quotes', side: 'sales', posts: false, prefix: 'QT-', title: 'QUOTE', party: 'Quote for', dueLabel: 'Valid until' },
  proforma: { type: 'proforma', name: 'Proforma invoice', plural: 'Proforma invoices', side: 'sales', posts: false, prefix: 'PF-', title: 'PROFORMA INVOICE', party: 'Bill to', dueLabel: 'Valid until' },
  invoice: { type: 'invoice', name: 'Invoice', plural: 'Invoices', side: 'sales', posts: true, prefix: 'INV-', title: 'INVOICE', party: 'Bill to', dueLabel: 'Due date' },
  'sales-receipt': { type: 'sales-receipt', name: 'Sales receipt', plural: 'Sales receipts', side: 'sales', posts: true, prefix: 'SR-', title: 'RECEIPT', party: 'Received from', dueLabel: 'Paid on', paidNow: true },
  'credit-note': { type: 'credit-note', name: 'Credit note', plural: 'Credit notes', side: 'sales', posts: true, prefix: 'CN-', title: 'CREDIT NOTE', party: 'Credit to', dueLabel: 'Date', reverses: true },
  'purchase-order': { type: 'purchase-order', name: 'Purchase order', plural: 'Purchase orders', side: 'purchase', posts: false, prefix: 'PO-', title: 'PURCHASE ORDER', party: 'Vendor', dueLabel: 'Deliver by' },
  bill: { type: 'bill', name: 'Bill', plural: 'Bills', side: 'purchase', posts: true, prefix: 'BILL-', title: 'BILL', party: 'Vendor', dueLabel: 'Due date' },
  expense: { type: 'expense', name: 'Expense', plural: 'Expenses', side: 'purchase', posts: true, prefix: 'EXP-', title: 'EXPENSE', party: 'Paid to', dueLabel: 'Paid on', paidNow: true },
  'vendor-credit': { type: 'vendor-credit', name: 'Vendor credit', plural: 'Vendor credits', side: 'purchase', posts: true, prefix: 'VC-', title: 'DEBIT NOTE', party: 'Vendor', dueLabel: 'Date', reverses: true },
};
export const docType = (inv: Pick<Invoice, 'kind'>) => DOC_TYPES[inv.kind ?? 'invoice'];
/** The exchange rate into the company's currency (1 for documents in the company's own currency). */
export const fxRate = (books: Pick<Books, 'company'>, d: { currency?: string; rate?: number }) => (d.currency && d.currency !== books.company.currency && d.rate && d.rate > 0 ? d.rate : 1);
/** The currency a document or payment is written in. */
export const docCurrency = (books: Pick<Books, 'company'>, d: { currency?: string }) => d.currency || books.company.currency;
/** True when the date falls in a locked (closed) period. */
export const isLocked = (books: Pick<Books, 'company'>, date: string) => !!books.company.lockedUntil && date <= books.company.lockedUntil;
export interface InvoiceLine { itemId?: Id; desc: string; qty: number; rate: number; discountPct?: number; taxRateId?: Id; /** purchases: the expense or asset ledger */ ledger?: Id }
export interface Invoice {
  id: Id; number: string; date: string; due: string; /** customer, or vendor on purchase documents */ customerId: Id; lines: InvoiceLine[];
  reference?: string; notes?: string; terms?: string; shipping?: number;
  status: 'draft' | 'sent' | 'void'; template?: string; createdAt: string; updatedAt: string;
  kind?: DocType;
  /** credit note / vendor credit: the invoice or bill it reduces */ againstId?: Id;
  /** sales receipt / expense: the cash or bank ledger the money went through */ depositTo?: Id;
  /** quote, proforma or purchase order: the document it became */ convertedTo?: Id;
  /** quote: the customer's answer */ response?: 'accepted' | 'declined';
  /** sales: ship-to address (packing slip and invoice) */ shipTo?: string;
  /** a foreign currency document: its currency and how many units of the company's currency one unit is worth */ currency?: string; rate?: number;
  /** dates payment reminders were sent */ reminders?: string[];
  /** India: tax collected at source, as a percentage of the invoice value including tax (added to the total) */ tcsRate?: number;
  /** receipts, scans and supporting files (see attachments.ts) */ attachments?: Attachment[];
}
export interface Attachment { id: Id; name: string; mime: string; size: number; /** base64, no data: prefix */ data: string; addedAt: string }
export interface PaymentAllocation { invoiceId: Id; amount: number }
export interface Payment { id: Id; number: string; date: string; contactId: Id; amount: number; ledger: Id; method?: string; reference?: string; notes?: string; allocations: PaymentAllocation[]; createdAt: string; /** 'out' pays a vendor */ direction?: 'in' | 'out';
  /** foreign currency payment: units of the company's currency per unit on the payment date */ currency?: string; rate?: number;
  /** India: tax deducted at source. Received: the customer kept it back (a credit against your income tax). Made: you kept it back from the vendor and owe it to the government. Settles invoices on top of `amount`. */ tds?: number; tdsSection?: string }

// ── vouchers: the double-entry record ───────────────────────────────────────────────────────────────────────────────
export type VoucherType = 'sales' | 'receipt' | 'payment' | 'purchase' | 'journal' | 'contra' | 'credit-note' | 'debit-note';
export interface VoucherLine { ledger: Id; debit: number; credit: number }
export interface Voucher { id: Id; type: VoucherType; number: string; date: string; lines: VoucherLine[]; narration?: string; source?: { kind: 'invoice' | 'payment'; id: Id };
  /** the year-end entry that moves profit into retained earnings; reports for the year itself ignore it */ closing?: boolean;
  /** what made a system journal (depreciation, asset sale) so it can be rebuilt */ ref?: string }

export interface Books {
  company: Company; ledgers: Ledger[]; taxRates: TaxRate[]; contacts: Contact[]; items: Item[];
  invoices: Invoice[]; payments: Payment[]; vouchers: Voucher[];
  adjustments?: StockAdjustment[];
  recurring?: Recurring[];
  /** bank reconciliation: "voucherId|ledgerId" → the date the entry appeared on the bank statement */ cleared?: Record<string, string>;
  /** fixed asset register (see extras.ts) */ assets?: FixedAsset[];
  /** financial years that have been closed, oldest first */ closedYears?: ClosedYear[];
}
export interface ClosedYear { to: string; profit: number; at: string; /** the period lock before this close, restored on reopening */ prevLock?: string }
export interface FixedAsset { id: Id; name: string; /** the ledger that holds its cost */ ledger: Id; cost: number; purchaseDate: string; salvage?: number; method: 'slm' | 'wdv'; /** yearly rate, % of cost (straight line) or of the written-down value */ ratePct: number; disposedOn?: string; proceeds?: number; proceedsLedger?: Id; notes?: string }

// ── money ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export function minorDigits(cur: string): number { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } }
export const roundTo = (x: number, dp = 2) => { const f = 10 ** dp; return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f; };
export const fmtMoney = (n: number, cur: string, loc = 'en-US') => { try { return new Intl.NumberFormat(loc, { style: 'currency', currency: cur }).format(n); } catch { return `${cur} ${n.toFixed(2)}`; } };

// ── invoice maths ──────────────────────────────────────────────────────────────────────────────────────────────────
export interface InvoiceTotals { lines: { net: number; tax: number }[]; subtotal: number; discount: number; taxByRate: { id: string; name: string; rate: number; tax: number; ledger: string; kind: string }[]; tax: number; shipping: number; /** tax collected at source (India), already inside the total */ tcs: number; total: number }
/** Each line is rounded to the currency's minor unit, then summed, so the printed figures always add up. Taxes follow
 *  the company's country rules when a context is given (see tax.ts), otherwise one rate per line. */
export function invoiceTotals(inv: Pick<Invoice, 'lines' | 'shipping'> & { tcsRate?: number }, taxRates: TaxRate[], dp = 2, ctx: TaxContext = { regime: 'vat', companyCountry: '' }): InvoiceTotals {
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
  const value = r(subtotal - discount + tax + shipping), tcs = inv.tcsRate && inv.tcsRate > 0 ? r(value * inv.tcsRate / 100) : 0;
  return { lines, subtotal, discount, taxByRate, tax, shipping, tcs, total: r(value + tcs) };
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
/** Credit notes or vendor credits applied to an invoice or bill. */
function creditedOn(inv: Invoice, books: Partial<Books> & Pick<Books, 'taxRates'>, dp: number) {
  if (!books.invoices) return 0;
  return roundTo(books.invoices.filter(c => c.againstId === inv.id && c.status === 'sent' && docType(c).reverses).reduce((a, c) => a + (books.company && books.contacts ? invoiceTotals(c, books.taxRates, dp, taxContext(books as Books, c)) : invoiceTotals(c, books.taxRates, dp)).total, 0), dp);
}

export type InvoiceStatus = 'draft' | 'void' | 'paid' | 'partial' | 'overdue' | 'unpaid' | 'open' | 'accepted' | 'declined' | 'converted' | 'applied';
export function invoiceStatus(inv: Invoice, books: Pick<Books, 'payments' | 'taxRates'> & Partial<Books>, today = isoToday(), dp = 2): { status: InvoiceStatus; total: number; paid: number; balance: number; daysOverdue: number } {
  const t = docType(inv), total = (books.company && books.contacts ? invoiceTotals(inv, books.taxRates, dp, taxContext(books as Books, inv)) : invoiceTotals(inv, books.taxRates, dp)).total;
  if (inv.status === 'draft' || inv.status === 'void') return { status: inv.status, total, paid: 0, balance: 0, daysOverdue: 0 };
  if (!t.posts) { const st: InvoiceStatus = inv.convertedTo ? 'converted' : inv.response ?? 'open'; return { status: st, total, paid: 0, balance: 0, daysOverdue: 0 }; }
  if (t.paidNow) return { status: 'paid', total, paid: total, balance: 0, daysOverdue: 0 };
  if (t.reverses) return { status: inv.againstId ? 'applied' : 'open', total, paid: 0, balance: 0, daysOverdue: 0 };
  const paid = roundTo(paidOn(inv.id, books.payments) + creditedOn(inv, books, dp), dp), balance = roundTo(total - paid, dp);
  const daysOverdue = Math.max(0, daysBetween(inv.due, today));
  const status: InvoiceStatus = balance <= 0 ? 'paid' : daysOverdue > 0 ? 'overdue' : paid > 0 ? 'partial' : 'unpaid';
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
export function taxLedger(books: Books, name: string, nature: 'liability' | 'asset' = 'liability'): Ledger {
  const sys = `tax-out:${name}`, found = books.ledgers.find(l => l.system === sys);
  if (found) return found;
  // input tax is money the tax office owes back, so it sits with current assets
  const l: Ledger = { id: newId(), name, group: nature === 'asset' ? 'current-assets' : 'duties-taxes', opening: 0, system: sys };
  books.ledgers.push(l); return l;
}

/** Input tax on purchases goes to the matching "Input" ledger; US sales tax paid is part of the cost. */
const inputLedger = (out: string) => (out === 'GST collected' ? 'GST paid' : out.replace(/^Output /, 'Input '));
/** The voucher a document posts. Sales debit the customer (or cash for a sales receipt) and credit income and output tax;
 *  purchases debit expenses and input tax and credit the vendor (or cash for an expense). Credit notes and vendor
 *  credits post the same lines reversed. Quotes, proformas and purchase orders post nothing. */
export function postInvoice(books: Books, inv: Invoice, dp = 2): Voucher | null {
  const dt = docType(inv); if (inv.status !== 'sent' || !dt.posts) return null;
  const c = books.contacts.find(x => x.id === inv.customerId); if (!c && !dt.paidNow) return null;
  const t = invoiceTotals(inv, books.taxRates, dp, taxContext(books, inv)), r = (x: number) => roundTo(x, dp), lines: VoucherLine[] = [];
  const party = dt.paidNow ? (inv.depositTo || (dt.side === 'sales' ? 'bank' : 'bank')) : contactLedger(books, c!).id;
  const acc = new Map<Id, number>(), add = (l: Id, v: number) => acc.set(l, r((acc.get(l) ?? 0) + v));
  if (dt.side === 'sales') {
    inv.lines.forEach((l, i) => add(books.items.find(x => x.id === l.itemId)?.incomeLedger ?? 'sales', t.lines[i].net));
    if (t.shipping) add('sales', t.shipping);
    for (const tx of t.taxByRate) if (tx.tax) add(taxLedger(books, tx.ledger).id, tx.tax);
    if (t.tcs) add(taxLedger(books, 'TCS payable').id, t.tcs);
    lines.push({ ledger: party, debit: t.total, credit: 0 }); for (const [ledger, v] of acc) if (v) lines.push({ ledger, debit: 0, credit: v });
  } else {
    const us = regimeOf(books.company.country) === 'us-sales';
    inv.lines.forEach((l, i) => { const led = l.ledger || books.items.find(x => x.id === l.itemId)?.expenseLedger || 'purchases'; add(led, t.lines[i].net + (us ? t.lines[i].tax : 0)); });
    if (t.shipping) add('purchases', t.shipping);
    if (!us) for (const tx of t.taxByRate) if (tx.tax) add(taxLedger(books, inputLedger(tx.ledger), 'asset').id, tx.tax);
    if (t.tcs) add(taxLedger(books, 'TCS receivable', 'asset').id, t.tcs); // a vendor collected tax at source from us
    for (const [ledger, v] of acc) if (v) lines.push({ ledger, debit: v, credit: 0 }); lines.push({ ledger: party, debit: 0, credit: t.total });
  }
  if (dt.reverses) for (const l of lines) [l.debit, l.credit] = [l.credit, l.debit];
  const fx = fxRate(books, inv); if (fx !== 1) for (const l of lines) { l.debit = r(l.debit * fx); l.credit = r(l.credit * fx); }
  const vt: VoucherType = dt.side === 'sales' ? (dt.reverses ? 'credit-note' : 'sales') : (dt.reverses ? 'debit-note' : 'purchase');
  const who = c?.name ?? 'cash';
  return balance({ id: `v-${inv.id}`, type: vt, number: inv.number, date: inv.date, lines, narration: `${dt.name} ${inv.number} ${dt.side === 'sales' ? 'to' : 'from'} ${who}`, source: { kind: 'invoice', id: inv.id } }, dp);
}
/** A payment received (debit bank, credit the customer) or made (debit the vendor, credit bank). */
export function postPayment(books: Books, p: Payment, dp = 2): Voucher | null {
  const c = books.contacts.find(x => x.id === p.contactId); if (!c || !(p.amount > 0)) return null;
  const out = p.direction === 'out', pr = fxRate(books, p), cash = roundTo(p.amount * pr, dp), party = contactLedger(books, c).id;
  // tax deducted at source settles the invoice but is not cash: received, it is a credit with the tax office; made, it is owed to them
  const tds = roundTo(Math.max(0, p.tds ?? 0) * pr, dp);
  // the customer or vendor is settled at each invoice's own rate; any difference is an exchange gain or loss
  let settled = 0, alloc = 0;
  for (const a of p.allocations) { const inv = books.invoices.find(i => i.id === a.invoiceId); settled += a.amount * (inv ? fxRate(books, inv) : pr); alloc += a.amount; }
  settled = roundTo(settled + (p.amount + (p.tds ?? 0) - alloc) * pr, dp); const diff = roundTo(cash + tds - settled, dp), lines: VoucherLine[] = [];
  if (out) { lines.push({ ledger: party, debit: settled, credit: 0 }, { ledger: p.ledger, debit: 0, credit: cash }); if (tds) lines.push({ ledger: taxLedger(books, 'TDS payable').id, debit: 0, credit: tds }); if (diff) lines.push(diff > 0 ? { ledger: fxLedger(books), debit: diff, credit: 0 } : { ledger: fxLedger(books), debit: 0, credit: -diff }); }
  else { lines.push({ ledger: p.ledger, debit: cash, credit: 0 }, { ledger: party, debit: 0, credit: settled }); if (tds) lines.push({ ledger: taxLedger(books, 'TDS receivable', 'asset').id, debit: tds, credit: 0 }); if (diff) lines.push(diff > 0 ? { ledger: fxLedger(books), debit: 0, credit: diff } : { ledger: fxLedger(books), debit: -diff, credit: 0 }); }
  return balance({ id: `v-${p.id}`, type: out ? 'payment' : 'receipt', number: p.number, date: p.date, lines, narration: `Payment ${p.number} ${out ? 'to' : 'from'} ${c.name}`, source: { kind: 'payment', id: p.id } }, dp);
}
/** Exchange gains (credit) and losses (debit) on foreign currency payments. */
function fxLedger(books: Books): Id {
  if (!books.ledgers.some(l => l.id === 'fx')) books.ledgers.push({ id: 'fx', name: 'Exchange gain or loss', group: 'indirect-expenses', opening: 0, system: 'fx' });
  return 'fx';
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
/** `skipClosing` leaves out the year-end entries, so a closed year's income and expenses still show in its own reports. */
export function ledgerBalances(books: Books, to = '9999-12-31', from = '0000-01-01', skipClosing = false): Map<Id, { opening: number; debit: number; credit: number; closing: number }> {
  const out = new Map<Id, { opening: number; debit: number; credit: number; closing: number }>();
  for (const l of books.ledgers) { const n = natureOf(l.group), sign = n === 'asset' || n === 'expense' ? 1 : -1; out.set(l.id, { opening: roundTo(sign * l.opening), debit: 0, credit: 0, closing: 0 }); }
  for (const v of books.vouchers) if (!(skipClosing && v.closing)) for (const ln of v.lines) {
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
    for (const inv of books.invoices.filter(i => i.customerId === c.id && (i.kind ?? 'invoice') === 'invoice')) {
      const s = invoiceStatus(inv, books, today, dp); if (s.status === 'draft' || s.status === 'void' || s.balance <= 0) continue;
      const late = Math.max(0, daysBetween(inv.due, today)), b = AGEING.findIndex(a => late <= a.max), v = s.balance * fxRate(books, inv);
      buckets[b] = roundTo(buckets[b] + v, dp); total = roundTo(total + v, dp);
    }
    // payments not yet allocated to an invoice reduce what the customer owes
    const unallocated = roundTo(books.payments.filter(p => p.contactId === c.id && p.direction !== 'out').reduce((a, p) => a + (p.amount + (p.tds ?? 0) - p.allocations.reduce((b, x) => b + x.amount, 0)) * fxRate(books, p), 0), dp);
    return { contact: c, buckets, total: roundTo(total - unallocated, dp), credit: unallocated };
  }).filter(r => r.total !== 0 || r.credit !== 0);
  return { rows, totals: AGEING.map((_, i) => roundTo(rows.reduce((a, r) => a + r.buckets[i], 0), dp)), total: roundTo(rows.reduce((a, r) => a + r.total, 0), dp) };
}

/** What the business owes each vendor on unpaid bills, by age. */
export function payables(books: Books, today = isoToday(), dp = 2) {
  const rows = books.contacts.filter(c => c.kind === 'vendor').map(c => {
    const buckets = AGEING.map(() => 0); let total = 0;
    for (const bill of books.invoices.filter(i => i.customerId === c.id && i.kind === 'bill')) {
      const s = invoiceStatus(bill, books, today, dp); if (s.balance <= 0) continue;
      const b = AGEING.findIndex(a => Math.max(0, daysBetween(bill.due, today)) <= a.max), v = s.balance * fxRate(books, bill); buckets[b] = roundTo(buckets[b] + v, dp); total = roundTo(total + v, dp);
    }
    const unallocated = roundTo(books.payments.filter(p => p.contactId === c.id && p.direction === 'out').reduce((a, p) => a + (p.amount + (p.tds ?? 0) - p.allocations.reduce((b, x) => b + x.amount, 0)) * fxRate(books, p), 0), dp);
    return { contact: c, buckets, total: roundTo(total - unallocated, dp), credit: unallocated };
  }).filter(r => r.total !== 0 || r.credit !== 0);
  return { rows, totals: AGEING.map((_, i) => roundTo(rows.reduce((a, r) => a + r.buckets[i], 0), dp)), total: roundTo(rows.reduce((a, r) => a + r.total, 0), dp) };
}

/** A document made from another: quote → invoice, proforma → invoice, purchase order → bill, invoice → credit note. */
export function convertDoc(books: Books, src: Invoice, to: DocType): Invoice {
  const today = isoToday(), now = new Date().toISOString(), dt = DOC_TYPES[to];
  const terms = books.contacts.find(c => c.id === src.customerId)?.paymentTerms ?? books.company.paymentTerms;
  return { ...structuredClone(src), id: newId(), kind: to, number: nextDocNumber(books, to), date: today, due: dt.paidNow || dt.reverses ? today : addDays(today, terms), status: 'draft',
    againstId: dt.reverses ? src.id : undefined, convertedTo: undefined, response: undefined, reference: src.reference || src.number, createdAt: now, updatedAt: now };
}
/** The next number in a document series (invoices keep the company's own counter). */
export function nextDocNumber(books: Books, kind: DocType): string {
  if (kind === 'invoice') return nextNumber(books.company.invoicePrefix, books.company.nextInvoiceNo);
  const prefix = DOC_TYPES[kind].prefix; let n = books.invoices.filter(i => i.kind === kind).length + 1, num = nextNumber(prefix, n);
  while (books.invoices.some(i => i.number === num)) num = nextNumber(prefix, ++n); return num;
}
/** Expenses and bills in a period grouped by category (ledger), for the expense report. */
export function expenseReport(books: Books, from: string, to: string, dp = 2) {
  const rows: { date: string; number: string; vendor: string; category: string; desc: string; net: number; tax: number; total: number }[] = [];
  for (const d of books.invoices) {
    const dt = docType(d); if (d.status !== 'sent' || dt.side !== 'purchase' || !dt.posts || d.date < from || d.date > to) continue;
    const t = invoiceTotals(d, books.taxRates, dp, taxContext(books, d)), sign = (dt.reverses ? -1 : 1) * fxRate(books, d);
    d.lines.forEach((l, i) => { const led = l.ledger || books.items.find(x => x.id === l.itemId)?.expenseLedger || 'purchases';
      rows.push({ date: d.date, number: d.number, vendor: books.contacts.find(c => c.id === d.customerId)?.name ?? '', category: books.ledgers.find(x => x.id === led)?.name ?? led, desc: l.desc, net: roundTo(sign * t.lines[i].net, dp), tax: roundTo(sign * t.lines[i].tax, dp), total: roundTo(sign * (t.lines[i].net + t.lines[i].tax), dp) }); });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const byCat = new Map<string, number>(); for (const r of rows) byCat.set(r.category, roundTo((byCat.get(r.category) ?? 0) + r.total, dp));
  return { rows, byCategory: [...byCat].sort((a, b) => b[1] - a[1]), total: roundTo(rows.reduce((a, r) => a + r.total, 0), dp) };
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

// ── phase 4: inventory (weighted average cost, as Tally does by default) ───────────────────────────────────────────
export interface StockMove { date: string; ref: string; kind: string; qty: number; /** cost of stock in; 0 for stock out (valued at average) */ value: number; party?: string }
/** Every movement of an item, oldest first: bills and expenses bring stock in at their net cost, invoices and sales
 *  receipts take it out, credit notes bring it back, vendor credits send it back, adjustments correct it. */
export function stockMoves(books: Books, itemId: Id): StockMove[] {
  const out: StockMove[] = [], dp = minorDigits(books.company.currency);
  for (const d of books.invoices) {
    const dt = docType(d); if (d.status !== 'sent' || !dt.posts) continue;
    const t = d.lines.some(l => l.itemId === itemId) ? invoiceTotals(d, books.taxRates, dp, taxContext(books, d)) : null; if (!t) continue;
    const party = books.contacts.find(c => c.id === d.customerId)?.name;
    d.lines.forEach((l, i) => {
      if (l.itemId !== itemId || !l.qty) return;
      const inward = (dt.side === 'purchase') !== !!dt.reverses, cost = dt.side === 'purchase' ? roundTo(t.lines[i].net * fxRate(books, d), dp) : 0;
      out.push({ date: d.date, ref: d.number, kind: dt.name, qty: inward ? l.qty : -l.qty, value: inward ? cost : 0, party });
    });
  }
  for (const a of books.adjustments ?? []) if (a.itemId === itemId) out.push({ date: a.date, ref: 'Adjustment', kind: a.reason || 'Stock adjustment', qty: a.qty, value: a.qty > 0 ? a.value ?? 0 : 0 });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
/** Quantity and value of one item on a date, at weighted average cost. Items with no cost yet use the purchase rate. */
export function stockAt(books: Books, item: Item, to = '9999-12-31') {
  let qty = item.openingQty ?? 0, value = item.openingValue ?? 0, inQty = 0, inValue = 0, outQty = 0, outValue = 0;
  for (const m of stockMoves(books, item.id)) {
    if (m.date > to) break;
    if (m.qty > 0) { const v = m.value || m.qty * (qty > 0 ? value / qty : item.purchaseRate ?? 0); qty += m.qty; value += v; inQty += m.qty; inValue += v; }
    else { const avg = qty > 0 ? value / qty : item.purchaseRate ?? 0, v = -m.qty * avg; qty += m.qty; value = qty > 0 ? value - v : qty === 0 ? 0 : qty * avg; outQty -= m.qty; outValue += v; }
  }
  return { qty: roundTo(qty, 3), value: roundTo(value), avgCost: qty > 0 ? roundTo(value / qty, 4) : item.purchaseRate ?? 0, inQty: roundTo(inQty, 3), inValue: roundTo(inValue), outQty: roundTo(outQty, 3), outValue: roundTo(outValue) };
}
/** All stock items with opening, in, out and closing figures for a period, and which are at or below their reorder level. */
export function stockSummary(books: Books, from = '0000-01-01', to = '9999-12-31') {
  const rows = books.items.filter(i => i.trackStock).map(item => {
    const before = stockAt(books, item, addDays(from, -1)), end = stockAt(books, item, to);
    return { item, openingQty: before.qty, openingValue: before.value, inQty: roundTo(end.inQty - before.inQty, 3), inValue: roundTo(end.inValue - before.inValue), outQty: roundTo(end.outQty - before.outQty, 3), outValue: roundTo(end.outValue - before.outValue),
      qty: end.qty, value: end.value, avgCost: end.avgCost, low: item.reorderLevel != null && end.qty <= item.reorderLevel, negative: end.qty < 0 };
  });
  return { rows, openingValue: roundTo(rows.reduce((a, r) => a + r.openingValue, 0)), value: roundTo(rows.reduce((a, r) => a + r.value, 0)) };
}
/** The value of all stock on a date (closing stock for the P&L and Balance Sheet). */
export const stockValue = (books: Books, to?: string) => roundTo(books.items.filter(i => i.trackStock).reduce((a, i) => a + stockAt(books, i, to).value, 0));
/** Stock held before any entries (it sits in the opening balances, like Tally's opening stock). */
export const openingStockValue = (books: Books) => roundTo(books.items.filter(i => i.trackStock).reduce((a, i) => a + (i.openingValue ?? 0), 0));

/** Profit and loss for a period in Tally's trading form: income − expenses − opening stock + closing stock. */
export function profitAndLoss(books: Books, from: string, to: string) {
  const bal = ledgerBalances(books, to, from, true), pick = (n: Nature) => books.ledgers.filter(l => natureOf(l.group) === n).map(l => ({ l, v: (n === 'income' ? -1 : 1) * (bal.get(l.id)?.closing ?? 0) - (n === 'income' ? -1 : 1) * (bal.get(l.id)?.opening ?? 0) })).filter(x => Math.abs(x.v) >= 0.005);
  const income = pick('income'), expense = pick('expense'), openStock = stockValue(books, addDays(from, -1)), closeStock = stockValue(books, to);
  const profit = roundTo(income.reduce((a, x) => a + x.v, 0) - expense.reduce((a, x) => a + x.v, 0) - openStock + closeStock);
  return { income, expense, openStock, closeStock, profit };
}
/** Balance sheet on a date. Profit to date includes closing stock; opening stock is part of the opening balances. */
export function balanceSheet(books: Books, to: string) {
  const bal = ledgerBalances(books, to), rows = (ns: Nature[]) => books.ledgers.filter(l => ns.includes(natureOf(l.group))).map(l => ({ l, v: bal.get(l.id)?.closing ?? 0 })).filter(x => Math.abs(x.v) >= 0.005);
  const stock = stockValue(books, to), assets = rows(['asset']), liab = rows(['liability', 'equity']).map(x => ({ ...x, v: -x.v }));
  const profit = roundTo(rows(['income', 'expense']).reduce((a, x) => a - x.v, 0) + stock - openingStockValue(books)), diff = roundTo(openingDifference(books) + openingStockValue(books));
  const totalA = roundTo(assets.reduce((a, x) => a + x.v, 0) + stock), totalL = roundTo(liab.reduce((a, x) => a + x.v, 0) + profit + diff);
  return { assets, liab, stock, profit, openingDiff: diff, totalA, totalL };
}

// ── phase 4: cash, bank and reconciliation ─────────────────────────────────────────────────────────────────────────
export const cashBankLedgers = (books: Books) => books.ledgers.filter(l => l.group === 'cash-in-hand' || l.group === 'bank-accounts');
/** Cash ledgers whose balance goes below zero on any day (you cannot pay out more cash than you hold). */
export function negativeCash(books: Books): { ledger: Ledger; date: string; balance: number }[] {
  const out: { ledger: Ledger; date: string; balance: number }[] = [];
  for (const l of books.ledgers.filter(x => x.group === 'cash-in-hand')) {
    let bal = l.opening; const byDate = new Map<string, number>();
    for (const v of books.vouchers) for (const ln of v.lines) if (ln.ledger === l.id) byDate.set(v.date, (byDate.get(v.date) ?? 0) + ln.debit - ln.credit);
    for (const [d, chg] of [...byDate].sort((a, b) => a[0].localeCompare(b[0]))) { bal = roundTo(bal + chg); if (bal < 0) { out.push({ ledger: l, date: d, balance: bal }); break; } }
  }
  return out;
}
export const clearKey = (voucherId: Id, ledgerId: Id) => `${voucherId}|${ledgerId}`;
/** Bank reconciliation on a date: the book balance, entries not yet on the bank statement, and the bank's balance. */
export function reconciliation(books: Books, ledgerId: Id, to: string) {
  const cleared = books.cleared ?? {}, rows: { key: string; date: string; number: string; narration: string; debit: number; credit: number; cleared?: string }[] = [];
  for (const v of books.vouchers) if (v.date <= to) for (const ln of v.lines) if (ln.ledger === ledgerId) { const key = clearKey(v.id, ledgerId); rows.push({ key, date: v.date, number: v.number, narration: v.narration ?? '', debit: ln.debit, credit: ln.credit, cleared: cleared[key] }); }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const books_ = ledgerBalances(books, to).get(ledgerId)?.closing ?? 0, open = rows.filter(r => !r.cleared || r.cleared > to);
  const notInBank = roundTo(open.reduce((a, r) => a + r.debit - r.credit, 0));
  return { rows, bookBalance: roundTo(books_), deposits: roundTo(open.reduce((a, r) => a + r.debit, 0)), withdrawals: roundTo(open.reduce((a, r) => a + r.credit, 0)), bankBalance: roundTo(books_ - notInBank) };
}
/** A bank statement line read from a CSV export. */
export interface StatementLine { date: string; desc: string; amount: number }
/** Read a bank's CSV: finds the date, description and either an amount column or separate debit/credit columns. */
export function parseStatementCsv(text: string): StatementLine[] {
  const rows = text.replace(/\r/g, '').split('\n').filter(r => r.trim()).map(r => { const out: string[] = []; let cur = '', q = false; for (const ch of r) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); });
  if (rows.length < 2) return [];
  const h = rows[0].map(x => x.toLowerCase()), find = (...ks: string[]) => h.findIndex(x => ks.some(k => x.includes(k)));
  const di = find('date'), de = find('description', 'narration', 'details', 'particular', 'memo', 'payee'), am = find('amount'), dr = find('debit', 'withdrawal', 'paid out'), cr = find('credit', 'deposit', 'paid in');
  const num = (x?: string) => { const v = (x ?? '').replace(/[^0-9.\-()]/g, ''); if (!v) return 0; const n = parseFloat(v.replace(/[()]/g, '')); return /\(.*\)/.test(v) ? -n : n; };
  const iso = (x: string) => { let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(x); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(x); if (!m) return ''; const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
  return rows.slice(1).map(r => ({ date: iso(r[di] ?? ''), desc: r[de] ?? '', amount: am >= 0 ? num(r[am]) : num(r[cr]) - Math.abs(num(r[dr])) })).filter(x => x.date && x.amount);
}
/** Match statement lines to uncleared book entries of the same amount within a few days; returns keys → bank dates. */
export function autoMatch(books: Books, ledgerId: Id, lines: StatementLine[], days = 4): Record<string, string> {
  const rec = reconciliation(books, ledgerId, '9999-12-31'), used = new Set<string>(), out: Record<string, string> = {};
  for (const s of lines) {
    const hit = rec.rows.filter(r => !r.cleared && !used.has(r.key) && Math.abs((r.debit - r.credit) - s.amount) < 0.005 && Math.abs(daysBetween(r.date, s.date)) <= days)
      .sort((a, b) => Math.abs(daysBetween(a.date, s.date)) - Math.abs(daysBetween(b.date, s.date)))[0];
    if (hit) { used.add(hit.key); out[hit.key] = s.date; }
  }
  return out;
}

// ── phase 5: recurring documents and reminders ─────────────────────────────────────────────────────────────────────
export interface Recurring { id: Id; sourceId: Id; every: 'week' | 'month' | 'quarter' | 'year'; next: string; end?: string; /** post straight away, or leave as drafts to check */ post: boolean; active: boolean; made: number }
export function addPeriod(iso: string, every: Recurring['every']): string {
  if (every === 'week') return addDays(iso, 7);
  const [y, m, d] = iso.split('-').map(Number), months = every === 'month' ? 1 : every === 'quarter' ? 3 : 12, t = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); // 31 Jan + 1 month = 28/29 Feb
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
/** Make every document that is due by today from its recurring profile; returns what was made. */
export function runRecurring(books: Books, today = isoToday()): Invoice[] {
  const made: Invoice[] = [];
  for (const r of books.recurring ?? []) {
    const src = books.invoices.find(i => i.id === r.sourceId); if (!r.active || !src) continue;
    let guard = 0;
    while (r.next <= today && (!r.end || r.next <= r.end) && guard++ < 120) {
      if (isLocked(books, r.next)) { r.next = addPeriod(r.next, r.every); continue; } // never add entries to a closed period
      const kind = src.kind ?? 'invoice', now = new Date().toISOString();
      const d: Invoice = { ...structuredClone(src), id: newId(), number: nextDocNumber(books, kind), date: r.next, due: addDays(r.next, Math.max(0, daysBetween(src.date, src.due))), status: r.post ? 'sent' : 'draft', reminders: undefined, convertedTo: undefined, response: undefined, againstId: undefined, createdAt: now, updatedAt: now };
      books.invoices.push(d); if (kind === 'invoice') books.company.nextInvoiceNo++; made.push(d); r.made++; r.next = addPeriod(r.next, r.every);
    }
    if (r.end && r.next > r.end) r.active = false;
  }
  if (made.length) repost(books);
  return made;
}
/** Overdue invoices to chase, most overdue first, with when each was last reminded. */
export function overdueInvoices(books: Books, today = isoToday()) {
  const dp = minorDigits(books.company.currency);
  return books.invoices.filter(i => (i.kind ?? 'invoice') === 'invoice').map(inv => ({ inv, s: invoiceStatus(inv, books, today, dp), contact: books.contacts.find(c => c.id === inv.customerId) }))
    .filter(x => x.s.status === 'overdue').sort((a, b) => b.s.daysOverdue - a.s.daysOverdue).map(x => ({ ...x, last: x.inv.reminders?.at(-1) }));
}
/** A polite reminder that becomes firmer the longer the invoice is overdue. */
export function reminderText(books: Books, inv: Invoice, days: number, balance: string, due: string): { subject: string; body: string } {
  const c = books.contacts.find(x => x.id === inv.customerId), co = books.company.name, hi = `Hello ${c?.name ?? ''},`;
  if (days <= 14) return { subject: `Friendly reminder: invoice ${inv.number}`, body: `${hi}\n\nThis is a friendly reminder that invoice ${inv.number} for ${balance} was due on ${due}. If you have already paid, thank you and please ignore this message.\n\nKind regards,\n${co}` };
  if (days <= 45) return { subject: `Overdue: invoice ${inv.number}`, body: `${hi}\n\nInvoice ${inv.number} for ${balance} is now ${days} days overdue (due ${due}). Please arrange payment, or let us know if there is a problem with the invoice.\n\nKind regards,\n${co}` };
  return { subject: `Final reminder: invoice ${inv.number}`, body: `${hi}\n\nInvoice ${inv.number} for ${balance} is ${days} days overdue (due ${due}). Please pay within 7 days. If we do not hear from you we may need to stop further work.\n\nRegards,\n${co}` };
}
/** Everything that matches a search, across documents, contacts, items, vouchers and ledgers. */
export function searchBooks(books: Books, q: string, limit = 30) {
  const v = q.trim().toLowerCase(); if (v.length < 2) return [];
  const hit = (...xs: (string | number | undefined)[]) => xs.some(x => x != null && String(x).toLowerCase().includes(v)), out: { kind: string; id: Id; title: string; sub: string; date?: string }[] = [];
  const dp = minorDigits(books.company.currency);
  for (const d of books.invoices) { const c = books.contacts.find(x => x.id === d.customerId)?.name, t = invoiceTotals(d, books.taxRates, dp).total; if (hit(d.number, c, d.reference, d.notes, t.toFixed(dp), ...d.lines.map(l => l.desc))) out.push({ kind: docType(d).name, id: d.id, title: `${d.number}${c ? ' · ' + c : ''}`, sub: `${docCurrency(books, d)} ${t.toFixed(dp)}`, date: d.date }); }
  for (const c of books.contacts) if (hit(c.name, c.company, c.email, c.phone, c.taxId, c.city)) out.push({ kind: c.kind === 'vendor' ? 'Vendor' : 'Customer', id: c.id, title: c.name, sub: [c.email, c.city].filter(Boolean).join(' · ') });
  for (const i of books.items) if (hit(i.name, i.sku, i.hsn, i.description)) out.push({ kind: 'Item', id: i.id, title: i.name, sub: i.sku ?? '' });
  for (const p of books.payments) { const c = books.contacts.find(x => x.id === p.contactId)?.name; if (hit(p.number, c, p.reference, p.amount.toFixed(dp))) out.push({ kind: p.direction === 'out' ? 'Payment made' : 'Payment received', id: p.id, title: `${p.number} · ${c ?? ''}`, sub: p.amount.toFixed(dp), date: p.date }); }
  for (const vo of books.vouchers.filter(x => !x.source)) if (hit(vo.number, vo.narration)) out.push({ kind: 'Voucher', id: vo.id, title: vo.number, sub: vo.narration ?? '', date: vo.date });
  for (const l of books.ledgers) if (hit(l.name)) out.push({ kind: 'Ledger', id: l.id, title: l.name, sub: groupOf(l.group)?.name ?? '' });
  return out.slice(0, limit);
}
