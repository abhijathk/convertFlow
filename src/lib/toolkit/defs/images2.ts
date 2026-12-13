// More image tools: effects & filters, transforms (crop/rotate/round/border/split/combine/watermark/compare),
// background remover (+signature), device mockups, GIF maker/splitter and an image inspector.
import { sel, num, txt, chk, col, ToolError, readBytes } from '../define';
import type { ToolDef, ToolOpts, ToolOutput } from '../types';
import { combine, member } from '../combine';
import { fileTool } from './security';
import { baseName, formatKB, sniffImage } from '../image-core';
import { parseColor, toHex, simulate, CB_TYPES } from '../color-core';
import { adjustPixels, sharpen, boxBlur, NEUTRAL, pixelate } from '../image-ops';
import * as fx from '../image-fx';
import { human } from '../files-core';

const IMG = 'images' as const;
const ACCEPT = 'image/*,.svg,.ico,.avif,.webp,.bmp,.gif,.heic,.heif';
const it = (id: string, name: string, icon: string, description: string, runFiles: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}) => fileTool(id, name, icon, description, runFiles, { accept: ACCEPT, ...extra }, IMG);
type L = typeof import('../canvas');
type Cv = import('../canvas').Canvas2D;
const lib = () => import('../canvas');
const hex = (v: unknown, fb = '#ffffff') => { try { return toHex(parseColor(String(v))); } catch { return fb; } };
const rgb = (v: unknown, fb = '#000000'): fx.RGB => fx.hexToRgb(hex(v, fb));
/** A background choice: transparent or a picked colour (never a free-text colour field). */
const bgSel = (key: string, label: string, def: 'clear' | 'color', colour = '#ffffff', clearLabel = 'Transparent'): NonNullable<ToolDef['options']> => [{ ...sel(`${key}Mode`, label, [['clear', clearLabel], ['color', 'Solid colour']], def) }, { ...col(key, `${label}: colour`, colour), showIf: { key: `${key}Mode`, is: 'color' } }];
const bgVal = (o: ToolOpts, key: string): string | undefined => (o[`${key}Mode`] === 'color' ? hex(o[key]) : undefined);
const blobUrl = async (b: Blob) => { const buf = await readBytes(b); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return `data:${b.type};base64,${btoa(s)}`; };
const imgTag = (u: string, alt = 'Result') => `<img alt="${alt}" style="max-width:100%;max-height:340px;border:1px solid rgba(128,128,128,.3);border-radius:4px;background:repeating-conic-gradient(#8883 0 25%,transparent 0 50%) 0/16px 16px" src="${u}">`;

/** Decode a file at natural size onto a canvas. */
async function natural(L: L, f: Blob, name = '', svgScale = 2): Promise<Cv> {
  const src = await L.decodeImage(f, { svgScale, name });
  try { return L.render(src, { w: src.w, h: src.h, sx: 0, sy: 0, sw: src.w, sh: src.h }); } finally { src.close(); }
}
const getData = (L: L, cv: Cv) => L.ctx2d(cv).getImageData(0, 0, cv.width, cv.height);
const putData = (L: L, cv: Cv, d: ImageData) => L.ctx2d(cv).putImageData(d, 0, 0);
const fromData = (L: L, d: Uint8ClampedArray, w: number, h: number): Cv => { const cv = L.makeCanvas(w, h); L.ctx2d(cv).putImageData(new ImageData(new Uint8ClampedArray(d), w, h), 0, 0); return cv; };
const filled = (L: L, w: number, h: number, bg?: string): Cv => { const cv = L.makeCanvas(w, h); if (bg) { const x = L.ctx2d(cv); x.fillStyle = bg; x.fillRect(0, 0, w, h); } return cv; };

const OUT = [sel('fmt', 'Save as', [['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']]), num('quality', 'Quality (JPEG / WebP)', 90, 1, 100), txt('suffix', 'Add to file names', '')];
async function encode(L: L, cv: Cv, o: ToolOpts, forcePng = false): Promise<{ blob: Blob; ext: string }> {
  const fmt = forcePng ? 'png' : String(o.fmt || 'png');
  let src = cv; if (fmt === 'jpeg') { src = filled(L, cv.width, cv.height, '#ffffff'); L.ctx2d(src).drawImage(cv as CanvasImageSource, 0, 0); }
  return { blob: await L.toBlob(src, `image/${fmt}`, fmt === 'png' ? undefined : Number(o.quality || 90) / 100), ext: fmt === 'jpeg' ? 'jpg' : fmt };
}
/** Run `fn` over every file, save each result, preview the first. */
async function batch(files: File[], o: ToolOpts, label: string, fn: (cv: Cv, f: File, i: number, L: L) => Promise<Cv | Cv[]>, opt: { forcePng?: boolean; svgScale?: number; tag?: string } = {}): Promise<ToolOutput> {
  if (files.length > 200) throw new ToolError('Please process at most 200 images at a time.');
  const L = await lib(), out: { name: string; blob: Blob }[] = [], used = new Set<string>(); let before = 0, after = 0;
  for (const [i, f] of files.entries()) {
    const base = await natural(L, f, f.name, opt.svgScale);
    const res = await fn(base, f, i, L), list = Array.isArray(res) ? res : [res];
    for (const [k, cv] of list.entries()) {
      const { blob, ext } = await encode(L, cv, o, opt.forcePng); let name = `${baseName(f.name)}${list.length > 1 ? `-${k + 1}` : ''}${String(o.suffix || opt.tag || '')}.${ext}`; for (let n = 2; used.has(name); n++) name = `${baseName(f.name)}${list.length > 1 ? `-${k + 1}` : ''}${String(o.suffix || opt.tag || '')}-${n}.${ext}`; used.add(name); out.push({ name, blob }); after += blob.size;
    }
    before += f.size;
  }
  const first = out[0], html = first ? imgTag(await blobUrl(first.blob), label) : undefined;
  return { text: out.map(f => `${f.name}   ${formatKB(f.blob.size)}`).join('\n'), html, files: out, stats: [['Images', String(files.length)], ['Files made', String(out.length)], ['Before', formatKB(before)], ['After', formatKB(after)]] };
}

