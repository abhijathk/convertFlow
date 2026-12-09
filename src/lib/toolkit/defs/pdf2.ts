// PDF ⇄ image tools and more converters (Markdown, tables, Excel, Word, PowerPoint).
import { sel, num, txt, chk, ToolError, readBytes } from '../define';
import type { ToolDef } from '../types';
import * as P from '../pdf-core';
import { combine, member } from '../combine';
import { fileTool } from './security';
import { human } from '../files-core';
import { pagesToMarkdown, pageTables, toCsv, buildXlsx, docxXmlToBlocks, pptxSlidesText } from '../pdf-convert';
import { sniffImage } from '../image-core';

const PDF = 'pdf' as const;
const pt = (id: string, name: string, icon: string, description: string, runFiles: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}) => fileTool(id, name, icon, description, runFiles, { accept: '.pdf,application/pdf', ...extra }, PDF);
const P0 = { category: PDF, audience: 'consumer' as const, accept: '.pdf,application/pdf' };
const cvBlob = (cv: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new ToolError(`Your browser cannot save ${type} images.`))), type, q));
const imgTag = (b: Blob) => new Promise<string>(res => { const r = new FileReader(); r.onload = () => res(`<img alt="Preview" style="max-width:100%;max-height:340px;border:1px solid rgba(128,128,128,.3);border-radius:4px;background:#fff" src="${r.result}">`); r.readAsDataURL(b); });
const FMT = [sel('fmt', 'Image format', [['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']]), num('quality', 'Quality (JPEG / WebP)', 90, 1, 100)];

// ── PDF pages → images ───────────────────────────────────────────────────
const pagesToImages = pt('x', 'x', 'image', 'x', async (files, o) => {
  const f = files[0], out: { name: string; blob: Blob }[] = [], fmt = String(o.fmt), ext = fmt === 'jpeg' ? 'jpg' : fmt, scale = Math.max(0.2, Number(o.dpi) / 72);
  const pick = (total: number) => String(o.pages).trim() ? P.parseRanges(String(o.pages), total) : Array.from({ length: total }, (_, i) => i + 1);
  let total = 0;
  const n = await P.renderPages(f, t => { total = t; const idx = pick(t); if (idx.length > 300) throw new ToolError('Please convert at most 300 pages at a time — use the page range box.'); return idx; }, scale, async (cv, page) => { out.push({ name: `${P.baseName(f.name)}-page-${String(page).padStart(String(total).length, '0')}.${ext}`, blob: await cvBlob(cv, `image/${fmt}`, fmt === 'png' ? undefined : Number(o.quality) / 100) }); });
  if (!n) throw new ToolError('No pages matched that range.');
  return { text: out.map(x => `${x.name}   ${human(x.blob.size)}`).join('\n'), html: await imgTag(out[0].blob), files: out, stats: [['Pages', String(n)], ['Resolution', `${o.dpi} dpi`], ['Total size', human(out.reduce((s, x) => s + x.blob.size, 0))]] };
}, { options: [txt('pages', 'Pages (blank = all, e.g. 1-3, 7)', ''), num('dpi', 'Resolution (dpi)', 150, 36, 600), ...FMT] });

// ── Embedded images ──────────────────────────────────────────────────────
const extractImages = pt('x', 'x', 'image', 'x', async (files, o) => {
  const f = files[0], out: { name: string; blob: Blob }[] = [], fmt = String(o.fmt), ext = fmt === 'jpeg' ? 'jpg' : fmt;
  const n = await P.embeddedImages(f, Number(o.min), async (cv, page, i) => { if (out.length >= 400) return; out.push({ name: `${P.baseName(f.name)}-img-${String(i).padStart(3, '0')}-p${page}.${ext}`, blob: await cvBlob(cv, `image/${fmt}`, fmt === 'png' ? undefined : Number(o.quality) / 100) }); });
  if (!n) throw new ToolError('No embedded pictures were found (vector drawings and text are not images). Try “PDF pages → images” to capture whole pages.');
  return { text: out.map(x => `${x.name}   ${human(x.blob.size)}`).join('\n'), html: await imgTag(out[0].blob), files: out, stats: [['Images found', String(n)], ['Saved', String(out.length)]] };
}, { options: [num('min', 'Skip images smaller than (px)', 32, 1, 4000), ...FMT] });

