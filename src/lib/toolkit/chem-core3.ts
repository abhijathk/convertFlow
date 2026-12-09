// Solubility, spectroscopy helpers, nomenclature, qualitative analysis scoring and the relation solver.
import { BY_SYMBOL, ELEMENTS } from './chem-data';
import { parseFormula, molarMass, ChemError, R_L_ATM, R_J, FARADAY, K_B, PLANCK, AVOGADRO } from './chem-core';
import { CATIONS, ANIONS, solubility, KSP, ISOTOPES, IR_BANDS, H_NMR, C_NMR, MS_LOSSES, POLYATOMIC, MONATOMIC_ANION, MULTIPLIER, METAL_FIXED, LATIN, ROMAN, ALKANE, type Sol, type IonTest } from './chem-data2';
const fail = (m: string): never => { throw new ChemError(m); };

// ── Solubility ──────────────────────────────────────────────────────────
const SUBD = '₀₁₂₃₄₅₆₇₈₉';
const sub = (n: number) => (n === 1 ? '' : String(n).replace(/\d/g, d => SUBD[+d]));
export function saltFormula(cat: string, an: string): string {
  const c = CATIONS.find(x => x.id === cat)!, a = ANIONS.find(x => x.id === an)!, g = (x: number, y: number): number => (y ? g(y, x % y) : x), l = (c.charge * a.charge) / g(c.charge, a.charge), nc = l / c.charge, na = l / a.charge;
  const strip = (s: string) => s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/g, ''), wrap = (s: string, n: number, poly: boolean) => (n > 1 && poly ? `(${s})${sub(n)}` : s + sub(n)), poly = (s: string) => (s.match(/[A-Z]/g) ?? []).length >= 2;
  return wrap(strip(c.label), nc, poly(strip(c.label))) + wrap(strip(a.label), na, poly(strip(a.label)));
}
export const SOL_NAME: Record<Sol, string> = { S: 'soluble', SS: 'slightly soluble', I: 'insoluble' };
export function checkSolubility(cat: string, an: string) { const r = solubility(cat, an), f = saltFormula(cat, an), plain = f.replace(/[₀-₉]/g, c => String(SUBD.indexOf(c))), k = KSP.find(x => x[0] === plain); return { result: r, formula: f, ksp: k ? k[1] : undefined, a: k?.[2], b: k?.[3] }; }
/** Molar solubility from Ksp for A_a B_b (a cations, b anions), optionally with a common ion already present (mol/L). */
export function molarSolubility(ksp: number, a: number, b: number, commonCation = 0, commonAnion = 0): number {
  const f = (s: number) => (a * s + commonCation) ** a * (b * s + commonAnion) ** b - ksp; let lo = 0, hi = 10; if (f(0) >= 0) return 0; while (f(hi) < 0 && hi < 1e6) hi *= 2; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; } return (lo + hi) / 2;
}
export const precipitates = (ksp: number, a: number, b: number, cat: number, an: number) => { const q = cat ** a * an ** b; return { q, ratio: q / ksp, precipitates: q > ksp }; };

// ── Mass spectrometry & degree of unsaturation ──────────────────────────
export interface Peak { mass: number; pct: number }
export function isotopePattern(formula: string, minPct = 0.05): { peaks: Peak[]; mono: number; avg: number } {
  const { atoms } = parseFormula(formula); let dist: Peak[] = [{ mass: 0, pct: 100 }];
  for (const [el, n] of atoms) { const iso = ISOTOPES[el]; if (!iso) fail(`Isotope data for ${el} is not included.`); for (let i = 0; i < n; i++) { const next = new Map<number, Peak>(); for (const d of dist) for (const [m, p] of iso) { const mass = d.mass + m, pct = (d.pct * p) / 100, key = Math.round(mass), cur = next.get(key); if (cur) { const tot = cur.pct + pct; cur.mass = (cur.mass * cur.pct + mass * pct) / tot; cur.pct = tot; } else next.set(key, { mass, pct }); } dist = [...next.values()].filter(p => p.pct > 1e-6); } }
  const max = Math.max(...dist.map(p => p.pct)), peaks = dist.map(p => ({ mass: p.mass, pct: (p.pct / max) * 100 })).filter(p => p.pct >= minPct).sort((a, b) => a.mass - b.mass);
  const lead = dist.reduce((a, b) => (b.pct > a.pct ? b : a));
  return { peaks, mono: lead.mass, avg: molarMass(formula).mass };
}
export function dbe(formula: string): { dbe: number; note: string } {
  const { atoms } = parseFormula(formula); const n = (e: string) => atoms.get(e) ?? 0, halogens = n('F') + n('Cl') + n('Br') + n('I'), v = (2 * n('C') + 2 + n('N') + n('P') - n('H') - halogens) / 2;
  return { dbe: v, note: v < 0 || !Number.isInteger(v) ? 'Not a neutral closed-shell molecule (check the formula).' : v === 0 ? 'Saturated, no rings.' : v === 4 ? 'Four degrees — typical of a benzene ring.' : `${v} ring(s) and/or π bond(s).` };
}
export function nPlusOne(neighbours: number[]): { name: string; lines: number[] } {
  const binom = (n: number) => Array.from({ length: n + 1 }, (_, k) => { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); return c; });
  let lines = [1]; for (const n of neighbours) { const b = binom(n), out = Array(lines.length + n).fill(0); lines.forEach((v, i) => b.forEach((c, k) => { out[i + k] += v * c; })); lines = out; }
  const names = ['singlet', 'doublet', 'triplet', 'quartet', 'quintet', 'sextet', 'septet', 'octet', 'nonet'];
  if (neighbours.length <= 1) return { name: names[lines.length - 1] ?? `${lines.length}-line multiplet`, lines };
  return { name: `multiplet (${lines.length} lines if the couplings are equal)`, lines };
}
export const assignIr = (wn: number) => IR_BANDS.filter(b => wn >= b.lo - 15 && wn <= b.hi + 15).sort((a, b) => Math.abs((a.lo + a.hi) / 2 - wn) - Math.abs((b.lo + b.hi) / 2 - wn));
export const assignH = (ppm: number) => H_NMR.filter(b => ppm >= b.lo - 0.1 && ppm <= b.hi + 0.1);
export const assignC = (ppm: number) => C_NMR.filter(b => ppm >= b.lo - 2 && ppm <= b.hi + 2);
export const assignLoss = (d: number) => MS_LOSSES.filter(([m]) => Math.abs(m - d) <= 0.5).map(x => x[1]);

