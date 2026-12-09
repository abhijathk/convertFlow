import { sel, num, chk, ToolError, readBytes } from '../define';
import type { ToolDef } from '../types';
import { combine, member } from '../combine';
import { fileTool } from './security';
import { parseDxf, toSvg, makeView, shapePath, aciColor, type Dxf } from '../dxf-core';
import { human } from '../files-core';

const F = 'files' as const;
const ft = (id: string, extra: Partial<ToolDef>, run: NonNullable<ToolDef['runFiles']>) => fileTool(id, id, 'file', id, run, { accept: '.dxf', ...extra }, F);
async function load(f: File): Promise<Dxf> { const bytes = await readBytes(f); try { return parseDxf(new TextDecoder('utf-8', { fatal: false }).decode(bytes)); } catch (e) { throw new ToolError((e as Error).message); } }
const summary = (d: Dxf) => Object.entries(d.counts).map(([k, v]) => `${k}: ${v}`).join(' · ');
const UNITS: Record<number, string> = { 1: 'inches', 2: 'feet', 4: 'millimetres', 5: 'centimetres', 6: 'metres', 8: 'microinches', 13: 'microns', 14: 'decimetres' };
const themed = (o: Record<string, unknown>) => ({ dark: o.theme === 'dark', mono: !!o.mono, bg: o.theme === 'dark' ? '#111827' : '#ffffff' });

