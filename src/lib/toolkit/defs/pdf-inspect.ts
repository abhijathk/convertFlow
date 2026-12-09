import { ToolError } from '../define';
import type { ToolDef } from '../types';
import * as P from '../pdf-core';
import { PDFName, PDFRawStream, decodePDFRawStream } from '../pdf-core';
import { human } from '../files-core';
import { fileTool } from './security';

const pt = (id: string, name: string, icon: string, description: string, runFiles: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}) =>
  fileTool(id, name, icon, description, runFiles, { accept: '.pdf,application/pdf', ...extra }, 'pdf');

const one = (name: string, bytes: Uint8Array) => ({ name, blob: P.pdfBlob(bytes) });

const blankPages = pt('pdf-delete-blank', 'PDF Delete Blank Pages', 'file', 'Remove pages with no visible content (no text, graphics, images or annotations).', async (files, o) => {
  const d = await P.loadPdf(files[0]), S = P.pdfStructure(d), blank: number[] = [];
  d.getPages().forEach((p, i) => {
    const contents = S.lookup(p.node.get(PDFName.of('Contents')));
    const arr = P.asArray(contents), streams = arr ? arr.asArray().map(S.lookup) : [contents];
    let size = 0;
    for (const st of streams) { try { size += st instanceof PDFRawStream ? decodePDFRawStream(st).decode().length : 0; } catch { size += 9999; } }
    const hasXObject = S.names(p, 'XObject').length > 0, hasAnnots = (P.asArray(S.lookup(p.node.get(PDFName.of('Annots'))))?.size() ?? 0) > 0;
    if (size <= Number(o.threshold) && !hasXObject && !hasAnnots) blank.push(i);
  });
  if (blank.length === d.getPageCount()) throw new ToolError('Every page looks blank — nothing was changed.');
  [...blank].reverse().forEach(i => d.removePage(i));
  return { text: blank.length ? `Removed pages: ${blank.map(i => i + 1).join(', ')}` : 'No blank pages found.', files: [one(`${P.baseName(files[0].name)}-noblank.pdf`, await d.save())], stats: [['Removed', String(blank.length)], ['Remaining', String(d.getPageCount())]] };
}, { options: [{ key: 'threshold', label: 'Treat content up to (bytes) as blank', type: 'number', default: 30, min: 0, max: 2000 }] });

const fonts = pt('pdf-fonts', 'PDF Fonts', 'case', 'List the fonts used in the document and whether each is embedded.', async files => {
  const d = await P.loadPdf(files[0]), S = P.pdfStructure(d), all = new Map<string, { emb: boolean; pages: Set<number> }>();
  d.getPages().forEach((p, i) => {
    const fd = P.asDict(S.lookup(S.res(p)?.get(PDFName.of('Font'))));
    for (const key of fd?.keys() ?? []) {
      const f = P.asDict(S.lookup(fd!.get(key)));
      const base = P.nameOf(f?.get(PDFName.of('BaseFont'))) ?? key.decodeText();
      const desc = P.asDict(S.lookup(f?.get(PDFName.of('FontDescriptor'))));
      const emb = !!desc && ['FontFile', 'FontFile2', 'FontFile3'].some(k => desc.has(PDFName.of(k)));
      const e = all.get(base) ?? { emb, pages: new Set<number>() };
      e.emb ||= emb; e.pages.add(i + 1); all.set(base, e);
    }
  });
  return { text: [...all].map(([n, v]) => `${n.padEnd(40)} ${v.emb ? 'embedded    ' : 'not embedded'}  pages ${[...v.pages].slice(0, 12).join(',')}${v.pages.size > 12 ? '…' : ''}`).join('\n') || 'No font resources found (image-only or scanned?).', stats: [['Fonts', String(all.size)], ['Embedded', String([...all.values()].filter(v => v.emb).length)]] };
});

const colorSpaces = pt('pdf-color-space', 'PDF Color Space', 'palette', 'Which colour spaces (RGB, CMYK, Gray, ICC…) the pages declare.', async files => {
  const d = await P.loadPdf(files[0]), S = P.pdfStructure(d), tally = new Map<string, number>(), rows: string[] = [];
  const csName = (o: unknown): string | undefined => { const v = S.lookup(o); return P.nameOf(v) ?? P.nameOf(P.asArray(v)?.get(0)); };
  d.getPages().forEach((p, i) => {
    const found = new Set<string>();
    const cs = P.asDict(S.lookup(S.res(p)?.get(PDFName.of('ColorSpace'))));
    for (const k of cs?.keys() ?? []) { const n = csName(cs!.get(k)); if (n) found.add(n); }
    const xo = P.asDict(S.lookup(S.res(p)?.get(PDFName.of('XObject'))));
    for (const k of xo?.keys() ?? []) { const x = S.lookup(xo!.get(k)); const dict = x instanceof PDFRawStream ? x.dict : undefined; const n = csName(dict?.get(PDFName.of('ColorSpace'))); if (n) found.add(n); }
    found.forEach(f => tally.set(f, (tally.get(f) ?? 0) + 1));
    rows.push(`Page ${String(i + 1).padStart(3)}  ${[...found].join(', ') || '(device colours set by drawing operators)'}`);
  });
  return { text: rows.join('\n'), stats: [...tally].map(([k, n]) => [k, `${n} page(s)`] as [string, string]) };
});

