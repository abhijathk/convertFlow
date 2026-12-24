// Ten PDF designs for invoices, quotes, receipts and the other business documents. Every design draws the same
// content (sender, customer, details, line items, totals, notes and terms, footer); they differ in layout, type,
// colour, table and totals style. Minimal is the default.
import { rgb, StandardFonts, type PDFDocument, type PDFPage } from './pdf-core';

export type TemplateId = 'minimal' | 'classic' | 'band' | 'corporate' | 'elegant' | 'sidebar' | 'compact' | 'grid' | 'amountdue' | 'mono';
export const TEMPLATES: { id: TemplateId; name: string; desc: string }[] = [
  { id: 'minimal', name: 'Minimal', desc: 'White space, a large light title and hairline rules.' },
  { id: 'classic', name: 'Classic', desc: 'Logo top left, green title, grey table header.' },
  { id: 'band', name: 'Bold band', desc: 'A brand-colour header band with the title in white.' },
  { id: 'corporate', name: 'Corporate', desc: 'Navy accents, boxed details and a striped table.' },
  { id: 'elegant', name: 'Elegant', desc: 'Serif type, a centred title and gold rules.' },
  { id: 'sidebar', name: 'Sidebar', desc: 'A dark side column and an amount-due card.' },
  { id: 'compact', name: 'Compact', desc: 'A dense header that fits many line items.' },
  { id: 'grid', name: 'Tax invoice grid', desc: 'Everything in ruled boxes, clear for VAT and GST.' },
  { id: 'amountdue', name: 'Amount due', desc: 'A colour stripe and a big amount-due card.' },
  { id: 'mono', name: 'Monochrome print', desc: 'Black and white typewriter style; saves ink.' },
];
export const DEFAULT_TEMPLATE: TemplateId = 'minimal';
export const templateOf = (id?: string): TemplateId => (TEMPLATES.some(t => t.id === id) ? (id as TemplateId) : DEFAULT_TEMPLATE);

type Color = ReturnType<typeof rgb>;
const hex = (h: string): Color => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
type Font = Awaited<ReturnType<PDFDocument['embedFont']>>;
type Head = 'shaded' | 'rule' | 'accentRule' | 'filled' | 'italic' | 'boxed' | 'dashed';
type Rows = 'lines' | 'stripes' | 'dotted' | 'boxed' | 'hair';
type Grand = 'tint' | 'rule' | 'filled' | 'double' | 'boxed';
interface Theme { family: 'sans' | 'serif' | 'mono'; accent: string; tint: string; rule: string; head: Head; rows: Rows; grand: Grand }
const THEMES: Record<TemplateId, Theme> = {
  minimal: { family: 'sans', accent: '#1c1f24', tint: '#f4f5f6', rule: '#e8eaed', head: 'rule', rows: 'hair', grand: 'rule' },
  classic: { family: 'sans', accent: '#1b7a59', tint: '#f2f4f6', rule: '#e3e6e9', head: 'shaded', rows: 'lines', grand: 'tint' },
  band: { family: 'sans', accent: '#1b7a59', tint: '#eaf6f0', rule: '#e3e6e9', head: 'accentRule', rows: 'lines', grand: 'filled' },
  corporate: { family: 'sans', accent: '#1d3a6b', tint: '#f3f6fb', rule: '#c9d3e4', head: 'filled', rows: 'stripes', grand: 'rule' },
  elegant: { family: 'serif', accent: '#8a6a2a', tint: '#faf6ee', rule: '#c9b48a', head: 'italic', rows: 'dotted', grand: 'double' },
  sidebar: { family: 'sans', accent: '#20242c', tint: '#f4f5f7', rule: '#eceef1', head: 'rule', rows: 'lines', grand: 'rule' },
  compact: { family: 'sans', accent: '#1c1f24', tint: '#f4f5f6', rule: '#eceef1', head: 'rule', rows: 'hair', grand: 'rule' },
  grid: { family: 'sans', accent: '#1c1f24', tint: '#eceef1', rule: '#1c1f24', head: 'boxed', rows: 'boxed', grand: 'boxed' },
  amountdue: { family: 'sans', accent: '#1b7a59', tint: '#ebf8f1', rule: '#eef0f2', head: 'rule', rows: 'hair', grand: 'rule' },
  mono: { family: 'mono', accent: '#1c1f24', tint: '#f4f4f4', rule: '#1c1f24', head: 'dashed', rows: 'hair', grand: 'rule' },
};

