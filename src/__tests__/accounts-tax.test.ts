import { describe, it, expect } from 'vitest';
import { newBooks, repost, trialBalance, totalsOf, type Company, type Books, type Invoice } from '../lib/accounts/model';
import { validGstin, validAbn, inStateCode, usRateFor, invoiceTitle } from '../lib/accounts/tax';
import { gstr1, gstr3b, bas, salesTaxByState, complianceIssues } from '../lib/accounts/tax-reports';

const co = (country: string, currency: string, region: string, taxName: string, taxId?: string): Company => ({ id: 'c', name: 'Co', country, currency, locale: 'en', fyStartMonth: 4, region, taxId, taxName, template: 'minimal', invoicePrefix: 'INV-', nextInvoiceNo: 1, paymentTerms: 14, notes: '', terms: '', createdAt: '' });
const inv = (id: string, customerId: string, lines: Invoice['lines'], date = '2026-05-10'): Invoice => ({ id, number: id, date, due: '2026-05-24', customerId, lines, status: 'sent', createdAt: '', updatedAt: '' });
const balanced = (b: Books) => { repost(b); const tb = trialBalance(b); expect(tb.debit).toBe(tb.credit); };

describe('India GST', () => {
  const books = () => {
    const b = newBooks(co('IN', 'INR', 'Maharashtra', 'GST', '27AAPFU0939F1ZV'));
    b.items.push({ id: 'web', name: 'Web design', kind: 'service', unit: 'NOS', rate: 10000, taxRateId: 'gst-18', hsn: '998314' });
    b.contacts.push({ id: 'mum', kind: 'customer', name: 'Pune Traders', country: 'IN', region: 'Maharashtra', taxId: '27AAPFU0939F1ZV', createdAt: '' },
      { id: 'blr', kind: 'customer', name: 'Bengaluru Retail', country: 'IN', region: '29', createdAt: '' },
      { id: 'us', kind: 'customer', name: 'Acme Inc', country: 'US', region: 'CA', createdAt: '' });
    b.invoices.push(inv('I1', 'mum', [{ itemId: 'web', desc: 'Web', qty: 1, rate: 10000, taxRateId: 'gst-18' }]),
      inv('I2', 'blr', [{ itemId: 'web', desc: 'Web', qty: 2, rate: 10000, taxRateId: 'gst-18' }]),
      inv('I3', 'us', [{ itemId: 'web', desc: 'Web', qty: 1, rate: 50000, taxRateId: 'gst-18' }]));
    return b;
  };
  it('splits CGST + SGST within the state, IGST between states, and zero-rates exports', () => {
    const b = books();
    expect(totalsOf(b, b.invoices[0]).taxByRate.map(t => [t.name, t.tax])).toEqual([['CGST 9%', 900], ['SGST 9%', 900]]);
    expect(totalsOf(b, b.invoices[1]).taxByRate.map(t => [t.name, t.tax])).toEqual([['IGST 18%', 3600]]);
    expect(totalsOf(b, b.invoices[2]).tax).toBe(0);
    expect(b.taxRates.map(r => r.rate)).toEqual([0, 5, 18, 40]);
    balanced(b); expect(b.ledgers.filter(l => l.group === 'duties-taxes').map(l => l.name).sort()).toEqual(['Output CGST', 'Output IGST', 'Output SGST']);
  });
  it('uses UTGST in union territories and validates GSTINs', () => {
    const b = newBooks(co('IN', 'INR', 'Chandigarh', 'GST')); b.contacts.push({ id: 'x', kind: 'customer', name: 'X', country: 'IN', region: '04', createdAt: '' });
    expect(totalsOf(b, inv('a', 'x', [{ desc: 'd', qty: 1, rate: 100, taxRateId: 'gst-5' }])).taxByRate.map(t => t.name)).toEqual(['CGST 2.5%', 'UTGST 2.5%']);
    expect(validGstin('27AAPFU0939F1ZV')).toBe(true); expect(validGstin('27AAPFU0939F1ZX')).toBe(false); expect(inStateCode('karnataka')).toBe('29');
  });
  it('fills GSTR-1 and GSTR-3B', () => {
    const b = books(), r1 = gstr1(b, '2026-05-01', '2026-05-31');
    expect(r1.b2b).toEqual([expect.objectContaining({ gstin: '27AAPFU0939F1ZV', taxable: 10000, cgst: 900, sgst: 900, pos: '27-Maharashtra' })]);
    expect(r1.b2c).toEqual([{ pos: '29-Karnataka', rate: 18, taxable: 20000, igst: 3600, cgst: 0, sgst: 0 }]);
    expect(r1.exports[0]).toMatchObject({ taxable: 50000, country: 'US' }); expect(r1.hsn[0]).toMatchObject({ hsn: '998314', qty: 4, taxable: 80000 });
    const r3 = gstr3b(b, '2026-05-01', '2026-05-31');
    expect(r3.outward).toEqual({ taxable: 30000, igst: 3600, cgst: 900, sgst: 900 }); expect(r3.zeroRated.taxable).toBe(50000);
    expect(complianceIssues(b, b.invoices[0])).toEqual([]);
  });
});