// ── Inorganic nomenclature ──────────────────────────────────────────────
const NONMETALS = new Set(['H', 'B', 'C', 'N', 'O', 'F', 'Si', 'P', 'S', 'Cl', 'As', 'Se', 'Br', 'Te', 'I', 'At', 'He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn']);
const isMetal = (s: string) => !NONMETALS.has(s);
const ROOT: Record<string, string> = { H: 'hydr', O: 'ox', S: 'sulf', N: 'nitr', P: 'phosph', Cl: 'chlor', Br: 'brom', I: 'iod', F: 'fluor', C: 'carb', Se: 'selen', Te: 'tellur', As: 'arsen', Si: 'silic', B: 'bor' };
const SPECIAL: Record<string, string> = { H2O: 'water', NH3: 'ammonia', CH4: 'methane', H2O2: 'hydrogen peroxide', N2H4: 'hydrazine', PH3: 'phosphine', O3: 'ozone', H2S: 'hydrogen sulfide', HF: 'hydrogen fluoride', HCl: 'hydrogen chloride', HBr: 'hydrogen bromide', HI: 'hydrogen iodide', CO: 'carbon monoxide', CO2: 'carbon dioxide' };
const ACIDS: Record<string, string> = { HF: 'hydrofluoric acid', HCl: 'hydrochloric acid', HBr: 'hydrobromic acid', HI: 'hydroiodic acid', H2S: 'hydrosulfuric acid', HCN: 'hydrocyanic acid', HNO3: 'nitric acid', HNO2: 'nitrous acid', H2SO4: 'sulfuric acid', H2SO3: 'sulfurous acid', H3PO4: 'phosphoric acid', H3PO3: 'phosphorous acid', H2CO3: 'carbonic acid', HClO4: 'perchloric acid', HClO3: 'chloric acid', HClO2: 'chlorous acid', HClO: 'hypochlorous acid', CH3COOH: 'acetic acid', HC2H3O2: 'acetic acid', H2C2O4: 'oxalic acid', HBrO3: 'bromic acid', HIO3: 'iodic acid', H2CrO4: 'chromic acid', HMnO4: 'permanganic acid', H3BO3: 'boric acid', H2O2: 'hydrogen peroxide' };
type Unit = { text: string; count: number; kind: 'el' | 'poly'; key: string };
function tokenise(f: string): Unit[] {
  const out: Unit[] = []; let i = 0; const keys = Object.keys(POLYATOMIC).sort((a, b) => b.length - a.length);
  while (i < f.length) {
    if (f[i] === '(') { let d = 1, j = i + 1; while (j < f.length && d) { if (f[j] === '(') d++; else if (f[j] === ')') d--; j++; } const inner = f.slice(i + 1, j - 1), m = f.slice(j).match(/^\d+/); out.push({ text: inner, count: m ? Number(m[0]) : 1, kind: POLYATOMIC[inner] ? 'poly' : 'el', key: inner }); i = j + (m ? m[0].length : 0); continue; }
    const rest = f.slice(i); const afterCation = out.length > 0 && (out[0].key === 'NH4' || (out[0].kind === 'el' && isMetal(out[0].key)));
    const pk = afterCation || /^NH4/.test(rest) ? keys.find(k => { const m = rest.match(new RegExp(`^${k}(\\d*)$`)); return !!m || (k === 'NH4' && /^NH4/.test(rest)); }) : undefined;
    if (pk) { const m = rest.slice(pk.length).match(/^\d+/); out.push({ text: pk, count: m ? Number(m[0]) : 1, kind: 'poly', key: pk }); i += pk.length + (m ? m[0].length : 0); continue; }
    const m = rest.match(/^([A-Z][a-z]?)(\d*)/); if (!m || !BY_SYMBOL[m[1]]) return fail(`Could not read “${rest}” in the formula.`); out.push({ text: m[1], count: m[2] ? Number(m[2]) : 1, kind: 'el', key: m[1] }); i += m[0].length;
  }
  return out;
}
const elName = (s: string) => BY_SYMBOL[s].name.toLowerCase().replace('aluminium', 'aluminium');
const ide = (s: string) => (MONATOMIC_ANION[s] ?? ROOT[s] + 'ide');
export function nameInorganic(input: string): { name: string; type: string; steps: string[] } {
  let f = input.trim().replace(/[₀-₉]/g, c => String(SUBD.indexOf(c))).replace(/\s+/g, ''); if (!f) return fail('Enter a formula.');
  if (f.includes('·') || /\.\d*H2O$/.test(f)) { const [main, hyd] = f.split(/[·.]/); const m = hyd.match(/^(\d+)H2O$/); if (!m) return fail('Write hydrates like CuSO4·5H2O.'); const r = nameInorganic(main); return { name: `${r.name} ${MULTIPLIER[Number(m[1])]}hydrate`, type: 'hydrate', steps: [...r.steps, `${m[1]} water molecules → “${MULTIPLIER[Number(m[1])]}hydrate”.`] }; }
  if (SPECIAL[f] && !ACIDS[f]) return { name: SPECIAL[f], type: 'common name', steps: ['This compound has a common name that is used instead of a systematic one.'] };
  if (ACIDS[f]) return { name: ACIDS[f], type: 'acid', steps: [`${f} is an acid: hydrogen plus an anion.`, 'Anions ending in -ide give “hydro…ic acid”; -ate gives “…ic acid”; -ite gives “…ous acid”.'] };
  const u = tokenise(f), steps: string[] = [];
  if (u.length === 2 && u[0].kind === 'el' && !isMetal(u[0].key) && u[0].key !== 'H' && u[1].kind === 'el' && !isMetal(u[1].key) || (u.length === 2 && u[0].key === 'H' && u[1].kind === 'el' && !isMetal(u[1].key))) {
    const [a, b] = u, pa = a.count === 1 ? '' : MULTIPLIER[a.count], pb = MULTIPLIER[b.count], nb = ROOT[b.key] ? ROOT[b.key] : BY_SYMBOL[b.key].name.toLowerCase().slice(0, 4), tail = (pb.endsWith('a') || pb.endsWith('o')) && /^[ao]/.test(nb) ? pb.slice(0, -1) : pb;
    steps.push('Two nonmetals: a molecular (covalent) compound named with Greek prefixes.', `First element ${elName(a.key)}${pa ? ` with prefix “${pa}”` : ' (no “mono-” on the first element)'}.`, `Second element ends in “-ide”: ${tail}${nb}ide.`);
    return { name: `${pa}${elName(a.key)} ${tail}${nb}ide`.replace(/\s+/g, ' ').trim(), type: 'binary molecular', steps };
  }
  const first = u[0]; const catIsMetal = first.key === 'NH4' || (first.kind === 'el' && isMetal(first.key));
  if (u.length >= 2 && catIsMetal) {
    const an = u.slice(1); if (an.length !== 1) return fail('That formula has more than two parts; name each ionic part separately.'); const A = an[0], aInfo = A.kind === 'poly' ? POLYATOMIC[A.key] : { name: ide(A.key), charge: -(({ H: 1, F: 1, Cl: 1, Br: 1, I: 1, O: 2, S: 2, Se: 2, Te: 2, N: 3, P: 3, C: 4, B: 3, As: 3, Si: 4 } as Record<string, number>)[A.key] ?? 1) }, totalAnion = -aInfo.charge * A.count;
    let cat: string; if (first.key === 'NH4') { cat = 'ammonium'; steps.push('Ammonium (NH₄⁺) is a polyatomic cation.'); } else { const charge = totalAnion / first.count; if (METAL_FIXED[first.key]) cat = elName(first.key); else { if (!Number.isInteger(charge) || charge < 1 || charge > 8) return fail('That charge balance does not work out — check the formula.'); cat = `${elName(first.key)}(${ROMAN[charge]})`; steps.push(`The anion charge total is ${totalAnion}, shared by ${first.count} ${first.key} atom(s), so ${first.key} is ${charge}+ → “${ROMAN[charge]}”.`); } }
    steps.unshift('A metal (or ammonium) with a nonmetal or polyatomic ion: an ionic compound named cation first, anion second.'); return { name: `${cat} ${aInfo.name}`, type: 'ionic', steps };
  }
  return fail('Could not recognise this type of compound. Try an ionic compound (NaCl, Fe2O3, Ca(NO3)2), a molecule (CO2, N2O5), an acid (H2SO4) or a hydrate.');
}
const ANION_BY_NAME = new Map<string, { sym: string; charge: number; poly: boolean }>([...Object.entries(POLYATOMIC).filter(([, v]) => v.charge < 0).map(([k, v]) => [v.name, { sym: k, charge: v.charge, poly: true }] as [string, { sym: string; charge: number; poly: boolean }]), ...Object.entries(MONATOMIC_ANION).map(([k, v]) => [v, { sym: k, charge: -(({ H: 1, F: 1, Cl: 1, Br: 1, I: 1, O: 2, S: 2, Se: 2, Te: 2, N: 3, P: 3, C: 4, B: 3, As: 3, Si: 4 } as Record<string, number>)[k] ?? 1), poly: false }] as [string, { sym: string; charge: number; poly: boolean }])]);
export function formulaFromName(name: string): { formula: string; steps: string[] } {
  const n = name.trim().toLowerCase().replace(/\s+/g, ' '); if (!n) return fail('Enter a compound name.');
  for (const [f, nm] of Object.entries(ACIDS)) if (nm === n) return { formula: f, steps: ['Common acid name.'] }; for (const [f, nm] of Object.entries(SPECIAL)) if (nm === n) return { formula: f, steps: ['Common name.'] };
  const words = n.split(' '); if (words.length === 2 && /^(mono|di|tri|tetra|penta|hexa|hepta|octa|nona|deca)?/.test(words[0]) && MULTIPLIER.some(p => p && (words[0].startsWith(p) || words[1].startsWith(p)))) {
    const take = (w: string, isSecond: boolean) => { let k = 1, rest = w; for (let i = MULTIPLIER.length - 1; i >= 1; i--) { const P = MULTIPLIER[i]; if (w.startsWith(P)) { k = i; rest = w.slice(P.length); break; } if (/[ao]$/.test(P) && w.startsWith(P.slice(0, -1)) && /^[aeiou]/.test(w.slice(P.length - 1))) { k = i; rest = w.slice(P.length - 1); break; } } if (isSecond) rest = rest.replace(/^(a|o)(?=[aeiou])/, '').replace(/ide$/, ''); return { k, rest }; };
    const a = take(words[0], false), b = take(words[1], true); const symA = ELEMENTS.find(e => e.name.toLowerCase() === a.rest)?.sym, symB = Object.entries(ROOT).find(([, r]) => b.rest.startsWith(r) || b.rest === r.replace(/.$/, ''))?.[0] ?? (b.rest === 'ox' || b.rest === 'x' ? 'O' : undefined);
    const sB = symB ?? (b.rest.startsWith('ox') ? 'O' : undefined); if (symA && sB) return { formula: `${symA}${a.k > 1 ? a.k : ''}${sB}${b.k > 1 ? b.k : ''}`, steps: ['Greek prefixes give the number of each atom.'] };
  }
  const m = n.match(/^(.+?)\(([ivx]+)\)\s+(.+)$/i), catName = m ? m[1] : words[0], roman = m ? ROMAN.indexOf(m[2].toUpperCase()) : 0, anName = m ? m[3] : words.slice(1).join(' ');
  let cat: { sym: string; charge: number; poly: boolean } | undefined; if (catName === 'ammonium') cat = { sym: 'NH4', charge: 1, poly: true }; else { const e = ELEMENTS.find(x => x.name.toLowerCase() === catName || (catName === 'aluminum' && x.sym === 'Al')); if (e) cat = { sym: e.sym, charge: roman || METAL_FIXED[e.sym] || 0, poly: false }; }
  const an = ANION_BY_NAME.get(anName); if (!cat || !an) return fail('Name not recognised. Try “sodium chloride”, “iron(III) oxide”, “calcium nitrate” or “diphosphorus pentoxide”.'); if (!cat.charge) return fail(`${catName} has several possible charges — write it with a Roman numeral, e.g. ${catName}(II).`);
  const g = (x: number, y: number): number => (y ? g(y, x % y) : x), c = cat.charge, a = -an.charge, l = (c * a) / g(c, a), nc = l / c, na = l / a, wrap = (s: string, k: number, poly: boolean) => (k > 1 && poly ? `(${s})${k}` : s + (k > 1 ? k : ''));
  return { formula: wrap(cat.sym, nc, cat.poly) + wrap(an.sym, na, an.poly), steps: [`${cat.sym} is ${c}+ and ${an.sym} is ${a}−.`, `Criss-cross to balance charge: ${nc} cation(s) and ${na} anion(s).`] };
}
export function complexName(metal: string, ox: number, ligands: { name: string; count: number; charge: number; bidentate: boolean }[], complexCharge: number): string {
  const poly = ['bis', 'tris', 'tetrakis', 'pentakis', 'hexakis'], simple = ['', 'di', 'tri', 'tetra', 'penta', 'hexa'], ordered = [...ligands].sort((a, b) => a.name.replace(/^(bis|tris|di|tri|tetra|penta|hexa)/, '').localeCompare(b.name.replace(/^(bis|tris|di|tri|tetra|penta|hexa)/, '')));
  const lig = ordered.map(l => { const complexLigand = /[\s()]|ethylene|bipy|phen|oxalat/.test(l.name) || l.bidentate; const pre = l.count === 1 ? '' : complexLigand ? poly[l.count - 2] : simple[l.count - 1]; return complexLigand && l.count > 1 ? `${pre}(${l.name})` : `${pre}${l.name}`; }).join('');
  const el = BY_SYMBOL[metal], anionic = complexCharge < 0, base = anionic ? (LATIN[metal] ? LATIN[metal] + 'ate' : el.name.toLowerCase() + 'ate') : el.name.toLowerCase();
  return `${lig}${base}(${ROMAN[ox] ?? ox})`;
}
// ── Simple organic names ────────────────────────────────────────────────
export interface OrganicSpec { chain: number; bond: 'single' | 'double' | 'triple'; bondAt: number; group: 'none' | 'alcohol' | 'aldehyde' | 'ketone' | 'acid' | 'amine'; groupAt: number; subs: { at: number; kind: string }[] }
const SUBNAME: Record<string, { name: string; smiles: string }> = { methyl: { name: 'methyl', smiles: 'C' }, ethyl: { name: 'ethyl', smiles: 'CC' }, propyl: { name: 'propyl', smiles: 'CCC' }, chloro: { name: 'chloro', smiles: 'Cl' }, bromo: { name: 'bromo', smiles: 'Br' }, fluoro: { name: 'fluoro', smiles: 'F' }, iodo: { name: 'iodo', smiles: 'I' }, hydroxy: { name: 'hydroxy', smiles: 'O' }, amino: { name: 'amino', smiles: 'N' }, nitro: { name: 'nitro', smiles: '[N+](=O)[O-]' } };
export function buildOrganic(s: OrganicSpec): { name: string; smiles: string } {
  const n = s.chain; if (!(n >= 1 && n <= 20)) return fail('Chain length must be 1–20.'); const unsat = s.bond !== 'single';
  if (unsat && n < 2) return fail('A double or triple bond needs at least 2 carbons.'); if (unsat && (s.bondAt < 1 || s.bondAt >= n)) return fail(`The ${s.bond} bond position must be from 1 to ${n - 1}.`);
  const terminal = s.group === 'aldehyde' || s.group === 'acid', hasGroup = s.group !== 'none'; if (hasGroup && !terminal && (s.groupAt < 1 || s.groupAt > n)) return fail('The functional group position is outside the chain.');
  if (s.group === 'ketone' && (s.groupAt === 1 || s.groupAt === n)) return fail('A ketone carbonyl cannot be at the end of the chain (that would be an aldehyde).'); if (s.group === 'ketone' && n < 3) return fail('A ketone needs at least 3 carbons.');
  for (const x of s.subs) { if (!SUBNAME[x.kind]) return fail(`Unknown substituent “${x.kind}”.`); if (x.at < 1 || x.at > n) return fail('A substituent position is outside the chain.'); }
  // when the group is terminal it sits on carbon 1 of the numbering; otherwise pick the direction with the lowest locants
  const fwd = (p: number) => p, rev = (p: number) => n + 1 - p;
  const key = (f: (p: number) => number) => [hasGroup && !terminal ? f(s.groupAt) : 0, unsat ? Math.min(f(s.bondAt), f(s.bondAt + 1)) : 0, ...s.subs.map(x => f(x.at)).sort((a, b) => a - b)];
  const alpha = (f: (p: number) => number) => [...s.subs].sort((a, b) => SUBNAME[a.kind].name.localeCompare(SUBNAME[b.kind].name)).map(x => f(x.at)), k1 = [...key(fwd), ...alpha(fwd)], k2 = [...key(rev), ...alpha(rev)]; let useRev = false; for (let i = 0; i < k1.length; i++) { if (k2[i] < k1[i]) { useRev = true; break; } if (k2[i] > k1[i]) break; } const N = terminal ? fwd : useRev ? rev : fwd;
  const bondLoc = unsat ? Math.min(N(s.bondAt), N(s.bondAt + 1)) : 0, gLoc = hasGroup && !terminal ? N(s.groupAt) : 1, ene = s.bond === 'double' ? 'en' : 'yn', stem = ALKANE[n - 1];
  const groups = new Map<string, number[]>(); for (const x of s.subs) { const k = SUBNAME[x.kind].name; groups.set(k, [...(groups.get(k) ?? []), N(x.at)].sort((a, b) => a - b)); }
  const prefix = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, locs]) => `${locs.join(',')}-${locs.length > 1 ? MULTIPLIER[locs.length] : ''}${k}`).join('-');
  let parent: string; const needBondLoc = unsat && (n > 3 || hasGroup);
  if (!hasGroup) parent = unsat ? `${stem}${n > 3 ? `-${bondLoc}-` : ''}${ene}e` : `${stem}ane`;
  else { const infix = unsat ? `${needBondLoc ? `-${bondLoc}-` : ''}${ene}` : 'an', suffix = ({ alcohol: 'ol', amine: 'amine', ketone: 'one', aldehyde: 'al', acid: 'oic acid' } as Record<string, string>)[s.group];
    const needGroupLoc = !terminal && ((s.group === 'ketone' && n > 4) || ((s.group === 'alcohol' || s.group === 'amine') && n > 2) || (unsat && s.group === 'ketone'));
    parent = `${stem}${infix}${needGroupLoc ? `-${gLoc}-` : ''}${suffix}`.replace(/-(?=ol|one|amine)/, (m) => m); parent = needBondLoc && !needGroupLoc ? parent : parent; }
  // SMILES in input numbering
  const attach: string[][] = Array.from({ length: n }, () => []); for (const x of s.subs) attach[x.at - 1].push(SUBNAME[x.kind].smiles);
  if (hasGroup) { const idx = terminal ? 0 : s.groupAt - 1; if (s.group === 'alcohol') attach[idx].push('O'); else if (s.group === 'amine') attach[idx].push('N'); else if (s.group === 'ketone' || s.group === 'aldehyde') attach[idx].push('=O'); else attach[idx].push('=O', 'O'); }
  let sm = ''; for (let i = 0; i < n; i++) { sm += 'C' + attach[i].map(a => `(${a})`).join(''); if (i < n - 1) sm += i + 1 === s.bondAt && unsat ? (s.bond === 'double' ? '=' : '#') : ''; }
  return { name: `${prefix}${parent}`, smiles: sm };
}

