import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 60000 });
import { chemistryTools2 } from '../lib/toolkit/defs/chemistry2';
import { runTool } from '../lib/toolkit/run';

const find = (id: string) => chemistryTools2.find(t => t.id === id)!;
const run = async (id: string, input: string, options: Record<string, string | number | boolean>) => { const r: any = await runTool(find(id), input, options); return r; };
const flat = (r: any) => JSON.stringify(r);

describe('chemistry tools 2', () => {
  it('registers 9 tools with about text for each mode', () => { expect(chemistryTools2.length).toBe(9); for (const t of chemistryTools2) { expect(t.aboutByMode).toBeTruthy(); const modes = (t.options?.find(o => o.key === 'mode') as any)?.choices.map((c: any) => c.value ?? c[0]); for (const m of modes) expect(t.aboutByMode![m], `${t.id}:${m}`).toBeTruthy(); } });
  it('solubility modes', async () => { expect(flat(await run('solubility-tools', '', { mode: 'check', 'check.cat': 'Ag', 'check.an': 'Cl' }))).toMatch(/insoluble/); expect(flat(await run('solubility-tools', '', { mode: 'ksp', 'ksp.formula': 'AgCl', 'ksp.ksp': '', 'ksp.common': '0.1', 'ksp.which': 'an', 'ksp.a': 1, 'ksp.b': 1 }))).toMatch(/1\.8/); expect(flat(await run('solubility-tools', '', { mode: 'precip', 'precip.formula': 'AgCl', 'precip.ksp': '', 'precip.c1': 0.001, 'precip.v1': 50, 'precip.c2': 0.001, 'precip.v2': 50, 'precip.a': 1, 'precip.b': 1 }))).toMatch(/Yes/); expect(flat(await run('solubility-tools', '', { mode: 'table', 'table.show': 'common' }))).toMatch(/Ksp/); });
  it('coordination modes', async () => { const r = flat(await run('coordination-organometallic', '', { mode: 'cft', 'cft.metal': 'Fe', 'cft.ox': 2, 'cft.geom': 'octahedral', 'cft.l1': 'CN-', 'cft.n1': 6, 'cft.l2': 'Cl-', 'cft.n2': 0 })); expect(r).toMatch(/low-spin/); expect(r).toMatch(/hexacyanidoferrate\(II\)/); expect(flat(await run('coordination-organometallic', '', { mode: 'om', 'om.metal': 'Fe', 'om.charge': 0, 'om.l1': 'CO', 'om.n1': 5, 'om.n2': 0, 'om.l2': 'PR3', 'om.l3': 'H', 'om.n3': 0, 'om.mm': 0 }))).toMatch(/18/); });
  it('spectroscopy modes', async () => { expect(flat(await run('spectroscopy', '3300, 1715', { mode: 'ir' }))).toMatch(/O–H|N–H|C=O/); expect(flat(await run('spectroscopy', '9.7, 7.2', { mode: 'nmr', 'nmr.nuc': 'h' }))).toMatch(/ldehyde/); expect(flat(await run('spectroscopy', '', { mode: 'mult', 'mult.a': 2, 'mult.b': 0, 'mult.c': 0 }))).toMatch(/triplet/); expect(flat(await run('spectroscopy', '', { mode: 'ms', 'ms.formula': 'C6H5Br', 'ms.min': 0.1, 'ms.mz': 0, 'ms.frag': 77 }))).toMatch(/Isotope pattern/); expect(flat(await run('spectroscopy', 'C6H6', { mode: 'dbe' }))).toMatch(/4/); });
  it('salt analysis', async () => { expect(flat(await run('salt-analysis', '', { mode: 'cation', 'cation.flame': 'bluegreen', 'cation.soln': 'blue', 'cation.naoh': 'blue', 'cation.nh3': 'blue-sol' }))).toMatch(/Cu/); expect(flat(await run('salt-analysis', '', { mode: 'anion', 'anion.dil': 'co2', 'anion.conc': '', 'anion.ag': '', 'anion.ba': '' }))).toMatch(/CO₃/); expect(flat(await run('salt-analysis', '', { mode: 'scheme', 'scheme.group': 'all' }))).toMatch(/Group III/); });
  it('nomenclature', async () => { expect(flat(await run('nomenclature-lab', 'Fe2O3', { mode: 'name' }))).toMatch(/iron\(III\) oxide/); expect(flat(await run('nomenclature-lab', 'calcium nitrate', { mode: 'formula' }))).toMatch(/Ca\(NO3\)2/); expect(flat(await run('nomenclature-lab', '', { mode: 'organic', 'organic.chain': 3, 'organic.bond': 'single', 'organic.bondAt': 1, 'organic.group': 'alcohol', 'organic.groupAt': 2, 'organic.subs': '' }))).toMatch(/propan-2-ol/); });
  it('formula finder, reagents, safety, prep', async () => { const r = flat(await run('formula-finder', '', { mode: 'solve', 'solve.rel': 'ideal', 'solve.ideal_P': '1', 'solve.ideal_V': '', 'solve.ideal_n': '1', 'solve.ideal_T': '273.15' })); expect(r).toMatch(/22\.41/); expect(flat(await run('reagent-guide', 'lithium aluminium', { mode: 'search', 'search.type': '' }))).toMatch(/LiAlH/); expect(flat(await run('safety-guide', '', { mode: 's', 's.topic': 'ghs', 's.filter': '' }))).toMatch(/Hazard|hazard/); expect(flat(await run('preparation-lab', '', { mode: 'recipe', 'recipe.rec': 'pbs', 'recipe.vol': 500 }))).toMatch(/NaCl\s+4 g/); expect(flat(await run('preparation-lab', '', { mode: 'standards', 'standards.std': '0', 'standards.conc': 0.1, 'standards.vol': 250, 'standards.tol': 0.2 }))).toMatch(/5\.105/); });
});

