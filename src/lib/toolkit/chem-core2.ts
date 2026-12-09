// Electrochemistry, oxidation states, electron configurations, coordination and organometallic electron counting.
import { BY_SYMBOL, ELEMENTS, subshells } from './chem-data';
import { parseFormula, ChemError, FARADAY, R_J, KW } from './chem-core';
const fail = (m: string): never => { throw new ChemError(m); };
void KW;

// ── Electrochemistry ────────────────────────────────────────────────────
export interface HalfCell { id: string; rxn: string; e: number; n: number }
export const POTENTIALS: HalfCell[] = [
  ['Li⁺ + e⁻ → Li', -3.040, 1], ['K⁺ + e⁻ → K', -2.931, 1], ['Ba²⁺ + 2e⁻ → Ba', -2.912, 2], ['Sr²⁺ + 2e⁻ → Sr', -2.899, 2], ['Ca²⁺ + 2e⁻ → Ca', -2.868, 2], ['Na⁺ + e⁻ → Na', -2.714, 1], ['Mg²⁺ + 2e⁻ → Mg', -2.372, 2], ['Al³⁺ + 3e⁻ → Al', -1.662, 3], ['Mn²⁺ + 2e⁻ → Mn', -1.185, 2], ['2H₂O + 2e⁻ → H₂ + 2OH⁻', -0.828, 2], ['Zn²⁺ + 2e⁻ → Zn', -0.762, 2], ['Cr³⁺ + 3e⁻ → Cr', -0.744, 3], ['Fe²⁺ + 2e⁻ → Fe', -0.447, 2], ['Cd²⁺ + 2e⁻ → Cd', -0.403, 2], ['Co²⁺ + 2e⁻ → Co', -0.28, 2], ['Ni²⁺ + 2e⁻ → Ni', -0.257, 2], ['Sn²⁺ + 2e⁻ → Sn', -0.138, 2], ['Pb²⁺ + 2e⁻ → Pb', -0.126, 2], ['Fe³⁺ + 3e⁻ → Fe', -0.037, 3], ['2H⁺ + 2e⁻ → H₂ (SHE)', 0.00, 2], ['Sn⁴⁺ + 2e⁻ → Sn²⁺', 0.151, 2], ['Cu²⁺ + e⁻ → Cu⁺', 0.153, 1], ['AgCl + e⁻ → Ag + Cl⁻', 0.222, 1], ['Cu²⁺ + 2e⁻ → Cu', 0.342, 2], ['O₂ + 2H₂O + 4e⁻ → 4OH⁻', 0.401, 4], ['Cu⁺ + e⁻ → Cu', 0.521, 1], ['I₂ + 2e⁻ → 2I⁻', 0.536, 2], ['Fe³⁺ + e⁻ → Fe²⁺', 0.771, 1], ['Hg₂²⁺ + 2e⁻ → 2Hg', 0.797, 2], ['Ag⁺ + e⁻ → Ag', 0.800, 1], ['Hg²⁺ + 2e⁻ → Hg', 0.851, 2], ['NO₃⁻ + 4H⁺ + 3e⁻ → NO + 2H₂O', 0.957, 3], ['Br₂ + 2e⁻ → 2Br⁻', 1.066, 2], ['O₂ + 4H⁺ + 4e⁻ → 2H₂O', 1.229, 4], ['MnO₂ + 4H⁺ + 2e⁻ → Mn²⁺ + 2H₂O', 1.224, 2], ['Cr₂O₇²⁻ + 14H⁺ + 6e⁻ → 2Cr³⁺ + 7H₂O', 1.33, 6], ['Cl₂ + 2e⁻ → 2Cl⁻', 1.358, 2], ['Au³⁺ + 3e⁻ → Au', 1.498, 3], ['MnO₄⁻ + 8H⁺ + 5e⁻ → Mn²⁺ + 4H₂O', 1.507, 5], ['PbO₂ + SO₄²⁻ + 4H⁺ + 2e⁻ → PbSO₄ + 2H₂O', 1.691, 2], ['H₂O₂ + 2H⁺ + 2e⁻ → 2H₂O', 1.776, 2], ['Co³⁺ + e⁻ → Co²⁺', 1.92, 1], ['F₂ + 2e⁻ → 2F⁻', 2.866, 2],
].map(([rxn, e, n], i) => ({ id: String(i), rxn: rxn as string, e: e as number, n: n as number }));
const lcm = (a: number, b: number): number => { const g = (x: number, y: number): number => (y ? g(y, x % y) : x); return (a * b) / g(a, b); };
export function galvanic(cathode: HalfCell, anode: HalfCell, tK = 298.15, q?: number) {
  const eStd = cathode.e - anode.e, n = lcm(cathode.n, anode.n), dG = -n * FARADAY * eStd / 1000, k = Math.exp((n * FARADAY * eStd) / (R_J * tK)), e = q !== undefined && q > 0 ? eStd - ((R_J * tK) / (n * FARADAY)) * Math.log(q) : eStd;
  return { eStd, e, n, dG, k, spontaneous: eStd > 0, dGAtQ: -n * FARADAY * e / 1000 };
}
export const nernst = (e0: number, n: number, q: number, tK = 298.15) => e0 - ((R_J * tK) / (n * FARADAY)) * Math.log(q);
export const electrolysis = (currentA: number, seconds: number, molarMass: number, n: number) => { const charge = currentA * seconds, mol = charge / (n * FARADAY); return { charge, mol, grams: mol * molarMass, timeFor1g: (n * FARADAY) / (currentA * molarMass) }; };

