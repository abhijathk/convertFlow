// Print sheets: label sheets, certificates, rulers and protractors, paper nets, double-sided flashcards, tickets,
// tent cards, bookmarks and signs. All pure: they return Page objects (millimetres, y down) from print-core.
import { ToolError } from './define';
import { pageSize, type Page, type Prim } from './print-core';
import { ellipsize, fitLine, fitText, textWidth, wrap } from './print-text';

type Edge = [number, number, number, number];
const txt = (x: number, y: number, s: string, size: number, o: Partial<Extract<Prim, { t: 'text' }>> = {}): Prim => ({ t: 'text', x, y, s, size, ...o });
const line = (x1: number, y1: number, x2: number, y2: number, w = 0.3, c = '#000', dash?: number[]): Prim => ({ t: 'line', x1, y1, x2, y2, w, c, dash });
const rect = (x: number, y: number, w: number, h: number, o: { stroke?: string; fill?: string; sw?: number } = {}): Prim => ({ t: 'rect', x, y, w, h, ...o });

// ── Label sheets ──
export interface Sheet { id: string; name: string; paper: 'a4' | 'letter'; cols: number; rows: number; w: number; h: number; hgap: number; vgap: number }
export const SHEETS: Sheet[] = [
  { id: 'avery5160', name: 'Avery 5160 / 8160: 30 address labels (Letter)', paper: 'letter', cols: 3, rows: 10, w: 66.675, h: 25.4, hgap: 3.175, vgap: 0 },
  { id: 'avery5162', name: 'Avery 5162: 14 address labels (Letter)', paper: 'letter', cols: 2, rows: 7, w: 101.6, h: 33.867, hgap: 3.175, vgap: 0 },
  { id: 'avery5163', name: 'Avery 5163: 10 shipping labels (Letter)', paper: 'letter', cols: 2, rows: 5, w: 101.6, h: 50.8, hgap: 3.175, vgap: 0 },
  { id: 'avery5164', name: 'Avery 5164: 6 large labels (Letter)', paper: 'letter', cols: 2, rows: 3, w: 101.6, h: 84.667, hgap: 3.175, vgap: 0 },
  { id: 'l7160', name: 'L7160: 21 address labels (A4)', paper: 'a4', cols: 3, rows: 7, w: 63.5, h: 38.1, hgap: 2.5, vgap: 0 },
  { id: 'l7162', name: 'L7162: 16 address labels (A4)', paper: 'a4', cols: 2, rows: 8, w: 99.1, h: 33.9, hgap: 2.5, vgap: 0 },
  { id: 'l7163', name: 'L7163: 14 address labels (A4)', paper: 'a4', cols: 2, rows: 7, w: 99.1, h: 38.1, hgap: 2.5, vgap: 0 },
  { id: 'l7165', name: 'L7165: 8 large labels (A4)', paper: 'a4', cols: 2, rows: 4, w: 99.1, h: 67.7, hgap: 2.5, vgap: 0 },
  { id: 'cards-a4', name: 'Business cards 85 × 55 mm: 10 per A4', paper: 'a4', cols: 2, rows: 5, w: 85, h: 55, hgap: 0, vgap: 0 },
  { id: 'cards-letter', name: 'Business cards 3.5 × 2 in: 10 per Letter', paper: 'letter', cols: 2, rows: 5, w: 88.9, h: 50.8, hgap: 0, vgap: 0 },
  { id: 'name-a4', name: 'Name badges 90 × 60 mm: 8 per A4', paper: 'a4', cols: 2, rows: 4, w: 90, h: 60, hgap: 5, vgap: 5 },
  { id: 'name-letter', name: 'Name badges 3 × 4 in: 6 per Letter', paper: 'letter', cols: 2, rows: 3, w: 101.6, h: 76.2, hgap: 5, vgap: 5 },
];
export const sheetById = (id: string) => SHEETS.find((s) => s.id === id);
/** Label rectangles [x, y, w, h], row by row, with the grid centred on the page (as the manufacturers' templates are). */
export function labelCells(s: Sheet): [number, number, number, number][] {
  const [W, H] = pageSize(s.paper, false), tw = s.cols * s.w + (s.cols - 1) * s.hgap, th = s.rows * s.h + (s.rows - 1) * s.vgap, x0 = (W - tw) / 2, y0 = (H - th) / 2, out: [number, number, number, number][] = [];
  if (x0 < 0 || y0 < 0) throw new ToolError('That label grid does not fit on the paper.');
  for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) out.push([x0 + c * (s.w + s.hgap), y0 + r * (s.h + s.vgap), s.w, s.h]);
  return out;
}
export interface LabelOpts { sheet: Sheet; items: string[]; copies: number; skip: number; align: 'start' | 'middle'; border: boolean; firstBold: boolean; maxSize: number; color: string }
export function labelPages(o: LabelOpts): Page[] {
  if (!o.items.length) throw new ToolError('Add at least one label, one per line. Use | to start a new line inside a label.');
  if (!(o.copies >= 1 && o.copies <= 500) || !(o.skip >= 0)) throw new ToolError('Copies is 1–500, and labels to skip cannot be negative.');
  const cells = labelCells(o.sheet), [W, H] = pageSize(o.sheet.paper, false), pad = Math.min(2.5, o.sheet.h / 8);
  const labels = o.items.flatMap((t) => Array(o.copies).fill(t.split('|').map((l) => l.trim()).filter(Boolean)) as string[][]);
  // one size for the whole sheet so the labels look uniform
  let size = o.maxSize;
  for (const l of labels) { const total = l.join('\n'), f = fitText(total, o.sheet.w - 2 * pad, o.sheet.h - 2 * pad, o.maxSize, 2.5, false, 1.25); size = Math.min(size, f.size); }
  const pages: Page[] = [];
  let slot = o.skip % cells.length, pg = Math.floor(o.skip / cells.length);
  const start = o.skip;
  labels.forEach((l, i) => {
    const n = start + i, p = Math.floor(n / cells.length), cell = cells[n % cells.length];
    while (pages.length <= p) pages.push({ w: W, h: H, prims: [] });
    const [x, y, w, h] = cell, lines = l.flatMap((t) => wrap(t, size, w - 2 * pad)), lh = size * 1.25, top = y + (h - lines.length * lh) / 2 + size * 0.95;
    if (o.border) pages[p].prims.push(rect(x, y, w, h, { stroke: '#bbb', sw: 0.15 }));
    lines.forEach((t, k) => pages[p].prims.push(txt(o.align === 'middle' ? x + w / 2 : x + pad, top + k * lh, t, size, { c: o.color, anchor: o.align, bold: o.firstBold && k === 0 })));
  });
  void slot; void pg;
  return pages;
}