// ── Effects & filters ────────────────────────────────────────────────────
const EFFECTS: [string, string][] = [['grayscale', 'Black & white'], ['sepia', 'Sepia'], ['invert', 'Invert colours'], ['blur', 'Blur'], ['sharpen', 'Sharpen'], ['emboss', 'Emboss'], ['edges', 'Edge detection'], ['sketch', 'Pencil sketch'], ['posterize', 'Posterize'], ['solarize', 'Solarize'], ['threshold', 'Black / white threshold'], ['duotone', 'Duotone'], ['colorize', 'Colorize (tint)'], ['hue', 'Hue shift'], ['gamma', 'Gamma correction'], ['adjust', 'Brightness, contrast & saturation'], ['vignette', 'Vignette'], ['grain', 'Film grain'], ['halftone', 'Halftone dots'], ['pixelate', 'Pixelate'], ['pixelart', 'Pixel art'], ['colorblind', 'Colour-blindness preview']];
const showFx = (k: string | string[]) => ({ key: 'fx', is: k });
export const effectsTool = it('image-effects', 'Image Effects & Filters', 'image', 'Apply filters to one or many images: black & white, sepia, blur, sharpen, emboss, edge detection, sketch, posterize, duotone, vignette, film grain, halftone, pixelate, pixel art, hue and gamma, colour-blindness preview.', async (files, o) => {
  const e = String(o.fx), amt = Number(o.amount), res = o.res === 'keep';
  return batch(files, o, 'Filtered image', async (cv, _f, i, L) => {
    const w = cv.width, h = cv.height, d = getData(L, cv), px = d.data; let outCv: Cv | null = null;
    const A = { ...NEUTRAL };
    switch (e) {
      case 'grayscale': adjustPixels(px, { ...A, grayscale: true }); break;
      case 'sepia': adjustPixels(px, { ...A, sepia: true }); break;
      case 'invert': adjustPixels(px, { ...A, invert: true }); break;
      case 'adjust': adjustPixels(px, { ...A, brightness: Number(o.brightness), contrast: Number(o.contrast), saturation: Number(o.saturation) }); break;
      case 'hue': adjustPixels(px, { ...A, hue: Number(o.hue) }); break;
      case 'blur': { const r = Math.max(1, Math.round((Number(o.radius) / 100) * Math.min(w, h) * 0.05)); px.set(boxBlur(px, w, h, r)); break; }
      case 'sharpen': sharpen(px, w, h, amt); break;
      case 'emboss': fx.emboss(px, w, h, Math.max(0.2, amt / 50)); break;
      case 'edges': fx.edges(px, w, h, !!o.invert, Math.max(0.2, amt / 50)); break;
      case 'sketch': fx.sketch(px, w, h, Math.max(2, Math.round(Math.min(w, h) * 0.006 * Math.max(1, amt / 25))), !!o.color); break;
      case 'posterize': fx.posterize(px, Number(o.levels)); break;
      case 'solarize': fx.solarize(px, Number(o.threshold)); break;
      case 'threshold': fx.threshold(px, Number(o.threshold), rgb(o.c2, '#ffffff'), rgb(o.c1, '#000000')); break;
      case 'duotone': fx.duotone(px, rgb(o.c1, '#1b1464'), rgb(o.c2, '#ffd166')); break;
      case 'colorize': fx.colorize(px, rgb(o.c1, '#ff7a00'), amt / 100); break;
      case 'gamma': fx.gamma(px, Number(o.gamma)); break;
      case 'vignette': fx.vignette(px, w, h, amt / 100, 0.75); break;
      case 'grain': fx.grain(px, amt * 1.2, 1 + i, !o.color); break;
      case 'halftone': outCv = fromData(L, fx.halftone(px, w, h, Math.max(3, (Number(o.cell) / 100) * Math.min(w, h) * 0.1), !!o.color), w, h); break;
      case 'pixelate': pixelate(px, w, h, 0, 0, w, h, Math.max(2, Math.round((Number(o.cell) / 100) * Math.min(w, h) * 0.1))); break;
      case 'pixelart': { const p = fx.pixelArt(px, w, h, Math.max(1, Math.round((Number(o.cell) / 100) * Math.min(w, h) * 0.1)), Number(o.levels)), small = fromData(L, p.data, p.w, p.h); const sc = res ? Math.max(1, Math.round(w / p.w)) : 1, big = L.makeCanvas(p.w * sc, p.h * sc), bx = L.ctx2d(big); bx.imageSmoothingEnabled = false; bx.drawImage(small as CanvasImageSource, 0, 0, big.width, big.height); outCv = big; break; }
      case 'colorblind': for (let k = 0; k < px.length; k += 4) { const r = simulate({ r: px[k], g: px[k + 1], b: px[k + 2], a: 1 }, String(o.cb)); px[k] = r.r; px[k + 1] = r.g; px[k + 2] = r.b; } break;
      default: throw new ToolError('Choose an effect.');
    }
    if (outCv) return outCv; putData(L, cv, d); return cv;
  }, { tag: `-${e}` });
}, { multiple: true, options: [
  sel('fx', 'Effect', EFFECTS),
  { ...num('amount', 'Strength', 50, 0, 100), showIf: showFx(['sharpen', 'emboss', 'edges', 'sketch', 'colorize', 'vignette', 'grain']) },
  { ...num('radius', 'Blur amount', 30, 1, 100), showIf: showFx('blur') },
  { ...num('levels', 'Colour levels per channel', 4, 2, 32), showIf: showFx(['posterize', 'pixelart']) },
  { ...num('threshold', 'Threshold (0–255)', 128, 0, 255), showIf: showFx(['solarize', 'threshold']) },
  { ...col('c1', 'Colour 1 (dark / tint)', '#1b1464'), showIf: showFx(['duotone', 'colorize', 'threshold']) }, { ...col('c2', 'Colour 2 (light)', '#ffd166'), showIf: showFx(['duotone', 'threshold']) },
  { ...num('hue', 'Hue rotation (°)', 90, -180, 180), showIf: showFx('hue') }, { ...num('gamma', 'Gamma (1 = unchanged)', 1.4, 0.2, 4), showIf: showFx('gamma') },
  { ...num('brightness', 'Brightness', 10, -100, 100), showIf: showFx('adjust') }, { ...num('contrast', 'Contrast', 10, -100, 100), showIf: showFx('adjust') }, { ...num('saturation', 'Saturation', 10, -100, 100), showIf: showFx('adjust') },
  { ...num('cell', 'Size (relative)', 25, 1, 100), showIf: showFx(['halftone', 'pixelate', 'pixelart']) },
  { ...chk('color', 'Keep colour'), showIf: showFx(['sketch', 'halftone', 'grain']) }, { ...chk('invert', 'Dark lines on white'), showIf: showFx('edges') },
  { ...sel('res', 'Output size', [['keep', 'Same size as the original (blocks enlarged)'], ['small', 'Tiny (one pixel per block)']]), showIf: showFx('pixelart') },
  { ...sel('cb', 'Type', CB_TYPES.map(k => [k, k[0].toUpperCase() + k.slice(1)] as [string, string])), showIf: showFx('colorblind') },
  ...OUT,
] });

