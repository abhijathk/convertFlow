// More electronics and hardware maths: digital logic, op-amps, filters, power, RF, MCU timing, sensors, component codes, displays, memory, Intel HEX.
import { E_SERIES } from './hw-core';
const fail = (m: string): never => { throw new Error(m); };
const TAU = 2 * Math.PI;

// ── Digital logic ───────────────────────────────────────────────────────
type Tok = { t: 'v' | 'op' | 'l' | 'r' | 'c'; s: string };
function lex(src: string): Tok[] {
  const out: Tok[] = []; let i = 0; const s = src.replace(/\bAND\b/gi, '&').replace(/\bNAND\b/gi, '@').replace(/\bNOR\b/gi, '$').replace(/\bXNOR\b/gi, '#').replace(/\bXOR\b/gi, '^').replace(/\bOR\b/gi, '|').replace(/\bNOT\b/gi, '!');
  while (i < s.length) { const c = s[i]; if (/\s/.test(c)) { i++; continue; } if (c === '(') out.push({ t: 'l', s: c }); else if (c === ')') out.push({ t: 'r', s: c }); else if ('&*.'.includes(c)) out.push({ t: 'op', s: '&' }); else if ('|+'.includes(c)) out.push({ t: 'op', s: '|' }); else if ('^⊕'.includes(c)) out.push({ t: 'op', s: '^' }); else if (c === '@' || c === '$' || c === '#') out.push({ t: 'op', s: c }); else if ('!~¬'.includes(c)) out.push({ t: 'op', s: '!' }); else if (c === "'") out.push({ t: 'op', s: "'" }); else if (/[01]/.test(c) && !/[A-Za-z]/.test(s[i + 1] ?? '')) out.push({ t: 'c', s: c }); else if (/[A-Za-z]/.test(c)) out.push({ t: 'v', s: c.toUpperCase() }); else fail(`Unexpected “${c}” in the expression.`); i++; }
  return out;
}
export interface BoolExpr { vars: string[]; eval: (v: Record<string, boolean>) => boolean }
export function parseBool(src: string): BoolExpr {
  const toks = lex(src); if (!toks.length) return fail('Enter a Boolean expression, e.g. A&B | !C.'); const vars = [...new Set(toks.filter(t => t.t === 'v').map(t => t.s))].sort(); if (vars.length > 6) fail('Use at most 6 variables.');
  let p = 0; type N = (v: Record<string, boolean>) => boolean; const peek = () => toks[p];
  const primary = (): N => { const t = toks[p++]; if (!t) return fail('The expression ends unexpectedly.'); let n: N; if (t.t === 'v') n = v => v[t.s]; else if (t.t === 'c') n = () => t.s === '1'; else if (t.t === 'l') { n = or(); if (toks[p++]?.t !== 'r') fail('Missing closing parenthesis.'); } else if (t.t === 'op' && t.s === '!') { const x = primary(); n = v => !x(v); } else return fail(`Unexpected “${t.s}”.`); while (peek()?.t === 'op' && peek().s === "'") { p++; const x = n; n = v => !x(v); } return n; };
  const and = (): N => { let a = primary(); while (peek() && (peek().t === 'v' || peek().t === 'c' || peek().t === 'l' || (peek().t === 'op' && (peek().s === '&' || peek().s === '@' || peek().s === '!')))) { const imp = peek().t !== 'op' || peek().s === '!'; let op = '&'; if (!imp) op = toks[p++].s; const b = primary(), x = a; a = op === '@' ? v => !(x(v) && b(v)) : v => x(v) && b(v); } return a; };
  const xor = (): N => { let a = and(); while (peek()?.t === 'op' && (peek().s === '^' || peek().s === '#')) { const op = toks[p++].s, b = and(), x = a; a = op === '^' ? v => x(v) !== b(v) : v => x(v) === b(v); } return a; };
  const or = (): N => { let a = xor(); while (peek()?.t === 'op' && (peek().s === '|' || peek().s === '$')) { const op = toks[p++].s, b = xor(), x = a; a = op === '|' ? v => x(v) || b(v) : v => !(x(v) || b(v)); } return a; };
  const root = or(); if (p < toks.length) fail(`Unexpected “${toks[p].s}”.`);
  return { vars, eval: root };
}
export function truthTable(e: BoolExpr): { rows: { inputs: number[]; out: number }[]; minterms: number[]; maxterms: number[] } {
  const n = e.vars.length, rows: { inputs: number[]; out: number }[] = [], minterms: number[] = [], maxterms: number[] = [];
  for (let m = 0; m < 1 << n; m++) { const inputs = e.vars.map((_, i) => (m >> (n - 1 - i)) & 1), v: Record<string, boolean> = {}; e.vars.forEach((x, i) => (v[x] = !!inputs[i])); const o = e.eval(v) ? 1 : 0; rows.push({ inputs, out: o }); (o ? minterms : maxterms).push(m); }
  return { rows, minterms, maxterms };
}
/** Quine–McCluskey minimisation; returns implicants as strings of 0/1/- over the variables. */
export function minimise(minterms: number[], n: number, dontCare: number[] = []): string[] {
  if (!minterms.length) return []; if (minterms.length + dontCare.length === 1 << n && minterms.length) return ['-'.repeat(n)];
  let terms = new Set([...minterms, ...dontCare].map(m => m.toString(2).padStart(n, '0'))), primes: string[] = [];
  while (terms.size) { const used = new Set<string>(), next = new Set<string>(), arr = [...terms]; for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) { let d = -1; for (let k = 0; k < n; k++) if (arr[i][k] !== arr[j][k]) { if (d >= 0) { d = -2; break; } d = k; } if (d >= 0) { next.add(arr[i].slice(0, d) + '-' + arr[i].slice(d + 1)); used.add(arr[i]); used.add(arr[j]); } } for (const t of arr) if (!used.has(t)) primes.push(t); terms = next; }
  primes = [...new Set(primes)]; const covers = (imp: string, m: number) => { const b = m.toString(2).padStart(n, '0'); return [...imp].every((c, i) => c === '-' || c === b[i]); };
  const chosen = new Set<string>(), left = new Set(minterms); for (const m of minterms) { const c = primes.filter(p => covers(p, m)); if (c.length === 1) chosen.add(c[0]); } for (const c of chosen) for (const m of [...left]) if (covers(c, m)) left.delete(m);
  while (left.size) { let best = '', cnt = -1; for (const p of primes) { if (chosen.has(p)) continue; const k = [...left].filter(m => covers(p, m)).length; if (k > cnt || (k === cnt && p.split('-').length > best.split('-').length)) { best = p; cnt = k; } } if (cnt <= 0) break; chosen.add(best); for (const m of [...left]) if (covers(best, m)) left.delete(m); }
  return [...chosen].sort((a, b) => a.replace(/-/g, '2').localeCompare(b.replace(/-/g, '2')));
}
export function implicantsToSop(imps: string[], vars: string[], style: 'and' | 'dot' = 'and'): string {
  if (!imps.length) return '0'; if (imps.some(i => /^-+$/.test(i))) return '1';
  return imps.map(i => { const lits = [...i].map((c, k) => (c === '-' ? '' : c === '1' ? vars[k] : vars[k] + "'")).filter(Boolean); return lits.join(style === 'dot' ? '·' : ''); }).join(' + ');
}
export function kmap(e: BoolExpr): { rowLabels: string[]; colLabels: string[]; cells: number[][]; rowVars: string; colVars: string } {
  const n = e.vars.length; if (n < 2 || n > 4) return fail('A Karnaugh map needs 2 to 4 variables.'); const gray = (k: number) => (k === 1 ? ['0', '1'] : k === 2 ? ['00', '01', '11', '10'] : fail('x')); const rv = Math.floor(n / 2), cv = n - rv, rl = gray(rv), cl = gray(cv);
  const cells = rl.map(r => cl.map(c => { const bits = r + c, v: Record<string, boolean> = {}; e.vars.forEach((x, i) => (v[x] = bits[i] === '1')); return e.eval(v) ? 1 : 0; }));
  return { rowLabels: rl, colLabels: cl, cells, rowVars: e.vars.slice(0, rv).join(''), colVars: e.vars.slice(rv).join('') };
}

