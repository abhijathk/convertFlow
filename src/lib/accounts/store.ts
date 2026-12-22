// Saving the books on this device, backup files, and the edits the screens make (each edit re-posts the vouchers).
import { getCountry } from '../toolkit/countries';
import { newBooks, newId, repost, isoToday, addDays, nextNumber, nextDocNumber, DOC_TYPES, type Books, type Company, type Contact, type Invoice, type Item, type Payment, type DocType } from './model';
import { defaultTaxRates } from './tax';

// Each company's books are saved under their own key; an index lists them and remembers the one in use.
const OLD_KEY = 'cf-accounts:v1', INDEX = 'cf-accounts:companies', ACTIVE = 'cf-accounts:active', bookKey = (id: string) => `cf-accounts:co:${id}`;
export interface CompanyEntry { id: string; name: string; country: string; logo?: string }
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const del = (k: string) => { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } };

/** The companies saved on this device (moving a single-company save from the first version into the list). */
export function listCompanies(): CompanyEntry[] {
  const old = get(OLD_KEY);
  if (old) { try { const b = JSON.parse(old) as Books; if (b?.company?.name && saveBooks(b)) { set(ACTIVE, b.company.id); del(OLD_KEY); } } catch { del(OLD_KEY); } }
  try { const v = JSON.parse(get(INDEX) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export const activeCompanyId = () => get(ACTIVE) ?? listCompanies()[0]?.id ?? null;
export function setActiveCompany(id: string) { set(ACTIVE, id); }
export function loadBooks(id = activeCompanyId()): Books | null {
  if (!id) return null;
  try { const raw = get(bookKey(id)); if (!raw) return null; const b = JSON.parse(raw) as Books; return b?.company?.name ? b : null; } catch { return null; }
}
/** Returns false when the browser refused to save (storage full or blocked). */
export function saveBooks(b: Books): boolean {
  if (!set(bookKey(b.company.id), JSON.stringify(b))) return false;
  const list = listCompaniesRaw().filter(c => c.id !== b.company.id); list.push({ id: b.company.id, name: b.company.name, country: b.company.country, logo: b.company.logo });
  list.sort((x, y) => x.name.localeCompare(y.name)); return set(INDEX, JSON.stringify(list));
}
const listCompaniesRaw = (): CompanyEntry[] => { try { const v = JSON.parse(get(INDEX) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
/** Delete one company's books from this device. */
export function deleteCompany(id: string) { del(bookKey(id)); set(INDEX, JSON.stringify(listCompaniesRaw().filter(c => c.id !== id))); if (get(ACTIVE) === id) del(ACTIVE); }
export function clearBooks() { for (const c of listCompaniesRaw()) del(bookKey(c.id)); del(INDEX); del(ACTIVE); del(OLD_KEY); }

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
