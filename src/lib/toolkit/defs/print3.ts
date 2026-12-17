// Picture printables: poster tiler, pixel-art pages and colouring pages made from a photo. The layout lives in print-image.ts;
// this file only decodes the photo and cuts tiles in the browser.
import { consumer as c, sel, num, txt, chk, ToolError, readBytes } from '../define';
import type { ToolDef } from '../types';
import { combine, member } from '../combine';
import * as I from '../print-image';
import { out, paperOpts, isLand, str, nm } from './print-shared';

const ACCEPT = 'image/*,.svg,.avif,.webp,.bmp,.gif,.heic,.heif';
const lib = () => import('../canvas');
const toDataUrl = async (b: Blob) => { const buf = await readBytes(b); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return `data:${b.type};base64,${btoa(s)}`; };
const sub = (runFiles: NonNullable<ToolDef['runFiles']>, options: ToolDef['options'], extra: Partial<ToolDef> = {}): ToolDef => c('print', { id: 'x', name: 'x', description: '', icon: 'image', input: 'files', accept: ACCEPT, run: () => '', runFiles, options, ...extra });
const decode = async (files: File[]) => { if (!files[0]) throw new ToolError('Choose a picture.'); const L = await lib(); return { L, src: await L.decodeImage(files[0], { svgScale: 2, name: files[0].name }) }; };
const stem = (f: File) => f.name.replace(/\.[^.]+$/, '') || 'picture';
/** The picture reduced to roughly `cols`×`rows` cells' worth of pixels, on white, as RGBA. */
async function samplePixels(L: typeof import('../canvas'), src: Awaited<ReturnType<typeof L.decodeImage>>, cols: number, rows: number) {
  const w = Math.min(src.w, cols * 4), h = Math.min(src.h, rows * 4), cv = L.makeCanvas(w, h), x = L.ctx2d(cv);
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); src.draw(x, 0, 0, src.w, src.h, 0, 0, w, h);
  return { data: L.pixels(cv).data, w, h };
}

const poster = sub(async (files, o) => {
  const { L, src } = await decode(files), dpi = 200;
  const plan = I.posterPlan({ imgW: src.w, imgH: src.h, paper: str(o, 'paper', 'a4'), landscape: isLand(o), margin: nm(o, 'margin', 10), overlap: nm(o, 'overlap', 10), across: nm(o, 'across', 3), widthMm: nm(o, 'widthcm', 0) * 10 || undefined });
  const images: string[] = [];
  for (const t of plan.tiles) {
    const pw = Math.max(8, Math.min(Math.round((t.dw * dpi) / 25.4), Math.round(t.sw))), ph = Math.max(8, Math.min(Math.round((t.dh * dpi) / 25.4), Math.round(t.sh))), cv = L.makeCanvas(pw, ph), x = L.ctx2d(cv);
    x.fillStyle = '#fff'; x.fillRect(0, 0, pw, ph); src.draw(x, t.sx, t.sy, t.sw, t.sh, 0, 0, pw, ph);
    images.push(await toDataUrl(await L.toBlob(cv, 'image/jpeg', 0.9)));
  }
  src.close?.();
  return out(I.posterPages(plan, images, { marks: o.marks !== false, guide: o.guide !== false, title: str(o, 'title') || stem(files[0]) }), `${stem(files[0])}-poster`, `${plan.cols} × ${plan.rows} sheets, ${(plan.widthMm / 10).toFixed(1)} × ${(plan.heightMm / 10).toFixed(1)} cm when assembled. Print at 100% scale.`);
}, [...paperOpts(false), num('across', 'Sheets across (when no poster width is set)', 3, 1, 12), num('widthcm', 'Or poster width in cm (0 = use sheets across)', 0, 0, 600), num('overlap', 'Overlap between sheets (mm)', 10, 0, 40), num('margin', 'Margin (mm)', 10, 0, 30), chk('marks', 'Crop marks and overlap lines', true), chk('guide', 'Add an assembly guide page', true), txt('title', 'Title for the guide (optional)')], { multiple: false });