// ── Transforms ───────────────────────────────────────────────────────────
const ASPECTS: [string, string][] = [['1', '1:1 square'], ['1.3333', '4:3'], ['1.5', '3:2'], ['1.7778', '16:9'], ['0.75', '3:4'], ['0.6667', '2:3'], ['0.5625', '9:16'], ['1.91', '1.91:1 (link preview)'], ['3', '3:1 (banner)']];
const crop = it('x', 'x', 'image', 'x', (files, o) => batch(files, o, 'Cropped image', async (cv, _f, _i, L) => {
  const w = cv.width, h = cv.height; let r: { x: number; y: number; w: number; h: number };
  if (o.by === 'aspect') r = fx.aspectCrop(w, h, Number(o.ratio), Number(o.ax), Number(o.ay));
  else if (o.by === 'size') { const cw = Math.min(w, Number(o.w)), ch = Math.min(h, Number(o.h)); r = { x: Math.round((w - cw) * Number(o.ax)), y: Math.round((h - ch) * Number(o.ay)), w: cw, h: ch }; }
  else if (o.by === 'edges') { const t = Number(o.top), b = Number(o.bottom), l = Number(o.left), rt = Number(o.right); r = { x: l, y: t, w: w - l - rt, h: h - t - b }; }
  else { const d = getData(L, cv).data, tol = Number(o.tol), key = [d[0], d[1], d[2], d[3]]; let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, diff = key[3] < 10 ? (d[i + 3] > 10 ? 999 : 0) : Math.abs(d[i] - key[0]) + Math.abs(d[i + 1] - key[1]) + Math.abs(d[i + 2] - key[2]); if (diff > tol) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } if (x1 < 0) throw new ToolError('Nothing to keep — the image is one flat colour.'); r = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; }
  if (r.w < 1 || r.h < 1) throw new ToolError('The crop would leave nothing — reduce the margins.');
  const out = L.makeCanvas(r.w, r.h); L.ctx2d(out).drawImage(cv as CanvasImageSource, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); return out;
}, { tag: '-cropped' }), { multiple: true, options: [
  sel('by', 'Crop by', [['aspect', 'Aspect ratio'], ['size', 'Exact size'], ['edges', 'Trim edges (px)'], ['trim', 'Auto-trim empty border']]),
  { ...sel('ratio', 'Ratio', ASPECTS), showIf: { key: 'by', is: 'aspect' } }, { ...num('w', 'Width (px)', 1080, 1, 16384), showIf: { key: 'by', is: 'size' } }, { ...num('h', 'Height (px)', 1080, 1, 16384), showIf: { key: 'by', is: 'size' } },
  { ...sel('ax', 'Keep', [['0', 'Left'], ['0.5', 'Centre'], ['1', 'Right']], '0.5'), showIf: { key: 'by', is: ['aspect', 'size'] } }, { ...sel('ay', 'Vertically', [['0', 'Top'], ['0.5', 'Middle'], ['1', 'Bottom']], '0.5'), showIf: { key: 'by', is: ['aspect', 'size'] } },
  ...(['top', 'right', 'bottom', 'left'] as const).map(k => ({ ...num(k, `Trim ${k} (px)`, 0, 0, 16384), showIf: { key: 'by', is: 'edges' } })), { ...num('tol', 'Tolerance', 12, 0, 200), showIf: { key: 'by', is: 'trim' } }, ...OUT] });

const rotate = it('x', 'x', 'image', 'x', (files, o) => batch(files, o, 'Rotated image', async (cv, _f, _i, L) => {
  const a = (Number(o.angle) * Math.PI) / 180, w = cv.width, h = cv.height, nw = Math.max(1, Math.round(Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)))), nh = Math.max(1, Math.round(Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))));
  const out = filled(L, nw, nh, bgVal(o, 'bg')), x = L.ctx2d(out); x.imageSmoothingQuality = 'high'; x.translate(nw / 2, nh / 2); x.rotate(a); x.scale(o.flip === 'h' || o.flip === 'both' ? -1 : 1, o.flip === 'v' || o.flip === 'both' ? -1 : 1); x.drawImage(cv as CanvasImageSource, -w / 2, -h / 2); return out;
}, { tag: '-rotated' }), { multiple: true, options: [num('angle', 'Angle (° clockwise, any value)', 90, -360, 360), sel('flip', 'Flip', [['none', 'None'], ['h', 'Horizontal'], ['v', 'Vertical'], ['both', 'Both']]), ...bgSel('bg', 'Corners', 'clear'), ...OUT] });

const round = it('x', 'x', 'image', 'x', (files, o) => batch(files, o, 'Rounded image', async (cv, _f, _i, L) => {
  let s = cv; if (o.shape === 'circle' || o.shape === 'square') { const m = Math.min(cv.width, cv.height); s = L.makeCanvas(m, m); L.ctx2d(s).drawImage(cv as CanvasImageSource, (cv.width - m) / 2, (cv.height - m) / 2, m, m, 0, 0, m, m); }
  const d = getData(L, s), r = o.shape === 'circle' ? 1e9 : (Number(o.radius) / 100) * Math.min(s.width, s.height); fx.roundMask(d.data, s.width, s.height, r); putData(L, s, d); return s;
}, { forcePng: true, tag: '-rounded' }), { multiple: true, options: [sel('shape', 'Shape', [['circle', 'Circle (square-cropped)'], ['rounded', 'Rounded corners'], ['square', 'Rounded corners, square-cropped']]), { ...num('radius', 'Corner radius (% of the shorter side)', 12, 0, 50), showIf: { key: 'shape', is: ['rounded', 'square'] } }, txt('suffix', 'Add to file names', '')] });

const border = it('x', 'x', 'image', 'x', (files, o) => batch(files, o, 'Image with border', async (cv, _f, _i, L) => {
  const bw = Number(o.width), pad = Number(o.pad), sh = Number(o.shadow), m = pad + bw + (sh ? sh * 2 : 0), W = cv.width + m * 2, H = cv.height + m * 2, out = filled(L, W, H, bgVal(o, 'bg')), x = L.ctx2d(out), rad = Number(o.radius);
  const bx = m - pad - bw + (sh ? 0 : 0) + (sh ? sh * 0 : 0), rect = { x: sh ? sh * 2 - sh * 2 + m - pad - bw : 0, y: m - pad - bw, w: cv.width + (pad + bw) * 2, h: cv.height + (pad + bw) * 2 }; void bx;
  if (sh) { x.save(); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = sh * 1.5; x.shadowOffsetY = sh * 0.5; x.fillStyle = hex(o.color); x.beginPath(); x.roundRect(rect.x, rect.y, rect.w, rect.h, rad); x.fill(); x.restore(); }
  x.fillStyle = hex(o.color); x.beginPath(); x.roundRect(rect.x, rect.y, rect.w, rect.h, rad); x.fill(); x.save(); x.beginPath(); x.roundRect(m, m, cv.width, cv.height, Math.max(0, rad - bw - pad)); x.clip(); if (pad) { x.fillStyle = hex(o.padColor, '#ffffff'); x.fillRect(rect.x, rect.y, rect.w, rect.h); } x.restore();
  x.save(); x.beginPath(); x.roundRect(m, m, cv.width, cv.height, Math.max(0, rad - bw - pad)); x.clip(); x.drawImage(cv as CanvasImageSource, m, m); x.restore();
  if (pad && bw) { x.strokeStyle = hex(o.color); x.lineWidth = bw; x.beginPath(); x.roundRect(rect.x + bw / 2, rect.y + bw / 2, rect.w - bw, rect.h - bw, Math.max(0, rad - bw / 2)); x.stroke(); } return out;
}, { tag: '-framed' }), { multiple: true, options: [num('width', 'Border width (px)', 24, 0, 400), col('color', 'Border colour', '#111827'), num('pad', 'Gap between image and border (px)', 0, 0, 400), col('padColor', 'Gap colour', '#ffffff'), num('radius', 'Corner radius (px)', 0, 0, 400), num('shadow', 'Drop shadow size (px, 0 = off)', 0, 0, 120), ...bgSel('bg', 'Outer background', 'clear'), ...OUT] });

