import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '../lib/toolkit/chem-data';
import { groups, kelvin, massNumber, modes, particles, phaseAt, position, quantity, searchElement, temperature } from '../lib/toolkit/periodic';
import details from '../lib/toolkit/elements-detail.json';

describe('Periodic Table learning tools', () => {
  it('keeps 118 unique positions across the worksheet and main grid', () => {
    const keys = ELEMENTS.map(e => JSON.stringify(position(e)));
    expect(new Set(keys).size).toBe(118);
    expect(groups.flatMap(([,rows])=>rows.map(r=>r[0]))).toEqual(modes.map(m=>m[0]));
  });
  it('matches aliases and element numbers', () => {
    for(const [z,s] of [[13,'Aluminum'],[16,'sulphur'],[55,'Cesium'],[74,'wolfram'],[26,'Fe'],[118,'118']] as const)
      expect(searchElement(ELEMENTS[z-1],s)).toBe(true);
  });
  it('converts temperature without changing physical state', () => {
    for(const unit of ['K','°C','°F'] as const)
      expect(kelvin(temperature(298.15,unit),unit)).toBeCloseTo(298.15,7);
    expect(kelvin(32,'°F')).toBeCloseTo(273.15);
    expect(phaseAt(2,.5,.95,4.22)).toBe('liquid');
    expect(phaseAt(33,900,1090,887)).toBe('gas');
    expect(phaseAt(6,3800,3825,3825)).toBe('solid');
    expect(phaseAt(80,298,234,630)).toBe('liquid');
    expect(phaseAt(110,298)).toBe('unknown');
  });
  it('distinguishes missing abundance from scientific notation', () => {
    expect(quantity(details[26].crust)).toBe(56300);
    expect(quantity(details[2].crust)).toBeCloseTo(.008,8);
    expect(quantity('Not Applicable')).toBeUndefined();
  });
  it('counts particles from mass number and charge', () => {
    expect(particles(26,massNumber('⁵⁶Fe'),3)).toEqual({protons:26,neutrons:30,electrons:23});
    expect(particles(17,35,-1)?.electrons).toBe(18);
    expect(particles(1,1,2)).toBeUndefined();
    expect(particles(8,16,1.5)).toBeUndefined();
    for(const [z,d] of Object.entries(details)) {
      for(const n of [...('natural' in d ? d.natural : []),...('longest' in d ? d.longest : [])])
        expect(massNumber(n.iso),n.iso).toBeGreaterThanOrEqual(Number(z));
    }
  });
});