// ── Images → PDF ─────────────────────────────────────────────────────────
const imagesToPdf = fileTool('x', 'x', 'image', 'x', async (files, o) => {
  if (files.length > 300) throw new ToolError('Please combine at most 300 images at a time.');
  const L = await import('../canvas'), doc = await P.PDFDocument.create(), size = String(o.size), margin = Number(o.margin);
  for (const f of files) {
    const bytes = await readBytes(f), kind = sniffImage(bytes); let img: import('pdf-lib').PDFImage, w: number, h: number;
    if (kind === 'jpeg' && !o.normalize) img = await doc.embedJpg(bytes); else if (kind === 'png' && !o.normalize) img = await doc.embedPng(bytes);
    else { const src = await L.decodeImage(f, { svgScale: 2, name: f.name }); try { const cv = L.render(src, { w: src.w, h: src.h, sx: 0, sy: 0, sw: src.w, sh: src.h }, { bg: '#ffffff' }); img = await doc.embedPng(await L.pngBytes(cv)); } finally { src.close(); } }
    w = img.width; h = img.height;
    let pw: number, ph: number; if (size === 'fit') { pw = w; ph = h; } else { [pw, ph] = P.PAGE_SIZES[size]; const landscape = String(o.orient) === 'landscape' || (String(o.orient) === 'auto' && w > h); if (landscape) [pw, ph] = [ph, pw]; }
    const page = doc.addPage([pw, ph]), m = size === 'fit' ? 0 : P.mm(margin), s = Math.min((pw - m * 2) / w, (ph - m * 2) / h, size === 'fit' || o.enlarge ? Infinity : 1);
    page.drawImage(img, { x: (pw - w * s) / 2, y: (ph - h * s) / 2, width: w * s, height: h * s });
  }
  const out = await doc.save(); return { text: `${files.length} image(s) → ${doc.getPageCount()} page PDF, ${human(out.length)}`, files: [{ name: 'images.pdf', blob: P.pdfBlob(out) }], stats: [['Pages', String(doc.getPageCount())], ['Size', human(out.length)]] };
}, { multiple: true, accept: 'image/*,.svg,.bmp,.gif,.webp,.avif', options: [sel('size', 'Page size', [['fit', 'Same as each image'], ['A4', 'A4'], ['Letter', 'US Letter'], ['A5', 'A5'], ['Legal', 'Legal']]), sel('orient', 'Orientation', [['auto', 'Automatic'], ['portrait', 'Portrait'], ['landscape', 'Landscape']]), num('margin', 'Margin (mm)', 10, 0, 60), chk('enlarge', 'Enlarge small images to fill the page'), chk('normalize', 'Re-encode every image (fixes odd JPEG/PNG variants)')] }, PDF);

export const pdfImages = combine({ id: 'pdf-images', name: 'PDF ⇄ Images', description: 'Turn PDF pages into PNG/JPEG/WebP, pull out the pictures embedded in a PDF, or combine images into one PDF.', icon: 'image', keywords: ['pdf to jpg', 'pdf to png', 'pdf to webp', 'pdf to images', 'pdf screenshot', 'extract images from pdf', 'images to pdf', 'jpg to pdf', 'png to pdf', 'photos to pdf'], ...P0 }, [member('pages', 'PDF pages → images', pagesToImages), member('extract', 'Extract embedded pictures', extractImages), member('frompics', 'Images → PDF', imagesToPdf)]);

// ── PDF → Markdown / tables / Excel ──────────────────────────────────────
const pdfToMarkdown = pt('x', 'x', 'md', 'x', async (files, o) => {
  const items = await P.extractItems(files[0]), md = pagesToMarkdown(items, { pageBreaks: !!o.breaks }); if (!md.trim()) throw new ToolError('No selectable text found — this PDF may be scanned. Use OCR first.');
  return { text: md, stats: [['Pages', String(items.length)], ['Words', String(md.split(/\s+/).filter(Boolean).length)]], files: [{ name: `${P.baseName(files[0].name)}.md`, blob: new Blob([md], { type: 'text/markdown' }) }] };
}, { options: [chk('breaks', 'Add a divider between pages')] });
async function tablesOf(f: File, o: Record<string, string | number | boolean>) {
  const items = await P.extractItems(f), found: { page: number; rows: string[][] }[] = [];
  items.forEach((p, i) => { for (const t of pageTables(p, { minRows: Number(o.minRows), includeAll: !!o.loose })) found.push({ page: i + 1, rows: t.rows }); });
  if (!found.length) throw new ToolError('No tables found. Tables need columns with consistent spacing; scanned PDFs need OCR first. Try “include wrapped lines” or lower the minimum rows.');
  return found;
}
const pdfToCsv = pt('x', 'x', 'table', 'x', async (files, o) => {
  const found = await tablesOf(files[0], o), d = o.delim === 'tab' ? '\t' : String(o.delim), base = P.baseName(files[0].name);
  const out = found.map((t, i) => ({ name: `${base}-table-${i + 1}-p${t.page}.${d === '\t' ? 'tsv' : 'csv'}`, blob: new Blob([toCsv(t.rows, d)], { type: 'text/csv' }) }));
  return { text: found.map((t, i) => `# Table ${i + 1} (page ${t.page})\n${toCsv(t.rows, d)}`).join('\n\n'), files: out, stats: [['Tables', String(found.length)], ['Rows', String(found.reduce((s, t) => s + t.rows.length, 0))]] };
}, { options: [sel('delim', 'Separator', [[',', 'Comma (CSV)'], [';', 'Semicolon'], ['tab', 'Tab (TSV)']]), num('minRows', 'Minimum rows in a table', 2, 2, 20), chk('loose', 'Include wrapped lines inside tables')] });
const pdfToExcel = pt('x', 'x', 'table', 'x', async (files, o) => {
  const found = await tablesOf(files[0], o), blob = await buildXlsx(found.map((t, i) => ({ name: `Table ${i + 1} (p${t.page})`, rows: t.rows })));
  return { text: `${found.length} table(s) saved as sheets.\n\n` + found.map((t, i) => `# Table ${i + 1} (page ${t.page})\n${toCsv(t.rows)}`).join('\n\n'), files: [{ name: `${P.baseName(files[0].name)}.xlsx`, blob }], stats: [['Sheets', String(found.length)], ['Size', human(blob.size)]] };
}, { options: [num('minRows', 'Minimum rows in a table', 2, 2, 20), chk('loose', 'Include wrapped lines inside tables')] });
export const pdfExtraText = [member('markdown', 'Markdown', pdfToMarkdown), member('csv', 'Tables → CSV', pdfToCsv), member('xlsx', 'Tables → Excel (.xlsx)', pdfToExcel)];

