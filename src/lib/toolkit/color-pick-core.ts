// Colour picker maths: sampling pixels, extracting a palette (median cut) and naming a colour.
import { ToolError } from './define';
import { rgbToLab } from './color-core';

export interface Rgb { r: number; g: number; b: number }
export function samplePixel(data: Uint8ClampedArray, w: number, h: number, x: number, y: number, radius = 0): Rgb {
  if (!(w > 0 && h > 0) || data.length < w * h * 4) throw new ToolError('Image data does not match its size.');
  const cx = Math.min(w - 1, Math.max(0, Math.round(x))), cy = Math.min(h - 1, Math.max(0, Math.round(y)));
  let r = 0, g = 0, b = 0, n = 0;
  for (let j = Math.max(0, cy - radius); j <= Math.min(h - 1, cy + radius); j++) for (let i = Math.max(0, cx - radius); i <= Math.min(w - 1, cx + radius); i++) { const o = (j * w + i) * 4; if (data[o + 3] === 0) continue; r += data[o]; g += data[o + 1]; b += data[o + 2]; n++; }
  return n ? { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) } : { r: 0, g: 0, b: 0 };
}
export interface Swatch extends Rgb { count: number; share: number }
/** Median-cut palette of up to `k` colours, most common first. Transparent pixels are ignored; large images are sampled. */
export function medianCut(data: Uint8ClampedArray, k: number, maxSamples = 40000): Swatch[] {
  if (!(k >= 1 && k <= 32)) throw new ToolError('Ask for 1–32 colours.');
  const total = data.length / 4, step = Math.max(1, Math.floor(total / maxSamples)), px: number[][] = [];
  for (let i = 0; i < total; i += step) { const o = i * 4; if (data[o + 3] >= 128) px.push([data[o], data[o + 1], data[o + 2]]); }
  if (!px.length) throw new ToolError('The image has no visible pixels.');
  const boxes: number[][][] = [px];
  const range = (b: number[][]) => [0, 1, 2].map((c) => { let lo = 255, hi = 0; for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; } return hi - lo; });
  while (boxes.length < k) {
    let bi = -1, best = 0, ch = 0;
    boxes.forEach((b, i) => { if (b.length < 2) return; const r = range(b), m = Math.max(...r); if (m > best) { best = m; bi = i; ch = r.indexOf(m); } });
    if (bi < 0 || best === 0) break;
    const b = boxes[bi].sort((p, q) => p[ch] - q[ch]);
    // split at the colour change nearest the middle, so identical colours never end up in two boxes
    let mid = b.length >> 1, lo = mid, hi = mid;
    while (lo > 0 && b[lo - 1][ch] === b[lo][ch]) lo--;
    while (hi < b.length && b[hi - 1][ch] === b[hi][ch]) hi++;
    mid = lo > 0 && (hi >= b.length || mid - lo <= hi - mid) ? lo : hi < b.length ? hi : mid;
    boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid));
  }
  const n = px.length;
  return boxes.map((b) => { const s = [0, 0, 0]; for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return { r: Math.round(s[0] / b.length), g: Math.round(s[1] / b.length), b: Math.round(s[2] / b.length), count: b.length, share: b.length / n }; }).sort((a, b) => b.count - a.count);
}
const NAMES: [string, number, number, number][] = [['Black', 0, 0, 0], ['White', 255, 255, 255], ['Gray', 128, 128, 128], ['Silver', 192, 192, 192], ['Red', 255, 0, 0], ['Maroon', 128, 0, 0], ['Orange', 255, 165, 0], ['Yellow', 255, 255, 0], ['Olive', 128, 128, 0], ['Lime', 0, 255, 0], ['Green', 0, 128, 0], ['Teal', 0, 128, 128], ['Cyan', 0, 255, 255], ['Blue', 0, 0, 255], ['Navy', 0, 0, 128], ['Purple', 128, 0, 128], ['Magenta', 255, 0, 255], ['Pink', 255, 192, 203], ['Brown', 165, 42, 42], ['Gold', 255, 215, 0], ['Coral', 255, 127, 80], ['Salmon', 250, 128, 114], ['Khaki', 240, 230, 140], ['Lavender', 230, 230, 250], ['Violet', 238, 130, 238], ['Indigo', 75, 0, 130], ['Turquoise', 64, 224, 208], ['Sky blue', 135, 206, 235], ['Royal blue', 65, 105, 225], ['Crimson', 220, 20, 60], ['Tan', 210, 180, 140], ['Beige', 245, 245, 220], ['Ivory', 255, 255, 240], ['Chocolate', 210, 105, 30], ['Forest green', 34, 139, 34], ['Mint', 189, 252, 201], ['Peach', 255, 218, 185], ['Slate gray', 112, 128, 144], ['Charcoal', 54, 69, 79]];
const lab = (c: Rgb) => { const l = rgbToLab({ ...c, a: 1 }); return [l.l, l.a, l.b]; };
const NL = NAMES.map(([n, r, g, b]) => ({ n, l: lab({ r, g, b }) }));
/** Nearest common colour name by perceptual (Lab) distance. */
export function nameColor(c: Rgb): string { const t = lab(c); let best = NL[0].n, d = Infinity; for (const e of NL) { const x = (e.l[0] - t[0]) ** 2 + (e.l[1] - t[1]) ** 2 + (e.l[2] - t[2]) ** 2; if (x < d) { d = x; best = e.n; } } return best; }
export const hex = (c: Rgb) => '#' + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
export function paletteExport(sw: Rgb[], kind: 'css' | 'json' | 'text'): string {
  if (!sw.length) throw new ToolError('Pick or extract some colours first.');
  return kind === 'css' ? `:root {\n${sw.map((c, i) => `  --color-${i + 1}: ${hex(c)};`).join('\n')}\n}` : kind === 'json' ? JSON.stringify(sw.map((c) => ({ hex: hex(c), rgb: [c.r, c.g, c.b], name: nameColor(c) })), null, 2) : sw.map(hex).join('\n');
}
