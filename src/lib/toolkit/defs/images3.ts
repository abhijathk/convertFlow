// Passport & ID photos, meme / caption / text-on-image, and pattern makers (pixel art, fuse beads, cross-stitch,
// LEGO mosaic, paint-by-numbers, dithering). Pixel maths lives in pattern-core.ts.
import { sel, num, txt, chk, col, ToolError, readBytes } from '../define';
import type { ToolDef, ToolOpts, ToolOutput } from '../types';
import { combine, member } from '../combine';
import { fileTool } from './security';
import { baseName } from '../image-core';
import { parseColor, toHex as colorHex } from '../color-core';
import * as P from '../pattern-core';

const IMG = 'images' as const;
const ACCEPT = 'image/*,.svg,.avif,.webp,.bmp,.gif,.heic,.heif';
type L = typeof import('../canvas');
type Cv = import('../canvas').Canvas2D;
type Ctx = CanvasRenderingContext2D;
const lib = () => import('../canvas');
const hex = (v: unknown, fb = '#ffffff') => { try { return colorHex(parseColor(String(v))); } catch { return fb; } };
const blobUrl = async (b: Blob) => { const buf = await readBytes(b); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return `data:${b.type};base64,${btoa(s)}`; };
const imgTag = (u: string, alt = 'Result', maxH = 420) => `<img alt="${alt}" style="max-width:100%;max-height:${maxH}px;border:1px solid rgba(128,128,128,.3);border-radius:4px;background:#fff" src="${u}">`;
const ctxOf = (L: L, c: Cv) => L.ctx2d(c) as unknown as Ctx;
async function natural(L: L, f: Blob, name = ''): Promise<Cv> { const src = await L.decodeImage(f, { svgScale: 2, name }); try { return L.render(src, { w: src.w, h: src.h, sx: 0, sy: 0, sw: src.w, sh: src.h }); } finally { src.close(); } }
const it = (id: string, name: string, icon: string, description: string, runFiles: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}) => fileTool(id, name, icon, description, runFiles, { accept: ACCEPT, ...extra }, IMG);
const sub = (id: string, runFiles: NonNullable<ToolDef['runFiles']>, options: ToolDef['options'], extra: Partial<ToolDef> = {}): ToolDef => fileTool(id, 'x', 'image', 'x', runFiles, { accept: ACCEPT, options, ...extra }, IMG);