// ── Op-amps and filters ─────────────────────────────────────────────────
export const opamp = {
  inverting: (rin: number, rf: number) => ({ gain: -rf / rin }), nonInverting: (rg: number, rf: number) => ({ gain: 1 + rf / rg }),
  summing: (rf: number, rs: number[], vs: number[]) => ({ vout: -rf * rs.reduce((s, r, i) => s + vs[i] / r, 0) }),
  differential: (r1: number, r2: number, v1: number, v2: number) => ({ vout: (r2 / r1) * (v2 - v1) }),
  integratorFc: (r: number, c: number) => 1 / (TAU * r * c),
  schmitt: (r1: number, r2: number, vsat: number, vref = 0) => { const k = r1 / (r1 + r2); return { high: vref * (1 - k) + vsat * k, low: vref * (1 - k) - vsat * k }; },
  sallenKeyLp: (r: number, c: number) => ({ fc: 1 / (TAU * r * c), q: 0.5 }),
  /** Unity-gain Sallen–Key low-pass with chosen R1=R2 and C1, C2 for a given Q. */
  sallenKeyDesign: (fc: number, q: number, r: number) => { const c1 = (2 * q) / (TAU * fc * r), c2 = 1 / (2 * q * TAU * fc * r); return { c1, c2 }; },
};
export const rcFilter = (r: number, c: number, f: number) => { const fc = 1 / (TAU * r * c), x = f / fc; return { fc, lowGain: 1 / Math.sqrt(1 + x * x), highGain: x / Math.sqrt(1 + x * x), phase: Math.atan(x) * 180 / Math.PI }; };
/** Butterworth ladder low-pass element values (normalised g_k scaled to impedance R and cutoff fc). */
export function butterworthLadder(n: number, fc: number, r: number): { kind: 'C' | 'L'; value: number }[] {
  if (n < 1 || n > 10) return fail('Order must be from 1 to 10.'); const w = TAU * fc, out: { kind: 'C' | 'L'; value: number }[] = [];
  for (let k = 1; k <= n; k++) { const g = 2 * Math.sin(((2 * k - 1) * Math.PI) / (2 * n)); out.push(k % 2 === 1 ? { kind: 'C', value: g / (r * w) } : { kind: 'L', value: (g * r) / w }); } return out;
}
export const butterworthResponse = (n: number, fc: number, f: number) => -10 * Math.log10(1 + (f / fc) ** (2 * n));
export const twinT = (r: number, c: number) => 1 / (TAU * r * c);
export const bandpassRlc = (r: number, l: number, c: number) => { const f0 = 1 / (TAU * Math.sqrt(l * c)), q = (1 / r) * Math.sqrt(l / c); return { f0, q, bw: f0 / q, fLow: f0 * (Math.sqrt(1 + 1 / (4 * q * q)) - 1 / (2 * q)), fHigh: f0 * (Math.sqrt(1 + 1 / (4 * q * q)) + 1 / (2 * q)) }; };

