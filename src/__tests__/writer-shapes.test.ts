import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { icons } from 'lucide';
import { Picture } from '../lib/writer-graphics';
import {
  ART_FONTS, CROP_RATIOS, PictureTools, SHAPE_KINDS, WORDART_STYLES, artImage, cleanArt, cropRect, defaultShape, defaultWordArt,
  fitWithin, frameCss, iconSvg, normalAngle, shapeSvg, svgUri, transformCss, wordArtSize, wordArtSvg,
} from '../lib/writer-shapes';

const wellFormed = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror') === null;

describe('shapes', () => {
  it('every kind makes well-formed SVG of the right size', () => {
    for (const kind of SHAPE_KINDS) {
      const svg = shapeSvg(defaultShape(kind));
      expect(wellFormed(svg), kind).toBe(true);
      expect(svg).toContain('width="' + defaultShape(kind).w + '"');
    }
  });
  it('gradient fill, text and opacity', () => {
    const svg = shapeSvg({ ...defaultShape('Ellipse'), fill2: '#ff0000', text: 'Hello\nthere <b>', opacity: 50 });
    expect(wellFormed(svg)).toBe(true);
    expect(svg).toContain('url(#g)');
    expect(svg).toContain('&lt;b&gt;');
    expect(svg).toContain('opacity="0.5"');
    expect((svg.match(/<text/g) ?? []).length).toBe(2);
  });
  it('a transparent fill and no outline', () => {
    const svg = shapeSvg({ ...defaultShape(), fill: '', stroke: '' });
    expect(svg).toContain('fill="none"');
    expect(svg).toContain('stroke="none"');
  });
});

describe('wordart', () => {
  it('every style is well-formed and sized to the text', () => {
    for (const style of WORDART_STYLES) {
      const a = { ...defaultWordArt(), style, text: 'Big & bold <x>' };
      expect(wellFormed(wordArtSvg(a)), style).toBe(true);
    }
    expect(wordArtSize({ ...defaultWordArt(), text: 'A' }).w).toBeGreaterThanOrEqual(120);
    expect(wordArtSize({ ...defaultWordArt(), text: 'A much longer line' }).w).toBeGreaterThan(wordArtSize({ ...defaultWordArt(), text: 'A' }).w);
  });
});

describe('icons', () => {
  it('turn a lucide icon into SVG in the chosen colour and drop unknown tags', () => {
    const svg = iconSvg(icons.Star, { type: 'icon', name: 'Star', color: '#336699', strokeWidth: 2, size: 64 })!;
    expect(wellFormed(svg)).toBe(true);
    expect(svg).toContain('stroke="#336699"');
    expect(svg).toContain('<path');
    expect(iconSvg(['svg', {}, [['script', { d: 'x' }]]], { type: 'icon', name: 'X', color: '#000000', strokeWidth: 2, size: 24 })).not.toContain('script');
    expect(iconSvg([['path', { d: 'M0 0h24' }]], { type: 'icon', name: 'X', color: '#000000', strokeWidth: 2, size: 24 })).toContain('<path d="M0 0h24"');
    expect(iconSvg('nope', { type: 'icon', name: 'X', color: '#000000', strokeWidth: 2, size: 24 })).toBeNull();
  });
});

describe('cleanArt', () => {
  it('repairs bad values instead of trusting them', () => {
    const a = cleanArt({ type: 'shape', kind: 'Nope', fill: 'red', w: 99999, text: 'x'.repeat(999) }) as ReturnType<typeof defaultShape>;
    expect(a.kind).toBe('Rectangle');
    expect(a.fill).toBe('#2f7fb5');
    expect(a.w).toBe(1200);
    expect(a.text).toHaveLength(240);
    expect(cleanArt({ type: 'wordart', font: 'Comic', style: 'x', text: '' })).toMatchObject({ font: ART_FONTS[4], style: 'Gradient', text: 'WordArt' });
    expect(cleanArt({ type: 'icon', name: '../etc' })).toBeNull();
    expect(cleanArt({ type: 'icon', name: 'Star' })).toMatchObject({ size: 96 });
    expect(cleanArt('x')).toBeNull();
    expect(cleanArt({ type: 'other' })).toBeNull();
  });
});

