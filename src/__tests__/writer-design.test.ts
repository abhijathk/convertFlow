import { beforeEach, describe, expect, it } from 'vitest';
import { SPACINGS, THEMES, cleanDefaults, designCss, loadDefaults, resetDefaults, saveDefaults, spacingByName, themeByName } from '../lib/writer-design';

describe('writer design', () => {
  it('themes are valid colours, with an unchanged Office theme', () => {
    expect(themeByName('Office').heading).toBe('');
    expect(themeByName('nope')).toBe(THEMES[0]);
    THEMES.slice(1).forEach((t) => { for (const c of [t.heading, t.accent, t.link]) expect(c).toMatch(/^#[0-9a-f]{6}$/i); });
    expect(new Set(THEMES.map((t) => t.name)).size).toBe(THEMES.length);
  });
  it('headings are dark enough to read on white for every theme', () => {
    const lum = (h: string) => { const n = parseInt(h.slice(1), 16), f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
    for (const t of THEMES.slice(1)) { expect(1.05 / (lum(t.heading) + 0.05), t.name + ' heading').toBeGreaterThanOrEqual(7); expect(1.05 / (lum(t.link) + 0.05), t.name + ' link').toBeGreaterThanOrEqual(4.5); }
  });
  it('spacing presets are ordered sensibly', () => {
    expect(spacingByName('Default')).toEqual({ name: 'Default', line: 1.15, after: 8 });
    expect(spacingByName('xyz')).toBe(SPACINGS[0]);
    expect(spacingByName('No spacing').after).toBe(0);
    expect(spacingByName('Double').line).toBe(2);
    expect(spacingByName('Compact').line).toBeLessThan(spacingByName('Open').line);
  });
  it('writes CSS only when something changes', () => {
    expect(designCss('Office', 'Default')).toBe('');
    expect(designCss(undefined, undefined)).toBe('');
    const css = designCss('Ocean', 'Double');
    expect(css).toContain('color: #0b4f6c');
    expect(css).toContain('border-left-color: #0e7c9b');
    expect(css).toContain('line-height: 2');
    expect(designCss('Office', 'Compact')).not.toContain('color:');
    expect(designCss('Forest', 'Default', '.x')).toContain('.x h1');
    expect(designCss('Forest', 'Default')).not.toContain('line-height');
  });
  it('cleans and stores defaults safely', () => {
    expect(cleanDefaults({ design: 'Book', paperColor: '#fffaf0', theme: 'Ocean', spacing: 'Open', margin: 1.25, landscape: true, paper: 'a4', columns: 2, evil: '<script>' })).toEqual({ design: 'Book', paperColor: '#fffaf0', theme: 'Ocean', spacing: 'Open', margin: 1.25, landscape: true, paper: 'a4', columns: 2 });
    expect(cleanDefaults({ design: 'Evil', paperColor: 'red', theme: 'x', spacing: 'y', margin: 9, columns: 7, paper: '../' })).toEqual({});
    expect(cleanDefaults(null)).toEqual({});
    expect(cleanDefaults('x')).toEqual({});
  });
  describe('storage', () => {
    const store = new Map<string, string>();
    beforeEach(() => { store.clear(); (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as unknown as Storage; });
    it('round-trips and resets', () => {
      expect(loadDefaults()).toEqual({});
      expect(saveDefaults({ theme: 'Berry', spacing: 'Tight', margin: 1 })).toBe(true);
      expect(loadDefaults()).toEqual({ theme: 'Berry', spacing: 'Tight', margin: 1 });
      store.set('dataprep:writerDefaults', '{bad json');
      expect(loadDefaults()).toEqual({});
      saveDefaults({ theme: 'Ocean' }); expect(resetDefaults()).toBe(true); expect(loadDefaults()).toEqual({});
    });
  });
});
