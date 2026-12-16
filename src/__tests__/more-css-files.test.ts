import { describe, expect, it } from 'vitest';
import { CLIP_SHAPES, clipPath, filterList, filters, flexbox, grid, keyframes, KEYFRAME_EFFECTS, polygonPoints, track } from '../lib/toolkit/more-css';
import { LICENSES, badge, jsonLd, licenseText, manifest, packageJson } from '../lib/toolkit/more-files';

describe('CSS generators', () => {
  it('flexbox writes only what applies', () => {
    const g = flexbox({ direction: 'row', wrap: 'nowrap', justify: 'center', align: 'stretch', alignContent: 'normal', gap: 8, items: 3 });
    expect(g.css).toBe('.container {\n  display: flex;\n  flex-direction: row;\n  flex-wrap: nowrap;\n  justify-content: center;\n  align-items: stretch;\n  gap: 8px;\n}');
    expect(flexbox({ direction: 'row', wrap: 'wrap', justify: 'start', align: 'start', alignContent: 'space-between', gap: 0, items: 3 }).css).toContain('align-content: space-between;');
    expect(g.html.match(/class="it"/g)).toHaveLength(3);
  });
  it('grid turns a plain number into equal columns and merges equal gaps', () => {
    expect(track('3')).toBe('repeat(3, 1fr)');
    expect(track('200px 1fr')).toBe('200px 1fr');
    const g = grid({ columns: '3', rows: 'auto', colGap: 10, rowGap: 10, justifyItems: 'stretch', alignItems: 'stretch', cells: 6 });
    expect(g.css).toContain('grid-template-columns: repeat(3, 1fr);');
    expect(g.css).toContain('gap: 10px;');
    expect(grid({ columns: '2', rows: '1', colGap: 4, rowGap: 12, justifyItems: 'start', alignItems: 'start', cells: 2 }).css).toContain('gap: 12px 4px;');
  });
  it('keyframes names, formats and previews the animation', () => {
    const k = keyframes({ name: '2 my anim!', effect: 'slide-up', duration: 1.5, timing: 'ease-in-out', delay: 0.2, iterations: 'infinite', direction: 'alternate', fill: 'both', distance: 40 });
    expect(k.css).toContain('@keyframes _2-my-anim- {');
    expect(k.css).toContain('translateY(40px)');
    expect(k.css).toContain('animation: _2-my-anim- 1.5s ease-in-out 0.2s infinite alternate both;');
    for (const e of KEYFRAME_EFFECTS) expect(keyframes({ name: 'x', effect: e, duration: 1, timing: 'linear', delay: 0, iterations: '1', direction: 'normal', fill: 'none', distance: 20 }).css).toContain('@keyframes x');
  });
  it('polygons have the right number of points on a circle', () => {
    expect(polygonPoints(3).split(',')).toHaveLength(3);
    expect(polygonPoints(5, true).split(',')).toHaveLength(10);
    expect(polygonPoints(6, false, 0).startsWith('polygon(100.0% 50.0%')).toBe(true);
    expect(polygonPoints(99).split(',')).toHaveLength(12);
  });
  it('every clip-path shape produces valid-looking CSS', () => {
    for (const s of CLIP_SHAPES) expect(clipPath({ shape: s, inset: 10, radius: 8, points: 5 }).css, s).toMatch(/clip-path: (circle|ellipse|inset|polygon)\(/);
    expect(clipPath({ shape: 'inset', inset: 10, radius: 8, points: 5 }).css).toContain('inset(10% round 8px)');
  });
  it('filters list only the changed ones', () => {
    const base = { blur: 0, brightness: 100, contrast: 100, grayscale: 0, hue: 0, invert: 0, opacity: 100, saturate: 100, sepia: 0, backdrop: false };
    expect(filterList(base)).toEqual([]);
    expect(filters(base).css).toContain('filter: none;');
    expect(filterList({ ...base, blur: 4, hue: 90, saturate: 150 })).toEqual(['blur(4px)', 'hue-rotate(90deg)', 'saturate(150%)']);
    expect(filters({ ...base, blur: 8, backdrop: true }).css).toContain('-webkit-backdrop-filter: blur(8px);');
  });
});

describe('licences', () => {
  it('fill in the holder and year, and name the licence', () => {
    for (const id of LICENSES) expect(licenseText(id, 'Ada Lovelace', '2026'), id).toContain(id === 'Unlicense' ? 'unencumbered' : 'Ada Lovelace');
    expect(licenseText('MIT', 'Ada', '2026')).toContain('MIT License\n\nCopyright (c) 2026 Ada\n\nPermission is hereby granted, free of charge');
    expect(licenseText('MIT', '', '')).toContain('<copyright holder>');
    expect(() => licenseText('GPL-9', 'a', '1')).toThrow(/Unknown/);
  });
});
describe('badges', () => {
  const a = { label: 'build', message: 'passing', color: '#4c1', repo: 'octo/cat', pkg: 'left-pad', workflow: 'ci.yml', style: 'flat', link: '' };
  it('escape dashes, underscores and spaces the shields way', () => {
    expect(badge('static', { ...a, label: 'my-label', message: 'a_b c' }).url).toBe('https://img.shields.io/badge/my--label-a__b_c-4c1?style=flat');
  });
  it('build npm, licence, stars, CI and download badges with links', () => {
    expect(badge('npm', a).url).toBe('https://img.shields.io/npm/v/left-pad?style=flat');
    expect(badge('license', a).url).toBe('https://img.shields.io/github/license/octo/cat?style=flat');
    expect(badge('github-ci', { ...a, link: 'https://x.y' }).markdown).toBe('[![Build status](https://img.shields.io/github/actions/workflow/status/octo/cat/ci.yml?style=flat)](https://x.y)');
    expect(badge('downloads', a).html).toContain('npm/dm/left-pad');
  });
  it('refuse bad input', () => {
    expect(() => badge('license', { ...a, repo: 'nope' })).toThrow(/owner\/name/);
    expect(() => badge('npm', { ...a, pkg: '' })).toThrow(/package name/);
  });
});
describe('package.json and manifest', () => {
  const p = { name: 'my-lib', version: '1.0.0', description: 'D', license: 'MIT', type: 'module', main: 'index.js', author: 'A', repo: 'octo/cat', keywords: 'a, b', scripts: 'build=tsc\ntest=vitest', node: '>=18' };
  it('writes valid package.json', () => {
    const j = JSON.parse(packageJson(p));
    expect(j).toMatchObject({ name: 'my-lib', type: 'module', scripts: { build: 'tsc', test: 'vitest' }, keywords: ['a', 'b'], repository: { url: 'git+https://github.com/octo/cat.git' }, engines: { node: '>=18' } });
    expect(() => packageJson({ ...p, name: 'My Lib' })).toThrow(/lowercase/);
    expect(() => packageJson({ ...p, version: '1' })).toThrow(/1\.0\.0/);
    expect(() => packageJson({ ...p, scripts: 'oops' })).toThrow(/name=command/);
  });
  it('writes a manifest with icon types and shortens the short name', () => {
    const m = JSON.parse(manifest({ name: 'My Great App', short: '', start: '', display: 'standalone', theme: '#112233', background: '#fff', lang: 'en', description: '', icons: '/i/192.png 192x192\n/i/512.svg 512x512 maskable' }));
    expect(m.short_name).toBe('My Great App');
    expect(m.start_url).toBe('/');
    expect(m.icons).toEqual([{ src: '/i/192.png', sizes: '192x192', type: 'image/png' }, { src: '/i/512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' }]);
    expect(() => manifest({ name: 'x', short: '', start: '', display: 'standalone', theme: 'red', background: '#fff', lang: '', description: '', icons: '' })).toThrow(/hex/);
    expect(() => manifest({ name: 'x', short: '', start: '', display: 'standalone', theme: '#fff', background: '#fff', lang: '', description: '', icons: 'bad' })).toThrow(/WIDTHxHEIGHT/);
  });
});
describe('schema.org JSON-LD', () => {
  const body = (s: string) => JSON.parse(s.replace(/^<script[^>]*>\n/, '').replace(/\n<\/script>$/, ''));
  it('builds each type with the right shape', () => {
    expect(body(jsonLd('FAQPage', { list: 'What is it? | A thing\nWhy? | Because' }))).toMatchObject({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'What is it?', acceptedAnswer: { text: 'A thing' } }, { name: 'Why?' }] });
    expect(body(jsonLd('Product', { name: 'Mug', price: '19.99', currency: 'eur' })).offers).toMatchObject({ price: '19.99', priceCurrency: 'EUR' });
    expect(body(jsonLd('BreadcrumbList', { list: 'Home | https://a.b\nShop | https://a.b/shop' })).itemListElement[1]).toEqual({ '@type': 'ListItem', position: 2, name: 'Shop', item: 'https://a.b/shop' });
    expect(body(jsonLd('Event', { name: 'Gig', date: '2026-03-01 19:30' })).startDate).toBe('2026-03-01T19:30');
    expect(body(jsonLd('Recipe', { name: 'Toast', list: 'bread\nbutter', steps: 'Toast it' })).recipeInstructions[0]).toEqual({ '@type': 'HowToStep', text: 'Toast it' });
    expect(jsonLd('Organization', { name: 'Acme' })).toMatch(/^<script type="application\/ld\+json">/);
  });
  it('explains what is missing or malformed', () => {
    expect(() => jsonLd('Article', { name: 'H', author: 'A' })).toThrow(/publish date is required/);
    expect(() => jsonLd('Article', { name: 'H', author: 'A', date: 'soon' })).toThrow(/must be a date/);
    expect(() => jsonLd('Product', { name: 'M', price: '$5' })).toThrow(/plain number/);
    expect(() => jsonLd('FAQPage', { list: 'no bar here' })).toThrow(/first part \| second part/);
  });
});
