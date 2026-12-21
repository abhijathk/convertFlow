// Molecule analysis on top of openchemlib (loaded on demand, runs entirely in the browser).
import { ChemError, molarMass } from './chem-core';
type OCLType = typeof import('openchemlib');
let loading: Promise<OCLType> | undefined;

/** Load openchemlib and its static resources (needed for conformers and predictions). */
export function loadOCL(): Promise<OCLType> {
  return (loading ??= (async () => {
    const mod = await import('openchemlib'); const OCL = ((mod as unknown as { default?: OCLType }).default ?? mod) as OCLType;
    const node = typeof process !== 'undefined' && !!process.versions?.node;
    if (node) { try { OCL.Resources.registerFromNodejs(); } catch { /* resources are optional for properties */ } }
    else { try { await OCL.Resources.registerFromUrl(`${import.meta.env.BASE_URL ?? '/'}wasm/ocl-resources.json`.replace('//', '/')); } catch { /* conformers and predictions need the resources */ } }
    return OCL;
  })());
}
export type Mol = InstanceType<OCLType['Molecule']>;

/** Parse SMILES, a MOL file, or an OpenChemLib ID code. */
export async function parseMolecule(text: string): Promise<Mol> {
  const OCL = await loadOCL(), t = text.trim(); if (!t) throw new ChemError('Enter a SMILES string or paste a MOL file.');
  try { const m = t.includes('V2000') || t.includes('V3000') ? OCL.Molecule.fromMolfile(t) : OCL.Molecule.fromSmiles(t); if (m.getAllAtoms() === 0) throw new Error('empty'); return m; }
  catch { throw new ChemError(`Could not read “${t.split('\n')[0].slice(0, 60)}” as a molecule. Check the SMILES (e.g. CC(=O)Oc1ccccc1C(=O)O for aspirin).`); }
}
export interface StereoInfo { atoms: { index: number; label: string; cip: 'R' | 'S' }[]; bonds: { a: string; b: string; cip: 'E' | 'Z' }[]; unspecified: number; isomers: number }
export interface Analysis { /** Hill order: C, H, then the other elements alphabetically. */ formula: string; ro5Violations: number; veberOk: boolean; mass: number; exactMass: number; smiles: string; atoms: number; heavy: number; bonds: number; rings: number; logP: number; logS: number; psa: number; hbd: number; hba: number; rotatable: number; stereocenters: number; druglikeness: number; drugScore: number; lipinski: { rule: string; value: string; ok: boolean }[]; tox: { name: string; risk: string }[]; stereo: StereoInfo }
export async function analyse(text: string): Promise<{ mol: Mol; a: Analysis }> { const mol = await parseMolecule(text); return { mol, a: await analyseMol(mol) }; }
/** Hill-order formula (C, H, then alphabetical; alphabetical throughout if there is no carbon), with any net charge appended. */
export function hillFormula(counts: Record<string, number>, charge = 0): string {
  const els = Object.keys(counts).filter(e => counts[e] > 0), hasC = !!counts.C;
  const order = hasC ? ['C', ...(counts.H ? ['H'] : []), ...els.filter(e => e !== 'C' && e !== 'H').sort()] : els.sort();
  const body = order.map(e => e + (counts[e] > 1 ? counts[e] : '')).join('');
  return charge ? `${body}${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${charge > 0 ? '+' : '−'}` : body;
}
export async function analyseMol(mol: Mol): Promise<Analysis> {
  const OCL = await loadOCL(); if (mol.getAllAtoms() === 0) throw new ChemError('Draw or enter a molecule first.'); mol.ensureHelperArrays(OCL.Molecule.cHelperCIP);
  const p = new OCL.MoleculeProperties(mol), f = mol.getMolecularFormula(), heavy = (() => { let n = 0; for (let i = 0; i < mol.getAllAtoms(); i++) if (mol.getAtomicNo(i) > 1) n++; return n; })();
  const stereo: StereoInfo = { atoms: [], bonds: [], unspecified: 0, isomers: 1 };
  for (let i = 0; i < mol.getAtoms(); i++) { const c = mol.getAtomCIPParity(i); if (c === 1 || c === 2) stereo.atoms.push({ index: i + 1, label: mol.getAtomLabel(i), cip: c === 1 ? 'R' : 'S' }); }
  for (let b = 0; b < mol.getBonds(); b++) { const c = mol.getBondCIPParity(b); if (c === 1 || c === 2) stereo.bonds.push({ a: `${mol.getAtomLabel(mol.getBondAtom(0, b))}${mol.getBondAtom(0, b) + 1}`, b: `${mol.getAtomLabel(mol.getBondAtom(1, b))}${mol.getBondAtom(1, b) + 1}`, cip: c === 1 ? 'E' : 'Z' }); }
  stereo.unspecified = Math.max(0, p.stereoCenterCount - stereo.atoms.length); stereo.isomers = 2 ** p.stereoCenterCount;
  const dl = new OCL.DruglikenessPredictor(), druglikeness = dl.assessDruglikeness(mol), types: [number, string][] = [[OCL.ToxicityPredictor.TYPE_MUTAGENIC, 'Mutagenic'], [OCL.ToxicityPredictor.TYPE_TUMORIGENIC, 'Tumorigenic'], [OCL.ToxicityPredictor.TYPE_IRRITANT, 'Irritant'], [OCL.ToxicityPredictor.TYPE_REPRODUCTIVE_EFFECTIVE, 'Reproductive effects']], tp = new OCL.ToxicityPredictor();
  const tox = types.map(([t, name]) => ({ name, risk: ['unknown', 'none', 'low', 'high'][tp.assessRisk(mol, t)] ?? 'unknown' }));
  const counts: Record<string, number> = {}; let charge = 0;
  for (let i = 0; i < mol.getAllAtoms(); i++) { const l = mol.getAtomLabel(i); counts[l] = (counts[l] ?? 0) + 1; counts.H = (counts.H ?? 0) + mol.getImplicitHydrogens(i); charge += mol.getAtomCharge(i); }
  const formula = hillFormula(counts, charge);
  const risks = types.map(([t]) => tp.assessRisk(mol, t)), mass = (() => { try { return molarMass(f.formula).mass; } catch { return mol.getMolweight(); } })();
  let drugScore = NaN; try { drugScore = OCL.DrugScoreCalculator.calculate(p.logP, p.logS, mass, druglikeness, risks); } catch { /* optional */ }
  return { formula, mass, exactMass: f.absoluteWeight, smiles: mol.toSmiles(), atoms: mol.getAllAtoms(), heavy, bonds: mol.getAllBonds(), rings: mol.getRingSet().getSize(), logP: p.logP, logS: p.logS, psa: p.polarSurfaceArea, hbd: p.donorCount, hba: p.acceptorCount, rotatable: p.rotatableBondCount, stereocenters: p.stereoCenterCount, druglikeness, drugScore,
    // Lipinski’s rule of five (poor absorption is likely with more than one violation) and Veber’s oral-bioavailability rules.
    lipinski: [{ rule: 'Molecular weight ≤ 500 (Lipinski)', value: mass.toFixed(1), ok: mass <= 500 }, { rule: 'cLogP ≤ 5 (Lipinski)', value: p.logP.toFixed(2), ok: p.logP <= 5 }, { rule: 'H-bond donors ≤ 5 (Lipinski)', value: String(p.donorCount), ok: p.donorCount <= 5 }, { rule: 'H-bond acceptors (N + O) ≤ 10 (Lipinski)', value: String(p.acceptorCount), ok: p.acceptorCount <= 10 }, { rule: 'Polar surface area ≤ 140 Å² (Veber)', value: p.polarSurfaceArea.toFixed(1), ok: p.polarSurfaceArea <= 140 }, { rule: 'Rotatable bonds ≤ 10 (Veber)', value: String(p.rotatableBondCount), ok: p.rotatableBondCount <= 10 }],
    ro5Violations: [mass > 500, p.logP > 5, p.donorCount > 5, p.acceptorCount > 10].filter(Boolean).length, veberOk: p.polarSurfaceArea <= 140 && p.rotatableBondCount <= 10, tox, stereo };
}
export interface Atom3 { x: number; y: number; z: number; sym: string; z_no: number }
export interface Struct3 { fallback?: boolean; atoms: Atom3[]; bonds: [number, number, number][] }
/** Embed in 3D (conformer search + MMFF94 minimisation when available). */
export async function embed3D(text: string, seed = 1): Promise<Struct3> {
  const OCL = await loadOCL(), mol = await parseMolecule(text); mol.addImplicitHydrogens(); mol.ensureHelperArrays(OCL.Molecule.cHelperNeighbours);
  let c: Mol | null = null; try { c = new OCL.ConformerGenerator(seed).getOneConformerAsMolecule(mol); } catch { c = null; }
  const m = c ?? mol, fallback = !c; if (fallback) { m.inventCoordinates(); }
  const atoms: Atom3[] = []; for (let i = 0; i < m.getAllAtoms(); i++) atoms.push({ x: m.getAtomX(i), y: m.getAtomY(i), z: fallback ? 0 : m.getAtomZ(i), sym: m.getAtomLabel(i), z_no: m.getAtomicNo(i) });
  const bonds: [number, number, number][] = []; for (let b = 0; b < m.getAllBonds(); b++) bonds.push([m.getBondAtom(0, b), m.getBondAtom(1, b), m.getBondOrder(b)]);
  // The conformer generator places hydrogens at X-ray (electron-density) distances, e.g. C–H 0.95–0.98 Å, O–H 0.84 Å.
  // Move each H along its bond to the true internuclear length so distances measured in the viewer are right.
  if (!fallback) {
    const piBonds = (i: number) => bonds.filter(([a, b]) => a === i || b === i).reduce((n, [, , o]) => n + (o - 1), 0);
    for (const [i, j] of bonds) {
      const [h, x] = atoms[i].sym === 'H' ? [i, j] : atoms[j].sym === 'H' ? [j, i] : [-1, -1]; if (h < 0) continue;
      const X = atoms[x], H = atoms[h], pi = piBonds(x);
      const target = X.sym === 'C' ? (pi >= 2 ? 1.06 : pi === 1 ? 1.08 : 1.09) : X.sym === 'N' ? 1.01 : X.sym === 'O' ? 0.96 : X.sym === 'S' ? 1.34 : X.sym === 'P' ? 1.42 : X.sym === 'B' ? 1.19 : X.sym === 'Si' ? 1.48 : 0;
      const dx = H.x - X.x, dy = H.y - X.y, dz = H.z - X.z, d = Math.hypot(dx, dy, dz); if (!target || !d) continue;
      const k = target / d; H.x = X.x + dx * k; H.y = X.y + dy * k; H.z = X.z + dz * k;
    }
  }
  return { atoms, bonds, fallback };
}
export const smilesRows = (text: string) => text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => { const [smi, ...name] = l.split(/[\s,\t]+/); return { smiles: smi, name: name.join(' ') }; });
export const SAMPLES: [string, string][] = [['Water', 'O'], ['Ethanol', 'CCO'], ['Acetic acid', 'CC(=O)O'], ['Benzene', 'c1ccccc1'], ['Toluene', 'Cc1ccccc1'], ['Phenol', 'Oc1ccccc1'], ['Aspirin', 'CC(=O)Oc1ccccc1C(=O)O'], ['Paracetamol', 'CC(=O)Nc1ccc(O)cc1'], ['Caffeine', 'Cn1cnc2c1c(=O)n(C)c(=O)n2C'], ['Ibuprofen', 'CC(C)Cc1ccc(cc1)C(C)C(=O)O'], ['L-Alanine', 'C[C@H](N)C(=O)O'], ['D-Glucose', 'OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O'], ['Cholesterol', 'C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C'], ['Nicotine', 'CN1CCCC1c1cccnc1'], ['Cis-2-butene', 'C/C=C\\C'], ['Trans-2-butene', 'C/C=C/C'], ['Adrenaline', 'CNC[C@H](O)c1ccc(O)c(O)c1'], ['Penicillin G', 'CC1(C)S[C@@H]2[C@H](NC(=O)Cc3ccccc3)C(=O)N2[C@H]1C(=O)O']];

export async function fromText(text: string): Promise<Mol> { return parseMolecule(text); }
export async function molToSvg(mol: Mol, w = 360, h = 260): Promise<string> { await loadOCL(); return mol.toSVG(w, h, undefined, { autoCrop: true, autoCropMargin: 8 }); }
/** Mirror image (invert every stereo centre). */
export async function enantiomer(text: string): Promise<string> { const m = await parseMolecule(text), OCL = await loadOCL(); m.ensureHelperArrays(OCL.Molecule.cHelperParities); for (let a = 0; a < m.getAllAtoms(); a++) { const p = m.getAtomParity(a); if (p === 1) m.setAtomParity(a, 2, false); else if (p === 2) m.setAtomParity(a, 1, false); } return m.toIsomericSmiles(); }