/** Everything a design needs, already worked out by doc-core (text cleaned for the chosen font, money formatted). */
export interface DocContent {
  title: string; numberLabel: string; number: string; date: string; due?: string; dueLabel: string; reference?: string;
  from: string[]; to: string[]; toLabel: string; shipTo: string[];
  contact: string[]; taxIdLine?: string;
  columns: { extra?: string; qty: string; rates: boolean; price?: string; amount?: string };
  items: { desc: string; extra?: string; qty: string; price?: string; amount?: string }[];
  totals: { label: string; value: string; grand?: boolean }[];
  amountDue?: string;
  notes: string; terms: string;
  /** how to pay: bank details and an optional QR code (PNG bytes) */ payment?: { title: string; lines: string[]; upi?: string; qr?: Uint8Array };
  logo?: { bytes: Uint8Array; png: boolean };
}

export interface Fonts { unicode: boolean; regular?: Uint8Array; bold?: Uint8Array; clean: (s: string) => string }

export async function drawTemplate(doc: PDFDocument, id: TemplateId, c: DocContent, fonts: Fonts, size: [number, number]): Promise<void> {
  const th = THEMES[id], [W, H] = size, M = 46;
  // Serif and typewriter designs use the PDF's built-in Times and Courier; text those cannot draw uses Noto Sans.
  let reg: Font, bold: Font, ital: Font;
  if (fonts.unicode) { reg = await doc.embedFont(fonts.regular!, { subset: true }); bold = await doc.embedFont(fonts.bold!, { subset: true }); ital = reg; }
  else if (th.family === 'serif') { reg = await doc.embedFont(StandardFonts.TimesRoman); bold = await doc.embedFont(StandardFonts.TimesRomanBold); ital = await doc.embedFont(StandardFonts.TimesRomanItalic); }
  else if (th.family === 'mono') { reg = await doc.embedFont(StandardFonts.Courier); bold = await doc.embedFont(StandardFonts.CourierBold); ital = reg; }
  else { reg = await doc.embedFont(StandardFonts.Helvetica); bold = await doc.embedFont(StandardFonts.HelveticaBold); ital = await doc.embedFont(StandardFonts.HelveticaOblique); }
  const ink = hex('#1c1f24'), mute = hex(id === 'minimal' ? '#8b929b' : '#6b7280'), white = hex('#ffffff'), accent = hex(th.accent), tint = hex(th.tint), ruleC = hex(th.rule), gold = hex('#f5b947');
  const clean = fonts.clean;
  let page: PDFPage = doc.addPage([W, H]);

  // ── drawing helpers ──
  const width = (s: string, sz: number, f: Font = reg, sp = 0) => f.widthOfTextAtSize(clean(s), sz) + sp * Math.max(0, clean(s).length - 1);
  function text(s: string, x: number, y: number, o: { size?: number; font?: Font; color?: Color; align?: 'l' | 'r' | 'c'; space?: number } = {}) {
    const sz = o.size ?? 9, f = o.font ?? reg, col = o.color ?? ink, sp = o.space ?? 0, v = clean(s), w = width(s, sz, f, sp);
    let xx = o.align === 'r' ? x - w : o.align === 'c' ? x - w / 2 : x;
    if (!sp) { page.drawText(v, { x: xx, y, size: sz, font: f, color: col }); return; }
    for (const ch of v) { page.drawText(ch, { x: xx, y, size: sz, font: f, color: col }); xx += f.widthOfTextAtSize(ch, sz) + sp; }
  }
  function wrap(s: string, w: number, sz: number, f: Font = reg): string[] {
    const out: string[] = [];
    for (const para of clean(s).split('\n')) { let l = ''; for (const word of para.split(' ')) { const cand = (l + ' ' + word).trim(); if (f.widthOfTextAtSize(cand, sz) > w && l) { out.push(l); l = word; } else l = cand; } out.push(l); }
    return out;
  }
  const rect = (x: number, y: number, w: number, h: number, color?: Color, border?: Color, bw = 0.7) => page.drawRectangle({ x, y, width: w, height: h, color, borderColor: border, borderWidth: border ? bw : 0 });
  const line = (x1: number, y1: number, x2: number, y2: number, color: Color = ruleC, t = 0.6, dash?: number[]) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: t, color, dashArray: dash });
  const cap = (s: string, x: number, y: number, color: Color = mute, align: 'l' | 'r' | 'c' = 'l') => text(s.toUpperCase(), x, y, { size: 6.8, font: bold, color, align, space: 0.6 });
  /** A block of lines: the first in bold, the rest regular. Returns the y below it. */
  function block(lines: string[], x: number, y: number, w: number, o: { size?: number; color?: Color; first?: Color; align?: 'l' | 'r' } = {}) {
    const sz = o.size ?? 9;
    lines.forEach((l, i) => { for (const part of wrap(l, w, i ? sz : sz + 1, i ? reg : bold)) { text(part, x, y, { size: i ? sz : sz + 1, font: i ? reg : bold, color: i ? (o.color ?? ink) : (o.first ?? ink), align: o.align }); y -= i ? sz + 3.2 : sz + 4.5; } });
    return y;
  }
  function meta(xRight: number, y: number, o: { labelColor?: Color; valueColor?: Color; size?: number } = {}) {
    const rows: [string, string][] = [[c.numberLabel, c.number], ['Date', c.date], ...(c.due ? [[c.dueLabel, c.due] as [string, string]] : []), ...(c.reference ? [['Reference', c.reference] as [string, string]] : [])];
    const sz = o.size ?? 9, vw = Math.max(...rows.map(r => width(r[1], sz, bold)));
    for (const [l, v] of rows) { text(l, xRight - vw - 12, y, { size: sz, color: o.labelColor ?? mute, align: 'r' }); text(v, xRight, y, { size: sz, font: bold, color: o.valueColor ?? ink, align: 'r' }); y -= sz + 5; }
    return y;
  }
  async function logo(x: number, top: number, maxW = 140, maxH = 52, align: 'l' | 'r' | 'c' = 'l') {
    if (!c.logo) return 0;
    try {
      const img = c.logo.png ? await doc.embedPng(c.logo.bytes) : await doc.embedJpg(c.logo.bytes);
      const sc = Math.min(maxW / img.width, maxH / img.height, 1), w = img.width * sc, h = img.height * sc;
      page.drawImage(img, { x: align === 'r' ? x - w : align === 'c' ? x - w / 2 : x, y: top - h, width: w, height: h }); return h;
    } catch { return 0; }
  }

  // ── header: each design lays out the title, sender, customer and details its own way ──
  let y = H - M, X0 = M, X1 = W - M;
  const half = (X1 - X0 - 24) / 2;
  const partyAndShip = (yy: number, x = X0, w = half) => { cap(c.toLabel, x, yy); let a = block(c.to, x, yy - 13, w); if (c.shipTo.length) { cap('Ship to', x + w + 24, yy); a = Math.min(a, block(c.shipTo, x + w + 24, yy - 13, w)); } return a; };
  if (id === 'classic') {
    const lh = await logo(X0, y); let left = block(c.from, X0, y - lh - (lh ? 14 : 4), half);
    text(c.title, X1, y - 18, { size: 21, font: bold, color: accent, align: 'r' }); const right = meta(X1, y - 42);
    y = Math.min(left, right) - 6; line(X0, y, X1, y); y = partyAndShip(y - 20) - 12;
  } else if (id === 'minimal') {
    text(c.title.charAt(0) + c.title.slice(1).toLowerCase(), X0, y - 26, { size: 30, color: ink }); await logo(X1, y, 120, 44, 'r');
    y -= 58; const third = (X1 - X0 - 32) / 3;
    cap('From', X0, y); const a = block(c.from, X0, y - 13, third); cap(c.toLabel, X0 + third + 16, y); const b = block(c.to, X0 + third + 16, y - 13, third);
    const m = meta(X1, y - 4); y = Math.min(a, b, m) - 16; if (c.shipTo.length) { cap('Ship to', X0, y); y = block(c.shipTo, X0, y - 13, third) - 12; }
  } else if (id === 'band') {
    const bandH = 128; rect(0, H - bandH, W, bandH, accent);
    const lh = await logo(X0, y, 110, 46); block(c.from, X0 + (lh ? 120 : 0), y - 4, half - (lh ? 120 : 0), { color: hex('#d6f2e6'), first: white, size: 8.5 });
    text(c.title, X1, y - 20, { size: 24, font: bold, color: white, align: 'r', space: 0.8 });
    text(`${c.number}  ·  ${c.date}`, X1, y - 40, { size: 9, color: hex('#d6f2e6'), align: 'r' }); if (c.due) text(`${c.dueLabel} ${c.due}`, X1, y - 53, { size: 9, color: hex('#d6f2e6'), align: 'r' });
    y = H - bandH - 24; const a = partyAndShip(y); if (c.reference) { cap('Reference', X1, y, mute, 'r'); text(c.reference, X1, y - 13, { size: 10, font: bold, align: 'r' }); } y = a - 12;
  } else if (id === 'corporate') {
    const lh = await logo(X0, y, 60, 50); block(c.from, X0 + (lh ? 72 : 0), y - 4, half - 20, { size: 8.5, color: mute });
    text(c.title, X1, y - 20, { size: 18, font: bold, color: accent, align: 'r', space: 1.6 });
    y -= 84; const bh = Math.max(c.to.length * 12.5 + 30, 82);
    rect(X0, y - bh, half, bh, undefined, ruleC); rect(X0 + half + 24, y - bh, half, bh, undefined, ruleC);
    cap(c.toLabel, X0 + 10, y - 14, accent); block(c.to, X0 + 10, y - 28, half - 20); cap('Invoice details', X0 + half + 34, y - 14, accent); meta(X1 - 10, y - 30, { size: 8.5 });
    y -= bh + 18; if (c.shipTo.length) { cap('Ship to', X0, y); y = block(c.shipTo, X0, y - 13, half) - 12; }
  } else if (id === 'elegant') {
    const lh = await logo(W / 2, y, 90, 46, 'c'); text(c.title, W / 2, y - lh - 26, { size: 22, color: accent, align: 'c', space: 6 });
    text([c.number, c.date, c.due ? `${c.dueLabel.toLowerCase()} ${c.due}` : ''].filter(Boolean).join('   ·   '), W / 2, y - lh - 42, { size: 9, color: mute, align: 'c' });
    y -= lh + 56; line(X0, y, X1, y, ruleC, 0.8); y -= 18;
    cap('From', X0, y, accent); const a = block(c.from, X0, y - 13, half); cap(c.toLabel, X1, y, accent, 'r'); const b = block(c.to, X1, y - 13, half, { align: 'r' });
    y = Math.min(a, b) - 6; line(X0, y, X1, y, ruleC, 0.8); y -= 18; if (c.shipTo.length) { cap('Ship to', X0, y); y = block(c.shipTo, X0, y - 13, half) - 10; }
  } else if (id === 'sidebar') {
    const sw = W * 0.33; rect(0, 0, sw, H, accent); const sx = 30, sW = sw - 54; let sy = H - M;
    const lh = await logo(sx, sy, sW, 48); sy -= lh + (lh ? 22 : 0);
    cap('From', sx, sy, hex('#a3aab6')); sy = block(c.from, sx, sy - 13, sW, { color: hex('#d9dde3'), first: white, size: 8.5 }) - 14;
    cap(c.toLabel, sx, sy, hex('#a3aab6')); sy = block(c.to, sx, sy - 13, sW, { color: hex('#d9dde3'), first: white, size: 8.5 }) - 16;
    if (c.amountDue) { rect(sx - 6, sy - 58, sW + 12, 62, gold); cap('Amount due', sx, sy - 12, accent); text(c.amountDue, sx, sy - 34, { size: 15, font: bold, color: accent }); if (c.due) text(`by ${c.due}`, sx, sy - 48, { size: 8.5, color: accent }); }
    let cy = M + 6; for (const l of [...c.contact].reverse()) { text(l, sx, cy, { size: 7.5, color: hex('#a3aab6') }); cy += 11; }
    X0 = sw + 30; y = H - M; text(c.title.charAt(0) + c.title.slice(1).toLowerCase(), X0, y - 22, { size: 22, font: bold });
    text([c.number, c.date, c.reference ? `ref ${c.reference}` : ''].filter(Boolean).join('  ·  '), X0, y - 38, { size: 9, color: mute }); y -= 62;
    if (c.shipTo.length) { cap('Ship to', X0, y); y = block(c.shipTo, X0, y - 13, X1 - X0) - 10; }
  } else if (id === 'compact') {
    const lh = await logo(X0, y, 40, 30); text(c.from[0] ?? '', X0 + (lh ? 48 : 0), y - 11, { size: 11, font: bold });
    text(c.from.slice(1).join(', '), X0 + (lh ? 48 : 0), y - 24, { size: 8, color: mute }); text(c.title, X1, y - 14, { size: 13, font: bold, align: 'r', space: 1.4 });
    y -= 40; line(X0, y, X1, y, ink, 0.8); const cw = (X1 - X0) / 4;
    const cells: [string, string][] = [[c.numberLabel, c.number], ['Date', c.date], [c.due ? c.dueLabel : 'Reference', c.due ?? c.reference ?? '—'], [c.toLabel, c.to.join(', ')]];
    let lowest = y; cells.forEach(([l, v], i) => { cap(l, X0 + i * cw + 2, y - 11); const ls = wrap(v, cw - 8, 8.5); ls.forEach((t, j) => text(t, X0 + i * cw + 2, y - 23 - j * 11, { size: 8.5, font: i < 3 ? bold : reg })); lowest = Math.min(lowest, y - 23 - (ls.length - 1) * 11); });
    y = lowest - 8; line(X0, y, X1, y, ink, 0.8); y -= 18; if (c.shipTo.length) { cap('Ship to', X0, y); y = block(c.shipTo, X0, y - 13, half, { size: 8 }) - 10; }
  } else if (id === 'grid') {
    const top = y; text(c.title === 'INVOICE' ? 'TAX INVOICE' : c.title, W / 2, y - 18, { size: 14, font: bold, align: 'c', space: 1.6 }); y -= 28; line(X0, y, X1, y, ink);
    const mid = (X0 + X1) / 2; const lh = await logo(X0 + 8, y - 8, 52, 40); let a = block(c.from, X0 + 8 + (lh ? 60 : 0), y - 18, mid - X0 - 16 - (lh ? 60 : 0), { size: 8.5 });
    if (c.taxIdLine) { text(c.taxIdLine, X0 + 8, a - 2, { size: 8, color: mute }); a -= 12; } const b = meta(X1 - 8, y - 18, { size: 8.5 });
    const r1 = Math.min(a, b, y - lh - 16) - 6; line(mid, y, mid, r1, ink); line(X0, r1, X1, r1, ink); y = r1;
    cap(c.toLabel, X0 + 8, y - 13); const d = block(c.to, X0 + 8, y - 26, mid - X0 - 16, { size: 8.5 }); cap('Contact', mid + 8, y - 13); let e = y - 26; for (const l of c.contact) { text(l, mid + 8, e, { size: 8.5 }); e -= 11.5; }
    const r2 = Math.min(d, e) - 6; line(mid, y, mid, r2, ink); rect(X0, r2, X1 - X0, top - r2, undefined, ink); y = r2 - 16;
    if (c.shipTo.length) { cap('Ship to', X0, y); y = block(c.shipTo, X0, y - 13, half, { size: 8.5 }) - 10; }
  } else if (id === 'amountdue') {
    rect(0, H - 8, W * 0.45, 8, accent); rect(W * 0.45, H - 8, W * 0.3, 8, hex('#3dbb8a')); rect(W * 0.75, H - 8, W * 0.25, 8, gold);
    const lh = await logo(X0, y, 110, 42); text(`${c.title.charAt(0) + c.title.slice(1).toLowerCase()} ${c.number}`, X0, y - lh - 20, { size: 18, font: bold }); text(`Issued ${c.date}`, X0, y - lh - 34, { size: 9, color: mute });
    if (c.amountDue) { const cw = 170; rect(X1 - cw, y - 70, cw, 70, tint); cap('Amount due', X1 - 12, y - 16, mute, 'r'); text(c.amountDue, X1 - 12, y - 40, { size: 19, font: bold, color: accent, align: 'r' }); if (c.due) text(`by ${c.due}`, X1 - 12, y - 56, { size: 8.5, color: mute, align: 'r' }); }
    y = Math.min(y - lh - 50, y - 90); cap('From', X0, y); const a = block(c.from, X0, y - 13, half); const b = partyAndShip(y, X0 + half + 24, half); y = Math.min(a, b) - 12;
  } else {
    text(c.title, X0, y - 18, { size: 20, font: bold, space: 4 }); await logo(X1, y, 90, 36, 'r'); y -= 36; line(X0, y, X1, y, ink, 0.8, [3, 2]);
    const a = block(c.from, X0, y - 18, half, { size: 8.5 }); const b = meta(X1, y - 18, { size: 8.5 }); y = Math.min(a, b) - 6; line(X0, y, X1, y, ink, 0.8, [3, 2]);
    y = partyAndShip(y - 18) - 4; line(X0, y, X1, y, ink, 0.8, [3, 2]); y -= 18;
  }

  // ── line items: the same columns in every design, with right-aligned figures ──
  const amountR = X1 - 6, priceR = c.columns.rates ? X1 - 92 : X1 - 6, qtyR = c.columns.rates ? X1 - 178 : X1 - 6, extraW = 88;
  const extraX = qtyR - 46 - extraW, descX = X0 + 6, descW = (c.columns.extra ? extraX - 10 : qtyR - 50) - descX;
  const colEdges = c.columns.rates ? [X0, (c.columns.extra ? extraX - 6 : qtyR - 44), qtyR + 6, priceR + 6, X1] : [X0, qtyR - 44, X1];
  const headRow = () => {
    const hh = 20, ty = y; let hc: Color = mute, hf: Font = bold;
    if (th.head === 'shaded') rect(X0, ty - 7, X1 - X0, hh, tint);
    if (th.head === 'filled') { rect(X0, ty - 7, X1 - X0, hh, accent); hc = white; }
    if (th.head === 'boxed') { rect(X0, ty - 7, X1 - X0, hh, tint, ink); colEdges.slice(1, -1).forEach(x => line(x, ty - 7, x, ty - 7 + hh, ink)); hc = ink; }
    if (th.head === 'accentRule') hc = accent;
    if (th.head === 'italic') { hc = accent; hf = ital; }
    const label = (s: string, x: number, align: 'l' | 'r' = 'l') => (th.head === 'italic' ? text(s, x, ty, { size: 9, font: hf, color: hc, align }) : text(s.toUpperCase(), x, ty, { size: 6.8, font: hf, color: hc, align, space: 0.6 }));
    label('Description', descX); if (c.columns.extra) label(c.columns.extra, extraX); label(c.columns.qty, qtyR, 'r');
    if (c.columns.rates) { label(c.columns.price ?? 'Price', priceR, 'r'); label(c.columns.amount ?? 'Amount', amountR, 'r'); }
    if (th.head === 'rule') line(X0, ty - 7, X1, ty - 7, ink, 0.8); if (th.head === 'accentRule') line(X0, ty - 7, X1, ty - 7, accent, 1.6);
    if (th.head === 'italic') line(X0, ty - 7, X1, ty - 7, ruleC, 0.8); if (th.head === 'dashed') line(X0, ty - 7, X1, ty - 7, ink, 0.8, [3, 2]);
    y -= hh + 6;
  };
  const continued = () => { page = doc.addPage([W, H]); if (id === 'sidebar') rect(0, 0, W * 0.33, H, accent); y = H - M; text(`${c.title} ${c.number} (continued)`, X0, y, { size: 8.5, font: bold, color: mute }); y -= 22; };
  headRow();
  c.items.forEach((it, n) => {
    const dl = wrap(it.desc, descW, 9), el = c.columns.extra && it.extra ? wrap(it.extra, extraW, 8.5) : [], h = Math.max(dl.length, el.length, 1) * 12 + 9;
    if (y - h < M + 70) { continued(); headRow(); }
    if (th.rows === 'stripes' && n % 2) rect(X0, y - h + 7, X1 - X0, h, tint);
    dl.forEach((l, i) => text(l, descX, y - i * 12, { size: 9 })); el.forEach((l, i) => text(l, extraX, y - i * 12, { size: 8.5, color: mute }));
    text(it.qty, qtyR, y, { size: 9, align: 'r' });
    if (c.columns.rates) { text(it.price ?? '', priceR, y, { size: 9, align: 'r' }); text(it.amount ?? '', amountR, y, { size: 9, font: bold, align: 'r' }); }
    const by = y - h + 7;
    if (th.rows === 'lines') line(X0, by, X1, by); if (th.rows === 'hair') line(X0, by, X1, by, hex('#eef0f2'), 0.5); if (th.rows === 'dotted') line(X0, by, X1, by, ruleC, 0.6, [1, 2]);
    if (th.rows === 'boxed') { rect(X0, by, X1 - X0, h, undefined, ink); colEdges.slice(1, -1).forEach(x => line(x, by, x, by + h, ink)); }
    y -= h;
  });

  // ── totals ──
  if (c.totals.length) {
    y -= 12; if (y < M + 40 + c.totals.length * 18) continued();
    const tw = Math.min(250, (X1 - X0) * 0.62), tx = X1 - tw;
    for (const r of c.totals) {
      if (!r.grand) { text(r.label, amountR - 110, y, { size: 9, color: mute, align: 'r' }); text(r.value, amountR, y, { size: 9, align: 'r' }); y -= 16; continue; }
      y -= 4; const gh = 24;
      if (th.grand === 'tint') rect(tx, y - 8, tw, gh, tint);
      if (th.grand === 'filled') rect(tx, y - 8, tw, gh, accent);
      if (th.grand === 'boxed') rect(tx, y - 8, tw, gh, tint, ink);
      if (th.grand === 'rule') line(tx, y + 14, X1, y + 14, ink, 0.9);
      if (th.grand === 'double') { line(tx, y + 14, X1, y + 14, accent, 0.8); line(tx, y - 9, X1, y - 9, accent, 0.6); line(tx, y - 12, X1, y - 12, accent, 0.6); }
      const fc = th.grand === 'filled' ? white : ink, vc = th.grand === 'filled' ? white : id === 'classic' || id === 'amountdue' || id === 'elegant' ? accent : ink;
      text(r.label, amountR - 110, y, { size: 11, font: bold, color: fc, align: 'r' }); text(r.value, amountR, y, { size: id === 'minimal' ? 13 : 11, font: bold, color: vc, align: 'r' }); y -= 30;
    }
  }

  // ── how to pay ──
  if (c.payment) {
    const pay = c.payment, qr = pay.qr ? await doc.embedPng(pay.qr) : null, qs = qr ? 84 : 0, h = Math.max(qs, 14 + pay.lines.length * 11.5);
    y -= 10; if (y - h < M + 40) continued();
    cap(pay.title, X0, y); let ty = y - 14;
    for (const l of pay.lines) for (const part of wrap(l, X1 - X0 - qs - 16, 8.5)) { text(part, X0, ty, { size: 8.5 }); ty -= 11.5; }
    if (qr) { page.drawImage(qr, { x: X1 - qs, y: y - qs + 6, width: qs, height: qs }); text('Scan to pay', X1 - qs / 2, y - qs - 4, { size: 7, color: mute, align: 'c' }); }
    y -= h + 16;
  }

  // ── notes and terms ──
  y -= 6;
  for (const [label, body] of [['Notes', c.notes], ['Terms', c.terms]] as const) if (body.trim()) {
    if (y < M + 60) continued(); cap(label, X0, y); y -= 13;
    for (const l of wrap(body, X1 - X0, 8.5)) { if (y < M + 30) continued(); text(l, X0, y, { size: 8.5 }); y -= 11.5; } y -= 8;
  }

  // ── footer on every page ──
  const pages = doc.getPages(), foot = id === 'sidebar' ? '' : [c.from[0], ...c.contact].filter(Boolean).join('  ·  ');
  for (const [i, pg] of pages.entries()) {
    page = pg; const fx = id === 'sidebar' ? W * 0.33 + 30 : M;
    line(fx, M - 2, W - M, M - 2, id === 'mono' ? ink : hex('#e3e6e9'), 0.5, id === 'mono' ? [3, 2] : undefined);
    if (foot) { const fl = wrap(foot, W - M - fx - 70, 7)[0]; text(fl, fx, M - 13, { size: 7, color: mute }); }
    text(`Page ${i + 1} of ${pages.length}`, W - M, M - 13, { size: 7, color: mute, align: 'r' });
  }
}