// ── Transistors, regulators, converters ─────────────────────────────────
export const bjtSwitch = (vin: number, ic: number, hfe: number, vbe = 0.7, overdrive = 10) => { const ib = ic / Math.min(hfe, overdrive); return { ib, rb: (vin - vbe) / ib, forcedBeta: Math.min(hfe, overdrive) }; };
export const mosfetSwitch = (vgs: number, qg: number, igate: number, rds: number, id: number) => ({ tSwitch: qg / igate, rg: vgs / igate, pCond: id * id * rds });
export const lm317 = (r1: number, r2: number, iadj = 50e-6) => 1.25 * (1 + r2 / r1) + iadj * r2;
export const lm317R2 = (vout: number, r1: number) => r1 * (vout / 1.25 - 1);
export const linearReg = (vin: number, vout: number, i: number, quiescent = 0) => ({ p: (vin - vout) * i + vin * quiescent, eff: (vout * i) / (vin * (i + quiescent)) * 100 });
export const heatsink = (p: number, tj: number, ta: number, rjc: number, rcs: number) => { const total = (tj - ta) / p; return { total, rsa: total - rjc - rcs }; };
export const buck = (vin: number, vout: number, iout: number, f: number, ripplePct = 30, vripple = 0.05) => { const d = vout / vin, dI = (ripplePct / 100) * iout, l = ((vin - vout) * d) / (f * dI), c = dI / (8 * f * vripple); return { duty: d, l, c, dI, ipeak: iout + dI / 2 }; };
export const boost = (vin: number, vout: number, iout: number, f: number, ripplePct = 30, vripple = 0.05) => { const d = 1 - vin / vout, iin = (iout * vout) / vin, dI = (ripplePct / 100) * iin, l = (vin * d) / (f * dI), c = (iout * d) / (f * vripple); return { duty: d, l, c, iin, ipeak: iin + dI / 2 }; };
export const rectifierCap = (iload: number, f: number, vripple: number, kind: 'half' | 'full') => iload / ((kind === 'full' ? 2 : 1) * f * vripple);
export const acWave = (v: number, kind: 'rms' | 'peak' | 'pp') => { const peak = kind === 'rms' ? v * Math.SQRT2 : kind === 'peak' ? v : v / 2; return { peak, rms: peak / Math.SQRT2, pp: peak * 2, avg: (2 * peak) / Math.PI }; };
export const threePhase = (vLine: number, i: number, pf: number) => ({ s: Math.sqrt(3) * vLine * i, p: Math.sqrt(3) * vLine * i * pf, q: Math.sqrt(3) * vLine * i * Math.sqrt(1 - pf * pf), vPhase: vLine / Math.sqrt(3) });
export const pfCorrection = (p: number, pf1: number, pf2: number, v: number, f: number) => { const qc = p * (Math.tan(Math.acos(pf1)) - Math.tan(Math.acos(pf2))); return { qc, c: qc / (TAU * f * v * v) }; };
export const transformer = (vp: number, np: number, ns: number, iload: number, eff = 100) => { const vs = (vp * ns) / np; return { vs, ip: (vs * iload) / (vp * (eff / 100)), ratio: np / ns }; };
export const batteryPack = (cellV: number, cellAh: number, s: number, p: number) => ({ v: cellV * s, ah: cellAh * p, wh: cellV * s * cellAh * p, cells: s * p });
export const chargeTime = (ah: number, i: number, eff = 85) => ah / (i * (eff / 100));
export const solarSize = (dailyWh: number, sunHours: number, panelW: number, loss = 25, batteryV = 12, autonomyDays = 2, dod = 50) => { const need = dailyWh / (1 - loss / 100), panels = Math.ceil(need / (sunHours * panelW)), bankWh = (dailyWh * autonomyDays) / (dod / 100); return { panels, wattsNeeded: need / sunHours, bankWh, bankAh: bankWh / batteryV }; };

