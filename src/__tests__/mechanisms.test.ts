import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 120000 });
import { MECHANISMS } from '../lib/toolkit/chem-synth';
import { loadOCL, analyse } from '../lib/toolkit/chem-ocl';

// Count atoms (incl. implicit H) and charge for a list of SMILES.
async function tally(smiles: string[]) {
  const OCL = await loadOCL(); const atoms: Record<string, number> = {}; let charge = 0;
  for (const smi of smiles) for (const part of smi.split('.')) {
    const m = OCL.Molecule.fromSmiles(part); m.ensureHelperArrays(OCL.Molecule.cHelperNeighbours);
    for (let a = 0; a < m.getAllAtoms(); a++) { atoms[m.getAtomLabel(a)] = (atoms[m.getAtomLabel(a)] ?? 0) + 1; charge += m.getAtomCharge(a); atoms.H = (atoms.H ?? 0) + m.getImplicitHydrogens(a); }
  }
  return { atoms: Object.fromEntries(Object.entries(atoms).filter(([, n]) => n).sort()), charge };
}

describe('reaction mechanisms are chemically consistent', () => {
  it('every structure parses', async () => {
    const OCL = await loadOCL();
    for (const m of MECHANISMS) for (const s of m.steps) for (const smi of s.smiles) expect(() => OCL.Molecule.fromSmiles(smi), `${m.id}: ${smi}`).not.toThrow();
  });
  it('every mechanism conserves atoms and charge from the first to the last step', async () => {
    for (const m of MECHANISMS) {
      const a = await tally([...m.steps[0].smiles, ...m.steps.flatMap(s => s.added ?? [])]), b = await tally(m.steps[m.steps.length - 1].smiles);
      expect(b, m.id).toEqual(a);
    }
  });
  it('stereochemical claims hold: SN2 inverts R → S, bromine adds anti', async () => {
    const sn2 = MECHANISMS.find(m => m.id === 'sn2')!;
    expect((await analyse(sn2.steps[0].smiles[1])).a.stereo.atoms[0].cip).toBe('R');
    expect((await analyse(sn2.steps.at(-1)!.smiles[0])).a.stereo.atoms[0].cip).toBe('S');
    const br = MECHANISMS.find(m => m.id === 'br2')!, cips = (await analyse(br.steps.at(-1)!.smiles[0])).a.stereo.atoms.map(x => x.cip);
    expect(cips).toEqual(['R', 'R']); // (1R,2R) = trans
  });
  it('the nitration electrophile is the nitronium ion, not nitrate', () => {
    const eas = MECHANISMS.find(m => m.id === 'eas')!;
    for (const s of eas.steps.slice(0, 2)) expect(s.smiles.join('.')).toContain('O=[N+]=O');
    expect(eas.steps.flatMap(s => s.smiles).join(' ')).not.toContain('[O-][N+](=O)[O-]');
  });
});
