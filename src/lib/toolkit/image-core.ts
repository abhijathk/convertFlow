import { ToolError } from './define';

// ── Sizing ───────────────────────────────────────────────────────────────
export type ResizeMode = 'none' | 'percent' | 'width' | 'height' | 'fit' | 'fill' | 'exact';
export interface Plan { w: number; h: number; sx: number; sy: number; sw: number; sh: number }

/** Work out the output size and the source rectangle to draw from. */
export function planResize(iw: number, ih: number, o: { mode: ResizeMode; w?: number; h?: number; pct?: number; noUpscale?: boolean }): Plan {
  const clampDim = (v: number) => Math.max(1, Math.min(16384, Math.round(v)));
  let w = iw, h = ih, sx = 0, sy = 0, sw = iw, sh = ih;
  const W = o.w && o.w > 0 ? o.w : 0, H = o.h && o.h > 0 ? o.h : 0;
  switch (o.mode) {
    case 'percent': { const p = (o.pct ?? 100) / 100; if (!(p > 0)) throw new ToolError('Percent must be above 0.'); w = iw * p; h = ih * p; break; }
    case 'width': if (!W) throw new ToolError('Enter a width.'); w = W; h = (ih * W) / iw; break;
    case 'height': if (!H) throw new ToolError('Enter a height.'); h = H; w = (iw * H) / ih; break;
    case 'fit': { if (!W && !H) throw new ToolError('Enter a maximum width and/or height.'); const s = Math.min(W ? W / iw : Infinity, H ? H / ih : Infinity); w = iw * s; h = ih * s; break; }
    case 'exact': if (!W || !H) throw new ToolError('Enter both a width and a height.'); w = W; h = H; break;
    case 'fill': { if (!W || !H) throw new ToolError('Enter both a width and a height.'); w = W; h = H; const s = Math.max(W / iw, H / ih); sw = W / s; sh = H / s; sx = (iw - sw) / 2; sy = (ih - sh) / 2; break; }
  }
  if (o.noUpscale && o.mode !== 'none' && o.mode !== 'fill' && o.mode !== 'exact' && (w > iw || h > ih)) { w = iw; h = ih; }
  return { w: clampDim(w), h: clampDim(h), sx, sy, sw, sh };
}

export const MIME_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif', 'image/bmp': 'bmp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/x-icon': 'ico' };
export const baseName = (n: string) => n.replace(/\.[^.]+$/, '');

export const PRESETS: Record<string, { label: string; w: number; h: number }> = {
  'og': { label: 'Open Graph / link preview — 1200×630', w: 1200, h: 630 },
  'x-post': { label: 'X post — 1600×900', w: 1600, h: 900 }, 'x-header': { label: 'X header — 1500×500', w: 1500, h: 500 },
  'ig-square': { label: 'Instagram post — 1080×1080', w: 1080, h: 1080 }, 'ig-portrait': { label: 'Instagram portrait — 1080×1350', w: 1080, h: 1350 }, 'ig-story': { label: 'Instagram story / Reel — 1080×1920', w: 1080, h: 1920 },
  'li-post': { label: 'LinkedIn post — 1200×627', w: 1200, h: 627 }, 'li-banner': { label: 'LinkedIn banner — 1584×396', w: 1584, h: 396 },
  'yt-thumb': { label: 'YouTube thumbnail — 1280×720', w: 1280, h: 720 }, 'yt-banner': { label: 'YouTube banner — 2560×1440', w: 2560, h: 1440 },
  'fb-post': { label: 'Facebook post — 1200×630', w: 1200, h: 630 }, 'fb-cover': { label: 'Facebook cover — 820×312', w: 820, h: 312 },
  'pin': { label: 'Pinterest pin — 1000×1500', w: 1000, h: 1500 }, 'avatar': { label: 'Profile picture — 400×400', w: 400, h: 400 },
};

// ── ICO ──────────────────────────────────────────────────────────────────
/** Build a .ico file from PNG images (PNG-in-ICO, supported everywhere since Vista). */
export function encodeIco(images: { size: number; png: Uint8Array }[]): Uint8Array {
  if (!images.length) throw new ToolError('No icon sizes to write.');
  const head = 6 + images.length * 16, total = head + images.reduce((a, i) => a + i.png.length, 0), out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint16(2, 1, true); dv.setUint16(4, images.length, true);
  let off = head;
  images.forEach((im, i) => { const e = 6 + i * 16; out[e] = im.size >= 256 ? 0 : im.size; out[e + 1] = im.size >= 256 ? 0 : im.size; dv.setUint16(e + 4, 1, true); dv.setUint16(e + 6, 32, true); dv.setUint32(e + 8, im.png.length, true); dv.setUint32(e + 12, off, true); out.set(im.png, off); off += im.png.length; });
  return out;
}