// ══ Passport & ID photos ═══════════════════════════════════════════════════
const PASSPORT: [string, string, number, number, string][] = [
  ['us', 'United States passport & visa — 2 × 2 in', 51, 51, 'Head (chin to top of hair) 25–35 mm, eyes 28–35 mm from the bottom. Plain white or off-white background.'],
  ['uk', 'United Kingdom — 35 × 45 mm', 35, 45, 'Head 29–34 mm. Plain cream or light grey background.'],
  ['eu', 'Schengen / EU (Germany, France, Italy, Spain…) — 35 × 45 mm', 35, 45, 'Head 32–36 mm (70–80% of the height). Light, plain background.'],
  ['ca', 'Canada — 50 × 70 mm', 50, 70, 'Head 31–36 mm. Plain white or light background.'],
  ['au', 'Australia — 35 × 45 mm', 35, 45, 'Head 32–36 mm. Plain white or light grey background.'],
  ['in', 'India (passport, OCI & visa) — 51 × 51 mm', 51, 51, 'Head 25–35 mm, centred. Plain white background.'],
  ['cn', 'China (passport & visa) — 33 × 48 mm', 33, 48, 'Head 28–33 mm wide face 15–22 mm. White background.'],
  ['jp', 'Japan — 35 × 45 mm', 35, 45, 'Head 32–36 mm. Plain background.'],
  ['nz', 'New Zealand — 35 × 45 mm', 35, 45, 'Head 32–36 mm. Plain light-grey background.'],
  ['mx', 'Mexico — 35 × 45 mm', 35, 45, 'Head 32–36 mm. White background.'],
];
const SHEETS: [string, string, number, number][] = [['4x6', '4 × 6 in photo print (10 × 15 cm)', 152.4, 101.6], ['5x7', '5 × 7 in', 177.8, 127], ['a4', 'A4 paper', 297, 210], ['letter', 'US Letter', 279.4, 215.9]];
const passport = it('passport-photo', 'Passport & ID Photo Maker', 'user', 'Crop a photo to the exact passport or visa size for the US, UK, EU, Canada, Australia, India, China, Japan and more, with head-size guides — then save a single photo and a print sheet (4 × 6 in or A4) to print at any photo shop.', async (files, o) => {
  if (!files.length) throw new ToolError('Choose a photo.'); const L = await lib(), src = await natural(L, files[0], files[0].name);
  const custom = o.country === 'custom', preset = PASSPORT.find(p => p[0] === o.country) ?? PASSPORT[0];
  const wmm = custom ? Number(o.cw) : preset[2], hmm = custom ? Number(o.ch) : preset[3], dpi = Number(o.dpi), W = Math.round((wmm / 25.4) * dpi), H = Math.round((hmm / 25.4) * dpi);
  if (!(W > 10 && H > 10)) throw new ToolError('Enter a valid photo size.');
  // fit the frame over the source: zoom 100% = the frame covers the image (like "fill"); offsets move the crop.
  const zoom = Math.max(10, Number(o.zoom)) / 100, base = Math.min(src.width / W, src.height / H), cw = (W * base) / zoom, ch = (H * base) / zoom;
  const cx = src.width / 2 + (Number(o.ox) / 100) * src.width, cy = src.height / 2 + (Number(o.oy) / 100) * src.height;
  const photo = L.makeCanvas(W, H), x = ctxOf(L, photo); x.fillStyle = hex(o.bg, '#ffffff'); x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high';
  x.drawImage(src as CanvasImageSource, cx - cw / 2, cy - ch / 2, cw, ch, 0, 0, W, H);
  // guide preview: head-size band and centre line
  const guide = L.makeCanvas(W, H), gx = ctxOf(L, guide); gx.drawImage(photo as CanvasImageSource, 0, 0); const mm = W / wmm;
  const headTxt = custom ? '' : preset[4], hm = headTxt.match(/Head[^\d]*(\d+)–(\d+)/); gx.lineWidth = Math.max(2, W / 300); gx.setLineDash([W / 60, W / 90]);
  gx.strokeStyle = 'rgba(230,60,60,.9)'; gx.beginPath(); gx.moveTo(W / 2, 0); gx.lineTo(W / 2, H); gx.stroke();
  if (hm) { const lo = +hm[1] * mm, hi = +hm[2] * mm, top = (H - hi) / 2 - H * 0.02; gx.strokeStyle = 'rgba(40,140,255,.95)'; for (const y of [top, top + hi - lo, top + hi]) { gx.beginPath(); gx.moveTo(0, y); gx.lineTo(W, y); gx.stroke(); } gx.setLineDash([]); gx.fillStyle = 'rgba(40,140,255,.95)'; gx.font = `${Math.round(W / 22)}px sans-serif`; gx.fillText('top of head between these lines', W * 0.04, top + (hi - lo) / 2 + W / 60); gx.fillText('chin', W * 0.04, top + hi - W / 60); }
  // print sheet with cut marks
  const [, , shL, shS] = SHEETS.find(s => s[0] === o.sheet) ?? SHEETS[0], SW = Math.round((shL / 25.4) * dpi), SH = Math.round((shS / 25.4) * dpi), gap = Math.round((2 / 25.4) * dpi);
  const nx = Math.max(1, Math.floor((SW + gap) / (W + gap))), ny = Math.max(1, Math.floor((SH + gap) / (H + gap))), sheet = L.makeCanvas(SW, SH), sx = ctxOf(L, sheet); sx.fillStyle = '#fff'; sx.fillRect(0, 0, SW, SH);
  const ox = (SW - (nx * W + (nx - 1) * gap)) / 2, oy = (SH - (ny * H + (ny - 1) * gap)) / 2; sx.strokeStyle = '#bbb'; sx.lineWidth = 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const px = ox + i * (W + gap), py = oy + j * (H + gap); sx.drawImage(photo as CanvasImageSource, px, py); sx.strokeRect(px - 0.5, py - 0.5, W + 1, H + 1); }
  const pBlob = await L.toBlob(photo, 'image/jpeg', 0.95), sBlob = await L.toBlob(sheet, 'image/jpeg', 0.95), gBlob = await L.toBlob(guide, 'image/jpeg', 0.85), b = baseName(files[0].name);
  return { text: `${wmm} × ${hmm} mm at ${dpi} dpi = ${W} × ${H} px\nPrint sheet: ${nx * ny} photos on ${SHEETS.find(s => s[0] === o.sheet)?.[1] ?? ''}\n${headTxt}\nUse Zoom and the offsets to put the top of the head between the blue lines and the chin on the lowest line, then save.`,
    html: `<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">${imgTag(await blobUrl(gBlob), 'Photo with guides', 360)}${imgTag(await blobUrl(sBlob), 'Print sheet', 360)}</div>`,
    files: [{ name: `${b}-passport-${wmm}x${hmm}mm.jpg`, blob: pBlob }, { name: `${b}-print-sheet-${o.sheet}.jpg`, blob: sBlob }], stats: [['Photo', `${W} × ${H} px`], ['Copies on the sheet', String(nx * ny)]] };
}, { options: [sel('country', 'Document', [...PASSPORT.map(([k, l]) => [k, l] as [string, string]), ['custom', 'Custom size']], 'us'), { ...num('cw', 'Width (mm)', 35, 10, 200), showIf: { key: 'country', is: 'custom' } }, { ...num('ch', 'Height (mm)', 45, 10, 200), showIf: { key: 'country', is: 'custom' } }, num('zoom', 'Zoom (%)', 100, 10, 800), num('ox', 'Move left / right (%)', 0, -50, 50), num('oy', 'Move up / down (%)', 0, -50, 50), col('bg', 'Fill colour (shown if the photo does not cover the frame)', '#ffffff'), sel('sheet', 'Print sheet', SHEETS.map(([k, l]) => [k, l] as [string, string]), '4x6'), sel('dpi', 'Resolution', [['300', '300 dpi (standard)'], ['600', '600 dpi (sharper)']], '300')], keywords: ['passport photo', 'passport photo maker', 'visa photo', 'id photo', '2x2 photo', '35x45 photo', 'passport size photo', 'photo booth', 'print sheet 4x6'] });

