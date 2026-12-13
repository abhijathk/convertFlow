// Browser-only helpers for decoding, drawing and encoding images.
import { ToolError, readBytes } from './define';
import { sniffImage, type Plan } from './image-core';

export type Canvas2D = HTMLCanvasElement | OffscreenCanvas;
export interface Drawable { w: number; h: number; draw: (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => void; close: () => void; type: string }

export const MAX_PIXELS = 120_000_000;

export function makeCanvas(w: number, h: number): Canvas2D {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
export const ctx2d = (c: Canvas2D) => c.getContext('2d', { willReadFrequently: false }) as CanvasRenderingContext2D;

/** Decode any browser-readable image (EXIF rotation applied). SVG is rasterised at `svgScale`. */
export async function decodeImage(file: Blob, o: { svgScale?: number; name?: string } = {}): Promise<Drawable> {
  const bytes = await readBytes(file), kind = sniffImage(bytes);
  if (kind === null && !file.type.startsWith('image/')) throw new ToolError(`${o.name ?? 'This file'} is not a recognised image.`);
  if (kind === 'svg') {
    const text = new TextDecoder().decode(bytes), vb = text.match(/viewBox="([\d.\s,-]+)"/)?.[1].split(/[\s,]+/).map(Number), wA = Number(text.match(/<svg[^>]*\swidth="([\d.]+)/)?.[1]), hA = Number(text.match(/<svg[^>]*\sheight="([\d.]+)/)?.[1]);
    const bw = wA || vb?.[2] || 300, bh = hA || vb?.[3] || 150, s = o.svgScale ?? 1, url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/svg+xml' }));
    const img = new Image(); img.decoding = 'async'; img.src = url;
    try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new ToolError(`${o.name ?? 'This SVG'} could not be rendered — it may be invalid or reference external files.`); }
    const w = Math.round(bw * s), h = Math.round(bh * s); if (w * h > MAX_PIXELS) { URL.revokeObjectURL(url); throw new ToolError('That SVG scale is too large.'); }
    return { w, h, type: 'image/svg+xml', draw: (c, sx, sy, sw, sh, dx, dy, dw, dh) => c.drawImage(img, (sx / w) * bw, (sy / h) * bh, (sw / w) * bw, (sh / h) * bh, dx, dy, dw, dh), close: () => URL.revokeObjectURL(url) };
  }
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: file.type || 'image/' + kind }), { imageOrientation: 'from-image' }); }
  catch {
    if (kind !== 'heic') throw new ToolError(`${o.name ?? 'This file'} could not be decoded. It may be damaged, or in a format this browser cannot read.`);
    // iPhone HEIC/HEIF: Safari decodes it natively; elsewhere use libheif compiled to WebAssembly.
    try { const { heicTo } = await import('heic-to'); bmp = await heicTo({ blob: new Blob([bytes as BlobPart], { type: 'image/heic' }), type: 'bitmap', options: { imageOrientation: 'from-image' } }); }
    catch { throw new ToolError(`${o.name ?? 'This HEIC photo'} could not be decoded. It may be damaged or use an unsupported HEIF variant.`); }
  }
  if (bmp.width * bmp.height > MAX_PIXELS) { bmp.close(); throw new ToolError(`${o.name ?? 'This image'} is larger than ${MAX_PIXELS / 1e6} megapixels.`); }
  return { w: bmp.width, h: bmp.height, type: file.type || 'image/' + kind, draw: (c, sx, sy, sw, sh, dx, dy, dw, dh) => c.drawImage(bmp, sx, sy, sw, sh, dx, dy, dw, dh), close: () => bmp.close() };
}

/** Draw `src` per a resize plan onto a new canvas, stepping down for quality. */
export function render(src: Drawable, plan: Plan, o: { bg?: string; rotate?: number; flipH?: boolean; flipV?: boolean } = {}): Canvas2D {
  const rot = ((o.rotate ?? 0) % 360 + 360) % 360, swap = rot === 90 || rot === 270, W = swap ? plan.h : plan.w, H = swap ? plan.w : plan.h;
  let cur: Canvas2D = makeCanvas(plan.sw, plan.sh); let c = ctx2d(cur); c.imageSmoothingQuality = 'high'; src.draw(c, plan.sx, plan.sy, plan.sw, plan.sh, 0, 0, plan.sw, plan.sh);
  while (cur.width / 2 >= plan.w && cur.height / 2 >= plan.h) { const n = makeCanvas(Math.round(cur.width / 2), Math.round(cur.height / 2)), nc = ctx2d(n); nc.imageSmoothingQuality = 'high'; nc.drawImage(cur as CanvasImageSource, 0, 0, n.width, n.height); cur = n; }
  const out = makeCanvas(W, H); c = ctx2d(out); c.imageSmoothingQuality = 'high';
  if (o.bg) { c.fillStyle = o.bg; c.fillRect(0, 0, W, H); }
  c.save(); c.translate(W / 2, H / 2); c.rotate((rot * Math.PI) / 180); c.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1); c.drawImage(cur as CanvasImageSource, -plan.w / 2, -plan.h / 2, plan.w, plan.h); c.restore();
  return out;
}

