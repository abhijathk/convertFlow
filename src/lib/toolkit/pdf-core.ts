import { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, PDFRef, StandardFonts, rgb, degrees, decodePDFRawStream, type PDFPage } from 'pdf-lib';
import { ToolError, readBytes } from './define';

export { PDFDocument, StandardFonts, rgb, degrees };
export type { PDFPage };

export async function loadPdf(f: Blob): Promise<PDFDocument> {
  const bytes = await readBytes(f);
  if (bytes.length < 8 || String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') throw new ToolError('That does not look like a PDF file.');
  try { return await PDFDocument.load(bytes, { updateMetadata: false }); }
  catch (e) {
    if (/encrypted/i.test((e as Error).message)) throw new ToolError('This PDF is password-protected. Remove the password first with PDF Unlock.');
    throw new ToolError('This PDF could not be read — it may be damaged. ' + (e as Error).message.slice(0, 100));
  }
}
export const pdfBlob = (b: Uint8Array) => new Blob([b as BlobPart], { type: 'application/pdf' });
export const baseName = (n: string) => n.replace(/\.[^.]+$/, '');

/** "1-3, 5, 8-" → zero-based page indexes, validated against total. */
export function parseRanges(spec: string, total: number, keepOrder = true): number[] {
  const out: number[] = [];
  for (const part of spec.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d*)(?:-(\d*))?$/);
    if (!m || (!m[1] && !m[2])) throw new ToolError(`"${part}" is not a page or range. Use e.g. 1-3, 5, 8-`);
    const a = m[1] ? +m[1] : 1, hasDash = part.includes('-'), b = hasDash ? (m[2] ? +m[2] : total) : a;
    if (a < 1 || b < 1 || a > total || b > total) throw new ToolError(`Page ${a > total || a < 1 ? a : b} is outside this PDF (1–${total}).`);
    if (a <= b) for (let i = a; i <= b; i++) out.push(i - 1); else for (let i = a; i >= b; i--) out.push(i - 1);
  }
  return keepOrder ? out : [...new Set(out)].sort((x, y) => x - y);
}

export async function copyPages(src: PDFDocument, idx: number[]): Promise<PDFDocument> {
  const out = await PDFDocument.create();
  for (const p of await out.copyPages(src, idx)) out.addPage(p);
  return out;
}

export const PAGE_SIZES: Record<string, [number, number]> = { A3: [841.89, 1190.55], A4: [595.28, 841.89], A5: [419.53, 595.28], Letter: [612, 792], Legal: [612, 1008], Tabloid: [792, 1224] };
export const mm = (v: number) => (v * 72) / 25.4;

