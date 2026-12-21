// Small canvas helpers: camera, arrows, springs, axes, colour maps.
import type { Cam, Theme } from './types';
export function makeCam(w: number, h: number, width: number, cx = 0, cy = 0): Cam {
  const scale = w / width; return { cx, cy, width, w, h, scale, sx: x => w / 2 + (x - cx) * scale, sy: y => h / 2 - (y - cy) * scale, wx: px => cx + (px - w / 2) / scale, wy: py => cy - (py - h / 2) / scale };
}
export const readTheme = (el: Element): Theme => {
  const cs = getComputedStyle(el), v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  return { bg: '#0f1319', fg: '#e8edf5', dim: '#8e9ab0', grid: 'rgba(160,175,200,0.14)', accent: v('--accent-dark', v('--accent', '#e5a336')), a2: '#4f9dff', a3: '#46c28e', a4: '#d96fd0', good: '#46c28e', bad: '#ff6b6b' };
};
type C = CanvasRenderingContext2D;
export function line(c: C, cam: Cam, x1: number, y1: number, x2: number, y2: number, color: string, w = 1.5, dash?: number[]) { c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash ?? []); c.beginPath(); c.moveTo(cam.sx(x1), cam.sy(y1)); c.lineTo(cam.sx(x2), cam.sy(y2)); c.stroke(); c.setLineDash([]); }
export function disc(c: C, cam: Cam, x: number, y: number, r: number, fill: string, stroke?: string) { c.beginPath(); c.arc(cam.sx(x), cam.sy(y), Math.max(1, r * cam.scale), 0, Math.PI * 2); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.2; c.stroke(); } }
export function dot(c: C, px: number, py: number, r: number, fill: string) { c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); }
export function circle(c: C, cam: Cam, x: number, y: number, r: number, stroke: string, w = 1.2, dash?: number[]) { c.beginPath(); c.arc(cam.sx(x), cam.sy(y), r * cam.scale, 0, Math.PI * 2); c.strokeStyle = stroke; c.lineWidth = w; c.setLineDash(dash ?? []); c.stroke(); c.setLineDash([]); }
export function arrow(c: C, cam: Cam, x1: number, y1: number, x2: number, y2: number, color: string, w = 2, head = 8) {
  const ax = cam.sx(x1), ay = cam.sy(y1), bx = cam.sx(x2), by = cam.sy(y2), L = Math.hypot(bx - ax, by - ay); if (L < 1) return; const ux = (bx - ax) / L, uy = (by - ay) / L, h = Math.min(head, L * 0.6);
  c.strokeStyle = color; c.fillStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx - ux * h * 0.6, by - uy * h * 0.6); c.stroke(); c.beginPath(); c.moveTo(bx, by); c.lineTo(bx - ux * h - uy * h * 0.45, by - uy * h + ux * h * 0.45); c.lineTo(bx - ux * h + uy * h * 0.45, by - uy * h - ux * h * 0.45); c.closePath(); c.fill();
}
export function spring(c: C, cam: Cam, x1: number, y1: number, x2: number, y2: number, color: string, coils = 10, amp = 0.06, w = 1.6) {
  const ax = cam.sx(x1), ay = cam.sy(y1), bx = cam.sx(x2), by = cam.sy(y2), L = Math.hypot(bx - ax, by - ay); if (L < 2) return; const ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux, A = amp * cam.scale, lead = Math.min(L * 0.12, 14);
  c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + ux * lead, ay + uy * lead); const n = coils * 2; for (let i = 1; i < n; i++) { const f = lead + ((L - 2 * lead) * i) / n, s = i % 2 ? 1 : -1; c.lineTo(ax + ux * f + nx * A * s, ay + uy * f + ny * A * s); } c.lineTo(bx - ux * lead, by - uy * lead); c.lineTo(bx, by); c.stroke();
}
export function text(c: C, s: string, px: number, py: number, color: string, size = 12, align: CanvasTextAlign = 'left', weight = '400') { c.fillStyle = color; c.font = `${weight} ${size}px system-ui, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, px, py); }
export function poly(c: C, cam: Cam, pts: [number, number][], fill?: string, stroke?: string, w = 1.5) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(cam.sx(x), cam.sy(y)) : c.moveTo(cam.sx(x), cam.sy(y)))); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); } }
export function path(c: C, cam: Cam, pts: [number, number][], color: string, w = 1.5, close = false) { if (pts.length < 2) return; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(cam.sx(x), cam.sy(y)) : c.moveTo(cam.sx(x), cam.sy(y)))); if (close) c.closePath(); c.strokeStyle = color; c.lineWidth = w; c.stroke(); }
export function grid(c: C, cam: Cam, th: Theme, step = 1) {
  c.strokeStyle = th.grid; c.lineWidth = 1; c.beginPath(); const x0 = Math.floor(cam.wx(0) / step) * step, x1 = cam.wx(cam.w), y1 = Math.floor(cam.wy(cam.h) / step) * step, y0 = cam.wy(0);
  for (let x = x0; x <= x1; x += step) { c.moveTo(cam.sx(x), 0); c.lineTo(cam.sx(x), cam.h); } for (let y = y1; y <= y0; y += step) { c.moveTo(0, cam.sy(y)); c.lineTo(cam.w, cam.sy(y)); } c.stroke();
}
export function axes(c: C, cam: Cam, th: Theme, labels = true) { c.strokeStyle = th.dim; c.lineWidth = 1; c.beginPath(); c.moveTo(0, cam.sy(0)); c.lineTo(cam.w, cam.sy(0)); c.moveTo(cam.sx(0), 0); c.lineTo(cam.sx(0), cam.h); c.stroke(); if (labels) { text(c, 'x', cam.w - 10, cam.sy(0) - 8, th.dim, 11); text(c, 'y', cam.sx(0) + 10, 10, th.dim, 11); } }
export function ground(c: C, cam: Cam, th: Theme, y = 0) { c.fillStyle = 'rgba(120,140,170,0.18)'; c.fillRect(0, cam.sy(y), cam.w, cam.h - cam.sy(y)); line(c, cam, cam.wx(0), y, cam.wx(cam.w), y, th.dim, 2); }
export function hatch(c: C, cam: Cam, x1: number, x2: number, y: number, th: Theme) { line(c, cam, x1, y, x2, y, th.dim, 2); c.strokeStyle = th.dim; c.lineWidth = 1; c.beginPath(); const step = 0.12; for (let x = x1; x < x2; x += step) { c.moveTo(cam.sx(x), cam.sy(y)); c.lineTo(cam.sx(x - 0.07), cam.sy(y) - 8); } c.stroke(); }
export function trail(c: C, cam: Cam, pts: number[], color: string, w = 1.2) { if (pts.length < 4) return; c.beginPath(); for (let i = 0; i < pts.length; i += 2) (i ? c.lineTo(cam.sx(pts[i]), cam.sy(pts[i + 1])) : c.moveTo(cam.sx(pts[i]), cam.sy(pts[i + 1]))); c.strokeStyle = color; c.lineWidth = w; c.stroke(); }
/** Append to a flat x,y trail, keeping the last `max` points. */
export function pushTrail(t: number[], x: number, y: number, max = 600) { t.push(x, y); if (t.length > max * 2) t.splice(0, t.length - max * 2); }
export const hsl = (h: number, s = 70, l = 55, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;
/** Blue–white–red diverging map for v in [-1, 1]. */
export function diverge(v: number): [number, number, number] { const t = Math.max(-1, Math.min(1, v)); return t < 0 ? [Math.round(255 + t * 180), Math.round(255 + t * 120), 255] : [255, Math.round(255 - t * 150), Math.round(255 - t * 200)]; }
/** Perceptual-ish heat map for v in [0, 1]. */
export function heat(v: number): [number, number, number] { const t = Math.max(0, Math.min(1, v)); const r = Math.min(255, Math.round(255 * Math.min(1, t * 2.2))), g = Math.min(255, Math.round(255 * Math.max(0, Math.min(1, (t - 0.35) * 2.2)))), b = Math.min(255, Math.round(255 * Math.max(0, Math.min(1, (t - 0.75) * 4)) + 60 * (1 - t))); return [r, g, b]; }
/** Visible wavelength (nm) to CSS colour. */
export function wavelengthColor(nm: number, a = 1): string { let r = 0, g = 0, b = 0; if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; } else if (nm < 490) { g = (nm - 440) / 50; b = 1; } else if (nm < 510) { g = 1; b = -(nm - 510) / 20; } else if (nm < 580) { r = (nm - 510) / 70; g = 1; } else if (nm < 645) { r = 1; g = -(nm - 645) / 65; } else if (nm <= 780) r = 1; const f = nm < 420 ? 0.3 + (0.7 * (nm - 380)) / 40 : nm > 700 ? 0.3 + (0.7 * (780 - nm)) / 80 : 1; return `rgba(${Math.round(255 * (r * f) ** 0.8)},${Math.round(255 * (g * f) ** 0.8)},${Math.round(255 * (b * f) ** 0.8)},${a})`; }
