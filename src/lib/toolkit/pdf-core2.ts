// Document → PDF and PDF → document conversion: a small HTML layout engine on pdf-lib (rich text, lists, tables,
// images), RTF / ODT / EPUB / PPTX readers that produce HTML, PDF/A conversion and checking, and PDF repair.
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFString, PDFHexString, PDFRawStream, PDFNumber, StandardFonts, rgb, decodePDFRawStream, type PDFFont, type PDFPage, type PDFImage } from 'pdf-lib';
import { openZip } from './zip-read';

// ══ HTML → PDF ═════════════════════════════════════════════════════════════
interface Run { text: string; b: boolean; i: boolean; mono: boolean; link?: string; sup?: boolean }
type Blk =
  | { k: 'p'; runs: Run[]; size: number; indent: number; marker?: string; align: 'left' | 'center' | 'right'; gapBefore: number; gapAfter: number; quote?: boolean; pre?: boolean }
  | { k: 'table'; rows: { cells: Run[][]; head: boolean }[] }
  | { k: 'img'; src: string; w?: number; h?: number }
  | { k: 'hr' } | { k: 'break' };
export interface HtmlPdfOptions { size?: [number, number]; margin?: number; fontSize?: number; title?: string; fonts?: { regular: Uint8Array; bold: Uint8Array }; resolveImage?: (src: string) => Promise<{ bytes: Uint8Array; type: 'png' | 'jpg' } | null>; pageNumbers?: boolean }

const BLOCK = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'nav', 'figure', 'figcaption', 'address', 'body', 'html', 'center', 'dd', 'dt', 'dl', 'details', 'summary', 'form', 'fieldset']);
const HEAD: Record<string, number> = { h1: 2, h2: 1.6, h3: 1.3, h4: 1.15, h5: 1.05, h6: 1 };

function collectRuns(node: Node, st: { b: boolean; i: boolean; mono: boolean; link?: string; sup?: boolean }, out: Run[], pre = false): void {
  if (node.nodeType === 3) { let t = node.textContent ?? ''; if (!pre) t = t.replace(/[\s ]+/g, m => (m.includes(' ') ? ' ' : ' ')); if (t) out.push({ text: t, ...st }); return; }
  if (node.nodeType !== 1) return; const el = node as Element, tag = el.tagName.toLowerCase();
  if (['script', 'style', 'head', 'title', 'noscript', 'template'].includes(tag)) return;
  if (tag === 'br') { out.push({ text: '\n', ...st }); return; }
  if (tag === 'img') { const alt = el.getAttribute('alt'); if (alt) out.push({ text: `[${alt}]`, ...st, i: true }); return; }
  const s = { ...st }; const style = (el.getAttribute('style') ?? '').toLowerCase();
  if (['b', 'strong', 'th'].includes(tag) || /font-weight:\s*(bold|[6-9]00)/.test(style)) s.b = true;
  if (['i', 'em', 'cite', 'var', 'dfn'].includes(tag) || /font-style:\s*italic/.test(style)) s.i = true;
  if (['code', 'kbd', 'samp', 'tt'].includes(tag)) s.mono = true;
  if (tag === 'a' && el.getAttribute('href')) s.link = el.getAttribute('href')!;
  if (tag === 'sup') s.sup = true;
  for (const c of Array.from(el.childNodes)) collectRuns(c, s, out, pre || tag === 'pre');
}
function trimRuns(r: Run[]): Run[] { const out = r.filter(x => x.text !== ''); while (out.length && !out[0].text.trim() && out[0].text !== '\n') out.shift(); while (out.length && !out[out.length - 1].text.trim()) out.pop(); if (out[0]) out[0] = { ...out[0], text: out[0].text.replace(/^ +/, '') }; if (out.length) { const l = out.length - 1; out[l] = { ...out[l], text: out[l].text.replace(/ +$/, '') }; } return out; }
/** Turn an HTML string into layout blocks. */
export function htmlToBlocks(html: string, base = 11): Blk[] {
  const doc = new DOMParser().parseFromString(html, 'text/html'), out: Blk[] = [];
  const walk = (el: Element, ctx: { indent: number; list?: { ordered: boolean; n: number }; quote?: boolean; align: 'left' | 'center' | 'right' }) => {
    let inline: Run[] = [];
    const flushInline = () => { const r = trimRuns(inline); if (r.length) out.push({ k: 'p', runs: r, size: base, indent: ctx.indent, align: ctx.align, gapBefore: 0, gapAfter: base * 0.5, quote: ctx.quote }); inline = []; };
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType !== 1) { collectRuns(n, { b: false, i: false, mono: false }, inline); continue; }
      const c = n as Element, tag = c.tagName.toLowerCase(), style = (c.getAttribute('style') ?? '').toLowerCase();
      const align = /text-align:\s*center/.test(style) || tag === 'center' ? 'center' : /text-align:\s*right/.test(style) ? 'right' : ctx.align;
      if (/page-break-before:\s*always|break-before:\s*page/.test(style)) { flushInline(); out.push({ k: 'break' }); }
      if (tag in HEAD) { flushInline(); const r: Run[] = []; collectRuns(c, { b: true, i: false, mono: false }, r); const rr = trimRuns(r); if (rr.length) out.push({ k: 'p', runs: rr, size: base * HEAD[tag], indent: ctx.indent, align, gapBefore: base * (tag === 'h1' ? 1 : 0.8), gapAfter: base * 0.4 }); }
      else if (tag === 'ul' || tag === 'ol') { flushInline(); walk(c, { ...ctx, indent: ctx.indent + 18, list: { ordered: tag === 'ol', n: Number(c.getAttribute('start') ?? 1) } }); }
      else if (tag === 'li') {
        flushInline(); const r: Run[] = []; const nested: Element[] = [];
        for (const cc of Array.from(c.childNodes)) { if (cc.nodeType === 1 && ['ul', 'ol', 'table'].includes((cc as Element).tagName.toLowerCase())) nested.push(cc as Element); else collectRuns(cc, { b: false, i: false, mono: false }, r); }
        const marker = ctx.list?.ordered ? `${ctx.list.n++}.` : '•'; const rr = trimRuns(r);
        out.push({ k: 'p', runs: rr.length ? rr : [{ text: ' ', b: false, i: false, mono: false }], size: base, indent: ctx.indent, marker, align: 'left', gapBefore: 0, gapAfter: base * 0.2 });
        for (const ne of nested) walk(Object.assign(doc.createElement('div'), {}).appendChild(ne).parentElement!, { ...ctx, indent: ctx.indent });
      }
      else if (tag === 'table') {
        flushInline(); const rows: { cells: Run[][]; head: boolean }[] = [];
        for (const tr of Array.from(c.querySelectorAll('tr'))) { const cells = Array.from(tr.children).filter(x => /^t[dh]$/i.test(x.tagName)).map(td => { const r: Run[] = []; collectRuns(td, { b: td.tagName.toLowerCase() === 'th', i: false, mono: false }, r); return trimRuns(r); }); if (cells.length) rows.push({ cells, head: tr.parentElement?.tagName.toLowerCase() === 'thead' || Array.from(tr.children).every(x => x.tagName.toLowerCase() === 'th') }); }
        if (rows.length) out.push({ k: 'table', rows });
      }
      else if (tag === 'img') { flushInline(); const src = c.getAttribute('src'); if (src) out.push({ k: 'img', src, w: Number(c.getAttribute('width')) || undefined, h: Number(c.getAttribute('height')) || undefined }); }
      else if (tag === 'hr') { flushInline(); out.push({ k: 'hr' }); }
      else if (tag === 'pre') { flushInline(); const r: Run[] = []; collectRuns(c, { b: false, i: false, mono: true }, r, true); out.push({ k: 'p', runs: r.length ? r : [{ text: '', b: false, i: false, mono: true }], size: base * 0.9, indent: ctx.indent + 8, align: 'left', gapBefore: base * 0.3, gapAfter: base * 0.6, pre: true }); }
      else if (tag === 'blockquote') { flushInline(); walk(c, { ...ctx, indent: ctx.indent + 16, quote: true }); }
      else if (BLOCK.has(tag)) { flushInline(); if (c.querySelector('img') && !c.textContent?.trim()) { for (const im of Array.from(c.querySelectorAll('img'))) { const src = im.getAttribute('src'); if (src) out.push({ k: 'img', src }); } } else walk(c, { ...ctx, align }); }
      else if (c.querySelector?.('img') && tag !== 'a') { flushInline(); walk(c, ctx); }
      else collectRuns(c, { b: false, i: false, mono: false }, inline);
    }
    flushInline();
  };
  walk(doc.body ?? doc.documentElement, { indent: 0, align: 'left' });
  return out;
}

const WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const isWinAnsi = (ch: string) => { const c = ch.codePointAt(0)!; return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WINANSI_EXTRA.includes(ch); };
interface FontSet { reg: PDFFont; bold: PDFFont; ital: PDFFont; boldItal: PDFFont; mono: PDFFont; uniReg?: PDFFont; uniBold?: PDFFont }
interface Piece { text: string; font: PDFFont; size: number; link?: string; color: [number, number, number]; width: number; space: boolean }
/** Lay out HTML as a paginated PDF. */
export async function htmlToPdf(html: string, o: HtmlPdfOptions = {}): Promise<Uint8Array> {
  const [W, H] = o.size ?? [595.28, 841.89], M = o.margin ?? 56, base = o.fontSize ?? 11, doc = await PDFDocument.create();
  if (o.title) doc.setTitle(o.title); doc.setProducer('ConvertFlow'); doc.setCreator('ConvertFlow');
  const f: FontSet = { reg: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), ital: await doc.embedFont(StandardFonts.HelveticaOblique), boldItal: await doc.embedFont(StandardFonts.HelveticaBoldOblique), mono: await doc.embedFont(StandardFonts.Courier) };
  if (o.fonts) { const fk = (await import('@pdf-lib/fontkit')).default; doc.registerFontkit(fk); f.uniReg = await doc.embedFont(o.fonts.regular, { subset: true }); f.uniBold = await doc.embedFont(o.fonts.bold, { subset: true }); }
  const pick = (r: Run, ch: string): PDFFont => { if (!isWinAnsi(ch) && ch !== '\n') return r.b ? f.uniBold ?? f.bold : f.uniReg ?? f.reg; return r.mono ? f.mono : r.b && r.i ? f.boldItal : r.b ? f.bold : r.i ? f.ital : f.reg; };
  const safe = (font: PDFFont, s: string) => (font === f.uniReg || font === f.uniBold ? s : [...s].map(ch => (isWinAnsi(ch) ? ch : '?')).join(''));
  let page: PDFPage = doc.addPage([W, H]), y = H - M; const pages = [page];
  const newPage = () => { page = doc.addPage([W, H]); pages.push(page); y = H - M; };
  const ensure = (h: number) => { if (y - h < M) newPage(); };
  // split runs into font-homogeneous words
  const piecesOf = (runs: Run[], size: number): Piece[] => {
    const out: Piece[] = [];
    for (const r of runs) {
      const sz = r.sup ? size * 0.7 : size, color: [number, number, number] = r.link ? [0.1, 0.35, 0.8] : [0.1, 0.1, 0.1];
      for (const tok of r.text.split(/(\n| +)/)) {
        if (!tok) continue; if (tok === '\n') { out.push({ text: '\n', font: f.reg, size: sz, color, width: 0, space: false }); continue; }
        if (/^ +$/.test(tok)) { out.push({ text: ' ', font: pick(r, 'a'), size: sz, color, width: pick(r, 'a').widthOfTextAtSize(' ', sz), space: true }); continue; }
        let cur = '', cf: PDFFont | null = null; const flush = () => { if (cur && cf) { const t = safe(cf, cur); out.push({ text: t, font: cf, size: sz, link: r.link, color, width: cf.widthOfTextAtSize(t, sz), space: false }); } cur = ''; };
        for (const ch of tok) { const fnt = pick(r, ch); if (fnt !== cf) { flush(); cf = fnt; } cur += ch; } flush();
      }
    }
    return out;
  };
  const drawLine = (line: Piece[], x0: number, width: number, align: string, lh: number) => {
    while (line.length && line[line.length - 1].space) line.pop();
    const lw = line.reduce((s, p) => s + p.width, 0); let x = x0 + (align === 'center' ? (width - lw) / 2 : align === 'right' ? width - lw : 0);
    const asc = Math.max(...line.map(p => p.size), base);
    for (const p of line) { if (!p.space) { page.drawText(p.text, { x, y: y - asc * 0.8, size: p.size, font: p.font, color: rgb(...p.color) }); if (p.link) page.drawLine({ start: { x, y: y - asc * 0.8 - 1.5 }, end: { x: x + p.width, y: y - asc * 0.8 - 1.5 }, thickness: 0.5, color: rgb(...p.color) }); } x += p.width; }
    y -= lh;
  };
  const flowRuns = (runs: Run[], size: number, x0: number, width: number, align: string, lhMul = 1.35) => {
    const ps = piecesOf(runs, size), lh = size * lhMul; let line: Piece[] = [], lw = 0;
    for (const p of ps) {
      if (p.text === '\n') { ensure(lh); drawLine(line, x0, width, align, lh); line = []; lw = 0; continue; }
      if (lw + p.width > width && line.length && !p.space) { ensure(lh); drawLine(line, x0, width, align, lh); line = []; lw = 0; }
      if (p.width > width) { // break very long words
        let rest = p.text; while (rest) { let n = rest.length; while (n > 1 && p.font.widthOfTextAtSize(rest.slice(0, n), p.size) > width) n--; const t = rest.slice(0, n); ensure(lh); drawLine([{ ...p, text: t, width: p.font.widthOfTextAtSize(t, p.size) }], x0, width, align, lh); rest = rest.slice(n); } continue;
      }
      if (!(p.space && !line.length)) { line.push(p); lw += p.width; }
    }
    if (line.length) { ensure(lh); drawLine(line, x0, width, align, lh); }
  };
  const embedImg = async (src: string): Promise<PDFImage | null> => {
    try {
      let bytes: Uint8Array | null = null, type: 'png' | 'jpg' | null = null;
      const m = src.match(/^data:image\/(png|jpe?g);base64,(.*)$/i);
      if (m) { bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)); type = m[1].toLowerCase() === 'png' ? 'png' : 'jpg'; }
      else if (o.resolveImage) { const r = await o.resolveImage(src); if (r) { bytes = r.bytes; type = r.type; } }
      if (!bytes || !type) return null; return type === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    } catch { return null; }
  };
  for (const b of htmlToBlocks(html, base)) {
    const CW = W - 2 * M;
    if (b.k === 'break') { if (y < H - M) newPage(); continue; }
    if (b.k === 'hr') { ensure(14); y -= 6; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: rgb(0.7, 0.7, 0.7) }); y -= 8; continue; }
    if (b.k === 'img') { const img = await embedImg(b.src); if (!img) continue; let w = b.w ?? img.width * 0.75, h = b.h ? b.h : (w / img.width) * img.height; if (b.w && !b.h) h = (b.w / img.width) * img.height; const s = Math.min(1, CW / w, (H - 2 * M) / h); w *= s; h *= s; ensure(h + 6); page.drawImage(img, { x: M + (CW - w) / 2, y: y - h, width: w, height: h }); y -= h + 8; continue; }
    if (b.k === 'table') {
      const ncol = Math.max(...b.rows.map(r => r.cells.length)), size = base * 0.9, pad = 4;
      const meas = (t: string, bold: boolean) => (bold ? f.bold : f.reg).widthOfTextAtSize([...t].map(ch => (isWinAnsi(ch) ? ch : 'a')).join(''), size);
      const minW = Array.from({ length: ncol }, (_, c) => Math.max(24, ...b.rows.flatMap(r => (r.cells[c] ?? []).flatMap(x => x.text.split(/\s+/).map(w => meas(w, r.head || x.b) + 2 * pad + 1)))));
      const want = Array.from({ length: ncol }, (_, c) => Math.max(minW[c], Math.min(240, Math.max(...b.rows.map(r => (r.cells[c] ?? []).reduce((s2, x) => s2 + meas(x.text, r.head || x.b), 0) + 2 * pad + 1)))));
      const tot = want.reduce((a, c) => a + c, 0), minTot = minW.reduce((a, c) => a + c, 0);
      // shrink toward the minimum (whole words) when the table is wider than the page
      const cw = tot <= CW ? want : minTot >= CW ? minW.map(w => (w / minTot) * CW) : want.map((w, c) => minW[c] + ((w - minW[c]) / (tot - minTot)) * (CW - minTot));
      for (const row of b.rows) {
        // measure row height by laying out into a scratch count of lines
        const linesOf = (runs: Run[], w: number) => { const ps = piecesOf(runs, size); let n = 1, lw = 0; for (const p of ps) { if (p.text === '\n') { n++; lw = 0; continue; } if (lw + p.width > w && lw > 0 && !p.space) { n++; lw = 0; } lw += p.width; } return n; };
        const rh = Math.max(...cw.map((w, c) => linesOf(row.cells[c] ?? [], w - 2 * pad))) * size * 1.3 + 2 * pad;
        ensure(rh); const top = y; let x = M;
        if (row.head) page.drawRectangle({ x: M, y: top - rh, width: cw.reduce((a, c) => a + c, 0), height: rh, color: rgb(0.93, 0.94, 0.96) });
        for (let c = 0; c < ncol; c++) { page.drawRectangle({ x, y: top - rh, width: cw[c], height: rh, borderColor: rgb(0.72, 0.72, 0.75), borderWidth: 0.5 }); y = top - pad; flowRuns((row.cells[c] ?? []).map(r => (row.head ? { ...r, b: true } : r)), size, x + pad, cw[c] - 2 * pad, 'left', 1.3); x += cw[c]; }
        y = top - rh;
      }
      y -= base * 0.6; continue;
    }
    // paragraph
    y -= b.gapBefore; const x0 = M + b.indent + (b.marker ? 14 : 0), width = CW - b.indent - (b.marker ? 14 : 0);
    if (b.marker) { ensure(b.size * 1.35); page.drawText(safe(f.reg, b.marker), { x: M + b.indent, y: y - b.size * 0.8, size: b.size, font: f.reg, color: rgb(0.25, 0.25, 0.25) }); }
    if (b.quote) { const startY = y; flowRuns(b.runs.map(r => ({ ...r, i: true })), b.size, x0 + 8, width - 8, b.align); page.drawLine({ start: { x: x0, y: startY }, end: { x: x0, y }, thickness: 2, color: rgb(0.8, 0.8, 0.85) }); }
    else if (b.pre) { const startY = y; flowRuns(b.runs, b.size, x0, width, 'left', 1.25); page.drawRectangle({ x: x0 - 4, y, width: width + 8, height: startY - y, borderColor: rgb(0.85, 0.85, 0.88), borderWidth: 0.5 }); }
    else flowRuns(b.runs, b.size, x0, width, b.align);
    y -= b.gapAfter;
  }
  if (o.pageNumbers && pages.length > 1) pages.forEach((p, i) => { const t = `${i + 1} / ${pages.length}`; p.drawText(t, { x: W / 2 - f.reg.widthOfTextAtSize(t, 8) / 2, y: M / 2, size: 8, font: f.reg, color: rgb(0.5, 0.5, 0.5) }); });
  return doc.save();
}

