// Creative / corrective pixel effects. Pure functions on RGBA data so they can be unit-tested without a canvas.
import { boxBlur, pixelate } from './image-ops';

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
export type RGB = [number, number, number];
export const hexToRgb = (h: string): RGB => { const m = /^#?([0-9a-f]{6})$/i.exec(h.trim()); if (!m) return [0, 0, 0]; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/** 3×3 convolution on RGB (alpha kept). `bias` shifts the result (emboss uses 128). */
export function convolve(src: Uint8ClampedArray, w: number, h: number, k: number[], bias = 0, div = 1): Uint8ClampedArray {
  const out = Uint8ClampedArray.from(src);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const xx = Math.min(w - 1, Math.max(0, x + i)), yy = Math.min(h - 1, Math.max(0, y + j));
      s += src[(yy * w + xx) * 4 + c] * k[(j + 1) * 3 + (i + 1)];
    }
    out[(y * w + x) * 4 + c] = clamp(s / div + bias);
  }
  return out;
}

export function emboss(d: Uint8ClampedArray, w: number, h: number, strength = 1): void {
  const o = convolve(d, w, h, [-2 * strength, -strength, 0, -strength, 1, strength, 0, strength, 2 * strength], 128);
  for (let i = 0; i < d.length; i += 4) { const l = luma(o[i], o[i + 1], o[i + 2]); d[i] = d[i + 1] = d[i + 2] = l; }
}

/** Sobel edge magnitude → white lines on black (or inverted for "pencil" look). */
export function edges(d: Uint8ClampedArray, w: number, h: number, invert = false, gain = 1): void {
  const g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) g[i] = luma(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  const at = (x: number, y: number) => g[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gx = -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) + at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
    const gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
    let m = clamp(Math.hypot(gx, gy) * gain); if (invert) m = 255 - m; const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = m;
  }
}

