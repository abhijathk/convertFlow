// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { newBooks, repost, trialBalance, balanceSheet, profitAndLoss, invoiceStatus, receivables, payables, totalsOf, type Company, type Books, type Invoice, type Payment } from '../lib/accounts/model';
import { gstr3b, bas, vatReturn } from '../lib/accounts/tax-reports';
import { closeYear, reopenYear, closeYearIssues, nextYearToClose } from '../lib/accounts/year-end';
import { assetSchedule, postDepreciation, disposeAsset, reverseDisposal, assetRegister } from '../lib/accounts/assets';
import { tdsTcsReport, panOf } from '../lib/accounts/tds';
import { sniffMime, safeName, attachmentsValid, attachProblem, ATTACH_MAX_BYTES } from '../lib/accounts/attachments';
import { upiLink, validUpiId, validIfsc, validBsb, validAba, validIban, paymentBlock, payProblems } from '../lib/accounts/pay';
import { importBackup, exportBackup } from '../lib/accounts/store';
import { chainHash, verifyAudit, type Change } from '../lib/accounts/vault';

const co = (country: string, currency: string, taxName: string, extra: Partial<Company> = {}): Company => ({ id: 'c', name: 'Co', country, currency, locale: 'en', fyStartMonth: 4, region: country === 'IN' ? 'Maharashtra' : undefined, taxName, template: 'minimal', invoicePrefix: 'INV-', nextInvoiceNo: 1, paymentTerms: 14, notes: '', terms: '', createdAt: '', ...extra });
const inv = (id: string, customerId: string, lines: Invoice['lines'], date = '2026-05-10', extra: Partial<Invoice> = {}): Invoice => ({ id, number: id, date, due: date, customerId, lines, status: 'sent', createdAt: '', updatedAt: '', ...extra });
const pay = (id: string, contactId: string, amount: number, date: string, allocations: Payment['allocations'], extra: Partial<Payment> = {}): Payment => ({ id, number: id, date, contactId, amount, ledger: 'bank', allocations, createdAt: '', ...extra });
const balanced = (b: Books) => { repost(b); const tb = trialBalance(b); expect(tb.debit).toBe(tb.credit); };

function indian() {
  const b = newBooks(co('IN', 'INR', 'GST', { taxId: '27AAPFU0939F1ZV' }));
  b.contacts.push({ id: 'cust', kind: 'customer', name: 'Pune Traders', country: 'IN', region: 'Maharashtra', taxId: '27AAPFU0939F1ZV', createdAt: '' },
    { id: 'ven', kind: 'vendor', name: 'Mumbai Contractors', country: 'IN', region: 'Maharashtra', taxId: 'ABCDE1234F', createdAt: '' });
  return b;
}

