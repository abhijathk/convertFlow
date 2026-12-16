// Science and engineering calculators: sun and moon, genetics, fitness estimators, beams, pipes and pumps,
// gears, psychrometrics and lighting. Every formula is the standard textbook one and is checked in the tests.
import { ToolError } from './define';

const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI, mod = (x: number, m: number) => ((x % m) + m) % m;

// ── Sun (NOAA solar calculator) ──
export const julianDay = (ms: number) => ms / 86400000 + 2440587.5;
export function solar(ms: number): { decl: number; eqTime: number; lambda: number } {
  const T = (julianDay(ms) - 2451545) / 36525;
  const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360), M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) + Math.sin(rad(3 * M)) * 0.000289;
  const omega = 125.04 - 1934.136 * T, lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(omega));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eqTime = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  return { decl: deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda)))), eqTime, lambda: mod(lambda, 360) };
}
export interface Rise { rise: number | null; set: number | null; state: 'normal' | 'always-up' | 'always-down' }
/** Times (ms since epoch, UTC) when the sun crosses `zenith` degrees from straight up on the UTC calendar day starting at `dayMs`. */
export function sunCrossing(dayMs: number, lat: number, lon: number, zenith: number): Rise {
  // refine by evaluating the sun's position at the estimated time itself
  let noon = dayMs + (720 - 4 * lon) * 60000;
  for (let i = 0; i < 3; i++) noon = dayMs + (720 - 4 * lon - solar(noon).eqTime) * 60000;
  const evalAt = (t: number) => {
    const s = solar(t), c = (Math.cos(rad(zenith)) - Math.sin(rad(lat)) * Math.sin(rad(s.decl))) / (Math.cos(rad(lat)) * Math.cos(rad(s.decl)));
    return { c, h: c >= -1 && c <= 1 ? deg(Math.acos(c)) : null };
  };
  const first = evalAt(noon);
  if (first.h === null) return { rise: null, set: null, state: first.c < -1 ? 'always-up' : 'always-down' };
  let rise = noon - first.h * 4 * 60000, set = noon + first.h * 4 * 60000;
  for (let i = 0; i < 3; i++) { const r = evalAt(rise), s = evalAt(set); if (r.h !== null) rise = noon - r.h * 4 * 60000; if (s.h !== null) set = noon + s.h * 4 * 60000; }
  return { rise, set, state: 'normal' };
}
export const ZENITH = { sunrise: 90.833, civil: 96, nautical: 102, astronomical: 108, goldenEnd: 84, blueStart: 94, blueEnd: 98 };
export function sunDay(dayMs: number, lat: number, lon: number) {
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new ToolError('Latitude must be between −90 and 90 and longitude between −180 and 180.');
  const noon = dayMs + (720 - 4 * lon - solar(dayMs + (720 - 4 * lon) * 60000).eqTime) * 60000;
  const g = (z: number) => sunCrossing(dayMs, lat, lon, z);
  const main = g(ZENITH.sunrise);
  return { noon, main, civil: g(ZENITH.civil), nautical: g(ZENITH.nautical), astro: g(ZENITH.astronomical), golden: g(ZENITH.goldenEnd), blue: g(ZENITH.blueStart), blueDeep: g(ZENITH.blueEnd), lengthMin: main.state === 'normal' ? (main.set! - main.rise!) / 60000 : main.state === 'always-up' ? 1440 : 0, elevationAtNoon: 90 - Math.abs(lat - solar(noon).decl) };
}

