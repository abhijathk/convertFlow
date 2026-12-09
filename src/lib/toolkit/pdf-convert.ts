// PDF/Office conversions that work on positioned text (pure, testable): PDF → Markdown, PDF → tables (CSV / XLSX),
// and DOCX / PPTX → simple blocks for the PDF layout engine.
import type { Block } from './pdf-core';

export interface TextItem { str: string; x: number; y: number; w: number; size: number; bold?: boolean }
export interface Line { y: number; size: number; items: TextItem[]; text: string; x: number; bold: boolean }

/** Group positioned fragments into visual lines (top to bottom, left to right). */
// pdf.js emits wide whitespace-only items across gaps; the gap itself carries that information, so they are dropped.
export function toLines(items: TextItem[]): Line[] {
  const its = items.filter(i => i.str.trim() !== '').sort((a, b) => b.y - a.y || a.x - b.x), lines: Line[] = [];
  for (const it of its) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - it.y) <= Math.max(2, Math.min(last.size, it.size) * 0.35)) last.items.push(it);
    else lines.push({ y: it.y, size: it.size, items: [it], text: '', x: it.x, bold: false });
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x); let t = '', prevEnd = -1e9;
    for (const i of l.items) { const gap = i.x - prevEnd; t += (t && gap > i.size * 0.18 && !t.endsWith(' ') && !i.str.startsWith(' ') ? ' ' : '') + i.str; prevEnd = i.x + i.w; }
    l.text = t.replace(/\s+/g, ' ').trim(); l.size = Math.max(...l.items.map(i => i.size)); l.x = l.items[0].x; l.bold = l.items.filter(i => i.str.trim()).every(i => i.bold);
  }
  return lines.filter(l => l.text);
}
const bodySize = (lines: Line[]): number => { const m = new Map<number, number>(); for (const l of lines) { const k = Math.round(l.size * 2) / 2; m.set(k, (m.get(k) ?? 0) + l.text.length); } let best = 12, n = 0; for (const [k, v] of m) if (v > n) { best = k; n = v; } return best; };
const BULLET = /^([•◦▪●○■□▫‣–—·*-])\s+/, NUM = /^(\d{1,3}[.)])\s+/;

