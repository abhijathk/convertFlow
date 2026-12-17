import { describe, expect, it } from 'vitest';
import { BLANK, blankPixelPage, colouringPage, edgeRuns, gridFor, pixelPages, posterPages, posterPlan, quantise, regionsOf } from '../lib/toolkit/print-image';
import { pageToSvg, type Page } from '../lib/toolkit/print-core';
import { dataUrlImage, pagesToPdf } from '../lib/toolkit/print-pdf';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
describe('poster plan', () => {
  const base = { imgW: 3000, imgH: 2000, paper: 'a4', landscape: false, margin: 10, overlap: 10 };
  it('covers the whole poster with the requested overlap', () => {
    const p = posterPlan({ ...base, across: 3 });
    expect(p.cols).toBe(3); expect(p.widthMm).toBeCloseTo(3 * 190 - 2 * 10, 6); expect(p.heightMm).toBeCloseTo(p.widthMm * 2 / 3, 6);
    expect(p.tiles).toHaveLength(p.cols * p.rows);
    const covered = (axis: 'x' | 'y') => { const total = axis === 'x' ? 3000 : 2000; let max = 0; for (const t of p.tiles) max = Math.max(max, axis === 'x' ? t.sx + t.sw : t.sy + t.sh); return Math.abs(max - total) < 1e-6; };
    expect(covered('x')).toBe(true); expect(covered('y')).toBe(true);
    const a = p.tiles.find((t) => t.col === 0 && t.row === 0)!, b = p.tiles.find((t) => t.col === 1 && t.row === 0)!;
    expect((a.sx + a.sw) - b.sx).toBeCloseTo((10 / p.widthMm) * 3000, 6); // neighbours share the overlap
    expect(p.tiles.every((t) => t.dw <= 190 + 1e-9 && t.dh <= 277 + 1e-9 && t.sw > 0 && t.sh > 0)).toBe(true);
    expect(p.tiles.map((t) => t.label).slice(0, 3)).toEqual(['A1', 'A2', 'A3']); expect(p.tiles[3].label).toBe('B1');
  });
  it('works from a poster width and from one sheet', () => {
    expect(posterPlan({ ...base, widthMm: 500 }).cols).toBe(3); expect(posterPlan({ ...base, widthMm: 150 }).cols).toBe(1);
    const one = posterPlan({ ...base, imgW: 1000, imgH: 500, across: 1 }); expect(one.cols).toBe(1); expect(one.rows).toBe(1); expect(one.tiles[0].dh).toBeCloseTo(95, 6);
    const tall = posterPlan({ ...base, imgW: 1000, imgH: 4000, across: 2 }); expect(tall.rows).toBeGreaterThan(2);
    const land = posterPlan({ ...base, landscape: true, across: 2 }); expect(land.sheet[0]).toBeGreaterThan(land.sheet[1]);
  });
  it('rejects impossible plans', () => {
    expect(() => posterPlan({ ...base, imgW: 0 })).toThrow(/no size/); expect(() => posterPlan({ ...base, paper: 'a5', margin: 40, overlap: 60 })).toThrow(/too little room/);
    expect(() => posterPlan({ ...base, imgH: 100000, across: 12 })).toThrow(/sheets/);
  });
  it('builds a guide page and a page per tile', () => {
    const p = posterPlan({ ...base, across: 2 }), pages = posterPages(p, p.tiles.map(() => PNG), { marks: true, guide: true, title: 'Dragon' });
    expect(pages).toHaveLength(p.tiles.length + 1); expect(JSON.stringify(pages[0].prims)).toContain('assembly guide');
    expect(pages[1].prims[0]).toMatchObject({ t: 'image', x: 10, y: 10 }); expect(pages[1].prims.some((q) => q.t === 'text' && q.s.startsWith('A1'))).toBe(true);
    const second = pages.slice(1).find((pg) => pg.prims.some((q) => q.t === 'text' && q.s.startsWith('A2')))!; expect(second.prims.some((q) => q.t === 'line' && q.dash)).toBe(true); // overlap guide
    expect(posterPages(p, p.tiles.map(() => PNG), { marks: false, guide: false })).toHaveLength(p.tiles.length);
    expect(() => posterPages(p, [PNG], { marks: true, guide: true })).toThrow(/Every tile/);
  });
  it('renders pictures to svg and to a pdf, once per distinct picture', async () => {
    const page: Page = { w: 210, h: 297, prims: [{ t: 'image', x: 10, y: 10, w: 100, h: 50, src: PNG }, { t: 'image', x: 10, y: 100, w: 100, h: 50, src: 'javascript:alert(1)' }] };
    const svg = pageToSvg(page); expect(svg).toContain('<image href="data:image/png'); expect(svg).not.toContain('javascript');
    expect(dataUrlImage(PNG)).toMatchObject({ kind: 'png' }); expect(dataUrlImage('data:image/gif;base64,AA==')).toBeNull();
    const pdf = await pagesToPdf([page, page], 't'); expect(new TextDecoder('latin1').decode(pdf.slice(0, 5))).toBe('%PDF-'); expect(new TextDecoder('latin1').decode(pdf)).toContain('/Subtype /Image');
  });
});

