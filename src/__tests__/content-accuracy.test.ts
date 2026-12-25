// Reference data checked on 25 Dec 2026: element data against the NIST Atomic Spectra Database and the CRC Handbook
// (via the mendeleev data set), compound masses against PubChem, unit factors against the SI definitions, US 2026 tax
// figures against the IRS release, the Australian Medicare levy against the ATO, and connector pins against the
// USB Type-C specification.
import { describe, it, expect } from 'vitest';
import { BY_SYMBOL } from '../lib/toolkit/chem-data';
import { KSP } from '../lib/toolkit/chem-data2';
import D from '../lib/toolkit/elements-detail.json';
import { REFS } from '../lib/toolkit/hw-ref';
import { ANGULAR_VELOCITY } from '../lib/toolkit/units-data';
import { FED } from '../lib/toolkit/finance-core';

const det = D as unknown as Record<string, { mp?: string; bp?: string; ie1?: string }>;
const kelvin = (s?: string) => Number(s?.match(/^([\d.]+) K/)?.[1]);

describe('element data', () => {
  it('first ionisation energies follow NIST', () => {
    expect(BY_SYMBOL.Tc.ie1).toBeCloseTo(7.119, 3); expect(BY_SYMBOL.Ac.ie1).toBeCloseTo(5.38, 2);
    expect(BY_SYMBOL.Es.ie1).toBeCloseTo(6.368, 3); expect(BY_SYMBOL.No.ie1).toBeCloseTo(6.626, 3); expect(BY_SYMBOL.Lr.ie1).toBeCloseTo(4.96, 2);
  });
  it('melting and boiling points match between the table colours and the element details', () => {
    for (const sym of ['Li', 'Al', 'Ni', 'Ga', 'Zr', 'Sb', 'Sm', 'Tb', 'Ho', 'W', 'Re', 'Ir', 'Au', 'Ac']) {
      const e = BY_SYMBOL[sym]; expect(kelvin(det[e.z].bp), sym).toBeCloseTo(e.bp!, 0);
    }
    expect(BY_SYMBOL.Th.mp).toBe(2023); expect(kelvin(det[90].mp)).toBe(2023);
    expect(BY_SYMBOL.W.bp).toBe(5828); expect(BY_SYMBOL.Ga.bp).toBe(2502);
  });
  it('solubility products follow the CRC Handbook where textbooks differ', () => {
    const k = Object.fromEntries(KSP.map(r => [r[0], r[1]]));
    expect(k.CaF2).toBe(3.45e-11); expect(k['Ca3(PO4)2']).toBe(2.07e-33); expect(k.AgCl).toBe(1.8e-10);
  });
});

describe('units, tax and connectors', () => {
  it('gradians per second carry their own symbol', () => {
    const g = ANGULAR_VELOCITY.units.find(u => u[1] === 'Gradians per second')!;
    expect(g[0]).toBe('gon/s'); expect(g[2]).toBeCloseTo(Math.PI / 200, 12);
    expect(ANGULAR_VELOCITY.units.filter(u => u[0] === '°/s')).toHaveLength(0);
  });
  it('2026 US federal figures match the IRS release', () => {
    expect(FED.single.std).toBe(16100); expect(FED.joint.std).toBe(32200);
    expect(FED.single.brackets.map(b => b[0]).slice(0, 6)).toEqual([12400, 50400, 105700, 201775, 256225, 640600]);
    expect(FED.joint.brackets.map(b => b[0]).slice(0, 6)).toEqual([24800, 100800, 211400, 403550, 512450, 768700]);
  });
  it('USB-C SuperSpeed pairs are paired the right way', () => {
    const t = REFS.find(r => r.id === 'usbc')!, sig = (p: string) => t.rows.find(r => r[0] === p)![1];
    expect(sig('A2 / B11')).toBe('TX1+ / RX1+'); expect(sig('A3 / B10')).toBe('TX1− / RX1−');
    expect(sig('A10 / B3')).toBe('RX2− / TX2−'); expect(sig('A11 / B2')).toBe('RX2+ / TX2+');
  });
});
