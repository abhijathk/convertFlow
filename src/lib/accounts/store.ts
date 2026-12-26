// Saving the books on this device, backup files, and the edits the screens make (each edit re-posts the vouchers).
import { getCountry } from '../toolkit/countries';
import { newBooks, newId, repost, isoToday, addDays, nextNumber, nextDocNumber, DOC_TYPES, type Books, type Company, type Contact, type Invoice, type Item, type Payment, type DocType } from './model';
import { defaultTaxRates } from './tax';
import { attachmentsValid } from './attachments';

// Only the selected ID remains in localStorage after migration.
const ACTIVE = 'cf-accounts:active';
export interface CompanyEntry { id: string; name: string; country: string; logo?: string }
export function activeCompanyId() {
  try { return localStorage.getItem(ACTIVE); } catch { return null; }
}
export function setActiveCompany(id: string) {
  try { localStorage.setItem(ACTIVE,id); } catch { /* optional preference */ }
}

// Scan the actual keys too: a failed legacy index write could orphan a company.
export async function migrateLegacy() {
  const vault = await import('./vault');
  const keys = Object.keys(localStorage).filter(k => k === 'cf-accounts:v1' || k.startsWith('cf-accounts:co:'));
  for (const key of keys) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    const old = JSON.parse(raw) as Books;
    if (!old?.company?.id || !old.company.name || !Array.isArray(old.invoices) || !Array.isArray(old.ledgers)) {
      throw Error('Unreadable legacy books. The original copy has been kept.');
    }
    const existing = (await vault.directory()).find(x => x.id === old.company.id);
    if (!existing) await vault.write(undefined,undefined,old,'Migrated from browser storage');
    else if (existing.salt || JSON.stringify((await vault.read(existing)).books) !== JSON.stringify(old)) {
      throw Error('Conflicting legacy copy for '+old.company.name+'. Both copies have been kept.');
    }
    if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
  }
  localStorage.removeItem('cf-accounts:companies');
}

