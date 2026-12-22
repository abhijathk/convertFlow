import { describe, it, expect } from 'vitest';
import { newBooks, repost, stockAt, stockSummary, stockMoves, profitAndLoss, balanceSheet, negativeCash, reconciliation, parseStatementCsv, autoMatch, clearKey, type Company, type Books, type Invoice } from '../lib/accounts/model';

const co = (): Company => ({ id: 'c', name: 'Co', country: 'GB', currency: 'GBP', locale: 'en-GB', fyStartMonth: 4, taxName: 'VAT', template: 'minimal', invoicePrefix: 'INV-', nextInvoiceNo: 1, paymentTerms: 14, notes: '', terms: '', createdAt: '' });
let n = 0;
const doc = (b: Books, kind: Invoice['kind'], customerId: string, date: string, lines: Invoice['lines'], extra: Partial<Invoice> = {}) => { const d: Invoice = { id: 'd' + ++n, kind, number: `${kind}-${n}`, date, due: date, customerId, lines, status: 'sent', createdAt: '', updatedAt: '', ...extra }; b.invoices.push(d); return d; };
function books() {
  const b = newBooks(co(), 20);
  b.contacts.push({ id: 'cust', kind: 'customer', name: 'Ada', country: 'GB', createdAt: '' }, { id: 'ven', kind: 'vendor', name: 'Wholesale Ltd', country: 'GB', createdAt: '' });
  b.items.push({ id: 'mug', name: 'Mug', kind: 'goods', unit: 'pcs', rate: 12, taxRateId: 'std', trackStock: true, openingQty: 10, openingValue: 40, reorderLevel: 5 });
  b.ledgers.find(l => l.id === 'capital')!.opening = 40; // the opening stock was paid for by the owner
  return b;
}

describe('inventory', () => {
  it('values stock at weighted average cost through purchases, sales, returns and adjustments', () => {
    const b = books();
    doc(b, 'bill', 'ven', '2026-05-01', [{ itemId: 'mug', desc: 'Mugs', qty: 10, rate: 6, taxRateId: 'std' }]);         // 20 @ (40+60)/20 = 5.00
    doc(b, 'invoice', 'cust', '2026-05-03', [{ itemId: 'mug', desc: 'Mugs', qty: 12, rate: 12, taxRateId: 'std' }]);     // 8 left, value 40
    doc(b, 'credit-note', 'cust', '2026-05-04', [{ itemId: 'mug', desc: 'Return', qty: 1, rate: 12, taxRateId: 'std' }]); // 9 @ 5 = 45
    b.adjustments = [{ id: 'a', date: '2026-05-05', itemId: 'mug', qty: -2, reason: 'Broken' }];                         // 7 @ 5 = 35
    repost(b);
    expect(stockMoves(b, 'mug').map(m => m.qty)).toEqual([10, -12, 1, -2]);
    expect(stockAt(b, b.items[0], '2026-05-03')).toMatchObject({ qty: 8, value: 40, avgCost: 5 });
    const s = stockSummary(b, '2026-05-01', '2026-05-31').rows[0];
    expect(s).toMatchObject({ openingQty: 10, openingValue: 40, inQty: 11, outQty: 14, qty: 7, value: 35, low: false });
    b.adjustments.push({ id: 'b', date: '2026-05-06', itemId: 'mug', qty: -3, reason: 'Used' });
    expect(stockSummary(b).rows[0]).toMatchObject({ qty: 4, low: true });
  });
  it('puts stock into the P&L and balance sheet so they still balance', () => {
    const b = books();
    doc(b, 'bill', 'ven', '2026-05-01', [{ itemId: 'mug', desc: 'Mugs', qty: 10, rate: 6, taxRateId: 'std' }]);
    doc(b, 'invoice', 'cust', '2026-05-03', [{ itemId: 'mug', desc: 'Mugs', qty: 12, rate: 12, taxRateId: 'std' }]);
    repost(b);
    const pl = profitAndLoss(b, '2026-04-01', '2027-03-31');
    expect(pl).toMatchObject({ openStock: 40, closeStock: 40 }); expect(pl.profit).toBe(144 - 60 - 40 + 40); // sales − purchases − opening + closing
    const bs = balanceSheet(b, '2027-03-31'); expect(bs.stock).toBe(40); expect(bs.totalA).toBe(bs.totalL);
  });
});

describe('cash and bank', () => {
  it('warns when cash goes below zero', () => {
    const b = books(); doc(b, 'expense', '', '2026-05-01', [{ desc: 'Taxi', qty: 1, rate: 30 }], { depositTo: 'cash' }); repost(b);
    expect(negativeCash(b)[0]).toMatchObject({ date: '2026-05-01', balance: -30 });
  });
  it('reconciles the bank and matches a CSV statement', () => {
    const b = books();
    b.payments.push({ id: 'p1', number: 'R1', date: '2026-05-02', contactId: 'cust', amount: 100, ledger: 'bank', allocations: [], createdAt: '' },
      { id: 'p2', number: 'P1', date: '2026-05-03', contactId: 'ven', amount: 40, ledger: 'bank', direction: 'out', allocations: [], createdAt: '' },
      { id: 'p3', number: 'R2', date: '2026-05-30', contactId: 'cust', amount: 25, ledger: 'bank', allocations: [], createdAt: '' });
    repost(b);
    const csv = 'Date,Description,Debit,Credit\n03/05/2026,Transfer from Ada,,100.00\n05/05/2026,"Wholesale, Ltd",40.00,\n06/05/2026,Bank fee,2.50,';
    const st = parseStatementCsv(csv); expect(st).toEqual([{ date: '2026-05-03', desc: 'Transfer from Ada', amount: 100 }, { date: '2026-05-05', desc: 'Wholesale, Ltd', amount: -40 }, { date: '2026-05-06', desc: 'Bank fee', amount: -2.5 }]);
    b.cleared = autoMatch(b, 'bank', st); expect(Object.keys(b.cleared).sort()).toEqual([clearKey('v-p1', 'bank'), clearKey('v-p2', 'bank')].sort());
    const r = reconciliation(b, 'bank', '2026-05-31'); expect(r).toMatchObject({ bookBalance: 85, deposits: 25, withdrawals: 0, bankBalance: 60 });
  });
});
