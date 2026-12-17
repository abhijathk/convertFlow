// Picture-based printables: poster tiler (one big picture across several sheets), and pixel-art / colouring pages made from
// a small colour-number grid. Everything here is pure geometry over the print page model; the browser code only decodes the
// photo and cuts tiles (see defs/print3.ts).
import { ToolError } from './define';
import { pageSize, type Page, type Prim } from './print-core';
import * as P from './pattern-core';

const text = (x: number, y: number, s: string, size: number, o: { c?: string; bold?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}): Prim => ({ t: 'text', x, y, s, size, ...o });
const line = (x1: number, y1: number, x2: number, y2: number, w = 0.25, c = '#444'): Prim => ({ t: 'line', x1, y1, x2, y2, w, c });
const label = (col: number, row: number) => String.fromCharCode(65 + (row % 26)) + (col + 1);

// ══ Poster tiler ═══════════════════════════════════════════════════════════
export interface PosterOpts { imgW: number; imgH: number; paper: string; landscape: boolean; margin: number; overlap: number; across?: number; widthMm?: number }
export interface Tile { col: number; row: number; label: string; /** source rectangle in picture pixels */ sx: number; sy: number; sw: number; sh: number; /** where it sits on the sheet, mm */ dx: number; dy: number; dw: number; dh: number }
export interface PosterPlan { cols: number; rows: number; widthMm: number; heightMm: number; sheet: [number, number]; margin: number; overlap: number; tiles: Tile[] }
export function posterPlan(o: PosterOpts): PosterPlan {
  if (!(o.imgW > 0 && o.imgH > 0)) throw new ToolError('That picture has no size.');
  const [pw, ph] = pageSize(o.paper, o.landscape), margin = Math.max(0, Math.min(40, o.margin)), overlap = Math.max(0, Math.min(60, o.overlap));
  const uw = pw - 2 * margin, uh = ph - 2 * margin;
  if (uw <= overlap + 10 || uh <= overlap + 10) throw new ToolError('The margin and overlap leave too little room on the sheet. Reduce them.');
  const stepX = uw - overlap, stepY = uh - overlap;
  let cols: number, widthMm: number;
  if (o.widthMm && o.widthMm > 0) { widthMm = o.widthMm; cols = Math.max(1, Math.ceil((widthMm - overlap) / stepX)); if (widthMm <= uw) cols = 1; }
  else { cols = Math.max(1, Math.min(12, Math.round(o.across ?? 2))); widthMm = cols * uw - (cols - 1) * overlap; }
  const heightMm = (widthMm * o.imgH) / o.imgW, rows = heightMm <= uh ? 1 : Math.ceil((heightMm - overlap) / stepY);
  if (cols * rows > 144) throw new ToolError(`That poster needs ${cols * rows} sheets. Choose a smaller poster or larger paper.`);
  const tiles: Tile[] = [], kx = o.imgW / widthMm, ky = o.imgH / heightMm;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const x0 = col * stepX, y0 = row * stepY, w = Math.min(uw, widthMm - x0), h = Math.min(uh, heightMm - y0);
    if (w <= 0.01 || h <= 0.01) continue;
    tiles.push({ col, row, label: label(col, row), sx: x0 * kx, sy: y0 * ky, sw: w * kx, sh: h * ky, dx: margin, dy: margin, dw: w, dh: h });
  }
  return { cols, rows, widthMm, heightMm, sheet: [pw, ph], margin, overlap, tiles };
}
/** Pages for a poster: an assembly guide, then one sheet per tile with crop marks and a label. `images[i]` is tile i as a data URL. */
export function posterPages(plan: PosterPlan, images: string[], o: { marks: boolean; guide: boolean; title?: string }): Page[] {
  if (images.length !== plan.tiles.length) throw new ToolError('Every tile needs a picture.');
  const [W, H] = plan.sheet, pages: Page[] = [];
  if (o.guide) {
    const prims: Prim[] = [text(W / 2, 16, `${o.title || 'Poster'}: assembly guide`, 6, { anchor: 'middle', bold: true }), text(W / 2, 24, `${plan.cols} × ${plan.rows} sheets, ${(plan.widthMm / 10).toFixed(1)} × ${(plan.heightMm / 10).toFixed(1)} cm when assembled, ${plan.overlap} mm overlap`, 3.6, { anchor: 'middle', c: '#555' })];
    const k = Math.min((W - 30) / plan.cols, (H - 70) / plan.rows), gx = (W - k * plan.cols) / 2, gy = 34;
    for (const t of plan.tiles) { prims.push({ t: 'rect', x: gx + t.col * k, y: gy + t.row * k, w: k, h: k, stroke: '#444', sw: 0.4, fill: '#f3f4f6' }, text(gx + (t.col + 0.5) * k, gy + (t.row + 0.5) * k + 2, t.label, Math.min(10, k * 0.35), { anchor: 'middle', bold: true })); }
    prims.push(text(W / 2, H - 22, 'Print every sheet at 100% (no “fit to page”). Trim the white margins on the top and left edge of each sheet,', 3.2, { anchor: 'middle', c: '#555' }), text(W / 2, H - 17, 'then overlap each sheet on its neighbour using the crop marks, and tape them together from behind.', 3.2, { anchor: 'middle', c: '#555' }));
    pages.push({ w: W, h: H, prims });
  }
  plan.tiles.forEach((t, i) => {
    const prims: Prim[] = [{ t: 'image', x: t.dx, y: t.dy, w: t.dw, h: t.dh, src: images[i] }];
    if (o.marks) {
      const l = Math.min(5, plan.margin * 0.8 || 5), x1 = t.dx, x2 = t.dx + t.dw, y1 = t.dy, y2 = t.dy + t.dh, m = Math.max(plan.margin, 0);
      if (m >= 2) for (const [x, y, sx, sy] of [[x1, y1, -1, -1], [x2, y1, 1, -1], [x1, y2, -1, 1], [x2, y2, 1, 1]] as const) prims.push(line(x, y + sy * 1, x, y + sy * Math.min(l, m)), line(x + sx * 1, y, x + sx * Math.min(l, m), y));
      if (plan.overlap > 0 && t.col > 0) prims.push({ t: 'line', x1: x1 + plan.overlap, y1, x2: x1 + plan.overlap, y2, w: 0.2, c: '#e11d48', dash: [1.5, 1.5] });
      if (plan.overlap > 0 && t.row > 0) prims.push({ t: 'line', x1, y1: y1 + plan.overlap, x2, y2: y1 + plan.overlap, w: 0.2, c: '#e11d48', dash: [1.5, 1.5] });
    }
    prims.push(text(W / 2, H - Math.max(2.5, plan.margin / 3), `${t.label}  (column ${t.col + 1}, row ${t.row + 1})`, 3, { anchor: 'middle', c: '#777' }));
    pages.push({ w: W, h: H, prims });
  });
  return pages;
}