/** Rebuild reading-order Markdown from the text of all pages. */
export function pagesToMarkdown(pages: TextItem[][], opts: { pageBreaks?: boolean } = {}): string {
  const all = pages.flatMap(p => toLines(p)), body = bodySize(all), out: string[] = [];
  pages.forEach((p, pi) => {
    const lines = toLines(p); let para: string[] = [], prev: Line | null = null;
    const flush = () => { if (para.length) { if (out.length && out[out.length - 1] !== '') out.push(''); out.push(para.join(' ').replace(/(\w)- (\w)/g, '$1$2')); out.push(''); para = []; } };
    for (const l of lines) {
      const ratio = l.size / body, bullet = l.text.match(BULLET), num = l.text.match(NUM), gap = prev ? prev.y - l.y : 0;
      if (ratio >= 1.18 && l.text.length < 140) { flush(); out.push(`${ratio >= 1.8 ? '#' : ratio >= 1.4 ? '##' : '###'} ${l.text}`); out.push(''); }
      else if (bullet) { flush(); out.push(`- ${l.text.slice(bullet[0].length)}`); }
      else if (num) { flush(); out.push(`${num[1].replace(')', '.')} ${l.text.slice(num[0].length)}`); }
      else { if (prev && gap > prev.size * 1.9) flush(); if (out.length && /^(- |\d+\. )/.test(out[out.length - 1]) && !para.length && prev && gap < prev.size * 1.6 && l.x > prev.x) out[out.length - 1] += ' ' + l.text; else para.push(l.bold && l.text.length < 90 && !para.length ? `**${l.text}**` : l.text); }
      prev = l;
    }
    flush(); if (opts.pageBreaks && pi < pages.length - 1) { out.push('---'); out.push(''); }
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export interface Table { rows: string[][]; cols: number }
/** Find table-like regions: runs of lines that split into ≥2 aligned cells. */
export function pageTables(items: TextItem[], o: { minRows?: number; includeAll?: boolean } = {}): Table[] {
  const lines = toLines(items), tables: Table[] = [], minRows = o.minRows ?? 2;
  const cellsOf = (l: Line): { x: number; text: string }[] => { const cells: { x: number; text: string; end: number }[] = []; for (const it of l.items) { const last = cells[cells.length - 1], gap = last ? it.x - last.end : 1e9; if (last && gap <= Math.max(l.size * 0.9, 6)) { last.text += (gap > l.size * 0.18 ? ' ' : '') + it.str; last.end = it.x + it.w; } else cells.push({ x: it.x, text: it.str, end: it.x + it.w }); } return cells.map(c => ({ x: c.x, text: c.text.replace(/\s+/g, ' ').trim() })).filter(c => c.text); };
  let run: { l: Line; cells: { x: number; text: string }[] }[] = [];
  const close = () => {
    if (run.length >= minRows) {
      const starts: number[] = []; for (const r of run) for (const c of r.cells) starts.push(c.x); starts.sort((a, b) => a - b);
      const anchors: { x: number; n: number }[] = []; for (const x of starts) { const a = anchors[anchors.length - 1]; if (a && x - a.x < 10) { a.x = (a.x * a.n + x) / (a.n + 1); a.n++; } else anchors.push({ x, n: 1 }); }
      const keep = anchors.filter(a => a.n >= Math.max(2, Math.ceil(run.length * 0.4)));
      if (keep.length >= 2) { const rows = run.map(r => { const row = Array(keep.length).fill(''); for (const c of r.cells) { let bi = 0, bd = 1e9; keep.forEach((a, i) => { const d = Math.abs(a.x - c.x); if (d < bd) { bd = d; bi = i; } }); row[bi] = row[bi] ? row[bi] + ' ' + c.text : c.text; } return row; }); tables.push({ rows, cols: keep.length }); }
    }
    run = [];
  };
  for (const l of lines) { const cells = cellsOf(l); if (cells.length >= 2 || (o.includeAll && run.length && cells.length === 1)) run.push({ l, cells }); else close(); }
  close(); return tables;
}
export function csvEscape(v: string, d = ','): string { return /["\n\r]/.test(v) || v.includes(d) ? `"${v.replace(/"/g, '""')}"` : v; }
export const toCsv = (rows: string[][], d = ','): string => rows.map(r => r.map(v => csvEscape(v, d)).join(d)).join('\n');

const xmlEsc = (s: string) => s.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!)).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const colName = (n: number): string => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
/** Minimal but valid .xlsx (one sheet per table). Numbers are stored as numbers. */
export async function buildXlsx(sheets: { name: string; rows: string[][] }[]): Promise<Blob> {
  const JSZip = (await import('jszip')).default, z = new JSZip(), names = sheets.map((s, i) => (s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || `Sheet${i + 1}`));
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`);
  sheets.forEach((s, i) => z.file(`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => { const ref = colName(ci) + (ri + 1), t = v.trim(); if (t === '') return ''; return /^-?\d+(\.\d+)?$/.test(t) && t.replace('-', '').replace('.', '').length < 15 && !/^0\d/.test(t) ? `<c r="${ref}"><v>${t}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`));
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ── DOCX / PPTX → blocks ─────────────────────────────────────────────────
const dec = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
export function docxXmlToBlocks(xml: string): Block[] {
  const blocks: Block[] = [], paras = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [];
  for (const p of paras) {
    const style = p.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? '', text = dec((p.match(/<w:t(?: [^>]*)?>[\s\S]*?<\/w:t>|<w:tab\/>|<w:br\/>/g) ?? []).map(t => (t.startsWith('<w:tab') ? '\t' : t.startsWith('<w:br') ? '\n' : t.replace(/<[^>]+>/g, ''))).join('')).replace(/\t/g, '    ');
    if (!text.trim()) { blocks.push({ text: '', kind: 'blank' }); continue; }
    const list = /<w:numPr>/.test(p) || /^List/i.test(style);
    const kind: Block['kind'] = /^(Title|Heading ?1)$/i.test(style) ? 'h1' : /^Heading ?2$/i.test(style) ? 'h2' : /^Heading ?[3-9]$/i.test(style) ? 'h3' : list ? 'li' : /^Quote/i.test(style) ? 'quote' : 'p';
    for (const l of text.split('\n')) blocks.push({ text: l, kind });
  }
  return blocks.filter((b, i, a) => !(b.kind === 'blank' && (i === 0 || a[i - 1].kind === 'blank')));
}
export function pptxSlidesText(slideXmls: string[]): Block[][] {
  return slideXmls.map(x => { const out: Block[] = []; let first = true; for (const p of x.match(/<a:p>[\s\S]*?<\/a:p>/g) ?? []) { const t = dec((p.match(/<a:t>[\s\S]*?<\/a:t>/g) ?? []).map(s => s.replace(/<[^>]+>/g, '')).join('')).trim(); if (!t) continue; out.push({ text: t, kind: first ? 'h1' : /<a:buChar|<a:buAutoNum|lvl="/.test(p) ? 'li' : 'p' }); first = false; } return out; });
}
