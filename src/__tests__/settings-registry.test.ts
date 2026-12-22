import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { settingsDefaults, type AppSettings } from '../stores/appSettings';
import { translate } from '../lib/i18n';
import { DEFS, SECTIONS, SETTINGS_PAGES, coveredKeys, defsFor, isChanged, isResettable, isVisible, keysOf, matches } from '../lib/settings-registry';

describe('every setting has a place in the window', () => {
  it('covers each key of the real defaults', () => {
    const missing = (Object.keys(settingsDefaults) as (keyof AppSettings)[]).filter((k) => !coveredKeys().has(k));
    expect(missing).toEqual([]);
  });
  it('mentions no key that does not exist', () => {
    for (const d of DEFS) for (const k of keysOf(d)) expect(Object.hasOwn(settingsDefaults, k), d.id + ' → ' + String(k)).toBe(true);
  });
  it('groups application, storage and desktop settings in the expected order', () => {
    expect(SECTIONS.map((s) => s.key)).toEqual(['appearance','language','accessibility','editor','syntax','convert','chunk','advanced','word','sheet','photo','notepad','accounts','tools','connections','workspace','privacy','desktop','about','support']);
    for (const s of SECTIONS) expect(defsFor(s.key).length, s.key).toBeGreaterThan(0);
  });
  it('groups related sections once and starts with Display Mode', () => {
    expect(SETTINGS_PAGES.flatMap(page=>page.sections)).toEqual(SECTIONS.map(s=>s.key));
    expect(SETTINGS_PAGES[0].sections).toEqual(['appearance','language']);
    expect(defsFor('appearance')[0]).toMatchObject({key:'themeMode',label:'Display Mode'});
    expect(matches(defsFor('appearance')[0],'theme',{label:'Display Mode',hint:''})).toBe(true);
  });
  it('offers one Data startup destination and keeps the downloader inside Tools', () => {
    expect(DEFS.find(d => d.key === 'startup')!.options!.map(o => o.label)).toEqual([
      'Resume last app', 'Home page', 'Data', 'Word Editor', 'Sheet Editor', 'Image Editor', 'Notepad', 'Accounts', 'Tools'
    ]);
  });
  it('lists Sky first and the remaining accents in alphabetical order', () => {
    const colours = DEFS.find(d => d.key === 'accent')!.options!.map(o => o.value);
    expect(settingsDefaults.accent).toBe('sky');
    expect(DEFS.find(d => d.key === 'accent')!.options![0]).toMatchObject({value:'sky',label:'Sky (default)'});
    expect(new Set(colours).size).toBe(colours.length);
    expect(colours.slice(1)).toEqual(colours.slice(1).sort());
    expect(colours).toEqual(expect.arrayContaining(['aqua', 'blush', 'butter', 'lavender', 'mint', 'peach', 'sky', 'clay', 'lichen', 'sage', 'sand', 'taupe']));
  });
  it('keeps Notepad and the shared accent palette in sync', () => {
    const css = readFileSync('src/styles/palette.css', 'utf8');
    const rust = readFileSync('tools/notepad/src/ui.rs', 'utf8');
    const pairs = Array.from(rust.matchAll(/\(0x(\w+), 0x(\w+)\), \/\/ (\w+)/g));
    const names = DEFS.find(d => d.key === 'accent')!.options!.map(o => o.value);
    expect(pairs.map(m => m[3])).toEqual(names.sort());
    pairs.forEach(([,dark,light,name], index) => {
      if (index) expect(rust).toContain('"' + name + '" => ' + index + ',');
      const selector = 'html[data-accent="' + name + '"]';
      const block = css.split(selector)[1].split('}')[0];
      expect(block).toContain('--accent-dark: #' + dark);
      expect(block).toContain('--accent-light: #' + light);
    });
  });
  it('uses unique ids', () => {
    expect(new Set(DEFS.map((d) => d.id)).size).toBe(DEFS.length);
  });
});

