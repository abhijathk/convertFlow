import { describe, it, expect } from 'vitest';
import * as P from '../lib/toolkit/pattern-core';
import { sniffImage } from '../lib/toolkit/image-core';

const img = (w: number, h: number, fn: (x: number, y: number) => [number, number, number]) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = fn(x, y); d.set([r, g, b, 255], (y * w + x) * 4); } return d; };

describe('pattern core', () => {
  it('samples a grid by area averaging and composites transparency on white', () => {
    const d = img(4, 2, x => (x < 2 ? [0, 0, 0] : [255, 255, 255])); expect(P.sampleGrid(d, 4, 2, 2, 1)).toEqual([[0, 0, 0], [255, 255, 255]]);
    const t = new Uint8ClampedArray([0, 0, 0, 0]); expect(P.sampleGrid(t, 1, 1, 1, 1)).toEqual([[255, 255, 255]]);
  });
  it('k-means finds the dominant colours', () => {
    const cells: P.RGB[] = [...Array(50).fill([250, 10, 10]), ...Array(50).fill([10, 10, 250])]; const k = P.kmeans(cells, 2);
    expect(k.map(P.toHex).sort()).toEqual(['#0a0afa', '#fa0a0a']);
  });
  it('maps to a palette and dithers mid-grey into a black/white mix', () => {
    const bw: P.RGB[] = [[0, 0, 0], [255, 255, 255]], grey: P.RGB[] = Array(64).fill([128, 128, 128]);
    expect(new Set(P.mapToPalette(grey, 8, 8, bw, 'none')).size).toBe(1);
    for (const m of ['floyd', 'atkinson', 'bayer4', 'bayer8'] as P.Dither[]) { const idx = P.mapToPalette(grey, 8, 8, bw, m), white = idx.filter(i => i === 1).length; expect(white, m).toBeGreaterThan(16); expect(white, m).toBeLessThan(48); }
    expect(P.nearest([200, 30, 30], P.PALETTES.lego.colors.map(c => c.rgb))).toBe(P.PALETTES.lego.colors.findIndex(c => c.name === 'Red'));
    expect(P.PALETTES.web.colors).toHaveLength(216); expect(P.counts([0, 1, 1, 2], 3)).toEqual([1, 2, 1]);
  });
  it('paint by numbers merges speckles and labels each region inside itself', () => {
    const w = 20, h = 10, idx = Array.from({ length: w * h }, (_, p) => ((p % w) < 10 ? 0 : 1)); idx[5 * w + 3] = 1; // a one-pixel speck
    const r = P.paintByNumbers(idx, w, h, 4); expect(r.regions).toHaveLength(2); expect(r.labels[5 * w + 3]).toBe(0);
    for (const reg of r.regions) expect(r.labels[reg.y * w + reg.x]).toBe(reg.color);
    const o = P.outline(r.labels, w, h); expect(o[0 * w + 9]).toBe(1); expect(o[0 * w + 3]).toBe(0);
  });
  it('recognises HEIC files', () => {
    const b = new Uint8Array(32); b.set([0, 0, 0, 24], 0); b.set([...'ftypheic'].map(c => c.charCodeAt(0)), 4); expect(sniffImage(b)).toBe('heic');
    b.set([...'ftypavif'].map(c => c.charCodeAt(0)), 4); expect(sniffImage(b)).toBe('avif');
  });
});