// ── Certificates ──
export type CertStyle = 'classic' | 'modern' | 'simple' | 'ribbon';
export interface CertOpts { paper: string; style: CertStyle; title: string; lead: string; name: string; reason: string; date: string; signer1: string; signer2: string; color: string }
export function certificatePage(o: CertOpts): Page {
  const [W, H] = pageSize(o.paper, true), p: Prim[] = [], cx = W / 2, c = o.color, m = 14;
  if (o.style === 'classic') { p.push(rect(m, m, W - 2 * m, H - 2 * m, { stroke: c, sw: 1.4 }), rect(m + 3, m + 3, W - 2 * m - 6, H - 2 * m - 6, { stroke: c, sw: 0.4 })); for (const [x, y] of [[m + 3, m + 3], [W - m - 3, m + 3], [m + 3, H - m - 3], [W - m - 3, H - m - 3]]) p.push({ t: 'circle', cx: x, cy: y, r: 3, fill: c }); }
  else if (o.style === 'modern') p.push(rect(0, 0, 26, H, { fill: c }), rect(26, 0, 3, H, { fill: '#e5e7eb' }), rect(m + 22, m, W - 2 * m - 22, H - 2 * m, { stroke: '#d1d5db', sw: 0.3 }));
  else if (o.style === 'ribbon') p.push(rect(m, m, W - 2 * m, H - 2 * m, { stroke: c, sw: 0.8 }), rect(m, m, W - 2 * m, 22, { fill: c }));
  else p.push(rect(m, m, W - 2 * m, H - 2 * m, { stroke: c, sw: 0.5 }));
  const left = o.style === 'modern' ? 32 : 0, mid = cx + left / 2, inner = W - 2 * m - 24 - left, ribbon = o.style === 'ribbon';
  const ts = fitLine(o.title, inner, 17, 6, true);
  p.push(txt(mid, ribbon ? m + 14.5 : 54, o.title, ts, { anchor: 'middle', bold: true, c: ribbon ? '#fff' : c }));
  p.push(txt(mid, ribbon ? 66 : 74, o.lead, 5.2, { anchor: 'middle', c: '#444' }));
  const ns = fitLine(o.name || ' ', inner, 17, 6, true), ny = ribbon ? 92 : 98;
  p.push(txt(mid, ny, o.name, ns, { anchor: 'middle', bold: true }), line(mid - Math.min(inner / 2, textWidth(o.name, ns, true) / 2 + 12), ny + 3, mid + Math.min(inner / 2, textWidth(o.name, ns, true) / 2 + 12), ny + 3, 0.4, c));
  const r = fitText(o.reason, inner - 10, 28, 5.2, 3.2, false, 1.35);
  r.lines.forEach((l, i) => p.push(txt(mid, ny + 17 + i * r.size * 1.35, l, r.size, { anchor: 'middle', c: '#333' })));
  const sy = H - m - 24, lw = 52;
  for (const [x, label] of [[mid - 62, o.signer1], [mid + 62, o.signer2]] as [number, string][]) { if (!label) continue; p.push(line(x - lw / 2, sy, x + lw / 2, sy, 0.3), txt(x, sy + 5, ellipsize(label, lw, 3.6), 3.6, { anchor: 'middle', c: '#444' })); }
  if (o.date) p.push(txt(mid, sy - 2, o.date, 4.2, { anchor: 'middle' }), line(mid - 24, sy, mid + 24, sy, 0.3), txt(mid, sy + 5, 'Date', 3.6, { anchor: 'middle', c: '#444' }));
  return { w: W, h: H, prims: p };
}