describe('row definitions are consistent with the data', () => {
  it('toggles edit booleans, numbers have limits, selects offer their default', () => {
    for (const d of DEFS) {
      const def = d.key ? settingsDefaults[d.key] : undefined;
      if (d.control === 'toggle') expect(typeof def, d.id).toBe('boolean');
      if (d.control === 'number') {
        expect(typeof def, d.id).toBe('number');
        expect(d.min, d.id).toBeLessThan(d.max!);
        expect(def as number, d.id).toBeGreaterThanOrEqual(d.min!);
        expect(def as number, d.id).toBeLessThanOrEqual(d.max!);
      }
      if ((d.control === 'select' || d.control === 'segmented') && d.options) expect(d.options.map((o) => o.value), d.id).toContain(String(def));
      if (d.control === 'secret' || d.control === 'text') expect(typeof def, d.id).toBe('string');
    }
  });
  it('reuses translations that exist and falls back to English where a label is new', () => {
    for (const d of DEFS) {
      if (d.i18n) expect(translate(d.i18n), d.id).not.toBe(d.i18n);
      if (d.hintI18n) expect(translate(d.hintI18n), d.id).not.toBe(d.hintI18n);
      expect(d.label.length, d.id).toBeGreaterThan(2);
    }
    for (const s of SECTIONS) expect(translate('settings.' + s.key), s.key).not.toBe('settings.' + s.key);
  });
  it('gives actions an action and links an address', () => {
    for (const d of DEFS) {
      if (d.control === 'action') expect(d.action, d.id).toBeTruthy();
      if (d.control === 'link') expect(d.href, d.id).toMatch(/^(https:\/\/|mailto:)/);
    }
  });
  it('never offers a reset for keys, actions or links', () => {
    expect(isResettable(DEFS.find((d) => d.id === 'openaiApiKey')!)).toBe(false);
    expect(isResettable(DEFS.find((d) => d.id === 'clearAll')!)).toBe(false);
    expect(isResettable(DEFS.find((d) => d.id === 'editorFontSize')!)).toBe(true);
    expect(isResettable(DEFS.find((d) => d.id === 'siteLink')!)).toBe(false);
  });
});

describe('visibility, search and change detection', () => {
  const off = { advancedFeaturesEnabled: false };
  const on = { advancedFeaturesEnabled: true };
  it('hides desktop rows on the web and advanced rows until switched on', () => {
    const start = DEFS.find((d) => d.id === 'desktopStartMinimized')!;
    expect(isVisible(start, off, false)).toBe(false);
    expect(isVisible(start, off, true)).toBe(true);
    const lock = DEFS.find((d) => d.id === 'prepAutoLockSeconds')!;
    expect(isVisible(lock, off, true)).toBe(false);
    expect(isVisible(lock, on, true)).toBe(true);
    expect(isVisible(DEFS.find((d) => d.id === 'advancedFeaturesEnabled')!, off, false)).toBe(true);
  });
  it('finds a setting by its label, hint, keywords or section, needing every word', () => {
    const wrap = DEFS.find((d) => d.id === 'editorWordWrap')!;
    const text = { label: 'Word wrap', hint: '' };
    expect(matches(wrap, 'wrap', text)).toBe(true);
    expect(matches(wrap, 'WORD', text)).toBe(true);
    expect(matches(wrap, 'lines', text)).toBe(true);
    expect(matches(wrap, 'editor wrap', text)).toBe(true);
    expect(matches(wrap, 'wrap banana', text)).toBe(false);
    expect(matches(wrap, '   ', text)).toBe(true);
  });
  it('knows when a value differs from its default, including record settings', () => {
    const d = DEFS.find((x) => x.id === 'editorFontSize')!;
    expect(isChanged(d, settingsDefaults, settingsDefaults)).toBe(false);
    expect(isChanged(d, { ...settingsDefaults, editorFontSize: 18 }, settingsDefaults)).toBe(true);
    const t = DEFS.find((x) => x.id === 'providerDefaults')!;
    expect(isChanged(t, { ...settingsDefaults, defaultTemplateByProvider: { openai: 'qa' } }, settingsDefaults)).toBe(true);
    expect(isChanged(t, { ...settingsDefaults, defaultChunkSizeByProvider: { openai: 512 } }, settingsDefaults)).toBe(true);
    expect(keysOf(t)).toEqual(['defaultTemplateByProvider', 'defaultChunkSizeByProvider']);
  });
});
