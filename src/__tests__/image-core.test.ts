import { describe, it, expect } from 'vitest';
import { planResize, encodeIco, extractPalette, toAscii, sniffImage, PRESETS } from '../lib/toolkit/image-core';
import { readExif, stripMetadata } from '../lib/toolkit/exif';

/** Build a big-endian TIFF block with Make, Orientation and GPS. */
function tiff({ orientation = 6, make = 'ACME' } = {}): Uint8Array {
  const bytes: number[] = [], w16 = (n: number) => bytes.push(n >> 8, n & 255), w32 = (n: number) => bytes.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  bytes.push(0x4d, 0x4d); w16(42); w32(8);
  // IFD0 at 8: 3 entries (Make, Orientation, GPS pointer)
  w16(3);
  const makeOff = 8 + 2 + 3 * 12 + 4, gpsOff = makeOff + make.length + 1;
  w16(0x010f); w16(2); w32(make.length + 1); w32(makeOff);
  w16(0x0112); w16(3); w32(1); w16(orientation); w16(0);
  w16(0x8825); w16(4); w32(1); w32(gpsOff);
  w32(0); for (const c of make) bytes.push(c.charCodeAt(0)); bytes.push(0);
  // GPS IFD: LatRef, Lat, LonRef, Lon
  const gpsStart = bytes.length; if (gpsStart !== gpsOff) throw new Error('layout ' + gpsStart + ' vs ' + gpsOff);
  const latOff = gpsOff + 2 + 4 * 12 + 4, lonOff = latOff + 24;
  w16(4);
  w16(1); w16(2); w32(2); bytes.push(0x53, 0, 0, 0); // 'S'
  w16(2); w16(5); w32(3); w32(latOff);
  w16(3); w16(2); w32(2); bytes.push(0x45, 0, 0, 0); // 'E'
  w16(4); w16(5); w32(3); w32(lonOff);
  w32(0);
  for (const [n, d] of [[33, 1], [52, 1], [1200, 100], [151, 1], [12, 1], [3600, 100]]) { w32(n); w32(d); }
  return new Uint8Array(bytes);
}
const jpegWith = (exif: Uint8Array | null, extra: Uint8Array[] = []): Uint8Array => {
  const seg = (m: number, body: Uint8Array) => { const o = new Uint8Array(4 + body.length); o[0] = 0xff; o[1] = m; o[2] = (body.length + 2) >> 8; o[3] = (body.length + 2) & 255; o.set(body, 4); return o; };
  const parts = [new Uint8Array([0xff, 0xd8]), ...(exif ? [seg(0xe1, new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0, ...exif]))] : []), ...extra, seg(0xdb, new Uint8Array(65)), new Uint8Array([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9])];
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
};

