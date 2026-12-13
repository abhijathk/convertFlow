// Pixel algorithms for the pattern makers: palettes, grid sampling, quantisation, dithering and paint-by-numbers.
// Pure functions on RGBA arrays (no canvas) so they can be unit-tested.

export type RGB = [number, number, number];
export interface PalColor { name: string; rgb: RGB }
const hx = (h: string): RGB => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const pal = (list: [string, string][]): PalColor[] => list.map(([name, h]) => ({ name, rgb: hx(h) }));
export const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');

export const PALETTES: Record<string, { label: string; colors: PalColor[] }> = {
  bw: { label: 'Black & white', colors: pal([['Black', '000000'], ['White', 'ffffff']]) },
  gray4: { label: '4 greys', colors: pal([['Black', '000000'], ['Dark grey', '555555'], ['Light grey', 'aaaaaa'], ['White', 'ffffff']]) },
  gameboy: { label: 'Game Boy (4 greens)', colors: pal([['Darkest', '0f380f'], ['Dark', '306230'], ['Light', '8bac0f'], ['Lightest', '9bbc0f']]) },
  cga: { label: 'CGA (cyan / magenta)', colors: pal([['Black', '000000'], ['Cyan', '55ffff'], ['Magenta', 'ff55ff'], ['White', 'ffffff']]) },
  pico8: { label: 'PICO-8 (16)', colors: pal([['Black', '000000'], ['Dark blue', '1d2b53'], ['Dark purple', '7e2553'], ['Dark green', '008751'], ['Brown', 'ab5236'], ['Dark grey', '5f574f'], ['Light grey', 'c2c3c7'], ['White', 'fff1e8'], ['Red', 'ff004d'], ['Orange', 'ffa300'], ['Yellow', 'ffec27'], ['Green', '00e436'], ['Blue', '29adff'], ['Lavender', '83769c'], ['Pink', 'ff77a8'], ['Peach', 'ffccaa']]) },
  // LEGO plate colours (RGB values as catalogued by Rebrickable)
  lego: { label: 'LEGO plate colours', colors: pal([['Black', '05131d'], ['White', 'ffffff'], ['Light Bluish Gray', 'a0a5a9'], ['Dark Bluish Gray', '6c6e68'], ['Red', 'c91a09'], ['Dark Red', '720e0f'], ['Orange', 'fe8a18'], ['Dark Orange', 'a95500'], ['Yellow', 'f2cd37'], ['Bright Light Yellow', 'fff03a'], ['Tan', 'e4cd9e'], ['Dark Tan', '958a73'], ['Reddish Brown', '582a12'], ['Medium Nougat', 'aa7d55'], ['Light Nougat', 'f6d7b3'], ['Lime', 'bbe90b'], ['Green', '237841'], ['Dark Green', '184632'], ['Sand Green', 'a0bcac'], ['Medium Azure', '36aebf'], ['Blue', '0055bf'], ['Dark Blue', '0a3463'], ['Medium Blue', '5a93db'], ['Bright Pink', 'e4adc8'], ['Dark Pink', 'c870a0'], ['Magenta', '923978'], ['Medium Lavender', 'ac78ba'], ['Dark Purple', '3f3691']]) },
  // Fuse-bead style colours (approximate)
  beads: { label: 'Fuse beads (approximate)', colors: pal([['White', 'f1f1f1'], ['Black', '2e2f32'], ['Light grey', 'b7b8b9'], ['Dark grey', '6c6e70'], ['Red', 'c8102e'], ['Cherry', '8a1538'], ['Orange', 'ee7623'], ['Yellow', 'f5d415'], ['Cream', 'f2e5bc'], ['Tan', 'cfa77f'], ['Brown', '6e4c33'], ['Peach', 'f7b99a'], ['Light pink', 'f2a6c0'], ['Hot pink', 'e5418f'], ['Purple', '6a3d9a'], ['Lavender', 'b7a2d6'], ['Dark blue', '1f3f8f'], ['Blue', '2a6fdb'], ['Light blue', '7fc4e8'], ['Turquoise', '00a6a6'], ['Dark green', '1e6b3a'], ['Green', '3fa34d'], ['Light green', '9bd770'], ['Pastel yellow', 'f8ef9c']]) },
  web: { label: 'Web-safe (216)', colors: Array.from({ length: 216 }, (_, i) => { const r = Math.floor(i / 36) * 51, g = (Math.floor(i / 6) % 6) * 51, b = (i % 6) * 51; const rgb: RGB = [r, g, b]; return { name: toHex(rgb), rgb }; }) },
};