const pixel = sub(async (files, o) => {
  const { L, src } = await decode(files), [gw, gh] = I.gridFor(src.w, src.h, Math.max(8, Math.min(64, nm(o, 'size', 32))));
  const px = await samplePixels(L, src, gw, gh), q = I.quantise(px.data, px.w, px.h, gw, gh, nm(o, 'colours', 8));
  src.close?.();
  return out(I.pixelPages(q, { paper: str(o, 'paper', 'a4'), landscape: isLand(o), mode: str(o, 'mode', 'both') as 'number' | 'colour' | 'both', title: str(o, 'title') || stem(files[0]) }), `${stem(files[0])}-pixel-art`, `${gw} × ${gh} squares, ${q.palette.length} colours.`);
}, [...paperOpts(false), num('size', 'Squares along the longest side', 32, 8, 64), num('colours', 'Colours', 8, 2, 24), sel('mode', 'Pages', [['both', 'Colour-by-number and finished picture'], ['number', 'Colour-by-number only'], ['colour', 'Finished picture only']], 'both'), txt('title', 'Title (optional)')]);

const blank = c('print', { id: 'x', name: 'x', description: '', icon: 'image', input: 'none', run: async (_s, o) => out([I.blankPixelPage(Math.max(4, Math.min(80, nm(o, 'cols', 32))), Math.max(4, Math.min(80, nm(o, 'rows', 32))), { paper: str(o, 'paper', 'a4'), landscape: isLand(o), title: str(o, 'title') })], 'pixel-art-grid'),
  options: [...paperOpts(false), num('cols', 'Squares across', 32, 4, 80), num('rows', 'Squares down', 32, 4, 80), txt('title', 'Title (optional)')] });

const colouring = sub(async (files, o) => {
  const { L, src } = await decode(files), [gw, gh] = I.gridFor(src.w, src.h, Math.max(30, Math.min(160, nm(o, 'detail', 90))));
  const px = await samplePixels(L, src, gw, gh), q = I.quantise(px.data, px.w, px.h, gw, gh, nm(o, 'colours', 8)), minArea = Math.max(4, Math.round((gw * gh) / 1500) * nm(o, 'simplify', 3));
  const r = I.regionsOf(q, minArea);
  src.close?.();
  return out([I.colouringPage(r.labels, gw, gh, r.regions, q.palette, { paper: str(o, 'paper', 'a4'), landscape: isLand(o), numbers: !!o.numbers, title: str(o, 'title') || stem(files[0]) })], `${stem(files[0])}-colouring-page`, `${r.regions.length} regions to colour.`);
}, [...paperOpts(false), num('detail', 'Detail (cells along the longest side)', 90, 30, 160), num('colours', 'Colours (more colours, more regions)', 8, 2, 16), num('simplify', 'Merge small areas (higher is simpler)', 3, 1, 10), chk('numbers', 'Number each region with a colour key', false), txt('title', 'Title (optional)')]);

export const picturePrintables: ToolDef = combine({ id: 'picture-printables', name: 'Poster Tiler, Pixel-Art & Colouring Page Maker', icon: 'file', category: 'print', audience: 'consumer', modeLabel: 'Make a',
  description: 'Split a picture across several sheets to print a wall-size poster with crop marks and an assembly guide, turn a photo into a colour-by-number pixel-art page, make a blank pixel grid, or turn a photo into a colouring page with optional numbered regions.',
  keywords: ['poster printer', 'tile print', 'print poster on multiple pages', 'banner printing', 'rasterbator', 'pixel art printable', 'colour by number', 'color by number', 'coloring page from photo', 'colouring page maker', 'pixel grid', 'graph paper art'] }, [
  member('poster', 'Poster across several sheets', poster, 'Poster'),
  member('pixel', 'Pixel-art colour-by-number', pixel, 'Pixel art'),
  member('blank', 'Blank pixel-art grid', blank, 'Pixel art'),
  member('colouring', 'Colouring page from a photo', colouring, 'Colouring'),
]);
export const printTools3: ToolDef[] = [picturePrintables];