export function posterize(d: Uint8ClampedArray, levels: number): void {
  const n = Math.max(2, Math.min(64, Math.round(levels))), step = 255 / (n - 1);
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = Math.round(Math.round(d[i + c] / step) * step);
}
export function solarize(d: Uint8ClampedArray, threshold = 128): void { for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) if (d[i + c] > threshold) d[i + c] = 255 - d[i + c]; }
export function threshold(d: Uint8ClampedArray, t = 128, fg: RGB = [255, 255, 255], bg: RGB = [0, 0, 0]): void { for (let i = 0; i < d.length; i += 4) { const c = luma(d[i], d[i + 1], d[i + 2]) >= t ? fg : bg; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } }
export function gamma(d: Uint8ClampedArray, g: number): void { const lut = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) lut[v] = Math.round(255 * Math.pow(v / 255, 1 / Math.max(0.05, g))); for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; } }
/** Map brightness onto a gradient between two colours. */
export function duotone(d: Uint8ClampedArray, dark: RGB, light: RGB): void { for (let i = 0; i < d.length; i += 4) { const t = luma(d[i], d[i + 1], d[i + 2]) / 255; for (let c = 0; c < 3; c++) d[i + c] = Math.round(dark[c] + (light[c] - dark[c]) * t); } }
/** Tint the image toward a colour, keeping luminance. amount 0..1 */
export function colorize(d: Uint8ClampedArray, tint: RGB, amount: number): void { for (let i = 0; i < d.length; i += 4) { const l = luma(d[i], d[i + 1], d[i + 2]) / 255; for (let c = 0; c < 3; c++) d[i + c] = Math.round(d[i + c] * (1 - amount) + tint[c] * l * 1.0 * amount + (l > 0.5 ? (255 - tint[c]) * (l - 0.5) * 2 * amount * 0.5 : 0)); } }
export function vignette(d: Uint8ClampedArray, w: number, h: number, strength = 0.6, size = 0.75): void {
  const cx = w / 2, cy = h / 2, maxD = Math.hypot(cx, cy);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = Math.hypot(x - cx, y - cy) / maxD, f = r <= size * 0.5 ? 1 : 1 - strength * Math.min(1, (r - size * 0.5) / (1 - size * 0.5)) ** 1.6, i = (y * w + x) * 4; d[i] *= f; d[i + 1] *= f; d[i + 2] *= f; }
}
/** Deterministic film grain (seeded) so previews and exports agree. */
export function grain(d: Uint8ClampedArray, amount: number, seed = 1, mono = true): void {
  let s = seed >>> 0 || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 2 * amount; if (mono) { d[i] = clamp(d[i] + n); d[i + 1] = clamp(d[i + 1] + n); d[i + 2] = clamp(d[i + 2] + n); } else { d[i] = clamp(d[i] + n); d[i + 1] = clamp(d[i + 1] + (rnd() - 0.5) * 2 * amount); d[i + 2] = clamp(d[i + 2] + (rnd() - 0.5) * 2 * amount); } }
}
/** Black dots on white; dot radius follows local brightness. Returns a new array. */
export function halftone(d: Uint8ClampedArray, w: number, h: number, cell: number, color = false): Uint8ClampedArray {
  const out = new Uint8ClampedArray(d.length); const cs = Math.max(3, Math.round(cell));
  for (let i = 0; i < out.length; i += 4) { out[i] = out[i + 1] = out[i + 2] = 255; out[i + 3] = 255; }
  for (let by = 0; by < h; by += cs) for (let bx = 0; bx < w; bx += cs) {
    let r = 0, g = 0, b = 0, n = 0; for (let y = by; y < Math.min(h, by + cs); y++) for (let x = bx; x < Math.min(w, bx + cs); x++) { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    r /= n; g /= n; b /= n; const dark = 1 - luma(r, g, b) / 255, rad = Math.sqrt(dark) * cs * 0.72, cx = bx + cs / 2, cy = by + cs / 2, col: RGB = color ? [r, g, b] : [0, 0, 0];
    for (let y = Math.max(0, Math.floor(cy - rad)); y <= Math.min(h - 1, Math.ceil(cy + rad)); y++) for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(w - 1, Math.ceil(cx + rad)); x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad) { const i = (y * w + x) * 4; out[i] = col[0]; out[i + 1] = col[1]; out[i + 2] = col[2]; }
  }
  return out;
}
/** Pencil-sketch: colour-dodge of the grayscale against its blurred inverse. */
export function sketch(d: Uint8ClampedArray, w: number, h: number, radius = 6, color = false): void {
  const gray = new Uint8ClampedArray(d.length); for (let i = 0; i < d.length; i += 4) { const l = luma(d[i], d[i + 1], d[i + 2]); gray[i] = gray[i + 1] = gray[i + 2] = 255 - l; gray[i + 3] = 255; }
  const blur = boxBlur(gray, w, h, radius);
  for (let i = 0; i < d.length; i += 4) { const base = luma(d[i], d[i + 1], d[i + 2]), v = clamp(blur[i] >= 255 ? 255 : (base * 255) / (255 - blur[i])); if (color) { for (let c = 0; c < 3; c++) d[i + c] = clamp((d[i + c] * v) / 255 * 1.1); } else d[i] = d[i + 1] = d[i + 2] = v; }
}
/** Pixel art: block-average then reduce each channel to `levels` steps. Returns a small image to be upscaled with nearest-neighbour. */
export function pixelArt(d: Uint8ClampedArray, w: number, h: number, block: number, levels: number): { data: Uint8ClampedArray; w: number; h: number } {
  const bs = Math.max(1, Math.round(block)), nw = Math.max(1, Math.floor(w / bs)), nh = Math.max(1, Math.floor(h / bs)), out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { let r = 0, g = 0, b = 0, a = 0, n = 0; for (let yy = y * bs; yy < Math.min(h, (y + 1) * bs); yy++) for (let xx = x * bs; xx < Math.min(w, (x + 1) * bs); xx++) { const i = (yy * w + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3]; n++; } const o = (y * nw + x) * 4; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n; }
  if (levels >= 2 && levels < 256) posterize(out, levels);
  return { data: out, w: nw, h: nh };
}
export function pixelateAll(d: Uint8ClampedArray, w: number, h: number, block: number): void { pixelate(d, w, h, 0, 0, w, h, block); }