// ── Moon ──
export function moonLongitude(ms: number): number {
  const T = (julianDay(ms) - 2451545) / 36525;
  const D = mod(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T, 360), M = mod(357.5291092 + 35999.0502909 * T, 360), Mp = mod(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T, 360), F = mod(93.272095 + 483202.0175233 * T, 360), Lp = mod(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T, 360);
  const s = (a: number) => Math.sin(rad(a));
  return mod(Lp + 6.288774 * s(Mp) + 1.274027 * s(2 * D - Mp) + 0.658314 * s(2 * D) + 0.213618 * s(2 * Mp) - 0.185116 * s(M) - 0.114332 * s(2 * F) + 0.058793 * s(2 * D - 2 * Mp) + 0.057066 * s(2 * D - M - Mp) + 0.053322 * s(2 * D + Mp) + 0.045758 * s(2 * D - M) - 0.040923 * s(M - Mp) - 0.03472 * s(D) - 0.030383 * s(M + Mp) + 0.015327 * s(2 * D - 2 * F) - 0.012528 * s(Mp + 2 * F) + 0.01098 * s(Mp - 2 * F) + 0.010675 * s(4 * D - Mp) + 0.010034 * s(3 * Mp), 360);
}
/** Angle of the moon ahead of the sun, 0° at new moon and 180° at full moon. */
export const elongation = (ms: number) => mod(moonLongitude(ms) - solar(ms).lambda, 360);
export const SYNODIC = 29.530588853;
export function moonInfo(ms: number) {
  const e = elongation(ms), illum = (1 - Math.cos(rad(e))) / 2;
  const name = e < 6.5 || e >= 353.5 ? 'New moon' : e < 83.5 ? 'Waxing crescent' : e < 96.5 ? 'First quarter' : e < 173.5 ? 'Waxing gibbous' : e < 186.5 ? 'Full moon' : e < 263.5 ? 'Waning gibbous' : e < 276.5 ? 'Last quarter' : 'Waning crescent';
  return { elongation: e, illumination: illum, ageDays: (e / 360) * SYNODIC, name };
}
/** The next time (after `ms`) the moon is `target` degrees ahead of the sun: 0 new, 90 first quarter, 180 full, 270 last quarter. */
export function nextPhase(ms: number, target: number): number {
  let t = ms;
  for (let i = 0; i < 60; i++) {
    // signed angle from where the moon is to where it should be, in (−180, 180]: small whichever side of the target we are on
    const delta = mod(target - elongation(t) + 540, 360) - 180;
    if (Math.abs(delta) < 1e-6) break;
    t += (delta / 12.1908) * 86400000;
  }
  // an answer that is not in the future means the target was just passed: take the next cycle
  return t <= ms ? nextPhase(ms + 5 * 86400000, target) : t;
}

