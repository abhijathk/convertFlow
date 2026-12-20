// Sweeps every converter the UnitsFlow app lists: each unit must convert to every other unit, round-trip, and give known answers.
import { describe, it, expect } from 'vitest';
import { UNIT_PARTS } from '../lib/toolkit/defs/units';
import { sizeTools } from '../lib/toolkit/defs/everyday';
import { convert } from '../lib/toolkit/units-core';
import { defaultOpts, runTool } from '../lib/toolkit/run';

const QTYS = Object.values(UNIT_PARTS).flatMap(p => p.flatMap(g => g[1]));

describe('UnitsFlow converters', () => {
  it('lists every converter once', () => {
    const ids = QTYS.map(q => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(80);
  });

  for (const q of QTYS) {
    it(`${q.id}: every unit converts, and converting there and back returns the start`, () => {
      const base = q.units[0][0], bad: string[] = [];
      const start = q.id === 'oven-temperature' ? 180 : q.id === 'temperature' ? 25 : 7; // gas marks only span 121–240 °C
      for (const u of q.units) {
        let out: number;
        try { out = convert(q, start, base, u[0]); } catch (e) { bad.push(`${u[0]}: ${(e as Error).message}`); continue; }
        if (!Number.isFinite(out)) { bad.push(`${u[0]}: ${out}`); continue; }
        const back = convert(q, out, u[0], base);
        if (!(Math.abs(back - start) <= Math.abs(start) * 1e-6 + 1e-9)) bad.push(`${u[0]}: ${start} → ${out} → ${back}`);
      }
      expect(bad).toEqual([]);
    });
    it(`${q.id}: default units are real units`, () => {
      const keys = q.units.map(u => u[0]);
      expect(keys).toContain(q.def[0]); expect(keys).toContain(q.def[1]);
      expect(Number.isFinite(convert(q, 1, q.def[0], q.def[1]))).toBe(true);
    });
  }

  const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.abs(b) * rel + 1e-12);
  const get = (id: string) => QTYS.find(q => q.id === id)!;
  it('known answers', () => {
    close(convert(get('length'), 1, 'km', 'mi'), 0.621371192);
    close(convert(get('length'), 250, 'km', 'mi'), 155.3427981, 1e-8);
    close(convert(get('length'), 1, 'in', 'cm'), 2.54);
    close(convert(get('mass'), 1, 'kg', 'lb'), 2.2046226218);
    close(convert(get('temperature'), 100, 'C', 'F'), 212);
    close(convert(get('temperature'), 0, 'C', 'K'), 273.15);
    close(convert(get('temperature'), -40, 'C', 'F'), -40);
    close(convert(get('volume'), 1, 'gal', 'L'), 3.785411784);
    close(convert(get('area'), 1, 'ac', 'ha'), 0.40468564224);
    close(convert(get('time'), 1, 'h', 's'), 3600);
  });
});

describe('Clothing, shoe, ring & paper sizes', () => {
  it('every mode runs with its default values and returns rows', async () => {
    for (const m of sizeTools.modes ?? []) {
      const r = await runTool(sizeTools, '', { ...defaultOpts(sizeTools), mode: m.value });
      expect(r.calc?.tables?.[0]?.rows.length ?? 0, m.value).toBeGreaterThan(0);
    }
  });
  it('paper A4 is 210 × 297 mm', async () => {
    const r = await runTool(sizeTools, '', { ...defaultOpts(sizeTools), mode: 'paper', 'paper.size': 'A4' });
    expect(JSON.stringify(r.calc)).toContain('210 × 297 mm');
  });
});
