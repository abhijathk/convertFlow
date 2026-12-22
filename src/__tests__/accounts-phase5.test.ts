import { describe, it, expect } from 'vitest';
import { newBooks, repost, trialBalance, ledgerBalances, invoiceStatus, receivables, runRecurring, addPeriod, overdueInvoices, reminderText, searchBooks, isLocked, fxRate, type Company, type Books } from '../lib/accounts/model';
import { xlsxBlob } from '../lib/accounts/excel';

const co = (): Company => ({ id: 'c', name: 'Northwind', country: 'GB', currency: 'GBP', locale: 'en-GB', fyStartMonth: 4, taxName: 'VAT', template: 'minimal', invoicePrefix: 'INV-', nextInvoiceNo: 1, paymentTerms: 14, notes: '', terms: '', createdAt: '' });
function books(): Books {
  const b = newBooks(co(), 20);
  b.contacts.push({ id: 'us', kind: 'customer', name: 'Acme Inc', country: 'US', createdAt: '' }, { id: 'ada', kind: 'customer', name: 'Ada', country: 'GB', email: 'ada@example.com', createdAt: '' });
  return b;
}

describe('other currencies', () => {
  it('posts at the invoice rate and books the exchange difference when paid', () => {
    const b = books();
    b.invoices.push({ id: 'i1', number: 'INV-0001', date: '2026-05-01', due: '2026-05-31', customerId: 'us', currency: 'USD', rate: 0.8, lines: [{ desc: 'Consulting', qty: 10, rate: 100 }], status: 'sent', createdAt: '', updatedAt: '' });
    repost(b); expect(ledgerBalances(b).get('sales')!.closing).toBe(-800); expect(receivables(b, '2026-05-02').total).toBe(800);
    // paid in full in dollars when the dollar is worth 0.78
    b.payments.push({ id: 'p1', number: 'R1', date: '2026-05-20', contactId: 'us', amount: 1000, currency: 'USD', rate: 0.78, ledger: 'bank', allocations: [{ invoiceId: 'i1', amount: 1000 }], createdAt: '' });
    repost(b); const bal = ledgerBalances(b);
    expect(bal.get('bank')!.closing).toBe(780); expect(bal.get('fx')!.closing).toBe(20); // a £20 loss
    expect(invoiceStatus(b.invoices[0], b).status).toBe('paid'); expect(receivables(b).total).toBe(0);
    const tb = trialBalance(b); expect(tb.debit).toBe(tb.credit); expect(fxRate(b, { currency: 'GBP', rate: 2 })).toBe(1);
  });
});

describe('recurring, reminders, search and locking', () => {
  it('makes recurring invoices on schedule, including month ends', () => {
    expect(addPeriod('2026-01-31', 'month')).toBe('2026-02-28'); expect(addPeriod('2026-12-15', 'quarter')).toBe('2027-03-15'); expect(addPeriod('2026-05-01', 'week')).toBe('2026-05-08');
    const b = books();
    b.invoices.push({ id: 'src', number: 'INV-0001', date: '2026-01-05', due: '2026-01-19', customerId: 'ada', lines: [{ desc: 'Hosting', qty: 1, rate: 30, taxRateId: 'std' }], status: 'sent', createdAt: '', updatedAt: '' }); b.company.nextInvoiceNo = 2;
    b.recurring = [{ id: 'r', sourceId: 'src', every: 'month', next: '2026-02-05', end: '2026-04-30', post: true, active: true, made: 0 }];
    const made = runRecurring(b, '2026-06-01');
    expect(made.map(d => [d.number, d.date, d.due])).toEqual([['INV-0002', '2026-02-05', '2026-02-19'], ['INV-0003', '2026-03-05', '2026-03-19'], ['INV-0004', '2026-04-05', '2026-04-19']]);
    expect(b.recurring[0].active).toBe(false); expect(runRecurring(b, '2026-12-31')).toHaveLength(0); expect(b.vouchers).toHaveLength(4);
  });
  it('lists overdue invoices with reminder text that gets firmer', () => {
    const b = books(); b.invoices.push({ id: 'a', number: 'INV-0009', date: '2026-01-01', due: '2026-01-15', customerId: 'ada', lines: [{ desc: 'x', qty: 1, rate: 100 }], status: 'sent', createdAt: '', updatedAt: '' }); repost(b);
    const o = overdueInvoices(b, '2026-03-01'); expect(o[0].s.daysOverdue).toBe(45);
    expect(reminderText(b, b.invoices[0], 5, '£100', '15 Jan').subject).toMatch(/^Friendly/); expect(reminderText(b, b.invoices[0], 45, '£100', '15 Jan').subject).toMatch(/^Overdue/); expect(reminderText(b, b.invoices[0], 60, '£100', '15 Jan').subject).toMatch(/^Final/);
    expect(searchBooks(b, 'inv-0009')[0]).toMatchObject({ kind: 'Invoice', id: 'a' }); expect(searchBooks(b, 'example.com')[0]).toMatchObject({ kind: 'Customer' });
    b.company.lockedUntil = '2026-03-31'; expect(isLocked(b, '2026-03-31')).toBe(true); expect(isLocked(b, '2026-04-01')).toBe(false);
  });
  it('writes Excel workbooks', async () => {
    const blob = await xlsxBlob([{ name: 'Trial Balance', rows: [['Ledger', 'Debit'], ['Bank', 12.5]] }, { name: 'Bad/name:[x]', rows: [['a']] }]);
    const X = await import('xlsx'), wb = X.read(new Uint8Array(await blob.arrayBuffer()), { type: 'array' });
    expect(wb.SheetNames).toEqual(['Trial Balance', 'Bad name  x ']); expect(wb.Sheets['Trial Balance'].B2.v).toBe(12.5);
  });
});

describe('recurring and the lock', () => {
  it('skips dates in a locked period', () => {
    const b = books(); b.company.lockedUntil = '2026-02-28';
    b.invoices.push({ id: 'src', number: 'INV-0001', date: '2026-01-05', due: '2026-01-19', customerId: 'ada', lines: [{ desc: 'Hosting', qty: 1, rate: 30 }], status: 'sent', createdAt: '', updatedAt: '' });
    b.recurring = [{ id: 'r', sourceId: 'src', every: 'month', next: '2026-02-05', post: false, active: true, made: 0 }];
    expect(runRecurring(b, '2026-03-10').map(d => d.date)).toEqual(['2026-03-05']);
  });
});