// ── Palette (median cut) ─────────────────────────────────────────────────
export interface Swatch { r: number; g: number; b: number; count: number; hex: string }
const hex2 = (n: number) => n.toString(16).padStart(2, '0');
export function extractPalette(data: Uint8ClampedArray, k: number, ignoreNear = { white: false, black: false }): Swatch[] {
  const px: number[][] = [];
  for (let i = 0; i < data.length; i += 4 * Math.max(1, Math.floor(data.length / 4 / 40000))) {
    if (data[i + 3] < 128) continue; const r = data[i], g = data[i + 1], b = data[i + 2];
    if (ignoreNear.white && r > 245 && g > 245 && b > 245) continue; if (ignoreNear.black && r < 12 && g < 12 && b < 12) continue;
    px.push([r, g, b]);
  }
  if (!px.length) throw new ToolError('No visible pixels to analyse.');
  let boxes: number[][][] = [px];
  while (boxes.length < k) {
    boxes.sort((a, b) => b.length - a.length); const box = boxes.shift()!; if (box.length < 2) { boxes.push(box); break; }
    const ranges = [0, 1, 2].map(c => { let lo = 255, hi = 0; for (const p of box) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; } return hi - lo; }), ch = ranges.indexOf(Math.max(...ranges));
    box.sort((a, b) => a[ch] - b[ch]);
    // Cut at the middle of the channel's range (keeps flat-colour logos clean); fall back to the median.
    const lo = box[0][ch], hi = box[box.length - 1][ch], cut = (lo + hi) / 2; let mid = box.findIndex(p => p[ch] > cut); if (mid <= 0 || mid >= box.length) mid = box.length >> 1;
    boxes.push(box.slice(0, mid), box.slice(mid));
  }
  const total = px.length;
  return boxes.filter(b => b.length).map(b => { const n = b.length, r = Math.round(b.reduce((a, p) => a + p[0], 0) / n), g = Math.round(b.reduce((a, p) => a + p[1], 0) / n), bl = Math.round(b.reduce((a, p) => a + p[2], 0) / n); return { r, g, b: bl, count: n / total, hex: '#' + hex2(r) + hex2(g) + hex2(bl) }; }).sort((a, b) => b.count - a.count);
}

// ── ASCII art ────────────────────────────────────────────────────────────
export const CHARSETS: Record<string, string> = { standard: '@%#*+=-:. ', detailed: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ', blocks: '█▓▒░ ', minimal: '#. ' };
/** Map luminance to characters. Characters are ~2x taller than wide, so rows are halved by the caller. */
export function toAscii(lum: Float32Array, cols: number, rows: number, charset: string, invert: boolean, gamma = 1): string {
  const chars = [...(CHARSETS[charset] ?? charset)], out: string[] = [];
  for (let y = 0; y < rows; y++) { let line = ''; for (let x = 0; x < cols; x++) { let v = Math.pow(lum[y * cols + x] / 255, gamma); if (invert) v = 1 - v; line += chars[Math.min(chars.length - 1, Math.floor(v * chars.length))]; } out.push(line.replace(/\s+$/, '')); }
  return out.join('\n');
}

// ── Bytes → typed helpers ────────────────────────────────────────────────
export function sniffImage(b: Uint8Array): 'png' | 'jpeg' | 'webp' | 'gif' | 'bmp' | 'avif' | 'heic' | 'ico' | 'svg' | null {
  const s = (o: number, t: string) => [...t].every((c, i) => b[o + i] === c.charCodeAt(0));
  if (b[0] === 0x89 && s(1, 'PNG')) return 'png'; if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg'; if (s(0, 'RIFF') && s(8, 'WEBP')) return 'webp'; if (s(0, 'GIF8')) return 'gif'; if (s(0, 'BM')) return 'bmp';
  if (s(4, 'ftyp') && (s(8, 'avif') || s(8, 'avis'))) return 'avif';
  if (s(4, 'ftyp') && ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].some(t => s(8, t))) return 'heic'; if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return 'ico';
  const head = new TextDecoder().decode(b.slice(0, 400)).trimStart().toLowerCase(); if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg';
  return null;
}
export const formatKB = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`);
