import { PDFDocument, PAGE_SIZES, winAnsi } from './pdf-core';
import { partyLines, partyFromText, addressFormat, type Party } from './address-format';
import { getCountry } from './countries';
import { drawTemplate, templateOf, DEFAULT_TEMPLATE, type DocContent } from './doc-templates';
export { TEMPLATES, DEFAULT_TEMPLATE, templateOf, type TemplateId } from './doc-templates';

export interface DocItem { desc: string; qty: number; rate: number; extra?: string }
export interface DocSpec {
  kind: string; number: string; date: string; due?: string; currency: string;
  from: string; to: string; shipTo?: string; reference?: string;
  items: DocItem[]; taxPct: number; discountPct: number; shipping: number; notes: string; terms?: string;
  paid?: number;
  /** Structured details (newer documents); when set they replace the free-text from / to blocks. */
  fromParty?: Party; toParty?: Party;
  /** Business logo as a PNG or JPEG data URL. */
  logo?: string;
  /** What the tax is called on this document (VAT, GST, Sales tax…). */
  taxLabel?: string;
  /** Which of the ten designs the PDF uses (minimal by default). */
  template?: string;
}
export interface DocKind { id: string; title: string; numberLabel: string; prefix: string; hasDue: boolean; hasTotals: boolean; hasRates: boolean; party: [string, string]; extraCol?: string; note: string; defaultTerms: string; ship?: boolean; paid?: boolean; unitLabel?: string }

export const DOC_KINDS: Record<string, DocKind> = {
  'invoice-generator': { id: 'invoice-generator', title: 'INVOICE', numberLabel: 'Invoice #', prefix: 'INV-', hasDue: true, hasTotals: true, hasRates: true, party: ['From', 'Bill to'], note: 'Thank you for your business.', defaultTerms: 'Payment due within 14 days.', paid: true },
  'receipt-generator': { id: 'receipt-generator', title: 'RECEIPT', numberLabel: 'Receipt #', prefix: 'RCT-', hasDue: false, hasTotals: true, hasRates: true, party: ['Issued by', 'Received from'], note: 'Payment received. Thank you.', defaultTerms: '', paid: true },
  'quote-generator': { id: 'quote-generator', title: 'QUOTE', numberLabel: 'Quote #', prefix: 'QT-', hasDue: true, hasTotals: true, hasRates: true, party: ['From', 'Prepared for'], note: 'This quote is an estimate; final charges may vary with scope.', defaultTerms: 'Valid for 30 days from the date above.' },
  'purchase-order': { id: 'purchase-order', title: 'PURCHASE ORDER', numberLabel: 'PO #', prefix: 'PO-', hasDue: true, hasTotals: true, hasRates: true, party: ['Buyer', 'Vendor'], note: '', defaultTerms: 'Please confirm receipt and expected delivery date.', ship: true },
  'proforma-invoice': { id: 'proforma-invoice', title: 'PROFORMA INVOICE', numberLabel: 'Proforma #', prefix: 'PF-', hasDue: true, hasTotals: true, hasRates: true, party: ['From', 'Bill to'], note: 'This is not a tax invoice. Issued for customs / advance payment purposes.', defaultTerms: 'Goods remain the property of the seller until payment in full.', ship: true },
  'bill-generator': { id: 'bill-generator', title: 'BILL', numberLabel: 'Bill #', prefix: 'BL-', hasDue: true, hasTotals: true, hasRates: true, party: ['From', 'Billed to'], note: '', defaultTerms: '', paid: true },
  'expense-report': { id: 'expense-report', title: 'EXPENSE REPORT', numberLabel: 'Report #', prefix: 'EXP-', hasDue: false, hasTotals: true, hasRates: true, party: ['Employee', 'Submitted to'], extraCol: 'Category', note: '', defaultTerms: 'Receipts attached where required.', unitLabel: 'Qty' },
  'packing-slip': { id: 'packing-slip', title: 'PACKING SLIP', numberLabel: 'Order #', prefix: 'PS-', hasDue: false, hasTotals: false, hasRates: false, party: ['Ship from', 'Ship to'], note: 'Please check the goods on receipt and report discrepancies within 3 days.', defaultTerms: '' },
  'credit-note': { id: 'credit-note', title: 'CREDIT NOTE', numberLabel: 'Credit note #', prefix: 'CN-', hasDue: false, hasTotals: true, hasRates: true, party: ['From', 'Credit to'], note: 'This credit will be applied to your account.', defaultTerms: '', extraCol: undefined },
};

