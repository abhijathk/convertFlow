// Shapes, WordArt, icons and picture effects for Writer. A shape is a picture whose pixels come from a
// generated SVG, so wrapping, sizing, rotation and borders work the same as for any picture. The spec that
// made it is kept on the picture so it can be edited again. Everything here is pure and unit-tested; the
// canvas work (recolour, compress, key colour) is in writer-picture.ts.
import { Extension } from '@tiptap/core';

const COLOR = /^#[0-9a-f]{6}$/i;
const color = (v: unknown, fallback: string) => (typeof v === 'string' && COLOR.test(v) ? v : fallback);
export const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);
const text = (v: unknown, max: number) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, '')
    .slice(0, max);

export const SHAPE_KINDS = ['Rectangle', 'Rounded rectangle', 'Ellipse', 'Triangle', 'Diamond', 'Hexagon', 'Star', 'Arrow', 'Chevron', 'Heart', 'Callout', 'Line'] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];
export const WORDART_STYLES = ['Solid', 'Outline', 'Gradient', 'Shadow', 'Neon', 'Stamp'] as const;
export type WordArtStyle = (typeof WORDART_STYLES)[number];
export const ART_FONTS = ['Inter', 'Georgia', 'Impact', 'Courier New', 'Arial Black'] as const;
export const WORDART_TRANSFORMS = ['None', 'Arch up', 'Arch down', 'Wave', 'Slant'] as const;
export type WordArtTransform = (typeof WORDART_TRANSFORMS)[number];
export const H_ALIGNS = ['left', 'center', 'right'] as const;
export const V_ALIGNS = ['top', 'middle', 'bottom'] as const;

export interface ShapeSpec {
  type: 'shape';
  kind: ShapeKind;
  w: number;
  h: number;
  fill: string;
  fill2: string;
  stroke: string;
  strokeWidth: number;
  text: string;
  textColor: string;
  fontSize: number;
  opacity: number;
  hAlign?: (typeof H_ALIGNS)[number];
  vAlign?: (typeof V_ALIGNS)[number];
}
export interface WordArtSpec {
  type: 'wordart';
  text: string;
  style: WordArtStyle;
  color: string;
  color2: string;
  font: (typeof ART_FONTS)[number];
  size: number;
  transform?: WordArtTransform;
}
export interface IconSpec {
  type: 'icon';
  name: string;
  color: string;
  strokeWidth: number;
  size: number;
}
export type Art = ShapeSpec | WordArtSpec | IconSpec;

export const defaultShape = (kind: ShapeKind = 'Rectangle'): ShapeSpec => ({
  type: 'shape', kind, w: kind === 'Line' ? 240 : 200, h: kind === 'Line' ? 24 : 120, fill: '#2f7fb5', fill2: '', stroke: '#1b4965', strokeWidth: 2, text: '', textColor: '#ffffff', fontSize: 18, opacity: 100,
});
export const defaultWordArt = (): WordArtSpec => ({ type: 'wordart', text: 'WordArt', style: 'Gradient', color: '#2f7fb5', color2: '#d9534f', font: 'Arial Black', size: 56 });

/** Validate anything that claims to be a shape, WordArt or icon; null when it is none of them. */
export function cleanArt(raw: unknown): Art | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.type === 'shape') {
    const d = defaultShape((SHAPE_KINDS as readonly string[]).includes(String(r.kind)) ? (r.kind as ShapeKind) : 'Rectangle');
    return {
      type: 'shape', kind: d.kind, w: num(r.w, 16, 1200, d.w), h: num(r.h, 8, 1200, d.h),
      fill: r.fill === '' ? '' : color(r.fill, d.fill), fill2: r.fill2 ? color(r.fill2, '') : '',
      stroke: r.stroke === '' ? '' : color(r.stroke, d.stroke), strokeWidth: num(r.strokeWidth, 0, 24, d.strokeWidth),
      text: text(r.text, 240), textColor: color(r.textColor, d.textColor), fontSize: num(r.fontSize, 8, 120, d.fontSize), opacity: num(r.opacity, 5, 100, 100),
      ...((H_ALIGNS as readonly string[]).includes(String(r.hAlign)) && r.hAlign !== 'center' ? { hAlign: r.hAlign as (typeof H_ALIGNS)[number] } : {}),
      ...((V_ALIGNS as readonly string[]).includes(String(r.vAlign)) && r.vAlign !== 'middle' ? { vAlign: r.vAlign as (typeof V_ALIGNS)[number] } : {}),
    };
  }
  if (r.type === 'wordart') {
    const d = defaultWordArt();
    return {
      type: 'wordart', text: text(r.text, 60).replace(/\s+/g, ' ') || d.text,
      style: (WORDART_STYLES as readonly string[]).includes(String(r.style)) ? (r.style as WordArtStyle) : d.style,
      color: color(r.color, d.color), color2: color(r.color2, d.color2),
      font: (ART_FONTS as readonly string[]).includes(String(r.font)) ? (r.font as WordArtSpec['font']) : d.font, size: num(r.size, 16, 140, d.size),
      ...((WORDART_TRANSFORMS as readonly string[]).includes(String(r.transform)) && r.transform !== 'None' ? { transform: r.transform as WordArtTransform } : {}),
    };
  }
  if (r.type === 'icon' && /^[A-Za-z0-9]{1,60}$/.test(String(r.name))) {
    return { type: 'icon', name: String(r.name), color: color(r.color, '#1b4965'), strokeWidth: num(r.strokeWidth, 0.5, 4, 2), size: num(r.size, 16, 512, 96) };
  }
  return null;
}