describe('picture helpers', () => {
  it('normalise angles and build transforms', () => {
    expect(normalAngle(270)).toBe(-90);
    expect(normalAngle(-181)).toBe(179);
    expect(normalAngle('x')).toBe(0);
    expect(transformCss(90, true, false)).toBe('transform:rotate(90deg) scaleX(-1)');
    expect(transformCss(0, false, false)).toBe('');
  });
  it('frames and borders only emit safe CSS', () => {
    expect(frameCss('Oval', null, null)).toBe('border-radius:50%');
    expect(frameCss('none', '#336699', 2)).toBe('border:2pt solid #336699');
    expect(frameCss('x', 'red;background:url(x)', 2)).toBe('');
  });
  it('crop to a ratio, centred', () => {
    expect(cropRect(1000, 500, CROP_RATIOS['Square (1:1)'])).toEqual({ x: 250, y: 0, w: 500, h: 500 });
    expect(cropRect(400, 900, 16 / 9)).toMatchObject({ x: 0, w: 400, h: 225 });
    expect(cropRect(0, 0, 1)).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
  it('fit within a maximum without enlarging', () => {
    expect(fitWithin(4000, 2000, 1000)).toEqual({ w: 1000, h: 500 });
    expect(fitWithin(300, 200, 1000)).toEqual({ w: 300, h: 200 });
  });
});

describe('picture attributes in the editor', () => {
  const make = (html: string) => new Editor({ extensions: [StarterKit, Picture.configure({ allowBase64: true }), PictureTools], content: html });
  it('keep rotation, flip, frame and border through HTML', () => {
    const e = make('<img src="data:image/png;base64,AAAA" data-rotation="30" data-fliph="true" data-frame="Oval" data-bcolor="#336699" data-bwidth="2">');
    const a = e.getJSON().content![0].attrs!;
    expect(a).toMatchObject({ rotation: 30, flipH: true, frame: 'Oval', borderColor: '#336699', borderWidth: 2 });
    const html = e.getHTML();
    expect(html).toContain('rotate(30deg)');
    expect(html).toContain('border-radius: 50%');
    expect(html).toContain('2pt solid');
    e.destroy();
  });
  it('a shape stays editable after a round trip', () => {
    const art = defaultShape('Star');
    const e = make('<p></p>');
    e.commands.insertContent({ type: 'image', attrs: artImage(art, shapeSvg(art)) });
    const html = e.getHTML();
    expect(html).toContain('data-shape=');
    const back = make(html);
    expect(back.getJSON().content![0].attrs!.shape).toMatchObject({ type: 'shape', kind: 'Star' });
    expect(back.getJSON().content![0].attrs!.src).toBe(svgUri(shapeSvg(art)));
    e.destroy();
    back.destroy();
  });
  it('ignores a forged shape attribute', () => {
    const e = make('<img src="data:image/png;base64,AAAA" data-shape=\'{"type":"icon","name":"../x"}\'>');
    expect(e.getJSON().content![0].attrs!.shape).toBeNull();
    e.destroy();
  });
});

import { H_ALIGNS, V_ALIGNS, WORDART_TRANSFORMS, cleanArt as cleanArt2, defaultShape as defShape, defaultWordArt as defWord, shapeSvg as shapeSvg2, wordArtSize as wordSize, wordArtSvg as wordSvg } from '../lib/writer-shapes';
import { describe as describe2, expect as expect2, it as it2 } from 'vitest';
describe2('shape text alignment and WordArt transforms', () => {
  it2('old shapes look exactly the same, and alignment is validated', () => {
    const s = defShape('Rectangle'); s.text = 'Hi';
    const centred = shapeSvg2(s);
    expect2(centred).toContain('text-anchor="middle"');
    expect2(cleanArt2({ ...s, hAlign: 'center', vAlign: 'middle' })).toEqual(cleanArt2(s)); // defaults are not stored
    expect2(cleanArt2({ ...s, hAlign: 'sideways', vAlign: 'x' })).toEqual(cleanArt2(s));
    expect2((cleanArt2({ ...s, hAlign: 'left', vAlign: 'top' }) as { hAlign: string }).hAlign).toBe('left');
    expect2(H_ALIGNS).toHaveLength(3); expect2(V_ALIGNS).toHaveLength(3);
  });
  it2('text moves to the chosen edge', () => {
    const s = { ...defShape('Rectangle'), text: 'Hi', w: 200, h: 120, strokeWidth: 2 };
    const pos = (spec: object) => { const m = /<text x="([\d.]+)" y="([\d.]+)" text-anchor="(\w+)"/.exec(shapeSvg2({ ...s, ...spec } as typeof s))!; return { x: +m[1], y: +m[2], a: m[3] }; };
    expect2(pos({})).toMatchObject({ x: 100, y: 60, a: 'middle' });
    expect2(pos({ hAlign: 'left' })).toMatchObject({ x: 12, a: 'start' });
    expect2(pos({ hAlign: 'right' })).toMatchObject({ x: 188, a: 'end' });
    expect2(pos({ vAlign: 'top' }).y).toBeLessThan(60); expect2(pos({ vAlign: 'bottom' }).y).toBeGreaterThan(60);
    expect2(pos({ vAlign: 'top' }).y).toBeCloseTo(12 + 18 * 0.6, 5);
  });
  it2('WordArt transforms keep working and size themselves', () => {
    const a = defWord(); a.text = 'Hello';
    expect2(cleanArt2({ ...a, transform: 'Arch up' })).toMatchObject({ transform: 'Arch up' });
    expect2(cleanArt2({ ...a, transform: 'None' })).toEqual(cleanArt2(a)); expect2(cleanArt2({ ...a, transform: 'Explode' })).toEqual(cleanArt2(a));
    expect2(wordSvg(a)).not.toContain('textPath');
    for (const t of ['Arch up', 'Arch down', 'Wave'] as const) { const svg = wordSvg({ ...a, transform: t }); expect2(svg).toContain('<textPath'); expect2(svg).toContain('id="arc"'); expect2(svg).toContain('Hello'); }
    expect2(wordSvg({ ...a, transform: 'Slant' })).toContain('skewX(-18)');
    expect2(wordSize({ ...a, transform: 'Arch up' }).h).toBeGreaterThan(wordSize(a).h);
    expect2(wordSize({ ...a, transform: 'Arch up' }).w).toBe(wordSize(a).w);
    expect2(WORDART_TRANSFORMS).toContain('Wave');
    for (const style of ['Solid', 'Outline', 'Gradient', 'Shadow', 'Neon', 'Stamp'] as const) expect2(wordSvg({ ...a, style, transform: 'Arch down' })).toContain('textPath');
  });
});

import { cleanLink } from '../lib/writer-shapes';
describe2('shape links', () => {
  it2('accepts only safe addresses', () => {
    expect2(cleanLink(' https://example.com/a?b=1 ')).toBe('https://example.com/a?b=1');
    expect2(cleanLink('mailto:a@b.co')).toBe('mailto:a@b.co');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x', 'https://a b', '', null, 5, 'https://x"onload=1']) expect2(cleanLink(bad)).toBeNull();
    expect2(cleanLink('https://' + 'a'.repeat(2000))).toBeNull();
  });
});
