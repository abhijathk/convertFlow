// Classic skin (.wsz) support for the Retro Player. A skin is a zip of bitmap sprite sheets and two small text files.
// Browsers draw .bmp themselves, so the sheets are used as they are; this file finds them, reads the colours and
// works out which part of a sheet to show. Skins are the work of their authors and are only ever loaded by the user.

export interface ClassicSkin {
  name: string;
  /** Object URLs of the sprite sheets, by lower-case name without extension (main, cbuttons, volume…). */
  urls: Record<string, string>;
  playlist: { normal: string; current: string; normalBg: string; selectedBg: string; font: string };
  /** The 24 spectrum colours from viscolor.txt (index 2 is the bottom of the bars, 17 the top, 23 the peak cap). */
  vis: string[];
}
export const SHEETS = ['main', 'cbuttons', 'titlebar', 'shufrep', 'volume', 'balance', 'posbar', 'numbers', 'nums_ex', 'text', 'monoster', 'playpaus', 'eqmain', 'pledit'] as const;
export const MAX_SKIN_BYTES = 25_000_000;
export const DEFAULT_PLAYLIST = { normal: '#00ff00', current: '#ffffff', normalBg: '#000000', selectedBg: '#0000c6', font: 'Arial' };
const HEX = /^#[0-9a-f]{6}$/i;

/** pledit.txt: `Normal=#00FF00` style lines; anything missing or malformed keeps the default. */
export function parsePleditTxt(text: string): ClassicSkin['playlist'] {
  const out = { ...DEFAULT_PLAYLIST };
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(Normal|Current|NormalBG|SelectedBG|Font)\s*=\s*(.+?)\s*$/i);
    if (!m) continue;
    const names: Record<string, keyof ClassicSkin['playlist']> = { normal: 'normal', current: 'current', normalbg: 'normalBg', selectedbg: 'selectedBg', font: 'font' };
    const key = names[m[1].toLowerCase()];
    if (key === 'font') out.font = m[2].replace(/[^\w \-]/g, '').slice(0, 40) || out.font;
    else {
      const c = m[2].startsWith('#') ? m[2] : '#' + m[2];
      if (HEX.test(c)) out[key] = c.toLowerCase();
    }
  }
  return out;
}
/** viscolor.txt: `r,g,b // comment`, 24 lines. Returns exactly 24 colours (defaults where missing). */
export function parseViscolor(text: string | null): string[] {
  const fallback = ['#000000', '#181818', ...Array.from({ length: 16 }, (_, i) => `rgb(${Math.round(60 + i * 12)}, ${Math.round(220 - i * 10)}, 40)`), '#dcdcdc', '#c8c8c8', '#b4b4b4', '#a0a0a0', '#8c8c8c', '#787878'];
  if (!text) return fallback;
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/);
    if (m && out.length < 24) out.push(`rgb(${Math.min(255, +m[1])}, ${Math.min(255, +m[2])}, ${Math.min(255, +m[3])})`);
  }
  return Array.from({ length: 24 }, (_, i) => out[i] ?? fallback[i]);
}
/** The file name without folders or extension, lower case: `Skin/Main.BMP` → `main`. */
export const sheetName = (path: string) => (path.split('/').pop() ?? '').toLowerCase().replace(/\.[a-z0-9]+$/, '');
export const mimeOf = (path: string) => (/\.png$/i.test(path) ? 'image/png' : 'image/bmp');
export const isSheetFile = (path: string) => /\.(bmp|png)$/i.test(path) && (SHEETS as readonly string[]).includes(sheetName(path));

// ── Where things are on the sheets (in pixels, in the skin's own 275 × 116 main window) ──
export const volumeFrame = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 27);
export const balanceFrame = (b: number) => Math.round(Math.min(1, Math.abs(b)) * 27);
/** Left edge of a slider thumb for a value from 0 to 1. */
export const thumbX = (value: number, track: number, thumb: number) => Math.round(Math.max(0, Math.min(1, value)) * (track - thumb));
const ROWS = ['abcdefghijklmnopqrstuvwxyz"@   ', '0123456789….:()-\'!_+\\/[]^&%,=$#', 'åöä?* '];
/** Column and row of a character on text.bmp (5 × 6 pixel cells); unknown characters show as a space. */
export function glyph(ch: string): [number, number] {
  const c = ch.toLowerCase();
  for (let r = 0; r < ROWS.length; r++) {
    const i = ROWS[r].indexOf(c);
    if (i >= 0 && c !== ' ') return [i, r];
  }
  return [29, 0];
}
/** The time as the four digits the clock shows (MM SS), capped at 99 minutes. */
export function clockDigits(seconds: number): number[] {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.min(99, Math.floor(s / 60));
  return [Math.floor(m / 10), m % 10, Math.floor((s % 60) / 10), s % 10];
}