describe('planResize', () => {
  it('computes every mode', () => {
    expect(planResize(1000, 500, { mode: 'width', w: 500 })).toMatchObject({ w: 500, h: 250 });
    expect(planResize(1000, 500, { mode: 'height', h: 100 })).toMatchObject({ w: 200, h: 100 });
    expect(planResize(1000, 500, { mode: 'fit', w: 400, h: 400 })).toMatchObject({ w: 400, h: 200 });
    expect(planResize(1000, 500, { mode: 'percent', pct: 50 })).toMatchObject({ w: 500, h: 250 });
    expect(planResize(1000, 500, { mode: 'exact', w: 300, h: 300 })).toMatchObject({ w: 300, h: 300 });
    const f = planResize(1000, 500, { mode: 'fill', w: 200, h: 200 }); expect(f).toMatchObject({ w: 200, h: 200, sw: 500, sh: 500, sx: 250, sy: 0 });
    expect(planResize(100, 50, { mode: 'width', w: 400, noUpscale: true })).toMatchObject({ w: 100, h: 50 });
    expect(planResize(100, 50, { mode: 'none' })).toMatchObject({ w: 100, h: 50 });
    expect(() => planResize(10, 10, { mode: 'width' })).toThrow(/width/); expect(() => planResize(10, 10, { mode: 'fill', w: 5 })).toThrow(/both/);
    expect(planResize(10, 10, { mode: 'exact', w: 99999, h: 1 }).w).toBe(16384);
    expect(Object.values(PRESETS).every(p => p.w > 0 && p.h > 0)).toBe(true);
  });
});
describe('ico, palette, ascii, sniff', () => {
  it('ICO directory is valid', () => {
    const ico = encodeIco([{ size: 16, png: new Uint8Array([1, 2, 3]) }, { size: 256, png: new Uint8Array([4, 5]) }]); const dv = new DataView(ico.buffer);
    expect(dv.getUint16(2, true)).toBe(1); expect(dv.getUint16(4, true)).toBe(2); expect(ico[6]).toBe(16); expect(ico[22]).toBe(0); expect(dv.getUint32(6 + 12, true)).toBe(38); expect([...ico.slice(38, 41)]).toEqual([1, 2, 3]); expect([...ico.slice(41)]).toEqual([4, 5]);
    expect(() => encodeIco([])).toThrow();
  });
  it('palette finds the dominant colours', () => {
    const d = new Uint8ClampedArray(4 * 100); for (let i = 0; i < 100; i++) d.set(i < 70 ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4);
    const p = extractPalette(d, 2); expect(p).toHaveLength(2); expect(p[0].hex).toBe('#ff0000'); expect(p[0].count).toBeCloseTo(0.7, 1); expect(p[1].hex).toBe('#0000ff');
    expect(() => extractPalette(new Uint8ClampedArray([0, 0, 0, 0]), 3)).toThrow(/No visible/);
    expect(extractPalette(new Uint8ClampedArray([255, 255, 255, 255, 10, 20, 30, 255]), 2, { white: true, black: false }).every(s => s.hex !== '#ffffff')).toBe(true);
  });
  it('ascii maps dark to dense characters', () => {
    const a = toAscii(Float32Array.from([0, 255]), 2, 1, 'standard', false); expect(a[0]).toBe('@'); expect(a.length).toBe(1); // trailing space trimmed
    expect(toAscii(Float32Array.from([0, 255]), 2, 1, 'minimal', true)).toBe(' #'); expect(toAscii(Float32Array.from([255, 0]), 2, 1, 'minimal', false)).toBe(' #'); expect(toAscii(Float32Array.from([0, 0, 0, 0]), 2, 2, 'minimal', false)).toBe('##\n##');
  });
  it('sniffs formats', () => {
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('png'); expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff]))).toBe('jpeg');
    expect(sniffImage(new TextEncoder().encode('  <svg xmlns="x"/>'))).toBe('svg'); expect(sniffImage(new TextEncoder().encode('hello'))).toBeNull();
  });
});
describe('EXIF', () => {
  it('reads tags and GPS from a JPEG', () => {
    const r = readExif(jpegWith(tiff())); expect(r.hasExif).toBe(true); expect(Object.fromEntries(r.tags).Make).toBe('ACME'); expect(r.orientation).toBe(6); expect(Object.fromEntries(r.tags).Orientation).toMatch(/Rotated 90° CW/);
    expect(r.gps).toEqual({ lat: -33.8700, lon: 151.2100, alt: undefined }); expect(r.segments).toContain('EXIF');
    expect(readExif(jpegWith(null)).hasExif).toBe(false);
  });
  it('strips metadata but can keep rotation and the colour profile', () => {
    const icc = new Uint8Array([0xff, 0xe2, 0, 15, ...new TextEncoder().encode('ICC_PROFILE\0'), 1]), xmp = new Uint8Array([0xff, 0xe1, 0, 32, ...new TextEncoder().encode('http://ns.adobe.com/xap/1.0/\0'), 1]);
    const src = jpegWith(tiff(), [icc, xmp]), out = stripMetadata(src, { keepOrientation: true, keepIcc: true });
    const after = readExif(out.bytes); expect(after.orientation).toBe(6); expect(Object.fromEntries(after.tags).Make).toBeUndefined(); expect(after.gps).toBeUndefined(); expect(after.segments).toContain('ICC colour profile'); expect(after.segments).not.toContain('XMP');
    expect(out.bytes.length).toBeLessThan(src.length); expect(out.removed).toContain('EXIF'); expect(out.removed).toContain('XMP');
    expect([...out.bytes.slice(-2)]).toEqual([0xff, 0xd9]); // image data intact
    const bare = stripMetadata(src, { keepOrientation: false, keepIcc: false }); expect(readExif(bare.bytes).orientation).toBe(1); expect(readExif(bare.bytes).segments).toEqual([]);
    expect(() => stripMetadata(new Uint8Array([1, 2, 3]))).toThrow(/JPEG, PNG and WebP/);
  });
  it('handles PNG text chunks and WebP EXIF', () => {
    const crc = new Uint8Array(4), chunk = (t: string, body: number[]) => new Uint8Array([0, 0, 0, body.length, ...[...t].map(c => c.charCodeAt(0)), ...body, ...crc]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', Array(13).fill(0)), ...chunk('tEXt', [...new TextEncoder().encode('Author\0Ada')]), ...chunk('IDAT', [1, 2]), ...chunk('IEND', [])]);
    expect(readExif(png).segments[0]).toBe('Text: Author'); const sp = stripMetadata(png); expect(sp.removed).toEqual(['tEXt']); expect(readExif(sp.bytes).segments).toEqual([]); expect(sp.bytes.length).toBe(png.length - 12 - 10);
    const t = tiff(), exifBody = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0, ...t]), riff = (type: string, body: Uint8Array) => { const o = new Uint8Array(8 + body.length + (body.length & 1)); o.set([...type].map(c => c.charCodeAt(0))); new DataView(o.buffer).setUint32(4, body.length, true); o.set(body, 8); return o; };
    const chunks = [riff('VP8 ', new Uint8Array(10)), riff('EXIF', exifBody)], total = 4 + chunks.reduce((a, c) => a + c.length, 0), webp = new Uint8Array(8 + total); webp.set([0x52, 0x49, 0x46, 0x46]); new DataView(webp.buffer).setUint32(4, total, true); webp.set([0x57, 0x45, 0x42, 0x50], 8); let o = 12; for (const c of chunks) { webp.set(c, o); o += c.length; }
    expect(Object.fromEntries(readExif(webp).tags).Make).toBe('ACME'); const sw = stripMetadata(webp); expect(sw.removed).toEqual(['EXIF']); expect(readExif(sw.bytes).hasExif).toBe(false); expect(new DataView(sw.bytes.buffer).getUint32(4, true)).toBe(sw.bytes.length - 8);
  });
});

