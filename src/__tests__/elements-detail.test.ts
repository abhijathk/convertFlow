import { describe, it, expect } from 'vitest';
import D from '../lib/toolkit/elements-detail.json';
import { ELEMENTS } from '../lib/toolkit/chem-data';
const data = D as Record<string, Record<string, unknown> & { natural?: { iso: string; abundance?: string }[]; longest?: { halfLife: string }[] }>;
const num = (s: unknown) => Number(String(s).match(/-?\d+(\.\d+)?/)?.[0]);

describe('periodic table detail data (PubChem: DOE JLab/LANL, NIST, IUPAC, IAEA)', () => {
  it('covers all 118 elements with core fields', () => {
    expect(Object.keys(data)).toHaveLength(118);
    for (const e of ELEMENTS) { const d = data[e.z]; expect(d.config, e.sym).toBeTruthy(); expect(d.density, e.sym).toBeTruthy(); expect(d.uses, e.sym).toBeTruthy(); expect(d.history, e.sym).toBeTruthy(); }
  });
  it('uses g/cm³ for gas densities (LANL lists these in g/L)', () => {
    for (const [z, v] of [[1, 0.00008988], [7, 0.0012506], [8, 0.001429], [17, 0.003214], [86, 0.00973]] as const) expect(num(data[z].density), String(z)).toBeCloseTo(v, 6);
    for (const [z, v] of [[26, 7.874], [79, 19.3], [92, 18.95]] as const) expect(num(data[z].density)).toBeCloseTo(v, 1);
  });
  it('known reference values: configurations with exceptions, ionisation energies, melting points', () => {
    expect(data[24].configShort).toBe('[Ar]3d⁵ 4s¹'); expect(data[29].configShort).toBe('[Ar]3d¹⁰ 4s¹'); expect(data[79].configShort).toBe('[Xe]4f¹⁴ 5d¹⁰ 6s¹');
    expect(num(data[1].ie1)).toBeCloseTo(13.598434, 5); expect(num(data[8].ie1)).toBeCloseTo(13.618055, 5); expect(num(data[26].ie1)).toBeCloseTo(7.9024681, 6);
    expect(num(data[79].mp)).toBeCloseTo(1337.33, 2); expect(num(data[80].mp)).toBeCloseTo(234.32, 0); expect(num(data[89].mp)).toBeCloseTo(1324, 0);
    expect(String(data[2].mp)).toMatch(/pressure/);
  });
  it('natural isotope abundances sum to ~1 and radioactive elements have half-lives', () => {
    const frac = (a?: string) => { const s = (a ?? '').replace(/\s/g, ''); const r = s.match(/^\[([\d.]+),([\d.]+)\]$/); return r ? (Number(r[1]) + Number(r[2])) / 2 : num(s); };
    for (const z of [1, 6, 8, 17, 26, 29, 50, 92]) // lead is excluded: IUPAC gives wide natural ranges
      { const n = data[z].natural!; const sum = n.reduce((a, i) => a + frac(i.abundance), 0); expect(Math.abs(sum - 1), String(z)).toBeLessThan(0.01); }
    for (const z of [43, 61, 84, 86, 94, 118]) { expect(data[z].natural ?? []).toHaveLength(0); expect(data[z].longest?.[0]?.halfLife).not.toBe('stable'); }
    expect(data[92].longest![0].halfLife).toMatch(/4\.46\d? Gy/);
  });
});