// ── Genetics ──
const BASES = 'TCAG', AMINO = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
export const CODON: Record<string, string> = {};
for (let i = 0; i < 64; i++) CODON[BASES[(i >> 4) & 3] + BASES[(i >> 2) & 3] + BASES[i & 3]] = AMINO[i];
const THREE: Record<string, string> = { A: 'Ala', R: 'Arg', N: 'Asn', D: 'Asp', C: 'Cys', E: 'Glu', Q: 'Gln', G: 'Gly', H: 'His', I: 'Ile', L: 'Leu', K: 'Lys', M: 'Met', F: 'Phe', P: 'Pro', S: 'Ser', T: 'Thr', W: 'Trp', Y: 'Tyr', V: 'Val', '*': 'Stop' };
export function cleanDna(s: string, rna = false): string {
  const t = s.replace(/^>.*$/gm, '').toUpperCase().replace(/[\s\d]/g, '');
  const bad = /[^ACGTUN]/.exec(t);
  if (bad) throw new ToolError(`“${bad[0]}” is not a DNA/RNA base. Use A, C, G, T (or U for RNA); spaces, numbers and FASTA header lines are ignored.`);
  if (!t) throw new ToolError('Paste a DNA or RNA sequence.');
  if (!rna && t.includes('U') && t.includes('T')) throw new ToolError('The sequence mixes T and U. DNA uses T; RNA uses U.');
  return t.replace(/U/g, 'T');
}
const COMP: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C', N: 'N' };
export const reverseComplement = (dna: string) => [...dna].reverse().map((b) => COMP[b]).join('');
export const transcribe = (dna: string) => dna.replace(/T/g, 'U');
export function translate(dna: string, frame = 0, stopAtStop = false): string {
  let p = '';
  for (let i = frame; i + 3 <= dna.length; i += 3) {
    const c = dna.slice(i, i + 3), a = c.includes('N') ? 'X' : CODON[c];
    if (a === '*' && stopAtStop) break;
    p += a;
  }
  return p;
}
export const threeLetter = (p: string) => [...p].map((a) => THREE[a] ?? 'Xaa').join('-');
export function gcContent(dna: string) { const g = (dna.match(/[GC]/g) ?? []).length; return dna.length ? (g / dna.length) * 100 : 0; }
export function meltingTemp(dna: string): { tm: number; method: string } {
  const n = dna.length, gc = (dna.match(/[GC]/g) ?? []).length, at = n - gc;
  return n < 14 ? { tm: 2 * at + 4 * gc, method: 'Wallace rule (under 14 bases)' } : { tm: 64.9 + (41 * (gc - 16.4)) / n, method: 'basic formula (14 or more bases)' };
}
export interface Orf { frame: number; start: number; end: number; protein: string }
export function findOrfs(dna: string, minCodons = 30): Orf[] {
  const out: Orf[] = [], scan = (seq: string, strand: number) => {
    for (let f = 0; f < 3; f++) {
      for (let i = f; i + 3 <= seq.length; i += 3) {
        if (seq.slice(i, i + 3) !== 'ATG') continue;
        let j = i, prot = '';
        for (; j + 3 <= seq.length; j += 3) { const a = CODON[seq.slice(j, j + 3)]; if (a === '*') break; prot += a; }
        if (j + 3 <= seq.length && prot.length >= minCodons) { out.push({ frame: strand * (f + 1), start: strand > 0 ? i + 1 : seq.length - (j + 3) + 1, end: strand > 0 ? j + 3 : seq.length - i, protein: prot }); }
        i = j;
      }
    }
  };
  scan(dna, 1);
  scan(reverseComplement(dna), -1);
  return out.sort((a, b) => b.protein.length - a.protein.length);
}
export function parseGenotype(s: string): string[] {
  const parts = s.trim().split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) throw new ToolError('Enter a genotype such as Aa (one gene) or AaBb (two genes).');
  return parts.flatMap((p) => { const m = p.match(/[A-Za-z]/g) ?? []; if (m.length % 2) throw new ToolError(`“${p}” needs two letters per gene (for example Aa, or AaBb for two genes).`); return Array.from({ length: m.length / 2 }, (_, i) => m[2 * i] + m[2 * i + 1]); });
}
export interface Punnett {
  gametes1: string[];
  gametes2: string[];
  grid: string[][];
  genotypes: [string, number][];
  phenotypes: [string, number][];
  total: number;
}
const norm = (pair: string) => (pair[0] === pair[0].toUpperCase() && pair[1] !== pair[1].toUpperCase() ? pair : pair[1] === pair[1].toUpperCase() && pair[0] !== pair[0].toUpperCase() ? pair[1] + pair[0] : [...pair].sort().join(''));
export function punnett(p1: string, p2: string): Punnett {
  const a = parseGenotype(p1), b = parseGenotype(p2);
  if (a.length !== b.length) throw new ToolError('Both parents need the same number of genes.');
  if (a.length > 3) throw new ToolError('Up to three genes are supported.');
  a.forEach((g, i) => { if (g[0].toLowerCase() !== g[1].toLowerCase() || g[0].toLowerCase() !== b[i][0].toLowerCase() || b[i][0].toLowerCase() !== b[i][1].toLowerCase()) throw new ToolError(`Gene ${i + 1}: use the same letter (in either case) for both alleles and for both parents, for example Aa × Aa.`); });
  const gametes = (g: string[]) => g.reduce<string[]>((acc, gene) => acc.flatMap((x) => [...new Set([x + gene[0], x + gene[1]])].length === 1 ? [x + gene[0]] : [x + gene[0], x + gene[1]]), ['']).concat();
  // heterozygous genes give two gamete types each; homozygous give one, so duplicate-free lists are the right size
  const g1 = a.reduce<string[]>((acc, gene) => acc.flatMap((x) => (gene[0] === gene[1] ? [x + gene[0]] : [x + gene[0], x + gene[1]])), ['']);
  const g2 = b.reduce<string[]>((acc, gene) => acc.flatMap((x) => (gene[0] === gene[1] ? [x + gene[0]] : [x + gene[0], x + gene[1]])), ['']);
  void gametes;
  const grid = g1.map((x) => g2.map((y) => Array.from({ length: a.length }, (_, k) => norm(x[k] + y[k])).join('')));
  const geno = new Map<string, number>(), pheno = new Map<string, number>();
  const phen = (g: string) => Array.from({ length: a.length }, (_, k) => { const pair = g.slice(2 * k, 2 * k + 2); return pair.includes(pair[0].toUpperCase()) && (pair[0] === pair[0].toUpperCase() || pair[1] === pair[1].toUpperCase()) ? 'dominant' : 'recessive'; }).map((v, k) => `${v} ${a[k][0].toUpperCase()}`).join(', ');
  for (const row of grid) for (const g of row) { geno.set(g, (geno.get(g) ?? 0) + 1); pheno.set(phen(g), (pheno.get(phen(g)) ?? 0) + 1); }
  const order = (m: Map<string, number>) => [...m].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  return { gametes1: g1, gametes2: g2, grid, genotypes: order(geno), phenotypes: order(pheno), total: g1.length * g2.length };
}
export function hardyWeinberg(known: 'q2' | 'p' | 'q', value: number): { p: number; q: number; AA: number; Aa: number; aa: number } {
  const q = known === 'q2' ? Math.sqrt(value) : known === 'q' ? value : 1 - value;
  if (!(q >= 0 && q <= 1) || (known === 'q2' && (value < 0 || value > 1)) || (known === 'p' && (value < 0 || value > 1))) throw new ToolError('Frequencies must be between 0 and 1.');
  const p = 1 - q;
  return { p, q, AA: p * p, Aa: 2 * p * q, aa: q * q };
}