describe('year-end closing', () => {
  function trading() {
    const b = newBooks(co('GB', 'GBP', 'VAT'));
    b.contacts.push({ id: 'cust', kind: 'customer', name: 'Ada', country: 'GB', createdAt: '' }, { id: 'ven', kind: 'vendor', name: 'Supplier', country: 'GB', createdAt: '' });
    b.invoices.push(inv('S1', 'cust', [{ desc: 'Work', qty: 1, rate: 1000 }], '2026-06-01'), inv('B1', 'ven', [{ desc: 'Stuff', qty: 1, rate: 300, ledger: 'purchases' }], '2026-07-01', { kind: 'bill' }),
      inv('S2', 'cust', [{ desc: 'Work', qty: 1, rate: 500 }], '2027-05-01'));
    b.payments.push(pay('P1', 'cust', 1000, '2026-06-10', [{ invoiceId: 'S1', amount: 1000 }]));
    repost(b); return b;
  }
  it('moves the year’s profit into retained earnings and starts the next year at zero', () => {
    const b = trading(), before = profitAndLoss(b, '2026-04-01', '2027-03-31').profit;
    expect(before).toBe(700);
    const r = closeYear(b, '2027-03-31', '2027-04-02'); expect(r).toMatchObject({ ok: true, profit: 700 });
    const tb = trialBalance(b); expect(tb.debit).toBe(tb.credit);
    expect(tb.rows.find(x => x.ledger.id === 'retained')!.credit).toBe(700);
    expect(tb.rows.some(x => x.ledger.id === 'sales' && x.credit > 0 && x.credit !== 500)).toBe(false); // only next year's 500 of sales is left
    expect(profitAndLoss(b, '2026-04-01', '2027-03-31').profit).toBe(700);   // the closed year's own P&L is unchanged
    expect(profitAndLoss(b, '2027-04-01', '2028-03-31').profit).toBe(500);   // the new year only has its own sales
    const bs = balanceSheet(b, '2027-12-31'); expect(bs.totalA).toBe(bs.totalL);
    expect(b.company.lockedUntil).toBe('2027-03-31'); expect(b.closedYears).toHaveLength(1);
  });
  it('keeps the closing entry through a repost and can be undone', () => {
    const b = trading(); closeYear(b, '2027-03-31', '2027-04-02'); repost(b);
    expect(b.vouchers.some(v => v.id === 'close-2027-03-31')).toBe(true);
    expect(reopenYear(b, '2027-03-31')).toBeNull(); repost(b);
    expect(b.vouchers.some(v => v.closing)).toBe(false); expect(b.company.lockedUntil).toBeUndefined(); expect(trialBalance(b).rows.find(x => x.ledger.id === 'retained')).toBeUndefined();
  });
  it('refuses years that have not ended, closed twice, out of order or that are not year ends', () => {
    const b = trading();
    expect(closeYear(b, '2027-03-31', '2027-03-31')).toMatchObject({ ok: false });
    expect(closeYear(b, '2027-02-28', '2027-06-01')).toMatchObject({ ok: false });
    expect(closeYear(b, '2028-03-31', '2028-04-02')).toMatchObject({ ok: true }); // closes both years at once into retained earnings
    expect(closeYear(b, '2028-03-31', '2028-04-02')).toMatchObject({ ok: false });
    expect(closeYear(b, '2027-03-31', '2028-04-02')).toMatchObject({ ok: false });
    expect(reopenYear(b, '2027-03-31')).not.toBeNull();
  });
  it('finds the next year to close and warns about drafts and unposted depreciation', () => {
    const b = trading(); expect(nextYearToClose(b, '2027-04-02')).toBe('2027-03-31'); expect(nextYearToClose(b, '2026-12-01')).toBeNull();
    b.invoices.push(inv('D1', 'cust', [{ desc: 'x', qty: 1, rate: 1 }], '2026-09-01', { status: 'draft' }));
    b.assets = [{ id: 'a1', name: 'Laptop', ledger: 'capital', cost: 1200, purchaseDate: '2026-04-01', method: 'slm', ratePct: 25 }];
    const issues = closeYearIssues(b, '2027-03-31'); expect(issues.join(' ')).toMatch(/draft/); expect(issues.join(' ')).toMatch(/Laptop/);
  });
});