/** Make a colour transparent with tolerance and soft edge. Returns number of pixels touched. */
export function chromaKey(d: Uint8ClampedArray, key: RGB, tolerance: number, soft = 0): number {
  const tol = Math.max(0, tolerance) * 4.4, sf = Math.max(0, soft) * 4.4 + 1e-6; let n = 0;
  for (let i = 0; i < d.length; i += 4) { const dist = Math.hypot(d[i] - key[0], d[i + 1] - key[1], d[i + 2] - key[2]); if (dist <= tol) { d[i + 3] = 0; n++; } else if (soft > 0 && dist <= tol + sf) { d[i + 3] = Math.round(d[i + 3] * ((dist - tol) / sf)); n++; } }
  return n;
}
/** Remove the background by flood-filling from the edges over pixels close to the border colour (keeps matching colours inside the subject). */
export function floodBackground(d: Uint8ClampedArray, w: number, h: number, tolerance: number, key?: RGB): number {
  const tol = tolerance * 4.4;
  const ref: RGB = key ?? (() => { const pts = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => [d[(y * w + x) * 4], d[(y * w + x) * 4 + 1], d[(y * w + x) * 4 + 2]]); return [0, 1, 2].map(c => Math.round(pts.reduce((s, p) => s + p[c], 0) / 4)) as RGB; })();
  const seen = new Uint8Array(w * h), stack: number[] = []; let n = 0;
  const near = (p: number) => Math.hypot(d[p * 4] - ref[0], d[p * 4 + 1] - ref[1], d[p * 4 + 2] - ref[2]) <= tol;
  const push = (x: number, y: number) => { const p = y * w + x; if (!seen[p] && near(p)) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); } for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) { const p = stack.pop()!, x = p % w, y = (p / w) | 0; d[p * 4 + 3] = 0; n++; if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1); }
  return n;
}
/** Turn a scan/photo of ink on paper into a transparent-background signature in a chosen ink colour. */
export function extractInk(d: Uint8ClampedArray, ink: RGB, sensitivity = 50): void {
  let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { const l = luma(d[i], d[i + 1], d[i + 2]); if (l < lo) lo = l; if (l > hi) hi = l; }
  const paper = hi, range = Math.max(30, hi - lo), cut = (sensitivity / 100) * 0.9 + 0.05;
  for (let i = 0; i < d.length; i += 4) { const dk = (paper - luma(d[i], d[i + 1], d[i + 2])) / range, a = clamp(((dk - (1 - cut) * 0.5) / (cut * 0.5 + 0.0001)) * 255); d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2]; d[i + 3] = a; }
}
/** Rounded-rectangle alpha mask. radius in px; radius ≥ min(w,h)/2 makes a circle/pill. */
export function roundMask(d: Uint8ClampedArray, w: number, h: number, radius: number): void {
  const r = Math.min(radius, Math.min(w, h) / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = Math.max(r - x - 0.5, 0, x + 0.5 - (w - r)), dy = Math.max(r - y - 0.5, 0, y + 0.5 - (h - r)), dist = Math.hypot(dx, dy); if (dist > r + 0.5) d[(y * w + x) * 4 + 3] = 0; else if (dist > r - 0.5) d[(y * w + x) * 4 + 3] = Math.round(d[(y * w + x) * 4 + 3] * (r + 0.5 - dist)); }
}
/** Split an image into a grid of tile rectangles. */
export function gridTiles(w: number, h: number, cols: number, rows: number): { x: number; y: number; w: number; h: number }[] {
  const out = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x0 = Math.round((c * w) / cols), x1 = Math.round(((c + 1) * w) / cols), y0 = Math.round((r * h) / rows), y1 = Math.round(((r + 1) * h) / rows); out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); } return out;
}
/** Centered crop rectangle for an aspect ratio (w/h). */
export function aspectCrop(w: number, h: number, ratio: number, anchorX = 0.5, anchorY = 0.5): { x: number; y: number; w: number; h: number } {
  let cw = w, ch = Math.round(w / ratio); if (ch > h) { ch = h; cw = Math.round(h * ratio); } return { x: Math.round((w - cw) * anchorX), y: Math.round((h - ch) * anchorY), w: cw, h: ch };
}