// ── SVG ──
const f = (n: number) => +n.toFixed(2);
const pts = (list: [number, number][]) => list.map(([x, y]) => f(x) + ',' + f(y)).join(' ');
const HEART = 'M0.5,0.92 C0.1,0.62 0,0.42 0,0.28 C0,0.1 0.14,0 0.28,0 C0.4,0 0.47,0.07 0.5,0.14 C0.53,0.07 0.6,0 0.72,0 C0.86,0 1,0.1 1,0.28 C1,0.42 0.9,0.62 0.5,0.92Z';
function geometry(s: ShapeSpec, paint: string): string {
  const { w, h, kind } = s;
  const i = s.strokeWidth / 2;
  const [l, t, r, b] = [i, i, w - i, h - i];
  const attrs = paint;
  switch (kind) {
    case 'Rectangle':
      return `<rect x="${f(l)}" y="${f(t)}" width="${f(r - l)}" height="${f(b - t)}" ${attrs}/>`;
    case 'Rounded rectangle':
      return `<rect x="${f(l)}" y="${f(t)}" width="${f(r - l)}" height="${f(b - t)}" rx="${f(Math.min(w, h) * 0.18)}" ${attrs}/>`;
    case 'Ellipse':
      return `<ellipse cx="${f(w / 2)}" cy="${f(h / 2)}" rx="${f((r - l) / 2)}" ry="${f((b - t) / 2)}" ${attrs}/>`;
    case 'Triangle':
      return `<polygon points="${pts([[w / 2, t], [r, b], [l, b]])}" ${attrs}/>`;
    case 'Diamond':
      return `<polygon points="${pts([[w / 2, t], [r, h / 2], [w / 2, b], [l, h / 2]])}" ${attrs}/>`;
    case 'Hexagon':
      return `<polygon points="${pts([[w * 0.25, t], [w * 0.75, t], [r, h / 2], [w * 0.75, b], [w * 0.25, b], [l, h / 2]])}" ${attrs}/>`;
    case 'Star': {
      const cx = w / 2, cy = h / 2, ro = (Math.min(w, h) / 2) - i, ri = ro * 0.4;
      const list: [number, number][] = Array.from({ length: 10 }, (_, k) => {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rad = k % 2 ? ri : ro;
        return [cx + Math.cos(a) * rad * (w / Math.min(w, h)), cy + Math.sin(a) * rad * (h / Math.min(w, h))];
      });
      return `<polygon points="${pts(list)}" ${attrs}/>`;
    }
    case 'Arrow':
      return `<polygon points="${pts([[l, h * 0.3], [w * 0.6, h * 0.3], [w * 0.6, t], [r, h / 2], [w * 0.6, b], [w * 0.6, h * 0.7], [l, h * 0.7]])}" ${attrs}/>`;
    case 'Chevron':
      return `<polygon points="${pts([[l, t], [w * 0.7, t], [r, h / 2], [w * 0.7, b], [l, b], [w * 0.3, h / 2]])}" ${attrs}/>`;
    case 'Heart': {
      const d = HEART.replace(/(-?\d*\.?\d+),(-?\d*\.?\d+)/g, (_, x, y) => f(l + Number(x) * (r - l)) + ',' + f(t + Number(y) * (b - t)));
      return `<path d="${d}" ${attrs}/>`;
    }
    case 'Callout':
      return `<path d="M${f(l)},${f(t)} H${f(r)} V${f(h * 0.72)} H${f(w * 0.45)} L${f(w * 0.25)},${f(b)} L${f(w * 0.3)},${f(h * 0.72)} H${f(l)} Z" ${attrs}/>`;
    case 'Line':
      return `<line x1="${f(l)}" y1="${f(h / 2)}" x2="${f(r)}" y2="${f(h / 2)}" ${attrs}/>`;
  }
}
const open = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}" height="${f(h)}" viewBox="0 0 ${f(w)} ${f(h)}">`;
export function shapeSvg(s: ShapeSpec): string {
  const gradient = s.fill2 && s.fill ? `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${s.fill}"/><stop offset="1" stop-color="${s.fill2}"/></linearGradient></defs>` : '';
  const fill = s.kind === 'Line' ? 'none' : gradient ? 'url(#g)' : s.fill || 'none';
  const stroke = s.stroke && s.strokeWidth ? `stroke="${s.stroke}" stroke-width="${s.strokeWidth}" stroke-linejoin="round" stroke-linecap="round"` : 'stroke="none"';
  const lines = s.text.split('\n').slice(0, 6);
  const pad = s.strokeWidth + 10, lh = s.fontSize * 1.2, ha = s.hAlign ?? 'center', va = s.vAlign ?? 'middle';
  const tx = ha === 'left' ? pad : ha === 'right' ? s.w - pad : s.w / 2, anchor = ha === 'left' ? 'start' : ha === 'right' ? 'end' : 'middle';
  const ty = (k: number) => (va === 'top' ? pad + s.fontSize * 0.6 + k * lh : va === 'bottom' ? s.h - pad - s.fontSize * 0.6 - (lines.length - 1 - k) * lh : s.h / 2 + (k - (lines.length - 1) / 2) * lh);
  const label = s.text.trim()
    ? lines.map((line, k) => `<text x="${f(tx)}" y="${f(ty(k))}" text-anchor="${anchor}" dominant-baseline="central" font-family="Inter, Arial, sans-serif" font-size="${s.fontSize}" fill="${s.textColor}">${esc(line)}</text>`).join('')
    : '';
  return `${open(s.w, s.h)}${gradient}<g opacity="${f(s.opacity / 100)}">${geometry(s, `fill="${fill}" ${stroke}`)}${label}</g></svg>`;
}
export function wordArtSize(a: WordArtSpec): { w: number; h: number } {
  const w = Math.round(Math.max(120, a.text.length * a.size * 0.66 + 48)), t = a.transform ?? 'None';
  return { w, h: Math.round(a.size * (t === 'Arch up' || t === 'Arch down' ? 2.6 : t === 'Wave' ? 2.3 : t === 'Slant' ? 1.9 : 1.7)) };
}
export function wordArtSvg(a: WordArtSpec): string {
  const { w, h } = wordArtSize(a);
  const stamp = a.style === 'Stamp';
  const label = esc(stamp ? a.text.toUpperCase() : a.text);
  const tf = a.transform ?? 'None';
  const common = `x="${f(w / 2)}" y="${f(h / 2)}" text-anchor="middle" dominant-baseline="central" font-family="${a.font}, Arial, sans-serif" font-size="${a.size}" font-weight="800"${stamp ? ' letter-spacing="4"' : ''}${tf === 'Slant' ? ` transform="skewX(-18) translate(${f(h * 0.16)} 0)"` : ''}`;
  let defs = '';
  let paint: string;
  switch (a.style) {
    case 'Solid':
      paint = `fill="${a.color}"`;
      break;
    case 'Outline':
      paint = `fill="none" stroke="${a.color}" stroke-width="${f(Math.max(1, a.size / 20))}" stroke-linejoin="round"`;
      break;
    case 'Gradient':
      defs = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${a.color}"/><stop offset="1" stop-color="${a.color2}"/></linearGradient>`;
      paint = 'fill="url(#g)"';
      break;
    case 'Shadow':
      defs = '<filter id="s" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="3" dy="4" stdDeviation="2" flood-color="#000000" flood-opacity="0.45"/></filter>';
      paint = `fill="${a.color}" filter="url(#s)"`;
      break;
    case 'Neon':
      defs = `<filter id="n" x="-30%" y="-40%" width="160%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="5" flood-color="${a.color}" flood-opacity="1"/></filter>`;
      paint = `fill="#ffffff" stroke="${a.color}" stroke-width="2" filter="url(#n)"`;
      break;
    case 'Stamp':
      paint = `fill="${a.color}"`;
      break;
  }
  const frame = stamp ? `<rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="8" fill="none" stroke="${a.color}" stroke-width="3"/>` : '';
  const m = a.size * 0.9, curve = tf === 'Arch up' ? `M ${f(m / 2)},${f(h - m)} Q ${f(w / 2)},${f(m * 0.1)} ${f(w - m / 2)},${f(h - m)}` : tf === 'Arch down' ? `M ${f(m / 2)},${f(m)} Q ${f(w / 2)},${f(h * 1.05)} ${f(w - m / 2)},${f(m)}` : tf === 'Wave' ? `M ${f(m / 2)},${f(h / 2)} C ${f(w * 0.3)},${f(h * 0.1)} ${f(w * 0.45)},${f(h * 0.1)} ${f(w / 2)},${f(h / 2)} S ${f(w * 0.7)},${f(h * 0.9)} ${f(w - m / 2)},${f(h / 2)}` : '';
  if (curve) return `${open(w, h)}<defs>${defs}<path id="arc" d="${curve}" fill="none"/></defs>${frame}<text font-family="${a.font}, Arial, sans-serif" font-size="${a.size}" font-weight="800"${stamp ? ' letter-spacing="4"' : ''} ${paint}><textPath href="#arc" startOffset="50%" text-anchor="middle">${label}</textPath></text></svg>`;
  return `${open(w, h)}${defs ? `<defs>${defs}</defs>` : ''}${frame}<text ${common} ${paint}>${label}</text></svg>`;
}
type IconNode = [string, Record<string, string | number>][];
const ICON_TAGS = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse']);
/** A lucide icon (its `[tag, attrs, children]` node) as a standalone SVG in the chosen colour. */
export function iconSvg(node: unknown, s: IconSpec): string | null {
  // Either lucide's full `['svg', attrs, children]` form or the bare children list.
  const kids = !Array.isArray(node) ? null : node[0] === 'svg' && Array.isArray(node[2]) ? (node[2] as IconNode) : Array.isArray(node[0]) ? (node as IconNode) : null;
  if (!kids) return null;
  const body = kids
    .filter(([tag]) => ICON_TAGS.has(tag))
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => /^[a-z-]+$/.test(k) && k !== 'key').map(([k, v]) => `${k}="${esc(String(v))}"`).join(' ')}/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s.size}" height="${s.size}" viewBox="0 0 24 24" fill="none" stroke="${s.color}" stroke-width="${s.strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
export const svgUri = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
/** Attributes for the picture node that shows `art`. */
export function artImage(art: Art, svg: string): Record<string, unknown> {
  const size = art.type === 'shape' ? { w: art.w, h: art.h } : art.type === 'wordart' ? wordArtSize(art) : { w: art.size, h: art.size };
  const alt = art.type === 'shape' ? (art.text.trim() || art.kind) : art.type === 'wordart' ? art.text : art.name + ' icon';
  return { src: svgUri(svg), width: size.w, height: size.h, alt, shape: art, original: null };
}

// ── Picture frames, rotation, crop ──
export const FRAMES = ['none', 'Simple', 'Rounded', 'Oval', 'Shadow', 'Polaroid'] as const;
export type Frame = (typeof FRAMES)[number];
const FRAME_CSS: Record<Frame, string> = {
  none: '',
  Simple: 'border:2px solid #283747',
  Rounded: 'border-radius:16px',
  Oval: 'border-radius:50%',
  Shadow: 'box-shadow:4px 6px 12px rgba(0,0,0,.35)',
  Polaroid: 'border:10px solid #fff;border-bottom-width:34px;box-shadow:0 2px 8px rgba(0,0,0,.35)',
};
export function frameCss(frame: unknown, borderColor: unknown, borderWidth: unknown): string {
  const preset = FRAME_CSS[(FRAMES as readonly string[]).includes(String(frame)) ? (frame as Frame) : 'none'];
  const custom = COLOR.test(String(borderColor)) ? `border:${num(borderWidth, 0.25, 12, 1)}pt solid ${borderColor}` : '';
  return [preset, custom].filter(Boolean).join(';');
}
export const normalAngle = (deg: unknown) => {
  const n = Number(deg);
  if (!Number.isFinite(n)) return 0;
  return ((((Math.round(n) + 180) % 360) + 360) % 360) - 180;
};
export function transformCss(rotation: unknown, flipH: unknown, flipV: unknown): string {
  const parts = [normalAngle(rotation) ? `rotate(${normalAngle(rotation)}deg)` : '', flipH ? 'scaleX(-1)' : '', flipV ? 'scaleY(-1)' : ''].filter(Boolean);
  return parts.length ? 'transform:' + parts.join(' ') : '';
}
/** Largest centred rectangle of a given width:height ratio inside w × h. */
export function cropRect(w: number, h: number, ratio: number): { x: number; y: number; w: number; h: number } {
  if (!(w > 0 && h > 0 && ratio > 0)) return { x: 0, y: 0, w, h };
  const cw = Math.min(w, h * ratio);
  const ch = cw / ratio;
  return { x: Math.round((w - cw) / 2), y: Math.round((h - ch) / 2), w: Math.round(cw), h: Math.round(ch) };
}
export const CROP_RATIOS: Record<string, number> = { 'Square (1:1)': 1, 'Landscape (4:3)': 4 / 3, 'Wide (16:9)': 16 / 9, 'Portrait (3:4)': 3 / 4, 'Tall (9:16)': 9 / 16 };
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** A shape or picture link: https, http or mailto only; anything else is dropped. */
export const cleanLink = (v: unknown): string | null => (typeof v === 'string' && v.length <= 2000 && /^(https?:\/\/|mailto:)[^\s<>"]+$/i.test(v.trim()) ? v.trim() : null);

export const PictureTools = Extension.create({
  name: 'pictureTools',
  addGlobalAttributes() {
    return [
      {
        types: ['image'],
        attributes: {
          rotation: {
            default: 0,
            parseHTML: (el: HTMLElement) => normalAngle(el.dataset.rotation),
            renderHTML: (a: Record<string, unknown>) => {
              const css = transformCss(a.rotation, a.flipH, a.flipV);
              return css ? { 'data-rotation': normalAngle(a.rotation), style: css } : {};
            },
          },
          flipH: { default: false, parseHTML: (el: HTMLElement) => el.dataset.fliph === 'true', renderHTML: (a: Record<string, unknown>) => (a.flipH ? { 'data-fliph': 'true' } : {}) },
          flipV: { default: false, parseHTML: (el: HTMLElement) => el.dataset.flipv === 'true', renderHTML: (a: Record<string, unknown>) => (a.flipV ? { 'data-flipv': 'true' } : {}) },
          frame: {
            default: 'none',
            parseHTML: (el: HTMLElement) => ((FRAMES as readonly string[]).includes(el.dataset.frame ?? '') ? el.dataset.frame : 'none'),
            renderHTML: (a: Record<string, unknown>) => {
              const css = frameCss(a.frame, a.borderColor, a.borderWidth);
              return { ...(a.frame && a.frame !== 'none' ? { 'data-frame': a.frame } : {}), ...(css ? { style: css } : {}) };
            },
          },
          borderColor: { default: null, parseHTML: (el: HTMLElement) => (COLOR.test(el.dataset.bcolor ?? '') ? el.dataset.bcolor : null), renderHTML: (a: Record<string, unknown>) => (COLOR.test(String(a.borderColor)) ? { 'data-bcolor': a.borderColor } : {}) },
          borderWidth: { default: null, parseHTML: (el: HTMLElement) => (el.dataset.bwidth ? num(el.dataset.bwidth, 0.25, 12, 1) : null), renderHTML: (a: Record<string, unknown>) => (a.borderWidth ? { 'data-bwidth': num(a.borderWidth, 0.25, 12, 1) } : {}) },
          link: {
            default: null,
            parseHTML: (el: HTMLElement) => cleanLink(el.dataset.link),
            renderHTML: (a: Record<string, unknown>) => {
              const href = cleanLink(a.link);
              return href ? { 'data-link': href, title: href } : {};
            },
          },
          shape: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              try {
                return el.dataset.shape ? cleanArt(JSON.parse(el.dataset.shape)) : null;
              } catch {
                return null;
              }
            },
            renderHTML: (a: Record<string, unknown>) => {
              const art = cleanArt(a.shape);
              return art ? { 'data-shape': JSON.stringify(art) } : {};
            },
          },
        },
      },
    ];
  },
});