describe('TDS and TCS', () => {
  it('lets a customer deduct TDS: the invoice is settled, only the net is cash, and the rest is a credit', () => {
    const b = indian(); b.invoices.push(inv('I1', 'cust', [{ desc: 'Consulting', qty: 1, rate: 10000, taxRateId: 'gst-18' }]));
    b.payments.push(pay('R1', 'cust', 10800, '2026-06-01', [{ invoiceId: 'I1', amount: 11800 }], { tds: 1000, tdsSection: '194J' }));
    balanced(b);
    expect(invoiceStatus(b.invoices[0], b, '2026-06-02', 2)).toMatchObject({ status: 'paid', balance: 0 });
    const bank = b.vouchers.find(v => v.id === 'v-R1')!.lines; expect(bank.find(l => l.ledger === 'bank')!.debit).toBe(10800);
    const rep = tdsTcsReport(b, '2026-04-01', '2026-06-30'); expect(rep.totals.suffered).toBe(1000); expect(rep.receivable.tds).toBe(1000);
    expect(receivables(b, '2026-06-02', 2).total).toBe(0);
  });
  it('deducts TDS when paying a vendor and tracks what is still to deposit', () => {
    const b = indian(); b.invoices.push(inv('B1', 'ven', [{ desc: 'Contract work', qty: 1, rate: 50000, ledger: 'purchases' }], '2026-05-05', { kind: 'bill' }));
    b.payments.push(pay('V1', 'ven', 49000, '2026-06-01', [{ invoiceId: 'B1', amount: 50000 }], { direction: 'out', tds: 1000, tdsSection: '194C' }));
    balanced(b);
    expect(payables(b, '2026-06-02', 2).total).toBe(0);
    let rep = tdsTcsReport(b, '2026-04-01', '2026-06-30');
    expect(rep.deducted).toEqual([expect.objectContaining({ party: 'Mumbai Contractors', pan: 'ABCDE1234F', section: '194C', gross: 50000, tds: 1000, net: 49000 })]);
    expect(rep.bySection).toEqual([{ section: '194C', gross: 50000, tds: 1000, count: 1 }]); expect(rep.payable.tds).toBe(1000);
    b.vouchers.push({ id: 'dep', type: 'payment', number: 'PMT-1', date: '2026-07-05', lines: [{ ledger: b.ledgers.find(l => l.name === 'TDS payable')!.id, debit: 1000, credit: 0 }, { ledger: 'bank', debit: 0, credit: 1000 }] });
    rep = tdsTcsReport(b, '2026-04-01', '2026-07-31'); expect(rep.payable.tds).toBe(0);
  });
  it('adds TCS to the invoice total and owes it to the government', () => {
    const b = indian(); b.invoices.push(inv('I1', 'cust', [{ desc: 'Goods', qty: 1, rate: 100000, taxRateId: 'gst-18' }], '2026-05-10', { tcsRate: 1 }));
    const t = totalsOf(b, b.invoices[0]); expect(t.tcs).toBe(1180); expect(t.total).toBe(119180); balanced(b);
    expect(trialBalance(b).rows.find(r => r.ledger.name === 'TCS payable')!.credit).toBe(1180);
    const rep = tdsTcsReport(b, '2026-04-01', '2026-06-30'); expect(rep.collected[0]).toMatchObject({ party: 'Pune Traders', pan: 'AAPFU0939F', value: 118000, tcs: 1180 }); expect(rep.payable.tcs).toBe(1180);
    expect(totalsOf(b, { ...b.invoices[0], tcsRate: undefined }).tcs).toBe(0);
  });
  it('reads a PAN from a PAN or a GSTIN', () => { expect(panOf('abcde1234f')).toBe('ABCDE1234F'); expect(panOf('27AAPFU0939F1ZV')).toBe('AAPFU0939F'); expect(panOf('nope')).toBe(''); });
});

describe('input tax credit in the returns', () => {
  it('nets purchase tax against sales tax in GSTR-3B, the BAS and the VAT return', () => {
    const b = indian(); b.invoices.push(inv('I1', 'cust', [{ desc: 'Sale', qty: 1, rate: 10000, taxRateId: 'gst-18' }]), inv('B1', 'ven', [{ desc: 'Buy', qty: 1, rate: 4000, taxRateId: 'gst-18', ledger: 'purchases' }], '2026-05-12', { kind: 'bill' }));
    repost(b); const r = gstr3b(b, '2026-05-01', '2026-05-31');
    expect(r.outward.cgst + r.outward.sgst).toBe(1800); expect(r.itc.cgst + r.itc.sgst).toBe(720); expect(r.payable.cgst + r.payable.sgst).toBe(1080);
    const a = newBooks(co('AU', 'AUD', 'GST'), 10); a.contacts.push({ id: 'c', kind: 'customer', name: 'C', country: 'AU', createdAt: '' }, { id: 'v', kind: 'vendor', name: 'V', country: 'AU', createdAt: '' });
    const rate = a.taxRates.find(t => t.rate > 0)!.id;
    a.invoices.push(inv('I1', 'c', [{ desc: 's', qty: 1, rate: 1000, taxRateId: rate }]), inv('B1', 'v', [{ desc: 'b', qty: 1, rate: 400, taxRateId: rate, ledger: 'purchases' }], '2026-05-12', { kind: 'bill' }));
    repost(a); const x = bas(a, '2026-05-01', '2026-05-31'); expect(x).toMatchObject({ a1: 100, b1: 40, net: 60 });
    const g = newBooks(co('GB', 'GBP', 'VAT'), 20); g.contacts.push({ id: 'c', kind: 'customer', name: 'C', country: 'GB', createdAt: '' }, { id: 'v', kind: 'vendor', name: 'V', country: 'GB', createdAt: '' });
    const std = g.taxRates.find(t => t.rate > 0)!.id; g.invoices.push(inv('I1', 'c', [{ desc: 's', qty: 1, rate: 1000, taxRateId: std }]), inv('B1', 'v', [{ desc: 'b', qty: 1, rate: 500, taxRateId: std, ledger: 'purchases' }], '2026-05-12', { kind: 'bill' }));
    repost(g); const v = vatReturn(g, '2026-05-01', '2026-05-31'); expect(v.net).toBe(roundish(v.output - v.input)); expect(v.input).toBeGreaterThan(0); expect(v.net).toBeLessThan(v.output);
  });
});
const roundish = (n: number) => Math.round(n * 100) / 100;

