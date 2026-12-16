// Word Editor design: colour themes, paragraph-spacing presets and the saved "default for new documents".
// Pure: the editor applies the CSS this returns and stores the two names in the document's page settings.
export interface Theme { name: string; heading: string; accent: string; link: string }
export const THEMES: Theme[] = [
  { name: 'Office', heading: '', accent: '', link: '' },
  { name: 'Ocean', heading: '#0b4f6c', accent: '#0e7c9b', link: '#0b6e99' },
  { name: 'Forest', heading: '#1f4d2b', accent: '#3a7d44', link: '#2e6b3a' },
  { name: 'Sunset', heading: '#8a3b12', accent: '#d9622b', link: '#b8501f' },
  { name: 'Berry', heading: '#6b1f4f', accent: '#a62c78', link: '#8e2466' },
  { name: 'Slate', heading: '#2f3b4a', accent: '#5a6b7f', link: '#3d5a80' },
  { name: 'Graphite', heading: '#1a1a1a', accent: '#555555', link: '#1a1a1a' },
  { name: 'Royal', heading: '#1b2a6b', accent: '#3b4fc4', link: '#2f45b0' },
];
export interface Spacing { name: string; line: number; after: number }
/** `line` is the line-height multiple and `after` the space below each paragraph, in points. */
export const SPACINGS: Spacing[] = [
  { name: 'Default', line: 1.15, after: 8 },
  { name: 'No spacing', line: 1, after: 0 },
  { name: 'Compact', line: 1.05, after: 4 },
  { name: 'Tight', line: 1.1, after: 6 },
  { name: 'Open', line: 1.3, after: 10 },
  { name: 'Relaxed', line: 1.5, after: 12 },
  { name: 'Double', line: 2, after: 8 },
];
export const themeByName = (n: string | undefined): Theme => THEMES.find((t) => t.name === n) ?? THEMES[0];
export const spacingByName = (n: string | undefined): Spacing => SPACINGS.find((s) => s.name === n) ?? SPACINGS[0];
const HEX = /^#[0-9a-f]{6}$/i;
/** CSS for the editor surface. The Office theme and Default spacing add nothing, so existing documents look unchanged. */
export function designCss(theme: string | undefined, spacing: string | undefined, scope = 'article .tiptap'): string {
  const t = themeByName(theme), s = spacingByName(spacing), css: string[] = [];
  if (t.heading && HEX.test(t.heading)) css.push(`${scope} h1, ${scope} h2, ${scope} h3, ${scope} h4, ${scope} h5, ${scope} h6 { color: ${t.heading}; }`, `${scope} a { color: ${t.link}; }`, `${scope} blockquote { border-left-color: ${t.accent}; }`, `${scope} hr { border-color: ${t.accent}; }`);
  if (s.name !== 'Default') css.push(`${scope} p, ${scope} li { line-height: ${s.line}; }`, `${scope} p { margin-bottom: ${s.after}pt; }`);
  return css.join('\n');
}
export interface Defaults { design?: string; paperColor?: string; theme?: string; spacing?: string; margin?: number; landscape?: boolean; paper?: string; columns?: number }
const KEY = 'dataprep:writerDefaults';
export function cleanDefaults(v: unknown): Defaults {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>, out: Defaults = {};
  if (typeof o.design === 'string' && ['Modern', 'Classic', 'Book', 'Typewriter'].includes(o.design)) out.design = o.design;
  if (typeof o.paperColor === 'string' && HEX.test(o.paperColor)) out.paperColor = o.paperColor;
  if (typeof o.theme === 'string' && THEMES.some((t) => t.name === o.theme)) out.theme = o.theme;
  if (typeof o.spacing === 'string' && SPACINGS.some((s) => s.name === o.spacing)) out.spacing = o.spacing;
  if (typeof o.margin === 'number' && Number.isFinite(o.margin) && o.margin >= 0 && o.margin <= 2) out.margin = o.margin;
  if (typeof o.landscape === 'boolean') out.landscape = o.landscape;
  if (typeof o.paper === 'string' && /^[a-z0-9]{2,12}$/i.test(o.paper)) out.paper = o.paper;
  if (typeof o.columns === 'number' && [1, 2, 3].includes(o.columns)) out.columns = o.columns;
  return out;
}
export const loadDefaults = (): Defaults => { try { return cleanDefaults(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return {}; } };
export const saveDefaults = (d: Defaults): boolean => { try { localStorage.setItem(KEY, JSON.stringify(cleanDefaults(d))); return true; } catch { return false; } };
export const resetDefaults = (): boolean => { try { localStorage.removeItem(KEY); return true; } catch { return false; } };
