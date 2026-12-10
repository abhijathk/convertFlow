import { PDFDocument, StandardFonts, rgb, PAGE_SIZES, winAnsi, mm } from './pdf-core';

export interface DocItem { desc: string; qty: number; rate: number; extra?: string }
export interface DocSpec {
  kind: string; number: string; date: string; due?: string; currency: string;
  from: string; to: string; shipTo?: string; reference?: string;
  items: DocItem[]; taxPct: number; discountPct: number; shipping: number; notes: string; terms?: string;
  paid?: number;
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
export const moneyFmt = (n: number, cur: string) => { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(n); } catch { return `${cur} ${n.toFixed(2)}`; } };

export function defaultSpec(kind: string): DocSpec {
  const k = DOC_KINDS[kind], d = new Date(), iso = (x: Date) => x.toISOString().slice(0, 10);
  return { kind, number: k.prefix + '0001', date: iso(d), due: k.hasDue ? iso(new Date(+d + 14 * 864e5)) : undefined, currency: 'USD', from: 'Your Company\n123 Main Street\nCity, ST 00000\nyou@example.com', to: 'Client Name\n456 Other Road\nTown, ST 11111', shipTo: '', reference: '', items: [{ desc: 'Consulting services', qty: 10, rate: 85 }, { desc: 'Design work', qty: 1, rate: 400 }], taxPct: k.hasTotals ? 10 : 0, discountPct: 0, shipping: 0, notes: k.note, terms: k.defaultTerms, paid: 0 };
}

export function validateSpec(s: DocSpec): string[] {
  const e: string[] = [];
  if (!s.number.trim()) e.push('Add a document number.');
  if (!s.from.trim()) e.push('Add the sender details.'); if (!s.to.trim()) e.push('Add the recipient details.');
  if (!s.items.length) e.push('Add at least one line item.');
  s.items.forEach((i, n) => { if (!i.desc.trim()) e.push(`Line ${n + 1} needs a description.`); if (!Number.isFinite(i.qty) || i.qty < 0) e.push(`Line ${n + 1}: quantity must be 0 or more.`); if (!Number.isFinite(i.rate)) e.push(`Line ${n + 1}: price must be a number.`); });
  if (!(s.taxPct >= 0 && s.taxPct <= 100)) e.push('Tax must be between 0 and 100%.'); if (!(s.discountPct >= 0 && s.discountPct <= 100)) e.push('Discount must be between 0 and 100%.');
  return e;
}

// Characters Helvetica (WinAnsi) can draw; anything else needs the embedded Noto Sans subset.
const WIN_ANSI = /^[\x09\x0a\x0d\x20-\x7e\xa0-\xff‘’“”–—…€ŠšŽžŒœŸƒˆ˜•†‡‰‹›™]*$/u;
// Ranges covered by public/fonts/NotoSans-*-subset.ttf (Latin, Greek, Cyrillic, Vietnamese, punctuation, currency, arrows, maths).
const NOTO = /[\u0000-ɏ̀-ͯͰ-ϿЀ-ԯḀ-ỿ -⁯₠-⃏℀-⅏←-⋿■-◿]/u;
const docTexts = (s: DocSpec) => [s.number, s.date, s.due ?? '', s.from, s.to, s.shipTo ?? '', s.reference ?? '', s.notes, s.terms ?? '', ...s.items.flatMap(i => [i.desc, i.extra ?? '']), moneyFmt(1234.5, s.currency || 'USD')];
/** Characters that no font available to the PDF can draw (e.g. Chinese, Arabic, Devanagari). */
export function unsupportedChars(s: DocSpec): string[] { const out = new Set<string>(); for (const t of docTexts(s)) for (const ch of t) if (!NOTO.test(ch) && ch !== '\t') out.add(ch); return [...out]; }

export interface DocFonts { regular: Uint8Array; bold: Uint8Array }
async function loadNoto(): Promise<DocFonts> {
  const get = async (w: string) => { const r = await fetch(`/fonts/NotoSans-${w}-subset.ttf`); if (!r.ok) throw new Error('The PDF font could not be loaded.'); return new Uint8Array(await r.arrayBuffer()); };
  const [regular, bold] = await Promise.all([get('Regular'), get('Bold')]); return { regular, bold };
}

