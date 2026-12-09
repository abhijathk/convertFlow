// Pixel operations used by the image editor. Pure functions on RGBA arrays (testable without a canvas).

export interface Adjust { brightness: number; contrast: number; saturation: number; hue: number; sharpen: number; grayscale: boolean; sepia: boolean; invert: boolean }
export const NEUTRAL: Adjust = { brightness: 0, contrast: 0, saturation: 0, hue: 0, sharpen: 0, grayscale: false, sepia: false, invert: false };
export const isNeutral = (a: Adjust) => Object.entries(NEUTRAL).every(([k, v]) => (a as unknown as Record<string, unknown>)[k] === v);

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Brightness/contrast/saturation/hue plus grayscale, sepia, invert — in place. */
export function adjustPixels(d: Uint8ClampedArray, a: Adjust): void {
  const br = (a.brightness / 100) * 255, ct = a.contrast / 100, cf = ct >= 0 ? 1 / (1 - Math.min(ct, 0.99)) : 1 + ct, sat = 1 + a.saturation / 100;
  const hr = (a.hue * Math.PI) / 180, cos = Math.cos(hr), sin = Math.sin(hr);
  // hue rotation matrix (luma-preserving, as used by CSS hue-rotate)
  const m = [0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928, 0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.140, 0.072 - cos * 0.072 - sin * 0.283, 0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072];
  const doHue = a.hue !== 0;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    if (doHue) { const nr = m[0] * r + m[1] * g + m[2] * b, ng = m[3] * r + m[4] * g + m[5] * b, nb = m[6] * r + m[7] * g + m[8] * b; r = nr; g = ng; b = nb; }
    if (a.saturation !== 0) { const l = 0.299 * r + 0.587 * g + 0.114 * b; r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
    if (a.contrast !== 0) { r = (r - 128) * cf + 128; g = (g - 128) * cf + 128; b = (b - 128) * cf + 128; }
    if (a.brightness !== 0) { r += br; g += br; b += br; }
    if (a.grayscale) { const l = 0.299 * r + 0.587 * g + 0.114 * b; r = g = b = l; }
    if (a.sepia) { const nr = 0.393 * r + 0.769 * g + 0.189 * b, ng = 0.349 * r + 0.686 * g + 0.168 * b, nb = 0.272 * r + 0.534 * g + 0.131 * b; r = nr; g = ng; b = nb; }
    if (a.invert) { r = 255 - r; g = 255 - g; b = 255 - b; }
    d[i] = clamp(r); d[i + 1] = clamp(g); d[i + 2] = clamp(b);
  }
}

/** Separable box blur (3 passes ≈ Gaussian) on a region of an RGBA image. Returns a new array. */
export function boxBlur(src: Uint8ClampedArray, w: number, h: number, radius: number): Uint8ClampedArray {
  const r = Math.max(0, Math.round(radius)); if (!r) return Uint8ClampedArray.from(src);
  let a = Uint8ClampedArray.from(src), b = new Uint8ClampedArray(src.length);
  const pass = (from: Uint8ClampedArray, to: Uint8ClampedArray, horizontal: boolean) => {
    const len = horizontal ? w : h, lines = horizontal ? h : w, win = r * 2 + 1;
    for (let l = 0; l < lines; l++) for (let c = 0; c < 4; c++) {
      const at = (i: number) => (horizontal ? (l * w + i) : (i * w + l)) * 4 + c; let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[at(Math.min(len - 1, Math.max(0, i)))];
      for (let i = 0; i < len; i++) { to[at(i)] = sum / win; sum += from[at(Math.min(len - 1, i + r + 1))] - from[at(Math.max(0, i - r))]; }
    }
  };
  for (let n = 0; n < 3; n++) { pass(a, b, true); pass(b, a, false); }
  return a;
}

/** Unsharp-style sharpen: original + amount × (original − blurred). In place. */
export function sharpen(d: Uint8ClampedArray, w: number, h: number, amount: number): void {
  if (amount <= 0) return; const blur = boxBlur(d, w, h, 1), k = amount / 100 * 1.5;
  for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = clamp(d[i + c] + k * (d[i + c] - blur[i + c]));
}

/** Pixelate a rectangle into square blocks (in place). */
export function pixelate(d: Uint8ClampedArray, w: number, h: number, x: number, y: number, rw: number, rh: number, block: number): void {
  const bs = Math.max(2, Math.round(block)), x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y)), x1 = Math.min(w, Math.ceil(x + rw)), y1 = Math.min(h, Math.ceil(y + rh));
  for (let by = y0; by < y1; by += bs) for (let bx = x0; bx < x1; bx += bs) {
    let r = 0, g = 0, b = 0, n = 0; const ex = Math.min(x1, bx + bs), ey = Math.min(y1, by + bs);
    for (let yy = by; yy < ey; yy++) for (let xx = bx; xx < ex; xx++) { const i = (yy * w + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
    for (let yy = by; yy < ey; yy++) for (let xx = bx; xx < ex; xx++) { const i = (yy * w + xx) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; }
  }
}

/** Blur only a rectangle (in place). */
export function blurRegion(d: Uint8ClampedArray, w: number, h: number, x: number, y: number, rw: number, rh: number, radius: number): void {
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y)), x1 = Math.min(w, Math.ceil(x + rw)), y1 = Math.min(h, Math.ceil(y + rh)), cw = x1 - x0, ch = y1 - y0; if (cw < 1 || ch < 1) return;
  const crop = new Uint8ClampedArray(cw * ch * 4); for (let yy = 0; yy < ch; yy++) crop.set(d.subarray(((y0 + yy) * w + x0) * 4, ((y0 + yy) * w + x1) * 4), yy * cw * 4);
  const out = boxBlur(crop, cw, ch, radius); for (let yy = 0; yy < ch; yy++) d.set(out.subarray(yy * cw * 4, (yy + 1) * cw * 4), ((y0 + yy) * w + x0) * 4);
}

export interface Rect { x: number; y: number; w: number; h: number }
/** Normalise a drag into a rectangle clamped to the image, optionally locked to an aspect ratio (w/h). */
export function dragRect(x0: number, y0: number, x1: number, y1: number, iw: number, ih: number, aspect?: number): Rect {
  let dx = x1 - x0, dy = y1 - y0;
  if (aspect && aspect > 0) { const ax = Math.abs(dx), ay = Math.abs(dy); if (ax / (ay || 1) > aspect) dx = Math.sign(dx || 1) * ay * aspect; else dy = Math.sign(dy || 1) * (ax / aspect); }
  let ex = x0 + dx, ey = y0 + dy;
  const cx = Math.min(iw, Math.max(0, ex)), cy = Math.min(ih, Math.max(0, ey));
  if (aspect && aspect > 0 && (cx !== ex || cy !== ey)) { const sx = Math.abs(cx - x0), sy = Math.abs(cy - y0); const s = Math.min(sx, sy * aspect); ex = x0 + Math.sign(dx || 1) * s; ey = y0 + Math.sign(dy || 1) * (s / aspect); } else { ex = cx; ey = cy; }
  return { x: Math.min(x0, ex), y: Math.min(y0, ey), w: Math.abs(ex - x0), h: Math.abs(ey - y0) };
}