// ── RF and transmission lines ───────────────────────────────────────────
export const swr = { fromGamma: (g: number) => (1 + Math.abs(g)) / (1 - Math.abs(g)), fromReturnLoss: (rl: number) => { const g = 10 ** (-rl / 20); return (1 + g) / (1 - g); }, returnLoss: (vswr: number) => -20 * Math.log10((vswr - 1) / (vswr + 1)), gamma: (vswr: number) => (vswr - 1) / (vswr + 1), mismatchLoss: (vswr: number) => -10 * Math.log10(1 - ((vswr - 1) / (vswr + 1)) ** 2) };
export const reflection = (zl: number, z0: number) => (zl - z0) / (zl + z0);
export const fspl = (dKm: number, fMHz: number) => 20 * Math.log10(dKm) + 20 * Math.log10(fMHz) + 32.44;
export const linkBudget = (ptDbm: number, gtDb: number, grDb: number, lossDb: number, dKm: number, fMHz: number, sensDbm: number) => { const path = fspl(dKm, fMHz), rx = ptDbm + gtDb + grDb - lossDb - path; return { path, rx, margin: rx - sensDbm }; };
export const dipole = (fMHz: number, vf = 0.95) => { const lam = 299.792458 / fMHz; return { wavelength: lam, half: (lam * vf) / 2, quarter: (lam * vf) / 4, total: (lam * vf) / 2 }; };
export const microstrip = (w: number, h: number, t: number, er: number) => { const z = (87 / Math.sqrt(er + 1.41)) * Math.log((5.98 * h) / (0.8 * w + t)), eeff = (er + 1) / 2 + ((er - 1) / 2) / Math.sqrt(1 + (12 * h) / w); return { z0: z, eeff }; };
export const coaxLength = (fMHz: number, vf: number, fraction = 0.25) => (299.792458 / fMHz) * vf * fraction;