export function exportBackup(b: Books): Blob { return new Blob([JSON.stringify({ app: 'convertflow-accounts', version: 1, savedAt: new Date().toISOString(), books: b }, null, 2)], { type: 'application/json' }); }
export function importBackup(text: string): Books {
  function invalid(): never { throw Error('Invalid or unsupported Accounts backup.'); }
  if (text.length > 128 * 1024 * 1024) invalid();
  const j = JSON.parse(text, (key,value) => {
    if (['__proto__','constructor','prototype'].includes(key) || typeof value === 'number' && !Number.isFinite(value)) invalid();
    return value;
  });
  if (j?.books && (j.app !== 'convertflow-accounts' || j.version !== 1)) invalid();
  const b = (j?.books ?? j) as Books;
  const str = (x: unknown) => typeof x === 'string' && x.trim().length > 0;
  const date = (x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().startsWith(x);
  const c = b?.company;
  if (!str(c?.name) || !str(c.id) || !/^[\w-]{1,128}$/.test(c.id) || !/^[A-Z]{3}$/.test(c.currency) || !str(c.country) || !str(c.locale)) invalid();
  for (const rows of [b.ledgers,b.contacts,b.items,b.taxRates,b.invoices,b.payments,b.vouchers,b.adjustments ?? [],b.recurring ?? [],b.assets ?? []]) {
    const ids = new Set<string>();
    if (!Array.isArray(rows)) invalid();
    for (const r of rows) {
      if (!str(r?.id) || ids.has(r.id)) invalid();
      ids.add(r.id);
    }
  }
  if (!b.ledgers.length || b.ledgers.some(l => !str(l.name) || !str(l.group) || !Number.isFinite(l.opening))) invalid();
  if ([...b.contacts,...b.items,...b.taxRates].some(r => !str(r.name)) || [...b.items,...b.taxRates].some(r => !Number.isFinite(r.rate))) invalid();
  for (const d of [...b.invoices,...b.vouchers,...b.payments]) if (!date(d.date) || !str(d.number)) invalid();
  for (const inv of b.invoices) {
    if (!date(inv.due) || !Object.hasOwn(DOC_TYPES,inv.kind ?? 'invoice') || !['draft','sent','void'].includes(inv.status) ||
        !Array.isArray(inv.lines) || inv.lines.some(l => !Number.isFinite(l.qty) || !Number.isFinite(l.rate) || typeof l.desc !== 'string')) invalid();
  }
  for (const p of b.payments) if (!Number.isFinite(p.amount) || !Array.isArray(p.allocations) || p.allocations.some(a => !Number.isFinite(a.amount) || !str(a.invoiceId))) invalid();
  for (const v of b.vouchers) if (!Array.isArray(v.lines) || v.lines.some(l => !Number.isFinite(l.debit) || !Number.isFinite(l.credit) || !str(l.ledger))) invalid();
  for (const r of b.recurring ?? []) if (!date(r.next) || !['week','month','quarter','year'].includes(r.every)) invalid();
  for (const a of b.adjustments ?? []) if (!date(a.date) || !Number.isFinite(a.qty)) invalid();
  const num = (x: unknown, lo = 0, hi = Infinity) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
  for (const inv of b.invoices) if (!attachmentsValid(inv.attachments) || (inv.tcsRate !== undefined && !num(inv.tcsRate,0,100))) invalid();
  for (const p of b.payments) if ((p.tds !== undefined && !num(p.tds)) || (p.tdsSection !== undefined && (typeof p.tdsSection !== 'string' || p.tdsSection.length > 20))) invalid();
  for (const v of b.vouchers) if ((v.closing !== undefined && typeof v.closing !== 'boolean') || (v.ref !== undefined && (typeof v.ref !== 'string' || v.ref.length > 40))) invalid();
  for (const a of b.assets ?? []) if (!str(a.name) || !str(a.ledger) || !num(a.cost) || !date(a.purchaseDate) || !['slm','wdv'].includes(a.method) || !num(a.ratePct,0,100) || (a.salvage !== undefined && !num(a.salvage)) ||
      (a.disposedOn !== undefined && !date(a.disposedOn)) || (a.proceeds !== undefined && !num(a.proceeds))) invalid();
  if (b.closedYears !== undefined && (!Array.isArray(b.closedYears) || b.closedYears.some(y => !date(y?.to) || !num(Math.abs(y.profit)) || (y.prevLock !== undefined && !date(y.prevLock))))) invalid();
  if (c.pay !== undefined) {
    const keys = ['upiId','bankName','accountName','accountNo','bankCode','swift','iban','note'];
    if (!c.pay || typeof c.pay !== 'object' || Object.entries(c.pay).some(([k,v]) => !keys.includes(k) || typeof v !== 'string' || v.length > 300)) invalid();
  }
  repost(b);
  return b;
}

/** A new company with its country's currency, tax and financial year. */
export function createCompany(p: { name: string; country: string; region?: string; taxId?: string; email?: string }): Books {
  const c = getCountry(p.country), fy = p.country === 'IN' || p.country === 'GB' || p.country === 'JP' ? 4 : p.country === 'AU' || p.country === 'NZ' ? 7 : 1;
  const company: Company = {
    id: newId(), name: p.name.trim(), country: c.code, currency: c.cur || 'USD', locale: c.loc || 'en-US', fyStartMonth: p.country === 'NZ' ? 4 : fy,
    region: p.region, taxId: p.taxId?.trim() || undefined, email: p.email?.trim() || undefined,
    taxName: p.country === 'US' ? 'Sales tax' : c.tax?.name ?? 'Tax', template: 'minimal', invoicePrefix: 'INV-', nextInvoiceNo: 1, paymentTerms: 14,
    notes: 'Thank you for your business.', terms: '', createdAt: new Date().toISOString(),
  };
  const b = newBooks(company, c.tax?.rate);
  if (!b.taxRates.length) b.taxRates = defaultTaxRates(company.country, company.region, company.taxName, c.tax?.rate);
  return b;
}

export const blankContact = (b: Books, kind: Contact['kind'] = 'customer'): Contact => ({ id: newId(), kind, name: '', country: b.company.country, createdAt: new Date().toISOString() });
export const blankItem = (b: Books): Item => ({ id: newId(), name: '', kind: 'service', unit: b.company.country === 'IN' ? 'NOS' : 'unit', rate: 0, taxRateId: b.taxRates.find(t => t.rate > 0)?.id ?? b.taxRates[0]?.id });
export function blankInvoice(b: Books, kind: DocType = 'invoice'): Invoice {
  const today = isoToday(), now = new Date().toISOString(), dt = DOC_TYPES[kind];
  return { id: newId(), kind, number: nextDocNumber(b, kind), date: today, due: dt.paidNow || dt.reverses ? today : addDays(today, kind === 'quote' || kind === 'proforma' ? 30 : b.company.paymentTerms), customerId: '',
    lines: [{ desc: '', qty: 1, rate: 0, taxRateId: b.taxRates.find(t => t.rate > 0)?.id, ledger: dt.side === 'purchase' ? 'purchases' : undefined }], status: 'draft', depositTo: dt.paidNow ? 'bank' : undefined,
    terms: kind === 'quote' ? 'This quote is valid for 30 days.' : undefined, createdAt: now, updatedAt: now };
}
export function blankPayment(b: Books, contactId = '', amount = 0, invoiceId?: string, direction: 'in' | 'out' = 'in'): Payment {
  const prefix = direction === 'out' ? 'PAY-' : 'RCPT-'; let n = b.payments.filter(p => (p.direction ?? 'in') === direction).length + 1; while (b.payments.some(p => p.number === nextNumber(prefix, n))) n++;
  return { id: newId(), direction, number: nextNumber(prefix, n), date: isoToday(), contactId, amount, ledger: 'bank', method: 'Bank transfer', allocations: invoiceId ? [{ invoiceId, amount }] : [], createdAt: new Date().toISOString() };
}

/** Insert or replace a record by id, then re-post the vouchers. */
export function upsert<K extends 'contacts' | 'items' | 'invoices' | 'payments'>(b: Books, key: K, rec: Books[K][number]): void {
  const list = b[key] as { id: string }[], i = list.findIndex(x => x.id === rec.id);
  if (i >= 0) list[i] = rec; else {
    list.push(rec);
    if (key === 'invoices' && ((rec as Invoice).kind ?? 'invoice') === 'invoice') b.company.nextInvoiceNo += 1;
  }
  repost(b);
}
export function remove(b: Books, key: 'contacts' | 'items' | 'invoices' | 'payments', id: string): string | null {
  if (key === 'contacts' && (b.invoices.some(i => i.customerId === id) || b.payments.some(p => p.contactId === id))) return 'This contact has documents or payments; void those first.';
  if (key === 'invoices' && b.invoices.some(i => i.againstId === id)) return 'A credit note is applied to this document; delete it first.';
  if (key === 'invoices' && b.payments.some(p => p.allocations.some(a => a.invoiceId === id))) return 'This invoice has payments; delete those first or void the invoice.';
  (b[key] as { id: string }[]).splice((b[key] as { id: string }[]).findIndex(x => x.id === id), 1);
  repost(b); return null;
}
