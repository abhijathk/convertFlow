// Document scanner maths: find the page outline in a photo, warp it flat (perspective transform) and enhance it.
// Pure functions on RGBA arrays — unit-tested.

export type Pt = [number, number];
/** Otsu threshold of a grey histogram. */
export function otsu(gray: Uint8Array): number {
  const h = new Array(256).fill(0); for (const v of gray) h[v]++; const total = gray.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * h[i];
  let sB = 0, wB = 0, best = 0, th = 127; for (let t = 0; t < 256; t++) { wB += h[t]; if (!wB) continue; const wF = total - wB; if (!wF) break; sB += t * h[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
  return th;
}
export function toGray(d: Uint8ClampedArray): Uint8Array { const g = new Uint8Array(d.length / 4); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8; return g; }
/**
 * Find the four corners of the largest bright region (a sheet of paper on a darker background). Returns corners in
 * order top-left, top-right, bottom-right, bottom-left, or null if nothing plausible is found.
 */
export function findDocument(gray: Uint8Array, w: number, h: number): Pt[] | null {
  const th = otsu(gray), mask = new Uint8Array(w * h); for (let i = 0; i < mask.length; i++) mask[i] = gray[i] > th ? 1 : 0;
  // largest 4-connected bright component
  const lab = new Int32Array(w * h).fill(-1); let best = -1, bestSize = 0, id = 0;
  for (let s = 0; s < w * h; s++) { if (!mask[s] || lab[s] >= 0) continue; let n = 0; const st = [s]; lab[s] = id; while (st.length) { const p = st.pop()!; n++; const x = p % w, y = (p / w) | 0; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && mask[q] && lab[q] < 0) { lab[q] = id; st.push(q); } } if (n > bestSize) { bestSize = n; best = id; } id++; }
  if (best < 0 || bestSize < w * h * 0.08) return null;
  // extreme points along the diagonals give the corners of a roughly rectangular blob
  let tl: Pt = [0, 0], tr: Pt = [0, 0], br: Pt = [0, 0], bl: Pt = [0, 0], a = Infinity, b = -Infinity, c = -Infinity, d = Infinity;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (lab[y * w + x] !== best) continue; const s = x + y, df = x - y; if (s < a) { a = s; tl = [x, y]; } if (s > c) { c = s; br = [x, y]; } if (df > b) { b = df; tr = [x, y]; } if (df < d) { d = df; bl = [x, y]; } }
  const area = Math.abs((tl[0] * tr[1] - tr[0] * tl[1]) + (tr[0] * br[1] - br[0] * tr[1]) + (br[0] * bl[1] - bl[0] * br[1]) + (bl[0] * tl[1] - tl[0] * bl[1])) / 2;
  if (area < w * h * 0.08) return null;
  return [tl, tr, br, bl];
}
/** Solve the 3×3 homography mapping the unit square-ish destination rectangle onto the source quad. */
export function homography(src: Pt[], dst: Pt[]): number[] {
  const A: number[][] = [], B: number[] = [];
  for (let i = 0; i < 4; i++) { const [x, y] = dst[i], [u, v] = src[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v); }
  // Gaussian elimination
  const n = 8, M = A.map((r, i) => [...r, B[i]]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-12) throw new Error('The corners do not form a valid shape.'); for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
  return [...M.map((r, i) => r[n] / r[i]), 1];
}
/** Warp the quad in `src` to an outW × outH image (bilinear sampling). */
export function warp(src: Uint8ClampedArray, sw: number, sh: number, quad: Pt[], outW: number, outH: number): Uint8ClampedArray {
  const H = homography(quad, [[0, 0], [outW - 1, 0], [outW - 1, outH - 1], [0, outH - 1]]), out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) {
    const den = H[6] * x + H[7] * y + H[8], u = (H[0] * x + H[1] * y + H[2]) / den, v = (H[3] * x + H[4] * y + H[5]) / den;
    const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0, o = (y * outW + x) * 4;
    for (let ch = 0; ch < 4; ch++) {
      const g = (xx: number, yy: number) => src[(Math.min(sh - 1, Math.max(0, yy)) * sw + Math.min(sw - 1, Math.max(0, xx))) * 4 + ch];
      out[o + ch] = (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
    }
  }
  return out;
}
/** “Scanned” look: grey or adaptive black & white (local mean threshold via an integral image), or contrast-stretched colour. */
export function enhance(d: Uint8ClampedArray, w: number, h: number, mode: 'color' | 'gray' | 'bw', strength = 12): Uint8ClampedArray {
  const out = new Uint8ClampedArray(d);
  if (mode === 'color') { const lo = [255, 255, 255], hi = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], d[i + c]); hi[c] = Math.max(hi[c], d[i + c]); } for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = ((d[i + c] - lo[c]) * 255) / Math.max(1, hi[c] - lo[c]); return out; }
  const g = toGray(d);
  if (mode === 'gray') { for (let i = 0; i < g.length; i++) { const v = Math.min(255, Math.max(0, (g[i] - 40) * 1.35)); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; } return out; }
  const I = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  const r = Math.max(4, Math.round(Math.min(w, h) / 30));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1), n = (x1 - x0) * (y1 - y0), mean = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / n; const v = g[y * w + x] < mean - strength ? 0 : 255; out[(y * w + x) * 4] = out[(y * w + x) * 4 + 1] = out[(y * w + x) * 4 + 2] = v; }
  return out;
}