/** Perceptual-ish colour distance (“redmean”). */
export function dist2([r1, g1, b1]: RGB, [r2, g2, b2]: RGB): number { const rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2; return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; }
export function nearest(c: RGB, palette: RGB[]): number { let best = 0, bd = Infinity; for (let i = 0; i < palette.length; i++) { const d = dist2(c, palette[i]); if (d < bd) { bd = d; best = i; } } return best; }

/** Average colours into a cols × rows grid (area sampling). Transparent pixels are composited on `bg`. */
export function sampleGrid(d: Uint8ClampedArray, w: number, h: number, cols: number, rows: number, bg: RGB = [255, 255, 255]): RGB[] {
  const out: RGB[] = [];
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    const x0 = Math.floor((gx * w) / cols), x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / cols)), y0 = Math.floor((gy * h) / rows), y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * h) / rows));
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4, a = d[i + 3] / 255; r += d[i] * a + bg[0] * (1 - a); g += d[i + 1] * a + bg[1] * (1 - a); b += d[i + 2] * a + bg[2] * (1 - a); n++; }
    out.push([r / n, g / n, b / n]);
  }
  return out;
}
/** k-means palette (k-means++ seeding, deterministic). */
export function kmeans(colors: RGB[], k: number, iters = 12): RGB[] {
  const pts = colors.length > 20000 ? colors.filter((_, i) => i % Math.ceil(colors.length / 20000) === 0) : colors;
  if (!pts.length) return [];
  const cents: RGB[] = [[...pts[0]] as RGB]; let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  while (cents.length < Math.min(k, pts.length)) { const ds = pts.map(p => Math.min(...cents.map(c => dist2(p, c)))), sum = ds.reduce((a, b) => a + b, 0); if (!sum) break; let t = rnd() * sum, i = 0; while (t > ds[i] && i < ds.length - 1) { t -= ds[i]; i++; } cents.push([...pts[i]] as RGB); }
  for (let it = 0; it < iters; it++) {
    const acc = cents.map(() => [0, 0, 0, 0]);
    for (const p of pts) { const j = nearest(p, cents); acc[j][0] += p[0]; acc[j][1] += p[1]; acc[j][2] += p[2]; acc[j][3]++; }
    let moved = false; acc.forEach((a, j) => { if (a[3]) { const nc: RGB = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; if (dist2(nc, cents[j]) > 0.5) moved = true; cents[j] = nc; } }); if (!moved) break;
  }
  return cents.map(c => c.map(Math.round) as RGB);
}
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], BAYER8 = (() => { const m: number[] = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { let v = 0, xc = x ^ y, yc = y; for (let bit = 0; bit < 3; bit++) { v = (v << 2) | (((yc >> (2 - bit)) & 1) << 1) | ((xc >> (2 - bit)) & 1); } m.push(v); } return m; })();
export type Dither = 'none' | 'floyd' | 'atkinson' | 'bayer4' | 'bayer8';
/** Map every cell to a palette index, optionally with error diffusion or ordered dithering. */
export function mapToPalette(cells: RGB[], cols: number, rows: number, palette: RGB[], method: Dither = 'none'): number[] {
  const work = cells.map(c => [...c] as RGB), idx: number[] = new Array(cells.length);
  const spread = palette.length > 1 ? 255 / Math.cbrt(palette.length) : 128;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x; let c = work[i];
    if (method === 'bayer4' || method === 'bayer8') { const t = method === 'bayer4' ? (BAYER4[(y % 4) * 4 + (x % 4)] + 0.5) / 16 - 0.5 : (BAYER8[(y % 8) * 8 + (x % 8)] + 0.5) / 64 - 0.5; c = c.map(v => Math.max(0, Math.min(255, v + t * spread))) as RGB; }
    const j = nearest(c, palette); idx[i] = j;
    if (method === 'floyd' || method === 'atkinson') {
      const e = [c[0] - palette[j][0], c[1] - palette[j][1], c[2] - palette[j][2]];
      const push = (dx: number, dy: number, f: number) => { const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= cols || yy >= rows) return; const t = work[yy * cols + xx]; t[0] += e[0] * f; t[1] += e[1] * f; t[2] += e[2] * f; };
      if (method === 'floyd') { push(1, 0, 7 / 16); push(-1, 1, 3 / 16); push(0, 1, 5 / 16); push(1, 1, 1 / 16); }
      else { const f = 1 / 8; push(1, 0, f); push(2, 0, f); push(-1, 1, f); push(0, 1, f); push(1, 1, f); push(0, 2, f); }
    }
  }
  return idx;
}
export function counts(idx: number[], n: number): number[] { const c = new Array(n).fill(0); for (const i of idx) c[i]++; return c; }