// ── Embedded / MCU timing ───────────────────────────────────────────────
export function timerSolve(fclk: number, target: number, bits: number, prescalers: number[], mode: 'overflow' | 'ctc' | 'pwm'): { prescaler: number; top: number; actual: number; error: number; ok: boolean }[] {
  const max = 2 ** bits; const res = prescalers.map(p => { let top: number; if (mode === 'ctc') top = Math.round(fclk / (2 * p * target)) - 1 + 0; else if (mode === 'overflow') top = max - 1; else top = max - 1; const n = mode === 'overflow' ? fclk / (p * max) : mode === 'ctc' ? fclk / (2 * p * (top + 1)) : fclk / (p * max); const topC = mode === 'ctc' ? top : max - 1; return { prescaler: p, top: topC, actual: n, error: ((n - target) / target) * 100, ok: topC >= 0 && topC < max }; });
  return res.filter(r => r.ok).sort((a, b) => Math.abs(a.error) - Math.abs(b.error));
}
export const baudError = (fclk: number, baud: number, oversample = 16) => { const div = Math.max(1, Math.round(fclk / (oversample * baud))), actual = fclk / (oversample * div); return { div, actual, error: ((actual - baud) / baud) * 100 }; };
export const i2cPullup = (vdd: number, tr: number, cb: number, ilow = 3e-3, vol = 0.4) => ({ rMax: tr / (0.8473 * cb), rMin: (vdd - vol) / ilow });
export const crystalCaps = (cl: number, cstray = 3e-12) => 2 * (cl - cstray);
export const timerTickFrequency = (fclk: number, prescaler: number) => fclk / prescaler;
export const adcToVolts = (code: number, bits: number, vref: number) => (code / (2 ** bits - 1)) * vref;

// ── Sensors ─────────────────────────────────────────────────────────────
export const thermistorBeta = (r: number, r0: number, t0c: number, beta: number) => 1 / (1 / (t0c + 273.15) + Math.log(r / r0) / beta) - 273.15;
export const thermistorR = (tc: number, r0: number, t0c: number, beta: number) => r0 * Math.exp(beta * (1 / (tc + 273.15) - 1 / (t0c + 273.15)));
export function steinhartCoeffs(p: [number, number][]): { a: number; b: number; c: number } {
  if (p.length !== 3) return fail('Three temperature/resistance pairs are needed.'); const L = p.map(([, r]) => Math.log(r)), Y = p.map(([t]) => 1 / (t + 273.15));
  const g2 = (Y[1] - Y[0]) / (L[1] - L[0]), g3 = (Y[2] - Y[0]) / (L[2] - L[0]), c = ((g3 - g2) / (L[2] - L[1])) / (L[0] + L[1] + L[2]), b = g2 - c * (L[0] * L[0] + L[0] * L[1] + L[1] * L[1]), a = Y[0] - (b + c * L[0] * L[0]) * L[0]; return { a, b, c };
}
export const steinhart = (r: number, k: { a: number; b: number; c: number }) => { const l = Math.log(r); return 1 / (k.a + k.b * l + k.c * l ** 3) - 273.15; };
const CVD = { A: 3.9083e-3, B: -5.775e-7 };
export const rtdResistance = (tc: number, r0 = 100) => (tc >= 0 ? r0 * (1 + CVD.A * tc + CVD.B * tc * tc) : r0 * (1 + CVD.A * tc + CVD.B * tc * tc - 4.183e-12 * (tc - 100) * tc ** 3));
export const rtdTemperature = (r: number, r0 = 100) => { if (r >= r0) return (-CVD.A + Math.sqrt(CVD.A ** 2 - 4 * CVD.B * (1 - r / r0))) / (2 * CVD.B); let t = (r / r0 - 1) / CVD.A; for (let i = 0; i < 40; i++) t -= (rtdResistance(t, r0) - r) / (r0 * (CVD.A + 2 * CVD.B * t)); return t; };
export const strainBridge = (vex: number, gf: number, strainMicro: number, kind: 'quarter' | 'half' | 'full' = 'quarter') => vex * gf * (strainMicro * 1e-6) * ({ quarter: 1 / 4, half: 1 / 2, full: 1 }[kind]);
export const dividerForNtc = (vcc: number, rfixed: number, r: number) => (vcc * r) / (r + rfixed);