import { adjustPixels, NEUTRAL, isNeutral, boxBlur, sharpen, pixelate, blurRegion, dragRect } from '../lib/toolkit/image-ops';
describe('image editor pixel ops', () => {
  const px = (...v: number[]) => Uint8ClampedArray.from(v);
  it('adjustments', () => {
    const d = px(100, 150, 200, 255); adjustPixels(d, { ...NEUTRAL, brightness: 20 }); expect([...d]).toEqual([151, 201, 251, 255]);
    const g = px(255, 0, 0, 255); adjustPixels(g, { ...NEUTRAL, grayscale: true }); expect(g[0]).toBe(g[1]); expect(g[1]).toBe(g[2]); expect(g[0]).toBeCloseTo(76, 0);
    const inv = px(10, 20, 30, 255); adjustPixels(inv, { ...NEUTRAL, invert: true }); expect([...inv]).toEqual([245, 235, 225, 255]);
    const desat = px(255, 0, 0, 255); adjustPixels(desat, { ...NEUTRAL, saturation: -100 }); expect(desat[0]).toBe(desat[1]);
    const ct = px(200, 200, 200, 255); adjustPixels(ct, { ...NEUTRAL, contrast: 50 }); expect(ct[0]).toBeGreaterThan(200);
    const hue = px(255, 0, 0, 255); adjustPixels(hue, { ...NEUTRAL, hue: 120 }); expect(hue[1]).toBeGreaterThan(hue[0]); const same = px(9, 8, 7, 255); adjustPixels(same, NEUTRAL); expect([...same]).toEqual([9, 8, 7, 255]);
    expect(isNeutral(NEUTRAL)).toBe(true); expect(isNeutral({ ...NEUTRAL, hue: 1 })).toBe(false);
    const a = px(0, 0, 0, 77); adjustPixels(a, { ...NEUTRAL, brightness: 100 }); expect(a[3]).toBe(77); // alpha untouched
  });
  it('blur averages neighbours and keeps flat colour flat', () => {
    const w = 5, h = 1, src = new Uint8ClampedArray(w * 4); for (let x = 0; x < w; x++) src.set(x === 2 ? [255, 255, 255, 255] : [0, 0, 0, 255], x * 4);
    const out = boxBlur(src, w, h, 1); expect(out[2 * 4]).toBeLessThan(255); expect(out[1 * 4]).toBeGreaterThan(0); expect(out[3]).toBe(255);
    const flat = new Uint8ClampedArray(4 * 9).fill(120); expect([...boxBlur(flat, 3, 3, 2)].every(v => v === 120)).toBe(true); expect(boxBlur(src, w, h, 0)).toEqual(src);
  });
  it('pixelate and region blur only touch the rectangle', () => {
    const w = 4, h = 4, d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) d.set([i * 10, 0, 0, 255], i * 4);
    const before = Uint8ClampedArray.from(d); pixelate(d, w, h, 0, 0, 2, 2, 2); expect(d[0]).toBe(d[4]); expect(d[0]).toBe(d[(1 * w) * 4]); expect(d[(3 * w + 3) * 4]).toBe(before[(3 * w + 3) * 4]);
    const e = Uint8ClampedArray.from(before); blurRegion(e, w, h, 0, 0, 2, 2, 1); expect(e[(3 * w + 3) * 4]).toBe(before[(3 * w + 3) * 4]); expect(e[0]).not.toBe(before[0]);
    const sh = new Uint8ClampedArray(3 * 3 * 4).fill(100); sh[(4) * 4] = 200; const o = Uint8ClampedArray.from(sh); sharpen(sh, 3, 3, 100); expect(sh[16]).toBeGreaterThan(o[16]);
  });
  it('crop rectangle drag', () => {
    expect(dragRect(10, 10, 60, 40, 100, 100)).toEqual({ x: 10, y: 10, w: 50, h: 30 }); expect(dragRect(60, 40, 10, 10, 100, 100)).toEqual({ x: 10, y: 10, w: 50, h: 30 });
    expect(dragRect(10, 10, 500, 500, 100, 100)).toEqual({ x: 10, y: 10, w: 90, h: 90 }); const sq = dragRect(10, 10, 80, 50, 100, 100, 1); expect(sq.w).toBe(sq.h); expect(sq.w).toBe(40);
    const wide = dragRect(0, 0, 90, 90, 100, 100, 16 / 9); expect(wide.w / wide.h).toBeCloseTo(16 / 9, 5); expect(dragRect(10, 10, 12, 12, 100, 100).w).toBe(2);
  });
});

