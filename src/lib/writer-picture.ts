// Pixel work for pictures: recolour, transparency, key colour, crop and compress. These bake the result into
// the picture (the untouched original is kept so "Reset picture" still works). Pure sizing maths lives in
// writer-shapes.ts; this file needs a canvas.
import { cropRect, fitWithin } from './writer-shapes';

export const RECOLORS: Record<string, string> = {
  'No recolour': 'none',
  Grayscale: 'grayscale(1)',
  Sepia: 'sepia(1)',
  'Blue tone': 'sepia(1) hue-rotate(180deg) saturate(1.6)',
  'Green tone': 'sepia(1) hue-rotate(60deg) saturate(1.4)',
  'Washout': 'grayscale(0.6) brightness(1.4) contrast(0.6)',
  Invert: 'invert(1)',
  'High contrast': 'contrast(1.8) saturate(1.3)',
};

export interface Bake {
  filter?: string;
  alpha?: number;
  /** Make pixels within `tolerance` (0–255 per channel) of this colour transparent. */
  key?: { color: string; tolerance: number };
  ratio?: number;
  maxSide?: number;
  /** Output as JPEG at this quality (0–1); otherwise PNG. */
  jpeg?: number;
}
export async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
export async function bake(src: string, o: Bake): Promise<string> {
  const img = await loadImage(src);
  const crop = o.ratio ? cropRect(img.naturalWidth, img.naturalHeight, o.ratio) : { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  const size = fitWithin(crop.w, crop.h, o.maxSide ?? 8192);
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext('2d')!;
  if (o.jpeg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size.w, size.h);
  }
  ctx.filter = o.filter && o.filter !== 'none' ? o.filter : 'none';
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, size.w, size.h);
  if (o.key) {
    const data = ctx.getImageData(0, 0, size.w, size.h);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(o.key!.color.slice(i, i + 2), 16));
    for (let i = 0; i < data.data.length; i += 4) {
      if (Math.max(Math.abs(data.data[i] - r), Math.abs(data.data[i + 1] - g), Math.abs(data.data[i + 2] - b)) <= o.key.tolerance) data.data[i + 3] = 0;
    }
    ctx.putImageData(data, 0, 0);
  }
  const out = o.jpeg ? canvas.toDataURL('image/jpeg', o.jpeg) : canvas.toDataURL('image/png');
  if (out === 'data:,') throw new Error('The picture could not be drawn.');
  return out;
}
/** Read a chosen file as a picture data URL, or explain why not. */
export function readPicture(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return reject(new Error('Choose a PNG, JPEG, WebP or GIF picture.'));
    if (file.size > 15_000_000) return reject(new Error('Choose a picture under 15 MB.'));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('That picture could not be read.'));
    reader.readAsDataURL(file);
  });
}
