import { describe, it, expect } from 'vitest';
import { proNumber, proValue, sciText, plusMinus, uncertaintyOf, casValid, toleranceRange, abundancePct } from '../lib/pro/format';
import { atomicWeight, molarMassU, withU } from '../lib/pro/molar';
import CAS from '../lib/pro/cas.json';
import W from '../lib/pro/atomic-weights.json';

const s = (sig: '3' | '4' | '6' | '8' | 'auto', sci = false) => ({ sig, sci });

describe('significant figures', () => {
  it('rounds half away from zero at the shown digit, keeping trailing zeros', () => {
    expect(proNumber(2880.95, s('4'))).toBe('2,881');
    expect(proNumber(2880.95, s('3'))).toBe('2,880');
    expect(proNumber(9.995, s('3'))).toBe('10.0');
    expect(proNumber(0.5, s('3'))).toBe('0.500');
    expect(proNumber(1, s('4'))).toBe('1.000');
    expect(proNumber(123456, s('3'))).toBe('123,000');
    expect(proNumber(0.000123456, s('3'))).toBe('0.000123');
  });
  it('handles zero and negatives', () => {
    expect(proNumber(0, s('3'))).toBe('0.00');
    expect(proNumber(-2.71828, s('4'))).toBe('-2.718');
    expect(proNumber(-0.0049999, s('3'))).toBe('-0.00500');
  });
  it('Auto leaves the number alone', () => {
    expect(proNumber(2880.95, s('auto'))).toBe('2,880.95');
  });
});

describe('scientific notation', () => {
  it('switches only for very large or very small values', () => {
    expect(proNumber(6.02214076e23, s('4', true))).toBe('6.022 × 10²³');
    expect(proNumber(1.602176634e-19, s('3', true))).toBe('1.60 × 10⁻¹⁹');
    expect(proNumber(0.000123456, s('3', true))).toBe('1.23 × 10⁻⁴');
    expect(proNumber(1234567, s('auto', true))).toBe('1.235 × 10⁶');
    expect(proNumber(999999, s('3', true))).toBe('1,000,000');
    expect(proNumber(0.001, s('3', true))).toBe('0.00100');
    expect(proNumber(-4.5e-7, s('2' as never, true))).toMatch(/^-4\.5/);
    expect(proNumber(0, s('3', true))).toBe('0.00');
  });
  it('keeps the requested digits in the mantissa', () => { expect(sciText(9.9996e8, 4)).toBe('1.000 × 10⁹'); });
});

describe('reformatting a shown value', () => {
  it('keeps currency signs and units', () => {
    expect(proValue('$2,880.95', s('4'))).toBe('$2,881');
    expect(proValue('17.2 mm', s('2' as never))).toBe('17 mm');
    expect(proValue('A$1,968.90', s('3'))).toBe('A$1,970');
    expect(proValue('6.022e23 mol⁻¹', s('3', true))).toBe('6.02 × 10²³ mol⁻¹');
  });
  it('leaves values it cannot reshape safely', () => {
    for (const v of ['12:30', '3 years 4 months', '2026-12-25', '1.234,56 €', '1 – 2 V', '25/12/2026', 'N½', '—', '6.02 × 10²³'])
      expect(proValue(v, s('3', true))).toBe(v);
  });
  it('changes nothing with Auto and no scientific notation', () => {
    expect(proValue('$2,880.95', s('auto'))).toBe('$2,880.95');
  });
});

describe('uncertainty', () => {
  it('reads IUPAC parenthesis notation, with and without spaces', () => {
    expect(plusMinus('69.723(1)')).toBe('69.723 ± 0.001');
    expect(plusMinus('238.028 91(3)')).toBe('238.02891 ± 0.00003');
    expect(plusMinus('62.929 597(3)')).toBe('62.929597 ± 0.000003');
    expect(plusMinus('0.6915(15)')).toBe('0.6915 ± 0.0015');
    expect(plusMinus('[1.007 84, 1.008 11]')).toBe('1.00784 to 1.00811');
    expect(plusMinus('[98]')).toBe('[98]');
    expect(uncertaintyOf('55.845(2)')).toBeCloseTo(0.002, 12);
    expect(uncertaintyOf('12')).toBe(0);
  });
  it('gives atomic weights as IUPAC states them, intervals as midpoints', () => {
    const fe = atomicWeight('Fe')!; expect(fe.value).toBe(55.845); expect(fe.half).toBeCloseTo(0.002, 12); expect(fe.u).toBeCloseTo(0.002 / Math.sqrt(3), 12);
    const h = atomicWeight('H')!; expect(h.kind).toBe('interval'); expect(h.value).toBeCloseTo(1.007975, 9); expect(h.half).toBeCloseTo(0.000135, 9);
    expect(atomicWeight('Tc')!.kind).toBe('mass-number');
    expect(Object.keys(W)).toHaveLength(118);
  });
  it('combines uncertainties in quadrature (GUM) with the atom counts', () => {
    // NaCl: Na 22.989 769 28(2), Cl [35.446, 35.457]
    const m = molarMassU([['Na', 1], ['Cl', 1]]);
    const uNa = 2e-8 / Math.sqrt(3), uCl = 0.0055 / Math.sqrt(3);
    expect(m.M).toBeCloseTo(22.98976928 + 35.4515, 8); expect(m.u).toBeCloseTo(Math.hypot(uNa, uCl), 10);
    // H2O: two H atoms count twice (fully correlated within one element)
    const w = molarMassU([['H', 2], ['O', 1]]); expect(w.u).toBeCloseTo(Math.hypot(2 * 0.000135 / Math.sqrt(3), 0.00037 / Math.sqrt(3)), 10);
    expect(molarMassU([['Tc', 1], ['O', 4]]).noStandard).toEqual(['Tc']);
  });
  it('shows the uncertainty to two significant figures and the value to match', () => {
    expect(withU(58.44126, 0.0031754)).toBe('58.4413 ± 0.0032');
    expect(withU(18.01529, 0.0002484)).toBe('18.01529 ± 0.00025');
    expect(withU(100.5, 1.23)).toBe('100.5 ± 1.2');
    expect(withU(1234, 12.4)).toBe('1234 ± 12');
  });
});

