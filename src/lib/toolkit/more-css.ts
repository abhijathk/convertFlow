// CSS generators: flexbox, grid, keyframe animation, clip-path and filters. Each returns CSS plus a small preview page.
export interface Gen {
  css: string;
  html: string;
}
const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
const px = (n: number) => (n === 0 ? '0' : n + 'px');
const page = (css: string, body: string) => `<style>.demo-wrap{padding:12px;background:#f4f6f9;border-radius:6px;color:#223}${css}</style><div class="demo-wrap">${body}</div>`;

export interface FlexOpts {
  direction: string;
  wrap: string;
  justify: string;
  align: string;
  alignContent: string;
  gap: number;
  items: number;
}
export function flexbox(o: FlexOpts): Gen {
  const lines = [`display: flex;`, `flex-direction: ${o.direction};`, `flex-wrap: ${o.wrap};`, `justify-content: ${o.justify};`, `align-items: ${o.align};`];
  if (o.wrap !== 'nowrap') lines.push(`align-content: ${o.alignContent};`);
  if (o.gap) lines.push(`gap: ${px(o.gap)};`);
  const css = `.container {\n  ${lines.join('\n  ')}\n}`;
  const items = Array.from({ length: Math.max(1, Math.min(24, o.items)) }, (_, i) => `<div class="it" style="height:${30 + (i % 3) * 14}px">${i + 1}</div>`).join('');
  return { css, html: page(`.container{${lines.join('')}min-height:170px;background:#fff;border:1px dashed #99a;}.it{min-width:48px;padding:6px 10px;background:#4f7cff;color:#fff;border-radius:4px;text-align:center}`, `<div class="container">${items}</div>`) };
}

export interface GridOpts {
  columns: string;
  rows: string;
  colGap: number;
  rowGap: number;
  justifyItems: string;
  alignItems: string;
  cells: number;
}
/** `repeat(3, 1fr)` shorthand: "3" means three equal columns; anything else is used as written. */
export const track = (s: string) => {
  const t = s.trim();
  return /^\d+$/.test(t) ? `repeat(${t}, 1fr)` : t || 'auto';
};
export function grid(o: GridOpts): Gen {
  const lines = [`display: grid;`, `grid-template-columns: ${track(o.columns)};`, `grid-template-rows: ${track(o.rows)};`];
  if (o.colGap || o.rowGap) lines.push(o.colGap === o.rowGap ? `gap: ${px(o.colGap)};` : `gap: ${px(o.rowGap)} ${px(o.colGap)};`);
  lines.push(`justify-items: ${o.justifyItems};`, `align-items: ${o.alignItems};`);
  const css = `.container {\n  ${lines.join('\n  ')}\n}`;
  const cells = Array.from({ length: Math.max(1, Math.min(48, o.cells)) }, (_, i) => `<div class="it">${i + 1}</div>`).join('');
  return { css, html: page(`.container{${lines.join('')}background:#fff;border:1px dashed #99a;min-height:140px}.it{padding:10px;background:#4f7cff;color:#fff;border-radius:4px;text-align:center}`, `<div class="container">${cells}</div>`) };
}

export interface KeyframeOpts {
  name: string;
  effect: string;
  duration: number;
  timing: string;
  delay: number;
  iterations: string;
  direction: string;
  fill: string;
  distance: number;
}
const FRAMES: Record<string, (d: number) => string> = {
  fade: () => `  from { opacity: 0; }\n  to { opacity: 1; }`,
  'slide-in': (d) => `  from { transform: translateX(-${d}px); opacity: 0; }\n  to { transform: translateX(0); opacity: 1; }`,
  'slide-up': (d) => `  from { transform: translateY(${d}px); opacity: 0; }\n  to { transform: translateY(0); opacity: 1; }`,
  zoom: () => `  from { transform: scale(0.5); opacity: 0; }\n  to { transform: scale(1); opacity: 1; }`,
  spin: () => `  from { transform: rotate(0deg); }\n  to { transform: rotate(360deg); }`,
  pulse: () => `  0%, 100% { transform: scale(1); }\n  50% { transform: scale(1.12); }`,
  bounce: (d) => `  0%, 100% { transform: translateY(0); }\n  50% { transform: translateY(-${d}px); }`,
  shake: (d) => `  0%, 100% { transform: translateX(0); }\n  20%, 60% { transform: translateX(-${Math.max(2, Math.round(d / 4))}px); }\n  40%, 80% { transform: translateX(${Math.max(2, Math.round(d / 4))}px); }`,
  flip: () => `  from { transform: perspective(400px) rotateY(0deg); }\n  to { transform: perspective(400px) rotateY(360deg); }`,
};
export const KEYFRAME_EFFECTS = Object.keys(FRAMES);
const ident = (s: string) => s.trim().replace(/[^\w-]/g, '-').replace(/^(\d)/, '_$1') || 'animate';
export function keyframes(o: KeyframeOpts): Gen {
  const name = ident(o.name);
  const frames = (FRAMES[o.effect] ?? FRAMES.fade)(Math.max(1, o.distance));
  const anim = `${name} ${o.duration}s ${o.timing}${o.delay ? ` ${o.delay}s` : ''} ${o.iterations} ${o.direction} ${o.fill}`;
  const css = `@keyframes ${name} {\n${frames}\n}\n\n.element {\n  animation: ${anim};\n}`;
  return { css, html: page(`@keyframes ${name}{${frames.replace(/\n/g, '')}}.element{width:64px;height:64px;margin:30px auto;background:#4f7cff;border-radius:8px;animation:${anim}}`, `<div class="element"></div>`) };
}