// ── Qualitative analysis scoring ────────────────────────────────────────
export const FLAME: Record<string, string[]> = { 'Na⁺': ['yellow'], 'K⁺': ['lilac'], 'Ca²⁺': ['brick'], 'Sr²⁺': ['crimson'], 'Ba²⁺': ['green'], 'Cu²⁺': ['bluegreen'], 'Li⁺': ['crimson'] };
export interface CationObs { flame?: string; soln?: string; naoh?: string; nh3?: string }
export const CATION_CODES: Record<string, { soln: string[]; naoh: string[]; nh3: string[] }> = {
  'NH₄⁺': { soln: ['colourless'], naoh: ['none', 'gas'], nh3: ['none'] }, 'Na⁺': { soln: ['colourless'], naoh: ['none'], nh3: ['none'] }, 'K⁺': { soln: ['colourless'], naoh: ['none'], nh3: ['none'] }, 'Ca²⁺': { soln: ['colourless'], naoh: ['white-insol', 'none'], nh3: ['none', 'white-insol'] }, 'Sr²⁺': { soln: ['colourless'], naoh: ['white-insol', 'none'], nh3: ['none'] }, 'Ba²⁺': { soln: ['colourless'], naoh: ['none'], nh3: ['none'] },
  'Mg²⁺': { soln: ['colourless'], naoh: ['white-insol'], nh3: ['white-insol'] }, 'Al³⁺': { soln: ['colourless'], naoh: ['white-sol'], nh3: ['white-insol'] }, 'Zn²⁺': { soln: ['colourless'], naoh: ['white-sol'], nh3: ['white-sol'] }, 'Pb²⁺': { soln: ['colourless'], naoh: ['white-sol'], nh3: ['white-insol'] }, 'Cu²⁺': { soln: ['blue'], naoh: ['blue'], nh3: ['blue-sol'] }, 'Fe²⁺': { soln: ['green'], naoh: ['green'], nh3: ['green-insol'] }, 'Fe³⁺': { soln: ['yellow'], naoh: ['redbrown'], nh3: ['redbrown'] },
  'Cr³⁺': { soln: ['green', 'violet'], naoh: ['green-sol', 'green'], nh3: ['green-insol'] }, 'Mn²⁺': { soln: ['pink', 'colourless'], naoh: ['white-insol', 'brown'], nh3: ['white-insol'] }, 'Ni²⁺': { soln: ['green'], naoh: ['green'], nh3: ['blue-sol', 'green'] }, 'Co²⁺': { soln: ['pink'], naoh: ['blue', 'pink'], nh3: ['blue-sol'] }, 'Ag⁺': { soln: ['colourless'], naoh: ['brown'], nh3: ['brown-sol'] }, 'Cd²⁺': { soln: ['colourless'], naoh: ['white-insol'], nh3: ['white-sol'] }, 'Hg²⁺': { soln: ['colourless'], naoh: ['yellow'], nh3: ['white-insol'] },
};
export function scoreCations(obs: CationObs): { ion: string; score: number; max: number; why: string[]; against: string[] }[] {
  return CATION_TESTS_LIST().map(t => { const c = CATION_CODES[t.ion]; let score = 0, max = 0; const why: string[] = [], against: string[] = []; const fl = FLAME[t.ion] ?? ['none'];
    if (obs.flame) { max++; if (fl.includes(obs.flame) || (obs.flame === 'none' && !FLAME[t.ion])) { score++; why.push(obs.flame === 'none' ? 'no flame colour' : `flame colour ${obs.flame}`); } else against.push(`flame test should be ${fl[0] === 'none' ? 'colourless' : fl[0]}`); }
    if (obs.soln) { max++; if (c.soln.includes(obs.soln)) { score++; why.push(`${obs.soln} solution`); } else against.push(`solution is usually ${c.soln[0]}`); }
    if (obs.naoh) { max++; if (c.naoh.includes(obs.naoh)) { score++; why.push(`NaOH result “${obs.naoh}”`); } else against.push(`NaOH usually gives “${c.naoh[0]}”`); }
    if (obs.nh3) { max++; if (c.nh3.includes(obs.nh3)) { score++; why.push(`NH₃ result “${obs.nh3}”`); } else against.push(`NH₃ usually gives “${c.nh3[0]}”`); }
    return { ion: t.ion, score, max, why, against }; }).filter(x => x.max > 0).sort((a, b) => b.score / b.max - a.score / a.max || b.score - a.score);
}
import { CATION_TESTS } from './chem-data2';
const CATION_TESTS_LIST = (): IonTest[] => CATION_TESTS;
export interface AnionObs { dilAcid?: string; concAcid?: string; agno3?: string; bacl2?: string }
export const ANION_CODES: Record<string, { dil: string[]; conc: string[]; ag: string[]; ba: string[] }> = {
  'CO₃²⁻': { dil: ['co2'], conc: ['none', 'co2'], ag: ['white-sol-acid'], ba: ['white-sol-acid'] }, 'HCO₃⁻': { dil: ['co2'], conc: ['none', 'co2'], ag: ['none', 'white-sol-acid'], ba: ['none'] }, 'SO₃²⁻': { dil: ['so2'], conc: ['so2'], ag: ['white-black'], ba: ['white-sol-acid'] }, 'S²⁻': { dil: ['h2s'], conc: ['h2s'], ag: ['black'], ba: ['none'] }, 'NO₂⁻': { dil: ['no2'], conc: ['no2'], ag: ['white-sol-acid', 'none'], ba: ['none'] },
  'Cl⁻': { dil: ['none'], conc: ['hcl'], ag: ['white-sol-nh3'], ba: ['none'] }, 'Br⁻': { dil: ['none'], conc: ['br2'], ag: ['cream'], ba: ['none'] }, 'I⁻': { dil: ['none'], conc: ['i2'], ag: ['yellow-insol'], ba: ['none'] }, 'NO₃⁻': { dil: ['none'], conc: ['no2', 'none'], ag: ['none'], ba: ['none'] }, 'SO₄²⁻': { dil: ['none'], conc: ['none'], ag: ['none', 'white-sol-acid'], ba: ['white-insol-acid'] },
  'PO₄³⁻': { dil: ['none'], conc: ['none'], ag: ['yellow-sol-acid'], ba: ['white-sol-acid'] }, 'CH₃COO⁻': { dil: ['vinegar'], conc: ['vinegar'], ag: ['none', 'white-sol-acid'], ba: ['none'] }, 'C₂O₄²⁻': { dil: ['none'], conc: ['co2'], ag: ['white-sol-acid'], ba: ['white-sol-acid'] }, 'CrO₄²⁻': { dil: ['none'], conc: ['none'], ag: ['brickred'], ba: ['yellow'] }, 'F⁻': { dil: ['none'], conc: ['hf'], ag: ['none'], ba: ['white-sol-acid'] },
};
export function scoreAnions(obs: AnionObs) {
  return Object.entries(ANION_CODES).map(([ion, c]) => { let score = 0, max = 0; const why: string[] = [], against: string[] = [];
    const chk = (v: string | undefined, ok: string[], label: string) => { if (!v) return; max++; if (ok.includes(v)) { score++; why.push(`${label} “${v}”`); } else against.push(`${label} should be “${ok[0]}”`); };
    chk(obs.dilAcid, c.dil, 'dilute acid'); chk(obs.concAcid, c.conc, 'conc. H₂SO₄'); chk(obs.agno3, c.ag, 'AgNO₃'); chk(obs.bacl2, c.ba, 'BaCl₂'); return { ion, score, max, why, against }; }).filter(x => x.max > 0).sort((a, b) => b.score / b.max - a.score / a.max || b.score - a.score);
}

