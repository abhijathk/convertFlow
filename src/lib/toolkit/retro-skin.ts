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