export interface ClipOpts {
  shape: string;
  inset: number;
  radius: number;
  points: number;
}
/** Points of a regular polygon (or star) as percentages inside the box. */
export function polygonPoints(sides: number, star = false, rotate = -90): string {
  const n = Math.max(3, Math.min(12, Math.round(sides))), pts: string[] = [];
  const count = star ? n * 2 : n;
  for (let i = 0; i < count; i++) {
    const r = star && i % 2 ? 22 : 50, a = ((rotate + (360 / count) * i) * Math.PI) / 180;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)}% ${(50 + r * Math.sin(a)).toFixed(1)}%`);
  }
  return `polygon(${pts.join(', ')})`;
}
export const CLIP_SHAPES = ['circle', 'ellipse', 'inset', 'triangle', 'diamond', 'pentagon', 'hexagon', 'octagon', 'star', 'arrow', 'chevron', 'cross', 'message'];
export function clipPath(o: ClipOpts): Gen {
  const fixed: Record<string, string> = {
    circle: 'circle(50% at 50% 50%)', ellipse: 'ellipse(50% 35% at 50% 50%)', triangle: 'polygon(50% 0%, 100% 100%, 0% 100%)', diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
    arrow: 'polygon(0% 30%, 60% 30%, 60% 0%, 100% 50%, 60% 100%, 60% 70%, 0% 70%)', chevron: 'polygon(0% 0%, 70% 0%, 100% 50%, 70% 100%, 0% 100%, 30% 50%)',
    cross: 'polygon(35% 0%, 65% 0%, 65% 35%, 100% 35%, 100% 65%, 65% 65%, 65% 100%, 35% 100%, 35% 65%, 0% 65%, 0% 35%, 35% 35%)',
    message: 'polygon(0% 0%, 100% 0%, 100% 75%, 40% 75%, 20% 100%, 20% 75%, 0% 75%)',
  };
  const value = o.shape === 'inset' ? `inset(${o.inset}%${o.radius ? ` round ${o.radius}px` : ''})` : o.shape === 'pentagon' ? polygonPoints(5) : o.shape === 'hexagon' ? polygonPoints(6, false, 0) : o.shape === 'octagon' ? polygonPoints(8, false, -67.5) : o.shape === 'star' ? polygonPoints(o.points, true) : (fixed[o.shape] ?? fixed.circle);
  const css = `.shape {\n  clip-path: ${value};\n}`;
  return { css, html: page(`.shape{clip-path:${value};width:160px;height:160px;margin:auto;background:linear-gradient(135deg,#4f7cff,#c04fff)}`, `<div class="shape"></div>`) };
}

export interface FilterOpts {
  blur: number;
  brightness: number;
  contrast: number;
  grayscale: number;
  hue: number;
  invert: number;
  opacity: number;
  saturate: number;
  sepia: number;
  backdrop: boolean;
}
/** Only the filters that differ from their neutral value, so the CSS stays short. */
export function filterList(o: FilterOpts): string[] {
  const out: string[] = [];
  if (o.blur) out.push(`blur(${o.blur}px)`);
  if (o.brightness !== 100) out.push(`brightness(${o.brightness}%)`);
  if (o.contrast !== 100) out.push(`contrast(${o.contrast}%)`);
  if (o.grayscale) out.push(`grayscale(${o.grayscale}%)`);
  if (o.hue) out.push(`hue-rotate(${o.hue}deg)`);
  if (o.invert) out.push(`invert(${o.invert}%)`);
  if (o.opacity !== 100) out.push(`opacity(${o.opacity}%)`);
  if (o.saturate !== 100) out.push(`saturate(${o.saturate}%)`);
  if (o.sepia) out.push(`sepia(${o.sepia}%)`);
  return out;
}
export function filters(o: FilterOpts): Gen {
  const f = filterList(o).join(' ') || 'none';
  const prop = o.backdrop ? 'backdrop-filter' : 'filter';
  const css = o.backdrop ? `.glass {\n  backdrop-filter: ${f};\n  -webkit-backdrop-filter: ${f};\n  background: rgba(255, 255, 255, 0.15);\n}` : `.image {\n  filter: ${f};\n}`;
  const stripes = 'background:linear-gradient(90deg,#ef4444 0 20%,#f59e0b 20% 40%,#22c55e 40% 60%,#3b82f6 60% 80%,#a855f7 80%)';
  const body = o.backdrop
    ? `<div style="${stripes};padding:24px 12px;border-radius:6px"><div style="${prop}:${f};background:rgba(255,255,255,.15);padding:20px;border-radius:6px;text-align:center">Frosted panel</div></div>`
    : `<div style="${stripes};height:120px;border-radius:6px;${prop}:${f}"></div>`;
  return { css, html: page('', body) };
}
export const nums = { n: num };
