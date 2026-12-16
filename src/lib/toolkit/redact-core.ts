// Redaction on RGBA pixel buffers: black-out, pixelate and blur a rectangle. The pixels are replaced, so the original
// detail cannot be recovered from the exported image.
import { ToolError } from './define';

export interface Rect { x: number; y: number; w: number; h: number }
export type Mode = 'black' | 'pixelate' | 'blur';
export function clampRect(r: Rect, w: number, h: number): Rect | null {
  const x0 = Math.max(0, Math.floor(Math.min(r.x, r.x + r.w))), y0 = Math.max(0, Math.floor(Math.min(r.y, r.y + r.h))), x1 = Math.min(w, Math.ceil(Math.max(r.x, r.x + r.w))), y1 = Math.min(h, Math.ceil(Math.max(r.y, r.y + r.h)));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
export function blackout(d: Uint8ClampedArray, w: number, h: number, rect: Rect) { const r = clampRect(rect, w, h); if (!r) return; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const o = (y * w + x) * 4; d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = 255; } }
/** Replaces each `block × block` tile with its average colour. */
export function pixelate(d: Uint8ClampedArray, w: number, h: number, rect: Rect, block: number) {
  const r = clampRect(rect, w, h); if (!r) return; if (!(block >= 2)) throw new ToolError('Block size must be at least 2 pixels.');
  for (let by = r.y; by < r.y + r.h; by += block) for (let bx = r.x; bx < r.x + r.w; bx += block) {
    const x1 = Math.min(bx + block, r.x + r.w), y1 = Math.min(by + block, r.y + r.h); let s = [0, 0, 0, 0], n = 0;
    for (let y = by; y < y1; y++) for (let x = bx; x < x1; x++) { const o = (y * w + x) * 4; s[0] += d[o]; s[1] += d[o + 1]; s[2] += d[o + 2]; s[3] += d[o + 3]; n++; }
    const a = s.map((v) => Math.round(v / n));
    for (let y = by; y < y1; y++) for (let x = bx; x < x1; x++) { const o = (y * w + x) * 4; d[o] = a[0]; d[o + 1] = a[1]; d[o + 2] = a[2]; d[o + 3] = a[3]; }
  }
}
/** Three passes of a box blur inside the rectangle, which closely approximates a Gaussian. */
export function blur(d: Uint8ClampedArray, w: number, h: number, rect: Rect, radius: number) {
  const r = clampRect(rect, w, h); if (!r) return; if (!(radius >= 1)) throw new ToolError('Blur radius must be at least 1.');
  const rw = r.w, rh = r.h, buf = new Float32Array(rw * rh * 4), tmp = new Float32Array(rw * rh * 4);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) { const o = ((r.y + y) * w + r.x + x) * 4, p = (y * rw + x) * 4; for (let c = 0; c < 4; c++) buf[p + c] = d[o + c]; }
  const pass = (src: Float32Array, dst: Float32Array, horiz: boolean) => {
    const len = horiz ? rw : rh, lines = horiz ? rh : rw;
    for (let l = 0; l < lines; l++) for (let c = 0; c < 4; c++) {
      const at = (i: number) => (horiz ? (l * rw + i) : (i * rw + l)) * 4 + c; let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += src[at(Math.min(len - 1, Math.max(0, i)))];
      for (let i = 0; i < len; i++) { dst[at(i)] = sum / (2 * radius + 1); sum += src[at(Math.min(len - 1, i + radius + 1))] - src[at(Math.max(0, i - radius))]; }
    }
  };
  for (let k = 0; k < 3; k++) { pass(buf, tmp, true); pass(tmp, buf, false); }
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) { const o = ((r.y + y) * w + r.x + x) * 4, p = (y * rw + x) * 4; for (let c = 0; c < 4; c++) d[o + c] = Math.round(buf[p + c]); }
}
export interface Region extends Rect { mode: Mode; strength: number }
export function applyRegions(d: Uint8ClampedArray, w: number, h: number, regions: Region[]) {
  for (const g of regions) { if (g.mode === 'black') blackout(d, w, h, g); else if (g.mode === 'pixelate') pixelate(d, w, h, g, Math.max(2, Math.round(g.strength))); else blur(d, w, h, g, Math.max(1, Math.round(g.strength))); }
}
