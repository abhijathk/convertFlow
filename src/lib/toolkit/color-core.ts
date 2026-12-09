import { ToolError } from './define';

export interface RGB { r: number; g: number; b: number; a: number }
const NAMES: Record<string, string> = { black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', lime: '00ff00', blue: '0000ff', yellow: 'ffff00', cyan: '00ffff', aqua: '00ffff', magenta: 'ff00ff', fuchsia: 'ff00ff', gray: '808080', grey: '808080', silver: 'c0c0c0', maroon: '800000', olive: '808000', purple: '800080', teal: '008080', navy: '000080', orange: 'ffa500', pink: 'ffc0cb', brown: 'a52a2a', gold: 'ffd700', indigo: '4b0082', violet: 'ee82ee', coral: 'ff7f50', salmon: 'fa8072', khaki: 'f0e68c', crimson: 'dc143c', turquoise: '40e0d0', tomato: 'ff6347', skyblue: '87ceeb', orchid: 'da70d6', tan: 'd2b48c', beige: 'f5f5dc', lavender: 'e6e6fa', plum: 'dda0dd', chocolate: 'd2691e', slategray: '708090', transparent: '00000000' };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export function parseColor(input: string): RGB {
  const s = input.trim().toLowerCase();
  if (!s) throw new ToolError('Enter a colour, e.g. #3366ff, rgb(51 102 255) or hsl(220 100% 60%).');
  const body = NAMES[s] ?? s.replace(/^#/, '');
  if (/^([0-9a-f]{3}|[0-9a-f]{4})$/.test(body)) { const x = [...body].map(c => c + c).join(''); return { r: parseInt(x.slice(0, 2), 16), g: parseInt(x.slice(2, 4), 16), b: parseInt(x.slice(4, 6), 16), a: x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1 }; }
  if (/^([0-9a-f]{6}|[0-9a-f]{8})$/.test(body)) return { r: parseInt(body.slice(0, 2), 16), g: parseInt(body.slice(2, 4), 16), b: parseInt(body.slice(4, 6), 16), a: body.length === 8 ? parseInt(body.slice(6, 8), 16) / 255 : 1 };
  const m = s.match(/^(rgba?|hsla?|hwb)\(\s*([^)]+)\)$/);
  if (m) {
    const parts = m[2].split(/[\s,/]+/).filter(Boolean), num = (p: string, scale = 1) => (p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p));
    if (parts.length < 3 || parts.some(p => !Number.isFinite(parseFloat(p)))) throw new ToolError(`"${input}" is not a valid ${m[1]}() colour.`);
    const a = parts[3] !== undefined ? clamp(num(parts[3], 1), 0, 1) : 1;
    if (m[1].startsWith('rgb')) return { r: clamp(Math.round(num(parts[0], 255)), 0, 255), g: clamp(Math.round(num(parts[1], 255)), 0, 255), b: clamp(Math.round(num(parts[2], 255)), 0, 255), a };
    if (m[1] === 'hwb') { const [h, w, bk] = [parseFloat(parts[0]), num(parts[1], 1), num(parts[2], 1)]; const c = hslToRgb(h, 100, 50); const f = (v: number) => Math.round((v / 255) * (1 - w - bk) * 255 + w * 255); return { r: f(c.r), g: f(c.g), b: f(c.b), a }; }
    return { ...hslToRgb(parseFloat(parts[0]), clamp(num(parts[1], 100), 0, 100), clamp(num(parts[2], 100), 0, 100)), a };
  }
  throw new ToolError(`Could not read "${input}" as a colour.`);
}

export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: Math.round(255 * f(0)), g: Math.round(255 * f(8)), b: Math.round(255 * f(4)) };
}
export function rgbToHsl({ r, g, b }: RGB): { h: number; s: number; l: number } {
  const [R, G, B] = [r / 255, g / 255, b / 255], mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn, l = (mx + mn) / 2;
  let h = 0; if (d) { h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h *= 60; if (h < 0) h += 360; }
  return { h: Math.round(h), s: Math.round(d ? (d / (1 - Math.abs(2 * l - 1))) * 100 : 0), l: Math.round(l * 100) };
}
export function rgbToHsv({ r, g, b }: RGB) { const [R, G, B] = [r / 255, g / 255, b / 255], mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn; let h = 0; if (d) { h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h *= 60; if (h < 0) h += 360; } return { h: Math.round(h), s: Math.round(mx ? (d / mx) * 100 : 0), v: Math.round(mx * 100) }; }
export function rgbToCmyk({ r, g, b }: RGB) { const [R, G, B] = [r / 255, g / 255, b / 255], k = 1 - Math.max(R, G, B); if (k === 1) return { c: 0, m: 0, y: 0, k: 100 }; return { c: Math.round(((1 - R - k) / (1 - k)) * 100), m: Math.round(((1 - G - k) / (1 - k)) * 100), y: Math.round(((1 - B - k) / (1 - k)) * 100), k: Math.round(k * 100) }; }
export function rgbToLab({ r, g, b }: RGB) {
  const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const [R, G, B] = [lin(r), lin(g), lin(b)], X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047, Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B, Z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return { l: +(116 * f(Y) - 16).toFixed(1), a: +(500 * (f(X) - f(Y))).toFixed(1), b: +(200 * (f(Y) - f(Z))).toFixed(1) };
}
export const toHex = ({ r, g, b, a }: RGB, withAlpha = false) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('') + (withAlpha && a < 1 ? Math.round(a * 255).toString(16).padStart(2, '0') : '');
export const hsl = (h: number, s: number, l: number): RGB => ({ ...hslToRgb(h, s, l), a: 1 });

export function luminance({ r, g, b }: RGB): number { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
export function contrast(a: RGB, b: RGB): number { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
export const readable = (bg: RGB): string => (contrast(bg, { r: 255, g: 255, b: 255, a: 1 }) >= contrast(bg, { r: 0, g: 0, b: 0, a: 1 }) ? '#ffffff' : '#000000');

// Machado et al. 2009 (severity 1.0) in linear RGB
const CB: Record<string, number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  achromatopsia: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722],
};
export const CB_TYPES = Object.keys(CB);
export function simulate(c: RGB, type: string): RGB {
  const m = CB[type]; const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, gam = (v: number) => Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055, 0, 1));
  const [R, G, B] = [lin(c.r), lin(c.g), lin(c.b)]; return { r: gam(m[0] * R + m[1] * G + m[2] * B), g: gam(m[3] * R + m[4] * G + m[5] * B), b: gam(m[6] * R + m[7] * G + m[8] * B), a: c.a };
}
export const swatch = (hex: string, label = hex, w = 72) => `<div style="display:inline-block;margin:0 8px 8px 0;text-align:center;font:11px ui-monospace,monospace"><div style="width:${w}px;height:48px;border-radius:4px;background:${hex};border:1px solid rgba(128,128,128,.35)"></div>${label}</div>`;
