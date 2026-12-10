import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 180000 });
import { analyse, embed3D, hillFormula } from '../lib/toolkit/chem-ocl';

// PubChem computed properties (retrieved 2026-12-10). TPSA = Ertl topological PSA; HBD and rotatable bonds use the same rules.
const REF: [string, string, string, number, number, number, number, number, number][] = [
  // name, SMILES, formula, MW, exact mass, HBD, rotatable, heavy atoms, TPSA
  ['aspirin', 'CC(=O)OC1=CC=CC=C1C(=O)O', 'C9H8O4', 180.16, 180.04225873, 1, 3, 13, 63.6],
  ['caffeine', 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C', 'C8H10N4O2', 194.19, 194.08037557, 0, 0, 14, 58.4],
  ['ibuprofen', 'CC(C)CC1=CC=C(C=C1)C(C)C(=O)O', 'C13H18O2', 206.28, 206.130679813, 1, 4, 15, 37.3],
  ['acetaminophen', 'CC(=O)NC1=CC=C(C=C1)O', 'C8H9NO2', 151.16, 151.06332853, 2, 1, 11, 49.3],
  ['glucose', 'C([C@@H]1[C@H]([C@@H]([C@H](C(O1)O)O)O)O)O', 'C6H12O6', 180.16, 180.0633881, 5, 1, 12, 110],
  ['nicotine', 'CN1CCC[C@H]1C2=CN=CC=C2', 'C10H14N2', 162.23, 162.115698455, 0, 1, 12, 16.1],
  ['dopamine', 'C1=CC(=C(C=C1CCN)O)O', 'C8H11NO2', 153.18, 153.078978594, 3, 2, 11, 66.5],
  ['penicillin G', 'CC1([C@@H](N2[C@H](S1)[C@@H](C2=O)NC(=O)CC3=CC=CC=C3)C(=O)O)C', 'C16H18N2O4S', 334.4, 334.09872823, 2, 4, 23, 112],
  ['atorvastatin', 'CC(C)C1=C(C(=C(N1CC[C@H](C[C@H](CC(=O)O)O)O)C2=CC=C(C=C2)F)C3=CC=CC=C3)C(=O)NC4=CC=CC=C4', 'C33H35FN2O5', 558.6, 558.25300038, 4, 12, 41, 112],
];

describe('Molecule Studio vs PubChem reference values', () => {
  it.each(REF)('%s', async (_n, smi, formula, mw, exact, hbd, rot, heavy, tpsa) => {
    const { a } = await analyse(smi);
    expect(a.formula).toBe(formula); expect(Math.abs(a.mass - mw)).toBeLessThanOrEqual(mw >= 300 ? 0.051 : 0.011); // PubChem rounds large weights to 0.1 expect(a.exactMass).toBeCloseTo(exact, 3);
    expect(a.hbd).toBe(hbd); expect(a.rotatable).toBe(rot); expect(a.heavy).toBe(heavy); expect(Math.abs(a.psa - tpsa)).toBeLessThan(0.5);
  });
  it('Hill order and charges', () => {
    expect(hillFormula({ C: 33, H: 35, N: 2, O: 5, F: 1 })).toBe('C33H35FN2O5');
    expect(hillFormula({ Na: 1, Cl: 1 })).toBe('ClNa'); expect(hillFormula({ H: 2, O: 1 })).toBe('H2O'); expect(hillFormula({ N: 1, H: 4 }, 1)).toBe('H4N+'); expect(hillFormula({ S: 1, O: 4 }, -2)).toBe('O4S2−');
  });
  it('CIP descriptors, including the L-cysteine exception', async () => {
    expect((await analyse('C[C@@H](C(=O)O)N')).a.stereo.atoms[0].cip).toBe('S'); // L-alanine (PubChem isomeric SMILES)
    expect((await analyse('C([C@@H](C(=O)O)N)S')).a.stereo.atoms[0].cip).toBe('R'); // L-cysteine is R
    expect((await analyse('C([C@H](C=O)O)O')).a.stereo.atoms[0].cip).toBe('R'); // D-glyceraldehyde
    expect((await analyse('C(=C/C(=O)O)\\C(=O)O')).a.stereo.bonds[0].cip).toBe('E'); // fumaric acid
    expect((await analyse('C(=C\\C(=O)O)\\C(=O)O')).a.stereo.bonds[0].cip).toBe('Z'); // maleic acid
  });
  it('drug-likeness: Lipinski allows one violation and is separate from Veber', async () => {
    const at = (await analyse(REF[8][1])).a; expect(at.ro5Violations).toBe(2); expect(at.veberOk).toBe(false); // atorvastatin: MW > 500 and OpenChemLib cLogP 5.62 > 5; 12 rotatable bonds
    const as = (await analyse(REF[0][1])).a; expect(as.ro5Violations).toBe(0); expect(as.veberOk).toBe(true);
  });
  it('3D structures have realistic bond lengths', async () => {
    const s = await embed3D('CC(=O)O'), d = (i: number, j: number) => Math.hypot(s.atoms[i].x - s.atoms[j].x, s.atoms[i].y - s.atoms[j].y, s.atoms[i].z - s.atoms[j].z);
    const len = (a: string, b: string, order: number) => s.bonds.filter(([i, j, o]) => o === order && ((s.atoms[i].sym === a && s.atoms[j].sym === b) || (s.atoms[i].sym === b && s.atoms[j].sym === a))).map(([i, j]) => d(i, j));
    for (const x of len('C', 'C', 1)) expect(x).toBeGreaterThan(1.45), expect(x).toBeLessThan(1.58);
    for (const x of len('C', 'O', 2)) expect(x).toBeGreaterThan(1.17), expect(x).toBeLessThan(1.27);
    for (const x of len('C', 'O', 1)) expect(x).toBeGreaterThan(1.27), expect(x).toBeLessThan(1.40);
    for (const x of len('C', 'H', 1)) expect(x).toBeCloseTo(1.09, 2);
    for (const x of len('O', 'H', 1)) expect(x).toBeCloseTo(0.96, 2);
    const bz = await embed3D('c1ccccc1'); for (const [i, j] of bz.bonds) if (bz.atoms[i].sym === 'H' || bz.atoms[j].sym === 'H') expect(Math.hypot(bz.atoms[i].x - bz.atoms[j].x, bz.atoms[i].y - bz.atoms[j].y, bz.atoms[i].z - bz.atoms[j].z)).toBeCloseTo(1.08, 2);
    expect(s.atoms.some(a => Math.abs(a.z) > 0.1)).toBe(true);
  });
});