describe('CAS numbers', () => {
  it('checks the check digit', () => {
    expect(casValid('7732-18-5')).toBe(true); expect(casValid('64-17-5')).toBe(true); expect(casValid('7439-89-6')).toBe(true);
    expect(casValid('7732-18-4')).toBe(false); expect(casValid('77321-85')).toBe(false);
  });
  it('every element and compound number in the app is well formed and unique', () => {
    const el = Object.values(CAS.elements), comp = Object.values(CAS.compounds);
    expect(el).toHaveLength(118); for (const c of [...el, ...comp]) expect(casValid(c), c).toBe(true);
    expect(new Set(el).size).toBe(118); expect(new Set(comp).size).toBe(comp.length); expect(comp).toHaveLength(121);
    expect((CAS.elements as Record<string, string>)['6']).toBe('7440-44-0'); expect((CAS.compounds as Record<string, string>)['962']).toBe('7732-18-5');
  });
});

describe('tolerance ranges', () => {
  it('finds the true minimum and maximum over every corner', () => {
    // divider: Vout = 12 × R2 / (R1 + R2), worst case is R1 high with R2 low and the other way round
    const f = (r1: number, r2: number) => (12 * r2) / (r1 + r2);
    const [lo, hi] = toleranceRange(f, [10e3, 4.7e3], [5, 5]);
    expect(lo).toBeCloseTo(f(10.5e3, 4.465e3), 10); expect(hi).toBeCloseTo(f(9.5e3, 4.935e3), 10);
    // RC: τ = R × C with ±5% and ±10%
    const [tl, th] = toleranceRange((r, c) => r * c, [10e3, 100e-9], [5, 10]);
    expect(tl).toBeCloseTo(0.95 * 0.9 * 1e-3, 15); expect(th).toBeCloseTo(1.05 * 1.1 * 1e-3, 15);
    // zero tolerance gives a single value
    expect(toleranceRange((r, c) => r * c, [1, 2], [0, 0])).toEqual([2, 2]);
  });
});

import { SOURCES, sourceFor, CHECKED, checkedText, APP_DATA, APP_EXTRAS } from '../lib/pro/sources';
import { readFileSync } from 'node:fs';
describe('sources and check dates', () => {
  const meta = readFileSync('src/lib/toolkit/meta.generated.ts', 'utf8');
  for (const cat of ['units', 'business', 'chemistry', 'hardware']) {
    it(`every ${cat}Flow tool names its source`, () => {
      const ids = [...meta.matchAll(new RegExp(`\\{"id":"([^"]+)"[^}]*?"category":"${cat}"`, 'g'))].map(m => m[1]);
      expect(ids.length).toBeGreaterThan(5);
      for (const id of ids) { expect(SOURCES[id], id).toBeTruthy(); expect(sourceFor(id).length, id).toBeGreaterThan(8); }
      expect(APP_DATA[cat as 'units']?.length).toBeGreaterThan(0); expect(APP_EXTRAS[cat as 'units']?.length).toBeGreaterThan(0);
    });
  }
  it('screen-specific sources win, with the tool line as the fallback', () => {
    expect(sourceFor('tax-calculators', 'income', 'US')).toMatch(/2026-35/); expect(sourceFor('tax-calculators', 'nope')).toMatch(/IRS/);
    expect(sourceFor('unknown-tool')).toMatch(/formula/i);
  });
  it('the check date is a real date, not in the future', () => {
    expect(CHECKED).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(Number.isNaN(Date.parse(CHECKED))).toBe(false);
    expect(Date.parse(CHECKED)).toBeLessThanOrEqual(Date.now()); expect(checkedText()).toBe('25 Dec 2026');
  });
});