export function hexColor(h: string): ReturnType<typeof rgb> {
  const m = h.trim().replace('#', '').match(/^([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) throw new ToolError(`"${h}" is not a hex colour like #888888.`);
  const s = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
  return rgb(parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255);
}

/** Replace {n} {total} {date} {file} tokens. */
export const fillTokens = (t: string, n: number, total: number, file: string) =>
  t.replace(/\{n\}/g, String(n)).replace(/\{total\}/g, String(total)).replace(/\{date\}/g, new Date().toISOString().slice(0, 10)).replace(/\{file\}/g, file);

/** Win-ANSI safe text for the standard fonts (they can't draw other glyphs). */
export function winAnsi(s: string): string {
  return s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/ /g, ' ').replace(/[^\x09\x0a\x20-\x7e\xa0-\xff]/g, '?');
}

export function placeText(page: PDFPage, text: string, font: import('pdf-lib').PDFFont, size: number, pos: string, margin = 28, color = rgb(0.2, 0.2, 0.2)) {
  const { width, height } = page.getSize(), w = font.widthOfTextAtSize(text, size);
  const [v, h] = pos.split('-');
  const x = h === 'left' ? margin : h === 'right' ? width - margin - w : (width - w) / 2;
  const y = v === 'top' ? height - margin - size * 0.8 : margin;
  page.drawText(text, { x, y, size, font, color });
}

// ── text layout for Text/Markdown/HTML → PDF ─────────────────────────────
export interface Block { text: string; kind: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'code' | 'quote' | 'hr' | 'blank' }
export async function layoutPdf(blocks: Block[], o: { size: string; fontSize: number; margin: number; title?: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  if (o.title) doc.setTitle(o.title);
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), mono = await doc.embedFont(StandardFonts.Courier), ital = await doc.embedFont(StandardFonts.HelveticaOblique);
  const [W, H] = PAGE_SIZES[o.size] ?? PAGE_SIZES.A4, m = mm(o.margin), maxW = W - 2 * m;
  let page = doc.addPage([W, H]), y = H - m;
  const need = (h: number) => { if (y - h < m) { page = doc.addPage([W, H]); y = H - m; } };
  const wrap = (t: string, f: import('pdf-lib').PDFFont, s: number, w: number) => {
    const out: string[] = [];
    for (const para of winAnsi(t).split('\n')) {
      let line = '';
      for (const word of para.split(/(\s+)/)) {
        if (f.widthOfTextAtSize(line + word, s) <= w || !line.trim()) line += word;
        else { out.push(line.trimEnd()); line = word.trimStart(); }
        while (f.widthOfTextAtSize(line, s) > w && line.length > 1) { let k = line.length - 1; while (k > 1 && f.widthOfTextAtSize(line.slice(0, k), s) > w) k--; out.push(line.slice(0, k)); line = line.slice(k); }
      }
      out.push(line.trimEnd());
    }
    return out;
  };
  const st: Record<Block['kind'], { f: import('pdf-lib').PDFFont; s: number; indent: number; gap: number }> = {
    h1: { f: bold, s: o.fontSize * 1.9, indent: 0, gap: 10 }, h2: { f: bold, s: o.fontSize * 1.5, indent: 0, gap: 8 }, h3: { f: bold, s: o.fontSize * 1.2, indent: 0, gap: 6 },
    p: { f: reg, s: o.fontSize, indent: 0, gap: 6 }, li: { f: reg, s: o.fontSize, indent: 16, gap: 2 }, code: { f: mono, s: o.fontSize * 0.9, indent: 8, gap: 6 }, quote: { f: ital, s: o.fontSize, indent: 14, gap: 6 }, hr: { f: reg, s: o.fontSize, indent: 0, gap: 8 }, blank: { f: reg, s: o.fontSize, indent: 0, gap: 0 },
  };
  for (const b of blocks) {
    const c = st[b.kind];
    if (b.kind === 'blank') { y -= c.s * 0.8; continue; }
    if (b.kind === 'hr') { need(c.gap * 2); page.drawLine({ start: { x: m, y: y - 4 }, end: { x: W - m, y: y - 4 }, thickness: 0.7, color: rgb(0.6, 0.6, 0.6) }); y -= c.gap * 2; continue; }
    const lines = wrap((b.kind === 'li' ? '• ' : '') + b.text, c.f, c.s, maxW - c.indent), lh = c.s * 1.35;
    if (b.kind.startsWith('h')) need(lh * 2 + c.gap);
    if (b.kind === 'quote') page.drawRectangle({ x: m + 2, y: y - lines.length * lh + c.s * 0.3, width: 2, height: lines.length * lh, color: rgb(0.7, 0.7, 0.7) });
    for (const l of lines) { need(lh); y -= lh; page.drawText(l, { x: m + c.indent, y: y + c.s * 0.25, size: c.s, font: c.f, color: rgb(0.1, 0.1, 0.1) }); }
    y -= c.gap;
  }
  return doc.save();
}

export function textToBlocks(t: string): Block[] { return t.replace(/\r\n?/g, '\n').split('\n').map(l => ({ text: l.replace(/\t/g, '    '), kind: l.trim() ? 'p' : 'blank' } as Block)); }
export function markdownToBlocks(md: string): Block[] {
  const out: Block[] = []; let fence = false;
  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^```/.test(raw)) { fence = !fence; continue; }
    if (fence) { out.push({ text: raw, kind: 'code' }); continue; }
    const strip = (s: string) => s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/(\*|_)(.*?)\1/g, '$2').replace(/`([^`]+)`/g, '$1').replace(/~~(.*?)~~/g, '$1');
    const h = raw.match(/^(#{1,6})\s+(.*)$/);
    if (h) out.push({ text: strip(h[2]), kind: h[1].length === 1 ? 'h1' : h[1].length === 2 ? 'h2' : 'h3' });
    else if (/^\s*([-*+]|\d+\.)\s+/.test(raw)) out.push({ text: strip(raw.replace(/^\s*([-*+]|\d+\.)\s+/, '')), kind: 'li' });
    else if (/^>\s?/.test(raw)) out.push({ text: strip(raw.replace(/^>\s?/, '')), kind: 'quote' });
    else if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(raw)) out.push({ text: '', kind: 'hr' });
    else if (!raw.trim()) out.push({ text: '', kind: 'blank' });
    else out.push({ text: strip(raw), kind: 'p' });
  }
  return out;
}

// ── pdf.js text extraction (lazy, legacy build works everywhere) ─────────
export async function extractText(f: Blob, onPage?: (n: number, total: number) => void): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  try { if (typeof window !== 'undefined' && !pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href; } catch { /* node */ }
  const doc = await pdfjs.getDocument({ data: await readBytes(f), isEvalSupported: false, useSystemFonts: true }).promise.catch((e: Error) => { throw new ToolError(/password/i.test(e.message) ? 'This PDF is password-protected.' : 'Could not read this PDF: ' + e.message.slice(0, 100)); });
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    let line = '', lastY: number | null = null; const rows: string[] = [];
    for (const it of tc.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
      const y = it.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > 2) { rows.push(line); line = ''; }
      line += (line && !line.endsWith(' ') && !it.str.startsWith(' ') && it.str ? ' ' : '') + it.str; lastY = y;
      if (it.hasEOL) { rows.push(line); line = ''; lastY = null; }
    }
    if (line) rows.push(line);
    pages.push(rows.join('\n').replace(/[ \t]+/g, ' ').trim()); onPage?.(i, doc.numPages);
  }
  await doc.loadingTask.destroy();
  return pages;
}