// ── Component codes ─────────────────────────────────────────────────────
export function decodeCapCode(code: string): { pf: number; tol?: string } {
  const m = code.trim().toUpperCase().match(/^(\d{2,3})([A-Z])?$/); if (!m) return fail('Enter a code such as 104, 473 or 22J.'); const d = m[1], tolMap: Record<string, string> = { B: '±0.1 pF', C: '±0.25 pF', D: '±0.5 pF', F: '±1%', G: '±2%', J: '±5%', K: '±10%', M: '±20%', Z: '+80/−20%' };
  const pf = d.length === 2 ? Number(d) : Number(d.slice(0, 2)) * 10 ** Number(d[2]); return { pf, tol: m[2] ? tolMap[m[2]] ?? 'unknown letter' : undefined };
}
const EIA96 = [100, 102, 105, 107, 110, 113, 115, 118, 121, 124, 127, 130, 133, 137, 140, 143, 147, 150, 154, 158, 162, 165, 169, 174, 178, 182, 187, 191, 196, 200, 205, 210, 215, 221, 226, 232, 237, 243, 249, 255, 261, 267, 274, 280, 287, 294, 301, 309, 316, 324, 332, 340, 348, 357, 365, 374, 383, 392, 402, 412, 422, 432, 442, 453, 464, 475, 487, 499, 511, 523, 536, 549, 562, 576, 590, 604, 619, 634, 649, 665, 681, 698, 715, 732, 750, 768, 787, 806, 825, 845, 866, 887, 909, 931, 953, 976];
const EIA96_MULT: Record<string, number> = { Z: 0.001, Y: 0.01, R: 0.01, X: 0.1, S: 0.1, A: 1, B: 10, H: 10, C: 100, D: 1000, E: 1e4, F: 1e5 };
export function decodeSmdResistor(code: string): { ohms: number; style: string } {
  const c = code.trim().toUpperCase(); let m = c.match(/^(\d{2})([A-Z])$/);
  if (m && EIA96_MULT[m[2]] !== undefined) { const i = Number(m[1]); if (i < 1 || i > 96) fail('EIA-96 codes run from 01 to 96.'); return { ohms: EIA96[i - 1] * EIA96_MULT[m[2]], style: 'EIA-96 (1%)' }; }
  m = c.match(/^(\d+)R(\d*)$/) ?? c.match(/^(\d*)([RKM])(\d*)$/) as RegExpMatchArray | null; const t = c.match(/^(\d*)([RKM])(\d*)$/);
  if (t) { const mult = { R: 1, K: 1e3, M: 1e6 }[t[2] as 'R'], v = Number(`${t[1] || '0'}.${t[3] || '0'}`) * mult; return { ohms: v, style: 'R-notation' }; }
  const d = c.match(/^(\d{3,4})$/); if (d) { const s = d[1], n = s.length === 3 ? Number(s.slice(0, 2)) : Number(s.slice(0, 3)), e = Number(s[s.length - 1]); return { ohms: n * 10 ** e, style: s.length === 3 ? '3-digit (5%)' : '4-digit (1%)' }; }
  return fail('Enter a code such as 103, 4701, 4R7 or 01C.');
}
export const smdResistorCode = (ohms: number) => { if (!(ohms > 0)) return fail('Enter a positive resistance.'); const e = Math.floor(Math.log10(ohms)), m3 = Math.round(ohms / 10 ** (e - 1)), m4 = Math.round(ohms / 10 ** (e - 2)); return { three: `${m3}${Math.max(0, e - 1)}`.length === 3 && m3 < 100 ? `${m3}${e - 1}` : null, four: m4 < 1000 ? `${m4}${e - 2}` : null }; };
export const capCharge = (v: number, r: number, c: number, t: number) => ({ vc: v * (1 - Math.exp(-t / (r * c))), vcDis: v * Math.exp(-t / (r * c)), tau: r * c });
export const capTimeTo = (v: number, target: number, r: number, c: number, charging = true) => (charging ? -r * c * Math.log(1 - target / v) : -r * c * Math.log(target / v));
export const capEnergy = (c: number, v: number) => 0.5 * c * v * v;
export const RESISTIVITY: Record<string, number> = { copper: 1.68e-8, silver: 1.59e-8, gold: 2.44e-8, aluminium: 2.82e-8, tungsten: 5.6e-8, iron: 9.7e-8, nichrome: 1.1e-6, constantan: 4.9e-7, brass: 6.4e-8, steel: 1.43e-7 };
export const wireResistance = (rho: number, lengthM: number, diameterMm: number) => (rho * lengthM) / (Math.PI * (diameterMm * 1e-3 / 2) ** 2);
export const SEVEN_SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', A: 'abcefg', B: 'cdefg', C: 'adef', D: 'bcdeg', E: 'adefg', F: 'aefg', H: 'bcefg', L: 'def', P: 'abefg', U: 'bcdef', '-': 'g', ' ': '' };
export function sevenSegment(ch: string, common: 'cathode' | 'anode') { const segs = SEVEN_SEG[ch.toUpperCase()]; if (segs === undefined) return fail(`No seven-segment pattern for “${ch}”.`); let v = 0; 'abcdefg'.split('').forEach((s, i) => { if (segs.includes(s)) v |= 1 << i; }); if (common === 'anode') v = ~v & 0x7f; const dp = common === 'anode' ? 0x80 : 0; return { segments: segs, value: v | dp, hex: '0x' + (v | dp).toString(16).toUpperCase().padStart(2, '0'), bin: (v | dp).toString(2).padStart(8, '0') }; }
/** Best pair of preferred-value resistors (series or parallel) for a target value. */
export function resistorPair(target: number, series: string): { r1: number; r2: number; kind: 'series' | 'parallel'; value: number; error: number }[] {
  const base = E_SERIES[series], vals: number[] = []; for (let e = -1; e <= 7; e++) for (const b of base) vals.push(b * 10 ** e); const out: { r1: number; r2: number; kind: 'series' | 'parallel'; value: number; error: number }[] = [];
  const lo = target / 100, hi = target * 100; const v = vals.filter(x => x >= lo && x <= hi);
  for (const a of v) for (const b of v) { if (b < a) continue; const s = a + b, p = (a * b) / (a + b); out.push({ r1: a, r2: b, kind: 'series', value: s, error: ((s - target) / target) * 100 }, { r1: a, r2: b, kind: 'parallel', value: p, error: ((p - target) / target) * 100 }); }
  return out.sort((x, y) => Math.abs(x.error) - Math.abs(y.error) || (x.kind === 'series' ? 0 : 1) - (y.kind === 'series' ? 0 : 1)).slice(0, 6);
}
/** Divider with preferred values: closest pair giving Vout/Vin = ratio. */
export function dividerPair(ratio: number, series: string, rtotalApprox: number): { r1: number; r2: number; ratio: number; error: number }[] {
  if (!(ratio > 0 && ratio < 1)) return fail('The ratio Vout/Vin must be between 0 and 1.'); const base = E_SERIES[series], vals: number[] = []; for (let e = -1; e <= 7; e++) for (const b of base) vals.push(b * 10 ** e); const near = vals.filter(x => x >= rtotalApprox / 50 && x <= rtotalApprox * 50), out: { r1: number; r2: number; ratio: number; error: number }[] = [];
  for (const r1 of near) for (const r2 of near) { const k = r2 / (r1 + r2); if (Math.abs(r1 + r2 - rtotalApprox) / rtotalApprox < 0.6) out.push({ r1, r2, ratio: k, error: ((k - ratio) / ratio) * 100 }); } return out.sort((a, b) => Math.abs(a.error) - Math.abs(b.error)).slice(0, 6);
}