const attachments = pt('pdf-attachments', 'PDF Attachments', 'file', 'List files embedded inside a PDF and download them.', async files => {
  const d = await P.loadPdf(files[0]), S = P.pdfStructure(d);
  const names = P.asDict(S.lookup(d.catalog.get(PDFName.of('Names')))), ef = P.asDict(S.lookup(names?.get(PDFName.of('EmbeddedFiles'))));
  const arr = P.asArray(S.lookup(ef?.get(PDFName.of('Names')))), out: { name: string; blob: Blob }[] = [];
  for (let i = 0; arr && i + 1 < arr.size(); i += 2) {
    const label = P.strOf(arr.get(i)) ?? `attachment-${i / 2 + 1}`;
    const spec = P.asDict(S.lookup(arr.get(i + 1))), efd = P.asDict(S.lookup(spec?.get(PDFName.of('EF')))), st = S.lookup(efd?.get(PDFName.of('F')));
    if (st instanceof PDFRawStream) { let data: Uint8Array; try { data = decodePDFRawStream(st).decode(); } catch { data = st.getContents(); } out.push({ name: label, blob: new Blob([data as BlobPart]) }); }
  }
  return { text: out.length ? out.map(f => `${f.name}  (${human(f.blob.size)})`).join('\n') : 'No embedded files.', files: out, stats: [['Attachments', String(out.length)]] };
});

const structure = pt('pdf-structure', 'PDF Structure', 'braces', 'Outline of the document: bookmarks, forms, tagging, language and object count.', async files => {
  const d = await P.loadPdf(files[0]), S = P.pdfStructure(d), cat = d.catalog, has = (k: string) => cat.has(PDFName.of(k));
  const names = P.asDict(S.lookup(cat.get(PDFName.of('Names'))));
  const rows: [string, string][] = [['Pages', String(d.getPageCount())], ['Objects', String(S.ctx.enumerateIndirectObjects().length)], ['Bookmarks', has('Outlines') ? 'Yes' : 'No'], ['Form fields (AcroForm)', has('AcroForm') ? 'Yes' : 'No'], ['Tagged / accessible', has('StructTreeRoot') ? 'Yes' : 'No'], ['Embedded files', names?.has(PDFName.of('EmbeddedFiles')) ? 'Yes' : 'No'], ['Page labels', has('PageLabels') ? 'Yes' : 'No'], ['Language', P.strOf(cat.get(PDFName.of('Lang'))) ?? '—']];
  return { text: 'Catalog entries\n  ' + cat.keys().map(k => k.decodeText()).join('\n  '), stats: rows };
});

const sizeAnalyzer = pt('pdf-size-analyzer', 'PDF Size Analyzer', 'chart', 'See what takes up space: images, fonts, page content and structure.', async files => {
  const d = await P.loadPdf(files[0]), S = P.pdfStructure(d), kinds = new Map<string, { n: number; b: number }>();
  for (const [, obj] of S.ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict, sub = P.nameOf(dict.get(PDFName.of('Subtype'))), ty = P.nameOf(dict.get(PDFName.of('Type')));
    const kind = sub === 'Image' ? 'Images' : dict.has(PDFName.of('Length1')) || dict.has(PDFName.of('Length2')) || sub === 'CIDFontType0C' || sub === 'OpenType' ? 'Embedded fonts' : ty === 'ObjStm' ? 'Object streams' : ty === 'XRef' ? 'Cross-reference' : 'Page content & other';
    const k = kinds.get(kind) ?? { n: 0, b: 0 }; k.n++; k.b += obj.getContents().length; kinds.set(kind, k);
  }
  const total = [...kinds.values()].reduce((a, v) => a + v.b, 0) || 1;
  return { text: [...kinds].sort((a, b) => b[1].b - a[1].b).map(([k, v]) => `${k.padEnd(22)} ${String(v.n).padStart(5)} objs  ${human(v.b).padStart(10)}  ${((v.b / total) * 100).toFixed(1)}%`).join('\n'), stats: [['File size', human(files[0].size)], ['Pages', String(d.getPageCount())], ['≈ per page', human(Math.round(files[0].size / d.getPageCount()))]] };
});

export const pdfInspectTools: ToolDef[] = [];
export { blankPages, fonts, colorSpaces, attachments, structure, sizeAnalyzer };