// ── Oxidation states ────────────────────────────────────────────────────
export interface OxResult { states: { sym: string; state: number; label: string; count: number }[]; notes: string[]; ions?: string[] }
const PEROXIDES = new Set(['H2O2', 'Li2O2', 'Na2O2', 'K2O2', 'Rb2O2', 'Cs2O2', 'BaO2', 'SrO2', 'CaO2', 'MgO2', 'ZnO2', 'CdO2']), SUPEROXIDES = new Set(['LiO2', 'NaO2', 'KO2', 'RbO2', 'CsO2']);
const IONS: [string, Record<string, number>, number][] = [['Cr2O7', { Cr: 2, O: 7 }, -2], ['CH3COO', { C: 2, H: 3, O: 2 }, -1], ['C2H3O2', { C: 2, H: 3, O: 2 }, -1], ['HCO3', { H: 1, C: 1, O: 3 }, -1], ['HSO4', { H: 1, S: 1, O: 4 }, -1], ['MnO4', { Mn: 1, O: 4 }, -1], ['ClO4', { Cl: 1, O: 4 }, -1], ['ClO3', { Cl: 1, O: 3 }, -1], ['CrO4', { Cr: 1, O: 4 }, -2], ['PO4', { P: 1, O: 4 }, -3], ['SO4', { S: 1, O: 4 }, -2], ['SO3', { S: 1, O: 3 }, -2], ['CO3', { C: 1, O: 3 }, -2], ['NO3', { N: 1, O: 3 }, -1], ['NO2', { N: 1, O: 2 }, -1], ['NH4', { N: 1, H: 4 }, 1], ['OH', { O: 1, H: 1 }, -1], ['SCN', { S: 1, C: 1, N: 1 }, -1], ['CN', { C: 1, N: 1 }, -1]];
const group = (sym: string) => ELEMENTS[BY_SYMBOL[sym].z - 1].group;
function solveSingle(atoms: Map<string, number>, charge: number, name: string): { sym: string; state: number; count: number }[] | null {
  const fixed = new Map<string, number>(), unknown: string[] = [], els = [...atoms.keys()], metalsOnly = (except: string) => els.filter(e => e !== except).every(e => { const g = group(e); return g === 1 || g === 2 || ['Al', 'B', 'Li'].includes(e); });
  const peroxide = PEROXIDES.has(name), superox = SUPEROXIDES.has(name);
  for (const e of els) {
    const g = group(e);
    if (e === 'F') fixed.set(e, -1); else if (g === 1 && e !== 'H') fixed.set(e, 1); else if (g === 2) fixed.set(e, 2); else if (e === 'Al') fixed.set(e, 3); else if (e === 'Zn' || e === 'Cd') fixed.set(e, 2); else if (e === 'Ag') fixed.set(e, 1);
    else if (e === 'H') { if (els.length === 1) fixed.set(e, 0); else if (metalsOnly('H')) fixed.set(e, -1); else fixed.set(e, 1); }
    else if (e === 'O') { if (els.length === 1) fixed.set(e, 0); else if (peroxide) fixed.set(e, -1); else if (superox) fixed.set(e, -0.5); else if (atoms.has('F') && name === 'OF2') fixed.set(e, 2); else fixed.set(e, -2); }
    else unknown.push(e);
  }
  if (els.length === 1) return [{ sym: els[0], state: charge / atoms.get(els[0])!, count: atoms.get(els[0])! }];
  // halogens bonded to O/F are positive, otherwise −1
  for (const h of ['Cl', 'Br', 'I']) { const i = unknown.indexOf(h); if (i >= 0 && !atoms.has('O') && !atoms.has('F') && unknown.length > 1) { fixed.set(h, -1); unknown.splice(i, 1); } }
  const known = [...fixed].reduce((s, [e, v]) => s + v * atoms.get(e)!, 0);
  if (unknown.length === 0) { const total = known; if (Math.abs(total - charge) > 1e-9 && els.includes('O') && !PEROXIDES.has(name)) { /* leave */ } return [...fixed].map(([sym, state]) => ({ sym, state, count: atoms.get(sym)! })); }
  if (unknown.length === 1) { const u = unknown[0], x = (charge - known) / atoms.get(u)!; return [...fixed, [u, x] as [string, number]].map(([sym, state]) => ({ sym, state, count: atoms.get(sym)! })); }
  // several unknowns: most electronegative takes its usual negative state, the rest share the remainder
  const sorted = [...unknown].sort((a, b) => (BY_SYMBOL[b].en ?? 0) - (BY_SYMBOL[a].en ?? 0)), neg = sorted[0], negState = ({ N: -3, C: -4, S: -2, P: -3, Cl: -1, Br: -1, I: -1, Se: -2, As: -3 } as Record<string, number>)[neg] ?? -2;
  let rest = charge - known - negState * atoms.get(neg)!; const others = sorted.slice(1), tot = others.reduce((s, e) => s + atoms.get(e)!, 0);
  return [...fixed, [neg, negState] as [string, number], ...others.map(e => [e, rest / tot] as [string, number])].map(([sym, state]) => ({ sym, state, count: atoms.get(sym)! }));
}
export const fracText = (v: number): string => { if (Number.isInteger(v)) return (v > 0 ? '+' : '') + v; for (const d of [2, 3, 4, 5, 6, 8]) if (Math.abs(v * d - Math.round(v * d)) < 1e-9) { const n = Math.round(v * d), g = (a: number, b: number): number => (b ? g(b, a % b) : Math.abs(a)); const k = g(n, d); return `${n > 0 ? '+' : '−'}${Math.abs(n) / k}/${d / k}`; } return (v > 0 ? '+' : '') + v.toFixed(2); };
export function oxidationStates(formula: string): OxResult {
  const { atoms, charge } = parseFormula(formula), raw = formula.replace(/[₀-₉]/g, c => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).replace(/\^.*$|[+-]+$/g, '').replace(/\s/g, '').replace(/[·.].*$/, ''), notes: string[] = [];
  const key = [...atoms].map(([e, n]) => e + (n > 1 ? n : '')).join(''); const hasGroup = /\(/.test(raw);
  // split off known polyatomic ions when there are several unknown elements
  const ions: string[] = []; let remaining = new Map(atoms), ionCharge = 0; const results: OxResult['states'] = [];
  const twoIons = IONS.filter(([ion]) => new RegExp(`${ion}(?![a-z])`).test(raw)).length >= 2;
  if (hasGroup || twoIons || [...atoms.keys()].filter(e => !['H', 'O', 'F'].includes(e) && group(e) !== 1 && group(e) !== 2).length > 1) {
    let s = raw; for (const [ion, comp, ch] of IONS) { const re = new RegExp(`\\(${ion}\\)(\\d*)|${ion}(?![a-z])(\\d*)`, 'g'); let m: RegExpExecArray | null; let found = 0; const re2 = new RegExp(re.source, 'g'); while ((m = re2.exec(s))) { const k = Number(m[1] ?? m[2] ?? '') || 1; const trial = new Map(remaining); let okk = true; for (const [e, n] of Object.entries(comp)) { const v = (trial.get(e) ?? 0) - n * k; if (v < 0) { okk = false; break; } trial.set(e, v); } if (okk) { remaining = trial; found += k; ionCharge += ch * k; } } if (found) { ions.push(`${ion}${found > 1 ? '×' + found : ''}`); const st = solveSingle(new Map(Object.entries(comp)), ch, ion)!; for (const x of st) results.push({ sym: x.sym, state: x.state, label: `in ${ion}`, count: x.count * found }); s = s.replace(re, ''); } }
    for (const [e, n] of [...remaining]) if (n === 0) remaining.delete(e);
  }
  if (ions.length) { notes.push(`Recognised polyatomic ion${ions.length > 1 ? 's' : ''}: ${ions.join(', ')}.`); if (remaining.size) { const st = solveSingle(remaining, charge - ionCharge, '')!; for (const x of st) results.push({ sym: x.sym, state: x.state, label: '', count: x.count }); } }
  else { const st = solveSingle(atoms, charge, key)!; for (const x of st) results.push({ sym: x.sym, state: x.state, label: '', count: x.count }); }
  const sumCheck = results.reduce((s, r) => s + r.state * r.count, 0); if (Math.abs(sumCheck - charge) > 1e-6) notes.push(`Oxidation numbers add to ${sumCheck}, not the overall charge ${charge} — check the formula.`);
  if (results.some(r => !Number.isInteger(r.state))) notes.push('A fractional oxidation number is an average over atoms in different environments (for example Fe₃O₄ = Fe²⁺ + 2Fe³⁺).');
  if (PEROXIDES.has(key)) notes.push('Peroxide: oxygen is −1 (O–O bond).'); return { states: results, notes, ions };
}

// ── Electron configuration of atoms and ions ────────────────────────────
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const supNum = (n: number) => String(n).replace(/\d/g, d => SUP[+d]);
const ORDER = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p'], CAPS: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 };
export function ionConfig(z: number, charge: number): [string, number][] {
  const occ = new Map(subshells(z)); let c = charge;
  if (c > 0) while (c-- > 0) { const cand = [...occ].filter(([, n]) => n > 0).sort((a, b) => (+b[0][0] - +a[0][0]) || 'spdf'.indexOf(b[0][1]) - 'spdf'.indexOf(a[0][1]))[0]; if (!cand) return fail('That charge removes more electrons than the atom has.'); occ.set(cand[0], cand[1] - 1); }
  else while (c++ < 0) { const cand = ORDER.find(sh => (occ.get(sh) ?? 0) < CAPS[sh[1]]); if (!cand) return fail('That charge adds more electrons than the subshells can hold.'); occ.set(cand, (occ.get(cand) ?? 0) + 1); }
  return [...occ].filter(([, n]) => n > 0).sort((a, b) => (+a[0][0] - +b[0][0]) || 'spdf'.indexOf(a[0][1]) - 'spdf'.indexOf(b[0][1]));
}
export function configText(sub: [string, number][], short = true, z?: number): string {
  const text = (arr: [string, number][]) => arr.map(([s, n]) => `${s}${supNum(n)}`).join(' '); if (!short || !z) return text(sub);
  for (const [zc, name] of [[86, 'Rn'], [54, 'Xe'], [36, 'Kr'], [18, 'Ar'], [10, 'Ne'], [2, 'He']] as [number, string][]) { const core = subshells(zc).map(x => x[0]); if (core.every(sh => sub.some(([s, n]) => s === sh && n === CAPS[sh[1]]))) { const rest = sub.filter(([s]) => !core.includes(s)); return `[${name}] ${text(rest)}`.trim(); } } return text(sub);
}
export interface Orbital { subshell: string; boxes: ('↑↓' | '↑' | '↓' | '')[]; }
export function orbitalDiagram(sub: [string, number][]): Orbital[] {
  return sub.map(([sh, n]) => { const l = 'spdf'.indexOf(sh[1]), nb = 2 * l + 1, boxes: Orbital['boxes'] = Array(nb).fill(''); let left = n; for (let i = 0; i < nb && left > 0; i++, left--) boxes[i] = '↑'; for (let i = 0; i < nb && left > 0; i++, left--) boxes[i] = '↑↓'; return { subshell: sh, boxes }; });
}
export const unpaired = (orb: Orbital[]) => orb.reduce((s, o) => s + o.boxes.filter(b => b === '↑' || b === '↓').length, 0);
export interface QNumbers { n: number; l: number; ml: number; ms: number; label: string }
export function electronQuantumNumbers(sub: [string, number][]): QNumbers[] {
  const out: QNumbers[] = []; for (const o of orbitalDiagram(sub)) { const n = Number(o.subshell[0]), l = 'spdf'.indexOf(o.subshell[1]); o.boxes.forEach((b, i) => { if (b.includes('↑')) out.push({ n, l, ml: i - l, ms: 0.5, label: o.subshell }); }); o.boxes.forEach((b, i) => { if (b === '↑↓') out.push({ n, l, ml: i - l, ms: -0.5, label: o.subshell }); }); } return out; // filling order: all spin-up first (Hund), then the pairing electrons
}
export const allowedQuantum = (n: number) => Array.from({ length: n }, (_, l) => ({ l, name: 'spdfghi'[l], ml: Array.from({ length: 2 * l + 1 }, (_, i) => i - l), capacity: 2 * (2 * l + 1) }));

// ── Coordination compounds (crystal field theory) ───────────────────────
export const LIGANDS: Record<string, { name: string; charge: number; donors: number; field: number; electrons: number }> = {
  'I-': { name: 'iodido (I⁻)', charge: -1, donors: 1, field: 1, electrons: 2 }, 'Br-': { name: 'bromido (Br⁻)', charge: -1, donors: 1, field: 2, electrons: 2 }, 'S2-': { name: 'sulfido (S²⁻)', charge: -2, donors: 1, field: 3, electrons: 2 }, 'SCN-': { name: 'thiocyanato-S (SCN⁻)', charge: -1, donors: 1, field: 4, electrons: 2 }, 'Cl-': { name: 'chlorido (Cl⁻)', charge: -1, donors: 1, field: 5, electrons: 2 },
  'NO3-': { name: 'nitrato (NO₃⁻)', charge: -1, donors: 1, field: 6, electrons: 2 }, 'F-': { name: 'fluorido (F⁻)', charge: -1, donors: 1, field: 7, electrons: 2 }, 'OH-': { name: 'hydroxido (OH⁻)', charge: -1, donors: 1, field: 8, electrons: 2 }, 'C2O4 2-': { name: 'oxalato (C₂O₄²⁻)', charge: -2, donors: 2, field: 9, electrons: 4 }, 'H2O': { name: 'aqua (H₂O)', charge: 0, donors: 1, field: 10, electrons: 2 },
  'NCS-': { name: 'isothiocyanato-N (NCS⁻)', charge: -1, donors: 1, field: 11, electrons: 2 }, 'NH3': { name: 'ammine (NH₃)', charge: 0, donors: 1, field: 12, electrons: 2 }, 'en': { name: 'ethylenediamine (en)', charge: 0, donors: 2, field: 13, electrons: 4 }, 'bipy': { name: '2,2′-bipyridine (bipy)', charge: 0, donors: 2, field: 14, electrons: 4 }, 'phen': { name: '1,10-phenanthroline (phen)', charge: 0, donors: 2, field: 15, electrons: 4 }, 'NO2-': { name: 'nitrito-N (NO₂⁻)', charge: -1, donors: 1, field: 16, electrons: 2 }, 'CN-': { name: 'cyanido (CN⁻)', charge: -1, donors: 1, field: 17, electrons: 2 }, 'CO': { name: 'carbonyl (CO)', charge: 0, donors: 1, field: 18, electrons: 2 },
};
export interface CftResult { d: number; geometry: string; cn: number; spin: 'high' | 'low'; t2g: number; eg: number; unpaired: number; cfse: number; moment: number; configText: string; ligandField: number; note: string }
export function crystalField(metal: string, ox: number, ligands: { key: string; count: number }[], geometry: 'octahedral' | 'tetrahedral' | 'square-planar'): CftResult {
  const el = BY_SYMBOL[metal]; if (!el) return fail('Choose a metal.'); const cfg = ionConfig(el.z, ox), d = (cfg.find(([s]) => /d$/.test(s) && s[0] === String(el.period - 1))?.[1] ?? 0) as number; if (el.block !== 'd' && !(d > 0)) fail('Crystal field theory applies to d-block metals.');
  const L = ligands.filter(l => l.count > 0).map(l => ({ ...LIGANDS[l.key], count: l.count })); if (!L.length) fail('Add at least one ligand.'); const cn = L.reduce((s, l) => s + l.count * l.donors, 0), field = L.reduce((s, l) => s + l.field * l.count * l.donors, 0) / cn;
  const strong = field >= 12, fourth = el.period >= 5, spin: 'high' | 'low' = geometry === 'tetrahedral' ? 'high' : geometry === 'square-planar' ? 'low' : strong || fourth ? 'low' : 'high';
  let t2g = 0, eg = 0, unp = 0, cfse = 0, pairs = 0;
  if (geometry === 'octahedral') { const lowRule = spin === 'low'; if (lowRule) { t2g = Math.min(d, 6); eg = d - t2g; } else { t2g = Math.min(d, 3); eg = Math.min(Math.max(d - 3, 0), 2); t2g += Math.max(d - 5, 0); } unp = (lowRule ? (t2g <= 3 ? t2g : 6 - t2g) + (eg <= 2 ? eg : 4 - eg) : (t2g <= 3 ? t2g : 6 - t2g) + (eg <= 2 ? eg : 4 - eg)); cfse = -0.4 * t2g + 0.6 * eg; pairs = (t2g > 3 ? t2g - 3 : 0) + (eg > 2 ? eg - 2 : 0); }
  else if (geometry === 'tetrahedral') { const e = Math.min(d, 4), t = Math.max(d - 4, 0); t2g = t; eg = e; const ue = e <= 2 ? e : 4 - e, ut = t <= 3 ? t : 6 - t; unp = ue + ut; cfse = -0.6 * e + 0.4 * t; pairs = (e > 2 ? e - 2 : 0) + (t > 3 ? t - 3 : 0); }
  else { const lv = [Math.min(d, 4), Math.min(Math.max(d - 4, 0), 2), 0, 0]; const dxz = Math.min(Math.max(d - 6, 0), 2); const arr = d <= 4 ? [d, 0, 0, 0] : d <= 8 ? [4, d - 4 > 0 ? Math.min(d - 4, 4) : 0, 0, 0] : [4, 4, 0, 0]; void lv; void dxz; void arr; const filledLow = Math.min(d, 8), top = Math.max(d - 8, 0); unp = d <= 4 ? d : d <= 8 ? 0 : top === 1 ? 1 : 0; t2g = filledLow; eg = top; cfse = 0; pairs = 0; }
  const lowCount = geometry === 'octahedral' ? 'low' : spin; void lowCount;
  return { d, geometry, cn, spin, t2g, eg, unpaired: unp, cfse, moment: Math.sqrt(unp * (unp + 2)), configText: configText(cfg, true, el.z), ligandField: field, note: geometry === 'square-planar' ? 'Square-planar complexes are usually d⁸ with strong-field ligands (Pt²⁺, Pd²⁺, Ni²⁺, Au³⁺); every d-orbital but d(x²−y²) is filled.' : `${spin === 'low' ? 'Strong-field ligands (or a 4d/5d metal) give a large splitting, so electrons pair up before occupying the upper set.' : 'Weak-field ligands give a small splitting, so electrons spread out (Hund’s rule) before pairing.'} Pairing costs were counted: ${pairs} pair(s) beyond the first in each set.` };
}
export const cfseWithPairing = (r: CftResult) => ({ cfseDo: r.cfse, text: `${r.cfse.toFixed(2)} Δ${r.geometry === 'tetrahedral' ? 't' : 'o'}` });

// ── Organometallic 18-electron rule ─────────────────────────────────────
export const OM_LIGANDS: Record<string, { name: string; neutral: number; ionic: number; charge: number }> = {
  CO: { name: 'CO (carbonyl)', neutral: 2, ionic: 2, charge: 0 }, PR3: { name: 'PR₃ / PPh₃ (phosphine)', neutral: 2, ionic: 2, charge: 0 }, NH3: { name: 'NH₃ / amine', neutral: 2, ionic: 2, charge: 0 }, H2O: { name: 'H₂O', neutral: 2, ionic: 2, charge: 0 }, 'alkene': { name: 'η²-alkene (C₂H₄)', neutral: 2, ionic: 2, charge: 0 }, 'alkyne': { name: 'η²-alkyne (donates 2)', neutral: 2, ionic: 2, charge: 0 },
  H: { name: 'H (hydride)', neutral: 1, ionic: 2, charge: -1 }, Cl: { name: 'Cl / Br / I (halide)', neutral: 1, ionic: 2, charge: -1 }, CH3: { name: 'CH₃ / alkyl / aryl', neutral: 1, ionic: 2, charge: -1 }, 'allyl': { name: 'η³-allyl', neutral: 3, ionic: 4, charge: -1 }, 'Cp': { name: 'η⁵-Cp (cyclopentadienyl)', neutral: 5, ionic: 6, charge: -1 }, 'C6H6': { name: 'η⁶-arene (benzene)', neutral: 6, ionic: 6, charge: 0 }, 'butadiene': { name: 'η⁴-diene (butadiene)', neutral: 4, ionic: 4, charge: 0 }, 'COT': { name: 'η⁸-COT', neutral: 8, ionic: 10, charge: -2 },
  'NO+': { name: 'NO (linear, NO⁺)', neutral: 3, ionic: 2, charge: 1 }, 'CN': { name: 'CN⁻ (cyanide)', neutral: 1, ionic: 2, charge: -1 }, 'en': { name: 'en (bidentate amine)', neutral: 4, ionic: 4, charge: 0 }, 'dppe': { name: 'dppe (bidentate phosphine)', neutral: 4, ionic: 4, charge: 0 }, 'M=CR2': { name: '=CR₂ carbene (Fischer)', neutral: 2, ionic: 2, charge: 0 }, 'M≡CR': { name: '≡CR carbyne', neutral: 3, ionic: 4, charge: 1 },
};
export function eighteenElectron(metal: string, charge: number, ligands: { key: string; count: number }[], mmBonds = 0) {
  const el = BY_SYMBOL[metal]; if (!el || el.block !== 'd') return fail('Choose a d-block metal.'); const group = el.group!, L = ligands.filter(l => l.count > 0); if (!L.length) fail('Add at least one ligand.');
  const covalent = group + L.reduce((s, l) => s + OM_LIGANDS[l.key].neutral * l.count, 0) - charge + mmBonds, ligCharge = L.reduce((s, l) => s + OM_LIGANDS[l.key].charge * l.count, 0), ox = charge - ligCharge, d = group - ox, ionic = d + L.reduce((s, l) => s + OM_LIGANDS[l.key].ionic * l.count, 0);
  return { covalent, ionic, ox, dElectrons: d, verdict: covalent === 18 ? '18 electrons — saturated, stable' : covalent < 18 ? `${covalent} electrons — unsaturated (${18 - covalent} short); expect extra ligands, dimerisation or a metal–metal bond` : `${covalent} electrons — over 18; unusual, a ligand probably binds with fewer electrons (bent NO, slipped Cp)`, mmNeeded: Math.max(0, Math.round((18 - (covalent - mmBonds)) / 1)), group };
}
