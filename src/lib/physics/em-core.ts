// Electromagnetism and circuit maths: fields, charged-particle motion, modified nodal analysis, devices and transmission lines.
export const K_E = 8.9875517923e9, EPS0 = 8.8541878128e-12, MU0 = 1.25663706212e-6, Q_E = 1.602176634e-19, M_E = 9.1093837015e-31, M_P = 1.67262192369e-27, C0 = 299792458, H_PLANCK = 6.62607015e-34, K_BOLT = 1.380649e-23;
export type V3 = [number, number, number];
// ── Electrostatics ──────────────────────────────────────────────────────
export interface Charge { x: number; y: number; q: number }
export function eField(charges: Charge[], x: number, y: number, soft = 1e-3): [number, number] { let ex = 0, ey = 0; for (const c of charges) { const dx = x - c.x, dy = y - c.y, r2 = dx * dx + dy * dy + soft * soft, r3 = r2 * Math.sqrt(r2); ex += (c.q * dx) / r3; ey += (c.q * dy) / r3; } return [ex, ey]; }
export const potential = (charges: Charge[], x: number, y: number, soft = 1e-3) => charges.reduce((s, c) => s + c.q / Math.sqrt((x - c.x) ** 2 + (y - c.y) ** 2 + soft * soft), 0);
export const coulombForce = (q1: number, q2: number, r: number) => (K_E * q1 * q2) / (r * r);
export const capacitance = (A: number, d: number, er = 1) => (EPS0 * er * A) / d;
// ── Magnetostatics ──────────────────────────────────────────────────────
/** Magnetic field (T) at point p from a closed polyline loop carrying current I, by Biot–Savart numerical integration. */
export function biotSavart(loop: V3[], I: number, p: V3): V3 {
  let bx = 0, by = 0, bz = 0; const n = loop.length; for (let i = 0; i < n; i++) { const a = loop[i], b = loop[(i + 1) % n], dl = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r = [p[0] - m[0], p[1] - m[1], p[2] - m[2]], r2 = r[0] ** 2 + r[1] ** 2 + r[2] ** 2 + 1e-12, r3 = r2 * Math.sqrt(r2), c = [dl[1] * r[2] - dl[2] * r[1], dl[2] * r[0] - dl[0] * r[2], dl[0] * r[1] - dl[1] * r[0]]; bx += c[0] / r3; by += c[1] / r3; bz += c[2] / r3; }
  const k = (MU0 * I) / (4 * Math.PI); return [k * bx, k * by, k * bz];
}
export const circleLoop = (R: number, z0 = 0, n = 240): V3[] => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n; return [R * Math.cos(a), R * Math.sin(a), z0] as V3; });
export const loopAxisB = (I: number, R: number, z: number, N = 1) => (MU0 * N * I * R * R) / (2 * (R * R + z * z) ** 1.5);
export const wireB = (I: number, r: number) => (MU0 * I) / (2 * Math.PI * r);
export const wireForcePerLength = (I1: number, I2: number, d: number) => (MU0 * I1 * I2) / (2 * Math.PI * d);
export const solenoidB = (n: number, I: number, mur = 1) => MU0 * mur * n * I;
export const helmholtzCentre = (I: number, R: number, N = 1) => ((4 / 5) ** 1.5 * MU0 * N * I) / R;
// ── Charged particles (Boris integrator) ────────────────────────────────
export function borisStep(x: V3, v: V3, qm: number, E: V3, B: V3, dt: number): void {
  const h = (qm * dt) / 2, vm: V3 = [v[0] + h * E[0], v[1] + h * E[1], v[2] + h * E[2]], t: V3 = [h * B[0], h * B[1], h * B[2]], t2 = t[0] ** 2 + t[1] ** 2 + t[2] ** 2, s: V3 = [(2 * t[0]) / (1 + t2), (2 * t[1]) / (1 + t2), (2 * t[2]) / (1 + t2)];
  const cr = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const vp = cr(vm, t), vpr: V3 = [vm[0] + vp[0], vm[1] + vp[1], vm[2] + vp[2]], vq = cr(vpr, s), vplus: V3 = [vm[0] + vq[0], vm[1] + vq[1], vm[2] + vq[2]];
  v[0] = vplus[0] + h * E[0]; v[1] = vplus[1] + h * E[1]; v[2] = vplus[2] + h * E[2]; x[0] += v[0] * dt; x[1] += v[1] * dt; x[2] += v[2] * dt;
}
export const gyroRadius = (m: number, v: number, q: number, B: number) => (m * v) / (Math.abs(q) * B);
export const gyroFrequency = (q: number, B: number, m: number) => (Math.abs(q) * B) / m;
// ── Circuit analysis (modified nodal analysis) ──────────────────────────
export type Cx = [number, number];
export const cadd = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]], cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], cdiv = (a: Cx, b: Cx): Cx => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, cabs = (a: Cx) => Math.hypot(a[0], a[1]), carg = (a: Cx) => Math.atan2(a[1], a[0]);
/** Solve the complex linear system A x = b by Gaussian elimination with partial pivoting. */
export function csolve(A: Cx[][], b: Cx[]): Cx[] {
  const n = b.length, M = A.map((r, i) => [...r.map(v => [...v] as Cx), [...b[i]] as Cx]); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (cabs(M[r][c]) > cabs(M[p][c])) p = r; if (cabs(M[p][c]) < 1e-18) throw new Error('The circuit has no unique solution (floating node, a loop of ideal voltage sources, or a short circuit).'); [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = cdiv(M[r][c], M[c][c]); for (let k = c; k <= n; k++) { const t = cmul(f, M[c][k]); M[r][k] = [M[r][k][0] - t[0], M[r][k][1] - t[1]]; } } }
  return M.map((r, i) => cdiv(r[n], r[i]));
}
export interface Elem { kind: 'R' | 'C' | 'L' | 'V' | 'I'; name: string; a: number; b: number; val: number; ac?: number; wave?: { type: 'dc' | 'sin' | 'pulse'; amp: number; freq: number; off: number; duty?: number } }
export interface Netlist { elems: Elem[]; nodes: string[]; nameToIndex: Record<string, number> }
const SI: Record<string, number> = { f: 1e-15, p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, k: 1e3, meg: 1e6, g: 1e9, t: 1e12 };
export function parseValue(s: string): number { const m = s.trim().toLowerCase().match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*(meg|[fpnuµmkgt])?[a-zµΩ]*$/); if (!m) throw new Error(`Cannot read the value “${s}”.`); return Number(m[1]) * (m[2] ? SI[m[2]] : 1); }
export function parseNetlist(text: string): Netlist {
  const elems: Elem[] = [], nodes = ['0'], idx: Record<string, number> = { '0': 0 }, node = (n: string) => { const k = n.trim(); if (!(k in idx)) { idx[k] = nodes.length; nodes.push(k); } return idx[k]; };
  for (const raw of text.split('\n')) { const line = raw.replace(/\*.*$|;.*$/, '').trim(); if (!line || line.startsWith('.')) continue; const t = line.split(/\s+/), name = t[0], kind = name[0].toUpperCase() as Elem['kind']; if (!'RCLVI'.includes(kind)) throw new Error(`Unsupported element “${name}”. Use R, C, L, V or I.`); if (t.length < 4) throw new Error(`“${line}” needs two nodes and a value.`);
    const e: Elem = { kind, name, a: node(t[1]), b: node(t[2]), val: 0 }; if (kind === 'V' || kind === 'I') { const rest = t.slice(3).join(' '), sin = rest.match(/sin\(\s*([^\s)]+)\s+([^\s)]+)\s+([^\s)]+)/i), pulse = rest.match(/pulse\(\s*([^\s)]+)\s+([^\s)]+)\s+([^\s)]+)(?:\s+([^\s)]+))?/i), ac = rest.match(/ac\s+([^\s]+)/i); if (sin) { e.wave = { type: 'sin', off: parseValue(sin[1]), amp: parseValue(sin[2]), freq: parseValue(sin[3]) }; e.val = e.wave.off; } else if (pulse) { e.wave = { type: 'pulse', off: parseValue(pulse[1]), amp: parseValue(pulse[2]) - parseValue(pulse[1]), freq: parseValue(pulse[3]), duty: pulse[4] ? parseValue(pulse[4]) : 0.5 }; e.val = e.wave.off; } else { const dc = rest.replace(/ac\s+\S+/i, '').replace(/^dc\s*/i, '').trim(); e.val = dc ? parseValue(dc.split(/\s+/)[0]) : 0; e.wave = { type: 'dc', amp: 0, freq: 0, off: e.val }; } if (ac) e.ac = parseValue(ac[1]); else if (sin) e.ac = e.wave!.amp; else if (/\bac\b/i.test(rest)) e.ac = 1; } else { e.val = parseValue(t[3]); if (!(e.val > 0)) throw new Error(`${name}: the value must be positive.`); }
    if (e.a === e.b) throw new Error(`${name}: both terminals are connected to the same node.`); elems.push(e); }
  if (!elems.length) throw new Error('Enter a netlist, one element per line, e.g. “R1 in out 1k”.'); return { elems, nodes, nameToIndex: idx };
}
const srcValue = (e: Elem, t: number) => { const w = e.wave; if (!w || w.type === 'dc') return e.val; if (w.type === 'sin') return w.off + w.amp * Math.sin(2 * Math.PI * w.freq * t); const ph = (t * w.freq) % 1; return w.off + (ph < (w.duty ?? 0.5) ? w.amp : 0); };
/** Solve the linear circuit. mode 'dc' (capacitors open, inductors short), 'ac' at angular frequency w (small-signal using each source's AC magnitude), or one transient step. */
export function solveCircuit(net: Netlist, mode: 'dc' | 'ac' | 'tran', o: { w?: number; t?: number; dt?: number; vc?: number[]; il?: number[] } = {}): { v: Cx[]; iv: Record<string, Cx> } {
  const n = net.nodes.length - 1, vs = net.elems.filter(e => e.kind === 'V' || e.kind === 'L' && mode !== 'ac'), m = vs.length, N = n + m, A: Cx[][] = Array.from({ length: N }, () => Array.from({ length: N }, () => [0, 0] as Cx)), b: Cx[] = Array.from({ length: N }, () => [0, 0] as Cx);
  const add = (r: number, c: number, v: Cx) => { if (r > 0 && c > 0) A[r - 1][c - 1] = cadd(A[r - 1][c - 1], v); }, stamp = (a: number, bb: number, y: Cx) => { add(a, a, y); add(bb, bb, y); add(a, bb, [-y[0], -y[1]]); add(bb, a, [-y[0], -y[1]]); }, w = o.w ?? 0, dt = o.dt ?? 1;
  net.elems.forEach((e, k) => { if (e.kind === 'R') stamp(e.a, e.b, [1 / e.val, 0]); else if (e.kind === 'C') { if (mode === 'ac') stamp(e.a, e.b, [0, w * e.val]); else if (mode === 'tran') { const g = (2 * e.val) / dt, vprev = o.vc![k]; stamp(e.a, e.b, [g, 0]); const ieq = g * vprev + (o.il?.[k] ?? 0); if (e.a > 0) b[e.a - 1] = cadd(b[e.a - 1], [ieq, 0]); if (e.b > 0) b[e.b - 1] = cadd(b[e.b - 1], [-ieq, 0]); } else stamp(e.a, e.b, [1e-12, 0]); } else if (e.kind === 'I') { const val = mode === 'ac' ? (e.ac ?? 0) : mode === 'tran' ? srcValue(e, o.t ?? 0) : e.val; if (e.a > 0) b[e.a - 1] = cadd(b[e.a - 1], [-val, 0]); if (e.b > 0) b[e.b - 1] = cadd(b[e.b - 1], [val, 0]); } else if (e.kind === 'L' && mode === 'ac') stamp(e.a, e.b, cdiv([1, 0], [0, w * e.val])); });
  vs.forEach((e, j) => { const row = n + j + 1; if (e.a > 0) { A[row - 1][e.a - 1] = [1, 0]; A[e.a - 1][row - 1] = cadd(A[e.a - 1][row - 1], [1, 0]); } if (e.b > 0) { A[row - 1][e.b - 1] = [-1, 0]; A[e.b - 1][row - 1] = cadd(A[e.b - 1][row - 1], [-1, 0]); } let val: Cx = [0, 0]; if (e.kind === 'V') val = mode === 'ac' ? [e.ac ?? 0, 0] : mode === 'tran' ? [srcValue(e, o.t ?? 0), 0] : [e.val, 0]; else if (mode === 'tran') { const k = net.elems.indexOf(e), req = (2 * e.val) / dt; A[row - 1][row - 1] = [-req, 0]; val = [-(req * (o.il![k] ?? 0)) - (o.vc?.[k] ?? 0), 0]; } b[row - 1] = val; });
  const x = csolve(A, b), v: Cx[] = [[0, 0], ...x.slice(0, n)], iv: Record<string, Cx> = {}; vs.forEach((e, j) => (iv[e.name] = x[n + j])); return { v, iv };
}
/** Transient analysis with the trapezoidal rule; returns time and the node voltages. */
export function transient(net: Netlist, tEnd: number, steps = 800): { t: number[]; v: number[][] } {
  const dt = tEnd / steps, nE = net.elems.length, vc = new Array(nE).fill(0), il = new Array(nE).fill(0), t: number[] = [], vs: number[][] = net.nodes.map(() => []);
  // start from the DC operating point (capacitor voltages and inductor currents)
  try { const op = solveCircuit(net, 'dc', {}); net.elems.forEach((e, k) => { if (e.kind === 'C') vc[k] = op.v[e.a][0] - op.v[e.b][0]; }); } catch { /* start from rest */ }
  const prevI = new Array(nE).fill(0);
  for (let s = 0; s <= steps; s++) { const time = s * dt, r = solveCircuit(net, 'tran', { t: time, dt, vc, il: prevI.map((x, k) => (net.elems[k].kind === 'C' ? x : il[k])) }); t.push(time); r.v.forEach((x, i) => vs[i].push(x[0]));
    net.elems.forEach((e, k) => { if (e.kind === 'C') { const vNew = r.v[e.a][0] - r.v[e.b][0], g = (2 * e.val) / dt; const iNew = g * (vNew - vc[k]) - prevI[k]; vc[k] = vNew; prevI[k] = iNew; } else if (e.kind === 'L') { const i = r.iv[e.name] ? r.iv[e.name][0] : 0; il[k] = i; vc[k] = r.v[e.a][0] - r.v[e.b][0]; } }); }
  return { t, v: vs };
}
/** Series RLC step response (voltage across the capacitor): analytic. */
export function rlcStep(R: number, L: number, C: number, V: number, t: number): number { const a = R / (2 * L), w0 = 1 / Math.sqrt(L * C), D = a * a - w0 * w0; if (Math.abs(D) < 1e-12 * w0 * w0) return V * (1 - (1 + a * t) * Math.exp(-a * t)); if (D < 0) { const wd = Math.sqrt(-D); return V * (1 - Math.exp(-a * t) * (Math.cos(wd * t) + (a / wd) * Math.sin(wd * t))); } const s = Math.sqrt(D), s1 = -a + s, s2 = -a - s; return V * (1 + (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s1 - s2)); }
// ── Devices ─────────────────────────────────────────────────────────────
export const thermalVoltage = (T = 300) => (K_BOLT * T) / Q_E;
export const diodeI = (V: number, Is = 1e-12, n = 1, T = 300) => Is * (Math.exp(V / (n * thermalVoltage(T))) - 1);
/** Single-diode solar cell: current at voltage V, by Newton iteration on the implicit equation. */
export function solarI(V: number, Iph: number, I0: number, n: number, Rs: number, Rsh: number, T = 300, Ns = 1): number { const Vt = Ns * n * thermalVoltage(T); let I = Iph; for (let k = 0; k < 80; k++) { const e = Math.exp((V + I * Rs) / Vt), f = Iph - I0 * (e - 1) - (V + I * Rs) / Rsh - I, df = -I0 * e * (Rs / Vt) - Rs / Rsh - 1, step = f / df; I -= step; if (Math.abs(step) < 1e-12) break; } return I; }
export function solarSummary(Iph: number, I0: number, n: number, Rs: number, Rsh: number, T = 300, Ns = 1) { const Isc = solarI(0, Iph, I0, n, Rs, Rsh, T, Ns); let lo = 0, hi = 5 * Ns; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; solarI(m, Iph, I0, n, Rs, Rsh, T, Ns) > 0 ? (lo = m) : (hi = m); } const Voc = (lo + hi) / 2; let best = { P: 0, V: 0, I: 0 }; for (let k = 0; k <= 800; k++) { const V = (Voc * k) / 800, I = solarI(V, Iph, I0, n, Rs, Rsh, T, Ns), P = V * I; if (P > best.P) best = { P, V, I }; } return { Isc, Voc, ...best, FF: best.P / (Voc * Isc) }; }
// ── Transmission lines, waveguides, skin effect ─────────────────────────
export const reflectionCoeff = (ZL: Cx, Z0: number): Cx => cdiv([ZL[0] - Z0, ZL[1]], [ZL[0] + Z0, ZL[1]]);
export const vswrOf = (g: Cx) => { const a = cabs(g); return a >= 1 ? Infinity : (1 + a) / (1 - a); };
/** Input impedance of a lossless line of length l (wavelengths) terminated in ZL. */
export function zin(ZL: Cx, Z0: number, lWave: number): Cx { const bl = 2 * Math.PI * lWave, jt: Cx = [0, Math.tan(bl)], num = cadd(ZL, cmul([Z0, 0], jt)), den = cadd([Z0, 0], cmul(ZL, jt)); return cmul([Z0, 0], cdiv(num, den)); }
export const skinDepth = (rho: number, f: number, mur = 1) => Math.sqrt((2 * rho) / (2 * Math.PI * f * MU0 * mur));
export const waveguideCutoff = (a: number, m = 1, n = 0, b = a / 2) => (C0 / 2) * Math.sqrt((m / a) ** 2 + (n / b) ** 2);
export const debyeLength = (n: number, TeV: number) => Math.sqrt((EPS0 * TeV * Q_E) / (n * Q_E * Q_E));
export const plasmaFreq = (n: number, m = M_E) => Math.sqrt((n * Q_E * Q_E) / (EPS0 * m));
export const alfvenSpeed = (B: number, rho: number) => B / Math.sqrt(MU0 * rho);
export const comptonShift = (theta: number) => (H_PLANCK / (M_E * C0)) * (1 - Math.cos(theta));
export const halfWavePattern = (th: number) => (Math.abs(Math.sin(th)) < 1e-9 ? 0 : Math.cos((Math.PI / 2) * Math.cos(th)) / Math.sin(th));
export const larmorPower = (q: number, a: number) => (q * q * a * a) / (6 * Math.PI * EPS0 * C0 ** 3);
export const inductionTorque = (V: number, R1: number, R2: number, X: number, s: number, ws: number, phases = 3) => (phases * V * V * (R2 / s)) / (ws * ((R1 + R2 / s) ** 2 + X * X));
