import { describe, it, expect } from 'vitest';
import { newBooks, invoiceTotals, invoiceStatus, postInvoice, repost, trialBalance, ledgerBalances, receivables, financialYear, addDays, nextNumber, type Company, type Books, type Invoice, type Payment } from '../lib/accounts/model';

const company = (): Company => ({ id: 'c1', name: 'Northwind Studio', country: 'GB', currency: 'GBP', locale: 'en-GB', fyStartMonth: 4, taxName: 'VAT', template: 'minimal', invoicePrefix: 'INV-', nextInvoiceNo: 1, paymentTerms: 14, notes: '', terms: '', createdAt: '2026-01-01' });
function books(): Books {
  const b = newBooks(company(), 20);
  b.contacts.push({ id: 'ada', kind: 'customer', name: 'Ada Clarke', country: 'GB', createdAt: '2026-01-01' }, { id: 'bo', kind: 'customer', name: 'Bo Ltd', country: 'GB', createdAt: '2026-01-01' });
  b.items.push({ id: 'design', name: 'Design', kind: 'service', unit: 'hour', rate: 120.5, taxRateId: 'std' });
  return b;
}
const inv = (id: string, customerId: string, date: string, due: string, lines: Invoice['lines'], status: Invoice['status'] = 'sent'): Invoice => ({ id, number: id.toUpperCase(), date, due, customerId, lines, status, createdAt: date, updatedAt: date });

describe('invoice maths', () => {
  it('rounds each line, then adds, with discounts and tax per rate', () => {
    const b = books();
    const t = invoiceTotals({ lines: [{ desc: 'A', qty: 3, rate: 33.333, discountPct: 10, taxRateId: 'std' }, { desc: 'B', qty: 1, rate: 50, taxRateId: 'zero' }], shipping: 5 }, b.taxRates);
    expect(t.subtotal).toBe(150); expect(t.discount).toBe(10); expect(t.lines[0]).toEqual({ net: 90, tax: 18 });
    expect(t.taxByRate.find(x => x.id === 'std')!.tax).toBe(18); expect(t.total).toBe(150 - 10 + 18 + 5);
  });
  it('works out the status from payments and the due date', () => {
    const b = books(), i = inv('inv-1', 'ada', '2026-01-01', '2026-01-15', [{ desc: 'A', qty: 1, rate: 100, taxRateId: 'std' }]); b.invoices.push(i);
    expect(invoiceStatus(i, b, '2026-01-10').status).toBe('unpaid');
    expect(invoiceStatus(i, b, '2026-01-20')).toMatchObject({ status: 'overdue', balance: 120, daysOverdue: 5 });
    b.payments.push({ id: 'p1', number: 'RCPT-1', date: '2026-01-12', contactId: 'ada', amount: 50, ledger: 'bank', allocations: [{ invoiceId: 'inv-1', amount: 50 }], createdAt: '' });
    expect(invoiceStatus(i, b, '2026-01-12')).toMatchObject({ status: 'partial', paid: 50, balance: 70 });
    b.payments[0].allocations[0].amount = 120; b.payments[0].amount = 120;
    expect(invoiceStatus(i, b, '2026-03-01').status).toBe('paid');
    expect(invoiceStatus({ ...i, status: 'draft' }, b).status).toBe('draft');
  });
});

describe('double entry', () => {
  it('posts balanced vouchers and the trial balance agrees', () => {
    const b = books();
    b.invoices.push(inv('inv-1', 'ada', '2026-02-01', '2026-02-15', [{ itemId: 'design', desc: 'Design', qty: 3, rate: 120.5, taxRateId: 'std' }]));
    b.invoices.push(inv('inv-2', 'bo', '2026-02-03', '2026-02-17', [{ desc: 'Hosting', qty: 1, rate: 99.99, taxRateId: 'std' }], 'sent'));
    b.invoices.push(inv('inv-3', 'bo', '2026-02-04', '2026-02-18', [{ desc: 'Draft', qty: 1, rate: 10 }], 'draft'));
    const p: Payment = { id: 'p1', number: 'RCPT-0001', date: '2026-02-10', contactId: 'ada', amount: 200, ledger: 'bank', allocations: [{ invoiceId: 'inv-1', amount: 200 }], createdAt: '' };
    b.payments.push(p); repost(b);
    expect(b.vouchers).toHaveLength(3); // the draft does not post
    for (const v of b.vouchers) expect(v.lines.reduce((a, l) => a + l.debit - l.credit, 0)).toBeCloseTo(0, 9);
    const sale = postInvoice(b, b.invoices[0])!; expect(sale.lines[0].debit).toBe(433.8); // 361.50 + 72.30 VAT
    const tb = trialBalance(b); expect(tb.debit).toBe(tb.credit);
    const bal = ledgerBalances(b); expect(bal.get('bank')!.closing).toBe(200); expect(bal.get('sales')!.closing).toBe(-(361.5 + 99.99));
  });
  it('shows what each customer owes, by age', () => {
    const b = books();
    b.invoices.push(inv('a', 'ada', '2026-01-01', '2026-01-10', [{ desc: 'x', qty: 1, rate: 100 }]), inv('b', 'ada', '2026-03-01', '2026-03-31', [{ desc: 'y', qty: 1, rate: 50 }]));
    b.payments.push({ id: 'p', number: 'R1', date: '2026-03-02', contactId: 'ada', amount: 30, ledger: 'cash', allocations: [], createdAt: '' });
    const r = receivables(b, '2026-03-15');
    expect(r.rows[0].buckets).toEqual([50, 0, 0, 100, 0]); expect(r.rows[0].total).toBe(120); expect(r.total).toBe(120);
  });
});

describe('dates and numbers', () => {
  it('finds the financial year and next number', () => {
    expect(financialYear('2026-05-10', 4)).toEqual({ from: '2026-04-01', to: '2027-03-31', label: '2026-27' });
    expect(financialYear('2026-02-10', 4).from).toBe('2025-04-01'); expect(financialYear('2026-02-10', 1)).toEqual({ from: '2026-01-01', to: '2026-12-31', label: '2026' });
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08'); expect(nextNumber('INV-', 42)).toBe('INV-0042');
  });
});