const split = it('x', 'x', 'table', 'x', (files, o) => batch(files, o, 'First tile', async (cv, _f, _i, L) => fx.gridTiles(cv.width, cv.height, Number(o.cols), Number(o.rows)).map(t => { const out = L.makeCanvas(t.w, t.h); L.ctx2d(out).drawImage(cv as CanvasImageSource, t.x, t.y, t.w, t.h, 0, 0, t.w, t.h); return out; }), { tag: '' }), { multiple: true, options: [num('cols', 'Columns', 3, 1, 20), num('rows', 'Rows', 1, 1, 20), ...OUT.slice(0, 2)] });

const stitch = it('x', 'x', 'table', 'x', async (files, o) => {
  const L = await lib(), imgs: Cv[] = []; for (const f of files) imgs.push(await natural(L, f, f.name)); const gap = Number(o.gap), dir = String(o.dir), cols = dir === 'grid' ? Math.max(1, Number(o.cols)) : dir === 'h' ? imgs.length : 1, rows = Math.ceil(imgs.length / cols), fit = String(o.fit) === 'fit';
  const cellW = fit ? (dir === 'v' ? Math.max(...imgs.map(i => i.width)) : dir === 'h' ? 0 : Math.max(...imgs.map(i => i.width))) : 0; void cellW;
  const sized = imgs.map(i => { if (!fit) return { cv: i, w: i.width, h: i.height }; if (dir === 'h') { const th = Math.min(...imgs.map(j => j.height)); return { cv: i, w: Math.round((i.width * th) / i.height), h: th }; } if (dir === 'v') { const tw = Math.min(...imgs.map(j => j.width)); return { cv: i, w: tw, h: Math.round((i.height * tw) / i.width) }; } const tw = Math.min(...imgs.map(j => j.width)), th = Math.min(...imgs.map(j => j.height)); return { cv: i, w: tw, h: th }; });
  const colW: number[] = Array(cols).fill(0), rowH: number[] = Array(rows).fill(0); sized.forEach((s, k) => { colW[k % cols] = Math.max(colW[k % cols], s.w); rowH[Math.floor(k / cols)] = Math.max(rowH[Math.floor(k / cols)], s.h); });
  const W = colW.reduce((a, b) => a + b, 0) + gap * (cols + 1), H = rowH.reduce((a, b) => a + b, 0) + gap * (rows + 1); if (W * H > 120e6) throw new ToolError('The combined image would be too large.');
  const out = filled(L, W, H, bgVal(o, 'bg')), x = L.ctx2d(out); x.imageSmoothingQuality = 'high';
  sized.forEach((s, k) => { const cx = gap + colW.slice(0, k % cols).reduce((a, b) => a + b + gap, 0), cy = gap + rowH.slice(0, Math.floor(k / cols)).reduce((a, b) => a + b + gap, 0); x.drawImage(s.cv as CanvasImageSource, cx + (colW[k % cols] - s.w) / 2, cy + (rowH[Math.floor(k / cols)] - s.h) / 2, s.w, s.h); });
  const { blob, ext } = await encode(L, out, o); return { text: `${files.length} images → ${W}×${H}px · ${human(blob.size)}`, html: imgTag(await blobUrl(blob), 'Combined image'), files: [{ name: `combined.${ext}`, blob }] };
}, { multiple: true, minFiles: 2, options: [sel('dir', 'Layout', [['v', 'Stack vertically (screenshot stitch)'], ['h', 'Side by side'], ['grid', 'Grid']]), { ...num('cols', 'Columns', 2, 1, 12), showIf: { key: 'dir', is: 'grid' } }, sel('fit', 'Sizing', [['fit', 'Match sizes'], ['keep', 'Keep original sizes']]), num('gap', 'Gap (px)', 0, 0, 200), ...bgSel('bg', 'Background', 'color'), ...OUT] });