// ── Fitness ──
export function vo2(method: string, a: { distance: number; time: number; weight: number; age: number; male: boolean; hr: number; hrMax: number; hrRest: number }): { vo2: number; formula: string } {
  const pos = (v: number, what: string) => { if (!(v > 0)) throw new ToolError(`Enter ${what}.`); return v; };
  switch (method) {
    case 'cooper': return { vo2: (pos(a.distance, 'the distance covered in 12 minutes (metres)') - 504.9) / 44.73, formula: 'Cooper 12-minute run: VO₂max = (distance in metres − 504.9) ÷ 44.73' };
    case 'rockport': return { vo2: 132.853 - 0.0769 * pos(a.weight, 'your weight (pounds)') - 0.3877 * pos(a.age, 'your age') + 6.315 * (a.male ? 1 : 0) - 3.2649 * pos(a.time, 'the time for the 1-mile walk (minutes)') - 0.1565 * pos(a.hr, 'your heart rate at the end (beats per minute)'), formula: 'Rockport 1-mile walk: VO₂max = 132.853 − 0.0769·weight(lb) − 0.3877·age + 6.315·(1 if male) − 3.2649·time(min) − 0.1565·heart rate' };
    case 'run15': return { vo2: 483 / pos(a.time, 'the time for 1.5 miles (minutes)') + 3.5, formula: '1.5-mile run: VO₂max = 483 ÷ time(min) + 3.5' };
    default: return { vo2: (15.3 * pos(a.hrMax, 'your maximum heart rate')) / pos(a.hrRest, 'your resting heart rate'), formula: 'Heart-rate ratio (Uth–Sørensen): VO₂max = 15.3 × HRmax ÷ HRrest' };
  }
}