// ── Relation solver ─────────────────────────────────────────────────────
export interface Relation { id: string; name: string; eq: string; group: string; vars: { k: string; label: string; unit: string; def?: number; positive?: boolean }[]; f: (v: Record<string, number>) => number }
const R = R_L_ATM;
export const RELATIONS: Relation[] = [
  { id: 'ideal', group: 'Gases', name: 'Ideal gas law', eq: 'PV = nRT', vars: [{ k: 'P', label: 'Pressure', unit: 'atm', def: 1, positive: true }, { k: 'V', label: 'Volume', unit: 'L', positive: true }, { k: 'n', label: 'Amount', unit: 'mol', def: 1, positive: true }, { k: 'T', label: 'Temperature', unit: 'K', def: 273.15, positive: true }], f: v => v.P * v.V - v.n * R * v.T },
  { id: 'boyle', group: 'Gases', name: 'Boyle’s law', eq: 'P₁V₁ = P₂V₂', vars: [{ k: 'P1', label: 'Initial pressure', unit: 'any', positive: true }, { k: 'V1', label: 'Initial volume', unit: 'any', positive: true }, { k: 'P2', label: 'Final pressure', unit: 'same as P₁', positive: true }, { k: 'V2', label: 'Final volume', unit: 'same as V₁', positive: true }], f: v => v.P1 * v.V1 - v.P2 * v.V2 },
  { id: 'charles', group: 'Gases', name: 'Charles’s law', eq: 'V₁/T₁ = V₂/T₂', vars: [{ k: 'V1', label: 'Initial volume', unit: 'any', positive: true }, { k: 'T1', label: 'Initial temperature', unit: 'K', positive: true }, { k: 'V2', label: 'Final volume', unit: 'same', positive: true }, { k: 'T2', label: 'Final temperature', unit: 'K', positive: true }], f: v => v.V1 / v.T1 - v.V2 / v.T2 },
  { id: 'gaylussac', group: 'Gases', name: 'Gay-Lussac’s law', eq: 'P₁/T₁ = P₂/T₂', vars: [{ k: 'P1', label: 'Initial pressure', unit: 'any', positive: true }, { k: 'T1', label: 'Initial temperature', unit: 'K', positive: true }, { k: 'P2', label: 'Final pressure', unit: 'same', positive: true }, { k: 'T2', label: 'Final temperature', unit: 'K', positive: true }], f: v => v.P1 / v.T1 - v.P2 / v.T2 },
  { id: 'density', group: 'Gases', name: 'Gas density', eq: 'ρ = PM / RT', vars: [{ k: 'rho', label: 'Density', unit: 'g/L', positive: true }, { k: 'P', label: 'Pressure', unit: 'atm', def: 1, positive: true }, { k: 'M', label: 'Molar mass', unit: 'g/mol', positive: true }, { k: 'T', label: 'Temperature', unit: 'K', def: 273.15, positive: true }], f: v => v.rho - (v.P * v.M) / (R * v.T) },
  { id: 'molarity', group: 'Solutions', name: 'Molarity', eq: 'M = n / V', vars: [{ k: 'M', label: 'Molarity', unit: 'mol/L', positive: true }, { k: 'n', label: 'Amount', unit: 'mol', positive: true }, { k: 'V', label: 'Volume', unit: 'L', positive: true }], f: v => v.M - v.n / v.V },
  { id: 'molesmass', group: 'Basics', name: 'Moles, mass and molar mass', eq: 'n = m / M', vars: [{ k: 'n', label: 'Amount', unit: 'mol', positive: true }, { k: 'm', label: 'Mass', unit: 'g', positive: true }, { k: 'M', label: 'Molar mass', unit: 'g/mol', positive: true }], f: v => v.n - v.m / v.M },
  { id: 'density2', group: 'Basics', name: 'Density', eq: 'ρ = m / V', vars: [{ k: 'rho', label: 'Density', unit: 'g/mL', positive: true }, { k: 'm', label: 'Mass', unit: 'g', positive: true }, { k: 'V', label: 'Volume', unit: 'mL', positive: true }], f: v => v.rho - v.m / v.V },
  { id: 'dilution', group: 'Solutions', name: 'Dilution', eq: 'C₁V₁ = C₂V₂', vars: [{ k: 'C1', label: 'Initial concentration', unit: 'any', positive: true }, { k: 'V1', label: 'Initial volume', unit: 'any', positive: true }, { k: 'C2', label: 'Final concentration', unit: 'same as C₁', positive: true }, { k: 'V2', label: 'Final volume', unit: 'same as V₁', positive: true }], f: v => v.C1 * v.V1 - v.C2 * v.V2 },
  { id: 'yield', group: 'Basics', name: 'Percent yield', eq: '% yield = actual / theoretical × 100', vars: [{ k: 'pct', label: 'Percent yield', unit: '%', positive: true }, { k: 'act', label: 'Actual yield', unit: 'g', positive: true }, { k: 'theo', label: 'Theoretical yield', unit: 'g', positive: true }], f: v => v.pct - (v.act / v.theo) * 100 },
  { id: 'heat', group: 'Thermochemistry', name: 'Heat transfer', eq: 'q = m c ΔT', vars: [{ k: 'q', label: 'Heat', unit: 'J' }, { k: 'm', label: 'Mass', unit: 'g', positive: true }, { k: 'c', label: 'Specific heat', unit: 'J/g·°C', def: 4.184, positive: true }, { k: 'dT', label: 'Temperature change', unit: '°C' }], f: v => v.q - v.m * v.c * v.dT },
  { id: 'gibbs', group: 'Thermochemistry', name: 'Gibbs energy', eq: 'ΔG = ΔH − TΔS', vars: [{ k: 'dG', label: 'ΔG', unit: 'kJ/mol' }, { k: 'dH', label: 'ΔH', unit: 'kJ/mol' }, { k: 'T', label: 'Temperature', unit: 'K', positive: true }, { k: 'dS', label: 'ΔS', unit: 'J/mol·K' }], f: v => v.dG - (v.dH - (v.T * v.dS) / 1000) },
  { id: 'gibbsK', group: 'Thermochemistry', name: 'ΔG° and K', eq: 'ΔG° = −RT ln K', vars: [{ k: 'dG', label: 'ΔG°', unit: 'kJ/mol' }, { k: 'T', label: 'Temperature', unit: 'K', def: 298.15, positive: true }, { k: 'K', label: 'Equilibrium constant', unit: '', positive: true }], f: v => v.dG * 1000 + R_J * v.T * Math.log(v.K) },
  { id: 'nernst', group: 'Electrochemistry', name: 'Nernst equation', eq: 'E = E° − (RT/nF) ln Q', vars: [{ k: 'E', label: 'Cell potential', unit: 'V' }, { k: 'E0', label: 'Standard potential', unit: 'V' }, { k: 'n', label: 'Electrons', unit: '', def: 2, positive: true }, { k: 'Q', label: 'Reaction quotient', unit: '', positive: true }, { k: 'T', label: 'Temperature', unit: 'K', def: 298.15, positive: true }], f: v => v.E - (v.E0 - ((R_J * v.T) / (v.n * FARADAY)) * Math.log(v.Q)) },
  { id: 'ph', group: 'Acids & bases', name: 'pH', eq: 'pH = −log₁₀[H⁺]', vars: [{ k: 'pH', label: 'pH', unit: '' }, { k: 'H', label: '[H⁺]', unit: 'mol/L', positive: true }], f: v => v.pH + Math.log10(v.H) },
  { id: 'hh', group: 'Acids & bases', name: 'Henderson–Hasselbalch', eq: 'pH = pKa + log([A⁻]/[HA])', vars: [{ k: 'pH', label: 'pH', unit: '' }, { k: 'pKa', label: 'pKa', unit: '' }, { k: 'A', label: '[A⁻]', unit: 'mol/L', positive: true }, { k: 'HA', label: '[HA]', unit: 'mol/L', positive: true }], f: v => v.pH - (v.pKa + Math.log10(v.A / v.HA)) },
  { id: 'kw', group: 'Acids & bases', name: 'Ka, pKa and conjugate Kb', eq: 'Ka × Kb = 1.0×10⁻¹⁴', vars: [{ k: 'Ka', label: 'Ka', unit: '', positive: true }, { k: 'Kb', label: 'Kb', unit: '', positive: true }], f: v => v.Ka * v.Kb - 1e-14 },
  { id: 'beer', group: 'Spectroscopy', name: 'Beer–Lambert law', eq: 'A = ε b c', vars: [{ k: 'A', label: 'Absorbance', unit: '', positive: true }, { k: 'eps', label: 'Molar absorptivity ε', unit: 'L/mol·cm', positive: true }, { k: 'b', label: 'Path length', unit: 'cm', def: 1, positive: true }, { k: 'c', label: 'Concentration', unit: 'mol/L', positive: true }], f: v => v.A - v.eps * v.b * v.c },
  { id: 'photon', group: 'Spectroscopy', name: 'Photon energy', eq: 'E = hc/λ', vars: [{ k: 'E', label: 'Energy', unit: 'J', positive: true }, { k: 'lam', label: 'Wavelength', unit: 'nm', positive: true }], f: v => v.E - (PLANCK * 299792458) / (v.lam * 1e-9) },
  { id: 'arrhenius', group: 'Kinetics', name: 'Arrhenius equation', eq: 'k = A e^(−Ea/RT)', vars: [{ k: 'k', label: 'Rate constant', unit: '', positive: true }, { k: 'A', label: 'Pre-exponential factor', unit: 'same as k', positive: true }, { k: 'Ea', label: 'Activation energy', unit: 'kJ/mol', positive: true }, { k: 'T', label: 'Temperature', unit: 'K', def: 298.15, positive: true }], f: v => Math.log(v.k) - (Math.log(v.A) - (v.Ea * 1000) / (R_J * v.T)) },
  { id: 'arrhenius2', group: 'Kinetics', name: 'Arrhenius, two temperatures', eq: 'ln(k₂/k₁) = (Ea/R)(1/T₁ − 1/T₂)', vars: [{ k: 'k1', label: 'k at T₁', unit: '', positive: true }, { k: 'k2', label: 'k at T₂', unit: 'same', positive: true }, { k: 'T1', label: 'T₁', unit: 'K', def: 298.15, positive: true }, { k: 'T2', label: 'T₂', unit: 'K', def: 308.15, positive: true }, { k: 'Ea', label: 'Activation energy', unit: 'kJ/mol', positive: true }], f: v => Math.log(v.k2 / v.k1) - ((v.Ea * 1000) / R_J) * (1 / v.T1 - 1 / v.T2) },
  { id: 'first', group: 'Kinetics', name: 'First-order decay', eq: '[A] = [A]₀ e^(−kt)', vars: [{ k: 'A', label: '[A] at time t', unit: 'any', positive: true }, { k: 'A0', label: '[A]₀', unit: 'same', positive: true }, { k: 'k', label: 'Rate constant', unit: '1/time', positive: true }, { k: 't', label: 'Time', unit: 'time', positive: true }], f: v => Math.log(v.A) - (Math.log(v.A0) - v.k * v.t) },
  { id: 'halflife', group: 'Kinetics', name: 'First-order half-life', eq: 't½ = ln 2 / k', vars: [{ k: 'th', label: 'Half-life', unit: 'time', positive: true }, { k: 'k', label: 'Rate constant', unit: '1/time', positive: true }], f: v => v.th - Math.LN2 / v.k },
  { id: 'second', group: 'Kinetics', name: 'Second-order integrated rate', eq: '1/[A] = 1/[A]₀ + kt', vars: [{ k: 'A', label: '[A] at time t', unit: 'M', positive: true }, { k: 'A0', label: '[A]₀', unit: 'M', positive: true }, { k: 'k', label: 'Rate constant', unit: '1/M·time', positive: true }, { k: 't', label: 'Time', unit: 'time', positive: true }], f: v => 1 / v.A - (1 / v.A0 + v.k * v.t) },
  { id: 'clausius', group: 'Thermochemistry', name: 'Clausius–Clapeyron', eq: 'ln(P₂/P₁) = (ΔHvap/R)(1/T₁ − 1/T₂)', vars: [{ k: 'P1', label: 'P₁', unit: 'any', positive: true }, { k: 'P2', label: 'P₂', unit: 'same', positive: true }, { k: 'T1', label: 'T₁', unit: 'K', positive: true }, { k: 'T2', label: 'T₂', unit: 'K', positive: true }, { k: 'dH', label: 'ΔHvap', unit: 'kJ/mol', positive: true }], f: v => Math.log(v.P2 / v.P1) - ((v.dH * 1000) / R_J) * (1 / v.T1 - 1 / v.T2) },
  { id: 'raoult', group: 'Solutions', name: 'Raoult’s law', eq: 'P = x·P°', vars: [{ k: 'P', label: 'Vapour pressure of solution', unit: 'any', positive: true }, { k: 'x', label: 'Mole fraction of solvent', unit: '', positive: true }, { k: 'P0', label: 'Pure solvent vapour pressure', unit: 'same', positive: true }], f: v => v.P - v.x * v.P0 },
  { id: 'osmotic', group: 'Solutions', name: 'Osmotic pressure', eq: 'Π = iMRT', vars: [{ k: 'pi', label: 'Osmotic pressure', unit: 'atm', positive: true }, { k: 'i', label: 'van’t Hoff factor', unit: '', def: 1, positive: true }, { k: 'M', label: 'Molarity', unit: 'mol/L', positive: true }, { k: 'T', label: 'Temperature', unit: 'K', def: 298.15, positive: true }], f: v => v.pi - v.i * v.M * R * v.T },
  { id: 'bp', group: 'Solutions', name: 'Boiling-point elevation', eq: 'ΔTb = i·Kb·m', vars: [{ k: 'dT', label: 'ΔTb', unit: '°C', positive: true }, { k: 'i', label: 'van’t Hoff factor', unit: '', def: 1, positive: true }, { k: 'Kb', label: 'Kb', unit: '°C·kg/mol', def: 0.512, positive: true }, { k: 'm', label: 'Molality', unit: 'mol/kg', positive: true }], f: v => v.dT - v.i * v.Kb * v.m },
  { id: 'fp', group: 'Solutions', name: 'Freezing-point depression', eq: 'ΔTf = i·Kf·m', vars: [{ k: 'dT', label: 'ΔTf', unit: '°C', positive: true }, { k: 'i', label: 'van’t Hoff factor', unit: '', def: 1, positive: true }, { k: 'Kf', label: 'Kf', unit: '°C·kg/mol', def: 1.86, positive: true }, { k: 'm', label: 'Molality', unit: 'mol/kg', positive: true }], f: v => v.dT - v.i * v.Kf * v.m },
  { id: 'faraday', group: 'Electrochemistry', name: 'Faraday’s law', eq: 'm = I t M / (n F)', vars: [{ k: 'm', label: 'Mass deposited', unit: 'g', positive: true }, { k: 'I', label: 'Current', unit: 'A', positive: true }, { k: 't', label: 'Time', unit: 's', positive: true }, { k: 'M', label: 'Molar mass', unit: 'g/mol', positive: true }, { k: 'n', label: 'Electrons per ion', unit: '', def: 2, positive: true }], f: v => v.m - (v.I * v.t * v.M) / (v.n * FARADAY) },
  { id: 'bohr', group: 'Atomic structure', name: 'Bohr / Rydberg energy', eq: 'E = −13.6 eV / n²', vars: [{ k: 'E', label: 'Energy', unit: 'eV' }, { k: 'n', label: 'Level n', unit: '', positive: true }], f: v => v.E + 13.6057 / (v.n * v.n) },
  { id: 'debroglie', group: 'Atomic structure', name: 'de Broglie wavelength', eq: 'λ = h / (m v)', vars: [{ k: 'lam', label: 'Wavelength', unit: 'm', positive: true }, { k: 'm', label: 'Mass', unit: 'kg', positive: true }, { k: 'v', label: 'Speed', unit: 'm/s', positive: true }], f: v => v.lam - PLANCK / (v.m * v.v) },
  { id: 'avogadro', group: 'Basics', name: 'Particles in a sample', eq: 'N = n × Nₐ', vars: [{ k: 'N', label: 'Particles', unit: '', positive: true }, { k: 'n', label: 'Amount', unit: 'mol', positive: true }], f: v => v.N - v.n * AVOGADRO },
  { id: 'boltz', group: 'Basics', name: 'Boltzmann factor', eq: 'ratio = e^(−ΔE / kT)', vars: [{ k: 'r', label: 'Population ratio', unit: '', positive: true }, { k: 'dE', label: 'Energy gap', unit: 'J', positive: true }, { k: 'T', label: 'Temperature', unit: 'K', def: 298.15, positive: true }], f: v => Math.log(v.r) + v.dE / (K_B * v.T) },
];
/** Solve the one blank variable of a relation numerically (scans positive and negative ranges for a sign change, then bisects). */
export function solveRelation(rel: Relation, known: Record<string, number | undefined>): { key: string; value: number } {
  const blanks = rel.vars.filter(v => known[v.k] === undefined || Number.isNaN(known[v.k] as number)); if (blanks.length !== 1) return fail(blanks.length === 0 ? 'Leave exactly one value blank — that is the one to solve for.' : `Fill in all but one value (still blank: ${blanks.map(b => b.label).join(', ')}).`);
  const target = blanks[0], base = { ...known } as Record<string, number>; const g = (x: number) => { base[target.k] = x; const y = rel.f(base); return Number.isFinite(y) ? y : NaN; };
  const cands: number[] = []; for (let e = -30; e <= 30; e += 0.25) cands.push(10 ** e); if (!target.positive) for (let e = 30; e >= -30; e -= 0.25) cands.unshift(-(10 ** e)); cands.splice(cands.findIndex(x => x > 0), 0, 0);
  let prev = NaN, prevX = 0; for (const x of cands) { const y = g(x); if (!Number.isNaN(y) && !Number.isNaN(prev) && (y === 0 || prev === 0 || y * prev < 0)) { let lo = prevX, hi = x, flo = prev; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2, fm = g(mid); if (fm === 0) { lo = hi = mid; break; } if (flo * fm < 0) hi = mid; else { lo = mid; flo = fm; } } return { key: target.k, value: (lo + hi) / 2 }; } prev = y; prevX = x; }
  return fail('No solution with these values — check the units and that the numbers are realistic.');
}