const watermark = it('x', 'x', 'image', 'x', (files, o) => {
  const useLogo = !!o.logo && files.length > 1, logoFile = useLogo ? files[files.length - 1] : null, targets = useLogo ? files.slice(0, -1) : files;
  return (async () => { const L = await lib(), logo = logoFile ? await natural(L, logoFile, logoFile.name) : null;
    return batch(targets, o, 'Watermarked image', async (cv) => {
      const w = cv.width, h = cv.height, x = L.ctx2d(cv), size = Math.max(8, (Number(o.size) / 100) * Math.min(w, h)), op = Number(o.opacity) / 100, pos = String(o.pos), m = Math.max(8, size * 0.6);
      x.save(); x.globalAlpha = op; let iw = 0, ih = 0; const text = String(o.text);
      if (logo) { iw = size * 3; ih = (logo.height * iw) / logo.width; } else { x.font = `700 ${size}px system-ui, sans-serif`; iw = x.measureText(text).width; ih = size; }
      const draw = (cx: number, cy: number) => { x.save(); x.translate(cx, cy); x.rotate((Number(o.angle) * Math.PI) / 180); if (logo) x.drawImage(logo as CanvasImageSource, -iw / 2, -ih / 2, iw, ih); else { x.font = `700 ${size}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = Math.max(1, size / 12); x.strokeStyle = hex(o.shadowColor, '#000000'); x.strokeText(text, 0, 0); x.fillStyle = hex(o.color); x.fillText(text, 0, 0); } x.restore(); };
      if (!logo && !text.trim()) throw new ToolError('Enter the watermark text, or tick “use the last file as a logo” and add a logo image.');
      if (pos === 'tile') { const gx = iw + size * 2, gy = ih + size * 2; for (let yy = -h; yy < h * 2; yy += gy) for (let xx = -w; xx < w * 2; xx += gx) draw(xx + ((Math.round(yy / gy) % 2) * gx) / 2, yy); }
      else { const cxm = { l: m + iw / 2, c: w / 2, r: w - m - iw / 2 }, cym = { t: m + ih / 2, m: h / 2, b: h - m - ih / 2 }, map: Record<string, [number, number]> = { tl: [cxm.l, cym.t], tc: [cxm.c, cym.t], tr: [cxm.r, cym.t], ml: [cxm.l, cym.m], mc: [cxm.c, cym.m], mr: [cxm.r, cym.m], bl: [cxm.l, cym.b], bc: [cxm.c, cym.b], br: [cxm.r, cym.b] }; draw(...map[pos]); }
      x.restore(); return cv;
    }, { tag: '-watermarked' }); })();
}, { multiple: true, options: [txt('text', 'Watermark text', '© Your name'), chk('logo', 'Use the last file as a logo instead of text'), sel('pos', 'Position', [['br', 'Bottom right'], ['bl', 'Bottom left'], ['bc', 'Bottom centre'], ['tr', 'Top right'], ['tl', 'Top left'], ['tc', 'Top centre'], ['mc', 'Centre'], ['ml', 'Middle left'], ['mr', 'Middle right'], ['tile', 'Repeat across the image']]), num('size', 'Size (% of the shorter side)', 6, 1, 60), num('opacity', 'Opacity (%)', 60, 5, 100), num('angle', 'Rotation (°)', 0, -180, 180), col('color', 'Text colour', '#ffffff'), col('shadowColor', 'Outline colour', '#000000'), ...OUT] });

const compare = it('x', 'x', 'image', 'x', async (files, o) => {
  const L = await lib(), a = await natural(L, files[0], files[0].name), b0 = await natural(L, files[1], files[1].name), W = a.width, H = a.height, b = L.makeCanvas(W, H); L.ctx2d(b).drawImage(b0 as CanvasImageSource, 0, 0, W, H);
  const lab = (x: CanvasRenderingContext2D, t: string, px: number, py: number) => { const fs = Math.max(12, Math.round(W / 40)); x.font = `700 ${fs}px system-ui, sans-serif`; const tw = x.measureText(t).width; x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.roundRect(px, py, tw + fs, fs * 1.8, fs / 2); x.fill(); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, px + fs / 2, py + fs * 0.9); };
  let out: Cv; const la = String(o.labelA), lb = String(o.labelB);
  if (o.style === 'side') { out = filled(L, W * 2 + 8, H, '#ffffff'); const x = L.ctx2d(out); x.drawImage(a as CanvasImageSource, 0, 0); x.drawImage(b as CanvasImageSource, W + 8, 0); if (la) lab(x, la, 12, 12); if (lb) lab(x, lb, W + 20, 12); }
  else { const pos = Math.round((Number(o.split) / 100) * W); out = L.makeCanvas(W, H); const x = L.ctx2d(out); x.drawImage(a as CanvasImageSource, 0, 0); x.save(); x.beginPath(); x.rect(pos, 0, W - pos, H); x.clip(); x.drawImage(b as CanvasImageSource, 0, 0); x.restore(); x.fillStyle = '#fff'; x.fillRect(pos - 2, 0, 4, H); x.beginPath(); x.arc(pos, H / 2, Math.max(14, W / 50), 0, Math.PI * 2); x.fill(); if (la) lab(x, la, 12, 12); if (lb) { x.font = `700 ${Math.max(12, Math.round(W / 40))}px system-ui, sans-serif`; lab(x, lb, W - x.measureText(lb).width - Math.max(12, Math.round(W / 40)) - 12, 12); } }
  const { blob, ext } = await encode(L, out, o); return { text: `Compared ${files[0].name} with ${files[1].name}${files[1].size && files[0].size ? `\n${formatKB(files[0].size)} → ${formatKB(files[1].size)} (${Math.round((files[1].size / files[0].size - 1) * 100)}%)` : ''}`, html: imgTag(await blobUrl(blob), 'Comparison'), files: [{ name: `comparison.${ext}`, blob }] };
}, { multiple: true, minFiles: 2, options: [sel('style', 'Style', [['split', 'Before / after split'], ['side', 'Side by side']]), { ...num('split', 'Split position (%)', 50, 1, 99), showIf: { key: 'style', is: 'split' } }, txt('labelA', 'Left label', 'Before'), txt('labelB', 'Right label', 'After'), ...OUT.slice(0, 2)] });

export const transformTools = combine({ id: 'image-transform', name: 'Crop, Rotate, Round, Border, Split, Combine & Watermark', description: 'Crop to a ratio or size, rotate at any angle, round corners or make circles, add borders and shadows, split into a grid, stitch images together, watermark and compare before/after. Many images at once.', icon: 'image', category: IMG, audience: 'consumer', keywords: ['crop image', 'rotate image', 'flip image', 'circle crop', 'rounded corners', 'image border', 'split image', 'grid', 'combine images', 'merge images', 'stitch screenshots', 'watermark', 'compare images', 'before after', 'batch crop', 'batch rotate', 'trim'], accept: ACCEPT }, [
  member('crop', 'Crop', crop), member('rotate', 'Rotate & flip', rotate), member('round', 'Round corners / circle', round), member('border', 'Border & shadow', border), member('split', 'Split into a grid', split), member('stitch', 'Combine / stitch images', stitch), member('watermark', 'Watermark', watermark), member('compare', 'Compare before / after', compare),
]);

// ── Background remover ───────────────────────────────────────────────────
const fillBg = (L: L, cv: Cv, o: ToolOpts): Cv => { const fill = bgVal(o, 'fill'); if (!fill) return cv; const out = filled(L, cv.width, cv.height, fill); L.ctx2d(out).drawImage(cv as CanvasImageSource, 0, 0); return out; };
const BG_OPT = bgSel('fill', 'Background after removal', 'clear');
const bgKey = it('x', 'x', 'image', 'x', (files, o) => batch(files, o, 'Background removed', async (cv, _f, _i, L) => { const d = getData(L, cv), n = fx.chromaKey(d.data, rgb(o.key, '#00ff00'), Number(o.tol), Number(o.soft)); if (!n) throw new ToolError('No pixels matched that colour — raise the tolerance or pick the colour again.'); putData(L, cv, d); return fillBg(L, cv, o); }, { forcePng: !bgVal(o, 'fill'), tag: '-nobg' }), { multiple: true, options: [col('key', 'Colour to remove', '#00ff00'), num('tol', 'Tolerance', 30, 0, 100), num('soft', 'Soft edge', 10, 0, 50), ...BG_OPT, ...OUT] });
const bgAuto = it('x', 'x', 'image', 'x', (files, o) => batch(files, o, 'Background removed', async (cv, _f, _i, L) => { const d = getData(L, cv), n = fx.floodBackground(d.data, cv.width, cv.height, Number(o.tol), o.keyMode === 'color' ? rgb(o.key) : undefined); if (!n) throw new ToolError('Nothing to remove — the edges do not look like a plain background. Try a higher tolerance or the colour mode.'); putData(L, cv, d); return fillBg(L, cv, o); }, { forcePng: !bgVal(o, 'fill'), tag: '-nobg' }), { multiple: true, options: [num('tol', 'Tolerance', 22, 0, 100), sel('keyMode', 'Background to remove', [['auto', 'Detect from the corners'], ['color', 'Pick a colour']]), { ...col('key', 'Colour to remove', '#ffffff'), showIf: { key: 'keyMode', is: 'color' } }, ...BG_OPT, ...OUT] });
const bgSig = it('x', 'x', 'image', 'x', (files, o) => batch(files, o, 'Signature', async (cv, _f, _i, L) => { const d = getData(L, cv); fx.extractInk(d.data, rgb(o.ink, '#0b2a6f'), Number(o.sens)); putData(L, cv, d); let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1; for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d.data[(y * cv.width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < 0) throw new ToolError('No ink found — try a higher sensitivity or a clearer photo.'); if (!o.trim) return cv; const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03), cx = Math.max(0, x0 - pad), cy = Math.max(0, y0 - pad), cw = Math.min(cv.width - cx, x1 - x0 + 1 + pad * 2), ch = Math.min(cv.height - cy, y1 - y0 + 1 + pad * 2), out = L.makeCanvas(cw, ch); L.ctx2d(out).drawImage(cv as CanvasImageSource, cx, cy, cw, ch, 0, 0, cw, ch); return out; }, { forcePng: true, tag: '-signature' }), { multiple: true, options: [col('ink', 'Ink colour', '#0b2a6f'), num('sens', 'Sensitivity', 50, 5, 100), chk('trim', 'Trim empty space around it', true), txt('suffix', 'Add to file names', '')] });
export const backgroundTools = combine({ id: 'background-remover', name: 'Background Remover & Signature Extractor', description: 'Make a plain background transparent (flood from the edges), key out a colour such as a green screen, or lift a signature off a photo of paper. Runs on your device — no AI upload.', icon: 'image', category: IMG, audience: 'consumer', keywords: ['remove background', 'transparent background', 'green screen', 'chroma key', 'remove white background', 'signature extractor', 'png transparent', 'cutout'], accept: ACCEPT }, [member('auto', 'Remove a plain background', bgAuto), member('key', 'Remove a colour (green screen)', bgKey), member('signature', 'Extract a signature', bgSig)]);

// ── Mockups & screenshot studio ──────────────────────────────────────────
const DEVICES: [string, string][] = [['none', 'No frame (just background, padding & shadow)'], ['browser', 'Browser window'], ['macos', 'macOS window'], ['windows', 'Windows window'], ['phone', 'Phone'], ['tablet', 'Tablet'], ['laptop', 'Laptop']];
export const mockupTool = it('image-mockup', 'Screenshot Studio & Device Mockups', 'image', 'Put screenshots in a browser, macOS, Windows, phone, tablet or laptop frame on a gradient, solid or transparent background with shadow.', (files, o) => batch(files, o, 'Mockup', async (shot, _f, _i, L) => {
  const dev = String(o.device), sw = shot.width, sh = shot.height, pad = Math.round((Number(o.pad) / 100) * Math.max(sw, sh) * 0.5), dark = o.theme === 'dark', r0 = Number(o.radius);
  const bar = dev === 'browser' || dev === 'macos' || dev === 'windows' ? Math.max(28, Math.round(sw * 0.035)) : 0, bez = dev === 'phone' ? Math.round(sw * 0.045) : dev === 'tablet' ? Math.round(sw * 0.04) : dev === 'laptop' ? Math.round(sw * 0.02) : 0;
  const fw = sw + bez * 2, fh = sh + bar + bez * 2 + (dev === 'phone' ? Math.round(sw * 0.02) : 0), base = dev === 'laptop' ? Math.round(fh * 0.045) : 0, W = fw + pad * 2, H = fh + base + pad * 2;
  const out = L.makeCanvas(W, H), x = L.ctx2d(out); if (W * H > 120e6) throw new ToolError('That would be too large — lower the padding.');
  if (o.bgType === 'gradient') { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, hex(o.c1, '#6366f1')); g.addColorStop(1, hex(o.c2, '#ec4899')); x.fillStyle = g; x.fillRect(0, 0, W, H); } else if (o.bgType === 'solid') { x.fillStyle = hex(o.c1, '#6366f1'); x.fillRect(0, 0, W, H); }
  const fx0 = pad, fy0 = pad, rad = dev === 'phone' ? Math.round(sw * 0.1) : dev === 'tablet' ? Math.round(sw * 0.05) : dev === 'laptop' ? Math.round(sw * 0.02) : r0, frameCol = dev === 'phone' || dev === 'tablet' || dev === 'laptop' ? (o.theme === 'light' ? '#e5e7eb' : '#0b0b0f') : dark ? '#1f2330' : '#f3f4f6';
  if (Number(o.shadow) > 0) { x.save(); x.shadowColor = `rgba(0,0,0,${Math.min(0.6, Number(o.shadow) / 150)})`; x.shadowBlur = Number(o.shadow) * (W / 400); x.shadowOffsetY = Number(o.shadow) * (W / 900) * 1.2; x.fillStyle = frameCol; x.beginPath(); x.roundRect(fx0, fy0, fw, fh, rad); x.fill(); x.restore(); }
  x.save(); x.beginPath(); x.roundRect(fx0, fy0, fw, fh, rad); x.clip(); x.fillStyle = frameCol; x.fillRect(fx0, fy0, fw, fh);
  if (bar) { const txt = dark ? '#d1d5db' : '#4b5563'; x.fillStyle = dark ? '#2a2f3d' : '#e5e7eb'; x.fillRect(fx0, fy0, fw, bar); const cy = fy0 + bar / 2, rr = bar * 0.17;
    if (dev === 'macos' || dev === 'browser') ['#ff5f57', '#febc2e', '#28c840'].forEach((c0, i) => { x.fillStyle = c0; x.beginPath(); x.arc(fx0 + bar * 0.6 + i * bar * 0.5, cy, rr, 0, Math.PI * 2); x.fill(); });
    if (dev === 'windows') { x.strokeStyle = txt; x.lineWidth = Math.max(1, bar / 22); for (let i = 0; i < 3; i++) { const bx = fx0 + fw - bar * (0.9 + i * 0.9); if (i === 0) { x.beginPath(); x.moveTo(bx - rr, cy - rr); x.lineTo(bx + rr, cy + rr); x.moveTo(bx + rr, cy - rr); x.lineTo(bx - rr, cy + rr); x.stroke(); } else if (i === 1) x.strokeRect(bx - rr, cy - rr, rr * 2, rr * 2); else { x.beginPath(); x.moveTo(bx - rr, cy); x.lineTo(bx + rr, cy); x.stroke(); } } }
    if (dev === 'browser' || dev === 'windows') { const ux = fx0 + (dev === 'browser' ? bar * 2.3 : bar * 0.6), uw = fw - (dev === 'browser' ? bar * 3.6 : bar * 4.4); x.fillStyle = dark ? '#171a24' : '#ffffff'; x.beginPath(); x.roundRect(ux, cy - bar * 0.3, Math.max(40, uw), bar * 0.6, bar * 0.3); x.fill(); x.fillStyle = txt; x.font = `${Math.round(bar * 0.34)}px system-ui, sans-serif`; x.textBaseline = 'middle'; x.fillText(String(o.url), ux + bar * 0.35, cy + 1, Math.max(30, uw - bar * 0.7)); }
    if (dev === 'macos' && String(o.url)) { x.fillStyle = txt; x.font = `${Math.round(bar * 0.38)}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(o.url), fx0 + fw / 2, cy + 1); } }
  const ix = fx0 + bez, iy = fy0 + bar + bez + (dev === 'phone' ? Math.round(sw * 0.01) : 0); x.save(); if (dev === 'phone' || dev === 'tablet') { x.beginPath(); x.roundRect(ix, iy, sw, sh, Math.max(0, rad - bez)); x.clip(); } x.drawImage(shot as CanvasImageSource, ix, iy); x.restore();
  if (dev === 'phone') { x.fillStyle = '#000'; x.beginPath(); x.roundRect(fx0 + fw / 2 - sw * 0.14, fy0 + bez * 0.9, sw * 0.28, bez * 0.9, bez); x.fill(); }
  x.restore();
  if (dev === 'laptop') { const g = x.createLinearGradient(0, fy0 + fh, 0, fy0 + fh + base); g.addColorStop(0, '#c9ccd2'); g.addColorStop(1, '#8e929a'); x.fillStyle = g; x.beginPath(); x.roundRect(fx0 - fw * 0.06, fy0 + fh, fw * 1.12, base, [0, 0, base, base]); x.fill(); x.fillStyle = '#7a7e86'; x.beginPath(); x.roundRect(fx0 + fw / 2 - fw * 0.07, fy0 + fh, fw * 0.14, base * 0.45, [0, 0, base / 2, base / 2]); x.fill(); }
  return out;
}, { forcePng: o.bgType === 'transparent', tag: '-mockup' }), { multiple: true, options: [
  sel('device', 'Frame', DEVICES), sel('theme', 'Frame style', [['dark', 'Dark'], ['light', 'Light']]), txt('url', 'Address / title text', 'example.com'),
  sel('bgType', 'Background', [['gradient', 'Gradient'], ['solid', 'Solid colour'], ['transparent', 'Transparent']]), col('c1', 'Colour 1', '#6366f1'), { ...col('c2', 'Colour 2', '#ec4899'), showIf: { key: 'bgType', is: 'gradient' } },
  num('pad', 'Padding around the frame (%)', 12, 0, 60), num('radius', 'Corner radius (px, window frames)', 14, 0, 200), num('shadow', 'Shadow (0–100)', 40, 0, 100), ...OUT] });

// ── GIF maker / splitter ─────────────────────────────────────────────────
type GifFrame = { rgba: Uint8ClampedArray; delay: number };
async function decodeGif(buf: Uint8Array): Promise<{ w: number; h: number; frames: GifFrame[] }> {
  const { parseGIF, decompressFrames } = await import('gifuct-js'), gif = parseGIF(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer), fr = decompressFrames(gif, true), w = gif.lsd.width, h = gif.lsd.height;
  if (!fr.length) throw new ToolError('This GIF has no frames.'); if (fr.length > 600) throw new ToolError('This GIF has more than 600 frames — trim it first.');
  const L = await lib(), full = L.makeCanvas(w, h), fx0 = L.ctx2d(full), out: GifFrame[] = []; let prev: ImageData | null = null;
  for (const f of fr) { if (prev) fx0.putImageData(prev, 0, 0); const patch = new ImageData(new Uint8ClampedArray(f.patch), f.dims.width, f.dims.height), tmp = L.makeCanvas(f.dims.width, f.dims.height); L.ctx2d(tmp).putImageData(patch, 0, 0); fx0.drawImage(tmp as CanvasImageSource, f.dims.left, f.dims.top); out.push({ rgba: new Uint8ClampedArray(fx0.getImageData(0, 0, w, h).data), delay: Math.max(20, f.delay || 100) }); if (f.disposalType === 2) { fx0.clearRect(f.dims.left, f.dims.top, f.dims.width, f.dims.height); prev = fx0.getImageData(0, 0, w, h); } else prev = f.disposalType === 3 ? prev : fx0.getImageData(0, 0, w, h); }
  return { w, h, frames: out };
}
async function encodeGif(frames: GifFrame[], w: number, h: number, loop: number, colors: number): Promise<Blob> {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc'), g = GIFEncoder();
  for (const f of frames) { const pal = quantize(f.rgba, Math.max(2, Math.min(256, colors)), { format: 'rgba4444', oneBitAlpha: true }), idx = applyPalette(f.rgba, pal, 'rgba4444'), ti = pal.findIndex((p: number[]) => p.length > 3 && p[3] === 0); g.writeFrame(idx, w, h, { palette: pal, delay: f.delay, repeat: loop, transparent: ti >= 0, transparentIndex: ti >= 0 ? ti : 0 }); }
  g.finish(); return new Blob([g.bytes() as BlobPart], { type: 'image/gif' });
}
const gifMake = it('x', 'x', 'image', 'x', async (files, o) => {
  const L = await lib(), maxW = Number(o.width); const first = await natural(L, files[0], files[0].name), W = Math.min(maxW, first.width), H = Math.round((first.height * W) / first.width), frames: GifFrame[] = [];
  for (const f of files) { const cv = await natural(L, f, f.name), s = filled(L, W, H, hex(o.bg)); const sc = Math.min(W / cv.width, H / cv.height), dw = Math.round(cv.width * sc), dh = Math.round(cv.height * sc); L.ctx2d(s).drawImage(cv as CanvasImageSource, (W - dw) / 2, (H - dh) / 2, dw, dh); frames.push({ rgba: new Uint8ClampedArray(getData(L, s).data), delay: Math.round(Number(o.delay)) }); }
  let list = o.order === 'reverse' ? [...frames].reverse() : o.order === 'pingpong' ? [...frames, ...[...frames].slice(1, -1).reverse()] : frames;
  if (list.length * W * H > 300e6) throw new ToolError('That GIF would be too heavy — use a smaller width or fewer images.');
  const blob = await encodeGif(list, W, H, o.loop ? 0 : -1, Number(o.colors)); return { text: `${list.length} frames · ${W}×${H}px · ${human(blob.size)}`, html: imgTag(await blobUrl(blob), 'GIF'), files: [{ name: 'animation.gif', blob }] };
}, { multiple: true, minFiles: 2, options: [num('delay', 'Frame delay (ms)', 300, 20, 10000), num('width', 'Width (px)', 480, 16, 1600), sel('order', 'Order', [['normal', 'As listed'], ['reverse', 'Reversed'], ['pingpong', 'Ping-pong (forward then back)']]), chk('loop', 'Loop forever', true), num('colors', 'Colours (2–256)', 256, 2, 256), col('bg', 'Background', '#ffffff')] });
const gifFrames = it('x', 'x', 'image', 'x', async (files, o) => {
  const L = await lib(), buf = await readBytes(files[0]); if (sniffImage(buf) !== 'gif') throw new ToolError('Choose a GIF file.'); const { w, h, frames } = await decodeGif(buf), out: { name: string; blob: Blob }[] = [], step = Math.max(1, Number(o.every)), pad = String(frames.length).length;
  for (let i = 0; i < frames.length; i += step) { const cv = fromData(L, frames[i].rgba, w, h), e = await encode(L, cv, o); out.push({ name: `${baseName(files[0].name)}-${String(i + 1).padStart(pad, '0')}.${e.ext}`, blob: e.blob }); }
  return { text: `${frames.length} frames (${w}×${h}px), saved ${out.length}`, html: imgTag(await blobUrl(out[0].blob), 'First frame'), files: out, stats: [['Frames', String(frames.length)], ['Duration', `${(frames.reduce((s, f) => s + f.delay, 0) / 1000).toFixed(1)} s`], ['Saved', String(out.length)]] };
}, { accept: 'image/gif,.gif', options: [num('every', 'Save every Nth frame', 1, 1, 100), ...OUT] });
const gifResize = it('x', 'x', 'image', 'x', async (files, o) => {
  const L = await lib(), out: { name: string; blob: Blob }[] = []; let b4 = 0, af = 0;
  for (const f of files) { const buf = await readBytes(f); if (sniffImage(buf) !== 'gif') throw new ToolError(`${f.name} is not a GIF.`); const { w, h, frames } = await decodeGif(buf), nw = Math.min(w, Math.max(8, Math.round(Number(o.width)))), nh = Math.round((h * nw) / w), sp = Number(o.speed) / 100, keep = Math.max(1, Math.round(Number(o.every)));
    const fr = frames.filter((_, i) => i % keep === 0).map(g => { const cv = fromData(L, g.rgba, w, h), s = nw === w ? cv : L.scaleCanvas(cv, nw, nh); return { rgba: new Uint8ClampedArray(getData(L, s).data), delay: Math.max(20, Math.round((g.delay * keep) / sp)) }; });
    const blob = await encodeGif(fr, nw, nh, 0, Number(o.colors)); out.push({ name: `${baseName(f.name)}-small.gif`, blob }); b4 += f.size; af += blob.size; }
  return { text: out.map(f => `${f.name}  ${formatKB(f.blob.size)}`).join('\n'), html: imgTag(await blobUrl(out[0].blob), 'GIF'), files: out, stats: [['Before', formatKB(b4)], ['After', formatKB(af)]] };
}, { multiple: true, accept: 'image/gif,.gif', options: [num('width', 'Width (px)', 360, 8, 1600), num('colors', 'Colours (2–256)', 128, 2, 256), num('every', 'Keep every Nth frame', 1, 1, 10), num('speed', 'Speed (%)', 100, 25, 400)] });
export const gifTools = combine({ id: 'gif-tools', name: 'GIF Maker, Splitter & Optimizer', description: 'Make a GIF from images, split a GIF into frames, or shrink a GIF by resizing, reducing colours and dropping frames.', icon: 'image', category: IMG, audience: 'consumer', keywords: ['gif maker', 'images to gif', 'gif to png', 'gif frames', 'gif compressor', 'gif resize', 'animated gif'], accept: ACCEPT }, [member('make', 'Images → GIF', gifMake), member('frames', 'GIF → frames', gifFrames), member('optimize', 'Shrink / resize a GIF', gifResize)]);

// ── Inspector ────────────────────────────────────────────────────────────
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export const inspectorTool = it('image-inspector', 'Image Info & Viewer', 'image', 'Dimensions, aspect ratio, megapixels, file size, format, transparency and average colour for any images — with a preview.', async (files) => {
  const L = await lib(), rows: string[] = []; let html = '';
  for (const f of files.slice(0, 50)) { const bytes = await readBytes(f), kind = sniffImage(bytes) ?? f.type; const src = await L.decodeImage(f, { svgScale: 1, name: f.name });
    try { const s = Math.min(1, 128 / Math.max(src.w, src.h)), tw = Math.max(1, Math.round(src.w * s)), th = Math.max(1, Math.round(src.h * s)), cv = L.makeCanvas(tw, th); src.draw(L.ctx2d(cv), 0, 0, src.w, src.h, 0, 0, tw, th); const d = L.ctx2d(cv).getImageData(0, 0, tw, th).data; let r = 0, g = 0, b = 0, n = 0, a = false; const set = new Set<number>(); for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 255) a = true; if (d[i + 3] > 0) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; set.add(((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)); } }
      const k = gcd(src.w, src.h), avg = n ? toHex({ r: r / n, g: g / n, b: b / n, a: 1 }) : '—';
      rows.push(`${f.name}\n  Size         ${src.w} × ${src.h} px  (${((src.w * src.h) / 1e6).toFixed(2)} MP)\n  Aspect ratio ${src.w / k}:${src.h / k}  (${(src.w / src.h).toFixed(3)})\n  Format       ${String(kind)}\n  File size    ${human(f.size)}  (${(f.size / (src.w * src.h)).toFixed(2)} bytes per pixel)\n  Transparency ${a ? 'yes' : 'no'}\n  Average      ${avg}\n  Colour range ~${set.size.toLocaleString()} distinct colours (sampled)`);
      if (files.length === 1) html = imgTag(await blobUrl(new Blob([bytes as BlobPart], { type: f.type || `image/${kind}` })), f.name); } finally { src.close(); } }
  return { text: rows.join('\n\n'), html, stats: [['Images', String(files.length)]] };
}, { multiple: true });

export const imageTools2: ToolDef[] = [effectsTool, transformTools, backgroundTools, mockupTool, gifTools, inspectorTool];