const view = ft('x', { options: [sel('theme', 'Background', [['light', 'Light'], ['dark', 'Dark']]), chk('mono', 'Draw everything in one colour'), num('lw', 'Line width', 1.2, 0.3, 6, 0.1), num('width', 'Preview width (px)', 1200, 400, 4000)] }, async (files, o) => {
  const d = await load(files[0]), svg = toSvg(d, { ...themed(o), width: Number(o.width), lineWidth: Number(o.lw) });
  const layers = [...d.layers].map(([n, l]) => `  ${n.padEnd(22)} ${String(l.count).padStart(5)} shapes   colour ${aciColor(l.color)}`).join('\n'), b = d.bounds!;
  return { text: `${files[0].name}\n${summary(d)}\n\nExtents: ${(b.maxX - b.minX).toFixed(2)} × ${(b.maxY - b.minY).toFixed(2)}${d.units && UNITS[d.units] ? ' ' + UNITS[d.units] : ' drawing units'}\n\nLayers\n${layers}`, html: `<div style="max-width:100%;max-height:480px;overflow:auto;border:1px solid rgba(128,128,128,.3);border-radius:4px;background:${o.theme === 'dark' ? '#111827' : '#fff'}">${svg.replace(/width="[\d.]+" height="[\d.]+"/, 'style="width:100%;height:auto;display:block"')}</div>`, files: [{ name: files[0].name.replace(/\.dxf$/i, '') + '.svg', blob: new Blob([svg], { type: 'image/svg+xml' }) }], stats: [['Shapes', String(d.shapes.length)], ['Layers', String(d.layers.size)], ['File', human(files[0].size)]] };
});
const png = ft('x', { options: [sel('theme', 'Background', [['light', 'Light'], ['dark', 'Dark'], ['clear', 'Transparent']]), chk('mono', 'Draw everything in one colour'), num('width', 'Image width (px)', 2000, 200, 8000), num('lw', 'Line width', 1.5, 0.3, 6, 0.1)] }, async (files, o) => {
  const d = await load(files[0]), w = Number(o.width), svg = toSvg(d, { dark: o.theme === 'dark', mono: !!o.mono, width: w, lineWidth: Number(o.lw) * (w / 1200), bg: o.theme === 'clear' ? undefined : o.theme === 'dark' ? '#111827' : '#ffffff' });
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), img = new Image(); img.src = url; try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new ToolError('The drawing could not be rendered to an image.'); }
  const L = await import('../canvas'), cv = L.makeCanvas(img.naturalWidth || w, img.naturalHeight || w); if (cv.width * cv.height > 60e6) { URL.revokeObjectURL(url); throw new ToolError('That image would be too large — lower the width.'); } L.ctx2d(cv).drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
  const blob = await L.toBlob(cv, 'image/png'); return { text: `${cv.width} × ${cv.height}px · ${human(blob.size)}`, files: [{ name: files[0].name.replace(/\.dxf$/i, '') + '.png', blob }] };
});
const pdf = ft('x', { options: [sel('size', 'Page', [['fit', 'Fit the drawing'], ['A4', 'A4'], ['A3', 'A3'], ['Letter', 'US Letter'], ['Legal', 'Legal']]), sel('orient', 'Orientation', [['auto', 'Automatic'], ['portrait', 'Portrait'], ['landscape', 'Landscape']]), num('margin', 'Margin (mm)', 10, 0, 50), chk('mono', 'Black lines only (best for printing)', true), num('lw', 'Line width (pt)', 0.6, 0.1, 4, 0.1), chk('title', 'Add the file name as a caption')] }, async (files, o) => {
  const P = await import('../pdf-core'), d = await load(files[0]), b = d.bounds!, dw = b.maxX - b.minX || 1, dh = b.maxY - b.minY || 1, m = P.mm(Number(o.margin));
  let pw: number, ph: number; if (o.size === 'fit') { const s = 800 / Math.max(dw, dh); pw = dw * s + m * 2; ph = dh * s + m * 2; } else { [pw, ph] = P.PAGE_SIZES[String(o.size)]; const land = o.orient === 'landscape' || (o.orient === 'auto' && dw > dh); if (land) [pw, ph] = [ph, pw]; }
  const doc = await P.PDFDocument.create(), page = doc.addPage([pw, ph]), font = await doc.embedFont(P.StandardFonts.Helvetica), cap = o.title ? 14 : 0, aw = pw - m * 2, ah = ph - m * 2 - cap, v = makeView(b, aw, 0), sc = Math.min(1, ah / v.height) * 1; const view2 = makeView(b, aw * sc, 0);
  const ox = m + (aw - view2.width) / 2, oy = ph - m - (ah - view2.height) / 2; // top-left of the drawing in PDF space
  for (const s of d.shapes) { if (s.t === 'text') { const p = view2.tf(s.p), size = Math.max(2, s.h * view2.scale); try { page.drawText(P.winAnsi(s.text.split('\n')[0]), { x: ox + p.x, y: oy - p.y, size, font, rotate: P.degrees(s.rot), color: o.mono ? P.rgb(0, 0, 0) : P.hexColor(aciColor(s.color)) }); } catch { /* unsupported glyphs */ } continue; }
    const path = shapePath(s, view2); if (!path) continue; page.drawSvgPath(path, { x: ox, y: oy, borderWidth: Number(o.lw), borderColor: o.mono ? P.rgb(0, 0, 0) : P.hexColor(aciColor(s.color)), borderLineCap: 1 as never }); }
  if (o.title) page.drawText(P.winAnsi(files[0].name), { x: m, y: m * 0.6 + 2, size: 9, font, color: P.rgb(0.35, 0.35, 0.35) });
  const bytes = await doc.save(); return { text: `${d.shapes.length} shapes → 1-page PDF (${human(bytes.length)})\n${summary(d)}`, files: [{ name: files[0].name.replace(/\.dxf$/i, '') + '.pdf', blob: P.pdfBlob(bytes) }], stats: [['Shapes', String(d.shapes.length)], ['Layers', String(d.layers.size)]] };
});
export const dxfTool: ToolDef = combine({ id: 'dxf-tools', name: 'DXF Viewer & Converter', description: 'View a 2D CAD drawing (DXF) with its layers and sizes, and export it as SVG, PNG or a print-ready PDF. ASCII DXF, runs on your device.', icon: 'file', category: F, audience: 'consumer', keywords: ['dxf viewer', 'dxf to pdf', 'dxf to svg', 'dxf to png', 'cad', 'autocad', 'drawing'], accept: '.dxf' }, [member('view', 'View & export SVG', view), member('pdf', 'DXF → PDF', pdf), member('png', 'DXF → PNG', png)]);