/** Decimal places of the currency's minor unit (2 for USD, 0 for JPY, 3 for BHD …). */
export function minorDigits(cur: string): number { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } }
/** Totals as printed: each line, the discount and the tax are rounded to the currency's minor unit, so the printed figures always add up. */
export function totals(s: DocSpec) {
  const dp = minorDigits(s.currency || 'USD'), r = (x: number) => { const f = 10 ** dp; return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f; };
  const lines = s.items.map(i => r(i.qty * i.rate)), sub = r(lines.reduce((a, x) => a + x, 0)), disc = r(sub * (s.discountPct / 100)), taxable = r(sub - disc), tax = r(taxable * (s.taxPct / 100));
  const shipping = r(s.shipping || 0), total = r(taxable + tax + shipping), paid = r(s.paid ?? 0);
  return { lines, sub, disc, tax, shipping, total, paid, due: r(total - paid) };
}
/** Money in the issuing country's style (1,234.50 or 1.234,50 €), with the document's currency. */
export const moneyFmt = (n: number, cur: string, loc = 'en-US') => { try { return new Intl.NumberFormat(loc, { style: 'currency', currency: cur }).format(n); } catch { return `${cur} ${n.toFixed(2)}`; } };
/** A calendar date written out (22 Dec 2026), never shifted by the time zone. */
export function dateFmt(iso: string, loc = 'en-US'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? ''); if (!m) return iso ?? '';
  try { return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(+m[1], +m[2] - 1, +m[3])); } catch { return iso; }
}
/** The locale of the business issuing the document, used for its money and dates. */
export const docLocale = (s: DocSpec) => getCountry(s.fromParty?.country || 'US').loc;
const countryName = (code?: string) => (code ? getCountry(code).name : '');
/** The printed block for each side: structured details when present, otherwise the free text. */
export const fromLines = (s: DocSpec) => (s.fromParty?.name ? partyLines(s.fromParty, countryName(s.fromParty.country)) : s.from.split('\n').map(x => x.trim()).filter(Boolean));
export const toLines = (s: DocSpec) => (s.toParty?.name ? partyLines(s.toParty, s.toParty.country !== s.fromParty?.country ? countryName(s.toParty.country) : '') : s.to.split('\n').map(x => x.trim()).filter(Boolean));
export const taxName = (s: DocSpec) => (s.taxLabel?.trim() || 'Tax');

export function defaultSpec(kind: string, country = 'US'): DocSpec {
  const k = DOC_KINDS[kind], d = new Date(), iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const c = getCountry(country);
  const fromParty: Party = { name: 'Your Company', line1: '123 Main Street', city: 'City', region: '', postcode: '', country: c.code, email: 'you@example.com' };
  const toParty: Party = { name: 'Client Name', line1: '456 Other Road', city: 'Town', region: '', postcode: '', country: c.code };
  return { kind, number: k.prefix + '0001', date: iso(d), due: k.hasDue ? iso(new Date(+d + 14 * 864e5)) : undefined, currency: c.cur || 'USD',
    from: 'Your Company\n123 Main Street\nCity, ST 00000\nyou@example.com', to: 'Client Name\n456 Other Road\nTown, ST 11111', shipTo: '', reference: '',
    items: [{ desc: 'Consulting services', qty: 10, rate: 85 }, { desc: 'Design work', qty: 1, rate: 400 }],
    taxPct: k.hasTotals ? (c.tax?.rate ?? 10) : 0, taxLabel: c.tax?.name ?? 'Tax', template: DEFAULT_TEMPLATE, discountPct: 0, shipping: 0, notes: k.note, terms: k.defaultTerms, paid: 0, fromParty, toParty };
}

/** Older saved documents only have free text; give them structured details so the new form can edit them. */
export function upgradeSpec(s: DocSpec, country = 'US'): DocSpec {
  return { ...s, fromParty: s.fromParty ?? partyFromText(s.from, country), toParty: s.toParty ?? partyFromText(s.to, country), taxLabel: s.taxLabel ?? getCountry(country).tax?.name ?? 'Tax' };
}