// ══ Meme, caption & text on image ══════════════════════════════════════════
const FONTS: [string, string][] = [['impact', 'Impact (classic meme)'], ['sans', 'Sans-serif bold'], ['serif', 'Serif'], ['mono', 'Monospace'], ['round', 'Rounded'], ['hand', 'Handwriting']];
const FONT_CSS: Record<string, string> = { impact: 'Impact, "Anton", "Haettenschweiler", "Arial Narrow Bold", "Arial Black", sans-serif', sans: '"Helvetica Neue", Arial, sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: '"SF Mono", Menlo, Consolas, monospace', round: '"Arial Rounded MT Bold", "Nunito", system-ui, sans-serif', hand: '"Comic Sans MS", "Bradley Hand", "Segoe Print", cursive' };
function wrapLines(ctx: Ctx, text: string, maxW: number): string[] { const out: string[] = []; for (const para of text.split('\n')) { const words = para.split(/\s+/).filter(Boolean); let line = ''; for (const w of words) { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } out.push(line); } return out; }
function drawBlock(ctx: Ctx, text: string, x: number, y: number, maxW: number, size: number, o: { font: string; fill: string; stroke?: string; strokeW?: number; align: CanvasTextAlign; base: 'top' | 'bottom'; upper?: boolean; shadow?: boolean; bold?: boolean }): number {
  const t = o.upper ? text.toUpperCase() : text; ctx.font = `${o.bold === false ? '' : 'bold '}${size}px ${FONT_CSS[o.font] ?? FONT_CSS.sans}`; ctx.textAlign = o.align; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  const lines = wrapLines(ctx, t, maxW), lh = size * 1.12, total = lines.length * lh, y0 = o.base === 'top' ? y : y - total;
  lines.forEach((l, i) => { const yy = y0 + i * lh; if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = size / 6; ctx.shadowOffsetY = size / 20; } if (o.stroke && o.strokeW) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeW; ctx.strokeText(l, x, yy); } ctx.fillStyle = o.fill; ctx.fillText(l, x, yy); ctx.shadowColor = 'transparent'; });
  return total;
}
async function finishOne(L: L, cv: Cv, f: File, tag: string, o: ToolOpts, label: string): Promise<ToolOutput> {
  const fmt = String(o.fmt || 'jpeg'), blob = await L.toBlob(cv, `image/${fmt}`, fmt === 'png' ? undefined : 0.92);
  return { text: `${cv.width} × ${cv.height} px`, html: imgTag(await blobUrl(blob), label), files: [{ name: `${baseName(f.name)}-${tag}.${fmt === 'jpeg' ? 'jpg' : fmt}`, blob }] };
}
const OUTFMT = sel('fmt', 'Save as', [['jpeg', 'JPEG'], ['png', 'PNG'], ['webp', 'WebP']], 'jpeg');
const meme = sub('meme', async (files, o) => {
  const L = await lib(), cv = await natural(L, files[0], files[0].name), x = ctxOf(L, cv), W = cv.width, H = cv.height, size = (Math.min(W, H) * Number(o.size)) / 100, pad = W * 0.03;
  const style = { font: String(o.font), fill: hex(o.color), stroke: hex(o.stroke, '#000000'), strokeW: size / 7, align: 'center' as CanvasTextAlign, upper: !!o.upper };
  if (String(o.top).trim()) drawBlock(x, String(o.top), W / 2, pad, W - 2 * pad, size, { ...style, base: 'top' });
  if (String(o.bottom).trim()) drawBlock(x, String(o.bottom), W / 2, H - pad, W - 2 * pad, size, { ...style, base: 'bottom' });
  return finishOne(L, cv, files[0], 'meme', o, 'Meme');
}, [txt('top', 'Top text', 'When the tool runs'), txt('bottom', 'Bottom text', 'entirely in your browser'), sel('font', 'Font', FONTS, 'impact'), num('size', 'Text size (% of image)', 10, 2, 30), col('color', 'Text colour', '#ffffff'), col('stroke', 'Outline colour', '#000000'), chk('upper', 'UPPERCASE', true), OUTFMT]);
const caption = sub('caption', async (files, o) => {
  const L = await lib(), img = await natural(L, files[0], files[0].name), W = img.width, size = (W * Number(o.size)) / 100, pad = size * 0.8;
  const probe = ctxOf(L, L.makeCanvas(10, 10)); probe.font = `${o.bold ? 'bold ' : ''}${size}px ${FONT_CSS[String(o.font)]}`; const lines = wrapLines(probe, String(o.text), W - 2 * pad), barH = Math.ceil(lines.length * size * 1.25 + 2 * pad);
  const cv = L.makeCanvas(W, img.height + barH), x = ctxOf(L, cv), top = o.where === 'top';
  x.fillStyle = hex(o.bar); x.fillRect(0, 0, W, cv.height); x.drawImage(img as CanvasImageSource, 0, top ? barH : 0);
  x.font = probe.font; x.fillStyle = hex(o.color, '#000000'); x.textBaseline = 'top'; x.textAlign = o.align === 'center' ? 'center' : 'left';
  lines.forEach((l, i) => x.fillText(l, o.align === 'center' ? W / 2 : pad, (top ? 0 : img.height) + pad + i * size * 1.25));
  return finishOne(L, cv, files[0], 'caption', o, 'Captioned image');
}, [txt('text', 'Caption', 'Me explaining that nothing gets uploaded'), sel('where', 'Caption bar', [['top', 'Above the image'], ['bottom', 'Below the image']], 'top'), sel('align', 'Alignment', [['left', 'Left'], ['center', 'Centre']], 'left'), sel('font', 'Font', FONTS, 'sans'), chk('bold', 'Bold', false), num('size', 'Text size (% of width)', 5, 1, 20), col('bar', 'Bar colour', '#ffffff'), col('color', 'Text colour', '#111111'), OUTFMT]);
const addText = sub('addtext', async (files, o) => {
  const L = await lib(), cv = await natural(L, files[0], files[0].name), x = ctxOf(L, cv), W = cv.width, H = cv.height, size = (Math.min(W, H) * Number(o.size)) / 100;
  x.save(); x.translate((W * Number(o.x)) / 100, (H * Number(o.y)) / 100); x.rotate((Number(o.rot) * Math.PI) / 180); x.globalAlpha = Number(o.opacity) / 100;
  if (o.box) { x.font = `bold ${size}px ${FONT_CSS[String(o.font)]}`; const lines = wrapLines(x, String(o.text), W * 0.9), w = Math.max(...lines.map(l => x.measureText(l).width)) + size, h = lines.length * size * 1.12 + size * 0.6; x.fillStyle = hex(o.boxc, '#000000'); const bx = o.align === 'center' ? -w / 2 : o.align === 'right' ? -w : 0; x.fillRect(bx - size * 0.1, -size * 0.3, w, h); }
  drawBlock(x, String(o.text), o.align === 'center' ? 0 : o.align === 'right' ? 0 : size / 2, 0, W * 0.9, size, { font: String(o.font), fill: hex(o.color), stroke: o.outline ? hex(o.stroke, '#000000') : undefined, strokeW: o.outline ? size / 8 : 0, align: String(o.align) as CanvasTextAlign, base: 'top', shadow: !!o.shadow });
  x.restore();
  return finishOne(L, cv, files[0], 'text', o, 'Image with text');
}, [txt('text', 'Text', 'Hello from ConvertFlow'), sel('font', 'Font', FONTS, 'sans'), num('size', 'Size (% of image)', 8, 1, 40), num('x', 'Position across (%)', 50, 0, 100), num('y', 'Position down (%)', 75, 0, 100), sel('align', 'Anchor', [['left', 'Left edge'], ['center', 'Centre'], ['right', 'Right edge']], 'center'), num('rot', 'Rotate (degrees)', 0, -180, 180), num('opacity', 'Opacity (%)', 100, 5, 100), col('color', 'Text colour', '#ffffff'), chk('outline', 'Outline', true), col('stroke', 'Outline colour', '#000000'), chk('shadow', 'Drop shadow', false), chk('box', 'Background box', false), col('boxc', 'Box colour', '#000000'), OUTFMT]);
const stamp = sub('datestamp', async (files, o) => {
  const L = await lib(), cv = await natural(L, files[0], files[0].name), x = ctxOf(L, cv), W = cv.width, H = cv.height, size = (Math.min(W, H) * Number(o.size)) / 100;
  let d = new Date(); if (String(o.date).trim()) { const p = new Date(String(o.date)); if (!isNaN(+p)) d = p; } else if (o.useFile) d = new Date(files[0].lastModified || Date.now());
  const yy = String(d.getFullYear()).slice(-2), mm = String(d.getMonth() + 1), dd = String(d.getDate()), s = o.style === 'film' ? `'${yy} ${mm} ${dd}` : o.style === 'iso' ? d.toISOString().slice(0, 10) : o.style === 'us' ? `${mm}/${dd}/${d.getFullYear()}` : `${dd}.${mm}.${d.getFullYear()}`;
  x.font = `${size}px "DS-Digital", "Courier New", monospace`; x.textAlign = 'right'; x.textBaseline = 'bottom'; x.shadowColor = hex(o.color, '#ff8a00'); x.shadowBlur = size / 3; x.fillStyle = hex(o.color, '#ff8a00'); x.fillText(s, W - W * 0.04, H - H * 0.04); x.shadowBlur = 0; x.fillText(s, W - W * 0.04, H - H * 0.04);
  return finishOne(L, cv, files[0], 'datestamp', o, 'Date-stamped photo');
}, [sel('style', 'Style', [['film', "Film camera ('26 12 13)"], ['iso', 'ISO (2026-12-13)'], ['eu', 'Day.month.year'], ['us', 'Month/day/year']], 'film'), txt('date', 'Date (blank = today or the file date)', ''), chk('useFile', 'Use the file’s modified date when blank', true), num('size', 'Size (% of image)', 5, 1, 20), col('color', 'Colour', '#ff8a00'), OUTFMT]);
export const memeTools = combine({ id: 'meme-maker', name: 'Meme Maker, Captions & Text on Images', description: 'Make classic top/bottom-text memes, add a caption bar above or below a picture, place styled text anywhere on an image (outline, shadow, box, rotation), or add a retro camera date stamp.', icon: 'image', category: IMG, audience: 'consumer', modeLabel: 'Style', accept: ACCEPT, keywords: ['meme generator', 'meme maker', 'add text to image', 'text on photo', 'caption image', 'impact font', 'watermark text', 'date stamp', 'photo date'] }, [member('meme', 'Meme (top & bottom text)', meme), member('caption', 'Caption bar', caption), member('addtext', 'Text anywhere', addText), member('datestamp', 'Retro date stamp', stamp)]);