// ── Displays, memory and storage ────────────────────────────────────────
export const display = (w: number, h: number, diagIn: number) => { const dpx = Math.hypot(w, h), ppi = dpx / diagIn, g = (a: number, b: number): number => (b ? g(b, a % b) : a), d = g(w, h), widthIn = (diagIn * w) / dpx, heightIn = (diagIn * h) / dpx; return { ppi, aspect: `${w / d}:${h / d}`, widthIn, heightIn, widthCm: widthIn * 2.54, heightCm: heightIn * 2.54, pixels: w * h, mp: (w * h) / 1e6, dotPitchMm: 25.4 / ppi, retinaDistanceIn: 3438 / ppi }; };
export const frameTimeMs = (fps: number) => 1000 / fps;
export const ddrBandwidth = (mts: number, busBits = 64, channels = 1) => ({ gbps: (mts * busBits * channels) / 8 / 1000, name: `PC-${Math.round((mts * busBits) / 8)}` });
export const casLatencyNs = (cl: number, mts: number) => (cl * 2000) / mts;
export const PCIE: Record<string, { gts: number; enc: number }> = { '1.0': { gts: 2.5, enc: 8 / 10 }, '2.0': { gts: 5, enc: 8 / 10 }, '3.0': { gts: 8, enc: 128 / 130 }, '4.0': { gts: 16, enc: 128 / 130 }, '5.0': { gts: 32, enc: 128 / 130 }, '6.0': { gts: 64, enc: 0.98 } };
export const pcieBandwidth = (gen: string, lanes: number) => { const g = PCIE[gen]; return { gbps: (g.gts * g.enc * lanes) / 8 }; };
export const ssdLife = (tbw: number, gbPerDay: number) => ({ years: (tbw * 1000) / gbPerDay / 365, dwpd: (gbPerDay / 1000) / (tbw / 1825) });
export const powerCost = (watts: number, hoursPerDay: number, ratePerKwh: number) => { const kwhDay = (watts * hoursPerDay) / 1000; return { kwhDay, day: kwhDay * ratePerKwh, month: kwhDay * 30.4375 * ratePerKwh, year: kwhDay * 365.25 * ratePerKwh }; };
export const addressLines = (bytes: number) => Math.ceil(Math.log2(bytes));
export const memoryMap = (base: number, size: number) => ({ start: base, end: base + size - 1, lines: addressLines(size) });