export function validateSpec(s: DocSpec): string[] {
  const e: string[] = [];
  if (!s.number.trim()) e.push('Add a document number.');
  if (!fromLines(s).length) e.push('Add your business details.'); if (!toLines(s).length) e.push('Add the customer details.');
  if (!s.items.length) e.push('Add at least one line item.');
  s.items.forEach((i, n) => { if (!i.desc.trim()) e.push(`Line ${n + 1} needs a description.`); if (!Number.isFinite(i.qty) || i.qty < 0) e.push(`Line ${n + 1}: quantity must be 0 or more.`); if (!Number.isFinite(i.rate)) e.push(`Line ${n + 1}: price must be a number.`); });
  if (!(s.taxPct >= 0 && s.taxPct <= 100)) e.push('Tax must be between 0 and 100%.'); if (!(s.discountPct >= 0 && s.discountPct <= 100)) e.push('Discount must be between 0 and 100%.');
  if (s.logo && !/^data:image\/(png|jpeg);base64,/.test(s.logo)) e.push('The logo must be a PNG or JPEG image.');
  return e;
}

// Characters Helvetica (WinAnsi) can draw; anything else needs the embedded Noto Sans subset.
const WIN_ANSI = /^[\x09\x0a\x0d\x20-\x7e\xa0-\xff‘’“”–—…€ŠšŽžŒœŸƒˆ˜•†‡‰‹›™]*$/u;
// Ranges covered by public/fonts/NotoSans-*-subset.ttf (Latin, Greek, Cyrillic, Vietnamese, punctuation, currency, arrows, maths).
const NOTO = /[\u0000-ɏ̀-ͯͰ-ϿЀ-ԯḀ-ỿ -⁯₠-⃏℀-⅏←-⋿■-◿]/u;
const docTexts = (s: DocSpec) => { const loc = docLocale(s); return [s.number, s.date, s.due ?? '', ...fromLines(s), ...toLines(s), s.shipTo ?? '', s.reference ?? '', s.notes, s.terms ?? '', taxName(s), dateFmt(s.date, loc), dateFmt(s.due ?? '', loc), ...s.items.flatMap(i => [i.desc, i.extra ?? '']), moneyFmt(1234.5, s.currency || 'USD', loc)]; };
/** Characters that no font available to the PDF can draw (e.g. Chinese, Arabic, Devanagari). */
export function unsupportedChars(s: DocSpec): string[] { const out = new Set<string>(); for (const t of docTexts(s)) for (const ch of t) if (!NOTO.test(ch) && ch !== '\t' && ch !== '〒') out.add(ch); return [...out]; }