describe('fixed assets', () => {
  function withAsset(method: 'slm' | 'wdv', extra: Partial<NonNullable<Books['assets']>[number]> = {}) {
    const b = newBooks(co('IN', 'INR', 'GST')); b.ledgers.push({ id: 'laptops', name: 'Laptops', group: 'fixed-assets', opening: 0 });
    b.vouchers.push({ id: 'buy', type: 'journal', number: 'JNL-1', date: '2026-10-01', lines: [{ ledger: 'laptops', debit: 100000, credit: 0 }, { ledger: 'capital', debit: 0, credit: 100000 }] });
    b.assets = [{ id: 'asset1', name: 'Laptop', ledger: 'laptops', cost: 100000, purchaseDate: '2026-10-01', salvage: 10000, method, ratePct: 20, ...extra }]; return b;
  }
  it('works out straight-line and written-down-value schedules, pro-rata in the first year', () => {
    const slm = assetSchedule(withAsset('slm'), withAsset('slm').assets![0], '2029-03-31');
    expect(slm.slice(1).map(r => r.depreciation)).toEqual([18000, 18000]); // the first year is 182 of 365 days
    expect(slm[0].depreciation).toBeCloseTo(90000 * 0.2 * 182 / 365, 2); expect(slm[0].fy).toBe('2026-27');
    const w = withAsset('wdv'), wdv = assetSchedule(w, w.assets![0], '2029-03-31');
    expect(wdv[1].depreciation).toBeCloseTo((100000 - wdv[0].depreciation) * 0.2, 2);
  });
  it('never depreciates below the salvage value', () => {
    const b = withAsset('slm'), s = assetSchedule(b, b.assets![0], '2040-03-31'); const last = s.at(-1)!;
    expect(last.closing).toBe(10000); expect(s.reduce((a, r) => a + r.depreciation, 0)).toBeCloseTo(90000, 2);
  });
  it('posts depreciation once, rebuilds it safely and leaves locked years alone', () => {
    const b = withAsset('slm'); let r = postDepreciation(b, '2028-03-31'); expect(r.posted).toBe(2); balanced(b);
    expect(postDepreciation(b, '2028-03-31').posted).toBe(0); expect(b.vouchers.filter(v => v.ref === 'depreciation')).toHaveLength(2);
    b.assets![0].ratePct = 10; b.company.lockedUntil = '2027-03-31'; r = postDepreciation(b, '2028-03-31');
    const first = b.vouchers.find(v => v.date === '2027-03-31' && v.ref === 'depreciation')!; expect(first.lines[0].debit).toBeCloseTo(90000 * 0.2 * 182 / 365, 2); // the locked year kept its entry
    expect(b.vouchers.find(v => v.date === '2028-03-31' && v.ref === 'depreciation')!.lines[0].debit).toBe(9000); balanced(b);
    const bs = balanceSheet(b, '2028-03-31'); expect(bs.totalA).toBe(bs.totalL);
  });
  it('records a sale with the profit or loss, and the books still balance', () => {
    const b = withAsset('slm'); b.ledgers.find(l => l.id === 'bank')!.opening = 0;
    expect(disposeAsset(b, 'asset1', '2028-03-31', 60000, 'bank')).toBeNull(); balanced(b);
    const dep = assetSchedule(b, b.assets![0]).at(-1)!.accumulated, loss = 100000 - dep - 60000;
    const row = trialBalance(b).rows.find(r => r.ledger.id === 'asset-sale')!; expect(row.debit).toBeCloseTo(loss, 2);
    expect(trialBalance(b).rows.find(r => r.ledger.id === 'laptops')).toBeUndefined(); expect(assetRegister(b, '2028-12-31').rows[0].wdv).toBe(0);
    expect(disposeAsset(b, 'asset1', '2028-04-01', 0, 'bank')).toMatch(/already/);
    expect(reverseDisposal(b, 'asset1')).toBeNull(); expect(b.vouchers.some(v => v.id === 'disp-asset1')).toBe(false); balanced(b);
  });
  it('will not dispose of an asset in a locked period', () => {
    const b = withAsset('slm'); b.company.lockedUntil = '2028-03-31'; expect(disposeAsset(b, 'asset1', '2028-01-01', 0, 'bank')).toMatch(/locked/); expect(b.assets![0].disposedOn).toBeUndefined();
  });
});

