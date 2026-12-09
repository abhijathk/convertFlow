import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 60000 });
import { analyse, embed3D, parseMolecule, smilesRows } from '../lib/toolkit/chem-ocl';

describe('openchemlib analysis', () => {
  it('analyses aspirin', async () => { const { a } = await analyse('CC(=O)Oc1ccccc1C(=O)O'); expect(a.formula).toBe('C9H8O4'); expect(a.mass).toBeCloseTo(180.16, 1); expect(a.hbd).toBe(1); expect(a.hba).toBe(4); expect(a.psa).toBeGreaterThan(50); expect(a.lipinski.every(l => l.ok)).toBe(true); expect(a.tox.length).toBe(4); expect(a.heavy).toBe(13); });
  it('assigns CIP labels', async () => { expect((await analyse('C[C@H](N)C(=O)O')).a.stereo.atoms[0].cip).toBe('S'); expect((await analyse('C[C@@H](N)C(=O)O')).a.stereo.atoms[0].cip).toBe('R'); expect((await analyse('C/C=C\\C')).a.stereo.bonds[0].cip).toBe('Z'); expect((await analyse('C/C=C/C')).a.stereo.bonds[0].cip).toBe('E'); const g = (await analyse('OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O')).a.stereo; expect(g.atoms.length).toBeGreaterThanOrEqual(4); });
  it('builds 3D coordinates with hydrogens', async () => { const s = await embed3D('CCO'); expect(s.atoms.length).toBe(9); expect(s.atoms.some(a => a.z !== 0)).toBe(true); const c = s.atoms[0], d = s.atoms[1]; expect(Math.hypot(c.x - d.x, c.y - d.y, c.z - d.z)).toBeGreaterThan(1.2); expect(Math.hypot(c.x - d.x, c.y - d.y, c.z - d.z)).toBeLessThan(1.8); });
  it('reports bad input clearly', async () => { await expect(parseMolecule('')).rejects.toThrow(/Enter a SMILES/); await expect(parseMolecule('Xyz!!')).rejects.toThrow(/Could not read/); expect(smilesRows('CCO ethanol\n# note\nO water')).toEqual([{ smiles: 'CCO', name: 'ethanol' }, { smiles: 'O', name: 'water' }]); });
});
import { enantiomer, analyseMol } from '../lib/toolkit/chem-ocl';
describe('mirror image', () => { it('inverts stereo', async () => { const e = await enantiomer('C[C@H](N)C(=O)O'); expect((await analyse(e)).a.stereo.atoms[0].cip).toBe('R'); expect((await analyse('CCO')).a.stereo.atoms.length).toBe(0); const { mol } = await analyse('CCO'); expect((await analyseMol(mol)).formula).toBe('C2H6O'); }); });
