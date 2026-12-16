import { describe, expect, it } from 'vitest';
import { daysText, fmt12, minuteKey, newAlarm, nextRing, parseTime, shouldRing, snoozeUntil, untilText, type Alarm } from '../lib/toolkit/alarm-core';
import { hex, medianCut, nameColor, paletteExport, samplePixel } from '../lib/toolkit/color-pick-core';
import { applyRegions, blackout, blur, clampRect, pixelate } from '../lib/toolkit/redact-core';

const A = (o: Partial<Alarm> = {}): Alarm => ({ ...newAlarm('a', '07:30'), ...o });
describe('alarm scheduling', () => {
  it('finds the next ring, today or later', () => {
    const wed = new Date(2026, 2, 4, 6, 0, 0), after = new Date(2026, 2, 4, 8, 0, 0); // Wed 4 Mar 2026
    expect(nextRing(A(), wed)).toEqual(new Date(2026, 2, 4, 7, 30));
    expect(nextRing(A(), after)).toEqual(new Date(2026, 2, 5, 7, 30));
    expect(nextRing(A({ days: [1, 2, 3, 4, 5] }), new Date(2026, 2, 6, 9, 0))).toEqual(new Date(2026, 2, 9, 7, 30)); // Fri after the alarm → Monday
    expect(nextRing(A({ days: [0] }), wed)).toEqual(new Date(2026, 2, 8, 7, 30));
    expect(nextRing(A({ on: false }), wed)).toBeNull();
    expect(nextRing(A({ time: '00:05' }), new Date(2026, 2, 4, 23, 59))).toEqual(new Date(2026, 2, 5, 0, 5));
    expect(nextRing(A(), new Date(2026, 2, 4, 7, 30, 0, 0))).toEqual(new Date(2026, 2, 5, 7, 30));
    expect(nextRing(A({ days: [3] }), new Date(2026, 11, 31, 8, 0))).toEqual(new Date(2027, 0, 6, 7, 30)); // across the year end
  });
  it('rings once per matching minute', () => {
    const a = A({ days: [3] }), t = new Date(2026, 2, 4, 7, 30, 12);
    expect(shouldRing(a, t)).toBe(true);
    expect(shouldRing({ ...a, firedKey: minuteKey(t) }, new Date(2026, 2, 4, 7, 30, 40))).toBe(false);
    expect(shouldRing(a, new Date(2026, 2, 4, 7, 31))).toBe(false);
    expect(shouldRing(a, new Date(2026, 2, 5, 7, 30))).toBe(false);
    expect(shouldRing(A({ on: false }), t)).toBe(false);
  });
  it('formats and validates', () => {
    expect(parseTime('6:05')).toEqual({ h: 6, m: 5 });
    expect(() => parseTime('25:00')).toThrow(/HH:MM/);
    expect(() => parseTime('7pm')).toThrow(/HH:MM/);
    expect(fmt12('00:15')).toBe('12:15 AM');
    expect(fmt12('13:00')).toBe('1:00 PM');
    expect(daysText([])).toBe('Once');
    expect(daysText([1, 2, 3, 4, 5])).toBe('Weekdays');
    expect(daysText([6, 0])).toBe('Weekends');
    expect(daysText([0, 1, 2, 3, 4, 5, 6])).toBe('Every day');
    expect(daysText([5, 1, 3])).toBe('Mon, Wed, Fri');
    const now = new Date(2026, 2, 4, 6, 0);
    expect(untilText(new Date(2026, 2, 4, 7, 30), now)).toBe('in 1 h 30 min');
    expect(untilText(new Date(2026, 2, 6, 6, 0), now)).toBe('in 2 days');
    expect(untilText(null, now)).toBe('off');
    expect(untilText(new Date(2026, 2, 4, 6, 0, 30), now)).toBe('in under a minute');
    expect(snoozeUntil(new Date(2026, 2, 4, 7, 30, 20), 9).getMinutes()).toBe(39);
    expect(() => snoozeUntil(now, 0)).toThrow(/1–60/);
  });
});
const solid = (w: number, h: number, c: number[]) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) d.set([...c, 255], i * 4); return d; };
describe('colour picking', () => {
  it('samples and averages pixels', () => {
    const d = solid(4, 4, [10, 20, 30]); d.set([200, 100, 50, 255], (1 * 4 + 1) * 4);
    expect(samplePixel(d, 4, 4, 1, 1)).toEqual({ r: 200, g: 100, b: 50 });
    expect(samplePixel(d, 4, 4, 1, 1, 1)).toEqual({ r: 31, g: 29, b: 32 }); // 3 × 3 average: (200 + 8 × 10) / 9 …
    expect(samplePixel(d, 4, 4, -5, 99)).toEqual({ r: 10, g: 20, b: 30 });
    expect(() => samplePixel(new Uint8ClampedArray(4), 4, 4, 0, 0)).toThrow(/does not match/);
    expect(hex({ r: 255, g: 0, b: 128 })).toBe('#FF0080');
  });
  it('extracts the dominant colours with their shares', () => {
    const d = new Uint8ClampedArray(100 * 4); for (let i = 0; i < 100; i++) d.set(i < 70 ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4);
    const p = medianCut(d, 2);
    expect(p).toHaveLength(2);
    expect(p[0]).toMatchObject({ r: 255, g: 0, b: 0, count: 70 });
    expect(p[0].share).toBeCloseTo(0.7, 9);
    expect(p[1]).toMatchObject({ b: 255, count: 30 });
    expect(medianCut(solid(10, 10, [5, 5, 5]), 6)).toHaveLength(1);
    const gradient = new Uint8ClampedArray(256 * 4); for (let i = 0; i < 256; i++) gradient.set([i, i, i, 255], i * 4);
    const g = medianCut(gradient, 4); expect(g).toHaveLength(4); expect(g.map((c) => c.r).sort((a, b) => a - b)).toEqual([32, 96, 160, 224].map((v) => v - 0.5).map((v) => Math.round(v)));
    expect(() => medianCut(new Uint8ClampedArray([1, 2, 3, 0]), 2)).toThrow(/no visible/);
    expect(() => medianCut(solid(2, 2, [1, 1, 1]), 99)).toThrow(/1–32/);
  });
  it('names and exports colours', () => {
    expect(nameColor({ r: 250, g: 5, b: 8 })).toBe('Red');
    expect(nameColor({ r: 250, g: 250, b: 252 })).toBe('White');
    expect(nameColor({ r: 10, g: 10, b: 120 })).toBe('Navy');
    expect(paletteExport([{ r: 255, g: 0, b: 0 }, { r: 0, g: 0, b: 255 }], 'css')).toBe(':root {\n  --color-1: #FF0000;\n  --color-2: #0000FF;\n}');
    expect(paletteExport([{ r: 255, g: 0, b: 0 }], 'text')).toBe('#FF0000');
    expect(JSON.parse(paletteExport([{ r: 0, g: 0, b: 0 }], 'json'))[0]).toEqual({ hex: '#000000', rgb: [0, 0, 0], name: 'Black' });
    expect(() => paletteExport([], 'css')).toThrow(/Pick or extract/);
  });
});
describe('redaction', () => {
  const img = () => { const d = new Uint8ClampedArray(8 * 8 * 4); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) d.set([x * 30, y * 30, (x + y) * 10, 255], (y * 8 + x) * 4); return d; };
  const px = (d: Uint8ClampedArray, x: number, y: number) => [...d.slice((y * 8 + x) * 4, (y * 8 + x) * 4 + 4)];
  it('clamps rectangles', () => {
    expect(clampRect({ x: -3, y: -3, w: 6, h: 6 }, 8, 8)).toEqual({ x: 0, y: 0, w: 3, h: 3 });
    expect(clampRect({ x: 6, y: 6, w: -4, h: -4 }, 8, 8)).toEqual({ x: 2, y: 2, w: 4, h: 4 });
    expect(clampRect({ x: 20, y: 0, w: 5, h: 5 }, 8, 8)).toBeNull();
    expect(clampRect({ x: 2, y: 2, w: 0, h: 5 }, 8, 8)).toBeNull();
  });
  it('black-out replaces every pixel in the box and touches nothing else', () => {
    const d = img(), before = img(); blackout(d, 8, 8, { x: 2, y: 2, w: 3, h: 2 });
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) expect(px(d, x, y)).toEqual(x >= 2 && x < 5 && y >= 2 && y < 4 ? [0, 0, 0, 255] : px(before, x, y));
  });
  it('pixelate makes each tile one colour equal to its average', () => {
    const d = img(); pixelate(d, 8, 8, { x: 0, y: 0, w: 8, h: 8 }, 4);
    const before = img(); let r = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) r += before[(y * 8 + x) * 4]; 
    expect(px(d, 0, 0)[0]).toBe(Math.round(r / 16));
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) expect(px(d, x, y)).toEqual(px(d, 0, 0));
    expect(px(d, 4, 0)).not.toEqual(px(d, 0, 0));
    const odd = img(); pixelate(odd, 8, 8, { x: 0, y: 0, w: 5, h: 5 }, 4); expect(px(odd, 4, 4)).toEqual(px(odd, 4, 4));
    expect(() => pixelate(img(), 8, 8, { x: 0, y: 0, w: 4, h: 4 }, 1)).toThrow(/at least 2/);
  });
  it('blur smooths detail but keeps flat areas and the average', () => {
    const flat = solid(8, 8, [90, 120, 200]); blur(flat, 8, 8, { x: 1, y: 1, w: 6, h: 6 }, 2); expect(px(flat, 3, 3)).toEqual([90, 120, 200, 255]);
    const d = new Uint8ClampedArray(9 * 9 * 4); for (let i = 0; i < 81; i++) d.set([i % 2 ? 255 : 0, 0, 0, 255], i * 4);
    const mean = (a: Uint8ClampedArray) => { let s = 0; for (let i = 0; i < 81; i++) s += a[i * 4]; return s / 81; }, m0 = mean(d), variance = (a: Uint8ClampedArray) => { const m = mean(a); let s = 0; for (let i = 0; i < 81; i++) s += (a[i * 4] - m) ** 2; return s / 81; }, v0 = variance(d);
    blur(d, 9, 9, { x: 0, y: 0, w: 9, h: 9 }, 2);
    expect(variance(d)).toBeLessThan(v0 / 4);
    expect(Math.abs(mean(d) - m0)).toBeLessThan(20);
    expect(() => blur(d, 9, 9, { x: 0, y: 0, w: 9, h: 9 }, 0)).toThrow(/at least 1/);
    const e = img(); blur(e, 8, 8, { x: 100, y: 100, w: 3, h: 3 }, 2); expect(e).toEqual(img());
  });
  it('applies several regions in order', () => {
    const d = img(); applyRegions(d, 8, 8, [{ x: 0, y: 0, w: 2, h: 2, mode: 'black', strength: 0 }, { x: 4, y: 4, w: 4, h: 4, mode: 'pixelate', strength: 4 }]);
    expect(px(d, 1, 1)).toEqual([0, 0, 0, 255]); expect(px(d, 5, 5)).toEqual(px(d, 7, 7));
  });
});
