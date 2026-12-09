import { describe, it, expect } from 'vitest';
import { ALL_TOOLS, defaultOpts, runTool } from '../lib/toolkit/registry';

const ids = ['molar-mass', 'equation-balancer', 'solution-calculators', 'ph-buffer-tools', 'titration-tools', 'gravimetric-analysis', 'thermochemistry', 'gas-laws', 'chemistry-units', 'electrochemistry', 'oxidation-states', 'electron-configuration'];
describe('chemistry tools run with their defaults', () => {
  for (const id of ids) {
    const def = ALL_TOOLS.find(t => t.id === id)!;
    it(`${id} is registered under chemistry`, () => { expect(def.category).toBe('chemistry'); });
    for (const m of def.modes!) it(`${id} → ${m.value}`, async () => {
      const r = await runTool(def, def.examples?.[m.value] ?? '', { ...defaultOpts(def), mode: m.value });
      expect(r.text.length).toBeGreaterThan(5); expect(r.text).not.toMatch(/NaN|undefined|Infinity/); expect(def.aboutByMode?.[m.value]?.text.length ?? 0, `${id}.${m.value} about`).toBeGreaterThan(1);
    });
  }
  const run = (id: string, mode: string, o: Record<string, unknown>, input = '') => { const def = ALL_TOOLS.find(t => t.id === id)!; return runTool(def, input, { ...defaultOpts(def), mode, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`${mode}.${k}`, v])) }); };
  it('known answers', async () => {
    expect((await run('molar-mass', 'molar', {}, 'H2O')).text).toMatch(/Molar mass\s+18\.015/);
    expect((await run('molar-mass', 'empirical', { mm: '180.16' }, 'C 40.0\nH 6.7\nO 53.3')).text).toMatch(/Molecular formula\s+C₆H₁₂O₆/);
    expect((await run('equation-balancer', 'balance', {}, 'C3H8 + O2 -> CO2 + H2O')).text).toMatch(/C3H8 \+ 5O2 → 3CO2 \+ 4H2O/);
    expect((await run('equation-balancer', 'stoich', { amounts: 'H2=4 g, O2=40 g', actual: '30' }, 'H2 + O2 -> H2O')).text).toMatch(/Limiting reagent\s+H2/);
    expect((await run('solution-calculators', 'prep', { kind: 'M', formula: 'NaCl', target: 0.5, vol: 250 })).text).toMatch(/Mass to weigh out\s+7\.305/);
    expect((await run('solution-calculators', 'dil', { c1: '12', v1: '', c2: '1', v2: '500' })).text).toMatch(/Stock volume V₁\s+41\.67/);
    expect((await run('ph-buffer-tools', 'ph', { kind: 'sa', c: 0.01, n: 1 })).text).toMatch(/pH\s+2\.000/);
    expect((await run('ph-buffer-tools', 'ph', { kind: 'wa', c: 0.1, ptype: 'ka', k: 1.8e-5 })).text).toMatch(/pH\s+2\.87/);
    expect((await run('titration-tools', 'curve', { kind: 'weak-acid', ca: 0.1, va: 25, cb: 0.1, ptype: 'pka', k: 4.76 })).text).toMatch(/Phenolphthalein/);
    expect((await run('gas-laws', 'ideal', { p: '1', pu: 'atm', v: '', n: '1', t: '0', tu: 'C' })).text).toMatch(/Volume\s+22\.4/);
    expect((await run('thermochemistry', 'hrxn', { temp: 298.15 }, 'CH4(g) + 2 O2(g) -> CO2(g) + 2 H2O(l)')).text).toMatch(/ΔH° of reaction\s+-890\.3/);
    expect((await run('electrochemistry', 'cell', { cath: '23', an: '10', t: 298.15, q: '' })).text).toMatch(/E°cell\s+1\.100 V/);
    expect((await run('oxidation-states', 'ox', {}, 'KMnO4')).text).toMatch(/Mn\s+\+7/);
    expect((await run('electron-configuration', 'config', { el: 'Fe^3+' })).text).toMatch(/\[Ar\] 3d⁵/);
    await expect(run('equation-balancer', 'balance', {}, 'H2 + O2')).rejects.toThrow(/arrow/);
    await expect(run('molar-mass', 'molar', {}, 'Xx2')).rejects.toThrow(/element/);
    await expect(run('gas-laws', 'ideal', { p: '1', v: '1', n: '1', t: '1' })).rejects.toThrow(/exactly one/);
  });
});