export async function renderDocPdf(s: DocSpec, opts: { fonts?: DocFonts } = {}): Promise<Uint8Array> {
  const k = DOC_KINDS[s.kind], doc = await PDFDocument.create(); doc.setTitle(`${k.title} ${s.number}`); doc.setCreator('convertFlow');
  const cur = s.currency || 'USD', money = (n: number) => moneyFmt(n, cur);
  // Helvetica when every character is WinAnsi; otherwise embed Noto Sans so ₹, ł, Ж … print correctly.
  const unicode = !docTexts(s).every(t => WIN_ANSI.test(t));
  let reg, bold, clean: (x: string) => string;
  if (unicode) {
    const fontkit = (await import('@pdf-lib/fontkit')).default; doc.registerFontkit(fontkit);
    const f = opts.fonts ?? await loadNoto(); reg = await doc.embedFont(f.regular, { subset: true }); bold = await doc.embedFont(f.bold, { subset: true });
    clean = x => [...x.replace(/\t/g, '    ')].map(ch => (NOTO.test(ch) ? ch : '?')).join('');
  } else { reg = await doc.embedFont(StandardFonts.Helvetica); bold = await doc.embedFont(StandardFonts.HelveticaBold); clean = winAnsi; }
  const [W, H] = PAGE_SIZES.A4, M = mm(18), ink = rgb(0.1, 0.1, 0.12), mute = rgb(0.4, 0.4, 0.45), line = rgb(0.82, 0.82, 0.85);
  let page = doc.addPage([W, H]), y = H - M;
  type Font = typeof reg;
  const t = (txt: string, x: number, yy: number, size = 10, f: Font = reg, color = ink, right = false) => { const v = clean(txt); page.drawText(v, { x: right ? x - f.widthOfTextAtSize(v, size) : x, y: yy, size, font: f, color }); };
  const wrap = (txt: string, w: number, size: number, f: Font = reg) => { const out: string[] = []; for (const p of clean(txt).split('\n')) { let l = ''; for (const word of p.split(' ')) { const cand = (l + ' ' + word).trim(); if (f.widthOfTextAtSize(cand, size) > w && l) { out.push(l); l = word; } else l = cand; } out.push(l); } return out; };
  t(k.title, M, y - 18, 22, bold); t(`${k.numberLabel} ${s.number}`, W - M, y - 8, 11, bold, ink, true); t(`Date: ${s.date}`, W - M, y - 22, 10, reg, mute, true); if (k.hasDue && s.due) t(`${s.kind.startsWith('quote') ? 'Valid until' : s.kind === 'purchase-order' ? 'Deliver by' : 'Due'}: ${s.due}`, W - M, y - 35, 10, reg, mute, true); if (s.reference) t(`Ref: ${s.reference}`, W - M, y - 48, 10, reg, mute, true);
  y -= 70;
  const col = (label: string, body: string, x: number, w: number) => { t(label.toUpperCase(), x, y, 8, bold, mute); let yy = y - 14; for (const l of wrap(body, w, 10)) { t(l, x, yy, 10, reg); yy -= 13; } return yy; };
  const colW = (W - 2 * M - 20) / 2; const y1 = col(k.party[0], s.from, M, colW), y2 = col(k.party[1], s.to, M + colW + 20, colW); y = Math.min(y1, y2) - 8;
  if (k.ship && s.shipTo?.trim()) { y = col('Ship to', s.shipTo, M, colW) - 8; }
  y -= 10;
  // Column right edges are shared by the headings and the values, so they always line up.
  const R = W - M, amountR = R - 4, priceR = R - 94, qtyR = k.hasRates ? R - 184 : R - 4, extraW = 88;
  const extraX = qtyR - 48 - extraW, descW = (k.extraCol ? extraX - 10 : qtyR - 52) - (M + 4);
  const tt = totals(s);
  const header = () => { page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: rgb(0.95, 0.95, 0.96) }); t('Description', M + 4, y, 9, bold); if (k.extraCol) t(k.extraCol, extraX, y, 9, bold); t(k.hasRates ? (k.unitLabel ?? 'Qty') : 'Qty', qtyR, y, 9, bold, ink, true); if (k.hasRates) { t('Price', priceR, y, 9, bold, ink, true); t('Amount', amountR, y, 9, bold, ink, true); } y -= 22; };
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; t(`${k.title} ${s.number} (continued)`, M, y - 4, 9, bold, mute); y -= 24; };
  header();
  s.items.forEach((it, n) => {
    const dl = wrap(it.desc, descW, 10), el = k.extraCol && it.extra ? wrap(it.extra, extraW, 9) : [], h = Math.max(dl.length, el.length, 1) * 13 + 6;
    if (y - h < M + 40) { newPage(); header(); }
    dl.forEach((l, i) => t(l, M + 4, y - i * 13, 10)); el.forEach((l, i) => t(l, extraX, y - i * 13, 9, reg, mute));
    if (k.hasRates) { t(String(it.qty), qtyR, y, 10, reg, ink, true); t(money(it.rate), priceR, y, 10, reg, ink, true); t(money(tt.lines[n]), amountR, y, 10, reg, ink, true); } else t(String(it.qty), qtyR, y, 10, reg, ink, true);
    y -= h; page.drawLine({ start: { x: M, y: y + 8 }, end: { x: R, y: y + 8 }, thickness: 0.5, color: line });
  });
  if (k.hasTotals) {
    y -= 6; if (y < M + 130) newPage();
    const row = (label: string, v: string, b = false) => { t(label, amountR - 120, y, b ? 11 : 10, b ? bold : reg, b ? ink : mute, true); t(v, amountR, y, b ? 11 : 10, b ? bold : reg, ink, true); y -= b ? 20 : 15; };
    row('Subtotal', money(tt.sub)); if (s.discountPct) row(`Discount (${s.discountPct}%)`, '-' + money(tt.disc)); if (s.taxPct) row(`Tax (${s.taxPct}%)`, money(tt.tax)); if (tt.shipping) row('Shipping', money(tt.shipping));
    page.drawLine({ start: { x: R - 220, y: y + 8 }, end: { x: R, y: y + 8 }, thickness: 0.8, color: ink }); y -= 4;
    row(s.kind === 'credit-note' ? 'Credit total' : 'Total', money(s.kind === 'credit-note' ? -tt.total : tt.total), true);
    if (k.paid && tt.paid) { row('Paid', '-' + money(tt.paid)); row('Balance due', money(tt.due), true); }
  }
  y -= 14;
  for (const [label, body] of [['Notes', s.notes], ['Terms', s.terms ?? '']] as const) if (body.trim()) { if (y < M + 50) newPage(); t(label.toUpperCase(), M, y, 8, bold, mute); y -= 13; for (const l of wrap(body, W - 2 * M, 9)) { if (y < M + 20) newPage(); t(l, M, y, 9, reg, ink); y -= 12; } y -= 6; }
  // Page numbers once the page count is known.
  const pages = doc.getPages(); if (pages.length > 1) pages.forEach((pg, i) => { const v = clean(`Page ${i + 1} of ${pages.length}`), size = 8; pg.drawText(v, { x: W - M - reg.widthOfTextAtSize(v, size), y: M / 2, size, font: reg, color: mute }); });
  return doc.save();
}

export function docCsv(s: DocSpec): string {
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const tt = totals(s), dp = minorDigits(s.currency || 'USD'), k = DOC_KINDS[s.kind];
  return [`Description,${k?.extraCol ? k.extraCol + ',' : ''}Qty,Price,Amount`, ...s.items.map((i, n) => [q(i.desc), ...(k?.extraCol ? [q(i.extra ?? '')] : []), i.qty, i.rate, tt.lines[n].toFixed(dp)].join(','))].join('\n');
}
