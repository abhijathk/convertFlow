// Reusable simulation kits: full-canvas charts, scalar/vector field renderers, field-line tracing and grid helpers.
import type { DrawEnv, SimDef, Theme, Values, Plot } from './types';
import { heat, diverge, text } from './gfx';
import { sim } from './build';

export interface Curve { x: number[]; y: number[]; label?: string; color?: string; dash?: boolean; points?: boolean; width?: number }
export interface Mark { x: number; y: number; label?: string; color?: string }
export interface ChartSpec {
  curves: Curve[]; xLabel?: string; yLabel?: string; title?: string; xRange?: [number, number]; yRange?: [number, number]; logx?: boolean; logy?: boolean;
  marks?: Mark[]; vlines?: { x: number; label?: string; color?: string }[]; hlines?: { y: number; label?: string; color?: string }[]; equalAspect?: boolean; legend?: boolean; fill?: { x: number[]; y1: number[]; y2: number[]; color: string }[];
}
export const linspace = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
export const logspace = (a: number, b: number, n: number) => linspace(Math.log10(a), Math.log10(b), n).map(v => 10 ** v);
export const mapx = (xs: number[], f: (x: number) => number) => xs.map(f);
function nice(a: number, b: number, n = 6): number[] { const span = b - a || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw) ?? mag, out: number[] = []; for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + step * 1e-9; v += step) out.push(+v.toPrecision(10)); return out; }
const tick = (v: number) => (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(0) : String(+v.toPrecision(4)));
/** Draw a complete chart filling the canvas. */
export function drawChart(e: DrawEnv, spec: ChartSpec) {
  const { c, w, h, theme: th } = e, L = 62, R = 18, T = spec.title ? 34 : 18, B = 46; const tx = (v: number) => (spec.logx ? Math.log10(Math.max(v, 1e-300)) : v), ty = (v: number) => (spec.logy ? Math.log10(Math.max(v, 1e-300)) : v);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const cv of spec.curves) for (let i = 0; i < cv.x.length; i++) { const x = tx(cv.x[i]), y = ty(cv.y[i]); if (Number.isFinite(x) && Number.isFinite(y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  for (const m of spec.marks ?? []) { x0 = Math.min(x0, tx(m.x)); x1 = Math.max(x1, tx(m.x)); y0 = Math.min(y0, ty(m.y)); y1 = Math.max(y1, ty(m.y)); }
  if (spec.xRange) { x0 = tx(spec.xRange[0]); x1 = tx(spec.xRange[1]); } if (spec.yRange) { y0 = ty(spec.yRange[0]); y1 = ty(spec.yRange[1]); }
  if (!Number.isFinite(x0)) { x0 = 0; x1 = 1; } if (!Number.isFinite(y0)) { y0 = 0; y1 = 1; } if (x1 - x0 < 1e-12) { x0 -= 1; x1 += 1; } if (y1 - y0 < 1e-12) { y0 -= 1; y1 += 1; }
  if (!spec.yRange) { const pad = (y1 - y0) * 0.07; y0 -= pad; y1 += pad; }
  if (spec.equalAspect) { const sx = (w - L - R) / (x1 - x0), sy = (h - T - B) / (y1 - y0), s = Math.min(sx, sy), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; x0 = cx - (w - L - R) / (2 * s); x1 = cx + (w - L - R) / (2 * s); y0 = cy - (h - T - B) / (2 * s); y1 = cy + (h - T - B) / (2 * s); }
  const X = (v: number) => L + ((tx(v) - x0) / (x1 - x0)) * (w - L - R), Y = (v: number) => T + (1 - (ty(v) - y0) / (y1 - y0)) * (h - T - B);
  c.font = '11px system-ui, sans-serif'; c.lineWidth = 1;
  const xt = spec.logx ? decades(x0, x1) : nice(x0, x1).map(v => v), yt = spec.logy ? decades(y0, y1) : nice(y0, y1);
  c.textAlign = 'right'; c.textBaseline = 'middle'; for (const v of yt) { const val = spec.logy ? 10 ** v : v, py = T + (1 - (v - y0) / (y1 - y0)) * (h - T - B); c.strokeStyle = th.grid; c.beginPath(); c.moveTo(L, py); c.lineTo(w - R, py); c.stroke(); c.fillStyle = th.dim; c.fillText(tick(val), L - 6, py); }
  c.textAlign = 'center'; c.textBaseline = 'top'; for (const v of xt) { const val = spec.logx ? 10 ** v : v, px = L + ((v - x0) / (x1 - x0)) * (w - L - R); c.strokeStyle = th.grid; c.beginPath(); c.moveTo(px, T); c.lineTo(px, h - B); c.stroke(); c.fillStyle = th.dim; c.fillText(tick(val), px, h - B + 5); }
  c.strokeStyle = th.dim; c.strokeRect(L, T, w - L - R, h - T - B);
  c.save(); c.beginPath(); c.rect(L, T, w - L - R, h - T - B); c.clip();
  for (const f of spec.fill ?? []) { c.beginPath(); f.x.forEach((x, i) => (i ? c.lineTo(X(x), Y(f.y1[i])) : c.moveTo(X(x), Y(f.y1[i])))); for (let i = f.x.length - 1; i >= 0; i--) c.lineTo(X(f.x[i]), Y(f.y2[i])); c.closePath(); c.fillStyle = f.color; c.fill(); }
  for (const v of spec.vlines ?? []) { c.strokeStyle = v.color ?? th.dim; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(X(v.x), T); c.lineTo(X(v.x), h - B); c.stroke(); c.setLineDash([]); if (v.label) { c.fillStyle = v.color ?? th.dim; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText(v.label, X(v.x) + 4, T + 4); } }
  for (const v of spec.hlines ?? []) { c.strokeStyle = v.color ?? th.dim; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(L, Y(v.y)); c.lineTo(w - R, Y(v.y)); c.stroke(); c.setLineDash([]); if (v.label) { c.fillStyle = v.color ?? th.dim; c.textAlign = 'left'; c.textBaseline = 'bottom'; c.fillText(v.label, L + 6, Y(v.y) - 3); } }
  const pal = [th.accent, th.a2, th.a3, th.a4, '#ff9f4a', '#7ad7f0', '#c7e86b'];
  spec.curves.forEach((cv, k) => { const col = cv.color ?? pal[k % pal.length]; if (cv.points) { c.fillStyle = col; for (let i = 0; i < cv.x.length; i++) if (Number.isFinite(cv.y[i])) c.fillRect(X(cv.x[i]) - 1.5, Y(cv.y[i]) - 1.5, 3, 3); return; } c.beginPath(); let on = false; for (let i = 0; i < cv.x.length; i++) { const px = X(cv.x[i]), py = Y(cv.y[i]); if (!Number.isFinite(px) || !Number.isFinite(py) || Math.abs(py) > 1e5) { on = false; continue; } on ? c.lineTo(px, py) : c.moveTo(px, py); on = true; } c.strokeStyle = col; c.lineWidth = cv.width ?? 2; c.setLineDash(cv.dash ? [6, 4] : []); c.stroke(); c.setLineDash([]); });
  c.restore();
  for (const m of spec.marks ?? []) { c.beginPath(); c.arc(X(m.x), Y(m.y), 5, 0, 7); c.fillStyle = m.color ?? th.bad; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1; c.stroke(); if (m.label) { c.fillStyle = th.fg; c.textAlign = 'left'; c.textBaseline = 'bottom'; c.fillText(m.label, X(m.x) + 8, Y(m.y) - 4); } }
  c.fillStyle = th.fg; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; if (spec.xLabel) c.fillText(spec.xLabel, (L + w - R) / 2, h - 8); if (spec.title) { c.font = '600 13px system-ui, sans-serif'; c.fillText(spec.title, (L + w - R) / 2, 20); c.font = '11px system-ui, sans-serif'; }
  if (spec.yLabel) { c.save(); c.translate(14, (T + h - B) / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText(spec.yLabel, 0, 0); c.restore(); }
  const labelled = spec.curves.filter(cv => cv.label); if (labelled.length && spec.legend !== false) { let ly = T + 10; c.textAlign = 'left'; c.textBaseline = 'middle'; labelled.forEach((cv, k) => { const col = cv.color ?? pal[spec.curves.indexOf(cv) % pal.length], lx = w - R - 150; c.fillStyle = 'rgba(15,19,25,0.7)'; c.fillRect(lx - 4, ly - 8, 150, 16); c.strokeStyle = col; c.lineWidth = 2.5; c.setLineDash(cv.dash ? [5, 3] : []); c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + 22, ly); c.stroke(); c.setLineDash([]); c.fillStyle = th.fg; c.fillText(cv.label!, lx + 28, ly); ly += 17; void k; }); }
}
function decades(a: number, b: number): number[] { const out: number[] = []; for (let v = Math.ceil(a); v <= Math.floor(b); v++) out.push(v); return out.length ? out : [Math.round((a + b) / 2)]; }
type ChartOpts<S> = Omit<SimDef<S>, 'init' | 'draw' | 'step' | 'world'> & { spec: (p: Values) => ChartSpec; extra?: (p: Values) => [string, string][]; plots?: Plot[] };
/** A parameter-driven static chart: redraws whenever a slider moves. */
export function chartSim(d: ChartOpts<Values>): SimDef<Values> { const { spec, extra, ...rest } = d; return sim<Values>({ ...rest, world: { width: 10, aspect: 16 / 10 }, init: p => p, draw: (e, _s, p) => drawChart(e, spec(p)), readouts: extra ? (_s, p) => extra(p) : undefined, onParams: () => {} }); }
/** Evaluate a function on a grid and paint it as a heat map (low resolution scaled up for speed). */
export function heatmap(e: DrawEnv, f: (x: number, y: number) => number, o: { vmin?: number; vmax?: number; cmap?: 'heat' | 'diverge'; step?: number } = {}) {
  const { c, cam, w, h } = e, step = o.step ?? 4, nx = Math.ceil(w / step), ny = Math.ceil(h / step), img = c.createImageData(nx, ny), d = img.data; const vals = new Float32Array(nx * ny); let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = f(cam.wx(i * step), cam.wy(j * step)); vals[j * nx + i] = v; if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  const vmin = o.vmin ?? lo, vmax = o.vmax ?? hi; for (let k = 0; k < vals.length; k++) { const t = (vals[k] - vmin) / (vmax - vmin || 1), [r, g, b] = o.cmap === 'diverge' ? diverge(t * 2 - 1) : heat(t); d[4 * k] = r; d[4 * k + 1] = g; d[4 * k + 2] = b; d[4 * k + 3] = 255; }
  const off = typeof document !== 'undefined' ? document.createElement('canvas') : null; if (!off) return; off.width = nx; off.height = ny; const octx = off.getContext('2d'); if (!octx) return; octx.putImageData(img, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(off, 0, 0, nx * step, ny * step);
}
/** Trace a field line from (x, y) through vector field F, returning the points. */
export function fieldLine(F: (x: number, y: number) => [number, number], x: number, y: number, o: { step?: number; n?: number; stop?: (x: number, y: number) => boolean; dir?: 1 | -1 } = {}): [number, number][] {
  const pts: [number, number][] = [[x, y]], h = (o.step ?? 0.05) * (o.dir ?? 1); for (let i = 0; i < (o.n ?? 600); i++) { const [a, b] = F(x, y), m = Math.hypot(a, b); if (m < 1e-9 || !Number.isFinite(m)) break; const k1 = [a / m, b / m], [a2, b2] = F(x + 0.5 * h * k1[0], y + 0.5 * h * k1[1]), m2 = Math.hypot(a2, b2) || 1; x += (h * a2) / m2; y += (h * b2) / m2; pts.push([x, y]); if (o.stop?.(x, y)) break; if (Math.abs(x) > 200 || Math.abs(y) > 200) break; } return pts;
}
export const label = (c: CanvasRenderingContext2D, s: string, x: number, y: number, th: Theme, size = 12) => text(c, s, x, y, th.fg, size);
const offscreen = new Map<string, HTMLCanvasElement>();
/** Paint a scalar grid (row-major nx × ny) into the rectangle (px, py, pw, ph) in screen pixels. Values are mapped from [−vmax, vmax] (diverging) or [0, vmax] (heat). */
export function paintGrid(c: CanvasRenderingContext2D, vals: ArrayLike<number>, nx: number, ny: number, px: number, py: number, pw: number, ph: number, vmax: number, cmap: 'diverge' | 'heat' = 'diverge', smooth = true) {
  if (typeof document === 'undefined') return; const key = `${nx}x${ny}`; let off = offscreen.get(key); if (!off) { off = document.createElement('canvas'); off.width = nx; off.height = ny; offscreen.set(key, off); } const oc = off.getContext('2d'); if (!oc) return; const img = oc.createImageData(nx, ny), d = img.data;
  for (let k = 0; k < nx * ny; k++) { const v = vals[k] / (vmax || 1), [r, g, b] = cmap === 'diverge' ? diverge(v) : heat(v); d[4 * k] = r; d[4 * k + 1] = g; d[4 * k + 2] = b; d[4 * k + 3] = 255; } oc.putImageData(img, 0, 0); c.imageSmoothingEnabled = smooth; c.drawImage(off, px, py, pw, ph);
}
/** Marching squares: line segments (in grid coordinates) of the iso-contour of `vals` (row-major nx × ny) at `level`. */
export function marching(vals: ArrayLike<number>, nx: number, ny: number, level: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [], at = (i: number, j: number) => vals[j * nx + i];
  const lerp = (a: number, b: number) => ((level - a) / (b - a || 1e-30));
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), code = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0); if (code === 0 || code === 15) continue;
    const top: [number, number] = [i + lerp(a, b), j], right: [number, number] = [i + 1, j + lerp(b, c)], bottom: [number, number] = [i + lerp(d, c), j + 1], left: [number, number] = [i, j + lerp(a, d)];
    const seg = (p: [number, number], q: [number, number]) => out.push([p[0], p[1], q[0], q[1]]);
    switch (code) { case 1: case 14: seg(left, bottom); break; case 2: case 13: seg(bottom, right); break; case 3: case 12: seg(left, right); break; case 4: case 11: seg(top, right); break; case 5: seg(left, top); seg(bottom, right); break; case 6: case 9: seg(top, bottom); break; case 7: case 8: seg(left, top); break; case 10: seg(top, right); seg(left, bottom); break; }
  }
  return out;
}
