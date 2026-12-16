import { describe, expect, it } from 'vitest';
import { beam, cleanDna, elongation, findOrfs, gcContent, gears, hardyWeinberg, lighting, meltingTemp, moonInfo, nextPhase, parseGenotype, pipe, psychro, punnett, reverseComplement, satPressure, solar, sunDay, threeLetter, transcribe, translate, vo2 } from '../lib/toolkit/more-science';

const utc = (s: string) => Date.parse(s + 'Z');
const mins = (a: number, b: number) => Math.abs(a - b) / 60000;
describe('sun', () => {
  it('declination and equation of time match known values', () => {
    expect(solar(utc('2023-06-21T12:00:00')).decl).toBeCloseTo(23.43, 1);
    expect(solar(utc('2023-12-21T12:00:00')).decl).toBeCloseTo(-23.43, 1);
    expect(Math.abs(solar(utc('2023-03-20T12:00:00')).decl)).toBeLessThan(0.3);
    expect(solar(utc('2023-11-03T12:00:00')).eqTime).toBeCloseTo(16.4, 0);
    expect(solar(utc('2023-02-11T12:00:00')).eqTime).toBeCloseTo(-14.2, 0);
  });
  it('sunrise and sunset in London at the June solstice', () => {
    const d = sunDay(utc('2023-06-21T00:00:00'), 51.5074, -0.1278);
    expect(mins(d.main.rise!, utc('2023-06-21T03:43:00'))).toBeLessThan(3);
    expect(mins(d.main.set!, utc('2023-06-21T20:21:00'))).toBeLessThan(3);
    expect(d.lengthMin / 60).toBeCloseTo(16.63, 1);
  });
  it('sunrise and sunset in New York in December', () => {
    const d = sunDay(utc('2023-12-21T00:00:00'), 40.7128, -74.006);
    expect(mins(d.main.rise!, utc('2023-12-21T12:16:00'))).toBeLessThan(3);
    expect(mins(d.main.set!, utc('2023-12-21T21:32:00'))).toBeLessThan(3);
    expect(d.golden.rise!).toBeGreaterThan(d.main.rise!);
    expect(d.civil.rise!).toBeLessThan(d.main.rise!);
    expect(d.astro.rise!).toBeLessThan(d.nautical.rise!);
  });
  it('handles polar day and night, and the equator at an equinox', () => {
    expect(sunDay(utc('2023-06-21T00:00:00'), 78.22, 15.65).main.state).toBe('always-up');
    expect(sunDay(utc('2023-12-21T00:00:00'), 78.22, 15.65).main.state).toBe('always-down');
    expect(sunDay(utc('2023-03-20T00:00:00'), 0, 0).lengthMin / 60).toBeCloseTo(12.1, 1);
    expect(() => sunDay(0, 91, 0)).toThrow(/Latitude/);
  });
});
describe('moon', () => {
  it('finds new, quarter and full moons within a few tens of minutes', () => {
    expect(mins(nextPhase(utc('2000-01-01T00:00:00'), 0), utc('2000-01-06T18:14:00'))).toBeLessThan(30);
    expect(mins(nextPhase(utc('2000-01-10T00:00:00'), 180), utc('2000-01-21T04:40:00'))).toBeLessThan(30);
    expect(mins(nextPhase(utc('2024-01-01T00:00:00'), 0), utc('2024-01-11T11:57:00'))).toBeLessThan(30);
    expect(mins(nextPhase(utc('2024-01-12T00:00:00'), 180), utc('2024-01-25T17:54:00'))).toBeLessThan(30);
    expect(mins(nextPhase(utc('2024-01-12T00:00:00'), 90), utc('2024-01-18T03:53:00'))).toBeLessThan(30);
    expect(mins(nextPhase(utc('2024-01-12T00:00:00'), 270), utc('2024-02-02T23:18:00'))).toBeLessThan(30);
  });
  it('reports illumination and the phase name', () => {
    const full = moonInfo(utc('2024-01-25T17:54:00'));
    expect(full.illumination).toBeGreaterThan(0.99);
    expect(full.name).toBe('Full moon');
    expect(moonInfo(utc('2024-01-11T11:57:00')).illumination).toBeLessThan(0.01);
    expect(moonInfo(utc('2024-01-18T03:53:00')).name).toBe('First quarter');
    expect(moonInfo(utc('2024-01-15T12:00:00')).name).toBe('Waxing crescent');
    expect(elongation(utc('2024-01-25T17:54:00'))).toBeCloseTo(180, 0);
    for (let d = 0; d < 30; d++) { const t = utc('2024-03-01T00:00:00') + d * 86400000, n = nextPhase(t, 0); expect(n).toBeGreaterThan(t); }
  });
});
describe('genetics', () => {
  it('translates DNA with the standard code', () => {
    expect(translate('ATGGCCATTGTAATGGGCCGC')).toBe('MAIVMGR');
    expect(translate('ATGAAATAGGGG', 0, true)).toBe('MK');
    expect(translate('ATGAAATAGGGG')).toBe('MK*G');
    expect(translate('AATGAAA', 1)).toBe('MK');
    expect(translate('ATGNNN')).toBe('MX');
    expect(transcribe('ATGC')).toBe('AUGC');
    expect(reverseComplement('ATGC')).toBe('GCAT');
    expect(threeLetter('MK*')).toBe('Met-Lys-Stop');
    expect(gcContent('ATGC')).toBe(50);
  });
  it('cleans sequences and explains bad ones', () => {
    expect(cleanDna('>seq1\natg cgt 12\nTAA')).toBe('ATGCGTTAA');
    expect(cleanDna('AUGC', true)).toBe('ATGC');
    expect(() => cleanDna('ATGX')).toThrow(/“X” is not a DNA\/RNA base/);
    expect(() => cleanDna('ATU')).toThrow(/mixes T and U/);
    expect(() => cleanDna('  ')).toThrow(/Paste a DNA/);
  });
  it('estimates melting temperature and finds reading frames', () => {
    expect(meltingTemp('ATGC')).toMatchObject({ tm: 12 });
    expect(meltingTemp('ATGCATGCATGCATGCATGC').tm).toBeCloseTo(64.9 + (41 * (10 - 16.4)) / 20, 10);
    const orfs = findOrfs('CCATGAAAGGGTTTCCCAAATAGCC', 3);
    expect(orfs[0].protein).toBe('MKGFPK');
    expect(orfs[0]).toMatchObject({ frame: 3, start: 3, end: 23 });
  });
  it('builds Punnett squares with the right ratios', () => {
    const m = punnett('Aa', 'Aa');
    expect(m.genotypes).toEqual([['Aa', 2], ['AA', 1], ['aa', 1]]);
    expect(m.phenotypes).toEqual([['dominant A', 3], ['recessive A', 1]]);
    const d = punnett('AaBb', 'AaBb');
    expect(d.total).toBe(16);
    expect(d.phenotypes.map(([, n]) => n)).toEqual([9, 3, 3, 1]);
    expect(punnett('AA', 'aa').genotypes).toEqual([['Aa', 1]]);
    expect(() => punnett('Aa', 'Bb')).toThrow(/same letter/);
    expect(() => punnett('Aa', 'AaBb')).toThrow(/same number of genes/);
    expect(() => parseGenotype('A')).toThrow(/two letters/);
    const h = hardyWeinberg('q2', 0.04);
    expect(h.q).toBeCloseTo(0.2, 12);
    expect(h.Aa).toBeCloseTo(0.32, 12);
    expect(() => hardyWeinberg('q', 1.5)).toThrow(/between 0 and 1/);
  });
});
describe('fitness', () => {
  const base = { distance: 2400, time: 12, weight: 160, age: 30, male: true, hr: 140, hrMax: 190, hrRest: 60 };
  it('uses the published formulas', () => {
    expect(vo2('cooper', base).vo2).toBeCloseTo((2400 - 504.9) / 44.73, 10);
    expect(vo2('run15', { ...base, time: 12 }).vo2).toBeCloseTo(483 / 12 + 3.5, 10);
    expect(vo2('hr', base).vo2).toBeCloseTo((15.3 * 190) / 60, 10);
    expect(vo2('rockport', { ...base, time: 15 }).vo2).toBeCloseTo(132.853 - 0.0769 * 160 - 0.3877 * 30 + 6.315 - 3.2649 * 15 - 0.1565 * 140, 10);
    expect(() => vo2('cooper', { ...base, distance: 0 })).toThrow(/distance/);
  });
});
describe('engineering', () => {
  it('beams match the standard formulas', () => {
    const b = beam('simple', 'center', 4, 10000, 200, 8000, 0, 600);
    expect(b.maxMoment).toBe(10000);
    expect(b.maxDeflection).toBeCloseTo((10000 * 64) / (48 * 200e9 * 8000e-8), 10);
    expect(b.stress).toBeCloseTo(10000 / 600e-6 / 1e6, 8);
    expect(beam('simple', 'uniform', 5, 2000, 200, 8000, 0, 0).maxMoment).toBe(6250);
    expect(beam('simple', 'uniform', 5, 2000, 200, 8000, 0, 0).maxDeflection).toBeCloseTo((5 * 2000 * 625) / (384 * 200e9 * 8000e-8), 10);
    expect(beam('cantilever', 'end', 2, 1000, 200, 8000, 0, 0).maxMoment).toBe(2000);
    expect(beam('cantilever', 'uniform', 2, 1000, 200, 8000, 0, 0).maxDeflection).toBeCloseTo((1000 * 16) / (8 * 200e9 * 8000e-8), 10);
    const off = beam('simple', 'point', 6, 9000, 0, 0, 2, 0);
    expect(off.maxMoment).toBe(12000);
    expect(off.reactions).toBe('left 6000.00 N, right 3000.00 N');
    expect(() => beam('simple', 'point', 6, 9000, 0, 0, 7, 0)).toThrow(/between 0 and the span/);
    expect(() => beam('simple', 'center', 0, 1, 1, 1, 0, 0)).toThrow(/span/);
  });
  it('pipes follow Darcy–Weisbach', () => {
    const p = pipe(10, 50, 100, 0.045, 998, 1.002, 0, 70);
    expect(p.velocity).toBeCloseTo(0.01 / (Math.PI * 0.025 ** 2), 8);
    expect(p.regime).toBe('turbulent');
    expect(p.friction).toBeGreaterThan(0.02);
    expect(p.friction).toBeLessThan(0.03);
    expect(p.headLoss).toBeCloseTo(p.friction * (100 / 0.05) * p.velocity ** 2 / (2 * 9.80665), 10);
    expect(p.shaftKw).toBeCloseTo(p.hydraulicKw / 0.7, 10);
    const lam = pipe(0.05, 20, 10, 0.01, 1000, 100, 0, 0);
    expect(lam.regime).toBe('laminar');
    expect(lam.friction).toBeCloseTo(64 / lam.reynolds, 12);
    expect(() => pipe(0, 50, 100, 0, 998, 1, 0, 0)).toThrow(/greater than zero/);
  });
  it('gears, lighting', () => {
    const g = gears(20, 60, 1800, 10, 2);
    expect(g).toMatchObject({ ratio: 3, rpmOut: 600, torqueOut: 30, centre: 80, d1: 40, d2: 120 });
    expect(() => gears(3, 60, 1, 1, 1)).toThrow(/at least 6/);
    const l = lighting(20, 500, 3000, 0.6, 0.8);
    expect(l.lumens).toBeCloseTo(20833.333, 2);
    expect(l.fixtures).toBe(7);
    expect(() => lighting(20, 500, 3000, 1.5, 0.8)).toThrow(/between 0 and 1/);
  });
  it('psychrometrics match the ASHRAE chart', () => {
    expect(satPressure(25)).toBeCloseTo(3.17, 2);
    expect(satPressure(0)).toBeCloseTo(0.6112, 3);
    expect(satPressure(-10)).toBeCloseTo(0.2599, 3);
    expect(satPressure(100)).toBeCloseTo(101.42, 1);
    const a = psychro(25, 50, 101.325);
    expect(a.w).toBeCloseTo(0.00988, 5);
    expect(a.h).toBeCloseTo(50.3, 1);
    expect(a.dew).toBeCloseTo(13.86, 1);
    expect(a.wet).toBeCloseTo(18.0, 0);
    expect(a.v).toBeCloseTo(0.858, 3);
    expect(psychro(30, 100, 101.325).dew).toBeCloseTo(30, 3);
    expect(() => psychro(25, 150, 101.325)).toThrow(/0 and 100/);
    expect(() => psychro(25, 50, 5)).toThrow(/kPa/);
  });
});
