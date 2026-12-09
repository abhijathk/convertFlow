import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import { ToolError } from './define';
import { winAnsi, hexColor, loadPdf } from './pdf-core';

/** Coordinates are PDF points measured from the TOP-LEFT of the page (screen-like). */
export type Op =
  | { page: number; type: 'text'; x: number; y: number; text: string; size: number; color: string; font?: 'Helvetica' | 'Times' | 'Courier' | 'Script' }
  | { page: number; type: 'rect'; x: number; y: number; w: number; h: number; color: string; fill?: boolean; opacity?: number }
  | { page: number; type: 'line'; points: [number, number][]; color: string; width: number }
  | { page: number; type: 'image'; x: number; y: number; w: number; h: number; png: Uint8Array };

export async function applyOps(bytes: Uint8Array | Blob, ops: Op[]): Promise<Uint8Array> {
  const doc = await loadPdf(bytes instanceof Uint8Array ? new Blob([bytes as BlobPart]) : bytes);
  const fonts: Record<string, Awaited<ReturnType<typeof doc.embedFont>>> = {};
  const font = async (k: string) => (fonts[k] ??= await doc.embedFont(k === 'Times' ? StandardFonts.TimesRoman : k === 'Courier' ? StandardFonts.Courier : k === 'Script' ? StandardFonts.TimesRomanItalic : StandardFonts.Helvetica));
  for (const op of ops) {
    if (op.page < 0 || op.page >= doc.getPageCount()) throw new ToolError(`Page ${op.page + 1} does not exist.`);
    const page = doc.getPage(op.page), H = page.getHeight();
    if (op.type === 'rect') page.drawRectangle({ x: op.x, y: H - op.y - op.h, width: op.w, height: op.h, ...(op.fill === false ? { borderColor: hexColor(op.color), borderWidth: 1.5 } : { color: hexColor(op.color) }), opacity: op.opacity ?? 1 });
    else if (op.type === 'text') { const f = await font(op.font ?? 'Helvetica'); winAnsi(op.text).split('\n').forEach((l, i) => page.drawText(l, { x: op.x, y: H - op.y - op.size * (0.9 + i * 1.25), size: op.size, font: f, color: hexColor(op.color) })); }
    else if (op.type === 'line') for (let i = 1; i < op.points.length; i++) page.drawLine({ start: { x: op.points[i - 1][0], y: H - op.points[i - 1][1] }, end: { x: op.points[i][0], y: H - op.points[i][1] }, thickness: op.width, color: hexColor(op.color) });
    else if (op.type === 'image') { const img = await doc.embedPng(op.png); page.drawImage(img, { x: op.x, y: H - op.y - op.h, width: op.w, height: op.h }); }
  }
  return doc.save();
}

export interface PagePlan { src: number; rotate: number }
/** Build a new PDF from an ordered plan: [{src: 0-based source page, rotate: extra degrees}]. */
export async function organize(bytes: Blob, plan: PagePlan[]): Promise<Uint8Array> {
  if (!plan.length) throw new ToolError('Keep at least one page.');
  const src = await loadPdf(bytes), out = await PDFDocument.create();
  const pages = await out.copyPages(src, plan.map(p => p.src));
  pages.forEach((p, i) => { p.setRotation(degrees((((p.getRotation().angle + plan[i].rotate) % 360) + 360) % 360)); out.addPage(p); });
  return out.save();
}

/** Replace pages with pre-rendered (already-redacted) PNGs, keeping the rest untouched. */
export async function replaceWithImages(bytes: Blob, images: Map<number, { png: Uint8Array }>): Promise<Uint8Array> {
  const src = await loadPdf(bytes), out = await PDFDocument.create();
  for (let i = 0; i < src.getPageCount(); i++) {
    const im = images.get(i);
    if (!im) { const [p] = await out.copyPages(src, [i]); out.addPage(p); continue; }
    const { width, height } = src.getPage(i).getSize(), page = out.addPage([width, height]);
    page.drawImage(await out.embedPng(im.png), { x: 0, y: 0, width, height });
  }
  return out.save();
}
export { rgb };