// ── Rulers and protractors ──
export interface Tick { pos: number; len: number; label?: string }
export function rulerTicks(unit: 'cm' | 'inch', lengthMm: number): Tick[] {
  const out: Tick[] = [];
  if (unit === 'cm') for (let i = 0; i <= Math.floor(lengthMm + 1e-9); i++) out.push({ pos: i, len: i % 10 === 0 ? 8 : i % 5 === 0 ? 6 : 3.5, label: i % 10 === 0 && i > 0 ? String(i / 10) : undefined });
  else for (let i = 0; i * 25.4 / 16 <= lengthMm + 1e-9; i++) out.push({ pos: (i * 25.4) / 16, len: i % 16 === 0 ? 9 : i % 8 === 0 ? 7.5 : i % 4 === 0 ? 6 : i % 2 === 0 ? 4.5 : 3, label: i % 16 === 0 && i > 0 ? String(i / 16) : undefined });
  return out;
}
export function rulerPage(o: { paper: string; landscape: boolean; lengthCm: number; units: 'cm' | 'inch' | 'both' }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), len = o.lengthCm * 10, x0 = (W - len) / 2, p: Prim[] = [];
  if (len > W - 10) throw new ToolError(`A ${o.lengthCm} cm ruler is longer than this paper. Choose a shorter length or landscape.`);
  if (o.lengthCm < 5) throw new ToolError('Make the ruler at least 5 cm long.');
  let y = 20;
  for (const u of o.units === 'both' ? (['cm', 'inch'] as const) : ([o.units] as const)) {
    p.push(rect(x0 - 3, y, len + 6, 24, { stroke: '#000', sw: 0.3, fill: '#fffbe6' }));
    const top = u === 'cm' ? y : y + 24;
    for (const t of rulerTicks(u, len)) { const x = x0 + t.pos; p.push(line(x, top, x, top + (u === 'cm' ? t.len : -t.len), 0.2)); if (t.label) p.push(txt(x, u === 'cm' ? top + 13.5 : top - 11, t.label, 3.6, { anchor: 'middle' })); }
    p.push(txt(x0 + len - 1, u === 'cm' ? y + 20 : y + 6, u === 'cm' ? 'cm' : 'inches', 3.4, { anchor: 'end', c: '#555' }));
    y += 34;
  }
  p.push(line(x0, y + 12, x0 + 100, y + 12, 0.4), line(x0, y + 9, x0, y + 15, 0.4), line(x0 + 100, y + 9, x0 + 100, y + 15, 0.4), txt(x0, y + 22, 'Print at 100% (no “fit to page”). This line must measure exactly 100 mm.', 3.6, { c: '#555' }));
  return { w: W, h: H, prims: p };
}
export const protractorTicks = (): { deg: number; len: number }[] => Array.from({ length: 181 }, (_, d) => ({ deg: d, len: d % 10 === 0 ? 7 : d % 5 === 0 ? 5 : 2.8 }));
export function protractorPage(o: { paper: string; radius: number }): Page {
  const [W, H] = pageSize(o.paper, true), R = o.radius, cx = W / 2, cy = (H + R) / 2 + 6, p: Prim[] = [];
  if (2 * R + 10 > W || R + 30 > H) throw new ToolError('This radius does not fit the paper.');
  if (R < 40) throw new ToolError('Use a radius of at least 40 mm.');
  const pt = (deg: number, r: number): [number, number] => [cx + r * Math.cos((deg * Math.PI) / 180), cy - r * Math.sin((deg * Math.PI) / 180)];
  p.push({ t: 'path', d: `M${cx - R},${cy} A${R},${R} 0 0 1 ${cx + R},${cy} Z`, w: 0.4, c: '#000', fill: '#f0f9ff' }, line(cx - R - 4, cy, cx + R + 4, cy, 0.3), line(cx, cy - 4, cx, cy + 4, 0.4), line(cx - 4, cy, cx + 4, cy, 0.4));
  for (const t of protractorTicks()) { const [x1, y1] = pt(t.deg, R), [x2, y2] = pt(t.deg, R - t.len); p.push(line(x1, y1, x2, y2, 0.15)); if (t.deg % 10 === 0) { const [lx, ly] = pt(t.deg, R - t.len - 3.4), [rx, ry] = pt(t.deg, R - t.len - 9); p.push(txt(lx, ly + 1.2, String(180 - t.deg), 3, { anchor: 'middle' }), txt(rx, ry + 1.2, String(t.deg), 3, { anchor: 'middle', c: '#555' })); } }
  p.push(txt(cx, cy + 10, 'Print at 100%. The baseline should measure ' + (2 * R) + ' mm.', 3.6, { anchor: 'middle', c: '#555' }));
  return { w: W, h: H, prims: p };
}