export interface DocFonts { regular: Uint8Array; bold: Uint8Array }
async function loadNoto(): Promise<DocFonts> {
  const get = async (w: string) => { const r = await fetch(`/fonts/NotoSans-${w}-subset.ttf`); if (!r.ok) throw new Error('The PDF font could not be loaded.'); return new Uint8Array(await r.arrayBuffer()); };
  const [regular, bold] = await Promise.all([get('Regular'), get('Bold')]); return { regular, bold };
}
const dataUrlBytes = (u: string) => { const b = atob(u.split(',')[1] ?? ''); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

/** The document as a PDF in the chosen design (see doc-templates.ts). Money and dates follow the issuing country. */
export async function renderDocPdf(s: DocSpec, opts: { fonts?: DocFonts } = {}): Promise<Uint8Array> {
  const k = DOC_KINDS[s.kind], doc = await PDFDocument.create(); doc.setTitle(`${k.title} ${s.number}`); doc.setCreator('convertFlow');
  const loc = docLocale(s), cur = s.currency || 'USD', money = (n: number) => moneyFmt(n, cur, loc), day = (d?: string) => (d ? dateFmt(d, loc) : '');
  // Built-in fonts when every character is WinAnsi; otherwise embed Noto Sans so ₹, ł, Ж … print correctly.
  const unicode = !docTexts(s).every(t => WIN_ANSI.test(t));
  const f = unicode ? (opts.fonts ?? await loadNoto()) : undefined;
  if (unicode) { const fontkit = (await import('@pdf-lib/fontkit')).default; doc.registerFontkit(fontkit); }
  const clean = unicode ? (x: string) => [...x.replace(/\t/g, '    ').replace(/〒/g, '')].map(ch => (NOTO.test(ch) ? ch : '?')).join('') : winAnsi;
  const tt = totals(s), fp = s.fromParty, qty = (q: number) => new Intl.NumberFormat(loc, { maximumFractionDigits: 3 }).format(q);
  const rows: DocContent['totals'] = [];
  if (k.hasTotals) {
    rows.push({ label: 'Subtotal', value: money(tt.sub) });
    if (s.discountPct) rows.push({ label: `Discount (${s.discountPct}%)`, value: '-' + money(tt.disc) });
    if (s.taxPct) rows.push({ label: `${taxName(s)} (${s.taxPct}%)`, value: money(tt.tax) });
    if (tt.shipping) rows.push({ label: 'Shipping', value: money(tt.shipping) });
    rows.push({ label: s.kind === 'credit-note' ? 'Credit total' : 'Total', value: money(s.kind === 'credit-note' ? -tt.total : tt.total), grand: true });
    if (k.paid && tt.paid) { rows.push({ label: 'Paid', value: '-' + money(tt.paid) }); rows.push({ label: 'Balance due', value: money(tt.due), grand: true }); }
  }
  const content: DocContent = {
    title: k.title, numberLabel: k.numberLabel.replace(' #', ' no.'), number: s.number, date: day(s.date), due: k.hasDue ? day(s.due) || undefined : undefined,
    dueLabel: s.kind.startsWith('quote') ? 'Valid until' : s.kind === 'purchase-order' ? 'Deliver by' : 'Due date', reference: s.reference?.trim() || undefined,
    from: fromLines(s), to: toLines(s), toLabel: k.party[1], shipTo: k.ship && s.shipTo?.trim() ? s.shipTo.split('\n').map(x => x.trim()).filter(Boolean) : [],
    contact: [fp?.email, fp?.phone, fp?.taxId ? `${addressFormat(fp.country).taxId} ${fp.taxId}` : ''].filter((x): x is string => !!x),
    taxIdLine: fp?.taxId ? `${addressFormat(fp.country).taxId}: ${fp.taxId}` : undefined,
    columns: { extra: k.extraCol, qty: k.hasRates ? (k.unitLabel ?? 'Qty') : 'Qty', rates: k.hasRates },
    items: s.items.map((it, n) => ({ desc: it.desc, extra: it.extra, qty: qty(it.qty), price: k.hasRates ? money(it.rate) : undefined, amount: k.hasRates ? money(tt.lines[n]) : undefined })),
    totals: rows, amountDue: k.hasTotals ? money(k.paid && tt.paid ? tt.due : tt.total) : undefined,
    notes: s.notes ?? '', terms: s.terms ?? '',
    logo: s.logo && /^data:image\/(png|jpeg);base64,/.test(s.logo) ? { bytes: dataUrlBytes(s.logo), png: s.logo.startsWith('data:image/png') } : undefined,
  };
  await drawTemplate(doc, templateOf(s.template), content, { unicode, regular: f?.regular, bold: f?.bold, clean }, PAGE_SIZES.A4 as [number, number]);
  return doc.save();
}

/** The document as a spreadsheet: details, line items and totals, with plain numbers so the sums stay exact. */
export function docCsv(s: DocSpec): string {
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const tt = totals(s), dp = minorDigits(s.currency || 'USD'), k = DOC_KINDS[s.kind], n = (x: number) => x.toFixed(dp);
  const blank = k?.extraCol ? ',,,' : ',,';
  const head: [string, string][] = [['Document', k?.title ?? s.kind], [k?.numberLabel ?? 'Number', s.number], ['Date', s.date]];
  if (k?.hasDue && s.due) head.push(['Due date', s.due]);
  if (s.reference?.trim()) head.push(['Reference', s.reference.trim()]);
  head.push(['Currency', s.currency || 'USD'], [k?.party[0] ?? 'From', fromLines(s).join(', ')], [k?.party[1] ?? 'To', toLines(s).join(', ')]);
  const rows = [...head.map(([a, b]) => `${q(a)},${q(b)}`), '', `Description,${k?.extraCol ? q(k.extraCol) + ',' : ''}Qty,Price,Amount`,
    ...s.items.map((i, x) => [q(i.desc), ...(k?.extraCol ? [q(i.extra ?? '')] : []), i.qty, n(i.rate), n(tt.lines[x])].join(','))];
  if (k?.hasTotals) {
    rows.push('', `${blank}Subtotal,${n(tt.sub)}`);
    if (s.discountPct) rows.push(`${blank}${q(`Discount (${s.discountPct}%)`)},${n(-tt.disc)}`);
    if (s.taxPct) rows.push(`${blank}${q(`${taxName(s)} (${s.taxPct}%)`)},${n(tt.tax)}`);
    if (tt.shipping) rows.push(`${blank}Shipping,${n(tt.shipping)}`);
    rows.push(`${blank}Total,${n(tt.total)}`);
    if (k.paid && tt.paid) rows.push(`${blank}Paid,${n(-tt.paid)}`, `${blank}Balance due,${n(tt.due)}`);
  }
  return rows.join('\n') + '\n';
}