// ── DOCX / PPTX → PDF (text and structure) ───────────────────────────────
const docxToPdf = fileTool('x', 'x', 'file', 'x', async (files, o) => {
  const JSZip = (await import('jszip')).default, zip = await JSZip.loadAsync(await readBytes(files[0])).catch(() => { throw new ToolError('That is not a valid .docx file.'); }), xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) throw new ToolError('That is not a valid .docx file (no document.xml).'); const blocks = docxXmlToBlocks(xml); if (!blocks.length) throw new ToolError('No text found in this document.');
  const bytes = await P.layoutPdf(blocks, { size: String(o.size), fontSize: Number(o.font), margin: Number(o.margin), title: files[0].name }); const hasPics = Object.keys(zip.files).some(k => k.startsWith('word/media/'));
  return { text: `Converted ${blocks.filter(b => b.kind !== 'blank').length} paragraphs.${hasPics ? '\nNote: pictures, tables and exact fonts are not carried over — for a pixel-perfect copy use Word → Save as PDF.' : ''}`, files: [{ name: `${P.baseName(files[0].name)}.pdf`, blob: P.pdfBlob(bytes) }] };
}, { accept: '.docx', options: [sel('size', 'Page size', [['A4', 'A4'], ['Letter', 'US Letter']]), num('font', 'Font size (pt)', 11, 6, 30), num('margin', 'Margin (mm)', 20, 5, 60)] }, PDF);
const pptxToPdf = fileTool('x', 'x', 'file', 'x', async (files, o) => {
  const JSZip = (await import('jszip')).default, zip = await JSZip.loadAsync(await readBytes(files[0])).catch(() => { throw new ToolError('That is not a valid .pptx file.'); }), names = Object.keys(zip.files).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (!names.length) throw new ToolError('That is not a valid .pptx file (no slides).'); const slides = pptxSlidesText(await Promise.all(names.map(n => zip.file(n)!.async('string'))).then(x => x)), blocks: import('../pdf-core').Block[] = [];
  slides.forEach((s, i) => { if (i) blocks.push({ text: '---', kind: 'hr' }); blocks.push({ text: `Slide ${i + 1}`, kind: 'quote' }); blocks.push(...(s.length ? s : [{ text: '(no text on this slide)', kind: 'p' as const }]), { text: '', kind: 'blank' }); });
  const bytes = await P.layoutPdf(blocks, { size: String(o.size), fontSize: Number(o.font), margin: Number(o.margin), title: files[0].name });
  return { text: `${slides.length} slides converted to a text outline.\nNote: layouts, images and animations are not reproduced — for slides exactly as designed use PowerPoint → Export → PDF.`, files: [{ name: `${P.baseName(files[0].name)}-outline.pdf`, blob: P.pdfBlob(bytes) }] };
}, { accept: '.pptx', options: [sel('size', 'Page size', [['A4', 'A4'], ['Letter', 'US Letter']]), num('font', 'Font size (pt)', 12, 6, 30), num('margin', 'Margin (mm)', 20, 5, 60)] }, PDF);
export const officeToPdfMembers = [member('docx', 'Word (.docx) text', docxToPdf), member('pptx', 'PowerPoint (.pptx) outline', pptxToPdf)];
export const pdfTools2: ToolDef[] = [pdfImages];