import DETAIL from '../lib/toolkit/elements-detail.json';
describe('element masses', () => {
  it('elements without a standard atomic weight show a mass number, never a raw label', () => {
    const d = DETAIL as Record<string, { weight: string }>;
    for (let z = 1; z <= 118; z++) expect(d[z].weight, String(z)).not.toMatch(/Relative|Mass:/);
    expect(d['95'].weight).toBe('[243]'); expect(d['118'].weight).toBe('[294]'); expect(d['43'].weight).toBe('[98]');
  });
});

describe('more Professional details', () => {
  it('isotope abundances read as percentages with matching precision', () => {
    expect(abundancePct('0.6915(15)')).toBe('69.15 ± 0.15%'); expect(abundancePct('[0.999 72, 0.999 99]')).toBe('99.972 to 99.999%');
    expect(abundancePct('1')).toBe('100%'); expect(abundancePct('0.000 115(70)')).toBe('0.0115 ± 0.0070%');
  });
  it('tax sources follow the country picked', () => {
    expect(sourceFor('tax-calculators', 'income', 'US')).toMatch(/IRS Rev\. Proc\. 2024-40/); expect(sourceFor('tax-calculators', 'income', 'US')).not.toMatch(/ATO|HMRC/);
    expect(sourceFor('tax-calculators', 'income', 'AU')).toMatch(/^ATO/); expect(sourceFor('tax-calculators', 'income', 'GB')).toMatch(/^HMRC/);
    expect(sourceFor('tax-calculators', 'income', 'IN')).toMatch(/FY 2026–27/); expect(sourceFor('tax-calculators', 'income', 'DE')).toBe('The tax bands you enter');
    expect(sourceFor('tax-calculators', 'estate', 'AU')).toMatch(/estate/);
  });
});

import { hazardOf, hazardHead, hazardSource, statement, casOf, casCheck } from '../lib/pro/ghs';
describe('hazard labels and CAS checks (PubChem: EU CLP Annex VI and ECHA C&L, CAS Common Chemistry)', () => {
  it('uses the EU harmonised label where there is one', () => {
    const e = hazardOf('compounds', 702)!; // ethanol
    expect(e.k).toBe('h'); expect(hazardHead(e)).toBe('Danger · Flammable'); expect(e.h.map(statement)).toEqual(['H225: Highly Flammable liquid and vapor']);
    expect(hazardSource(e)).toMatch(/^EU harmonised classification \(CLP Annex VI\)\. Via PubChem, 25 Dec 2026$/);
    const m = hazardOf('compounds', 887)!; expect(m.h.map(x => x.slice(0, 4))).toEqual(expect.arrayContaining(['H225', 'H301', 'H311', 'H331', 'H370']));
  });
  it('does not show a pictogram when most companies report a substance as not classified', () => {
    const nacl = hazardOf('compounds', 5234)!; expect(nacl.p).toEqual([]); expect(hazardHead(nacl)).toMatch(/^Not classified by most companies \(1,840 of 2,063 reports\)$/);
    const water = hazardOf('compounds', 962)!; expect(water.p).toEqual([]); expect(hazardHead(water)).toMatch(/^Not classified/);
  });
  it('never takes the label of a product made with the substance, or of another substance', () => {
    const nacl = hazardOf('compounds', 5234)!; expect(nacl.k).toBe('n'); expect(nacl.h.join(' ')).not.toMatch(/H412/);
    const ph = hazardOf('compounds', 1017)!; expect(ph.h.join(' ')).not.toMatch(/H360/); // phthalic acid, not its esters
  });
  it('says when an EU entry covers a form or every strength', () => {
    expect(hazardSource(hazardOf('compounds', 1118)!)).toMatch(/limits depend on concentration/); // sulfuric acid
    expect(hazardSource(hazardOf('elements', 12)!)).toMatch(/for magnesium powder \(pyrophoric\)/);
    expect(statement('H360D ***: May damage the unborn child [Danger Reproductive toxicity]')).toBe('H360D: May damage the unborn child');
  });
  it('checks every CAS number against CAS Common Chemistry or other official sources', () => {
    let ccc = 0; for (let z = 1; z <= 118; z++) { expect(casValid(casOf('elements', z)!), String(z)).toBe(true); if (casCheck('elements', z) === 'CAS Common Chemistry') ccc++; }
    expect(ccc).toBe(118);
    expect(casOf('elements', 117)).toBe('54101-14-3'); // tennessine: the number CAS Common Chemistry lists
    expect(casOf('compounds', 6321)).toBe('74-61-3'); expect(casCheck('compounds', 24470)).toMatch(/agreed/); // DMPS added; silver nitrate agreed
    expect(casCheck('compounds', 10340)).toBe('not checked against CAS'); // sodium carbonate: sources disagree
  });
});