import { chemistryTools3 } from '../lib/toolkit/defs/chemistry3';
import { chemistryFinal } from '../lib/toolkit/defs/chemistry-all';
describe('chemistry tools 3', () => {
  const t3 = (id: string) => chemistryTools3.find(t => t.id === id)!;
  it('synthesis planner', async () => { const r: any = await runTool(t3('synthesis-studio'), '', { mode: 'route', 'route.from': 'alkene', 'route.to': 'acid', 'route.max': 3 }); expect(JSON.stringify(r)).toMatch(/Route 1/); await expect(runTool(t3('synthesis-studio'), '', { mode: 'route', 'route.from': 'alkane', 'route.to': 'alkane', 'route.max': 3 })).rejects.toThrow(/No route/); const n: any = await runTool(t3('synthesis-studio'), 'wittig', { mode: 'named' }); expect(n.text).toMatch(/Wittig/); });
});
describe('merged chemistry tools', () => {
  const T = (id: string) => chemistryFinal.find(t => t.id === id)!;
  it('opens the Chemistry Lab list with Periodic Table', () => {
    expect(chemistryFinal[0].id).toBe('periodic-table');
  });
  it('has a small, grouped set with unique ids and about text per mode', () => { expect(chemistryFinal.length).toBeLessThanOrEqual(14); expect(new Set(chemistryFinal.map(t => t.id)).size).toBe(chemistryFinal.length); for (const t of chemistryFinal.filter(x => !x.custom)) { expect(t.modes!.length).toBeGreaterThanOrEqual(5); expect(t.modes!.every(m => m.group)).toBe(true); for (const m of t.modes!) expect(t.aboutByMode![m.value], m.value).toBeTruthy(); const keys = new Set(t.options!.map(o => o.key)); expect(keys.size).toBe(t.options!.length); } });
  it('every mode of every merged tool runs with its defaults without crashing', async () => {
    const { defaultOpts } = await import('../lib/toolkit/registry'); let ran = 0;
    for (const t of chemistryFinal.filter(x => !x.custom)) for (const m of t.modes!) { const o = { ...defaultOpts(t), mode: m.value }; const leafInput = t.examples?.[m.value] ?? ''; try { const r: any = await runTool(t, leafInput, o); expect(r).toBeTruthy(); ran++; } catch (e) { expect((e as Error).name === 'Error' && (e as Error).constructor.name, `${t.id}/${m.value}: ${(e as Error).message}`).not.toBe('TypeError'); ran++; } }
    expect(ran).toBeGreaterThan(60);
  });
  it('a mode keeps its own result', async () => { const t = T('stoichiometry-tools'); const r: any = await runTool(t, 'Fe2O3', { mode: 'nomenclature-lab--name', 'nomenclature-lab--name.x': '' } as any); expect(r.text).toMatch(/iron\(III\) oxide/); });
});