describe('quantise and pixel pages', () => {
  const img = (w: number, h: number, f: (x: number, y: number) => [number, number, number]) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([...f(x, y), 255], (y * w + x) * 4); return d; };
  it('reduces a picture to light-to-dark colour indices', () => {
    const d = img(40, 40, (x) => (x < 20 ? [255, 255, 255] : [0, 0, 0])), q = quantise(d, 40, 40, 8, 8, 2);
    expect(q.palette).toHaveLength(2); expect(q.palette[0][0]).toBeGreaterThan(q.palette[1][0]); expect(q.idx.slice(0, 8)).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect(() => quantise(d, 40, 40, 1, 8, 2)).toThrow(/too small/); expect(gridFor(400, 200, 40)).toEqual([40, 20]); expect(gridFor(10, 1000, 40)).toEqual([2, 40]);
  });
  it('lays out number and colour pages with a key', () => {
    const q = quantise(img(40, 40, (x, y) => ((x > 20) !== (y > 20) ? [200, 30, 30] : [250, 250, 250])), 40, 40, 10, 10, 2);
    const both = pixelPages(q, { paper: 'a4', landscape: false, mode: 'both', title: 'Heart' }); expect(both).toHaveLength(2);
    const nums = both[0].prims.filter((p) => p.t === 'text' && /^[12]$/.test(p.s)); expect(nums.length).toBe(100); // a number in every square
    expect(both[1].prims.filter((p) => p.t === 'rect' && p.fill).length).toBeGreaterThanOrEqual(100);
    expect(pixelPages(q, { paper: 'a4', landscape: false, mode: 'number' })).toHaveLength(1);
    const withBlank = { ...q, idx: q.idx.map((v, i) => (i < 10 ? BLANK : v)) }; expect(pixelPages(withBlank, { paper: 'a4', landscape: false, mode: 'colour' })[0].prims.filter((p) => p.t === 'rect' && p.fill).length).toBeLessThan(100 + 24);
    expect(() => pixelPages({ ...q, w: 400, h: 400, idx: new Array(160000).fill(0) }, { paper: 'a4', landscape: false, mode: 'number' })).toThrow(/too large/);
    const blank = blankPixelPage(16, 16, { paper: 'a4', landscape: false }); expect(blank.prims.filter((p) => p.t === 'line')).toHaveLength(34); expect(() => blankPixelPage(500, 500, { paper: 'a4', landscape: false })).toThrow(/too large/);
  });
});
describe('colouring pages', () => {
  it('finds runs of edge cells', () => { expect(edgeRuns(new Uint8Array([1, 1, 0, 1, 0, 0, 0, 1, 1]), 3, 3)).toEqual([[0, 0, 2], [0, 1, 1], [1, 2, 2]]); expect(edgeRuns(new Uint8Array(4), 2, 2)).toEqual([]); });
  it('draws region outlines and a numbered key', () => {
    const w = 12, h = 12, d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(x < 6 ? [250, 250, 250, 255] : [20, 20, 200, 255], (y * w + x) * 4);
    const q = quantise(d, w, h, w, h, 2), { labels, regions } = regionsOf(q, 4); expect(regions).toHaveLength(2);
    const page = colouringPage(labels, w, h, regions, q.palette, { paper: 'a4', landscape: false, numbers: true, title: 'Two halves' });
    expect(page.prims.filter((p) => p.t === 'rect' && p.fill === '#222').length).toBeGreaterThan(5); expect(page.prims.some((p) => p.t === 'text' && p.s === '1')).toBe(true); expect(page.prims.some((p) => p.t === 'text' && p.s === '2')).toBe(true);
    const plain = colouringPage(labels, w, h, regions, q.palette, { paper: 'a4', landscape: false, numbers: false }); expect(plain.prims.some((p) => p.t === 'text' && p.s === '1')).toBe(false);
  });
});
