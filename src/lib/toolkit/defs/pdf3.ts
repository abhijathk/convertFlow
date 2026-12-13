// OCR (scanned PDFs & images → text / searchable PDF), PDF → Word & PowerPoint, PDF/A & repair, and
// document → PDF with real formatting (Word, PowerPoint, Excel, EPUB, OpenDocument, RTF).
import { sel, num, txt, chk, ToolError, readBytes } from '../define';
import type { ToolDef, ToolOutput } from '../types';
import { combine, member } from '../combine';
import { fileTool } from './security';
import * as P from '../pdf-core';
import * as Q from '../pdf-core2';
import { pagesToMarkdown } from '../pdf-convert';
import { human } from '../files-core';

const PDF = 'pdf' as const;
const pt = (runFiles: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}): ToolDef => fileTool('x', 'x', 'file', 'x', runFiles, { accept: '.pdf,application/pdf', ...extra }, PDF);
const wrap = async <T,>(fn: () => Promise<T>): Promise<T> => { try { return await fn(); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); } };
const cvBlob = (cv: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new ToolError('Could not encode the page image.'))), type, q));
const b64 = (u8: Uint8Array) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const range = (spec: unknown) => (total: number) => (String(spec ?? '').trim() ? P.parseRanges(String(spec), total) : Array.from({ length: total }, (_, i) => i + 1));
const SIZES: [string, string][] = [['A4', 'A4'], ['Letter', 'US Letter'], ['Legal', 'US Legal'], ['A5', 'A5']];
const sizeOf = (k: unknown, landscape = false): [number, number] => { const s = P.PAGE_SIZES[String(k)] ?? P.PAGE_SIZES.A4; return landscape ? [s[1], s[0]] : [s[0], s[1]]; };
async function notoFonts(): Promise<{ regular: Uint8Array; bold: Uint8Array } | undefined> {
  try { const get = async (w: string) => { const r = await fetch(`/fonts/NotoSans-${w}-subset.ttf`); if (!r.ok) throw new Error(); return new Uint8Array(await r.arrayBuffer()); }; return { regular: await get('Regular'), bold: await get('Bold') }; } catch { return undefined; }
}
/** Images from a container, converted to PNG/JPEG for embedding (other formats go through the browser decoder). */
function imageResolver(images: Map<string, Uint8Array>) {
  return async (src: string): Promise<{ bytes: Uint8Array; type: 'png' | 'jpg' } | null> => {
    const key = [...images.keys()].find(k => k === src || k.endsWith('/' + src.replace(/^\.?\//, '')) || src.endsWith(k)); const b = key ? images.get(key)! : null; if (!b) return null;
    if (b[0] === 0x89 && b[1] === 0x50) return { bytes: b, type: 'png' }; if (b[0] === 0xff && b[1] === 0xd8) return { bytes: b, type: 'jpg' };
    try { const bmp = await createImageBitmap(new Blob([b as BlobPart])); const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d')!.drawImage(bmp, 0, 0); return { bytes: new Uint8Array(await (await cvBlob(cv, 'image/png')).arrayBuffer()), type: 'png' }; } catch { return null; }
  };
}
const LAYOUT_OPTS = [sel('size', 'Page size', SIZES, 'A4'), chk('landscape', 'Landscape', false), num('font', 'Body font size (pt)', 11, 6, 24), num('margin', 'Margin (mm)', 20, 5, 50), chk('numbers', 'Page numbers', true)];
const layout = (o: Record<string, unknown>, title: string, fonts?: { regular: Uint8Array; bold: Uint8Array }, extra: Partial<Q.HtmlPdfOptions> = {}): Q.HtmlPdfOptions => ({ size: sizeOf(o.size, !!o.landscape), margin: P.mm(Number(o.margin)), fontSize: Number(o.font), title, fonts, pageNumbers: !!o.numbers, ...extra });

// ══ OCR ════════════════════════════════════════════════════════════════════
const LANGS: [string, string][] = [['eng', 'English'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['ita', 'Italian'], ['por', 'Portuguese'], ['nld', 'Dutch'], ['pol', 'Polish'], ['tur', 'Turkish'], ['rus', 'Russian'], ['ukr', 'Ukrainian'], ['ell', 'Greek'], ['ara', 'Arabic'], ['heb', 'Hebrew'], ['hin', 'Hindi'], ['ben', 'Bengali'], ['tam', 'Tamil'], ['tel', 'Telugu'], ['mal', 'Malayalam'], ['kan', 'Kannada'], ['mar', 'Marathi'], ['urd', 'Urdu'], ['tha', 'Thai'], ['vie', 'Vietnamese'], ['ind', 'Indonesian'], ['chi_sim', 'Chinese (Simplified)'], ['chi_tra', 'Chinese (Traditional)'], ['jpn', 'Japanese'], ['kor', 'Korean']];
export const ocrTool = fileTool('pdf-ocr', 'OCR: Scanned PDF & Image to Text', 'file', 'Recognise the text in scanned PDFs and photos of documents (29 languages) and save it as plain text or as a searchable PDF you can select and search. Runs in your browser; the language data downloads once.', async (files, o) => {
  if (!files.length) throw new ToolError('Choose a scanned PDF or one or more images.');
  const { createWorker } = await import('tesseract.js'); const langs = [String(o.lang), ...(o.lang2 && o.lang2 !== o.lang ? [String(o.lang2)] : [])].join('+');
  const worker = await createWorker(langs); const texts: string[] = [], pdfPages: Uint8Array[] = []; let conf = 0, n = 0;
  try {
    const scale = Number(o.dpi) / 72, recog = async (img: HTMLCanvasElement | Blob, label: string) => { const { data } = await worker.recognize(img, { pdfTitle: label }, { text: true, pdf: o.out !== 'text' }); texts.push(`── ${label} ──\n${data.text.trim()}`); conf += data.confidence; n++; if (data.pdf) pdfPages.push(new Uint8Array(data.pdf)); };
    for (const f of files) {
      const isPdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
      if (isPdf) { let total = 0; await P.renderPages(f, t => { total = t; const idx = range(o.pages)(t); if (idx.length > 200) throw new ToolError('Please OCR at most 200 pages at a time — use the page range.'); return idx; }, scale, async (cv, page) => recog(cv, `${f.name} — page ${page} of ${total}`)); }
      else await recog(f, f.name);
    }
  } finally { await worker.terminate(); }
  const text = texts.join('\n\n'), out: { name: string; blob: Blob }[] = [], base = P.baseName(files[0].name);
  if (o.out !== 'pdf') out.push({ name: `${base}-ocr.txt`, blob: new Blob([text], { type: 'text/plain' }) });
  if (o.out !== 'text' && pdfPages.length) { const doc = await P.PDFDocument.create(); for (const pb of pdfPages) { const src = await P.PDFDocument.load(pb); for (const pg of await doc.copyPages(src, src.getPageIndices())) doc.addPage(pg); } doc.setTitle(`${base} (OCR)`); out.push({ name: `${base}-searchable.pdf`, blob: P.pdfBlob(await doc.save()) }); }
  return { text, files: out, stats: [['Pages / images', String(n)], ['Average confidence', `${n ? Math.round(conf / n) : 0}%`], ['Words', String(text.split(/\s+/).filter(Boolean).length)]] };
}, { accept: '.pdf,application/pdf,image/*', multiple: true, keywords: ['ocr', 'ocr pdf', 'scanned pdf to text', 'image to text', 'searchable pdf', 'text recognition', 'tesseract', 'extract text from image', 'photo to text'], options: [sel('lang', 'Language', LANGS, 'eng'), sel('lang2', 'Second language (optional)', [['', '— none —'], ...LANGS], ''), sel('out', 'Output', [['both', 'Text and searchable PDF'], ['text', 'Text only'], ['pdf', 'Searchable PDF only']], 'both'), sel('dpi', 'Scan resolution', [['200', '200 dpi (faster)'], ['300', '300 dpi (more accurate)']], '300'), txt('pages', 'PDF pages (blank = all)', '')] }, PDF);

// ══ PDF → Word / PowerPoint ════════════════════════════════════════════════
const toWord = pt(async (files, o) => {
  const f = files[0], base = P.baseName(f.name);
  if (o.mode2 === 'exact') {
    const imgs: { bytes: Uint8Array; w: number; h: number }[] = []; await P.renderPages(f, range(o.pages), Number(o.dpi) / 72, async cv => { imgs.push({ bytes: new Uint8Array(await (await cvBlob(cv, 'image/png')).arrayBuffer()), w: cv.width * (72 / Number(o.dpi)), h: cv.height * (72 / Number(o.dpi)) }); });
    const blob = await Q.markdownToDocx('', base, imgs); return { text: `${imgs.length} pages placed in the document as images — it looks exactly like the PDF but the text is not editable. Use “Editable text” to edit, or OCR first for scans.`, files: [{ name: `${base}.docx`, blob }], stats: [['Pages', String(imgs.length)], ['Size', human(blob.size)]] };
  }
  const items = await P.extractItems(f), md = pagesToMarkdown(items, { pageBreaks: !!o.breaks });
  if (!md.trim()) throw new ToolError('No selectable text found — this PDF is probably scanned. Run OCR first (OCR tool → searchable PDF), or choose “Exact look”.');
  const blob = await Q.markdownToDocx(md, base);
  return { text: md, files: [{ name: `${base}.docx`, blob }], stats: [['Pages', String(items.length)], ['Words', String(md.split(/\s+/).filter(Boolean).length)], ['Size', human(blob.size)]] };
}, { options: [sel('mode2', 'Conversion', [['edit', 'Editable text (headings, lists, paragraphs)'], ['exact', 'Exact look (each page as a picture)']], 'edit'), chk('breaks', 'Start each PDF page on a new page', true), { ...num('dpi', 'Image resolution (dpi)', 150, 72, 300), showIf: { key: 'mode2', is: 'exact' } }, { ...txt('pages', 'Pages (blank = all)', ''), showIf: { key: 'mode2', is: 'exact' } }] });
const toPpt = pt(async (files, o) => {
  const f = files[0], base = P.baseName(f.name), dpi = Number(o.dpi), slides: { data: string; w: number; h: number }[] = [];
  await P.renderPages(f, range(o.pages), dpi / 72, async cv => { slides.push({ data: 'data:image/jpeg;base64,' + b64(new Uint8Array(await (await cvBlob(cv, 'image/jpeg', 0.9)).arrayBuffer())), w: cv.width / dpi, h: cv.height / dpi }); });
  if (!slides.length) throw new ToolError('No pages matched that range.');
  let notes: string[] = []; if (o.notes) { try { notes = await P.extractText(f); } catch { notes = []; } }
  const Pptx = (await import('pptxgenjs')).default, pres = new Pptx(), W = slides[0].w, H = slides[0].h; pres.defineLayout({ name: 'PDF', width: W, height: H }); pres.layout = 'PDF'; pres.title = base;
  slides.forEach((s, i) => { const sl = pres.addSlide(); const k = Math.min(W / s.w, H / s.h); sl.addImage({ data: s.data, x: (W - s.w * k) / 2, y: (H - s.h * k) / 2, w: s.w * k, h: s.h * k }); const nt = notes[i]?.trim(); if (nt) sl.addNotes(nt); });
  const blob = (await pres.write({ outputType: 'blob' })) as Blob;
  return { text: `${slides.length} slides (${W.toFixed(2)} × ${H.toFixed(2)} in). Each PDF page is a full-slide picture${o.notes ? '; its text is in the speaker notes' : ''}.`, files: [{ name: `${base}.pptx`, blob }], stats: [['Slides', String(slides.length)], ['Size', human(blob.size)]] };
}, { options: [num('dpi', 'Slide image resolution (dpi)', 150, 72, 300), chk('notes', 'Put each page’s text in the speaker notes', true), txt('pages', 'Pages (blank = all)', '')] });
export const pdfToOffice = combine({ id: 'pdf-to-word-powerpoint', name: 'PDF to Word & PowerPoint', description: 'Convert a PDF into an editable Word document (headings, lists and paragraphs) or an exact-looking one, or into a PowerPoint deck with one slide per page and the text as speaker notes.', icon: 'file', category: PDF, audience: 'consumer', accept: '.pdf,application/pdf', modeLabel: 'Convert to', keywords: ['pdf to word', 'pdf to docx', 'pdf to doc', 'edit pdf in word', 'pdf to powerpoint', 'pdf to pptx', 'pdf to slides'] }, [member('docx', 'Word (.docx)', toWord), member('pptx', 'PowerPoint (.pptx)', toPpt)]);

// ══ PDF/A & repair ═════════════════════════════════════════════════════════
async function rasterise(f: File, dpi: number, q = 0.88): Promise<Uint8Array> {
  const doc = await P.PDFDocument.create(); await P.renderPages(f, t => Array.from({ length: t }, (_, i) => i + 1), dpi / 72, async cv => { const img = await doc.embedJpg(new Uint8Array(await (await cvBlob(cv, 'image/jpeg', q)).arrayBuffer())), w = (cv.width * 72) / dpi, h = (cv.height * 72) / dpi; doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h }); });
  return doc.save();
}
const pdfa = pt(async (files, o) => {
  const f = files[0], base = P.baseName(f.name); let bytes = await readBytes(f); const warn: string[] = [];
  if (o.raster) { bytes = await rasterise(f, Number(o.dpi)); warn.push('Pages were rasterised: the look is preserved exactly, but text is no longer selectable (run OCR afterwards if you need that).'); }
  const r = await wrap(() => Q.toPdfa(bytes, { title: String(o.title) || base, part: Number(o.part) as 2 })); const check = await Q.checkPdfa(r.bytes);
  return { text: [`Saved as PDF/A-${o.part}b (best effort).`, ...warn, ...r.warnings, '', `Self-check: ${check.issues.length ? check.issues.join(' ') : 'no structural problems found.'}`, 'For official archiving, confirm with a validator such as veraPDF.'].join('\n'), files: [{ name: `${base}-pdfa.pdf`, blob: P.pdfBlob(r.bytes) }], stats: [['Standard', `PDF/A-${o.part}b`], ['Size', human(r.bytes.length)], ['Fonts not embedded', String(check.fontsMissing.length)]] };
}, { options: [sel('part', 'Standard', [['2', 'PDF/A-2b (recommended)'], ['3', 'PDF/A-3b (allows attachments)'], ['1', 'PDF/A-1b (oldest systems)']], '2'), txt('title', 'Document title (blank = file name)', ''), chk('raster', 'Rasterise pages (guaranteed fonts; text not selectable)', false), { ...num('dpi', 'Raster resolution (dpi)', 200, 72, 400), showIf: { key: 'raster', is: 'true' } }] });
const pdfaCheck = pt(async files => {
  const r = await wrap(async () => Q.checkPdfa(await readBytes(files[0])));
  return { text: [`Declares: ${r.claims}`, '', r.issues.length ? 'Problems:' : 'No structural problems found.', ...r.issues.map(x => `  ✗ ${x}`), '', ...r.notes.map(x => `  • ${x}`)].join('\n'), stats: [['PDF/A claim', r.claims], ['Problems', String(r.issues.length)], ['Verdict', r.ok ? 'looks like PDF/A' : 'not PDF/A']] };
});
const repair = pt(async (files, o) => {
  const f = files[0], base = P.baseName(f.name), bytes = await readBytes(f);
  const rebuilt = await Q.rebuildPdf(bytes);
  if (rebuilt && !o.force) return { text: `Rebuilt the file structure: ${rebuilt.pages} pages recovered, with a fresh cross-reference table. Text, links and fonts are kept.`, files: [{ name: `${base}-repaired.pdf`, blob: P.pdfBlob(rebuilt.bytes) }], stats: [['Pages', String(rebuilt.pages)], ['Before', human(bytes.length)], ['After', human(rebuilt.bytes.length)]] };
  try { const out = await rasterise(f, Number(o.dpi)); return { text: `${rebuilt ? 'Re-rendered as requested.' : 'The structure was too damaged to rebuild, so every readable page was re-rendered into a new PDF.'} Text is not selectable — use OCR to make it searchable.`, files: [{ name: `${base}-repaired.pdf`, blob: P.pdfBlob(out) }], stats: [['Before', human(bytes.length)], ['After', human(out.length)]] }; }
  catch (e) { throw new ToolError(`This PDF could not be repaired: ${(e as Error).message.slice(0, 120)}. If it is a partial download, download it again.`); }
}, { options: [chk('force', 'Re-render every page as an image (for files that still show errors)', false), num('dpi', 'Re-render resolution (dpi)', 150, 72, 300)] });
export const pdfaRepair = combine({ id: 'pdf-archive-repair', name: 'PDF/A Converter, Checker & PDF Repair', description: 'Convert a PDF to PDF/A for long-term archiving (with an sRGB colour profile and archive metadata), check whether a file looks PDF/A-compliant, or repair a damaged PDF by rebuilding its structure.', icon: 'shield', category: PDF, audience: 'consumer', accept: '.pdf,application/pdf', modeLabel: 'Task', keywords: ['pdf/a', 'pdfa', 'pdf to pdf/a', 'archive pdf', 'pdf/a validator', 'check pdf/a', 'repair pdf', 'fix pdf', 'corrupted pdf', 'damaged pdf', 'recover pdf'] }, [member('pdfa', 'Convert to PDF/A', pdfa), member('check', 'Check PDF/A', pdfaCheck), member('repair', 'Repair a damaged PDF', repair)]);

// ══ Documents → PDF ════════════════════════════════════════════════════════
const docToPdf = (accept: string, read: (bytes: Uint8Array, f: File) => Promise<{ html: string; images?: Map<string, Uint8Array>; title?: string; landscape?: boolean; note?: string }>, extraOpts: ToolDef['options'] = []): ToolDef => fileTool('x', 'x', 'file', 'x', async (files, o) => {
  const f = files[0], r = await wrap(async () => read(await readBytes(f), f));
  if (!r.html.replace(/<[^>]+>/g, '').trim() && !(r.images?.size)) throw new ToolError('No content found in this file.');
  const fonts = await notoFonts(), bytes = await Q.htmlToPdf(r.html, layout({ ...o, landscape: o.landscape || r.landscape }, r.title ?? P.baseName(f.name), fonts, { resolveImage: r.images ? imageResolver(r.images) : undefined }));
  const pages = (await P.PDFDocument.load(bytes)).getPageCount();
  return { text: `${f.name} → ${pages} page${pages === 1 ? '' : 's'}.${r.note ? `\n${r.note}` : ''}`, files: [{ name: `${P.baseName(f.name)}.pdf`, blob: P.pdfBlob(bytes) }], stats: [['Pages', String(pages)], ['Size', human(bytes.length)]] };
}, { accept, options: [...LAYOUT_OPTS, ...(extraOpts ?? [])] }, PDF);
const docxPdf = docToPdf('.docx', async b => { const mammoth = await import('mammoth'); const r = await mammoth.convertToHtml({ arrayBuffer: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }); return { html: r.value, note: 'Keeps headings, bold and italic, lists, tables and pictures. Exact fonts, columns and page layout follow this page’s settings rather than Word’s.' }; });
const pptxPdf = docToPdf('.pptx', async b => ({ ...(await Q.pptxToHtml(b)), landscape: true, note: 'Each slide becomes a page with its title, text and pictures. Slide backgrounds and positioning are simplified.' }));
const xlsxPdf = docToPdf('.xlsx,.xls,.ods,.csv', async (b, f) => {
  const X = await import('xlsx'), wb = X.read(b, { type: 'array' }); const html = wb.SheetNames.map((n, i) => `${i ? '<div style="page-break-before:always"></div>' : ''}<h2>${n.replace(/</g, '&lt;')}</h2>${X.utils.sheet_to_html(wb.Sheets[n], { header: '', footer: '' }).replace(/^[\s\S]*?<table/i, '<table').replace(/<\/table>[\s\S]*$/i, '</table>')}`).join('');
  return { html, landscape: true, title: P.baseName(f.name), note: `${wb.SheetNames.length} sheet(s) as tables. Very wide sheets are squeezed to fit; formulas show their saved values.` };
});
const epubPdf = docToPdf('.epub', async b => { const r = await Q.epubToHtml(b); return { ...r, note: 'Chapters in reading order with their images. Embedded e-book fonts and CSS are not used.' }; });
const odtPdf = docToPdf('.odt,.odp', async b => ({ ...(await Q.odfToHtml(b)), note: 'Keeps headings, bold and italic, lists, tables and pictures.' }));
const rtfPdf = docToPdf('.rtf', async b => ({ html: Q.rtfToHtml(new TextDecoder('latin1').decode(b)), note: 'Keeps paragraphs, bold, italic, underline and simple tables.' }));
export const officeToPdfFull = [member('docx', 'Word (.docx)', docxPdf), member('pptx', 'PowerPoint (.pptx)', pptxPdf), member('xlsx', 'Excel, ODS or CSV', xlsxPdf), member('epub', 'EPUB e-book', epubPdf), member('odt', 'OpenDocument (.odt / .odp)', odtPdf), member('rtf', 'Rich Text (.rtf)', rtfPdf)];

export const pdfTools3: ToolDef[] = [ocrTool, pdfToOffice, pdfaRepair];
export type { ToolOutput };