export function pdfStructure(doc: PDFDocument) {
  const ctx = doc.context;
  const lookup = (o: unknown) => (o instanceof PDFRef ? ctx.lookup(o) : o);
  const res = (p: PDFPage) => lookup(p.node.get(PDFName.of('Resources'))) as PDFDict | undefined;
  const names = (p: PDFPage, key: string): string[] => { const d = lookup(res(p)?.get(PDFName.of(key))); return d instanceof PDFDict ? d.keys().map(k => k.decodeText()) : []; };
  return { ctx, lookup, res, names };
}
export { PDFDict, PDFName, PDFArray, PDFRawStream, PDFRef, decodePDFRawStream };

// Typed accessors for walking raw PDF objects.
export const asDict = (o: unknown): PDFDict | undefined => (o instanceof PDFDict ? o : undefined);
export const asArray = (o: unknown): PDFArray | undefined => (o instanceof PDFArray ? o : undefined);
export const nameOf = (o: unknown): string | undefined => (o instanceof PDFName ? o.decodeText() : undefined);
export const strOf = (o: unknown): string | undefined => (o && typeof (o as { decodeText?: unknown }).decodeText === 'function' ? (o as { decodeText: () => string }).decodeText() : undefined);

// ── pdf.js helpers: positioned text, page rendering, embedded images ─────
async function openPdfjs(f: Blob) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  try { if (typeof window !== 'undefined' && !pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href; } catch { /* node */ }
  const doc = await pdfjs.getDocument({ data: await readBytes(f), isEvalSupported: false, useSystemFonts: true }).promise.catch((e: Error) => { throw new ToolError(/password/i.test(e.message) ? 'This PDF is password-protected — remove the password first.' : 'Could not read this PDF: ' + e.message.slice(0, 100)); });
  return { pdfjs, doc };
}
/** Text fragments with positions for every page (used for Markdown and table detection). */
export async function extractItems(f: Blob): Promise<import('./pdf-convert').TextItem[][]> {
  const { doc } = await openPdfjs(f), pages: import('./pdf-convert').TextItem[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    pages.push((tc.items as { str: string; transform: number[]; width: number; height: number }[]).filter(t => typeof t.str === 'string').map(t => ({ str: t.str, x: t.transform[4], y: t.transform[5], w: t.width, size: Math.abs(t.transform[3]) || t.height || 10 })));
  }
  await doc.loadingTask.destroy(); return pages;
}
/** Render selected pages (1-based) to canvases at `scale` (1 = 72 dpi). */
export async function renderPages(f: Blob, pick: (total: number) => number[], scale: number, each: (canvas: HTMLCanvasElement, page: number, total: number) => Promise<void>): Promise<number> {
  const { doc } = await openPdfjs(f), idx = pick(doc.numPages); let n = 0;
  for (const p of idx) {
    const page = await doc.getPage(p), vp = page.getViewport({ scale }); if (vp.width * vp.height > 120e6) throw new ToolError('That resolution is too large for this page — lower the DPI.');
    const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    await page.render({ canvasContext: cv.getContext('2d')!, viewport: vp, background: 'rgb(255,255,255)' } as never).promise; await each(cv, p, doc.numPages); page.cleanup(); n++;
  }
  await doc.loadingTask.destroy(); return n;
}
/** Images embedded in the PDF (decoded to canvases), de-duplicated by object id. */
export async function embeddedImages(f: Blob, minSize: number, each: (canvas: HTMLCanvasElement, page: number, index: number) => Promise<void>): Promise<number> {
  const { pdfjs, doc } = await openPdfjs(f), seen = new Set<string>(); let n = 0; const OPS = pdfjs.OPS;
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p), ops = await page.getOperatorList();
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i]; if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject) continue;
      const a = ops.argsArray[i]; let obj: { width: number; height: number; data?: Uint8ClampedArray; kind?: number; bitmap?: ImageBitmap } | null = null;
      if (fn === OPS.paintInlineImageXObject) obj = a[0]; else { const id = String(a[0]); if (seen.has(id)) continue; seen.add(id); obj = await new Promise(res => { const t = setTimeout(() => res(null), 4000); try { (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, (o: never) => { clearTimeout(t); res(o); }); } catch { clearTimeout(t); res(null); } }); }
      if (!obj || obj.width < minSize || obj.height < minSize) continue;
      const cv = document.createElement('canvas'); cv.width = obj.width; cv.height = obj.height; const ctx = cv.getContext('2d')!;
      if (obj.bitmap) ctx.drawImage(obj.bitmap, 0, 0);
      else if (obj.data) { const px = obj.width * obj.height, d = ctx.createImageData(obj.width, obj.height), src = obj.data; if (obj.kind === 3 || src.length === px * 4) d.data.set(src.subarray(0, px * 4)); else if (obj.kind === 2 || src.length === px * 3) for (let k = 0, j = 0; k < px; k++, j += 3) { d.data[k * 4] = src[j]; d.data[k * 4 + 1] = src[j + 1]; d.data[k * 4 + 2] = src[j + 2]; d.data[k * 4 + 3] = 255; } else { const rowBytes = Math.ceil(obj.width / 8); for (let y = 0; y < obj.height; y++) for (let x = 0; x < obj.width; x++) { const v = (src[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0, k = (y * obj.width + x) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255; } } ctx.putImageData(d, 0, 0); }
      else continue;
      await each(cv, p, ++n);
    }
    page.cleanup();
  }
  await doc.loadingTask.destroy(); return n;
}
