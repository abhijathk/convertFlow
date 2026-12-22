import { describe, it, expect } from 'vitest';
import { newBooks, repost, trialBalance, ledgerStatement, validateVoucher, nextVoucherNumber, openingDifference, ledgerInUse, groupTotals, customerStatement, newId, type Company, type Voucher } from '../lib/accounts/model';

const co = (): Company => ({ id: 'c', name: 'Co', country: 'GB', currency: 'GBP', locale: 'en-GB', fyStartMonth: 4, taxName: 'VAT', template: 'minimal', invoicePrefix: 'INV-', nextInvoiceNo: 1, paymentTerms: 14, notes: '', terms: '', createdAt: '' });
const v = (type: Voucher['type'], date: string, lines: [string, number, number][], number = 'X'): Voucher => ({ id: newId(), type, number, date, lines: lines.map(([ledger, debit, credit]) => ({ ledger, debit, credit })) });

describe('manual vouchers and ledgers', () => {
  it('checks vouchers the way Tally does', () => {
    const b = newBooks(co(), 20); b.ledgers.push({ id: 'rent', name: 'Rent', group: 'indirect-expenses', opening: 0 });
    expect(validateVoucher(b, v('payment', '2026-05-01', [['rent', 500, 0], ['bank', 0, 500]]))).toEqual([]);
    expect(validateVoucher(b, v('payment', '2026-05-01', [['rent', 500, 0], ['capital', 0, 500]]))).toContain('A payment is credited to a cash or bank ledger.');
    expect(validateVoucher(b, v('contra', '2026-05-01', [['cash', 100, 0], ['rent', 0, 100]]))).toContain('A contra voucher only moves money between cash and bank ledgers.');
    expect(validateVoucher(b, v('journal', '2026-05-01', [['rent', 100, 0], ['capital', 0, 90]]))[0]).toMatch(/must be equal/);
    expect(nextVoucherNumber(b, 'payment')).toBe('PMT-0001');
  });
  it('keeps manual vouchers through re-posting, with statements and running balances', () => {
    const b = newBooks(co(), 20); b.ledgers.push({ id: 'rent', name: 'Rent', group: 'indirect-expenses', opening: 0 });
    b.ledgers.find(l => l.id === 'capital')!.opening = 1000; b.ledgers.find(l => l.id === 'bank')!.opening = 1000;
    expect(openingDifference(b)).toBe(0);
    b.vouchers.push(v('payment', '2026-05-01', [['rent', 400, 0], ['bank', 0, 400]], 'PMT-0001'), v('contra', '2026-05-03', [['cash', 100, 0], ['bank', 0, 100]], 'CTR-0001'));
    repost(b); expect(b.vouchers).toHaveLength(2);
    const st = ledgerStatement(b, 'bank', '2026-04-01', '2027-03-31');
    expect(st.opening).toBe(1000); expect(st.rows.map(r => r.balance)).toEqual([600, 500]); expect(st.rows[0].against).toBe('Rent'); expect(st.closing).toBe(500);
    const tb = trialBalance(b); expect(tb.debit).toBe(tb.credit);
    expect(groupTotals(b).get('current-assets')).toBe(600); expect(ledgerInUse(b, 'rent')).toMatch(/has entries/); expect(ledgerInUse(b, 'bank')).toMatch(/Built-in/);
  });
  it('gives a customer statement from invoices and payments', () => {
    const b = newBooks(co(), 20);
    b.contacts.push({ id: 'ada', kind: 'customer', name: 'Ada', country: 'GB', createdAt: '', opening: 50 });
    b.invoices.push({ id: 'i1', number: 'INV-0001', date: '2026-05-02', due: '2026-05-16', customerId: 'ada', status: 'sent', createdAt: '', updatedAt: '', lines: [{ desc: 'x', qty: 1, rate: 100, taxRateId: 'std' }] });
    b.payments.push({ id: 'p1', number: 'RCPT-0001', date: '2026-05-10', contactId: 'ada', amount: 70, ledger: 'bank', allocations: [{ invoiceId: 'i1', amount: 70 }], createdAt: '' });
    repost(b); const s = customerStatement(b, 'ada', '2026-04-01', '2027-03-31');
    expect(s.opening).toBe(50); expect(s.rows.map(r => [r.number, r.balance])).toEqual([['INV-0001', 170], ['RCPT-0001', 100]]); expect(s.closing).toBe(100);
    expect(openingDifference(b)).toBe(50); // the customer's opening balance has no other side yet
  });
});

describe('statement PDF', () => {
  it('renders, with many rows over several pages', async () => {
    const { renderStatementPdf } = await import('../lib/accounts/pdf');
    const { PDFDocument } = await import('pdf-lib');
    const b = newBooks(co(), 20); b.contacts.push({ id: 'ada', kind: 'customer', name: 'Ada', country: 'GB', createdAt: '' });
    for (let i = 0; i < 60; i++) b.invoices.push({ id: 'i' + i, number: 'INV-' + i, date: '2026-05-02', due: '2026-05-16', customerId: 'ada', status: 'sent', createdAt: '', updatedAt: '', lines: [{ desc: 'x', qty: 1, rate: 10 + i }] });
    repost(b); const bytes = await renderStatementPdf(b, 'ada', '2026-04-01', '2027-03-31');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });
});