// ══ Pattern makers ═════════════════════════════════════════════════════════
const DITHER: [P.Dither, string][] = [['none', 'None (nearest colour)'], ['floyd', 'Floyd–Steinberg'], ['atkinson', 'Atkinson (classic Mac)'], ['bayer4', 'Ordered (Bayer 4×4)'], ['bayer8', 'Ordered (Bayer 8×8)']];
function palFor(o: ToolOpts, cells: P.RGB[], fixed?: string): { names: string[]; rgb: P.RGB[] } {
  const key = fixed ?? String(o.palette); if (key === 'auto') { const k = Math.max(2, Math.min(64, Number(o.colors))); const c = P.kmeans(cells, k); return { names: c.map((_, i) => `Colour ${i + 1}`), rgb: c }; }
  const p = P.PALETTES[key]; if (!p) throw new ToolError('Unknown palette.'); return { names: p.colors.map(c => c.name), rgb: p.colors.map(c => c.rgb) };
}
async function gridFrom(f: File, o: ToolOpts, defaultCols: number): Promise<{ L: L; cells: P.RGB[]; cols: number; rows: number }> {
  const L = await lib(), cv = await natural(L, f, f.name), cols = Math.max(4, Math.min(400, Math.round(Number(o.cols) || defaultCols))), rows = Math.max(1, Math.round((cols * cv.height) / cv.width));
  const d = L.ctx2d(cv).getImageData(0, 0, cv.width, cv.height); return { L, cells: P.sampleGrid(d.data, cv.width, cv.height, cols, rows), cols, rows };
}
function drawChart(L: L, idx: number[], cols: number, rows: number, pal: P.RGB[], o: { cell: number; grid?: boolean; major?: number; symbols?: boolean; round?: boolean; numbers?: number[] }): Cv {
  const c = o.cell, cv = L.makeCanvas(cols * c, rows * c), x = ctxOf(L, cv); x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < rows; y++) for (let i = 0; i < cols; i++) { const col0 = pal[idx[y * cols + i]]; x.fillStyle = P.toHex(col0); if (o.round) { x.beginPath(); x.arc(i * c + c / 2, y * c + c / 2, c * 0.45, 0, Math.PI * 2); x.fill(); x.fillStyle = '#ffffff99'; x.beginPath(); x.arc(i * c + c / 2, y * c + c / 2, c * 0.15, 0, Math.PI * 2); x.fill(); } else x.fillRect(i * c, y * c, c, c);
    if (o.symbols) { const lum = 0.299 * col0[0] + 0.587 * col0[1] + 0.114 * col0[2]; x.fillStyle = lum > 140 ? '#000' : '#fff'; x.font = `${c * 0.7}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(P.SYMBOLS[idx[y * cols + i] % P.SYMBOLS.length], i * c + c / 2, y * c + c / 2 + 1); } }
  if (o.grid && c >= 4) { x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 1; x.beginPath(); for (let i = 0; i <= cols; i++) { x.moveTo(i * c + 0.5, 0); x.lineTo(i * c + 0.5, rows * c); } for (let j = 0; j <= rows; j++) { x.moveTo(0, j * c + 0.5); x.lineTo(cols * c, j * c + 0.5); } x.stroke(); if (o.major) { x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= cols; i += o.major) { x.moveTo(i * c, 0); x.lineTo(i * c, rows * c); } for (let j = 0; j <= rows; j += o.major) { x.moveTo(0, j * c); x.lineTo(cols * c, j * c); } x.stroke(); } }
  return cv;
}
const legend = (names: string[], rgb: P.RGB[], cnt: number[], unit: string, sym = false) => rgb.map((c, i) => ({ i, c, n: cnt[i] })).filter(e => e.n > 0).sort((a, b) => b.n - a.n).map(e => `${sym ? P.SYMBOLS[e.i % P.SYMBOLS.length] + '  ' : ''}${P.toHex(e.c)}  ${names[e.i].padEnd(20)} ${String(e.n).padStart(6)} ${unit}`).join('\n');
const legendHtml = (names: string[], rgb: P.RGB[], cnt: number[], unit: string, sym = false) => `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;font:12px system-ui">${rgb.map((c, i) => ({ i, c, n: cnt[i] })).filter(e => e.n > 0).sort((a, b) => b.n - a.n).map(e => `<span style="display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border:1px solid rgba(128,128,128,.35);border-radius:4px"><i style="width:14px;height:14px;border-radius:3px;background:${P.toHex(e.c)};border:1px solid #0003;font-style:normal;font-size:10px;line-height:14px;text-align:center;color:${0.299 * e.c[0] + 0.587 * e.c[1] + 0.114 * e.c[2] > 140 ? '#000' : '#fff'}">${sym ? P.SYMBOLS[e.i % P.SYMBOLS.length] : ''}</i>${names[e.i]} · ${e.n} ${unit}</span>`).join('')}</div>`;
async function patternOut(L: L, f: File, chart: Cv, tag: string, text: string, html: string, extra: { name: string; blob: Blob }[] = []): Promise<ToolOutput> {
  const blob = await L.toBlob(chart, 'image/png'); return { text, html: imgTag(await blobUrl(blob), 'Pattern', 520) + html, files: [{ name: `${baseName(f.name)}-${tag}.png`, blob }, ...extra, { name: `${baseName(f.name)}-${tag}-legend.txt`, blob: new Blob([text], { type: 'text/plain' }) }] };
}
const PAL_OPTS: [string, string][] = [['auto', 'Best colours from the image'], ...Object.entries(P.PALETTES).filter(([k]) => !['lego', 'beads'].includes(k)).map(([k, v]) => [k, v.label] as [string, string])];
const pixelArt = sub('pixel', async (files, o) => {
  const { L, cells, cols, rows } = await gridFrom(files[0], o, 64), pal = palFor(o, cells), idx = P.mapToPalette(cells, cols, rows, pal.rgb, String(o.dither) as P.Dither);
  const chart = drawChart(L, idx, cols, rows, pal.rgb, { cell: Math.max(1, Math.round(Number(o.scale))), grid: !!o.grid }), cnt = P.counts(idx, pal.rgb.length);
  return patternOut(L, files[0], chart, 'pixel-art', `Pixel art ${cols} × ${rows} using ${cnt.filter(Boolean).length} colours\n\n${legend(pal.names, pal.rgb, cnt, 'px')}`, legendHtml(pal.names, pal.rgb, cnt, 'px'));
}, [num('cols', 'Width in pixels', 64, 8, 400), sel('palette', 'Palette', PAL_OPTS, 'auto'), { ...num('colors', 'Number of colours', 16, 2, 64), showIf: { key: 'palette', is: 'auto' } }, sel('dither', 'Dithering', DITHER, 'none'), num('scale', 'Enlarge each pixel to (px)', 8, 1, 40), chk('grid', 'Show a grid', false)]);
const BOARD: [string, string, number][] = [['29', 'Large square pegboard (29 × 29)', 29], ['14', 'Small square pegboard (14 × 14)', 14], ['58', 'Two large boards wide (58)', 58], ['87', 'Three large boards wide (87)', 87]];
const beads = sub('beads', async (files, o) => {
  const { L, cells, cols, rows } = await gridFrom(files[0], { cols: o.cols }, 29), pal = palFor(o, cells, o.palette === 'auto' ? 'auto' : 'beads'), idx = P.mapToPalette(cells, cols, rows, pal.rgb, 'none');
  const chart = drawChart(L, idx, cols, rows, pal.rgb, { cell: 22, grid: true, major: 29 > cols ? 0 : 29, round: true }), cnt = P.counts(idx, pal.rgb.length), total = cnt.reduce((a, b) => a + b, 0);
  return patternOut(L, files[0], chart, 'bead-pattern', `Fuse-bead pattern ${cols} × ${rows} = ${total} beads (${Math.ceil(cols / 29)} × ${Math.ceil(rows / 29)} large pegboards)\nColours are matched to typical fuse-bead colours — check against your own beads.\n\n${legend(pal.names, pal.rgb, cnt, 'beads')}`, legendHtml(pal.names, pal.rgb, cnt, 'beads'));
}, [sel('cols', 'Width', BOARD.map(([k, l]) => [k, l] as [string, string]), '29'), sel('palette', 'Colours', [['beads', 'Standard fuse-bead colours'], ['auto', 'Best 12 colours from the image']], 'beads'), { ...num('colors', 'Number of colours', 12, 2, 40), showIf: { key: 'palette', is: 'auto' } }]);
const stitch = sub('stitch', async (files, o) => {
  const { L, cells, cols, rows } = await gridFrom(files[0], o, 80), k = Math.max(2, Math.min(40, Number(o.colors))), rgb = P.kmeans(cells, k), names = rgb.map((_, i) => `Thread ${i + 1}`), idx = P.mapToPalette(cells, cols, rows, rgb, 'none'), cnt = P.counts(idx, rgb.length);
  const chart = drawChart(L, idx, cols, rows, rgb, { cell: 18, grid: true, major: 10, symbols: true }), count = Number(o.fabric), wIn = cols / count, hIn = rows / count;
  return patternOut(L, files[0], chart, 'cross-stitch', `Cross-stitch chart ${cols} × ${rows} stitches · ${k} colours\nFinished size on ${count}-count fabric: ${wIn.toFixed(1)} × ${hIn.toFixed(1)} in (${(wIn * 2.54).toFixed(1)} × ${(hIn * 2.54).toFixed(1)} cm) — add 3 in (8 cm) of margin each side.\nMatch each colour to your floss brand with its hex value.\n\n${legend(names, rgb, cnt, 'stitches', true)}`, legendHtml(names, rgb, cnt, 'stitches', true));
}, [num('cols', 'Width in stitches', 80, 10, 300), num('colors', 'Number of colours', 12, 2, 40), sel('fabric', 'Aida fabric count', [['11', '11 count'], ['14', '14 count'], ['16', '16 count'], ['18', '18 count']], '14')]);
const lego = sub('lego', async (files, o) => {
  const { L, cells, cols, rows } = await gridFrom(files[0], o, 48), lp = P.PALETTES.lego.colors, allowed = o.set === 'gray' ? lp.filter(c => ['Black', 'White', 'Light Bluish Gray', 'Dark Bluish Gray'].includes(c.name)) : lp;
  const rgb = allowed.map(c => c.rgb), names = allowed.map(c => c.name), idx = P.mapToPalette(cells, cols, rows, rgb, String(o.dither) as P.Dither), cnt = P.counts(idx, rgb.length);
  const chart = drawChart(L, idx, cols, rows, rgb, { cell: 20, grid: true, major: 16, round: o.piece === 'round' });
  return patternOut(L, files[0], chart, 'lego-mosaic', `LEGO mosaic ${cols} × ${rows} studs = ${cols * rows} 1×1 ${o.piece === 'round' ? 'round plates' : 'plates or tiles'}\nBaseplates: ${Math.ceil(cols / 16)} × ${Math.ceil(rows / 16)} of 16 × 16 (or ${Math.ceil(cols / 32)} × ${Math.ceil(rows / 32)} of 32 × 32) · finished size ${(cols * 0.8).toFixed(1)} × ${(rows * 0.8).toFixed(1)} cm\n\n${legend(names, rgb, cnt, 'pieces')}`, legendHtml(names, rgb, cnt, 'pieces'));
}, [sel('cols', 'Width in studs', [['16', '16 (one small baseplate)'], ['32', '32 (one large baseplate)'], ['48', '48'], ['64', '64'], ['96', '96'], ['128', '128']], '48'), sel('set', 'Colours', [['all', 'All common LEGO colours'], ['gray', 'Black, white & greys only']], 'all'), sel('piece', 'Pieces', [['square', '1×1 square plates / tiles'], ['round', '1×1 round plates']], 'square'), sel('dither', 'Dithering', DITHER, 'none')]);
const pbn = sub('pbn', async (files, o) => {
  const L = await lib(), src = await natural(L, files[0], files[0].name), maxW = Math.max(200, Math.min(900, Number(o.detail))), W = Math.min(maxW, src.width), H = Math.round((W * src.height) / src.width);
  const d = L.ctx2d(src).getImageData(0, 0, src.width, src.height), cells = P.sampleGrid(d.data, src.width, src.height, W, H), k = Math.max(4, Math.min(30, Number(o.colors))), rgb = P.kmeans(cells, k), idx = P.mapToPalette(cells, W, H, rgb, 'none');
  const r = P.paintByNumbers(idx, W, H, Math.max(8, Math.round((W * H) / 3000) * Number(o.simplify))), edge = P.outline(r.labels, W, H), scale = 2;
  const out = L.makeCanvas(W * scale, H * scale), x = ctxOf(L, out); x.fillStyle = '#fff'; x.fillRect(0, 0, out.width, out.height); x.fillStyle = '#9a9a9a';
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) if (edge[y * W + i]) x.fillRect(i * scale, y * scale, scale, scale);
  x.fillStyle = '#555'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const reg of r.regions) { const fs = Math.max(7, Math.min(20, Math.sqrt(reg.area) * 0.9)); x.font = `${fs}px sans-serif`; x.fillText(String(reg.color + 1), reg.x * scale + scale / 2, reg.y * scale + scale / 2); }
  const filledCv = L.makeCanvas(W, H), fd = L.ctx2d(filledCv).createImageData(W, H); r.labels.forEach((c, p) => { fd.data.set([...rgb[c], 255], p * 4); }); L.ctx2d(filledCv).putImageData(fd, 0, 0);
  const cnt = P.counts(r.labels, rgb.length), names = rgb.map((_, i) => `Colour ${i + 1}`), preview = await L.toBlob(filledCv, 'image/png');
  const res = await patternOut(L, files[0], out, 'paint-by-numbers', `Paint by numbers: ${r.regions.length} regions, ${k} colours\nNumber n on the outline = colour n below. Print the outline, then mix paints to match each hex value.\n\n${rgb.map((c, i) => `${String(i + 1).padStart(2)}  ${P.toHex(c)}`).join('\n')}`, `<div style="margin-top:8px">${imgTag(await blobUrl(preview), 'Painted preview', 260)}</div>${legendHtml(names, rgb, cnt, 'px')}`, [{ name: `${baseName(files[0].name)}-paint-by-numbers-preview.png`, blob: preview }]);
  return res;
}, [num('colors', 'Number of colours', 16, 4, 30), num('detail', 'Detail (outline width in px)', 600, 200, 900), num('simplify', 'Simplify (merge small areas)', 2, 1, 10)]);
const dither = sub('dither', async (files, o) => {
  const L = await lib(), src = await natural(L, files[0], files[0].name), maxW = Math.min(src.width, Number(o.width) || src.width), W = Math.round(maxW), H = Math.round((W * src.height) / src.width);
  const d = L.ctx2d(src).getImageData(0, 0, src.width, src.height), cells = P.sampleGrid(d.data, src.width, src.height, W, H), pal = palFor(o, cells), idx = P.mapToPalette(cells, W, H, pal.rgb, String(o.method) as P.Dither);
  const s = Math.max(1, Math.round(Number(o.scale))), out = drawChart(L, idx, W, H, pal.rgb, { cell: s });
  const blob = await L.toBlob(out, 'image/png'); return { text: `${W} × ${H} px · ${pal.rgb.length} colours · ${DITHER.find(x => x[0] === o.method)?.[1]}`, html: imgTag(await blobUrl(blob), 'Dithered image', 520), files: [{ name: `${baseName(files[0].name)}-dithered.png`, blob }] };
}, [sel('method', 'Dithering', DITHER.filter(([k]) => k !== 'none'), 'floyd'), sel('palette', 'Palette', PAL_OPTS, 'bw'), { ...num('colors', 'Number of colours', 8, 2, 64), showIf: { key: 'palette', is: 'auto' } }, num('width', 'Width (px, 0 = original)', 480, 0, 4000), num('scale', 'Enlarge each pixel to', 1, 1, 10)]);
export const patternTools = combine({ id: 'pattern-makers', name: 'Pixel Art, Bead, Cross-Stitch, LEGO & Paint-by-Numbers Patterns', description: 'Turn a photo into pixel art, a fuse-bead (Perler/Hama) pattern, a counted cross-stitch chart with symbols, a LEGO mosaic with a parts list, a printable paint-by-numbers outline, or a dithered retro image — with colour counts for every pattern.', icon: 'image', category: IMG, audience: 'consumer', modeLabel: 'Pattern', accept: ACCEPT, keywords: ['pixel art converter', 'perler bead pattern', 'hama beads', 'fuse beads', 'cross stitch pattern', 'cross stitch chart', 'lego mosaic', 'brick art', 'paint by numbers', 'dithering', 'floyd steinberg', 'atkinson dither', 'game boy palette', 'pico-8'] },
  [member('pixel', 'Pixel art', pixelArt), member('beads', 'Fuse-bead pattern', beads), member('stitch', 'Cross-stitch chart', stitch), member('lego', 'LEGO mosaic', lego), member('pbn', 'Paint by numbers', pbn), member('dither', 'Dithering (retro)', dither)]);

