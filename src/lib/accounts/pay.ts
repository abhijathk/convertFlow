// How a customer pays: the bank details printed on an invoice and, for an Indian business billing in rupees, a UPI QR code
// that fills in the amount and invoice number. Everything is worked out on the device; nothing is sent anywhere.
import { docType, invoiceStatus, minorDigits, type Books, type Invoice, type PayDetails } from './model';

export const validUpiId = (v: string) => /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(v.trim());
export const validIfsc = (v: string) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.trim().toUpperCase());
export const validBsb = (v: string) => /^\d{3}-?\d{3}$/.test(v.trim());
export const validAba = (v: string) => { const d = v.trim(); if (!/^\d{9}$/.test(d)) return false; const n = [...d].map(Number); return (3 * (n[0] + n[3] + n[6]) + 7 * (n[1] + n[4] + n[7]) + (n[2] + n[5] + n[8])) % 10 === 0; };
export const validSortCode = (v: string) => /^\d{2}-?\d{2}-?\d{2}$/.test(v.trim());
export function validIban(v: string): boolean {
  const s = v.replace(/\s+/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  let rem = 0; for (const ch of s.slice(4) + s.slice(0, 4)) for (const d of String(parseInt(ch, 36))) rem = (rem * 10 + +d) % 97;
  return rem === 1;
}
/** What the bank code is called in a country, and whether a value looks right (true when nothing is entered). */
export const BANK_CODE: Record<string, { label: string; valid: (v: string) => boolean }> = {
  IN: { label: 'IFSC', valid: validIfsc }, AU: { label: 'BSB', valid: validBsb }, US: { label: 'Routing number', valid: validAba }, GB: { label: 'Sort code', valid: validSortCode },
};
export const bankCodeInfo = (country: string) => BANK_CODE[country] ?? { label: 'Bank code', valid: (v: string) => v.trim().length > 0 };
/** Problems with the payment details a company entered (empty when all is well). */
export function payProblems(country: string, p: PayDetails): string[] {
  const out: string[] = [];
  if (p.upiId && !validUpiId(p.upiId)) out.push('The UPI ID should look like name@bank.');
  if (p.bankCode && !bankCodeInfo(country).valid(p.bankCode)) out.push(`The ${bankCodeInfo(country).label} does not look right.`);
  if (p.iban && !validIban(p.iban)) out.push('The IBAN does not look right.');
  return out;
}

/** A UPI payment link for the amount, or null when UPI does not apply (not rupees, no UPI ID, nothing to pay). */
export function upiLink(p: PayDetails | undefined, name: string, amount: number, note: string, currency: string): string | null {
  if (!p?.upiId || !validUpiId(p.upiId) || currency !== 'INR' || !(amount > 0) || !Number.isFinite(amount)) return null;
  const clean = (s: string, n: number) => s.replace(/[^\w .,\-/]/g, '').trim().slice(0, n);
  const q = [['pa', p.upiId.trim()], ['pn', clean(name, 40) || 'Business'], ['am', amount.toFixed(2)], ['cu', 'INR'], ['tn', clean(note, 40)]].filter(x => x[1]);
  return 'upi://pay?' + q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

/** The "how to pay" block for an invoice or proforma that still has a balance, or null. */
export function paymentBlock(books: Books, inv: Invoice): { title: string; lines: string[]; upi?: string } | null {
  const co = books.company, p = co.pay, dt = docType(inv); if (!p || (dt.type !== 'invoice' && dt.type !== 'proforma')) return null;
  const cur = inv.currency || co.currency, st = invoiceStatus(inv, books, undefined, minorDigits(cur)), due = dt.type === 'invoice' ? st.balance : st.total;
  if (inv.status === 'void' || (dt.type === 'invoice' && due <= 0)) return null;
  const lines: string[] = [], code = bankCodeInfo(co.country);
  if (p.accountName) lines.push(`Account name: ${p.accountName}`);
  if (p.bankName) lines.push(`Bank: ${p.bankName}`);
  if (p.accountNo) lines.push(`Account number: ${p.accountNo}`);
  if (p.bankCode) lines.push(`${code.label}: ${p.bankCode.trim()}`);
  if (p.iban) lines.push(`IBAN: ${p.iban.replace(/\s+/g, ' ').trim()}`);
  if (p.swift) lines.push(`SWIFT/BIC: ${p.swift.trim().toUpperCase()}`);
  if (p.upiId) lines.push(`UPI: ${p.upiId.trim()}`);
  if (p.note) lines.push(p.note);
  const upi = upiLink(p, p.accountName || co.name, due, `${dt.name} ${inv.number}`, cur) ?? undefined;
  return lines.length || upi ? { title: upi ? 'Pay by bank transfer or UPI' : 'Pay by bank transfer', lines, upi } : null;
}

/** A QR code as PNG bytes. */
export async function qrPng(text: string): Promise<Uint8Array> {
  const QR = (await import('qrcode')).default, url = await QR.toDataURL(text, { margin: 1, width: 320, errorCorrectionLevel: 'M' });
  const bin = atob(url.split(',')[1]), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out;
}
