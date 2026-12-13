import { describe, it, expect } from 'vitest';
import { ALL_QUANTITIES, unitTools } from '../lib/toolkit/defs/units';
import { convert, fmtNum } from '../lib/toolkit/units-core';
import { getTool, defaultOpts, runTool } from '../lib/toolkit/registry';
import { CATEGORY_LABELS } from '../lib/toolkit/types';
import { TOOL_ABOUT } from '../lib/toolkit/about';
import * as D from '../lib/toolkit/units-data';

const Q = (id: string) => ALL_QUANTITIES.find(q => q.id === id)!;
const c = (id: string, v: number, from: string, to: string) => convert(Q(id), v, from, to);
const near = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.abs(b) * rel + 1e-300);

describe('Unit Converters section', () => {
  it('is a section with grouped tools, each with About text and per-quantity about', () => {
    expect(CATEGORY_LABELS.units).toBe('Unit Converters');
    expect(unitTools.length).toBeLessThanOrEqual(12);
    for (const t of unitTools) {
      expect(t.category).toBe('units'); expect(TOOL_ABOUT[t.id], t.id).toBeTruthy(); expect(getTool(t.id)).toBeTruthy();
      for (const m of t.modes!) { expect(m.group, `${t.id}/${m.value}`).toBeTruthy(); expect(t.aboutByMode![m.value].text.length).toBeGreaterThan(1); }
    }
    expect(new Set(unitTools.flatMap(t => t.modes!.map(m => m.value))).size).toBe(ALL_QUANTITIES.length);
    expect(ALL_QUANTITIES.length).toBeGreaterThanOrEqual(79);
  });

  it('every quantity has unique unit keys, valid defaults and round-trips between every pair', () => {
    for (const q of ALL_QUANTITIES) {
      const keys = q.units.map(u => u[0]); expect(new Set(keys).size, `${q.id} duplicate unit keys`).toBe(keys.length);
      expect(keys, `${q.id} default from`).toContain(q.def[0]); expect(keys, `${q.id} default to`).toContain(q.def[1]);
      for (const u of q.units) if (typeof u[2] === 'number') expect(u[2] > 0 && Number.isFinite(u[2]), `${q.id}.${u[0]} factor`).toBe(true);
      const v = q.id === 'oven-temperature' ? 400 : q.id === 'temperature' ? 100 : q.id === 'loudness' ? 60 : 7;
      for (const a of q.units) for (const b of q.units) {
        const there = convert(q, v, a[0], b[0]); if (!Number.isFinite(there)) continue;
        { const back = convert(q, there, b[0], a[0]); expect(Math.abs(back - v), `${q.id}: ${a[0]} → ${b[0]} → ${a[0]} gave ${back}`).toBeLessThanOrEqual(v * 1e-7); }
      }
    }
  }, 60000);

  it('every tool runs in every mode with its defaults and shows all units', async () => {
    for (const t of unitTools) for (const m of t.modes!) {
      const o = { ...defaultOpts(t), mode: m.value }, r = await runTool(t, '', o);
      expect(r.text, `${t.id}/${m.value}`).not.toMatch(/NaN|undefined|Infinity|—/);
      expect(r.calc!.tables![0].rows.length).toBe(ALL_QUANTITIES.find(q => q.id === m.value)!.units.length);
      expect(r.calc!.tables![0].rows.filter(x => x.strong)).toHaveLength(1);
    }
  });

  it('matches known reference values', () => {
    near(c('length', 1, 'mi', 'km'), 1.609344); near(c('length', 1, 'ly', 'm'), 9460730472580800); near(c('length', 1, 'pc', 'ly'), 3.2615637771674337, 1e-9);
    near(c('area', 1, 'ac', 'm²'), 4046.8564224); near(c('area', 1, 'ha', 'ac'), 2.471053814671653);
    near(c('volume', 1, 'gal', 'L'), 3.785411784); near(c('volume', 1, 'igal', 'L'), 4.54609); near(c('volume', 1, 'bbl', 'gal'), 42);
    near(c('volume-dry', 1, 'bu', 'L'), 35.23907016688); near(c('volume-lumber', 1, 'bf', 'in³'), 144); near(c('volume-lumber', 1, 'cord', 'ft³'), 128);
    near(c('mass', 1, 'lb', 'kg'), 0.45359237); near(c('mass', 1, 'ozt', 'g'), 31.1034768); near(c('mass', 1, 'st', 'lb'), 14); near(c('mass', 1, 'ct', 'mg'), 200);
    near(c('density', 1, 'g/cm³', 'lb/ft³'), 62.42796052, 1e-8);
    near(c('speed', 100, 'km/h', 'mph'), 62.13711922373339); near(c('speed', 1, 'kn', 'km/h'), 1.852); near(c('acceleration', 1, 'g', 'm/s²'), 9.80665);
    near(c('angle', 180, 'deg', 'rad'), Math.PI); near(c('angle', 1, 'turn', 'deg'), 360); near(c('angular-velocity', 60, 'rpm', 'rev/s'), 1);
    near(c('time', 1, 'yr', 'd'), 365.25); near(c('time', 1, 'wk', 'h'), 168);
    near(c('force', 1, 'kgf', 'N'), 9.80665); near(c('force', 1, 'lbf', 'N'), 4.4482216152605); near(c('torque', 1, 'lbf·ft', 'N·m'), 1.3558179483314004, 1e-9);
    near(c('pressure', 1, 'atm', 'Pa'), 101325); near(c('pressure', 1, 'psi', 'kPa'), 6.894757293168361); near(c('pressure', 1, 'atm', 'torr'), 760); near(c('pressure', 1, 'bar', 'psi'), 14.503773773022);
    near(c('energy', 1, 'kcal', 'kJ'), 4.184); near(c('energy', 1, 'kWh', 'MJ'), 3.6); near(c('energy', 1, 'BTU', 'J'), 1055.05585262); near(c('energy', 1, 'eV', 'J'), 1.602176634e-19);
    near(c('power', 1, 'hp', 'W'), 745.69987158227); near(c('power', 1, 'PS', 'W'), 735.49875); near(c('power', 1, 'TR', 'kW'), 3.516852842067);
    near(c('data-storage', 1, 'GiB', 'MiB'), 1024); near(c('data-storage', 1, 'GB', 'GiB'), 0.9313225746154785); near(c('data-storage', 1, 'B', 'bit'), 8);
    near(c('data-transfer', 100, 'Mb/s', 'MB/s'), 12.5); near(c('data-transfer', 1, 'Gb/s', 'Mb/s'), 1000);
    near(c('prefixes', 5, 'M', 'k'), 5000); near(c('prefixes', 1, 'Ki', '1'), 1024);
    near(c('viscosity-dynamic', 1, 'P', 'Pa·s'), 0.1); near(c('viscosity-kinematic', 1, 'St', 'm²/s'), 1e-4);
    near(c('electric-resistance', 1, 'kΩ', 'Ω'), 1000); near(c('charge', 1000, 'mAh', 'C'), 3600); near(c('electric-potential', 1, 'statV', 'V'), 299.792458);
    near(c('magnetic-flux-density', 1, 'T', 'G'), 10000); near(c('magnetic-field-strength', 1, 'Oe', 'A/m'), 79.57747154594767);
    near(c('dose-equivalent', 1, 'Sv', 'rem'), 100); near(c('radioactivity', 1, 'Ci', 'Bq'), 3.7e10); near(c('radiation-exposure', 1, 'R', 'C/kg'), 2.58e-4);
    near(c('illumination', 1, 'fc', 'lx'), 10.763910416709722); near(c('luminance', 1, 'fL', 'cd/m²'), 3.4262590996353905);
    near(c('flow', 1, 'gal/min', 'L/min'), 3.785411784); near(c('flow', 1, 'ft³/min', 'L/s'), 0.47194744320000004);
    near(c('specific-heat', 1, 'BTU/lb·F', 'J/kg·K'), 4186.8); near(c('thermal-conductivity', 1, 'BTU/h·ft·F', 'W/m·K'), 1.7307346665);
    near(c('typography', 1, 'pica', 'pt'), 12); near(c('typography', 1, 'in', 'px'), 96); near(c('image-resolution', 1, 'ppi', 'ppcm'), 1 / 2.54);
    near(c('frequency-wavelength', 100, 'MHz', 'm'), 2.99792458); near(c('frequency-wavelength', 500, 'nm', 'THz'), 599.584916);
    near(c('area', 1, 'tsubo', 'm²'), 3.3057851239669422); near(c('area', 1, 'mu', 'm²'), 666.6666666666666); near(c('area', 1, 'rai', 'm²'), 1600); near(c('area', 1, 'cent', 'm²'), 40.468564224); near(c('area', 1, 'marla', 'm²'), 25.29285264);
    near(c('mass', 1, 'jin', 'g'), 500); near(c('mass', 1, 'tola', 'g'), 11.6638038); near(c('mass', 1, 'kan', 'kg'), 3.75); near(c('mass', 1, 'pood', 'kg'), 16.3804964); near(c('mass', 1, 'maund', 'kg'), 37.32417216);
    near(c('length', 1, 'shaku', 'cm'), 30.303030303); near(c('length', 1, 'li', 'm'), 500); near(c('length', 1, 'verst', 'km'), 1.0668); near(c('volume', 1, 'sho', 'L'), 1.8039068, 1e-6); near(c('volume', 1, 'koku', 'L'), 180.39068, 1e-6);
    near(c('number-names', 1, 'crore', 'lakh'), 100); near(c('number-names', 1, 'oku', 'million'), 100); near(c('number-names', 1, 'billionL', 'billion'), 1000);
    near(c('cooking-volume', 1, 'cup', 'tbsp'), 16); near(c('cooking-volume', 1, 'tbsp', 'tsp'), 3); near(c('butter', 1, 'stick', 'tbsp'), 8);
  });

  it('handles non-linear and reciprocal scales', () => {
    near(c('temperature', 100, 'C', 'F'), 212); near(c('temperature', 0, 'C', 'K'), 273.15); near(c('temperature', 32, 'F', 'C'), 0); near(c('temperature', 0, 'K', 'R'), 0);
    near(c('temperature', 100, 'C', 'Re'), 80); near(c('temperature', 100, 'C', 'De'), 0); near(c('temperature', 100, 'C', 'N'), 33); near(c('temperature', 100, 'C', 'Rø'), 60);
    near(c('temperature-interval', 10, 'C', 'F'), 18);
    near(c('fuel-economy', 30, 'mi/gal', 'L/100km'), 7.840486, 1e-6); near(c('fuel-economy', 10, 'L/100km', 'mi/gal'), 23.521458, 1e-6); near(c('fuel-economy', 30, 'mi/igal', 'mi/gal'), 24.98, 1e-3);
    near(c('sound-pressure', 20e-6, 'Pa', 'dB'), 0); near(c('sound-pressure', 94, 'dB', 'Pa'), 1.0023, 1e-3); near(c('sound-intensity', 1e-12, 'W/m²', 'dBI'), 0, 1e-9 + 1);
    near(c('loudness', 1, 'sone', 'phon'), 40); near(c('loudness', 50, 'phon', 'sone'), 2);
    near(c('level-ratio', 20, 'dB', '×'), 100); near(c('level-ratio', 1, 'Np', 'dB'), 8.685889638065035, 1e-9);
    near(c('oven-temperature', 4, 'gas', 'C'), 180); near(c('oven-temperature', 200, 'C', 'gas'), 6); near(c('oven-temperature', 180, 'C', 'fan'), 160);
  });

  it('rejects impossible input with a clear message', async () => {
    const t = getTool('convert-temperature-heat')!;
    await expect(runTool(t, '', { ...defaultOpts(t), mode: 'temperature', 'temperature.v': -300, 'temperature.from': 'C' })).rejects.toThrow(/absolute zero/);
    await expect(runTool(t, '', { ...defaultOpts(t), mode: 'temperature', 'temperature.v': 'abc' as unknown as number })).rejects.toThrow(/number/);
  });

  it('formats numbers for reading', () => {
    expect(fmtNum(1024)).toBe('1024'); expect(fmtNum(1234567)).toBe('1,234,567'); expect(fmtNum(0.5)).toBe('0.5'); expect(fmtNum(1.5e-9)).toBe('1.5e-9'); expect(fmtNum(0)).toBe('0'); expect(fmtNum(NaN)).toBe('—');
    expect(D.LENGTH.units.length).toBeGreaterThan(40);
  });
});
