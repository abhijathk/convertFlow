// India: tax deducted at source (TDS) and tax collected at source (TCS), worked out from the books.
//  · TDS you deduct when paying a vendor is recorded on the payment; it settles the bill but is owed to the government
//    ("TDS payable") until you deposit it. The report lists what the quarterly return (Form 26Q) asks for.
//  · TDS a customer deducts when paying you is recorded on the payment you receive; it is a credit with the tax office
//    ("TDS receivable") that you claim in your own return and match against Form 26AS.
//  · TCS is a percentage added to an invoice. Collected on sales it is owed to the government ("TCS payable"), and the
//    quarterly return is Form 27EQ. TCS a vendor collected from you is a credit ("TCS receivable").
import { roundTo, docType, invoiceTotals, taxContext, minorDigits, fxRate, ledgerBalances, type Books, type Payment, type Id } from './model';

/** Common sections with their usual rates. The rates are a starting point: check the current rate and any lower-deduction
 *  certificate before relying on them. */
export const TDS_SECTIONS: { code: string; name: string; rate: number }[] = [
  { code: '194C', name: 'Contractors (individual / HUF 1%, others 2%)', rate: 2 }, { code: '194J', name: 'Professional or technical fees', rate: 10 },
  { code: '194H', name: 'Commission or brokerage', rate: 2 }, { code: '194I', name: 'Rent (land and building 10%, machinery 2%)', rate: 10 },
  { code: '194Q', name: 'Purchase of goods over ₹50 lakh', rate: 0.1 }, { code: '194A', name: 'Interest other than on securities', rate: 10 },
  { code: '194O', name: 'E-commerce operators', rate: 0.1 }, { code: '192', name: 'Salary', rate: 0 }, { code: 'Other', name: 'Other section', rate: 0 },
];
export const TCS_RATES = [{ rate: 0.1, label: 'Sale of goods over ₹50 lakh (206C(1H)) · 0.1%' }, { rate: 1, label: 'Scrap, forest produce, minerals · 1%' }, { rate: 2, label: 'Other 206C goods · 2%' }, { rate: 5, label: 'Higher rate · 5%' }];

const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;
/** The PAN from a PAN or a GSTIN (a GSTIN contains the PAN), or '' when there is none. */
export function panOf(taxId?: string): string {
  const v = (taxId ?? '').trim().toUpperCase(); if (PAN.test(v)) return v;
  return v.length === 15 && PAN.test(v.slice(2, 12)) ? v.slice(2, 12) : '';
}
export interface TdsRow { date: string; number: string; party: string; pan: string; section: string; gross: number; tds: number; net: number; id: Id }
const tdsRows = (books: Books, from: string, to: string, dir: 'in' | 'out'): TdsRow[] =>
  books.payments.filter(p => (p.direction ?? 'in') === dir && (p.tds ?? 0) > 0 && p.date >= from && p.date <= to).map((p: Payment) => {
    const c = books.contacts.find(x => x.id === p.contactId), fx = fxRate(books, p);
    return { id: p.id, date: p.date, number: p.number, party: c?.name ?? '', pan: panOf(c?.taxId), section: p.tdsSection ?? '', gross: roundTo((p.amount + p.tds!) * fx), tds: roundTo(p.tds! * fx), net: roundTo(p.amount * fx) };
  }).sort((a, b) => a.date.localeCompare(b.date));
const sum = (xs: number[]) => roundTo(xs.reduce((a, b) => a + b, 0));

export interface TcsRow { date: string; number: string; party: string; pan: string; rate: number; value: number; tcs: number; id: Id }
const tcsRows = (books: Books, from: string, to: string, side: 'sales' | 'purchase'): TcsRow[] => {
  const dp = minorDigits(books.company.currency), out: TcsRow[] = [];
  for (const inv of books.invoices) {
    const dt = docType(inv); if (inv.status !== 'sent' || !dt.posts || dt.side !== side || !(inv.tcsRate && inv.tcsRate > 0) || inv.date < from || inv.date > to) continue;
    const t = invoiceTotals(inv, books.taxRates, dp, taxContext(books, inv)), c = books.contacts.find(x => x.id === inv.customerId), sg = (dt.reverses ? -1 : 1) * fxRate(books, inv);
    out.push({ id: inv.id, date: inv.date, number: inv.number, party: c?.name ?? '', pan: panOf(c?.taxId), rate: inv.tcsRate, value: roundTo(sg * (t.total - t.tcs)), tcs: roundTo(sg * t.tcs) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
};

/** TDS and TCS for a period, in the layout of the quarterly returns, plus what is still to be deposited. */
export function tdsTcsReport(books: Books, from: string, to: string) {
  const deducted = tdsRows(books, from, to, 'out'), suffered = tdsRows(books, from, to, 'in'), collected = tcsRows(books, from, to, 'sales'), paid = tcsRows(books, from, to, 'purchase');
  const bal = ledgerBalances(books, to), owed = (name: string) => { const l = books.ledgers.find(x => x.system === `tax-out:${name}`); return l ? roundTo(-(bal.get(l.id)?.closing ?? 0)) || 0 : 0; }; // `|| 0` turns -0 into 0
  const bySection = new Map<string, { section: string; gross: number; tds: number; count: number }>();
  for (const r of deducted) { const e = bySection.get(r.section || '—') ?? { section: r.section || '—', gross: 0, tds: 0, count: 0 }; e.gross = roundTo(e.gross + r.gross); e.tds = roundTo(e.tds + r.tds); e.count++; bySection.set(e.section, e); }
  const missingPan = [...deducted, ...suffered, ...collected].filter(r => !r.pan).length;
  return {
    deducted, suffered, collected, paid, bySection: [...bySection.values()].sort((a, b) => a.section.localeCompare(b.section)),
    totals: { deducted: sum(deducted.map(r => r.tds)), suffered: sum(suffered.map(r => r.tds)), collected: sum(collected.map(r => r.tcs)), paid: sum(paid.map(r => r.tcs)) },
    /** still owed to the government at the end of the period (deposit it, then record the payment against these ledgers) */ payable: { tds: owed('TDS payable'), tcs: owed('TCS payable') },
    /** a credit with the tax office */ receivable: { tds: roundTo(-owed('TDS receivable')) || 0, tcs: roundTo(-owed('TCS receivable')) || 0 },
    missingPan,
  };
}

/** One deductee's deductions in a period, for a certificate. */
export function tdsCertificateRows(books: Books, contactId: Id, from: string, to: string): TdsRow[] {
  return tdsRows(books, from, to, 'out').filter(r => books.payments.find(p => p.id === r.id)?.contactId === contactId);
}