import * as fx from '../lib/toolkit/image-fx';
describe('image effects', () => {
  const px = (...v: number[]) => Uint8ClampedArray.from(v);
  it('posterize / threshold / solarize / gamma / duotone', () => {
    const p = px(10, 130, 250, 255); fx.posterize(p, 2); expect([...p]).toEqual([0, 255, 255, 255]);
    const t = px(200, 200, 200, 255, 20, 20, 20, 255); fx.threshold(t, 128); expect([...t]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
    const s = px(200, 50, 128, 255); fx.solarize(s, 128); expect([...s]).toEqual([55, 50, 128, 255]);
    const g = px(64, 64, 64, 255); fx.gamma(g, 2); expect(g[0]).toBeGreaterThan(64); const gi = px(64, 64, 64, 255); fx.gamma(gi, 1); expect(gi[0]).toBe(64);
    const d = px(0, 0, 0, 255, 255, 255, 255, 255); fx.duotone(d, [10, 0, 0], [0, 0, 250]); expect([...d]).toEqual([10, 0, 0, 255, 0, 0, 250, 255]);
  });
  it('edges find a vertical boundary; emboss is grey', () => {
    const w = 6, h = 3, d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(x < 3 ? [0, 0, 0, 255] : [255, 255, 255, 255], (y * w + x) * 4);
    const e = Uint8ClampedArray.from(d); fx.edges(e, w, h); expect(e[(1 * w + 2) * 4]).toBe(255); expect(e[(1 * w + 0) * 4]).toBe(0); const em = Uint8ClampedArray.from(d); fx.emboss(em, w, h); expect(em[0]).toBe(em[1]);
  });
  it('chroma key, flood background and ink extraction', () => {
    const g = px(0, 255, 0, 255, 250, 0, 0, 255); expect(fx.chromaKey(g, [0, 255, 0], 10)).toBe(1); expect(g[3]).toBe(0); expect(g[7]).toBe(255);
    const w = 5, h = 5, d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) d.set([255, 255, 255, 255], i * 4); d.set([255, 255, 255, 255], 12 * 4); for (const p of [6, 7, 8, 11, 13, 16, 17, 18]) d.set([200, 0, 0, 255], p * 4);
    expect(fx.floodBackground(d, w, h, 10)).toBe(16); expect(d[12 * 4 + 3]).toBe(255); expect(d[0 * 4 + 3]).toBe(0);
    const ink = new Uint8ClampedArray([255, 255, 255, 255, 20, 20, 20, 255]); fx.extractInk(ink, [0, 0, 128], 50); expect(ink[3]).toBe(0); expect(ink[7]).toBe(255); expect([ink[4], ink[5], ink[6]]).toEqual([0, 0, 128]);
  });
  it('geometry helpers', () => {
    expect(fx.gridTiles(10, 7, 3, 2).length).toBe(6); const tiles = fx.gridTiles(10, 7, 3, 2); expect(tiles.reduce((s, t) => s + t.w * t.h, 0)).toBe(70);
    expect(fx.aspectCrop(100, 50, 1)).toEqual({ x: 25, y: 0, w: 50, h: 50 }); expect(fx.aspectCrop(100, 100, 2)).toEqual({ x: 0, y: 25, w: 100, h: 50 });
    const m = new Uint8ClampedArray(10 * 10 * 4).fill(255); fx.roundMask(m, 10, 10, 5); expect(m[3]).toBe(0); expect(m[(5 * 10 + 5) * 4 + 3]).toBe(255);
    const a = fx.pixelArt(new Uint8ClampedArray(8 * 8 * 4).fill(100), 8, 8, 4, 4); expect([a.w, a.h]).toEqual([2, 2]);
  });
  it('vignette darkens corners only; grain is deterministic; halftone is white where bright', () => {
    const w = 9, h = 9, d = new Uint8ClampedArray(w * h * 4).fill(200); fx.vignette(d, w, h, 0.8, 0.6); expect(d[0]).toBeLessThan(200); expect(d[(4 * w + 4) * 4]).toBe(200);
    const a = new Uint8ClampedArray(40).fill(100), b = new Uint8ClampedArray(40).fill(100); fx.grain(a, 30, 7); fx.grain(b, 30, 7); expect(a).toEqual(b); expect(a.some(v => v !== 100)).toBe(true);
    const br = new Uint8ClampedArray(8 * 8 * 4).fill(255); expect(fx.halftone(br, 8, 8, 4)[0]).toBe(255);
    const dk = new Uint8ClampedArray(8 * 8 * 4).fill(0); for (let i = 3; i < dk.length; i += 4) dk[i] = 255; expect(fx.halftone(dk, 8, 8, 4)[(2 * 8 + 2) * 4]).toBe(0);
  });
});
