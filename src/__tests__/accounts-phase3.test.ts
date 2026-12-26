import { describe, it, expect } from 'vitest';
import { newBooks, repost, trialBalance, invoiceStatus, ledgerBalances, convertDoc, nextDocNumber, payables, receivables, expenseReport, type Company, type Books, type Invoice } from '../lib/accounts/model';
import { gstr3b, bas, vatReturn } from '../lib/accounts/tax-reports';

const co = (country = 'GB', region?: string): Company => ({ id: 'c', name: 'Co', country, region, currency: country === 'IN' ? 'INR' : country === 'AU' ? 'AUD' : 'GBP', locale: 'en', fyStartMonth: 4, taxName: country === 'GB' ? 'VAT' : 'GST', template: 'minimal', invoicePrefix: 'INV-', nextInvoiceNo: 1, paymentTerms: 14, notes: '', terms: '', createdAt: '' });
const doc = (b: Books, kind: Invoice['kind'], customerId: string, lines: Invoice['lines'], extra: Partial<Invoice> = {}): Invoice => {
  const d: Invoice = { id: `${kind}-${b.invoices.length}`, kind, number: nextDocNumber(b, kind ?? 'invoice'), date: '2026-05-10', due: '2026-05-24', customerId, lines, status: 'sent', createdAt: '', updatedAt: '', ...extra };
  b.invoices.push(d); if (kind === 'invoice') b.company.nextInvoiceNo++; return d;
};
const balanced = (b: Books) => { repost(b); const tb = trialBalance(b); expect(tb.debit).toBe(tb.credit); };
function books(country = 'GB', region?: string) {
  const b = newBooks(co(country, region), 20);
  b.contacts.push({ id: 'cust', kind: 'customer', name: 'Ada', country, region, createdAt: '' }, { id: 'ven', kind: 'vendor', name: 'Paper Supplies', country, region, createdAt: '' });
  b.ledgers.push({ id: 'office', name: 'Office supplies', group: 'indirect-expenses', opening: 0 });
  return b;
}

describe('sales documents', () => {
  it('quotes convert to invoices and post nothing until then', () => {
    const b = books(), q = doc(b, 'quote', 'cust', [{ desc: 'Design', qty: 2, rate: 100, taxRateId: 'std' }]);
    repost(b); expect(b.vouchers).toHaveLength(0); expect(invoiceStatus(q, b).status).toBe('open');
    const inv = convertDoc(b, q, 'invoice'); expect(inv.number).toBe('INV-0001'); expect(inv.reference).toBe('QT-0001'); expect(inv.lines).toEqual(q.lines);
    inv.status = 'sent'; b.invoices.push(inv); q.convertedTo = inv.id; repost(b);
    expect(invoiceStatus(q, b).status).toBe('converted'); expect(invoiceStatus(inv, b, '2026-05-01').total).toBe(240);
  });
  it('a credit note reduces the invoice and reverses sales and VAT', () => {
    const b = books(), inv = doc(b, 'invoice', 'cust', [{ desc: 'Design', qty: 1, rate: 500, taxRateId: 'std' }]);
    const cn = convertDoc(b, inv, 'credit-note'); cn.lines[0].rate = 100; cn.status = 'sent'; b.invoices.push(cn);
    balanced(b); const s = invoiceStatus(inv, b, '2026-05-11'); expect(s.paid).toBe(120); expect(s.balance).toBe(480);
    const bal = ledgerBalances(b); expect(bal.get('sales')!.closing).toBe(-400); expect(receivables(b, '2026-05-11').total).toBe(480);
    expect(vatReturn(b, '2026-04-01', '2027-03-31').output).toBe(80);
  });
  it('a sales receipt is paid at once into bank', () => {
    const b = books(); doc(b, 'sales-receipt', 'cust', [{ desc: 'Walk-in sale', qty: 1, rate: 50, taxRateId: 'std' }], { depositTo: 'cash' });
    balanced(b); expect(ledgerBalances(b).get('cash')!.closing).toBe(60); expect(receivables(b).total).toBe(0);
  });
});

