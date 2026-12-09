// Chemistry calculations: formulas, balancing, solutions, acids and bases, titrations, gases, thermochemistry, units.
import { BY_SYMBOL } from './chem-data';

export class ChemError extends Error {}
const fail = (m: string): never => { throw new ChemError(m); };

// ── Formulas ────────────────────────────────────────────────────────────
export interface Parsed { atoms: Map<string, number>; charge: number }
const SUB = '₀₁₂₃₄₅₆₇₈₉', SUPD = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (m: string) => '^' + m.replace(/[⁰-⁹]/g, c => String(SUPD.indexOf(c))).replace(/⁺/g, '+').replace(/⁻/g, '-');
const normalise = (s: string) => s.replace(/[⁰-⁹⁺⁻]+/g, sup).replace(/[₀-₉]/g, c => String(SUB.indexOf(c))).replace(/−/g, '-').replace(/[⋅•∙*]/g, '·').replace(/\.(?=\d*\s*(?:H2O|NH3|H2O2)(?![a-z]))/g, '·').trim();
export function parseFormula(input: string): Parsed {
  let s = normalise(input); if (!s) return fail('Enter a chemical formula.');
  let charge = 0, m: RegExpMatchArray | null;
  if ((m = s.match(/\^(\d*)([+-])$/)) || (m = s.match(/\((\d*)([+-])\)$/))) { const n = Number(m[1]) || 1; charge = m[2] === '+' ? n : -n; s = s.slice(0, m.index); }
  else if ((m = s.match(/^([A-Z][a-z]?)(\d)([+-])$/))) { charge = m[3] === '+' ? Number(m[2]) : -Number(m[2]); s = m[1]; }
  else if ((m = s.match(/([+-])$/)) && s.length > 1) { charge = m[1] === '+' ? 1 : -1; s = s.slice(0, -1); }
  const atoms = new Map<string, number>();
  for (const part of s.split('·').map(x => x.trim()).filter(Boolean)) { const lead = part.match(/^(\d+(?:\.\d+)?)\s*(?=[A-Z(\[{])/); const k = lead ? Number(lead[1]) : 1; for (const [e, n] of parseGroup(lead ? part.slice(lead[0].length) : part)) atoms.set(e, (atoms.get(e) ?? 0) + n * k); }
  if (!atoms.size) return fail('No elements found.'); return { atoms, charge };
}
function parseGroup(s: string): Map<string, number> {
  let i = 0; const stack: Map<string, number>[] = [new Map()];
  const num = () => { const m = s.slice(i).match(/^\d+(?:\.\d+)?/); if (!m) return 1; i += m[0].length; return Number(m[0]); };
  while (i < s.length) {
    const c = s[i];
    if (c === '(' || c === '[' || c === '{') { stack.push(new Map()); i++; }
    else if (c === ')' || c === ']' || c === '}') { i++; const inner = stack.pop(); if (!inner || !stack.length) return fail('Unbalanced brackets in the formula.'); const k = num(), top = stack[stack.length - 1]; for (const [e, n] of inner) top.set(e, (top.get(e) ?? 0) + n * k); }
    else if (/[A-Z]/.test(c)) { let sym = c; i++; if (/[a-z]/.test(s[i] ?? '')) { sym += s[i]; i++; } if (!BY_SYMBOL[sym]) { if (sym.length === 2 && BY_SYMBOL[sym[0]]) { sym = sym[0]; i--; } else return fail(`“${sym}” is not an element symbol.`); } const k = num(), top = stack[stack.length - 1]; top.set(sym, (top.get(sym) ?? 0) + k); }
    else if (c === ' ') i++; else return fail(`Unexpected “${c}” in the formula.`);
  }
  if (stack.length !== 1) return fail('Unbalanced brackets in the formula.'); return stack[0];
}
export interface MassRow { sym: string; name: string; count: number; mass: number; total: number; percent: number }
export function molarMass(formula: string): { mass: number; rows: MassRow[]; charge: number; atoms: Map<string, number> } {
  const { atoms, charge } = parseFormula(formula); const rows = [...atoms].map(([sym, count]) => { const e = BY_SYMBOL[sym]; return { sym, name: e.name, count, mass: e.mass, total: e.mass * count, percent: 0 }; }), mass = rows.reduce((s, r) => s + r.total, 0);
  rows.forEach(r => (r.percent = (r.total / mass) * 100)); return { mass, rows, charge, atoms };
}
export const hillFormula = (atoms: Map<string, number>) => { const els = [...atoms.keys()], hasC = atoms.has('C'), order = hasC ? ['C', 'H', ...els.filter(e => e !== 'C' && e !== 'H').sort()] : els.sort(); return order.filter(e => atoms.has(e)).map(e => e + (atoms.get(e)! !== 1 ? String(atoms.get(e)).replace(/\d/g, d => SUB[+d]) : '')).join(''); };
/** Empirical formula from amounts per element (percent or grams). */
export function empirical(amounts: { sym: string; amount: number }[]): { formula: string; ratios: { sym: string; moles: number; ratio: number; whole: number }[]; multiplier: number } {
  const moles = amounts.map(a => { const e = BY_SYMBOL[a.sym]; if (!e) fail(`“${a.sym}” is not an element symbol.`); if (!(a.amount > 0)) fail('Amounts must be positive.'); return { sym: a.sym, moles: a.amount / e.mass }; }), min = Math.min(...moles.map(m => m.moles)), rat = moles.map(m => ({ ...m, ratio: m.moles / min }));
  for (let k = 1; k <= 12; k++) if (rat.every(r => Math.abs(r.ratio * k - Math.round(r.ratio * k)) < 0.08 * Math.max(1, k > 3 ? 0.5 : 1) * (k === 1 ? 0.5 : 1) + 0.02)) { const whole = rat.map(r => ({ ...r, whole: Math.round(r.ratio * k) })); return { formula: hillFormula(new Map(whole.map(w => [w.sym, w.whole]))), ratios: whole, multiplier: k }; }
  return fail('Could not find a simple whole-number ratio — check the percentages (they should add to about 100).');
}

// ── Equation balancing ──────────────────────────────────────────────────
type Frac = [bigint, bigint];
const gcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const fr = (n: bigint, d = 1n): Frac => { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return [n / g, d / g]; };
const fadd = (a: Frac, b: Frac) => fr(a[0] * b[1] + b[0] * a[1], a[1] * b[1]), fmul = (a: Frac, b: Frac) => fr(a[0] * b[0], a[1] * b[1]), fdiv = (a: Frac, b: Frac) => fr(a[0] * b[1], a[1] * b[0]), fsub = (a: Frac, b: Frac) => fadd(a, [-b[0], b[1]]);
export interface Balanced { reactants: { formula: string; coef: number }[]; products: { formula: string; coef: number }[]; text: string; unique: boolean; note?: string }
export function splitEquation(eq: string): { left: string[]; right: string[] } {
  const parts = eq.replace(/<[-=]+>|<=>|⇌|⇄|→|⟶|⟹|=>|->|-->|=+(?!=)/g, '→').split('→'); if (parts.length !== 2) return fail('Write the equation with an arrow, e.g. H2 + O2 -> H2O.');
  const side = (t: string) => t.split(/\s\+\s|\s*\+\s*(?=[A-Z0-9(\[])/).map(x => x.trim()).filter(Boolean).map(x => x.replace(/^\d+\s*(?=[A-Z(\[])/, '').replace(/\((aq|s|l|g)\)$/i, '').trim()); const l = side(parts[0]), r = side(parts[1]); if (!l.length || !r.length) return fail('Both sides of the equation need at least one species.'); return { left: l, right: r };
}
export function balance(eq: string): Balanced {
  const { left, right } = splitEquation(eq), species = [...left, ...right], parsed = species.map(s => parseFormula(s)), elements = [...new Set(parsed.flatMap(p => [...p.atoms.keys()]))];
  const lE = new Set(left.flatMap(s => [...parseFormula(s).atoms.keys()])), rE = new Set(right.flatMap(s => [...parseFormula(s).atoms.keys()])); for (const e of elements) if (!lE.has(e) || !rE.has(e)) fail(`${e} appears on only one side — it cannot be balanced.`);
  const rowsN = elements.length + 1, colsN = species.length; const M: Frac[][] = Array.from({ length: rowsN }, (_, r) => Array.from({ length: colsN }, (_, c) => { const sign = c < left.length ? 1n : -1n, v = r < elements.length ? BigInt(Math.round((parsed[c].atoms.get(elements[r]) ?? 0) * 1000)) : BigInt(parsed[c].charge) * 1000n; return fr(sign * v); }));
  // reduced row echelon form
  const pivots: number[] = []; let row = 0; for (let c = 0; c < colsN && row < rowsN; c++) { let p = -1; for (let r = row; r < rowsN; r++) if (M[r][c][0] !== 0n) { p = r; break; } if (p < 0) continue; [M[row], M[p]] = [M[p], M[row]]; const pv = M[row][c]; M[row] = M[row].map(x => fdiv(x, pv)); for (let r = 0; r < rowsN; r++) if (r !== row && M[r][c][0] !== 0n) { const f = M[r][c]; M[r] = M[r].map((x, k) => fsub(x, fmul(f, M[row][k]))); } pivots.push(c); row++; }
  const free = Array.from({ length: colsN }, (_, i) => i).filter(i => !pivots.includes(i)); if (!free.length) return fail('This equation cannot be balanced with whole-number coefficients — check the formulas.');
  const solve = (fv: number[]): Frac[] | null => { const x: Frac[] = Array.from({ length: colsN }, () => fr(0n)); free.forEach((f, i) => (x[f] = fr(BigInt(fv[i])))); pivots.forEach((pc, r) => { let s = fr(0n); for (const f of free) s = fadd(s, fmul(M[r][f], x[f])); x[pc] = fr(-s[0], s[1]); }); return x; };
  let best: Frac[] | null = null; const trials: number[][] = free.length === 1 ? [[1]] : (() => { const out: number[][] = []; const rec = (i: number, cur: number[]) => { if (i === free.length) { out.push(cur); return; } for (let k = 1; k <= 6; k++) rec(i + 1, [...cur, k]); }; rec(0, []); return out.slice(0, 5000); })();
  for (const t of trials) { const x = solve(t); if (x && x.every(v => v[0] > 0n)) { best = x; break; } }
  if (!best) return fail('No positive whole-number solution exists — check the formulas on each side.');
  let lcm = 1n; for (const v of best) lcm = (lcm * v[1]) / gcd(lcm, v[1]); const ints = best.map(v => (v[0] * lcm) / v[1]); let g = 0n; for (const v of ints) g = gcd(g, v); const coefs = ints.map(v => Number(v / g)); const unique = free.length === 1;
  const mk = (names: string[], off: number) => names.map((f, i) => ({ formula: f, coef: coefs[off + i] })); const reactants = mk(left, 0), products = mk(right, left.length), term = (x: { formula: string; coef: number }) => (x.coef === 1 ? '' : String(x.coef)) + x.formula;
  return { reactants, products, text: `${reactants.map(term).join(' + ')} → ${products.map(term).join(' + ')}`, unique, note: unique ? undefined : 'This equation has more than one valid balancing; the smallest positive one is shown.' };
}
export interface Stoich { limiting: string; rows: { formula: string; given?: number; molesGiven?: number; molesUsed: number; excess?: number; moles: number; grams: number }[]; actualPercent?: number }
export function stoichiometry(b: Balanced, given: Record<string, { value: number; unit: 'g' | 'mol' }>, actualGrams?: number, target?: string): Stoich {
  const mm = (f: string) => molarMass(f).mass; const ex = b.reactants.map(r => { const g = given[r.formula]; if (!g) return null; const mol = g.unit === 'g' ? g.value / mm(r.formula) : g.value; return { r, mol, extent: mol / r.coef }; }).filter(Boolean) as { r: { formula: string; coef: number }; mol: number; extent: number }[];
  if (!ex.length) return fail('Give an amount for at least one reactant, e.g. H2=4 g.'); const lim = ex.reduce((a, c) => (c.extent < a.extent ? c : a)), xi = lim.extent;
  const rows = [...b.reactants.map(r => { const g = given[r.formula]; const mol = g ? (g.unit === 'g' ? g.value / mm(r.formula) : g.value) : undefined; return { formula: r.formula, given: g?.unit === 'g' ? g.value : mol !== undefined ? mol * mm(r.formula) : undefined, molesGiven: mol, molesUsed: xi * r.coef, excess: mol !== undefined ? mol - xi * r.coef : undefined, moles: -xi * r.coef, grams: -xi * r.coef * mm(r.formula) }; }), ...b.products.map(p => ({ formula: p.formula, molesUsed: 0, moles: xi * p.coef, grams: xi * p.coef * mm(p.formula) }))];
  const prod = target ? rows.find(r => r.formula === target && r.moles > 0) : rows.find(r => r.moles > 0); return { limiting: lim.r.formula, rows, actualPercent: actualGrams !== undefined && prod ? (actualGrams / prod.grams) * 100 : undefined };
}

// ── Solutions ───────────────────────────────────────────────────────────
export const massForMolarity = (molarity: number, volumeL: number, mw: number) => molarity * volumeL * mw;
export const dilution = (c1: number | undefined, v1: number | undefined, c2: number | undefined, v2: number | undefined) => { const k = [c1, v1, c2, v2].filter(x => x === undefined).length; if (k !== 1) return fail('Leave exactly one of the four fields empty.'); if (c1 === undefined) return { c1: (c2! * v2!) / v1!, v1: v1!, c2: c2!, v2: v2! }; if (v1 === undefined) return { c1, v1: (c2! * v2!) / c1, c2: c2!, v2: v2! }; if (c2 === undefined) return { c1, v1, c2: (c1 * v1) / v2!, v2: v2! }; return { c1, v1, c2, v2: (c1 * v1) / c2 }; };
export function serialDilution(c0: number, factor: number, steps: number) { return Array.from({ length: steps }, (_, i) => ({ step: i + 1, conc: c0 / factor ** (i + 1), total: factor ** (i + 1) })); }
export const mixSolutions = (c1: number, v1: number, c2: number, v2: number) => ({ conc: (c1 * v1 + c2 * v2) / (v1 + v2), volume: v1 + v2, moles: c1 * v1 + c2 * v2 });

// ── Acids, bases, buffers ───────────────────────────────────────────────
export const KW = 1e-14;
export const pH = (h: number) => -Math.log10(h);
/** [H+] of a monoprotic strong acid at concentration c (mol/L), including water autoionisation. */
export const strongAcidH = (c: number) => (c + Math.sqrt(c * c + 4 * KW)) / 2;
export const strongBaseOH = strongAcidH;
/** [H+] of a weak acid HA (Ka, c) solving x² + Ka·x − Ka·c = 0 and including water. */
export function weakAcidH(ka: number, c: number): { h: number; alpha: number } {
  let lo = 1e-16, hi = c + 1e-7; const f = (h: number) => h - ka * c / (ka + h) - KW / h; for (let i = 0; i < 200; i++) { const mid = Math.sqrt(lo * hi); if (f(mid) > 0) hi = mid; else lo = mid; } const h = Math.sqrt(lo * hi); return { h, alpha: ka / (ka + h) };
}
export function weakBaseOH(kb: number, c: number): { oh: number; alpha: number } { const { h, alpha } = weakAcidH(kb, c); return { oh: h, alpha }; }
/** Polyprotic acid pH by solving the charge balance numerically. kas = [Ka1, Ka2, …] */
export function polyproticH(kas: number[], c: number): number {
  const n = kas.length, f = (h: number) => { let num = 0, den = 1, prod = 1; const terms = [1]; for (let i = 0; i < n; i++) { prod *= kas[i] / h; terms.push(prod); } den = terms.reduce((a, b) => a + b, 0); for (let i = 1; i <= n; i++) num += i * terms[i]; return h - (c * num) / den - KW / h; };
  let lo = 1e-16, hi = Math.max(1, c * n + 1); for (let i = 0; i < 300; i++) { const mid = Math.sqrt(lo * hi); if (f(mid) > 0) hi = mid; else lo = mid; } return Math.sqrt(lo * hi);
}
export const hendersonHasselbalch = (pka: number, base: number, acid: number) => pka + Math.log10(base / acid);
export function bufferRecipe(pka: number, targetPh: number, totalMolar: number, volumeL: number) { const ratio = 10 ** (targetPh - pka), acid = totalMolar / (1 + ratio), base = totalMolar - acid; return { ratio, acidM: acid, baseM: base, acidMol: acid * volumeL, baseMol: base * volumeL }; }
export function bufferAfterAdding(pka: number, acidMol: number, baseMol: number, addedH: number): { pH: number; ok: boolean } { const b = baseMol - addedH, a = acidMol + addedH; if (b <= 0 || a <= 0) return { pH: NaN, ok: false }; return { pH: pka + Math.log10(b / a), ok: true }; }
export const bufferCapacity = (c: number, ka: number, h: number) => 2.303 * c * (ka * h) / (ka + h) ** 2;
export const PKA: Record<string, { pka: number[]; name: string; mw?: number }> = {
  'acetic acid': { pka: [4.76], name: 'Acetic acid / acetate', mw: 60.05 }, 'formic acid': { pka: [3.75], name: 'Formic acid / formate', mw: 46.03 }, 'carbonic acid': { pka: [6.35, 10.33], name: 'Carbonic acid / bicarbonate / carbonate' }, 'phosphoric acid': { pka: [2.15, 7.20, 12.35], name: 'Phosphoric acid / phosphate', mw: 98 }, 'citric acid': { pka: [3.13, 4.76, 6.40], name: 'Citric acid / citrate', mw: 192.12 },
  'ammonium': { pka: [9.25], name: 'Ammonium / ammonia', mw: 17.03 }, 'tris': { pka: [8.07], name: 'Tris (THAM)', mw: 121.14 }, 'hepes': { pka: [7.48], name: 'HEPES', mw: 238.31 }, 'mes': { pka: [6.10], name: 'MES', mw: 195.24 }, 'boric acid': { pka: [9.24], name: 'Boric acid / borate', mw: 61.83 }, 'hydrofluoric acid': { pka: [3.17], name: 'HF / fluoride', mw: 20.01 }, 'lactic acid': { pka: [3.86], name: 'Lactic acid / lactate', mw: 90.08 }, 'benzoic acid': { pka: [4.20], name: 'Benzoic acid / benzoate', mw: 122.12 }, 'hypochlorous acid': { pka: [7.53], name: 'HOCl / hypochlorite' }, 'nitrous acid': { pka: [3.25], name: 'HNO₂ / nitrite' }, 'hydrocyanic acid': { pka: [9.21], name: 'HCN / cyanide' }, 'oxalic acid': { pka: [1.25, 4.27], name: 'Oxalic acid / oxalate', mw: 90.03 }, 'sulfuric acid (2nd)': { pka: [1.99], name: 'HSO₄⁻ / sulfate' },
};

// ── Titration ───────────────────────────────────────────────────────────
export type Analyte = 'strong-acid' | 'weak-acid' | 'strong-base' | 'weak-base';
export interface TitrationSpec { analyte: Analyte; ca: number; va: number; cb: number; k?: number } // k = Ka (weak acid) or Kb (weak base); concentrations mol/L, va mL
/** pH after adding vTitrant mL of strong titrant (base for acids, acid for bases): exact charge balance solved for [H+]. */
export function titrationPh(s: TitrationSpec, vTitrant: number): number {
  const Va = s.va / 1000, Vt = vTitrant / 1000, V = Va + Vt, ca = (s.ca * Va) / V, ct = (s.cb * Vt) / V, acid = s.analyte.endsWith('acid'), weak = s.analyte.startsWith('weak'), K = s.k ?? 1;
  const kaConj = weak && !acid ? KW / K : 0;
  const R = (h: number) => (acid ? h + ct - KW / h - (weak ? (ca * K) / (K + h) : ca) : h + (weak ? (ca * h) / (kaConj + h) : ca) - ct - KW / h);
  let lo = 1e-15, hi = 10; for (let i = 0; i < 200; i++) { const mid = Math.sqrt(lo * hi); if (R(mid) > 0) hi = mid; else lo = mid; } return -Math.log10(Math.sqrt(lo * hi));
}
export const equivalenceVolume = (s: TitrationSpec) => (s.ca * s.va) / s.cb;
export function titrationCurve(s: TitrationSpec, maxMl: number, n = 120): [number, number][] { return Array.from({ length: n + 1 }, (_, i) => { const v = (maxMl * i) / n; return [v, titrationPh(s, v)] as [number, number]; }); }
export const INDICATORS: { name: string; lo: number; hi: number; acid: string; base: string }[] = [
  { name: 'Thymol blue (acid range)', lo: 1.2, hi: 2.8, acid: 'red', base: 'yellow' }, { name: 'Methyl orange', lo: 3.1, hi: 4.4, acid: 'red', base: 'yellow' }, { name: 'Bromocresol green', lo: 3.8, hi: 5.4, acid: 'yellow', base: 'blue' }, { name: 'Methyl red', lo: 4.4, hi: 6.2, acid: 'red', base: 'yellow' },
  { name: 'Bromothymol blue', lo: 6.0, hi: 7.6, acid: 'yellow', base: 'blue' }, { name: 'Phenol red', lo: 6.8, hi: 8.4, acid: 'yellow', base: 'red' }, { name: 'Thymol blue (base range)', lo: 8.0, hi: 9.6, acid: 'yellow', base: 'blue' }, { name: 'Phenolphthalein', lo: 8.3, hi: 10.0, acid: 'colourless', base: 'pink' }, { name: 'Thymolphthalein', lo: 9.3, hi: 10.5, acid: 'colourless', base: 'blue' }, { name: 'Alizarin yellow R', lo: 10.1, hi: 12.0, acid: 'yellow', base: 'red' },
];
export function suitableIndicators(s: TitrationSpec) { const veq = equivalenceVolume(s), a = titrationPh(s, veq * 0.999), b = titrationPh(s, veq * 1.001), lo = Math.min(a, b), hi = Math.max(a, b); return { lo, hi, equivPh: titrationPh(s, veq), list: INDICATORS.filter(i => i.lo >= lo - 0.2 && i.hi <= hi + 0.2 || (i.lo <= (lo + hi) / 2 && i.hi >= (lo + hi) / 2 && i.hi - i.lo <= hi - lo + 1.5)) }; }
/** Unknown concentration from a titration: C_a = C_t V_t · (a / t) / V_a, with stoichiometric ratio analyte:titrant = a:t. */
export const titrantToAnalyte = (ct: number, vt: number, va: number, ratioAnalyte = 1, ratioTitrant = 1) => (ct * vt * ratioAnalyte) / (ratioTitrant * va);

// ── Gravimetric ─────────────────────────────────────────────────────────
export function gravimetricFactor(analyte: string, precipitate: string, analyteAtoms = 1, precipitateUnits = 1) { return (molarMass(analyte).mass * analyteAtoms) / (molarMass(precipitate).mass * precipitateUnits); }

// ── Gases ───────────────────────────────────────────────────────────────
export const R_L_ATM = 0.082057366, R_J = 8.314462618, R_L_KPA = 8.314462618, R_L_MMHG = 62.363577;
export const PRESSURE_ATM: Record<string, number> = { atm: 1, kPa: 1 / 101.325, Pa: 1 / 101325, bar: 1 / 1.01325, mmHg: 1 / 760, torr: 1 / 760, psi: 1 / 14.6959488 };
export const toKelvin = (v: number, u: string) => (u === 'C' ? v + 273.15 : u === 'F' ? ((v - 32) * 5) / 9 + 273.15 : v);
export const fromKelvin = (k: number, u: string) => (u === 'C' ? k - 273.15 : u === 'F' ? ((k - 273.15) * 9) / 5 + 32 : k);
/** PV = nRT. Pressure in atm, volume in L, temperature in K, n in mol. Exactly one is undefined. */
export function idealGas(g: { p?: number; v?: number; n?: number; t?: number }): { p: number; v: number; n: number; t: number } {
  const u = (['p', 'v', 'n', 't'] as const).filter(k => g[k] === undefined); if (u.length !== 1) return fail('Leave exactly one of pressure, volume, moles and temperature empty.'); const { p, v, n, t } = g; const R = R_L_ATM;
  switch (u[0]) { case 'p': return { p: (n! * R * t!) / v!, v: v!, n: n!, t: t! }; case 'v': return { v: (n! * R * t!) / p!, p: p!, n: n!, t: t! }; case 'n': return { n: (p! * v!) / (R * t!), p: p!, v: v!, t: t! }; default: return { t: (p! * v!) / (n! * R), p: p!, v: v!, n: n! }; }
}
/** Combined gas law P1V1/T1 = P2V2/T2; exactly one of the six undefined (T in K). */
export function combinedGas(a: { p1?: number; v1?: number; t1?: number; p2?: number; v2?: number; t2?: number }) {
  const keys = ['p1', 'v1', 't1', 'p2', 'v2', 't2'] as const, miss = keys.filter(k => a[k] === undefined); if (miss.length !== 1) return fail('Leave exactly one of the six values empty.'); const o = { ...a } as Record<string, number>, m = miss[0];
  if (m === 'p1') o.p1 = (o.p2 * o.v2 * o.t1) / (o.t2 * o.v1); else if (m === 'v1') o.v1 = (o.p2 * o.v2 * o.t1) / (o.t2 * o.p1); else if (m === 't1') o.t1 = (o.p1 * o.v1 * o.t2) / (o.p2 * o.v2); else if (m === 'p2') o.p2 = (o.p1 * o.v1 * o.t2) / (o.t1 * o.v2); else if (m === 'v2') o.v2 = (o.p1 * o.v1 * o.t2) / (o.t1 * o.p2); else o.t2 = (o.p2 * o.v2 * o.t1) / (o.p1 * o.v1); return o as { p1: number; v1: number; t1: number; p2: number; v2: number; t2: number };
}
export const grahamRatio = (m1: number, m2: number) => Math.sqrt(m2 / m1); // rate1 / rate2
export const gasDensity = (mw: number, pAtm: number, tK: number) => (pAtm * mw) / (R_L_ATM * tK); // g/L
export const VDW: Record<string, { a: number; b: number }> = { He: { a: 0.0346, b: 0.0238 }, H2: { a: 0.2476, b: 0.02661 }, Ne: { a: 0.2135, b: 0.01709 }, N2: { a: 1.370, b: 0.0387 }, O2: { a: 1.382, b: 0.03186 }, Ar: { a: 1.355, b: 0.03201 }, CO2: { a: 3.658, b: 0.04286 }, CH4: { a: 2.303, b: 0.04306 }, NH3: { a: 4.225, b: 0.03713 }, H2O: { a: 5.537, b: 0.03049 }, Cl2: { a: 6.343, b: 0.05422 }, CO: { a: 1.505, b: 0.03985 } };
export const vdwPressure = (n: number, v: number, t: number, a: number, b: number) => (n * R_L_ATM * t) / (v - n * b) - (a * n * n) / (v * v);

// ── Thermochemistry ─────────────────────────────────────────────────────
export const SPECIFIC_HEAT: Record<string, number> = { water: 4.184, ice: 2.09, steam: 2.01, ethanol: 2.44, aluminium: 0.897, copper: 0.385, iron: 0.449, gold: 0.129, silver: 0.235, lead: 0.129, glass: 0.84, granite: 0.79, air: 1.005, mercury: 0.140 };
/** Standard enthalpy of formation (kJ/mol) and entropy (J/mol·K) at 298 K. */
export const THERMO: Record<string, { dHf: number; s: number; state: string }> = {
  'H2(g)': { dHf: 0, s: 130.7, state: 'g' }, 'O2(g)': { dHf: 0, s: 205.2, state: 'g' }, 'N2(g)': { dHf: 0, s: 191.6, state: 'g' }, 'Cl2(g)': { dHf: 0, s: 223.1, state: 'g' }, 'C(graphite)': { dHf: 0, s: 5.7, state: 's' }, 'C(diamond)': { dHf: 1.9, s: 2.4, state: 's' },
  'H2O(l)': { dHf: -285.8, s: 69.9, state: 'l' }, 'H2O(g)': { dHf: -241.8, s: 188.8, state: 'g' }, 'CO2(g)': { dHf: -393.5, s: 213.8, state: 'g' }, 'CO(g)': { dHf: -110.5, s: 197.7, state: 'g' }, 'CH4(g)': { dHf: -74.8, s: 186.3, state: 'g' }, 'C2H6(g)': { dHf: -84.0, s: 229.2, state: 'g' }, 'C3H8(g)': { dHf: -103.8, s: 270.3, state: 'g' }, 'C4H10(g)': { dHf: -125.7, s: 310.2, state: 'g' }, 'C2H4(g)': { dHf: 52.4, s: 219.6, state: 'g' }, 'C2H2(g)': { dHf: 226.7, s: 200.9, state: 'g' }, 'C6H6(l)': { dHf: 49.0, s: 173.4, state: 'l' },
  'CH3OH(l)': { dHf: -238.7, s: 126.8, state: 'l' }, 'C2H5OH(l)': { dHf: -277.7, s: 160.7, state: 'l' }, 'C6H12O6(s)': { dHf: -1273.3, s: 212.1, state: 's' }, 'NH3(g)': { dHf: -45.9, s: 192.8, state: 'g' }, 'NO(g)': { dHf: 90.3, s: 210.8, state: 'g' }, 'NO2(g)': { dHf: 33.2, s: 240.1, state: 'g' }, 'N2O4(g)': { dHf: 9.2, s: 304.4, state: 'g' }, 'N2O(g)': { dHf: 82.1, s: 219.9, state: 'g' }, 'HNO3(l)': { dHf: -174.1, s: 155.6, state: 'l' },
  'HCl(g)': { dHf: -92.3, s: 186.9, state: 'g' }, 'HF(g)': { dHf: -273.3, s: 173.8, state: 'g' }, 'HBr(g)': { dHf: -36.3, s: 198.7, state: 'g' }, 'HI(g)': { dHf: 26.5, s: 206.6, state: 'g' }, 'SO2(g)': { dHf: -296.8, s: 248.2, state: 'g' }, 'SO3(g)': { dHf: -395.7, s: 256.8, state: 'g' }, 'H2SO4(l)': { dHf: -814.0, s: 156.9, state: 'l' }, 'H2S(g)': { dHf: -20.6, s: 205.8, state: 'g' }, 'H2O2(l)': { dHf: -187.8, s: 109.6, state: 'l' }, 'O3(g)': { dHf: 142.7, s: 238.9, state: 'g' },
  'NaCl(s)': { dHf: -411.2, s: 72.1, state: 's' }, 'KCl(s)': { dHf: -436.7, s: 82.6, state: 's' }, 'NaOH(s)': { dHf: -425.6, s: 64.5, state: 's' }, 'CaCO3(s)': { dHf: -1206.9, s: 92.9, state: 's' }, 'CaO(s)': { dHf: -635.1, s: 38.1, state: 's' }, 'Ca(OH)2(s)': { dHf: -986.1, s: 83.4, state: 's' }, 'MgO(s)': { dHf: -601.6, s: 27.0, state: 's' }, 'Fe2O3(s)': { dHf: -824.2, s: 87.4, state: 's' }, 'Al2O3(s)': { dHf: -1675.7, s: 50.9, state: 's' }, 'CuO(s)': { dHf: -157.3, s: 42.6, state: 's' }, 'ZnO(s)': { dHf: -350.5, s: 43.7, state: 's' }, 'SiO2(s)': { dHf: -910.7, s: 41.5, state: 's' }, 'NH4Cl(s)': { dHf: -314.4, s: 94.6, state: 's' }, 'Fe(s)': { dHf: 0, s: 27.3, state: 's' }, 'Al(s)': { dHf: 0, s: 28.3, state: 's' }, 'Cu(s)': { dHf: 0, s: 33.2, state: 's' }, 'Mg(s)': { dHf: 0, s: 32.7, state: 's' }, 'Ca(s)': { dHf: 0, s: 41.6, state: 's' }, 'Na(s)': { dHf: 0, s: 51.3, state: 's' }, 'Zn(s)': { dHf: 0, s: 41.6, state: 's' },
};
/** ΔH° (kJ) and ΔS° (J/K) of a reaction from formation data. Terms: [coefficient, species-key]. */
export function reactionThermo(reactants: [number, string][], products: [number, string][]) {
  const sum = (side: [number, string][], f: 'dHf' | 's') => side.reduce((a, [c, k]) => { const t = THERMO[k]; if (!t) fail(`No data for ${k}. Use keys like H2O(l), CO2(g), NaCl(s).`); return a + c * t[f]; }, 0);
  return { dH: sum(products, 'dHf') - sum(reactants, 'dHf'), dS: sum(products, 's') - sum(reactants, 's') };
}
export const gibbs = (dHkJ: number, dSJ: number, tK: number) => dHkJ - (tK * dSJ) / 1000;
export const equilibriumK = (dGkJ: number, tK: number) => Math.exp((-dGkJ * 1000) / (R_J * tK));
export const crossoverT = (dHkJ: number, dSJ: number) => (dSJ === 0 ? NaN : (dHkJ * 1000) / dSJ);

// ── Units ───────────────────────────────────────────────────────────────
export const UNIT_GROUPS: Record<string, Record<string, number>> = {
  mass: { kg: 1, g: 1e-3, mg: 1e-6, µg: 1e-9, ng: 1e-12, lb: 0.45359237, oz: 0.028349523125, 'tonne': 1000, 'amu (u)': 1.66053906660e-27 },
  volume: { L: 1, mL: 1e-3, µL: 1e-6, 'm³': 1000, 'cm³': 1e-3, 'dm³': 1, 'gal (US)': 3.785411784, 'qt (US)': 0.946352946, 'fl oz (US)': 0.0295735295625, 'pt (US)': 0.473176473 },
  pressure: { atm: 101325, Pa: 1, kPa: 1000, MPa: 1e6, bar: 1e5, mbar: 100, mmHg: 101325 / 760, torr: 101325 / 760, psi: 6894.757293168 },
  energy: { J: 1, kJ: 1000, cal: 4.184, kcal: 4184, eV: 1.602176634e-19, 'kWh': 3.6e6, 'L·atm': 101.325, BTU: 1055.05585, 'cm⁻¹ (wavenumber)': 1.98644586e-23 },
  amount: { mol: 1, mmol: 1e-3, µmol: 1e-6, nmol: 1e-9, kmol: 1e3, 'molecules': 1 / 6.02214076e23 },
  length: { m: 1, cm: 0.01, mm: 1e-3, µm: 1e-6, nm: 1e-9, pm: 1e-12, Å: 1e-10, km: 1000, in: 0.0254, ft: 0.3048 },
  concentration: { 'mol/L (M)': 1, 'mmol/L (mM)': 1e-3, 'µmol/L (µM)': 1e-6, 'nmol/L (nM)': 1e-9, 'mol/m³': 1e-3 },
  time: { s: 1, ms: 1e-3, µs: 1e-6, min: 60, h: 3600, d: 86400 },
};
export function convertUnit(group: string, v: number, from: string, to: string): number {
  if (group === 'temperature') return fromKelvin(toKelvin(v, from), to); const g = UNIT_GROUPS[group]; if (!g || !(from in g) || !(to in g)) return fail('Unknown unit.'); return (v * g[from]) / g[to];
}
export const C_LIGHT = 299792458, PLANCK = 6.62607015e-34, AVOGADRO = 6.02214076e23, FARADAY = 96485.33212, K_B = 1.380649e-23;