/** Read a skin from the bytes of a .wsz file. Throws a plain message when it is not a classic skin. */
export async function readSkin(buf: ArrayBuffer, name: string): Promise<ClassicSkin> {
  if (buf.byteLength > MAX_SKIN_BYTES) throw new Error('That skin file is too large.');
  const { default: JSZip } = await import('jszip');
  let zip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new Error('That file is not a skin (.wsz is a zip file).');
  }
  const files = Object.values(zip.files).filter((f) => !f.dir).slice(0, 400);
  const urls: Record<string, string> = {};
  for (const f of files) {
    if (!isSheetFile(f.name)) continue;
    const key = sheetName(f.name);
    if (urls[key]) continue; // the first one wins, as in the skin format
    urls[key] = URL.createObjectURL(new Blob([await f.async('arraybuffer')], { type: mimeOf(f.name) }));
  }
  if (!urls.main) {
    Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
    throw new Error('This does not look like a classic skin: it has no main.bmp.');
  }
  const text = async (n: string) => {
    const f = files.find((x) => (x.name.split('/').pop() ?? '').toLowerCase() === n);
    return f ? f.async('string') : null;
  };
  return { name: name.replace(/\.(wsz|zip)$/i, '') || 'Skin', urls, playlist: parsePleditTxt((await text('pledit.txt')) ?? ''), vis: parseViscolor(await text('viscolor.txt')) };
}
export const releaseSkin = (s: ClassicSkin | null) => s && Object.values(s.urls).forEach((u) => URL.revokeObjectURL(u));
/** Only https skin addresses may be fetched. */
export const skinUrlOk = (u: string) => {
  try {
    return new URL(u).protocol === 'https:';
  } catch {
    return false;
  }
};


// ── Retitling: classic skins have the old product name drawn into their title bars. We repaint it. ──
const bright = (d: ArrayLike<number>, i: number, min = 190) => d[i + 3] > 0 && d[i] > min && d[i + 1] > min && d[i + 2] > min;
export interface Gap {
  /** Columns of the blank space between the title bar's stripes, where the name sits. */
  x0: number;
  x1: number;
  /** Rows the old text covered. */
  y0: number;
  y1: number;
}
/**
 * Where the old title text is: the stretch between the long stripes on either side of it. A title with no stripes
 * (the playlist's centre tile) counts as a gap across its whole width. Returns null when there is no text at all.
 */
export function findGap(data: ArrayLike<number>, w: number, h: number): Gap | null {
  return findGapAt(data, w, h, 190) ?? findGapAt(data, w, h, 120);
}
function findGapAt(data: ArrayLike<number>, w: number, h: number, min: number): Gap | null {
  const bright = (d: ArrayLike<number>, i: number) => d[i + 3] > 0 && d[i] > min && d[i + 1] > min && d[i + 2] > min;
  let barRow = 0, best = -1;
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = 0; x < w; x++) if (bright(data, (y * w + x) * 4)) n++;
    if (n > best) (best = n), (barRow = y);
  }
  if (best < 1) return null;
  const run = (from: number, step: number) => {
    let x = from, len = 0, end = -1;
    for (; x >= 0 && x < w; x += step) {
      if (bright(data, (barRow * w + x) * 4)) len++;
      else if (len >= 15) break;
      else len = 0;
      if (len >= 15) end = x;
    }
    return len >= 15 ? end : -1;
  };
  const left = run(0, 1), right = run(w - 1, -1);
  // With no stripe of its own on a side, keep a small margin: the edge pixels there belong to the neighbouring tile's stripe.
  const margin = 4;
  const x0 = left >= 0 ? left + 1 : margin, x1 = right >= 0 && right > x0 ? right - 1 : w - 1 - margin;
  let y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = x0; x <= x1; x++) if (bright(data, (y * w + x) * 4)) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  return y1 < 0 || x1 - x0 < 12 ? null : { x0, x1, y0, y1 };
}
export const TITLES = [
  { sheet: 'titlebar', sprites: [{ x: 27, y: 0, w: 275, h: 14 }, { x: 27, y: 15, w: 275, h: 14 }], text: 'RETRO' },
  { sheet: 'eqmain', sprites: [{ x: 0, y: 134, w: 275, h: 14 }, { x: 0, y: 149, w: 275, h: 14 }], text: 'RETRO EQUALIZER' },
  { sheet: 'pledit', sprites: [{ x: 26, y: 0, w: 100, h: 20 }, { x: 26, y: 21, w: 100, h: 20 }], text: 'RETRO PLAYLIST' },
] as const;