/** Paint by numbers: smooth the label map, merge regions below minArea, and find a label point inside each region. */
export function paintByNumbers(idx: number[], w: number, h: number, minArea: number): { labels: number[]; regions: { color: number; x: number; y: number; area: number }[] } {
  let lab = idx.slice();
  // two passes of a 3×3 mode filter to remove speckles
  for (let pass = 0; pass < 2; pass++) {
    const next = lab.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const cnt = new Map<number, number>(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { const v = lab[yy * w + xx]; cnt.set(v, (cnt.get(v) ?? 0) + 1); } } let best = lab[y * w + x], bc = 0; for (const [v, c] of cnt) if (c > bc) { bc = c; best = v; } next[y * w + x] = best; }
    lab = next;
  }
  // connected components (4-neighbour)
  const comp = new Int32Array(w * h).fill(-1), sizes: number[] = [], colorOf: number[] = [];
  for (let s = 0; s < w * h; s++) { if (comp[s] >= 0) continue; const id = sizes.length, c = lab[s]; let n = 0; const stack = [s]; comp[s] = id; while (stack.length) { const p = stack.pop()!; n++; const x = p % w, y = (p / w) | 0; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && comp[q] < 0 && lab[q] === c) { comp[q] = id; stack.push(q); } } sizes.push(n); colorOf.push(c); }
  // merge small regions into the most common neighbouring colour
  for (let id = 0; id < sizes.length; id++) {
    if (sizes[id] >= minArea) continue; const nb = new Map<number, number>();
    for (let p = 0; p < w * h; p++) if (comp[p] === id) { const x = p % w, y = (p / w) | 0; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && comp[q] !== id) nb.set(comp[q], (nb.get(comp[q]) ?? 0) + 1); }
    let best = -1, bc = 0; for (const [k, c] of nb) if (c > bc) { bc = c; best = k; } if (best < 0) continue;
    for (let p = 0; p < w * h; p++) if (comp[p] === id) comp[p] = best; sizes[best] += sizes[id]; sizes[id] = 0;
  }
  const labels = Array.from(comp, c => colorOf[c]);
  // label points: the pixel of each region furthest from its border (chessboard distance transform)
  const INF = 1 << 29, dt = new Int32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x, c = comp[p]; const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || comp[p - 1] !== c || comp[p + 1] !== c || comp[p - w] !== c || comp[p + w] !== c; dt[p] = edge ? 0 : INF; }
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) { const p = y * w + x; if (dt[p]) dt[p] = Math.min(dt[p], dt[p - 1] + 1, dt[p - w] + 1, dt[p - w - 1] + 1, dt[p - w + 1] + 1); }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x >= 1; x--) { const p = y * w + x; if (dt[p]) dt[p] = Math.min(dt[p], dt[p + 1] + 1, dt[p + w] + 1, dt[p + w + 1] + 1, dt[p + w - 1] + 1); }
  const best = new Map<number, { x: number; y: number; d: number }>();
  for (let p = 0; p < w * h; p++) { const c = comp[p], cur = best.get(c); if (!cur || dt[p] > cur.d) best.set(c, { x: p % w, y: (p / w) | 0, d: dt[p] }); }
  const regions = [...best.entries()].filter(([id]) => sizes[id] > 0).map(([id, b]) => ({ color: colorOf[id], x: b.x, y: b.y, area: sizes[id] }));
  return { labels, regions };
}
/** Border pixels between differently labelled cells (for an outline drawing). */
export function outline(labels: number[], w: number, h: number): Uint8Array { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x, c = labels[p]; if ((x < w - 1 && labels[p + 1] !== c) || (y < h - 1 && labels[p + w] !== c)) o[p] = 1; } return o; }
export const SYMBOLS = '●■▲◆★✚✖○□△◇☆♥♠♣♦⬟⬢◐◑◒◓▣▤▥▦▧▨▩♪♫☀☂☘⚑⚓⚙✿❖'.split('');
