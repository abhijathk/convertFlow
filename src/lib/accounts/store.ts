// Saving the books on this device, backup files, and the edits the screens make (each edit re-posts the vouchers).
import { getCountry } from '../toolkit/countries';
import { newBooks, newId, repost, isoToday, addDays, nextNumber, type Books, type Company, type Contact, type Invoice, type Item, type Payment } from './model';
import { defaultTaxRates } from './tax';

const KEY = 'cf-accounts:v1';

export function loadBooks(): Books | null {
  try { const raw = localStorage.getItem(KEY); if (!raw) return null; const b = JSON.parse(raw) as Books; return b?.company?.name ? b : null; } catch { return null; }
}
/** Returns false when the browser refused to save (storage full or blocked). */
export function saveBooks(b: Books): boolean { try { localStorage.setItem(KEY, JSON.stringify(b)); return true; } catch { return false; } }
export function clearBooks() { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } }

export function exportBackup(b: Books): Blob { return new Blob([JSON.stringify({ app: 'convertflow-accounts', version: 1, savedAt: new Date().toISOString(), books: b }, null, 2)], { type: 'application/json' }); }
export function importBackup(text: string): Books {
  const j = JSON.parse(text), b = (j?.books ?? j) as Books;
  if (!b?.company?.name || !Array.isArray(b.ledgers) || !Array.isArray(b.invoices)) throw new Error('This file is not an Accounts backup.');
  repost(b); return b;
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
export function blankInvoice(b: Books): Invoice {
  const today = isoToday(), now = new Date().toISOString();
  return { id: newId(), number: nextNumber(b.company.invoicePrefix, b.company.nextInvoiceNo), date: today, due: addDays(today, b.company.paymentTerms), customerId: '', lines: [{ desc: '', qty: 1, rate: 0, taxRateId: b.taxRates.find(t => t.rate > 0)?.id }], status: 'draft', createdAt: now, updatedAt: now };
}
export function blankPayment(b: Books, contactId = '', amount = 0, invoiceId?: string): Payment {
  const n = b.payments.length + 1;
  return { id: newId(), number: `RCPT-${String(n).padStart(4, '0')}`, date: isoToday(), contactId, amount, ledger: 'bank', method: 'Bank transfer', allocations: invoiceId ? [{ invoiceId, amount }] : [], createdAt: new Date().toISOString() };
}

/** Insert or replace a record by id, then re-post the vouchers. */
export function upsert<K extends 'contacts' | 'items' | 'invoices' | 'payments'>(b: Books, key: K, rec: Books[K][number]): void {
  const list = b[key] as { id: string }[], i = list.findIndex(x => x.id === rec.id);
  if (i >= 0) list[i] = rec; else {
    list.push(rec);
    if (key === 'invoices') b.company.nextInvoiceNo += 1;
  }
  repost(b);
}
export function remove(b: Books, key: 'contacts' | 'items' | 'invoices' | 'payments', id: string): string | null {
  if (key === 'contacts' && (b.invoices.some(i => i.customerId === id) || b.payments.some(p => p.contactId === id))) return 'This customer has invoices or payments; void those first.';
  if (key === 'invoices' && b.payments.some(p => p.allocations.some(a => a.invoiceId === id))) return 'This invoice has payments; delete those first or void the invoice.';
  (b[key] as { id: string }[]).splice((b[key] as { id: string }[]).findIndex(x => x.id === id), 1);
  repost(b); return null;
}