describe('purchases', () => {
  it('bills post to expenses and input VAT, are paid by payments out, and show in payables', () => {
    const b = books(), bill = doc(b, 'bill', 'ven', [{ desc: 'Paper', qty: 10, rate: 5, taxRateId: 'std', ledger: 'office' }]);
    b.payments.push({ id: 'po1', number: 'PAY-0001', date: '2026-05-20', contactId: 'ven', amount: 40, ledger: 'bank', direction: 'out', allocations: [{ invoiceId: bill.id, amount: 40 }], createdAt: '' });
    balanced(b); const bal = ledgerBalances(b);
    expect(bal.get('office')!.closing).toBe(50); expect(bal.get('bank')!.closing).toBe(-40);
    expect(invoiceStatus(bill, b, '2026-05-21')).toMatchObject({ status: 'partial', balance: 20 }); expect(payables(b, '2026-05-21').total).toBe(20);
    expect(b.ledgers.find(l => l.name === 'Input VAT 20%')?.group).toBe('current-assets');
    doc(b, 'invoice', 'cust', [{ desc: 'Sale', qty: 1, rate: 200, taxRateId: 'std' }]);
    expect(vatReturn(b, '2026-04-01', '2027-03-31')).toMatchObject({ output: 40, input: 10, net: 30 });
  });
  it('expenses are paid at once; vendor credits reverse; purchase orders convert to bills', () => {
    const b = books(); doc(b, 'expense', '', [{ desc: 'Taxi', qty: 1, rate: 30, taxRateId: 'std', ledger: 'office' }], { depositTo: 'cash' });
    const po = doc(b, 'purchase-order', 'ven', [{ desc: 'Toner', qty: 2, rate: 40, taxRateId: 'std', ledger: 'office' }]);
    const bill = convertDoc(b, po, 'bill'); expect(bill.number).toBe('BILL-0001'); bill.status = 'sent'; b.invoices.push(bill);
    const vc = convertDoc(b, bill, 'vendor-credit'); vc.lines = [{ desc: 'Damaged toner', qty: 1, rate: 40, taxRateId: 'std', ledger: 'office' }]; vc.status = 'sent'; b.invoices.push(vc);
    balanced(b); expect(ledgerBalances(b).get('office')!.closing).toBe(30 + 80 - 40); expect(invoiceStatus(bill, b, '2026-05-11').balance).toBe(48);
    const r = expenseReport(b, '2026-04-01', '2027-03-31'); expect(r.total).toBe(36 + 96 - 48); expect(r.byCategory).toEqual([['Office supplies', 84]]);
  });
  it('claims input tax in GSTR-3B and BAS 1B', () => {
    const b = books('IN', 'Maharashtra'); b.taxRates = [{ id: 'g18', name: 'GST 18%', rate: 18 }];
    doc(b, 'invoice', 'cust', [{ desc: 'Sale', qty: 1, rate: 1000, taxRateId: 'g18' }]); doc(b, 'bill', 'ven', [{ desc: 'Stock', qty: 1, rate: 400, taxRateId: 'g18' }]);
    balanced(b); const r = gstr3b(b, '2026-04-01', '2027-03-31'); expect(r.itc).toEqual({ igst: 0, cgst: 36, sgst: 36 }); expect(r.payable).toEqual({ igst: 0, cgst: 54, sgst: 54 });
    const a = books('AU', 'NSW'); a.taxRates = [{ id: 'gst', name: 'GST 10%', rate: 10 }];
    doc(a, 'invoice', 'cust', [{ desc: 'Sale', qty: 1, rate: 1000, taxRateId: 'gst' }]); doc(a, 'bill', 'ven', [{ desc: 'Stock', qty: 1, rate: 300, taxRateId: 'gst' }]);
    balanced(a); expect(bas(a, '2026-04-01', '2027-03-31')).toMatchObject({ a1: 100, b1: 30, g11: 330, net: 70 });
  });
});

describe('phase 3 PDFs', () => {
  it('renders every document type, a packing slip and the expense report', async () => {
    const { renderInvoicePdf, renderExpenseReportPdf } = await import('../lib/accounts/pdf');
    const { DOC_TYPES } = await import('../lib/accounts/model');
    const b = books();
    for (const k of Object.keys(DOC_TYPES) as Invoice['kind'][]) {
      const d = doc(b, k, DOC_TYPES[k!].side === 'sales' ? 'cust' : 'ven', [{ desc: 'Line', qty: 1, rate: 10, taxRateId: 'std', ledger: 'office' }]);
      expect(String.fromCharCode(...(await renderInvoicePdf(b, d)).slice(0, 5)), k).toBe('%PDF-');
    }
    repost(b);
    expect(String.fromCharCode(...(await renderInvoicePdf(b, b.invoices[0], undefined, { packingSlip: true })).slice(0, 5))).toBe('%PDF-');
    expect(String.fromCharCode(...(await renderExpenseReportPdf(b, '2026-04-01', '2027-03-31')).slice(0, 5))).toBe('%PDF-');
  });
});
