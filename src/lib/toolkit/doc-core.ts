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

export function totals(s: DocSpec) {
  const sub = s.items.reduce((a, i) => a + i.qty * i.rate, 0), disc = sub * (s.discountPct / 100), taxable = sub - disc, tax = taxable * (s.taxPct / 100);
  const total = taxable + tax + s.shipping, paid = s.paid ?? 0;
  return { sub, disc, tax, shipping: s.shipping, total, paid, due: total - paid };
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

export async function renderDocPdf(s: DocSpec): Promise<Uint8Array> {
  const k = DOC_KINDS[s.kind], doc = await PDFDocument.create(); doc.setTitle(`${k.title} ${s.number}`);
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [W, H] = PAGE_SIZES.A4, M = mm(18), ink = rgb(0.1, 0.1, 0.12), mute = rgb(0.4, 0.4, 0.45), line = rgb(0.82, 0.82, 0.85);
  let page = doc.addPage([W, H]), y = H - M;
  const t = (txt: string, x: number, yy: number, size = 10, f = reg, color = ink, right = false) => { const v = winAnsi(txt); page.drawText(v, { x: right ? x - f.widthOfTextAtSize(v, size) : x, y: yy, size, font: f, color }); };
  const wrap = (txt: string, w: number, size: number, f = reg) => { const out: string[] = []; for (const p of winAnsi(txt).split('\n')) { let l = ''; for (const word of p.split(' ')) { if (f.widthOfTextAtSize((l + ' ' + word).trim(), size) > w && l) { out.push(l); l = word; } else l = (l + ' ' + word).trim(); } out.push(l); } return out; };
  t(k.title, M, y - 18, 22, bold); t(`${k.numberLabel} ${s.number}`, W - M, y - 8, 11, bold, ink, true); t(`Date: ${s.date}`, W - M, y - 22, 10, reg, mute, true); if (k.hasDue && s.due) t(`${s.kind.startsWith('quote') ? 'Valid until' : s.kind === 'purchase-order' ? 'Deliver by' : 'Due'}: ${s.due}`, W - M, y - 35, 10, reg, mute, true); if (s.reference) t(`Ref: ${s.reference}`, W - M, y - 48, 10, reg, mute, true);
  y -= 70;
  const col = (label: string, body: string, x: number, w: number) => { t(label.toUpperCase(), x, y, 8, bold, mute); let yy = y - 14; for (const l of wrap(body, w, 10)) { t(l, x, yy, 10, reg); yy -= 13; } return yy; };
  const colW = (W - 2 * M - 20) / 2; const y1 = col(k.party[0], s.from, M, colW), y2 = col(k.party[1], s.to, M + colW + 20, colW); y = Math.min(y1, y2) - 8;
  if (k.ship && s.shipTo?.trim()) { y = col('Ship to', s.shipTo, M, colW) - 8; }
  y -= 10;
  const cols = k.hasRates ? [{ h: 'Description', x: M, w: 250 }, ...(k.extraCol ? [{ h: k.extraCol, x: M + 250, w: 80 }] : []), { h: k.unitLabel ?? 'Qty', x: W - M - 190, w: 40, r: true }, { h: 'Price', x: W - M - 100, w: 60, r: true }, { h: 'Amount', x: W - M, w: 60, r: true }] : [{ h: 'Description', x: M, w: 330 }, { h: 'Qty', x: W - M, w: 40, r: true }];
  const header = () => { page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: rgb(0.95, 0.95, 0.96) }); for (const c of cols) t(c.h, c.x + (c.r ? 0 : 4), y, 9, bold, ink, !!c.r); y -= 22; };
  header();
  for (const it of s.items) {
    const dl = wrap(it.desc, (cols[0].w), 10), h = dl.length * 13 + 6;
    if (y - h < M + 150) { page = doc.addPage([W, H]); y = H - M; header(); }
    dl.forEach((l, i) => t(l, M + 4, y - i * 13, 10));
    if (k.extraCol && it.extra) t(it.extra, M + 254, y, 10);
    if (k.hasRates) { t(String(it.qty), W - M - 150, y, 10, reg, ink, true); t(moneyFmt(it.rate, s.currency), W - M - 40, y, 10, reg, ink, true); t(moneyFmt(it.qty * it.rate, s.currency), W - M, y, 10, reg, ink, true); } else t(String(it.qty), W - M, y, 10, reg, ink, true);
    y -= h; page.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 0.5, color: line });
  }
  if (k.hasTotals) {
    const tt = totals(s); y -= 6; if (y < M + 120) { page = doc.addPage([W, H]); y = H - M; }
    const row = (label: string, v: string, b = false) => { t(label, W - M - 120, y, b ? 11 : 10, b ? bold : reg, b ? ink : mute, true); t(v, W - M, y, b ? 11 : 10, b ? bold : reg, ink, true); y -= b ? 20 : 15; };
    row('Subtotal', moneyFmt(tt.sub, s.currency)); if (s.discountPct) row(`Discount (${s.discountPct}%)`, '-' + moneyFmt(tt.disc, s.currency)); if (s.taxPct) row(`Tax (${s.taxPct}%)`, moneyFmt(tt.tax, s.currency)); if (s.shipping) row('Shipping', moneyFmt(s.shipping, s.currency));
    page.drawLine({ start: { x: W - M - 200, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 0.8, color: ink }); y -= 4;
    row(s.kind === 'credit-note' ? 'Credit total' : 'Total', moneyFmt(s.kind === 'credit-note' ? -tt.total : tt.total, s.currency), true);
    if (k.paid && tt.paid) { row('Paid', '-' + moneyFmt(tt.paid, s.currency)); row('Balance due', moneyFmt(tt.due, s.currency), true); }
  }
  y -= 14;
  for (const [label, body] of [['Notes', s.notes], ['Terms', s.terms ?? '']] as const) if (body.trim()) { if (y < M + 50) { page = doc.addPage([W, H]); y = H - M; } t(label.toUpperCase(), M, y, 8, bold, mute); y -= 13; for (const l of wrap(body, W - 2 * M, 9)) { if (y < M) { page = doc.addPage([W, H]); y = H - M; } t(l, M, y, 9, reg, ink); y -= 12; } y -= 6; }
  return doc.save();
}

export function docCsv(s: DocSpec): string {
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return ['Description,Qty,Price,Amount', ...s.items.map(i => [q(i.desc), i.qty, i.rate, (i.qty * i.rate).toFixed(2)].join(','))].join('\n');
}
