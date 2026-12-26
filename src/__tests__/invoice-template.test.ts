import { describe, it, expect } from 'vitest';
import { formatAddress, partyLines, partyFromText, addressFormat } from '../lib/toolkit/address-format';
import { defaultSpec, renderDocPdf, docCsv, totals, upgradeSpec, fromLines, toLines, dateFmt, moneyFmt, validateSpec } from '../lib/toolkit/doc-core';

// a 1×1 PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('addresses follow the country', () => {
  const base = { name: 'Ada', line1: '1 Long Rd', country: 'US' };
  it('writes each country in its own order and words', () => {
    expect(formatAddress({ ...base, city: 'Austin', region: 'TX', postcode: '78701' })).toEqual(['1 Long Rd', 'Austin, TX 78701']);
    expect(formatAddress({ ...base, country: 'GB', city: 'London', postcode: 'sw1a 1aa' })).toEqual(['1 Long Rd', 'London', 'SW1A 1AA']);
    expect(formatAddress({ ...base, country: 'AU', city: 'Surry Hills', region: 'NSW', postcode: '2010' })).toEqual(['1 Long Rd', 'Surry Hills, NSW 2010']);
    expect(formatAddress({ ...base, country: 'DE', city: 'Berlin', postcode: '10115' })).toEqual(['1 Long Rd', '10115 Berlin']);
    expect(formatAddress({ ...base, country: 'IN', city: 'Mumbai', region: 'Maharashtra', postcode: '400001' })).toEqual(['1 Long Rd', 'Mumbai - 400001', 'Maharashtra']);
    expect(addressFormat('AU').taxId).toBe('ABN'); expect(addressFormat('IN').postcode).toBe('PIN code'); expect(addressFormat('ZZ').taxId).toBe('Tax ID');
  });
  it('prints contact and tax details with the country label', () => {
    expect(partyLines({ ...base, country: 'GB', city: 'Leeds', postcode: 'LS1 1AA', email: 'a@b.co', taxId: 'GB123' }, 'United Kingdom'))
      .toEqual(['Ada', '1 Long Rd', 'Leeds', 'LS1 1AA', 'United Kingdom', 'a@b.co', 'VAT number: GB123']);
  });
  it('keeps old free-text documents editable', () => {
    expect(partyFromText('Acme\n1 Road\nSuite 2\nTown, ST 1', 'US')).toMatchObject({ name: 'Acme', line1: '1 Road', line2: 'Suite 2', city: 'Town, ST 1' });
    const old = { ...defaultSpec('invoice-generator'), fromParty: undefined, toParty: undefined, from: 'Old Co\n9 Lane', to: 'Buyer\n7 Way' };
    expect(fromLines(upgradeSpec(old, 'US'))).toEqual(['Old Co', '9 Lane', 'United States']);
  });
});

describe('the invoice template', () => {
  const spec = () => ({ ...defaultSpec('invoice-generator', 'GB'), items: [{ desc: 'Design', qty: 2, rate: 120.5 }, { desc: 'Hosting', qty: 1, rate: 30 }], taxPct: 20, discountPct: 10, shipping: 5 });
  it('starts with the country’s currency and tax', () => {
    const s = defaultSpec('invoice-generator', 'GB'); expect(s.currency).toBe('GBP'); expect(s.taxLabel).toBe('VAT'); expect(s.taxPct).toBe(20);
  });
  it('formats money and dates for the issuing country', () => {
    expect(moneyFmt(1234.5, 'EUR', 'de-DE')).toBe('1.234,50\u00a0€'); expect(dateFmt('2026-12-22', 'en-GB')).toBe('22 Dec 2026'); expect(dateFmt('2026-01-01', 'en-US')).toBe('Jan 1, 2026');
  });
  it('builds a PDF with a logo and every document type still renders', async () => {
    const bytes = await renderDocPdf({ ...spec(), logo: PNG });
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
    const { PDFDocument } = await import('pdf-lib'); expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    expect(validateSpec({ ...spec(), logo: 'data:image/gif;base64,AAAA' })).toContain('The logo must be a PNG or JPEG image.');
  });
  it('writes a CSV whose figures add up exactly', () => {
    const s = spec(), t = totals(s), csv = docCsv(s).trim().split('\n');
    expect(csv[0]).toBe('"Document","INVOICE"');
    expect(csv).toContain('"Design",2,120.50,241.00');
    expect(csv).toContain(',,"VAT (20%)",' + t.tax.toFixed(2));
    expect(csv[csv.length - 1]).toBe(',,Total,' + t.total.toFixed(2));
    expect(t.total).toBeCloseTo((271 - 27.1) * 1.2 + 5, 2);
    expect(toLines(s)[0]).toBe('Client Name');
  });
});

describe('all ten designs', () => {
  it('render every document type, with a logo, long lists and non-Latin text', async () => {
    const { TEMPLATES, DEFAULT_TEMPLATE } = await import('../lib/toolkit/doc-templates');
    const { DOC_KINDS } = await import('../lib/toolkit/doc-core');
    const { PDFDocument } = await import('pdf-lib');
    const fs = await import('node:fs');
    const fonts = { regular: new Uint8Array(fs.readFileSync('public/fonts/NotoSans-Regular-subset.ttf')), bold: new Uint8Array(fs.readFileSync('public/fonts/NotoSans-Bold-subset.ttf')) };
    expect(TEMPLATES).toHaveLength(10); expect(DEFAULT_TEMPLATE).toBe('minimal'); expect(defaultSpec('invoice-generator').template).toBe('minimal');
    for (const t of TEMPLATES) {
      for (const k of Object.keys(DOC_KINDS)) {
        const bytes = await renderDocPdf({ ...defaultSpec(k, 'GB'), template: t.id, logo: PNG, shipTo: 'Dock 4\nLeeds' });
        expect(String.fromCharCode(...bytes.slice(0, 5)), `${t.id} ${k}`).toBe('%PDF-');
      }
      const many = { ...defaultSpec('invoice-generator', 'IN'), template: t.id, items: Array.from({ length: 70 }, (_, i) => ({ desc: `Item ${i} — a long description that wraps across the column nicely ₹`, qty: 1, rate: i })) };
      expect((await PDFDocument.load(await renderDocPdf(many, { fonts }))).getPageCount(), t.id).toBeGreaterThan(1);
    }
  }, 120000);
});

describe('addresses with blank parts', () => {
  it('leave no stray punctuation', async () => {
    const { formatAddress } = await import('../lib/toolkit/address-format');
    expect(formatAddress({ name: 'A', line1: '', city: '', region: 'NSW', country: 'AU' })).toEqual(['NSW']);
    expect(formatAddress({ name: 'A', line1: '', city: '', region: '', postcode: '400001', country: 'IN' })).toEqual(['400001']);
  });
});