/** Repaint the title text of the main, equalizer and playlist windows as "RETRO …" on a blank background. */
export async function retitleSkin(skin: ClassicSkin): Promise<void> {
  for (const t of TITLES) {
    const url = skin.urls[t.sheet];
    if (!url) continue;
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      let changed = false;
      for (const sp of t.sprites) {
        const area = g.getImageData(sp.x, sp.y, sp.w, sp.h);
        const gap = findGap(area.data, sp.w, sp.h);
        if (!gap) continue;
        const px = (x: number, y: number) => { const i = (y * sp.w + x) * 4; return [area.data[i], area.data[i + 1], area.data[i + 2]]; };
        let tr = 0, tg = 0, tb = 0, n = 0;
        for (let y = gap.y0; y <= gap.y1; y++) for (let x = gap.x0; x <= gap.x1; x++) { const i = (y * sp.w + x) * 4; if (bright(area.data, i, 120)) (tr += area.data[i]), (tg += area.data[i + 1]), (tb += area.data[i + 2]), n++; }
        // Blank the whole gap: each row blends from the colour at its left edge to the colour at its right edge, so it
        // meets the title bar seamlessly on both sides (the bar shades slightly from one end to the other).
        for (let y = 0; y < sp.h; y++) {
          const L = px(Math.min(gap.x1, gap.x0 + 1), y), R = px(Math.max(gap.x0, gap.x1 - 1), y);
          const width = gap.x1 - gap.x0 + 1;
          for (let x = 0; x < width; x++) {
            const f = width > 1 ? x / (width - 1) : 0;
            g.fillStyle = `rgb(${Math.round(L[0] + (R[0] - L[0]) * f)},${Math.round(L[1] + (R[1] - L[1]) * f)},${Math.round(L[2] + (R[2] - L[2]) * f)})`;
            g.fillRect(sp.x + gap.x0 + x, sp.y + y, 1, 1);
          }
        }
        // Draw the new name hard-edged and centred.
        const gw = gap.x1 - gap.x0 + 1, gh = gap.y1 - gap.y0 + 1;
        const off = document.createElement('canvas');
        off.width = gw;
        off.height = gh + 2;
        const o = off.getContext('2d', { willReadFrequently: true })!;
        let size = gh + 2;
        o.font = `bold ${size}px Arial, sans-serif`;
        while (o.measureText(t.text).width > Math.min(gw - 6, t.text.length * 8) && size > 5) o.font = `bold ${--size}px Arial, sans-serif`;
        o.fillStyle = '#fff';
        o.textAlign = 'center';
        o.textBaseline = 'middle';
        o.fillText(t.text, gw / 2, off.height / 2 + 0.5);
        const glyphs = o.getImageData(0, 0, off.width, off.height);
        g.fillStyle = n ? `rgb(${Math.round(tr / n)},${Math.round(tg / n)},${Math.round(tb / n)})` : '#ffffff';
        for (let y = 0; y < off.height; y++)
          for (let x = 0; x < off.width; x++) if (glyphs.data[(y * off.width + x) * 4 + 3] > 110) g.fillRect(sp.x + gap.x0 + x, sp.y + gap.y0 - 1 + y, 1, 1);
        changed = true;
      }
      if (!changed) continue;
      const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png'));
      URL.revokeObjectURL(url);
      skin.urls[t.sheet] = URL.createObjectURL(blob);
    } catch { /* leave this sheet as it is */ }
  }
}
