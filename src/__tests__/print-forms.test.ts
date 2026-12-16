import { describe, expect, it } from 'vitest';
import { clockPrims, clockSheet, coordinatePlane, formSpec, fractionStrips, handAngles, hundredsChart, lessonPlanPage, mindMapPage, numberLinePage, numberLinePositions, organiserPage, rewardChart, storyboardPage, tablePages, tenFrames, timesChart, vennPage } from '../lib/toolkit/print-forms';
import type { Page, Prim } from '../lib/toolkit/print-core';

const T = (p: Page) => p.prims.filter((q): q is Extract<Prim, { t: 'text' }> => q.t === 'text');
const R = (p: Page) => p.prims.filter((q): q is Extract<Prim, { t: 'rect' }> => q.t === 'rect');
const inside = (p: Page) => p.prims.forEach((q) => { if (q.t === 'rect') { expect(q.x).toBeGreaterThanOrEqual(-1e-9); expect(q.x + q.w).toBeLessThanOrEqual(p.w + 1e-6); expect(q.y + q.h).toBeLessThanOrEqual(p.h + 1e-6); } });
describe('tables and forms', () => {
  it('lays out a table inside the page and repeats the header on a new page', () => {
    const pages = tablePages({ title: 'T', head: ['A', 'B', 'C'], rows: 60, widths: [2, 1, 1] }, { paper: 'a4', landscape: false, color: '#123456' });
    expect(pages.length).toBeGreaterThan(1);
    pages.forEach((p) => { inside(p); expect(T(p).filter((t) => t.s === 'A')).toHaveLength(1); });
    const first = R(pages[0]).filter((r) => r.h === 9 && r.fill === undefined);
    expect((first.length / 3) * 9 + 31 + 9).toBeLessThanOrEqual(297); // rows per page × row height, plus title and header
    expect(R(pages[0]).find((r) => r.fill === '#123456')!.w).toBeCloseTo(186, 6);
    const wide = R(pages[0]).filter((r) => r.h === 9 && r.y === first[0].y);
    expect(wide.map((r) => r.w)).toEqual([93, 46.5, 46.5]);
    expect(() => tablePages({ title: 'T', head: [], rows: 1 }, { paper: 'a4', landscape: false, color: '#000' })).toThrow(/at least one column/);
    expect(() => tablePages({ title: 'T', head: ['A'], rows: [] }, { paper: 'a4', landscape: false, color: '#000' })).toThrow(/at least one row/);
  });
  it('builds every form from names and stays on the page', () => {
    for (const kind of ['attendance', 'gradebook', 'chores', 'habits', 'todo', 'meals', 'reading', 'homework', 'signin', 'budget', 'rubric', 'schedule', 'weekly'] as const) {
      const spec = formSpec(kind, ['Ann Lee', 'Bo Chen']);
      const pages = tablePages(spec, { paper: 'a4', landscape: kind === 'attendance' || kind === 'habits' || kind === 'gradebook', color: '#2563eb' });
      expect(pages.length, kind).toBeGreaterThanOrEqual(1);
      pages.forEach(inside);
      const rows = typeof spec.rows === 'number' ? spec.rows : spec.rows;
      if (Array.isArray(rows)) rows.forEach((r) => expect(r.length, kind).toBe(spec.head.length));
    }
    const att = formSpec('attendance', ['Ann', 'Bo'], { weeks: 2 });
    expect(att.head).toHaveLength(11);
    expect((att.rows as string[][])[0][0]).toBe('Ann');
    expect(formSpec('attendance', [])).toMatchObject({ rows: expect.any(Array) });
    expect((formSpec('attendance', []).rows as string[][]).length).toBe(28);
    expect(formSpec('gradebook', [], { cols: 6 }).head).toHaveLength(9);
    expect(() => formSpec('attendance', [], { weeks: 20 })).toThrow(/1–8/);
    expect(() => formSpec('gradebook', [], { cols: 0 })).toThrow(/1–20/);
  });
  it('draws the organisers', () => {
    const base = { paper: 'a4', color: '#2563eb' };
    [rewardChart({ ...base, name: 'Sam', goal: 'Movie night', stars: 20 }), vennPage({ ...base, sets: 3, labels: ['A', 'B', 'C'] }), vennPage({ ...base, sets: 2, labels: [] }), mindMapPage({ ...base, centre: 'Volcanoes', branches: 6 }), storyboardPage({ ...base, panels: 6 }), organiserPage({ ...base, kind: 'kwl', labels: [] }), organiserPage({ ...base, kind: 'frayer', labels: ['Def', 'Char', 'Ex', 'Non', 'Word'] }), organiserPage({ ...base, kind: 'cause', labels: [] }), lessonPlanPage(base)].forEach(inside);
    expect(prims(rewardChart({ ...base, name: 'Sam', goal: 'x', stars: 20 }), 'circle')).toHaveLength(20);
    expect(prims(storyboardPage({ ...base, panels: 6 }), 'rect')).toHaveLength(6);
    expect(prims(vennPage({ ...base, sets: 3, labels: [] }), 'circle')).toHaveLength(3);
    expect(T(organiserPage({ ...base, kind: 'kwl', labels: [] })).map((t) => t.s)).toContain('What I Learned');
    expect(() => rewardChart({ ...base, name: '', goal: '', stars: 2 })).toThrow(/5–50/);
    expect(() => mindMapPage({ ...base, centre: '', branches: 1 })).toThrow(/3–10/);
    expect(() => storyboardPage({ ...base, panels: 1 })).toThrow(/2–12/);
  });
});
const prims = (p: Page, t: string) => p.prims.filter((q) => q.t === t);
describe('maths printables', () => {
  it('hundreds chart is numbered in rows of ten and shades multiples', () => {
    const p = hundredsChart({ paper: 'a4', from: 1, to: 100, highlight: 7, blank: false, color: '#000' });
    expect(T(p).filter((t) => /^\d+$/.test(t.s)).map((t) => +t.s)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    expect(R(p).filter((r) => r.fill === '#fde68a')).toHaveLength(14);
    const cells = R(p).filter((r) => r.stroke === '#555');
    expect(cells).toHaveLength(100);
    expect(cells[10].x).toBe(cells[0].x);
    expect(cells[10].y).toBeCloseTo(cells[0].y + cells[0].h, 6);
    expect(hundredsChart({ paper: 'a4', from: 0, to: 99, highlight: 0, blank: true, color: '#000' }).prims.filter((q) => q.t === 'text' && /^\d+$/.test(q.s))).toHaveLength(0);
    expect(T(hundredsChart({ paper: 'a4', from: 1, to: 120, highlight: 0, blank: false, color: '#000' }))).toHaveLength(120 + 1);
    expect(() => hundredsChart({ paper: 'a4', from: 1, to: 500, highlight: 0, blank: false, color: '#000' })).toThrow(/between 10 and 200/);
  });
  it('times chart holds the products', () => {
    const p = timesChart({ paper: 'a4', max: 12, filled: true, color: '#000' });
    const nums = T(p).filter((t) => /^\d+$/.test(t.s)).map((t) => +t.s);
    expect(nums).toHaveLength(12 + 12 + 144);
    expect(nums.slice(25, 38)).toEqual([2, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24]); // row header 2, then 2 × 1 … 2 × 12
    expect(nums[nums.length - 1]).toBe(144);
    expect(T(timesChart({ paper: 'a4', max: 12, filled: false, color: '#000' })).filter((t) => /^\d+$/.test(t.s))).toHaveLength(24);
    expect(() => timesChart({ paper: 'a4', max: 30, filled: true, color: '#000' })).toThrow(/5 × 5 to 20 × 20/);
  });
  it('number lines are evenly spaced, with decimals and blanks', () => {
    const n = numberLinePositions(0, 1, 0.25, 200);
    expect(n.ticks.map((t) => t.label)).toEqual(['0.00', '0.25', '0.50', '0.75', '1.00']);
    expect(n.ticks.map((t) => t.x)).toEqual([0, 50, 100, 150, 200]);
    const b = numberLinePositions(0, 20, 2, 200, 3, 4);
    expect(b.ticks.filter((t) => t.label === '')).toHaveLength(4);
    expect(b.ticks[0].label).toBe('0');
    expect(b.ticks[10].label).toBe('20');
    expect(numberLinePositions(-5, 5, 5, 100).ticks.map((t) => t.label)).toEqual(['-5', '0', '5']);
    expect(() => numberLinePositions(5, 0, 1, 100)).toThrow(/larger than the start/);
    expect(() => numberLinePositions(0, 1000, 1, 100)).toThrow(/100 steps/);
    inside(numberLinePage({ paper: 'a4', min: 0, max: 10, step: 1, lines: 4, blanks: 2, seed: 1, color: '#000' }));
  });
  it('clock hands point the right way', () => {
    expect(handAngles(3, 0)).toEqual({ hour: 90, minute: 0 });
    expect(handAngles(12, 30)).toEqual({ hour: 15, minute: 180 });
    expect(handAngles(9, 15)).toEqual({ hour: 277.5, minute: 90 });
    const pr = clockPrims(100, 100, 50, 3, 0).filter((q) => q.t === 'line' && q.w >= 0.8) as Extract<Prim, { t: 'line' }>[];
    const hand = pr.find((q) => q.w === 1.4)!;
    expect(hand.x2).toBeCloseTo(125, 6);
    expect(hand.y2).toBeCloseTo(100, 6);
    const minute = pr.find((q) => q.w === 0.8)!;
    expect(minute.x2).toBeCloseTo(100, 6);
    expect(minute.y2).toBeCloseTo(100 - 39, 6);
    expect(clockPrims(0, 0, 10, null, null).filter((q) => q.t === 'text')).toHaveLength(12);
    const a = clockSheet({ paper: 'a4', count: 6, mode: 'read', seed: 5, step: 5, color: '#000' }), k = clockSheet({ paper: 'a4', count: 6, mode: 'read', seed: 5, step: 5, color: '#000', key: true });
    expect(a.times).toEqual(k.times);
    a.times.forEach(([h, m]) => { expect(h).toBeGreaterThanOrEqual(1); expect(h).toBeLessThanOrEqual(12); expect(m % 5).toBe(0); });
    expect(T(k.page).filter((t) => /^\d+:\d\d$/.test(t.s)).map((t) => t.s)).toEqual(k.times.map(([h, m]) => `${h}:${String(m).padStart(2, '0')}`));
    expect(() => clockSheet({ paper: 'a4', count: 0, mode: 'blank', seed: 1, step: 5, color: '#000' })).toThrow(/1–12/);
  });
  it('coordinate plane, fraction strips and ten frames', () => {
    const p = coordinatePlane({ paper: 'a4', range: 10, quadrants: 4, labels: true, color: '#000' });
    expect(p.prims.filter((q) => q.t === 'line' && q.w === 0.8)).toHaveLength(2);
    expect(p.prims.filter((q) => q.t === 'line' && q.w === 0.2)).toHaveLength(40);
    expect(coordinatePlane({ paper: 'a4', range: 10, quadrants: 1, labels: false, color: '#000' }).prims.filter((q) => q.t === 'line' && q.w === 0.2)).toHaveLength(20);
    expect(() => coordinatePlane({ paper: 'a4', range: 2, quadrants: 4, labels: true, color: '#000' })).toThrow(/5 to 20/);
    const f = fractionStrips({ paper: 'a4', rows: [1, 2, 3, 4], color: '#000', labels: true });
    expect(prims(f, 'rect')).toHaveLength(10);
    const widths = R(f).map((r) => r.w);
    expect(widths[0]).toBeCloseTo(widths[1] * 2, 6);
    expect(widths[1] + widths[2]).toBeCloseTo(widths[0], 6);
    expect(() => fractionStrips({ paper: 'a4', rows: [0], color: '#000', labels: true })).toThrow(/1 to 24/);
    const t = tenFrames({ paper: 'a4', count: 5, seed: 3, fill: 'random', color: '#c00' });
    expect(t.values).toHaveLength(5);
    expect(prims(t.page, 'circle')).toHaveLength(t.values.reduce((a, b) => a + b, 0));
    expect(prims(tenFrames({ paper: 'a4', count: 5, seed: 3, fill: 'blank', color: '#c00' }).page, 'circle')).toHaveLength(0);
    expect(() => tenFrames({ paper: 'a4', count: 20, seed: 1, fill: 'blank', color: '#000' })).toThrow(/1–12/);
  });
});
