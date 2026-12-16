// Write print-core pages to a vector PDF with pdf-lib (millimetre page model, y down → PDF points, y up).
import { PDFDocument, StandardFonts, rgb, degrees, LineCapStyle, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Page } from './print-core';

const K = 72 / 25.4;
const col = (hex: string) => { const h = hex.replace('#', ''), f = h.length === 3 ? h.split('').map(c => c + c).join('') : h; return rgb(parseInt(f.slice(0, 2), 16) / 255, parseInt(f.slice(2, 4), 16) / 255, parseInt(f.slice(4, 6), 16) / 255); };
const winAnsi = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\xa0-\xff]/g, '?');

function draw(pg: PDFPage, p: Page, reg: PDFFont, bold: PDFFont) {
  const Y = (y: number) => (p.h - y) * K;
  for (const q of p.prims) switch (q.t) {
    case 'line': pg.drawLine({ start: { x: q.x1 * K, y: Y(q.y1) }, end: { x: q.x2 * K, y: Y(q.y2) }, thickness: q.w * K, color: col(q.c), dashArray: q.dash?.map(d => d * K), lineCap: LineCapStyle.Round }); break;
    case 'rect': pg.drawRectangle({ x: q.x * K, y: Y(q.y + q.h), width: q.w * K, height: q.h * K, color: q.fill ? col(q.fill) : undefined, borderColor: q.stroke ? col(q.stroke) : undefined, borderWidth: q.stroke ? (q.sw ?? 0.3) * K : 0 }); break;
    case 'circle': pg.drawCircle({ x: q.cx * K, y: Y(q.cy), size: q.r * K, color: q.fill ? col(q.fill) : undefined, borderColor: q.stroke ? col(q.stroke) : undefined, borderWidth: q.stroke ? (q.sw ?? 0.3) * K : 0 }); break;
    case 'text': { const f = q.bold ? bold : reg, s = winAnsi(q.s), size = q.size * K, w = f.widthOfTextAtSize(s, size); const off = q.anchor === 'middle' ? w / 2 : q.anchor === 'end' ? w : 0, th = -((q.rot ?? 0) * Math.PI) / 180; pg.drawText(s, { x: q.x * K - off * Math.cos(th), y: Y(q.y) - off * Math.sin(th), size, font: f, color: col(q.c ?? '#000000'), rotate: degrees(-(q.rot ?? 0)) }); break; }
    case 'path': if (q.d) pg.drawSvgPath(q.d, { x: 0, y: p.h * K, scale: K, borderColor: col(q.c), borderWidth: q.w, color: q.fill ? col(q.fill) : undefined, borderLineCap: LineCapStyle.Round }); break;
  }
}
export async function pagesToPdf(pages: Page[], title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create(), reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(title); doc.setCreator('convertFlow'); doc.setProducer('convertFlow');
  for (const p of pages) draw(doc.addPage([p.w * K, p.h * K]), p, reg, bold);
  return doc.save();
}