describe('Australia GST', () => {
  it('charges 10% at home, nothing on exports, and fills the BAS', () => {
    const b = newBooks(co('AU', 'AUD', 'NSW', 'GST', '51 824 753 556'));
    b.contacts.push({ id: 'syd', kind: 'customer', name: 'Sydney Cafe', country: 'AU', region: 'NSW', createdAt: '' }, { id: 'nz', kind: 'customer', name: 'Kiwi Ltd', country: 'NZ', createdAt: '' });
    b.invoices.push(inv('A1', 'syd', [{ desc: 'Coffee machine', qty: 1, rate: 1500, taxRateId: 'gst' }, { desc: 'Fresh milk', qty: 10, rate: 2, taxRateId: 'gst-free' }]), inv('A2', 'nz', [{ desc: 'Export', qty: 1, rate: 800, taxRateId: 'gst' }]));
    expect(totalsOf(b, b.invoices[0]).tax).toBe(150); expect(totalsOf(b, b.invoices[1]).tax).toBe(0);
    expect(bas(b, '2026-04-01', '2026-06-30')).toMatchObject({ g1: 1670 + 800, g2: 800, g3: 20, a1: 150 });
    expect(validAbn('51 824 753 556')).toBe(true); expect(validAbn('51 824 753 557')).toBe(false); expect(invoiceTitle('AU', true)).toBe('TAX INVOICE');
    expect(complianceIssues(b, b.invoices[0])).toContain('Sales of A$1,000 or more need the buyer’s name or ABN on the tax invoice.');
    balanced(b);
  });
});

describe('US sales tax', () => {
  it('taxes by state, skips exempt customers and non-taxable items, and reports by state', () => {
    const b = newBooks(co('US', 'USD', 'TX', 'Sales tax'));
    b.taxRates.push(usRateFor('CA')!); b.taxRates.find(r => r.id === 'us-TX')!.rate = 8.25; // Austin combined rate
    b.items.push({ id: 'svc', name: 'Consulting', kind: 'service', unit: 'hr', rate: 100, taxRateId: 'us-TX', taxable: false });
    b.contacts.push({ id: 'aus', kind: 'customer', name: 'Austin Co', country: 'US', region: 'TX', createdAt: '' }, { id: 'la', kind: 'customer', name: 'LA Co', country: 'US', region: 'California', createdAt: '' },
      { id: 'res', kind: 'customer', name: 'Reseller', country: 'US', region: 'TX', taxExempt: true, createdAt: '' });
    b.invoices.push(inv('U1', 'aus', [{ desc: 'Laptop', qty: 1, rate: 1000, taxRateId: 'us-TX' }, { itemId: 'svc', desc: 'Setup', qty: 2, rate: 100, taxRateId: 'us-TX' }]),
      inv('U2', 'la', [{ desc: 'Laptop', qty: 1, rate: 1000, taxRateId: 'us-CA' }]), inv('U3', 'res', [{ desc: 'Laptops', qty: 5, rate: 1000, taxRateId: 'us-TX' }]));
    expect(totalsOf(b, b.invoices[0]).tax).toBe(82.5); expect(totalsOf(b, b.invoices[1]).tax).toBe(72.5); expect(totalsOf(b, b.invoices[2]).tax).toBe(0);
    const r = salesTaxByState(b, '2026-01-01', '2026-12-31');
    expect(r.rows).toEqual([{ state: 'CA', name: 'California', gross: 1000, exempt: 0, taxable: 1000, tax: 72.5 }, { state: 'TX', name: 'Texas', gross: 6200, exempt: 5200, taxable: 1000, tax: 82.5 }]);
    expect(complianceIssues(b, inv('U4', 'la', [{ desc: 'x', qty: 1, rate: 1, taxRateId: 'us-TX' }]))[0]).toMatch(/California rates apply/);
    balanced(b); expect(b.ledgers.filter(l => l.group === 'duties-taxes').map(l => l.name).sort()).toEqual(['Sales tax payable CA', 'Sales tax payable TX']);
  });
});