// ══ Quantising a photo to a few colours ═════════════════════════════════════
export interface Quantised { w: number; h: number; palette: P.RGB[]; idx: number[] }
export function quantise(rgba: Uint8ClampedArray, srcW: number, srcH: number, cols: number, rows: number, colours: number): Quantised {
  if (cols < 2 || rows < 2) throw new ToolError('The grid is too small.');
  const cells = P.sampleGrid(rgba, srcW, srcH, cols, rows), palette = P.kmeans(cells, Math.max(2, Math.min(24, colours)));
  const order = palette.map((c, i) => [c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, i] as const).sort((a, b) => b[0] - a[0]).map((x) => x[1]); // light to dark
  const sorted = order.map((i) => palette[i]), idx = P.mapToPalette(cells, cols, rows, sorted, 'none');
  return { w: cols, h: rows, palette: sorted, idx };
}
/** Grid size that keeps the picture's shape, longest side `longest` cells. */
export const gridFor = (srcW: number, srcH: number, longest: number): [number, number] => { const k = longest / Math.max(srcW, srcH); return [Math.max(2, Math.round(srcW * k)), Math.max(2, Math.round(srcH * k))]; };

// ══ Pixel-art pages ════════════════════════════════════════════════════════
export const BLANK = -1;
export interface PixelOpts { paper: string; landscape: boolean; title?: string; mode: 'number' | 'colour' | 'both'; margin?: number }
function legend(prims: Prim[], palette: P.RGB[], counts: number[], x: number, y: number, w: number): number {
  let cy = y; const cols = Math.max(1, Math.floor(w / 42)), cw = w / cols;
  palette.forEach((c, i) => {
    const cx = x + (i % cols) * cw, ry = y + Math.floor(i / cols) * 7;
    prims.push({ t: 'rect', x: cx, y: ry, w: 5, h: 5, fill: P.toHex(c), stroke: '#333', sw: 0.25 }, text(cx + 7, ry + 3.9, `${i + 1}${counts[i] != null ? `  (${counts[i]})` : ''}`, 3.4));
    cy = ry + 7;
  });
  return cy;
}
export function pixelPages(q: Quantised, o: PixelOpts): Page[] {
  const [W, H] = pageSize(o.paper, o.landscape), m = o.margin ?? 12, counts = P.counts(q.idx.filter((v) => v >= 0), q.palette.length);
  const legendRows = Math.ceil(q.palette.length / Math.max(1, Math.floor((W - 2 * m) / 42))), legendH = legendRows * 7 + 6;
  const cell = Math.min((W - 2 * m) / q.w, (H - 2 * m - 14 - legendH) / q.h);
  if (cell < 1.2) throw new ToolError('This grid is too large for the paper. Use fewer squares or larger paper.');
  const gx = (W - cell * q.w) / 2, gy = m + 12, pages: Page[] = [];
  const build = (kind: 'number' | 'colour'): Page => {
    const prims: Prim[] = [text(W / 2, m + 3, `${o.title || 'Pixel art'}${kind === 'number' ? ': colour by number' : ': finished picture'}`, 6, { anchor: 'middle', bold: true })];
    for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
      const v = q.idx[y * q.w + x]; if (v === BLANK) continue;
      const colour = P.toHex(q.palette[v]);
      prims.push({ t: 'rect', x: gx + x * cell, y: gy + y * cell, w: cell, h: cell, fill: kind === 'colour' ? colour : undefined, stroke: kind === 'colour' ? undefined : '#9ca3af', sw: 0.15 });
      if (kind === 'number' && cell >= 3.2) prims.push(text(gx + (x + 0.5) * cell, gy + (y + 0.5) * cell + cell * 0.14, String(v + 1), Math.min(cell * 0.55, 5), { anchor: 'middle', c: '#374151' }));
    }
    legend(prims, q.palette, counts, m, gy + cell * q.h + 6, W - 2 * m);
    return { w: W, h: H, prims };
  };
  if (o.mode !== 'colour') pages.push(build('number'));
  if (o.mode !== 'number') pages.push(build('colour'));
  return pages;
}
/** An empty grid page for drawing pixel art by hand. */
export function blankPixelPage(cols: number, rows: number, o: { paper: string; landscape: boolean; title?: string; margin?: number }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = o.margin ?? 12, cell = Math.min((W - 2 * m) / cols, (H - 2 * m - 14) / rows);
  if (cell < 1.5) throw new ToolError('This grid is too large for the paper.');
  const gx = (W - cell * cols) / 2, gy = m + 12, prims: Prim[] = [text(W / 2, m + 3, o.title || 'Pixel art grid', 6, { anchor: 'middle', bold: true })];
  for (let i = 0; i <= cols; i++) prims.push(line(gx + i * cell, gy, gx + i * cell, gy + rows * cell, i % 5 === 0 ? 0.3 : 0.12, i % 5 === 0 ? '#6b7280' : '#c7cbd1'));
  for (let j = 0; j <= rows; j++) prims.push(line(gx, gy + j * cell, gx + cols * cell, gy + j * cell, j % 5 === 0 ? 0.3 : 0.12, j % 5 === 0 ? '#6b7280' : '#c7cbd1'));
  return { w: W, h: H, prims };
}