export async function toBlob(c: Canvas2D, type: string, quality?: number): Promise<Blob> {
  const q = quality === undefined ? undefined : Math.min(1, Math.max(0.01, quality));
  const blob: Blob | null = 'convertToBlob' in c ? await c.convertToBlob({ type, quality: q }) : await new Promise(r => (c as HTMLCanvasElement).toBlob(r, type, q));
  if (!blob) throw new ToolError('The browser could not encode this image.');
  if (blob.type !== type && type !== 'image/png') throw new ToolError(`This browser cannot save ${type.replace('image/', '').toUpperCase()} images. Try PNG, JPEG or WebP.`);
  return blob;
}

/** Find the highest quality that keeps the file under maxBytes (binary search). */
export async function toBlobUnder(c: Canvas2D, type: string, maxBytes: number): Promise<{ blob: Blob; quality: number }> {
  if (type === 'image/png') { const b = await toBlob(c, type); return { blob: b, quality: 1 }; }
  let lo = 0.05, hi = 0.98, best: { blob: Blob; quality: number } | null = null;
  for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2, b = await toBlob(c, type, mid); if (b.size <= maxBytes) { best = { blob: b, quality: mid }; lo = mid; } else hi = mid; }
  return best ?? { blob: await toBlob(c, type, 0.05), quality: 0.05 };
}
/**
 * Reach a target file size: first lower the quality (never below minQuality, to avoid mush), then — if allowed —
 * shrink the dimensions step by step. PNG has no quality setting, so only shrinking applies.
 */
export async function toBlobTarget(c: Canvas2D, type: string, maxBytes: number, o: { shrink: boolean; minQuality?: number } = { shrink: true }): Promise<{ blob: Blob; quality: number; w: number; h: number; reached: boolean }> {
  const minQ = o.minQuality ?? 0.4; let cur = c;
  for (let step = 0; step < 12; step++) {
    let blob: Blob, q = 1;
    if (type === 'image/png') blob = await toBlob(cur, type);
    else { let lo = minQ, hi = 0.95, best: Blob | null = null, bq = minQ; for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2, b = await toBlob(cur, type, mid); if (b.size <= maxBytes) { best = b; bq = mid; lo = mid; } else hi = mid; } blob = best ?? (await toBlob(cur, type, minQ)); q = best ? bq : minQ; }
    if (blob.size <= maxBytes || !o.shrink || cur.width <= 16 || cur.height <= 16) return { blob, quality: q, w: cur.width, h: cur.height, reached: blob.size <= maxBytes };
    const f = Math.max(0.5, Math.min(0.92, Math.sqrt(maxBytes / blob.size) * 0.97));
    cur = scaleCanvas(cur, Math.max(16, Math.round(cur.width * f)), Math.max(16, Math.round(cur.height * f)));
  }
  const blob = await toBlob(cur, type, type === 'image/png' ? undefined : minQ); return { blob, quality: minQ, w: cur.width, h: cur.height, reached: blob.size <= maxBytes };
}

export const pixels = (c: Canvas2D) => ctx2d(c).getImageData(0, 0, c.width, c.height);
export async function pngBytes(c: Canvas2D): Promise<Uint8Array> { return readBytes(await toBlob(c, 'image/png')); }
export function scaleCanvas(src: Canvas2D, w: number, h: number): Canvas2D { const o = makeCanvas(w, h), c = ctx2d(o); c.imageSmoothingQuality = 'high'; let cur = src; while (cur.width / 2 >= w && cur.height / 2 >= h) { const n = makeCanvas(Math.round(cur.width / 2), Math.round(cur.height / 2)); const nc = ctx2d(n); nc.imageSmoothingQuality = 'high'; nc.drawImage(cur as CanvasImageSource, 0, 0, n.width, n.height); cur = n; } c.drawImage(cur as CanvasImageSource, 0, 0, w, h); return o; }