// ══ Readers that produce HTML ══════════════════════════════════════════════
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const CP1252: Record<number, string> = { 0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ' };
/** RTF → HTML (paragraphs, bold/italic/underline, Unicode and code-page characters, simple tables). */
export function rtfToHtml(rtf: string): string {
  if (!/^\s*\{\\rtf/.test(rtf)) throw new Error('This is not an RTF document.');
  const SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'footer', 'headerl', 'headerr', 'footerl', 'footerr', 'footnote', 'listtable', 'listoverridetable', 'rsidtbl', 'xmlnstbl', 'generator', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'object', 'fldinst', 'filetbl', 'revtbl', 'pgdsctbl']);
  type St = { b: boolean; i: boolean; u: boolean; skip: boolean; uc: number };
  const stack: St[] = []; let st: St = { b: false, i: false, u: false, skip: false, uc: 1 };
  let html = '', cell: string[] = [], row: string[][] = [], inTable = false, skipChars = 0, groupStart = false;
  let runs: { t: string; b: boolean; i: boolean; u: boolean }[] = [];
  const render = () => runs.map(r => `${r.b ? '<b>' : ''}${r.i ? '<i>' : ''}${r.u ? '<u>' : ''}${r.t}${r.u ? '</u>' : ''}${r.i ? '</i>' : ''}${r.b ? '</b>' : ''}`).join('');
  const emit = (t: string, raw = false) => { if (st.skip) return; if (skipChars > 0) { skipChars--; return; } const txt = raw ? t : esc(t), last = runs[runs.length - 1]; if (last && last.b === st.b && last.i === st.i && last.u === st.u) last.t += txt; else runs.push({ t: txt, b: st.b, i: st.i, u: st.u }); };
  const endPara = () => { const para = render(); runs = []; if (inTable) { cell.push(para); return; } html += para.trim() ? `<p>${para}</p>\n` : '<p>&nbsp;</p>\n'; };
  for (let i = 0; i < rtf.length; i++) {
    const c = rtf[i];
    if (c === '{') { stack.push(st); st = { ...st }; groupStart = true; continue; }
    if (c === '}') { st = stack.pop() ?? st; groupStart = false; continue; }
    if (c === '\\') {
      const n = rtf[i + 1];
      if (n === '\\' || n === '{' || n === '}') { emit(n); i++; groupStart = false; continue; }
      if (n === "'") { const code = parseInt(rtf.substr(i + 2, 2), 16); emit(CP1252[code] ?? String.fromCharCode(code)); i += 3; groupStart = false; continue; }
      if (n === '*') { st.skip = true; i++; continue; }
      if (n === '~') { emit(' '); i++; continue; } if (n === '-' || n === '_') { if (n === '_') emit('-'); i++; continue; }
      const m = rtf.slice(i + 1).match(/^([a-z]+)(-?\d+)? ?/i); if (!m) { i++; continue; }
      i += m[0].length; if (m[0].endsWith(' ')) { /* the delimiter space is part of the control word */ } const w = m[1], arg = m[2] !== undefined ? Number(m[2]) : undefined;
      if (groupStart && SKIP.has(w)) st.skip = true; groupStart = false;
      switch (w) {
        case 'par': case 'line': if (w === 'line') emit('<br>', true); else endPara(); break; case 'tab': emit('\t'); break;
        case 'b': st.b = arg !== 0; break; case 'i': st.i = arg !== 0; break; case 'ul': st.u = arg !== 0; break; case 'ulnone': st.u = false; break; case 'plain': st.b = st.i = st.u = false; break;
        case 'u': { const cp = arg! < 0 ? arg! + 65536 : arg!; emit(String.fromCharCode(cp)); skipChars = st.uc; break; } case 'uc': st.uc = arg ?? 1; break;
        case 'emdash': emit('—'); break; case 'endash': emit('–'); break; case 'bullet': emit('•'); break; case 'lquote': emit('‘'); break; case 'rquote': emit('’'); break; case 'ldblquote': emit('“'); break; case 'rdblquote': emit('”'); break;
        case 'trowd': inTable = true; row = []; cell = []; break; case 'cell': cell.push(render()); runs = []; row.push(cell); cell = []; break;
        case 'row': html += `<table><tr>${row.map(c2 => `<td>${c2.join('<br>')}</td>`).join('')}</tr></table>\n`; row = []; inTable = false; break;
        case 'page': endPara(); html += '<div style="page-break-before:always"></div>'; break;
        case 'bin': i += arg ?? 0; break;
      }
      continue;
    }
    groupStart = false;
    if (c === '\r' || c === '\n') continue;
    emit(c);
  }
  if (runs.length) endPara();
  return html.replace(/<\/table>\n<table>/g, '');
}
/** ODT / ODP (OpenDocument text or presentation) → HTML, with bold/italic from automatic styles, lists, tables and images. */
export async function odfToHtml(bytes: Uint8Array): Promise<{ html: string; images: Map<string, Uint8Array> }> {
  const z = await openZip(bytes), xml = await z.text('content.xml'), doc = new DOMParser().parseFromString(xml, 'application/xml');
  const NS_TEXT = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0', NS_STYLE = 'urn:oasis:names:tc:opendocument:xmlns:style:1.0', NS_FO = 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0', NS_XL = 'http://www.w3.org/1999/xlink';
  const bold = new Set<string>(), ital = new Set<string>();
  for (const s of Array.from(doc.getElementsByTagNameNS(NS_STYLE, 'style'))) { const tp = s.getElementsByTagNameNS(NS_STYLE, 'text-properties')[0]; const name = s.getAttributeNS(NS_STYLE, 'name') ?? ''; if (tp?.getAttributeNS(NS_FO, 'font-weight') === 'bold') bold.add(name); if (tp?.getAttributeNS(NS_FO, 'font-style') === 'italic') ital.add(name); }
  const images = new Map<string, Uint8Array>();
  const inline = async (el: Element): Promise<string> => {
    let out = '';
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3) { out += esc(n.textContent ?? ''); continue; } if (n.nodeType !== 1) continue; const c = n as Element, ln = c.localName;
      if (ln === 's') out += ' '.repeat(Number(c.getAttributeNS(NS_TEXT, 'c') ?? 1)); else if (ln === 'tab') out += '\t'; else if (ln === 'line-break') out += '<br>';
      else if (ln === 'span' || ln === 'a') { const sn = c.getAttributeNS(NS_TEXT, 'style-name') ?? ''; let t = await inline(c); if (bold.has(sn)) t = `<b>${t}</b>`; if (ital.has(sn)) t = `<i>${t}</i>`; out += ln === 'a' ? `<a href="${esc(c.getAttributeNS(NS_XL, 'href') ?? '')}">${t}</a>` : t; }
      else if (ln === 'frame') { const im = c.getElementsByTagNameNS('*', 'image')[0]; const href = im?.getAttributeNS(NS_XL, 'href'); if (href && z.has(href)) { images.set(href, await z.bytes(href)); out += `<img src="${esc(href)}">`; } else out += await inline(c); }
      else if (ln === 'note' || ln === 'annotation') continue;
      else out += await inline(c);
    }
    return out;
  };
  const block = async (el: Element): Promise<string> => {
    let out = '';
    for (const c of Array.from(el.children)) {
      const ln = c.localName;
      if (ln === 'h') { const lv = Math.min(6, Number(c.getAttributeNS(NS_TEXT, 'outline-level') ?? 1)); out += `<h${lv}>${await inline(c)}</h${lv}>`; }
      else if (ln === 'p') { const sn = c.getAttributeNS(NS_TEXT, 'style-name') ?? ''; let t = await inline(c); if (bold.has(sn)) t = `<b>${t}</b>`; if (ital.has(sn)) t = `<i>${t}</i>`; out += /^\s*<img[^>]*>\s*$/.test(t) ? t : `<p>${t || '&nbsp;'}</p>`; }
      else if (ln === 'list') { out += '<ul>'; for (const li of Array.from(c.children).filter(x => x.localName === 'list-item')) out += `<li>${(await block(li)).replace(/^<p>|<\/p>$/g, '')}</li>`; out += '</ul>'; }
      else if (ln === 'table') { out += '<table>'; for (const tr of Array.from(c.getElementsByTagNameNS('*', 'table-row'))) { out += '<tr>'; for (const td of Array.from(tr.children).filter(x => x.localName === 'table-cell')) out += `<td>${(await block(td)).replace(/<\/?p>/g, ' ').trim()}</td>`; out += '</tr>'; } out += '</table>'; }
      else if (ln === 'page') { out += `<div style="page-break-before:always"></div><h2>${esc(c.getAttributeNS('urn:oasis:names:tc:opendocument:xmlns:drawing:1.0', 'name') ?? '')}</h2>${await block(c)}`; }
      else if (ln === 'frame' || ln === 'custom-shape' || ln === 'text-box' || ln === 'section' || ln === 'g') out += await block(c);
      else if (ln === 'image') { const href = c.getAttributeNS(NS_XL, 'href'); if (href && z.has(href)) { images.set(href, await z.bytes(href)); out += `<img src="${esc(href)}">`; } }
    }
    return out;
  };
  const body = doc.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0', 'body')[0]; if (!body) throw new Error('No document body found.');
  return { html: await block(body.firstElementChild ?? body), images };
}
/** EPUB → HTML in reading order, with images resolved from the container. */
export async function epubToHtml(bytes: Uint8Array): Promise<{ html: string; images: Map<string, Uint8Array>; title: string }> {
  const z = await openZip(bytes), container = new DOMParser().parseFromString(await z.text('META-INF/container.xml'), 'application/xml');
  const opfPath = container.getElementsByTagName('rootfile')[0]?.getAttribute('full-path'); if (!opfPath) throw new Error('This EPUB has no package file.');
  const dir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '', opf = new DOMParser().parseFromString(await z.text(opfPath), 'application/xml');
  const manifest = new Map(Array.from(opf.getElementsByTagName('item')).map(it => [it.getAttribute('id')!, { href: it.getAttribute('href')!, type: it.getAttribute('media-type') ?? '' }]));
  const title = opf.getElementsByTagName('dc:title')[0]?.textContent ?? opf.getElementsByTagNameNS('*', 'title')[0]?.textContent ?? 'Book';
  const norm = (base: string, rel: string) => { const parts = (base + rel).split('/'), out: string[] = []; for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); } return decodeURIComponent(out.join('/')); };
  const images = new Map<string, Uint8Array>(); let html = '';
  for (const ref of Array.from(opf.getElementsByTagName('itemref'))) {
    const item = manifest.get(ref.getAttribute('idref') ?? ''); if (!item || !/html/.test(item.type)) continue;
    const path = norm(dir, item.href), fileDir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
    const page = new DOMParser().parseFromString(await z.text(path), 'text/html');
    for (const im of Array.from(page.querySelectorAll('img, image'))) { const src = im.getAttribute('src') ?? im.getAttribute('xlink:href') ?? im.getAttribute('href'); if (!src) continue; const p = norm(fileDir, src); if (z.has(p)) { images.set(p, await z.bytes(p)); const n = page.createElement('img'); n.setAttribute('src', p); im.replaceWith(n); } }
    html += `<div style="page-break-before:always"></div>${page.body?.innerHTML ?? ''}`;
  }
  if (!html) throw new Error('The EPUB has no readable chapters.');
  return { html: `<h1>${esc(title)}</h1>${html}`, images, title };
}
/** PPTX → HTML: one section per slide with its title, text and pictures. */
export async function pptxToHtml(bytes: Uint8Array): Promise<{ html: string; images: Map<string, Uint8Array> }> {
  const z = await openZip(bytes), slides = z.entries.map(e => e.name).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (!slides.length) throw new Error('No slides found in this file.');
  const images = new Map<string, Uint8Array>(); let html = '';
  for (const [si, s] of slides.entries()) {
    const x = new DOMParser().parseFromString(await z.text(s), 'application/xml'), relsName = s.replace('slides/', 'slides/_rels/') + '.rels';
    const rels = z.has(relsName) ? new Map(Array.from(new DOMParser().parseFromString(await z.text(relsName), 'application/xml').getElementsByTagName('Relationship')).map(r => [r.getAttribute('Id')!, r.getAttribute('Target')!])) : new Map<string, string>();
    let part = si ? '<div style="page-break-before:always"></div>' : '';
    for (const sp of Array.from(x.getElementsByTagNameNS('*', 'sp'))) {
      const isTitle = !!Array.from(sp.getElementsByTagNameNS('*', 'ph')).find(p => /title/i.test(p.getAttribute('type') ?? ''));
      const paras = Array.from(sp.getElementsByTagNameNS('*', 'p')).map(p => Array.from(p.getElementsByTagNameNS('*', 'r')).map(r => { const t = esc(r.getElementsByTagNameNS('*', 't')[0]?.textContent ?? ''), pr = r.getElementsByTagNameNS('*', 'rPr')[0]; return pr?.getAttribute('b') === '1' ? `<b>${t}</b>` : pr?.getAttribute('i') === '1' ? `<i>${t}</i>` : t; }).join('')).filter(t => t.trim());
      if (!paras.length) continue; part += isTitle ? `<h2>${paras.join(' ')}</h2>` : paras.length > 1 ? `<ul>${paras.map(p => `<li>${p}</li>`).join('')}</ul>` : `<p>${paras[0]}</p>`;
    }
    for (const pic of Array.from(x.getElementsByTagNameNS('*', 'blip'))) { const rid = pic.getAttribute('r:embed') ?? pic.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed'); const target = rid && rels.get(rid); if (!target) continue; const p = target.startsWith('../') ? 'ppt/' + target.slice(3) : 'ppt/slides/' + target; if (z.has(p) && /\.(png|jpe?g)$/i.test(p)) { images.set(p, await z.bytes(p)); part += `<img src="${esc(p)}">`; } }
    html += part || `${part}<p>(slide ${si + 1} has no text)</p>`;
  }
  return { html, images };
}

// ══ PDF/A ══════════════════════════════════════════════════════════════════
// sRGB v2 ICC profile (456 bytes) from Clinton Ingram's Compact ICC Profiles — CC0 1.0 (public domain).
const SRGB_ICC_B64 = 'AAAByGxjbXMCEAAAbW50clJHQiBYWVogB+IAAwAUAAkADgAdYWNzcE1TRlQAAAAAc2F3c2N0cmwAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1oYW5knZEAPUCAsD1AdCyBnqUijgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJZGVzYwAAAPAAAABfY3BydAAAAQwAAAAMd3RwdAAAARgAAAAUclhZWgAAASwAAAAUZ1hZWgAAAUAAAAAUYlhZWgAAAVQAAAAUclRSQwAAAWgAAABgZ1RSQwAAAWgAAABgYlRSQwAAAWgAAABgZGVzYwAAAAAAAAAFdVJHQgAAAAAAAAAAAAAAAHRleHQAAAAAQ0MwAFhZWiAAAAAAAADzVAABAAAAARbJWFlaIAAAAAAAAG+gAAA48gAAA49YWVogAAAAAAAAYpYAALeJAAAY2lhZWiAAAAAAAAAkoAAAD4UAALbEY3VydgAAAAAAAAAqAAAAfAD4AZwCdQODBMkGTggSChgMYg70Ec8U9hhqHC4gQySsKWoufjPrObM/1kZXTTZUdlwXZB1shnVWfo2ILJI2nKunjLLbvpnKx9dl5Hfx+f//';
export const srgbIcc = () => Uint8Array.from(atob(SRGB_ICC_B64), c => c.charCodeAt(0));
export interface PdfaReport { ok: boolean; claims: string; issues: string[]; notes: string[]; fontsMissing: string[] }
function fontsWithoutFiles(doc: PDFDocument): string[] {
  const missing = new Set<string>(); const ctx = doc.context;
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || obj.get(PDFName.of('Type')) !== PDFName.of('Font')) continue;
    const sub = obj.get(PDFName.of('Subtype')); if (sub === PDFName.of('Type0') || sub === PDFName.of('Type3')) continue;
    const fd = obj.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict); const name = String(obj.get(PDFName.of('BaseFont')) ?? '?').replace(/^\//, '');
    if (!fd || !(fd.has(PDFName.of('FontFile')) || fd.has(PDFName.of('FontFile2')) || fd.has(PDFName.of('FontFile3')))) missing.add(name);
  }
  return [...missing];
}
export async function checkPdfa(bytes: Uint8Array): Promise<PdfaReport> {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 1024)), issues: string[] = [], notes: string[] = [];
  if (/\/Encrypt/.test(new TextDecoder('latin1').decode(bytes.slice(-4096)))) issues.push('The file is encrypted (PDF/A forbids encryption).');
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const cat = doc.catalog, metaObj = cat.lookup(PDFName.of('Metadata')), meta = metaObj instanceof PDFRawStream ? metaObj : undefined; let claims = 'none';
  if (meta) { let raw: Uint8Array; try { raw = decodePDFRawStream(meta).decode(); } catch { raw = meta.getContents(); } const x = new TextDecoder().decode(raw); const part = x.match(/pdfaid:part(?:>|="?)\s*(\d)/)?.[1], conf = x.match(/pdfaid:conformance(?:>|="?)\s*([ABUabu])/)?.[1]; if (part) claims = `PDF/A-${part}${(conf ?? '').toLowerCase()}`; else issues.push('XMP metadata has no PDF/A identification (pdfaid).'); }
  else issues.push('No XMP metadata stream.');
  const oi = cat.lookupMaybe(PDFName.of('OutputIntents'), PDFArray); if (!oi || !oi.size()) issues.push('No output intent (colour profile).');
  const fm = fontsWithoutFiles(doc); if (fm.length) issues.push(`Fonts not embedded: ${fm.slice(0, 8).join(', ')}${fm.length > 8 ? '…' : ''}.`);
  const names = cat.lookupMaybe(PDFName.of('Names'), PDFDict); if (names?.has(PDFName.of('JavaScript')) || /\/JavaScript|\/JS\s*[(<]/.test(new TextDecoder('latin1').decode(bytes))) issues.push('Contains JavaScript (not allowed).');
  if (names?.has(PDFName.of('EmbeddedFiles'))) notes.push('Has attachments — PDF/A-2 only allows PDF/A attachments; PDF/A-3 allows any.');
  if (!/%PDF-1\.[4-7]|%PDF-2/.test(head)) notes.push('Unusual PDF version header.');
  notes.push('This is a quick structural check, not a full validation. Use veraPDF for a certified result.');
  return { ok: !issues.length && claims !== 'none', claims, issues, notes, fontsMissing: fm };
}
const xmpDate = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
/** Best-effort PDF/A-2b: XMP identification, sRGB output intent, document ID, no JavaScript or encryption. */
export async function toPdfa(bytes: Uint8Array, o: { title?: string; part?: 1 | 2 | 3 } = {}): Promise<{ bytes: Uint8Array; warnings: string[] }> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false }), part = o.part ?? 2, warnings: string[] = [], now = new Date(), title = o.title || doc.getTitle() || 'Document';
  doc.setTitle(title); doc.setProducer('ConvertFlow'); doc.setModificationDate(now); if (!doc.getCreationDate()) doc.setCreationDate(now);
  const cat = doc.catalog;
  for (const k of ['OpenAction', 'AA']) { const v = cat.get(PDFName.of(k)); if (v && k === 'AA') { cat.delete(PDFName.of(k)); warnings.push('Removed document actions.'); } else if (v && /JavaScript/.test(String(doc.context.lookup(v) ?? ''))) { cat.delete(PDFName.of(k)); warnings.push('Removed an opening JavaScript action.'); } }
  const names = cat.lookupMaybe(PDFName.of('Names'), PDFDict); if (names?.has(PDFName.of('JavaScript'))) { names.delete(PDFName.of('JavaScript')); warnings.push('Removed document JavaScript.'); }
  const icc = doc.context.flateStream(srgbIcc(), { N: 3 }), iccRef = doc.context.register(icc);
  const intent = doc.context.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: PDFString.of('sRGB IEC61966-2.1'), Info: PDFString.of('sRGB IEC61966-2.1'), DestOutputProfile: iccRef });
  cat.set(PDFName.of('OutputIntents'), doc.context.obj([doc.context.register(intent)]));
  const xmp = `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
<pdfaid:part>${part}</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance>
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title>
<dc:format>application/pdf</dc:format><xmp:CreateDate>${xmpDate(doc.getCreationDate() ?? now)}</xmp:CreateDate><xmp:ModifyDate>${xmpDate(now)}</xmp:ModifyDate><xmp:MetadataDate>${xmpDate(now)}</xmp:MetadataDate><xmp:CreatorTool>ConvertFlow</xmp:CreatorTool><pdf:Producer>ConvertFlow</pdf:Producer>
</rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;
  const ms = doc.context.stream(Uint8Array.from(new TextEncoder().encode(xmp)), { Type: 'Metadata', Subtype: 'XML' }); cat.set(PDFName.of('Metadata'), doc.context.register(ms));
  const id = crypto.getRandomValues(new Uint8Array(16)), idHex = PDFHexString.of([...id].map(b => b.toString(16).padStart(2, '0')).join(''));
  doc.context.trailerInfo.ID = doc.context.obj([idHex, idHex]);
  const fm = fontsWithoutFiles(doc); if (fm.length) warnings.push(`These fonts are not embedded, so the file cannot fully meet PDF/A: ${fm.slice(0, 6).join(', ')}${fm.length > 6 ? '…' : ''}. Use “Rasterise pages” for a guaranteed-compliant (image-only) result.`);
  return { bytes: await doc.save({ useObjectStreams: part !== 1 }), warnings };
}

// ══ Repair ═════════════════════════════════════════════════════════════════
/** Rebuild a damaged PDF: tolerant parse + rewrite (fresh cross-reference table). Returns null if pdf-lib cannot parse it. */
export async function rebuildPdf(bytes: Uint8Array): Promise<{ bytes: Uint8Array; pages: number } | null> {
  let start = 0; const s = new TextDecoder('latin1').decode(bytes.slice(0, 2048)); const at = s.indexOf('%PDF-'); if (at > 0) start = at; // strip junk before the header
  try { const doc = await PDFDocument.load(bytes.subarray(start), { ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false }); const out = await PDFDocument.create(); const pages = await out.copyPages(doc, doc.getPageIndices()); pages.forEach(p => out.addPage(p)); const t = doc.getTitle(); if (t) out.setTitle(t); return { bytes: await out.save(), pages: pages.length }; }
  catch { return null; }
}

// ══ PDF text → DOCX ════════════════════════════════════════════════════════
/** Build a .docx from Markdown-ish lines (headings, bullets, numbered items, paragraphs, page breaks). */
export async function markdownToDocx(md: string, title: string, pageImages?: { bytes: Uint8Array; w: number; h: number }[]): Promise<Blob> {
  const D = await import('docx');
  const children: InstanceType<typeof D.Paragraph>[] = [];
  if (pageImages?.length) {
    pageImages.forEach((p, i) => { const maxW = 600, s = Math.min(1, maxW / p.w); children.push(new D.Paragraph({ children: [new D.ImageRun({ type: 'png', data: p.bytes, transformation: { width: Math.round(p.w * s), height: Math.round(p.h * s) } })], pageBreakBefore: i > 0 })); });
  } else {
    const inline = (t: string) => { const runs: InstanceType<typeof D.TextRun>[] = []; for (const part of t.split(/(\*\*[^*]+\*\*)/)) { if (!part) continue; const b = /^\*\*.*\*\*$/.test(part); runs.push(new D.TextRun({ text: b ? part.slice(2, -2) : part, bold: b })); } return runs; };
    let breakNext = false;
    for (const raw of md.split('\n')) {
      const l = raw.trimEnd(); if (!l.trim()) continue; if (/^---\s*$/.test(l)) { breakNext = true; continue; }
      const h = l.match(/^(#{1,6})\s+(.*)$/), li = l.match(/^\s*[-*]\s+(.*)$/), num = l.match(/^\s*(\d+)\.\s+(.*)$/);
      const opts = { pageBreakBefore: breakNext }; breakNext = false;
      if (h) children.push(new D.Paragraph({ ...opts, heading: [D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3, D.HeadingLevel.HEADING_4, D.HeadingLevel.HEADING_5, D.HeadingLevel.HEADING_6][h[1].length - 1], children: inline(h[2]) }));
      else if (li) children.push(new D.Paragraph({ ...opts, bullet: { level: 0 }, children: inline(li[1]) }));
      else if (num) children.push(new D.Paragraph({ ...opts, numbering: { reference: 'num', level: 0 }, children: inline(num[2]) }));
      else children.push(new D.Paragraph({ ...opts, children: inline(l), spacing: { after: 120 } }));
    }
  }
  const docx = new D.Document({ title, creator: 'ConvertFlow', numbering: { config: [{ reference: 'num', levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text: '%1.', alignment: D.AlignmentType.START }] }] }, sections: [{ properties: pageImages?.length ? { page: { margin: { top: 360, bottom: 360, left: 360, right: 360 } } } : {}, children }] });
  return D.Packer.toBlob(docx);
}
export { PDFNumber };