// ══ Colouring pages ═══════════════════════════════════════════════════════
/** Horizontal runs of set cells in a w×h edge map, as [x, y, length]. */
export function edgeRuns(edge: Uint8Array, w: number, h: number): [number, number, number][] {
  const runs: [number, number, number][] = [];
  for (let y = 0; y < h; y++) { let x = 0; while (x < w) { if (!edge[y * w + x]) { x++; continue; } let e = x; while (e < w && edge[y * w + e]) e++; runs.push([x, y, e - x]); x = e; } }
  return runs;
}
export interface ColourOpts { paper: string; landscape: boolean; title?: string; numbers: boolean; margin?: number; line?: string }
/** A line drawing of the regions in a picture, optionally with a number in each region and a colour key. */
export function colouringPage(labels: number[], w: number, h: number, regions: { color: number; x: number; y: number; area: number }[], palette: P.RGB[], o: ColourOpts): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = o.margin ?? 12, keyRows = o.numbers ? Math.ceil(palette.length / Math.max(1, Math.floor((W - 2 * m) / 42))) : 0, keyH = o.numbers ? keyRows * 7 + 6 : 0;
  const cell = Math.min((W - 2 * m) / w, (H - 2 * m - 14 - keyH) / h), gx = (W - cell * w) / 2, gy = m + 12;
  const prims: Prim[] = [text(W / 2, m + 3, o.title || 'Colouring page', 6, { anchor: 'middle', bold: true }), { t: 'rect', x: gx, y: gy, w: cell * w, h: cell * h, stroke: o.line ?? '#222', sw: 0.5 }];
  for (const [x, y, n] of edgeRuns(P.outline(labels, w, h), w, h)) prims.push({ t: 'rect', x: gx + x * cell, y: gy + y * cell, w: n * cell, h: cell, fill: o.line ?? '#222' });
  if (o.numbers) {
    for (const r of regions) if (r.area * cell * cell >= 20) prims.push(text(gx + (r.x + 0.5) * cell, gy + (r.y + 0.5) * cell + cell * 0.3, String(r.color + 1), Math.max(2.4, Math.min(5, Math.sqrt(r.area) * cell * 0.35)), { anchor: 'middle', c: '#555' }));
    legend(prims, palette, [], m, gy + cell * h + 6, W - 2 * m);
  }
  return { w: W, h: H, prims };
}
/** Regions and outline from a quantised picture, merging specks smaller than `minArea` cells. */
export function regionsOf(q: Quantised, minArea: number) { const r = P.paintByNumbers(q.idx, q.w, q.h, Math.max(1, minArea)); return { labels: r.labels, regions: r.regions }; }