// ── Engineering ──
export interface BeamResult { reactions: string; maxMoment: number; maxShear: number; maxDeflection: number | null; stress: number | null; notes: string[] }
/** Beam under one load. Units: length m, point load N, distributed load N/m, E in GPa, I in cm⁴, section modulus in cm³. */
export function beam(kind: string, load: string, L: number, P: number, E: number, I: number, a: number, Z: number): BeamResult {
  if (!(L > 0)) throw new ToolError('The span must be greater than zero.');
  if (!(P > 0)) throw new ToolError('The load must be greater than zero.');
  const EI = E > 0 && I > 0 ? E * 1e9 * I * 1e-8 : null;
  let R: string, M: number, V: number, d: number | null;
  const notes: string[] = [];
  if (kind === 'simple') {
    if (load === 'center') { R = `each support ${(P / 2).toFixed(2)} N`; M = (P * L) / 4; V = P / 2; d = EI ? (P * L ** 3) / (48 * EI) : null; }
    else if (load === 'uniform') { R = `each support ${((P * L) / 2).toFixed(2)} N (load ${P} N/m over ${L} m)`; M = (P * L * L) / 8; V = (P * L) / 2; d = EI ? (5 * P * L ** 4) / (384 * EI) : null; }
    else { if (!(a > 0 && a < L)) throw new ToolError('The load position must be between 0 and the span.'); const b = L - a; R = `left ${((P * b) / L).toFixed(2)} N, right ${((P * a) / L).toFixed(2)} N`; M = (P * a * b) / L; V = Math.max((P * b) / L, (P * a) / L); d = EI ? (P * a * a * b * b) / (3 * EI * L) : null; notes.push('The deflection given is under the load; the largest deflection is slightly different but within a few percent.'); }
  } else {
    if (load === 'uniform') { R = `fixed end: force ${(P * L).toFixed(2)} N, moment ${((P * L * L) / 2).toFixed(2)} N·m`; M = (P * L * L) / 2; V = P * L; d = EI ? (P * L ** 4) / (8 * EI) : null; }
    else { R = `fixed end: force ${P.toFixed(2)} N, moment ${(P * L).toFixed(2)} N·m`; M = P * L; V = P; d = EI ? (P * L ** 3) / (3 * EI) : null; }
  }
  return { reactions: R, maxMoment: M, maxShear: V, maxDeflection: d, stress: Z > 0 ? M / (Z * 1e-6) / 1e6 : null, notes: [...notes, d !== null ? `Deflection limit check: span/360 = ${((L / 360) * 1000).toFixed(1)} mm (a common limit for floors).` : 'Add E and I to get the deflection.'] };
}
export interface PipeResult { velocity: number; reynolds: number; friction: number; regime: string; headLoss: number; pressureDrop: number; hydraulicKw: number; shaftKw: number | null }
/** Darcy–Weisbach head loss. Flow L/s, diameter mm, length m, roughness mm, density kg/m³, viscosity mPa·s, extra head (static lift) m. */
export function pipe(flow: number, d: number, len: number, rough: number, rho: number, mu: number, lift: number, eff: number): PipeResult {
  if (!(flow > 0 && d > 0 && len > 0)) throw new ToolError('Flow, diameter and length must be greater than zero.');
  const D = d / 1000, Q = flow / 1000, A = (Math.PI * D * D) / 4, v = Q / A, Re = (rho * v * D) / (mu / 1000);
  const eD = rough / d;
  const f = Re < 2300 ? 64 / Re : 0.25 / Math.log10(eD / 3.7 + 5.74 / Re ** 0.9) ** 2;
  const hf = f * (len / D) * (v * v) / (2 * 9.80665), dp = rho * 9.80665 * hf;
  const hyd = (rho * 9.80665 * Q * (hf + lift)) / 1000;
  return { velocity: v, reynolds: Re, friction: f, regime: Re < 2300 ? 'laminar' : Re < 4000 ? 'transitional (result is approximate)' : 'turbulent', headLoss: hf, pressureDrop: dp, hydraulicKw: hyd, shaftKw: eff > 0 && eff <= 100 ? hyd / (eff / 100) : null };
}
export function gears(z1: number, z2: number, rpm: number, torque: number, module: number): { ratio: number; rpmOut: number; torqueOut: number; centre: number; d1: number; d2: number } {
  if (!(Number.isInteger(z1) && Number.isInteger(z2) && z1 >= 6 && z2 >= 6)) throw new ToolError('Tooth counts must be whole numbers of at least 6.');
  const ratio = z2 / z1;
  return { ratio, rpmOut: rpm / ratio, torqueOut: torque * ratio, centre: (module * (z1 + z2)) / 2, d1: module * z1, d2: module * z2 };
}
/** Saturation vapour pressure of water in kPa, Hyland–Wexler (as used by ASHRAE), temperature in °C. */
export function satPressure(t: number): number {
  const T = t + 273.15;
  if (t >= 0) return Math.exp(-5800.2206 / T + 1.3914993 - 0.048640239 * T + 0.000041764768 * T * T - 0.000000014452093 * T ** 3 + 6.5459673 * Math.log(T)) / 1000;
  return Math.exp(-5674.5359 / T + 6.3925247 - 0.009677843 * T + 0.00000062215701 * T * T + 2.0747825e-9 * T ** 3 - 9.484024e-13 * T ** 4 + 4.1635019 * Math.log(T)) / 1000;
}
export interface Psy { pws: number; pw: number; w: number; h: number; dew: number; wet: number; v: number; rho: number }
/** Moist-air properties at dry-bulb `t` °C, relative humidity `rh` % and pressure `p` kPa. */
export function psychro(t: number, rh: number, p: number): Psy {
  if (!(rh >= 0 && rh <= 100)) throw new ToolError('Relative humidity must be between 0 and 100%.');
  if (!(p > 30 && p < 200)) throw new ToolError('Pressure should be in kPa, for example 101.325 at sea level.');
  const pws = satPressure(t), pw = (rh / 100) * pws, W = (0.621945 * pw) / (p - pw);
  if (pw >= p) throw new ToolError('That temperature and humidity are impossible at this pressure (the air would be pure steam).');
  const h = 1.006 * t + W * (2501 + 1.86 * t);
  let lo = -60, hi = t;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; satPressure(m) < pw ? (lo = m) : (hi = m); }
  const dew = (lo + hi) / 2;
  // wet bulb: the temperature where adiabatic saturation gives the same enthalpy
  let wl = dew - 1, wh = t;
  for (let i = 0; i < 80; i++) { const m = (wl + wh) / 2, ws = (0.621945 * satPressure(m)) / (p - satPressure(m)), w2 = ((2501 - 2.326 * m) * ws - 1.006 * (t - m)) / (2501 + 1.86 * t - 4.186 * m); w2 > W ? (wh = m) : (wl = m); }
  const v = (0.287042 * (t + 273.15) * (1 + 1.607858 * W)) / p;
  return { pws, pw, w: W, h, dew, wet: (wl + wh) / 2, v, rho: (1 + W) / v };
}
export function lighting(area: number, lux: number, lumensPerFixture: number, cu: number, mf: number): { lumens: number; fixtures: number; watts100: number } {
  if (!(area > 0 && lux > 0 && lumensPerFixture > 0)) throw new ToolError('Area, target lux and lumens per fixture must be greater than zero.');
  if (!(cu > 0 && cu <= 1 && mf > 0 && mf <= 1)) throw new ToolError('Utilisation and maintenance factors must be between 0 and 1.');
  const lumens = (lux * area) / (cu * mf);
  return { lumens, fixtures: Math.ceil(lumens / lumensPerFixture), watts100: lumens / 100 };
}