// ── Paper nets ──
export interface Net { prims: Prim[]; bbox: [number, number, number, number]; area: number; faces: number; folds: number; glues: [Edge, Edge][]; sizeNote: string }
type Pt = [number, number];
const polyArea = (f: Pt[]) => Math.abs(f.reduce((a, [x, y], i) => a + (x * f[(i + 1) % f.length][1] - f[(i + 1) % f.length][0] * y), 0)) / 2;
const key = (a: Pt, b: Pt) => { const r = (v: number) => Math.round(v * 1000); const p = [`${r(a[0])},${r(a[1])}`, `${r(b[0])},${r(b[1])}`].sort(); return p.join('|'); };
function polyNet(faces: Pt[][], tabEdges: Edge[], glues: [Edge, Edge][], sizeNote: string, extra: Prim[] = [], extraArea = 0, extraBox?: [number, number, number, number]): Net {
  const count = new Map<string, number>(), prims: Prim[] = [];
  for (const f of faces) f.forEach((a, i) => { const k = key(a, f[(i + 1) % f.length]); count.set(k, (count.get(k) ?? 0) + 1); });
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity, folds = 0;
  const grow = (x: number, y: number) => { minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); };
  // tabs first so the face outlines draw over them
  for (const e of tabEdges) {
    const [x1, y1, x2, y2] = e, owner = faces.find((f) => f.some((a, i) => key(a, f[(i + 1) % f.length]) === key([x1, y1], [x2, y2])))!, cx = owner.reduce((a, q) => a + q[0], 0) / owner.length, cy = owner.reduce((a, q) => a + q[1], 0) / owner.length;
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L; let nx = -uy, ny = ux;
    if (nx * ((x1 + x2) / 2 - cx) + ny * ((y1 + y2) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
    const d = Math.min(9, L / 2.2), ins = d * 0.7, pts: Pt[] = [[x1, y1], [x1 + nx * d + ux * ins, y1 + ny * d + uy * ins], [x2 + nx * d - ux * ins, y2 + ny * d - uy * ins], [x2, y2]];
    pts.forEach(([x, y]) => grow(x, y));
    prims.push({ t: 'path', d: `M${pts.map((q) => q.map((v) => v.toFixed(3)).join(',')).join(' L')} Z`, w: 0.35, c: '#000', fill: '#eef2f7' });
  }
  for (const f of faces) {
    f.forEach((a, i) => { const b = f[(i + 1) % f.length]; grow(a[0], a[1]); const shared = count.get(key(a, b))! > 1; if (shared) { folds += 0.5; } prims.push(line(a[0], a[1], b[0], b[1], shared ? 0.25 : 0.4, '#000', shared ? [2, 1.5] : undefined)); });
  }
  if (extraBox) { grow(extraBox[0], extraBox[1]); grow(extraBox[2], extraBox[3]); }
  return { prims: [...prims, ...extra], bbox: [minx, miny, maxx, maxy], area: faces.reduce((a, f) => a + polyArea(f), 0) + extraArea, faces: faces.length + (extraArea ? 1 : 0), folds: Math.round(folds), glues, sizeNote };
}
const R4 = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export function cuboidNet(L: number, W: number, H: number): Net {
  const faces = [R4(0, 0, L, W), R4(0, W, L, H), R4(L, W, W, H), R4(L + W, W, L, H), R4(2 * L + W, W, W, H), R4(0, W + H, L, W)];
  const e = (a: number, b: number, c: number, d: number): Edge => [a, b, c, d];
  const glues: [Edge, Edge][] = [[e(0, 0, 0, W), e(2 * L + W, W, 2 * L + 2 * W, W)], [e(L, 0, L, W), e(L, W, L + W, W)], [e(0, 0, L, 0), e(L + W, W, 2 * L + W, W)], [e(0, W + H, 0, 2 * W + H), e(2 * L + W, W + H, 2 * L + 2 * W, W + H)], [e(L, W + H, L, 2 * W + H), e(L, W + H, L + W, W + H)], [e(0, 2 * W + H, L, 2 * W + H), e(L + W, W + H, 2 * L + W, W + H)], [e(2 * L + 2 * W, W, 2 * L + 2 * W, W + H), e(0, W, 0, W + H)]];
  return polyNet(faces, glues.map((g) => g[0]), glues, `${L} × ${W} × ${H} mm`);
}
export function pyramidNet(a: number, h: number): Net {
  const s = Math.hypot(h, a / 2), faces: Pt[][] = [R4(0, 0, a, a), [[0, 0], [a, 0], [a / 2, -s]], [[a, 0], [a, a], [a + s, a / 2]], [[a, a], [0, a], [a / 2, a + s]], [[0, a], [0, 0], [-s, a / 2]]];
  const e = (p: Pt, q: Pt): Edge => [p[0], p[1], q[0], q[1]];
  const glues: [Edge, Edge][] = [[e([a, 0], [a / 2, -s]), e([a, 0], [a + s, a / 2])], [e([a, a], [a + s, a / 2]), e([a, a], [a / 2, a + s])], [e([0, a], [a / 2, a + s]), e([0, a], [-s, a / 2])], [e([0, 0], [-s, a / 2]), e([0, 0], [a / 2, -s])]];
  return polyNet(faces, glues.map((g) => g[0]), glues, `square base ${a} mm, height ${h} mm (slant ${s.toFixed(1)} mm)`);
}
export function prismNet(a: number, L: number): Net {
  const t = (a * Math.sqrt(3)) / 2, faces: Pt[][] = [R4(0, 0, a, L), R4(a, 0, a, L), R4(2 * a, 0, a, L), [[a, 0], [2 * a, 0], [1.5 * a, -t]], [[2 * a, L], [3 * a, L], [2.5 * a, L + t]]];
  const e = (p: Pt, q: Pt): Edge => [p[0], p[1], q[0], q[1]];
  const glues: [Edge, Edge][] = [[e([3 * a, 0], [3 * a, L]), e([0, 0], [0, L])], [e([a, 0], [1.5 * a, -t]), e([0, 0], [a, 0])], [e([2 * a, 0], [1.5 * a, -t]), e([2 * a, 0], [3 * a, 0])], [e([2 * a, L], [2.5 * a, L + t]), e([a, L], [2 * a, L])], [e([3 * a, L], [2.5 * a, L + t]), e([0, L], [a, L])]];
  // the top triangle sits over the middle rectangle, so its free edges meet the first and third rectangles
  glues[1] = [e([a, 0], [1.5 * a, -t]), e([0, 0], [a, 0])]; glues[2] = [e([2 * a, 0], [1.5 * a, -t]), e([2 * a, 0], [3 * a, 0])];
  return polyNet(faces, glues.map((g) => g[0]), glues, `triangle side ${a} mm, length ${L} mm`);
}
export function cylinderNet(r: number, h: number): Net {
  const C = 2 * Math.PI * r, faces = [R4(0, 0, C, h)], glues: [Edge, Edge][] = [[[C, 0, C, h], [0, 0, 0, h]]];
  const extra: Prim[] = [{ t: 'circle', cx: r, cy: -r, r, stroke: '#000', sw: 0.4 }, { t: 'circle', cx: r, cy: h + r, r, stroke: '#000', sw: 0.4 }];
  return polyNet(faces, [glues[0][0]], glues, `radius ${r} mm, height ${h} mm`, extra, 2 * Math.PI * r * r, [0, -2 * r, C, h + 2 * r]);
}
export function coneNet(r: number, h: number): Net {
  const s = Math.hypot(r, h), phi = (2 * Math.PI * r) / s, deg = (phi * 180) / Math.PI, large = phi > Math.PI ? 1 : 0;
  const x1 = s * Math.cos(phi), y1 = s * Math.sin(phi), mid = phi / 2, ccx = (s + r) * Math.cos(mid), ccy = (s + r) * Math.sin(mid);
  const prims: Prim[] = [{ t: 'path', d: `M0,0 L${s},0 A${s},${s} 0 ${large} 1 ${x1.toFixed(3)},${y1.toFixed(3)} Z`, w: 0.4, c: '#000' }, { t: 'circle', cx: ccx, cy: ccy, r, stroke: '#000', sw: 0.4 }];
  const pts: Pt[] = [[0, 0], [s, 0], [x1, y1], [ccx - r, ccy - r], [ccx + r, ccy + r], [s * Math.cos(mid), s * Math.sin(mid)]];
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return { prims, bbox: [Math.min(...xs, -0), Math.min(...ys, 0), Math.max(...xs), Math.max(...ys)], area: (phi / 2) * s * s + Math.PI * r * r, faces: 2, folds: 1, glues: [[[0, 0, s, 0], [0, 0, x1, y1]]], sizeNote: `radius ${r} mm, height ${h} mm, slant ${s.toFixed(1)} mm, sector angle ${deg.toFixed(1)}°` };
}
export type NetKind = 'cube' | 'cuboid' | 'pyramid' | 'prism' | 'cylinder' | 'cone';
export function buildNet(kind: NetKind, a: number, b: number, c: number): Net {
  if (!(a > 0 && b > 0 && c > 0)) throw new ToolError('All sizes must be above zero.');
  switch (kind) { case 'cube': return cuboidNet(a, a, a); case 'cuboid': return cuboidNet(a, b, c); case 'pyramid': return pyramidNet(a, b); case 'prism': return prismNet(a, b); case 'cylinder': return cylinderNet(a, b); case 'cone': return coneNet(a, b); }
}
/** Moves an absolute SVG path (M, L, A, Z) by (dx, dy); an arc's radii and flags stay as they are. */
export function shiftPath(d: string, dx: number, dy: number): string {
  return (d.match(/[MLAZ][^MLAZ]*/gi) ?? []).map((seg) => {
    const cmd = seg[0], n = (seg.slice(1).match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
    if (cmd === 'Z' || cmd === 'z') return 'Z';
    if (cmd === 'A') return `A${n[0]},${n[1]} ${n[2]} ${n[3]} ${n[4]} ${(n[5] + dx).toFixed(3)},${(n[6] + dy).toFixed(3)}`;
    return `${cmd}${(n[0] + dx).toFixed(3)},${(n[1] + dy).toFixed(3)}`;
  }).join(' ');
}
/** Centres the net on the page, shrinking it (and reporting the scale) when it would not fit. */
export function netPage(kind: NetKind, dims: [number, number, number], o: { paper: string; landscape: boolean; title?: string }): { page: Page; scale: number; net: Net } {
  const [W, H] = pageSize(o.paper, o.landscape), build = (k: number) => buildNet(kind, dims[0] * k, dims[1] * k, dims[2] * k);
  let k = 1, net = build(1); const fits = (n: Net, m: number) => n.bbox[2] - n.bbox[0] <= W - 2 * m && n.bbox[3] - n.bbox[1] <= H - 2 * m - 12;
  const tabAllow = 20; // tabs stick out up to ~9 mm each side
  if (!fits({ ...net, bbox: [net.bbox[0] - 0, net.bbox[1], net.bbox[2], net.bbox[3]] }, 8 + tabAllow / 2)) { let lo = 0.05, hi = 1; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; fits(build(mid), 8 + tabAllow / 2) ? (lo = mid) : (hi = mid); } k = lo; net = build(k); }
  const bw = net.bbox[2] - net.bbox[0], bh = net.bbox[3] - net.bbox[1], dx = (W - bw) / 2 - net.bbox[0], dy = (H - bh) / 2 - net.bbox[1] + 4;
  const move = (q: Prim): Prim => q.t === 'line' ? { ...q, x1: q.x1 + dx, x2: q.x2 + dx, y1: q.y1 + dy, y2: q.y2 + dy } : q.t === 'circle' ? { ...q, cx: q.cx + dx, cy: q.cy + dy } : q.t === 'path' ? { ...q, d: shiftPath(q.d, dx, dy) } : q;
  const prims = net.prims.map(move);
  prims.push(txt(W / 2, 10, `${o.title ?? kind}: ${net.sizeNote}${k < 1 ? ` (scaled to ${(k * 100).toFixed(0)}% to fit)` : ''}`, 4, { anchor: 'middle', c: '#444' }), txt(W / 2, H - 8, 'Solid lines: cut. Dashed lines: fold. Grey tabs: glue under the matching edge.', 3.4, { anchor: 'middle', c: '#666' }));
  return { page: { w: W, h: H, prims }, scale: k, net };
}

// ── Double-sided flashcards ──
export interface FlashOpts { paper: string; landscape: boolean; cols: number; rows: number; flip: 'long' | 'short'; maxSize: number; border: boolean; numbers: boolean; color: string }
export function backColumn(col: number, cols: number, landscape: boolean, flip: 'long' | 'short') { return (landscape ? flip === 'short' : flip === 'long') ? cols - 1 - col : col; }
export function flashPages(cards: { front: string; back: string }[], o: FlashOpts): Page[] {
  if (!cards.length) throw new ToolError('Add at least one card.');
  const [W, H] = pageSize(o.paper, o.landscape), m = 8, cw = (W - 2 * m) / o.cols, ch = (H - 2 * m) / o.rows, per = o.cols * o.rows, pages: Page[] = [];
  if (!(o.cols >= 1 && o.rows >= 1)) throw new ToolError('Use at least 1 column and 1 row.');
  const mirrorCols = o.landscape ? o.flip === 'short' : o.flip === 'long';
  for (let s = 0; s < cards.length; s += per) {
    const chunk = cards.slice(s, s + per);
    for (const side of ['front', 'back'] as const) {
      const pr: Prim[] = [];
      chunk.forEach((card, i) => {
        const r = Math.floor(i / o.cols), c = i % o.cols, cc = side === 'back' ? (mirrorCols ? o.cols - 1 - c : c) : c, rr = side === 'back' && !mirrorCols ? o.rows - 1 - r : r, x = m + cc * cw, y = m + rr * ch;
        if (o.border) pr.push(rect(x, y, cw, ch, { stroke: '#999', sw: 0.25 }));
        const f = fitText(card[side], cw - 10, ch - 14, o.maxSize, 3, side === 'front', 1.25), top = y + (ch - f.lines.length * f.size * 1.25) / 2 + f.size * 0.95;
        f.lines.forEach((l, k) => pr.push(txt(x + cw / 2, top + k * f.size * 1.25, l, f.size, { anchor: 'middle', bold: side === 'front', c: side === 'front' ? o.color : '#111' })));
        if (o.numbers) pr.push(txt(x + 3, y + 5, String(s + i + 1), 3, { c: '#888' }));
      });
      pages.push({ w: W, h: H, prims: pr });
    }
  }
  return pages;
}

// ── Tickets ──
export function ticketNumbers(start: number, count: number, digits: number, prefix: string) { if (!(count >= 1 && count <= 2000) || !Number.isInteger(start) || start < 0) throw new ToolError('Start at 0 or more, and make 1–2000 tickets.'); return Array.from({ length: count }, (_, i) => `${prefix}${String(start + i).padStart(digits, '0')}`); }
export function ticketPages(o: { paper: string; event: string; lines: string; numbers: string[]; color: string; cols: number }): Page[] {
  const [W, H] = pageSize(o.paper, false), m = 10, tw = (W - 2 * m) / o.cols, th = 42, per = o.cols * Math.floor((H - 2 * m) / th), pages: Page[] = [];
  o.numbers.forEach((n, i) => {
    const p = Math.floor(i / per); while (pages.length <= p) pages.push({ w: W, h: H, prims: [] });
    const k = i % per, r = Math.floor(k / o.cols), c = k % o.cols, x = m + c * tw, y = m + r * th, stub = 24, pr = pages[p].prims;
    pr.push(rect(x, y, tw, th, { stroke: '#000', sw: 0.3 }), line(x + stub, y, x + stub, y + th, 0.3, '#000', [1.5, 1.5]), rect(x, y, stub, th, { fill: '#f6f6f6' }), rect(x + stub, y, tw - stub, 8, { fill: o.color }));
    pr.push(txt(x + stub + (tw - stub) / 2, y + 5.6, ellipsize(o.event, tw - stub - 6, 4.6, true), 4.6, { anchor: 'middle', bold: true, c: '#fff' }));
    const lh = wrap(o.lines, 3.6, tw - stub - 8); lh.slice(0, 4).forEach((l, j) => pr.push(txt(x + stub + (tw - stub) / 2, y + 16 + j * 4.6, l, 3.6, { anchor: 'middle', c: '#333' })));
    pr.push(txt(x + stub + (tw - stub) - 4, y + th - 5, `No. ${n}`, 5.5, { anchor: 'end', bold: true }), txt(x + stub / 2, y + th / 2 + 1.5, n, 4.8, { anchor: 'middle', bold: true }), txt(x + stub / 2, y + 8, 'STUB', 2.8, { anchor: 'middle', c: '#888' }));
  });
  return pages;
}

// ── Tent cards and bookmarks ──
export function tentCards(names: { top: string; bottom?: string }[], o: { paper: string; cardW: number; cardH: number; color: string; size: number }): Page[] {
  const [W, H] = pageSize(o.paper, false), cols = Math.max(1, Math.floor((W - 10) / o.cardW)), rows = Math.max(1, Math.floor((H - 10) / (2 * o.cardH))), per = cols * rows, pages: Page[] = [];
  if (o.cardW > W - 10 || 2 * o.cardH > H - 10) throw new ToolError('The card does not fit on the paper.');
  const x0 = (W - cols * o.cardW) / 2, y0 = (H - rows * 2 * o.cardH) / 2;
  names.forEach((n, i) => {
    const p = Math.floor(i / per); while (pages.length <= p) pages.push({ w: W, h: H, prims: [] });
    const k = i % per, x = x0 + (k % cols) * o.cardW, y = y0 + Math.floor(k / cols) * 2 * o.cardH, pr = pages[p].prims, fx = x + o.cardW / 2, fy = y + o.cardH;
    pr.push(rect(x, y, o.cardW, 2 * o.cardH, { stroke: '#aaa', sw: 0.2 }), line(x, fy, x + o.cardW, fy, 0.3, '#888', [2, 1.5]));
    const sz = fitLine(n.top, o.cardW - 10, o.size, 5, true);
    const draw = (rot: number) => { const mirror = (px: number, py: number): [number, number] => (rot ? [2 * fx - px, 2 * fy - py] : [px, py]); const [a, b] = mirror(fx, y + o.cardH * 1.62); pr.push(txt(a, b, n.top, sz, { anchor: 'middle', bold: true, c: o.color, rot })); if (n.bottom) { const [c, d] = mirror(fx, y + o.cardH * 1.62 + sz * 0.55 + 3); pr.push(txt(c, d, ellipsize(n.bottom, o.cardW - 10, 5), 5, { anchor: 'middle', c: '#444', rot })); } };
    draw(0); draw(180);
  });
  return pages;
}
export function bookmarkPages(o: { paper: string; title: string; quote: string; color: string; w: number; h: number }): Page {
  const [W, H] = pageSize(o.paper, false), cols = Math.max(1, Math.floor((W - 10) / (o.w + 4))), x0 = (W - cols * o.w - (cols - 1) * 4) / 2, y0 = 12, pr: Prim[] = [];
  if (o.h > H - 24) throw new ToolError('The bookmark is taller than the page.');
  for (let c = 0; c < cols; c++) {
    const x = x0 + c * (o.w + 4); pr.push(rect(x, y0, o.w, o.h, { stroke: '#999', sw: 0.2 }), rect(x, y0, o.w, 14, { fill: o.color }), { t: 'circle', cx: x + o.w / 2, cy: y0 + 6, r: 1.8, fill: '#fff' });
    const f = fitText(o.title, o.w - 8, 24, 7, 4, true, 1.2); f.lines.forEach((l, i) => pr.push(txt(x + o.w / 2, y0 + 28 + i * f.size * 1.2, l, f.size, { anchor: 'middle', bold: true, c: o.color })));
    const q = fitText(o.quote, o.w - 8, o.h - 70, 5, 2.8, false, 1.35); q.lines.forEach((l, i) => pr.push(txt(x + o.w / 2, y0 + 28 + f.lines.length * f.size * 1.2 + 10 + i * q.size * 1.35, l, q.size, { anchor: 'middle', c: '#333' })));
  }
  return { w: W, h: H, prims: pr };
}

// ── Signs and banners ──
export function signPage(o: { paper: string; landscape: boolean; text: string; color: string; border: boolean }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = 16, lines = o.text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new ToolError('Enter the text for the sign.');
  const gap = 1.15; let size = 200;
  while (size > 8 && (lines.some((l) => textWidth(l, size, true) > W - 2 * m) || lines.length * size * gap > H - 2 * m)) size -= 0.5;
  const p: Prim[] = [], total = lines.length * size * gap, top = (H - total) / 2 + size * 0.85;
  if (o.border) p.push(rect(6, 6, W - 12, H - 12, { stroke: o.color, sw: 1.5 }));
  lines.forEach((l, i) => p.push(txt(W / 2, top + i * size * gap, l, size, { anchor: 'middle', bold: true, c: o.color })));
  return { w: W, h: H, prims: p };
}
export function bannerPages(text: string, o: { paper: string; color: string; outline: boolean }): Page[] {
  const chars = [...text.toUpperCase()].filter((c) => c !== '\n');
  if (!chars.length) throw new ToolError('Enter the banner text.');
  if (chars.length > 40) throw new ToolError('A banner can have up to 40 characters.');
  const [W, H] = pageSize(o.paper, true);
  return chars.map((ch) => {
    if (ch === ' ') return { w: W, h: H, prims: [] as Prim[] };
    const capH = 0.72, size = Math.min((H - 40) / capH, (W - 24) / (textWidth(ch, 1, true) || 0.7)), base = (H + size * capH) / 2;
    return { w: W, h: H, prims: [txt(W / 2, base, ch, size, { anchor: 'middle', bold: true, c: o.color }), ...(o.outline ? [rect(5, 5, W - 10, H - 10, { stroke: '#bbb', sw: 0.3 })] : [])] };
  });
}