// ── Intel HEX ───────────────────────────────────────────────────────────
export interface HexRecord { addr: number; type: number; data: number[]; ok: boolean; line: number }
export function parseIntelHex(text: string): { records: HexRecord[]; bytes: Map<number, number>; segments: { start: number; end: number }[]; errors: string[]; startAddr?: number } {
  const records: HexRecord[] = [], bytes = new Map<number, number>(), errors: string[] = []; let base = 0, startAddr: number | undefined;
  text.split(/\r?\n/).forEach((raw, i) => { const l = raw.trim(); if (!l) return; if (l[0] !== ':' || !/^:([0-9A-Fa-f]{2})+$/.test(l)) { errors.push(`Line ${i + 1}: not an Intel HEX record.`); return; } const b = l.slice(1).match(/../g)!.map(x => parseInt(x, 16)), len = b[0], addr = (b[1] << 8) | b[2], type = b[3], data = b.slice(4, 4 + len);
    if (b.length !== len + 5) { errors.push(`Line ${i + 1}: length byte says ${len} but the record has ${b.length - 5} data bytes.`); return; } const ok = (b.reduce((s, x) => s + x, 0) & 0xff) === 0; if (!ok) errors.push(`Line ${i + 1}: checksum error.`); records.push({ addr, type, data, ok, line: i + 1 });
    if (type === 0) data.forEach((d, k) => bytes.set(base + addr + k, d)); else if (type === 2) base = ((data[0] << 8) | data[1]) * 16; else if (type === 4) base = ((data[0] << 8) | data[1]) * 65536; else if (type === 5) startAddr = ((data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3]) >>> 0; });
  const addrs = [...bytes.keys()].sort((a, c) => a - c), segments: { start: number; end: number }[] = []; for (const a of addrs) { const s = segments[segments.length - 1]; if (s && a === s.end + 1) s.end = a; else segments.push({ start: a, end: a }); }
  return { records, bytes, segments, errors, startAddr };
}
export function toIntelHex(data: Uint8Array, base = 0, perLine = 16, startAddr?: number): string {
  const lines: string[] = [], rec = (type: number, addr: number, d: number[]) => { const b = [d.length, (addr >> 8) & 255, addr & 255, type, ...d], sum = (-b.reduce((s, x) => s + x, 0)) & 255; return ':' + [...b, sum].map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(''); };
  let upper = -1; for (let i = 0; i < data.length; i += perLine) { const a = base + i, hi = a >>> 16; if (hi !== upper) { upper = hi; if (hi > 0 || base > 0xffff) lines.push(rec(4, 0, [(hi >> 8) & 255, hi & 255])); } const chunk = Array.from(data.subarray(i, Math.min(i + perLine, data.length))); const room = 0x10000 - (a & 0xffff); lines.push(...(chunk.length > room ? [rec(0, a & 0xffff, chunk.slice(0, room)), ...(() => { upper = (a >>> 16) + 1; return [rec(4, 0, [(upper >> 8) & 255, upper & 255]), rec(0, 0, chunk.slice(room))]; })()] : [rec(0, a & 0xffff, chunk)])); }
  if (startAddr !== undefined) lines.push(rec(5, 0, [(startAddr >>> 24) & 255, (startAddr >> 16) & 255, (startAddr >> 8) & 255, startAddr & 255])); lines.push(':00000001FF'); return lines.join('\n');
}
/** Split a register value into named bit fields written as `name:hi:lo` or `name:bit`. */
export function decodeRegister(value: bigint, bits: number, spec: string): { name: string; hi: number; lo: number; value: bigint }[] {
  if (bits < 1 || bits > 64) fail('Register width must be 1 to 64 bits.'); return spec.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean).map(s => { const p = s.split(':').map(x => x.trim()); if (p.length < 2 || p.length > 3) fail(`Could not read field “${s}”. Write name:hi:lo or name:bit.`); const hi = Number(p[1]), lo = p.length === 3 ? Number(p[2]) : hi; if (!Number.isInteger(hi) || !Number.isInteger(lo) || hi < lo || lo < 0 || hi >= bits) fail(`Field “${s}” is outside a ${bits}-bit register.`); return { name: p[0], hi, lo, value: (value >> BigInt(lo)) & ((1n << BigInt(hi - lo + 1)) - 1n) }; });
}