// ══ Photo collage ═════════════════════════════════════════════════════════
type Cell = [number, number, number, number]; // x, y, w, h in 0..1
/** Cell rectangles for n photos in a layout (unit square, before gaps). */
export function collageCells(n: number, layout: string, aspect: number): Cell[] {
  const rowsOf = (counts: number[]): Cell[] => { const out: Cell[] = []; counts.forEach((k, r) => { for (let i = 0; i < k; i++) out.push([i / k, r / counts.length, 1 / k, 1 / counts.length]); }); return out; };
  if (n <= 1) return [[0, 0, 1, 1]];
  if (layout === 'row') return Array.from({ length: n }, (_, i) => [i / n, 0, 1 / n, 1] as Cell);
  if (layout === 'column') return Array.from({ length: n }, (_, i) => [0, i / n, 1, 1 / n] as Cell);
  if (layout === 'feature') { const rest = n - 1, side = aspect >= 1; const big: Cell = side ? [0, 0, 2 / 3, 1] : [0, 0, 1, 2 / 3]; return [big, ...Array.from({ length: rest }, (_, i) => (side ? [2 / 3, i / rest, 1 / 3, 1 / rest] : [i / rest, 2 / 3, 1 / rest, 1 / 3]) as Cell)]; }
  if (layout === 'mosaic') { const counts: number[] = []; let left = n, k = 0; while (left > 0) { const c = Math.min(left, k % 2 ? 3 : 2); counts.push(c); left -= c; k++; } return rowsOf(counts); }
  // grid: as square as the canvas allows, spare cells shared by widening the last row
  const cols = Math.max(1, Math.round(Math.sqrt(n * aspect))), rows = Math.ceil(n / cols), counts = Array(rows).fill(cols); counts[rows - 1] = n - cols * (rows - 1); return rowsOf(counts);
}
const SIZES: Record<string, [number, number, string]> = { square: [2048, 2048, 'Square 1:1 (Instagram post)'], portrait: [1600, 2000, 'Portrait 4:5'], story: [1080, 1920, 'Story / Reel 9:16'], landscape: [2400, 1350, 'Landscape 16:9'], fb: [1640, 924, 'Facebook / X header-friendly 16:9'], a4: [2480, 3508, 'A4 print (300 dpi)'], a4l: [3508, 2480, 'A4 landscape (300 dpi)'], '4x6': [1800, 1200, '6 × 4 in print (300 dpi)'], custom: [0, 0, 'Custom size'] };
export const collage: ToolDef = fileTool('photo-collage', 'Photo Collage Maker', 'image', 'Combine 2–30 photos into one collage — grid, featured, mosaic or strip layouts with spacing, rounded corners and sizes for Instagram, stories, banners or print.', async (files, o) => {
  if (files.length < 2) throw new ToolError('Choose at least two photos.'); if (files.length > 30) throw new ToolError('At most 30 photos per collage.');
  const L = await lib(), [sw, sh] = SIZES[String(o.size)] ?? SIZES.square, W = o.size === 'custom' ? Math.round(Number(o.w)) : sw, H = o.size === 'custom' ? Math.round(Number(o.h)) : sh;
  if (!(W >= 100 && H >= 100) || W * H > 60e6) throw new ToolError('Pick a size between 100 px and about 7,700 × 7,700 px.');
  const order = o.order === 'shuffle' ? [...files].sort(() => Math.random() - 0.5) : files, cells = collageCells(order.length, String(o.layout), W / H);
  const gap = Number(o.gap) * Math.min(W, H) / 1000, m = Number(o.margin) * Math.min(W, H) / 1000, r = Number(o.radius) * Math.min(W, H) / 1000, iw = W - 2 * m, ih = H - 2 * m;
  const cv = L.makeCanvas(W, H), x = ctxOf(L, cv); x.fillStyle = hex(o.bg); x.fillRect(0, 0, W, H);
  for (const [i, f] of order.entries()) {
    const [cx, cy, cw, ch] = cells[i], X = m + cx * iw + gap / 2, Y = m + cy * ih + gap / 2, w = cw * iw - gap, h = ch * ih - gap; if (w < 2 || h < 2) continue;
    const src = await L.decodeImage(f, { name: f.name });
    try {
      const s = Math.max(w / src.w, h / src.h), sw2 = w / s, sh2 = h / s, img = L.render(src, { w: Math.round(w), h: Math.round(h), sx: (src.w - sw2) / 2, sy: (src.h - sh2) / 2, sw: sw2, sh: sh2 }) as CanvasImageSource;
      x.save(); x.beginPath(); if (r > 0) x.roundRect(X, Y, w, h, Math.min(r, w / 2, h / 2)); else x.rect(X, Y, w, h); x.clip(); x.drawImage(img, X, Y, w, h); x.restore();
    } finally { src.close(); }
  }
  if (String(o.caption).trim()) { const fs = Math.round(Math.min(W, H) * 0.045), pad = fs * 0.8; x.font = `700 ${fs}px system-ui, sans-serif`; const tw = x.measureText(String(o.caption)).width; x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.roundRect((W - tw) / 2 - pad, H - m - fs * 2.6, tw + pad * 2, fs * 1.8, fs * 0.4); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(o.caption), W / 2, H - m - fs * 1.7); }
  const fmt = String(o.format), blob = await L.toBlob(cv, `image/${fmt}`, 0.9);
  return { text: `collage.${fmt === 'jpeg' ? 'jpg' : 'png'} — ${order.length} photos · ${W} × ${H} px`, html: imgTag(await blobUrl(blob), 'Collage', 520), files: [{ name: `collage.${fmt === 'jpeg' ? 'jpg' : 'png'}`, blob }], stats: [['Photos', String(order.length)], ['Size', `${W} × ${H}`], ['File', `${(blob.size / 1024).toFixed(0)} KB`]] };
}, { accept: ACCEPT, multiple: true, minFiles: 2, keywords: ['photo collage', 'collage maker', 'photo grid', 'picture collage', 'instagram collage', 'combine photos', 'photo mosaic'], options: [
  sel('layout', 'Layout', [['grid', 'Grid'], ['feature', 'One large + small'], ['mosaic', 'Mosaic (2 and 3 per row)'], ['row', 'Side by side'], ['column', 'Stacked']], 'grid'), sel('size', 'Size', Object.entries(SIZES).map(([k, v]) => [k, v[2]] as [string, string]), 'square'),
  { ...num('w', 'Width (px)', 2000, 100, 8000), showIf: { key: 'size', is: 'custom' } }, { ...num('h', 'Height (px)', 2000, 100, 8000), showIf: { key: 'size', is: 'custom' } },
  num('gap', 'Spacing (‰ of the short side)', 12, 0, 100), num('margin', 'Outer border (‰)', 12, 0, 150), num('radius', 'Corner rounding (‰)', 0, 0, 200), col('bg', 'Background', '#ffffff'), txt('caption', 'Caption (optional)', ''), sel('order', 'Order', [['as', 'As chosen'], ['shuffle', 'Shuffle']], 'as'), sel('format', 'Format', [['jpeg', 'JPG'], ['png', 'PNG']], 'jpeg')] }, IMG);

export const imageTools3: ToolDef[] = [passport, memeTools, patternTools, collage];