describe('attachments', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');
  it('recognises files by their bytes, not their names', () => {
    expect(sniffMime(png)).toBe('image/png'); expect(sniffMime(Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe('application/pdf');
    expect(sniffMime(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg'); expect(sniffMime(new TextEncoder().encode('<script>alert(1)</script>'))).toBeNull();
    expect(sniffMime(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull();
  });
  it('cleans names and limits size and count', () => {
    expect(safeName('../../etc/pa<ss>wd.html', 'application/pdf')).toBe('passwd.pdf'); expect(safeName('', 'image/png')).toBe('attachment.png');
    expect(attachProblem(ATTACH_MAX_BYTES + 1, 0)).toMatch(/MB/); expect(attachProblem(10, 8)).toMatch(/up to/); expect(attachProblem(0, 0)).toMatch(/empty/); expect(attachProblem(10, 0)).toBeNull();
  });
  it('rejects mislabeled, oversized or malformed attachments from a backup', () => {
    const good = { id: 'a', name: 'r.png', mime: 'image/png', size: png.length, data: b64(png), addedAt: '' };
    expect(attachmentsValid([good])).toBe(true); expect(attachmentsValid(undefined)).toBe(true);
    expect(attachmentsValid([{ ...good, mime: 'application/pdf' }])).toBe(false); expect(attachmentsValid([{ ...good, mime: 'text/html' }])).toBe(false);
    expect(attachmentsValid([{ ...good, size: 5 }])).toBe(false); expect(attachmentsValid([{ ...good, data: 'not base64!' }])).toBe(false); expect(attachmentsValid('x')).toBe(false);
    expect(attachmentsValid(Array(9).fill(good))).toBe(false);
  });
  it('is checked when a backup is imported', () => {
    const b = indian(); const d = inv('B1', 'ven', [{ desc: 'x', qty: 1, rate: 1 }], '2026-05-01', { kind: 'bill', attachments: [{ id: 'a', name: 'r.png', mime: 'image/png', size: png.length, data: b64(png), addedAt: '' }] }); b.invoices.push(d);
    const text = JSON.stringify({ app: 'convertflow-accounts', version: 1, savedAt: '', books: b });
    expect(importBackup(text).invoices[0].attachments).toHaveLength(1);
    d.attachments![0].mime = 'text/html'; expect(() => importBackup(JSON.stringify({ app: 'convertflow-accounts', version: 1, savedAt: '', books: b }))).toThrow();
  });
  it('rejects odd tax, asset and payment-detail values in a backup', () => {
    const base = () => { const b = indian(); return b; }, send = (b: Books) => importBackup(JSON.stringify({ app: 'convertflow-accounts', version: 1, savedAt: '', books: b }));
    expect(() => send(base())).not.toThrow();
    let b = base(); b.invoices.push(inv('I', 'cust', [{ desc: 'x', qty: 1, rate: 1 }], '2026-05-01', { tcsRate: 400 })); expect(() => send(b)).toThrow();
    b = base(); b.payments.push(pay('P', 'cust', 1, '2026-05-01', [], { tds: -5 })); expect(() => send(b)).toThrow();
    b = base(); b.assets = [{ id: 'a', name: 'x', ledger: 'bank', cost: 1, purchaseDate: '2026-05-01', method: 'bogus' as 'slm', ratePct: 10 }]; expect(() => send(b)).toThrow();
    b = base(); (b.company as unknown as Record<string, unknown>).pay = { upiId: 'a@b', evil: 'x' }; expect(() => send(b)).toThrow();
    b = base(); b.company.pay = { upiId: 'shop@okbank', bankName: 'HDFC' }; expect(send(b).company.pay?.upiId).toBe('shop@okbank');
    expect(exportBackup(base()).size).toBeGreaterThan(0);
  });
});

describe('payment details', () => {
  it('builds a UPI link only for rupee invoices with a valid UPI ID', () => {
    const link = upiLink({ upiId: 'shop@okhdfc' }, 'Shop & Co', 1180.5, 'Invoice INV-0001', 'INR')!;
    expect(link).toBe('upi://pay?pa=shop%40okhdfc&pn=Shop%20%20Co&am=1180.50&cu=INR&tn=Invoice%20INV-0001');
    expect(upiLink({ upiId: 'shop@okhdfc' }, 'x', 100, 'n', 'USD')).toBeNull(); expect(upiLink({ upiId: 'bad id@x' }, 'x', 100, 'n', 'INR')).toBeNull();
    expect(upiLink({ upiId: 'a@b1' }, 'x', 0, 'n', 'INR')).toBeNull(); expect(upiLink({ upiId: 'shop@okhdfc' }, 'x', 10, 'a&am=1&b', 'INR')).not.toMatch(/&am=1&/);
  });
  it('checks bank codes and identifiers', () => {
    expect(validUpiId('name@okaxis')).toBe(true); expect(validUpiId('name')).toBe(false); expect(validIfsc('HDFC0001234')).toBe(true); expect(validIfsc('HDFC1001234')).toBe(false);
    expect(validBsb('062-000')).toBe(true); expect(validBsb('0620')).toBe(false); expect(validAba('021000021')).toBe(true); expect(validAba('021000022')).toBe(false);
    expect(validIban('GB82 WEST 1234 5698 7654 32')).toBe(true); expect(validIban('GB82 WEST 1234 5698 7654 33')).toBe(false);
    expect(payProblems('IN', { upiId: 'x', bankCode: 'nope' })).toHaveLength(2); expect(payProblems('AU', { bankCode: '062-000' })).toEqual([]);
  });
  it('shows how to pay only on invoices that still have a balance', () => {
    const b = indian(); b.company.pay = { upiId: 'shop@okhdfc', accountName: 'Co', accountNo: '123456', bankCode: 'HDFC0001234', bankName: 'HDFC Bank' };
    const i = inv('I1', 'cust', [{ desc: 'x', qty: 1, rate: 1000, taxRateId: 'gst-18' }]); b.invoices.push(i); repost(b);
    const block = paymentBlock(b, i)!; expect(block.upi).toContain('am=1180.00'); expect(block.lines).toContain('IFSC: HDFC0001234'); expect(block.title).toMatch(/UPI/);
    b.payments.push(pay('R', 'cust', 1180, '2026-05-11', [{ invoiceId: 'I1', amount: 1180 }])); repost(b); expect(paymentBlock(b, i)).toBeNull();
    expect(paymentBlock(b, inv('Q1', 'cust', [{ desc: 'x', qty: 1, rate: 1 }], '2026-05-01', { kind: 'credit-note' }))).toBeNull();
  });
});

describe('tamper-evident change history', () => {
  async function history(n: number): Promise<Change[]> { const out: Change[] = []; let prev = ''; for (let i = 0; i < n; i++) { const c = { at: `2026-01-0${i + 1}T00:00:00Z`, action: 'Saved', details: [`Created invoices · INV-${i}`] }; const hash = await chainHash(prev, c); out.push({ ...c, hash }); prev = hash; } return out; }
  it('accepts an intact history, including older entries without hashes', async () => {
    const h = await history(4); expect(await verifyAudit(h)).toEqual({ ok: true, unlinked: 0, linked: 4 });
    expect(await verifyAudit([{ at: 'x', action: 'Saved', details: [] }, ...h.map((c, i) => i ? c : { ...c, hash: undefined })].slice(0, 1))).toMatchObject({ ok: true, unlinked: 1, linked: 0 });
  });
  it('detects an edited, removed or unlinked entry', async () => {
    const h = await history(4);
    const edited = structuredClone(h); edited[1].details = ['Created invoices · nothing to see']; expect(await verifyAudit(edited)).toMatchObject({ ok: false, firstBad: 1 });
    expect(await verifyAudit([h[0], h[2], h[3]])).toMatchObject({ ok: false, firstBad: 1 });
    const stripped = structuredClone(h); delete stripped[2].hash; expect(await verifyAudit(stripped)).toMatchObject({ ok: false, firstBad: 2 });
  });
});

describe('invoice and certificate PDFs', () => {
  const fonts = async () => { const { readFileSync } = await import('node:fs'); return { regular: new Uint8Array(readFileSync('public/fonts/NotoSans-Regular-subset.ttf')), bold: new Uint8Array(readFileSync('public/fonts/NotoSans-Bold-subset.ttf')) }; };
  const images = async (bytes: Uint8Array) => { const { PDFDocument, PDFName, PDFRawStream } = await import('@cantoo/pdf-lib'); const d = await PDFDocument.load(bytes); let n = 0; for (const [, o] of d.context.enumerateIndirectObjects()) if (o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) n++; return n; };
  it('prints the payment block and a UPI QR on a rupee invoice, and nothing extra once it is paid', async () => {
    const { renderInvoicePdf, invoiceContent } = await import('../lib/accounts/pdf');
    const b = indian(); b.company.pay = { upiId: 'shop@okhdfc', accountName: 'Co', accountNo: '123456', bankCode: 'HDFC0001234' };
    const i = inv('I1', 'cust', [{ desc: 'Work', qty: 1, rate: 1000, taxRateId: 'gst-18' }], '2026-05-10', { tcsRate: 1 }); b.invoices.push(i); repost(b);
    const c = invoiceContent(b, i); expect(c.payment?.lines).toContain('IFSC: HDFC0001234'); expect(c.totals.map(t => t.label)).toContain('TCS @ 1%');
    const f = await fonts(), withQr = await renderInvoicePdf(b, i, f); expect(Buffer.from(withQr.slice(0, 5)).toString()).toBe('%PDF-'); expect(await images(withQr)).toBe(1);
    b.payments.push(pay('R', 'cust', 1191.8, '2026-05-11', [{ invoiceId: 'I1', amount: 1191.8 }])); repost(b);
    expect(await images(await renderInvoicePdf(b, i, f))).toBe(0);
  });
  it('makes a TDS certificate only when tax was deducted', async () => {
    const { renderTdsCertificatePdf } = await import('../lib/accounts/pdf');
    const b = indian(); b.invoices.push(inv('B1', 'ven', [{ desc: 'Work', qty: 1, rate: 50000, ledger: 'purchases' }], '2026-05-05', { kind: 'bill' }));
    await expect(renderTdsCertificatePdf(b, 'ven', '2026-04-01', '2026-06-30')).rejects.toThrow(/No tax/);
    b.payments.push(pay('V1', 'ven', 49000, '2026-06-01', [{ invoiceId: 'B1', amount: 50000 }], { direction: 'out', tds: 1000, tdsSection: '194C' })); repost(b);
    const bytes = await renderTdsCertificatePdf(b, 'ven', '2026-04-01', '2026-06-30', await fonts()); expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
  });
});
