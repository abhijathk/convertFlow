import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 300000 });
import { sims } from '../lib/physics/families/em';
import { defaults, type SimDef, type Values } from '../lib/physics/types';
import * as E from '../lib/physics/em-core';
const S = (id: string) => sims.find(s => s.id === id)!;
const mk = (s: SimDef, over: Values = {}) => { const p = { ...defaults(s.params), ...over }; return { p, st: s.init(p), h: s.dt ?? 1 / 600 }; };
const near = (a: number, b: number, tol: number, msg = '') => expect(Math.abs(a - b), `${msg} got ${a}, want ${b}`).toBeLessThan(tol);
const ro = (s: SimDef, st: any, p: Values, t = 0) => Object.fromEntries(s.readouts!(st, p, t));

describe('electromagnetism simulations vs closed-form results', () => {
  it('electric field arrangement: totals, symmetry and the dipole axis field', () => { const s = S('electric-field-charges'), { p, st } = mk(s, { arr: 'dipole' }); const f = E.eField(st.ch, 0, 0, 0); near(f[0], 2 * (1 / 1.5 ** 2) * 1, 1e-9); near(f[1], 0, 1e-12); near(E.potential(st.ch, 0, 5, 0.15), 0, 1e-9); const r = ro(s, st, p); expect(r['Total charge']).toBe('0'); const pl = mk(s, { arr: 'plates' }); const mid = E.eField(pl.st.ch, 0, 0, 0.15); expect(Math.abs(mid[1])).toBeGreaterThan(0.5); near(mid[0], 0, 1e-9); });
  it('capacitor readouts match C = ε₀εᵣA/d and U = ½CV²', () => { const s = S('parallel-plate-capacitor'), p = { ...defaults(s.params), A: 100, d: 1, er: 1, V: 100 }, r = ro(s, {}, p); near(Number(String(r['Capacitance C']).split(' ')[0]), 88.54, 0.05); near(Number(String(r['Stored energy ½CV²']).split(' ')[0]), 0.5 * 88.54e-12 * 1e4 * 1e6, 0.05); const q = ro(s, {}, { ...p, er: 5 }); near(Number(String(q['Capacitance C']).split(' ')[0]), 442.7, 0.4); });
  it('Coulomb force readouts and the electron–proton ratio 2.27×10³⁹', () => { const s = S('coulombs-law'), r = ro(s, {}, { ...defaults(s.params), q1: 1, q2: 1, r: 1 }); near(Number(String(r['Force']).split(' ')[0]), 8.99e-3, 5e-5); near(Number(String(r['Electric / gravitational (e⁻ and p⁺)']).replace('e+', 'e')) / 2.27e39, 1, 0.01); });
  it('magnetic field sources: loop centre, Helmholtz centre and solenoid agree with the formulas', () => { const s = S('magnetic-field-sources'); const bz = (over: Values) => { const { p, st } = mk(s, over); return { r: ro(s, st, p), p }; }; const loop = bz({ kind: 'loop', I: 5, N: 50, R: 0.8 }); near(Number(String(loop.r['B at the centre']).split(' ')[0]) / (((E.MU0 * 50 * 5) / (2 * 0.8)) * 1e3), 1, 2e-3); const hh = bz({ kind: 'helmholtz', I: 5, N: 50, R: 0.8, sep: 0.8 }); near(Number(String(hh.r['B at the centre']).split(' ')[0]) / (E.helmholtzCentre(5, 0.8, 50) * 1e3), 1, 3e-3); const sol = bz({ kind: 'solenoid', I: 5, N: 500, R: 0.2, L: 4 }); near(Number(String(sol.r['B at the centre']).split(' ')[0]) / (E.solenoidB(500 / 4, 5) * 1e3), 1, 0.01); const two = bz({ kind: 'two', I: 5, d: 1.2 }); near(Number(String(two.r['Force per metre']).split(' ')[0]), (E.wireForcePerLength(5, 5, 1.2) * 1e6), 0.01); });
  it('charged particles: orbit closes with radius ℓ, E×B drift, velocity selector, mirror invariant, cyclotron gain', () => { const s = S('charged-particle-fields'); const run = (over: Values, steps: number, each?: (st: any) => void) => { const { p, st, h } = mk(s, over); for (let i = 0; i < steps; i++) { s.step!(st, h, p, st.t); each?.(st); } return { p, st }; };
    const g = run({ kind: 'gyro', sp: 'p' }, 3 * 600, st => near(Math.hypot(st.x[0], st.x[1] + st.sign), 1, 2e-3)); near(Math.hypot(...g.st.v), 1, 1e-9);
    const e = run({ kind: 'gyro', sp: 'e' }, 1200, st => near(Math.hypot(st.x[0], st.x[1] + st.sign), 1, 2e-3)); expect(e.st.sign).toBe(-1);
    const d = run({ kind: 'drift', Er: 0.3 }, 600 * 30); const T = 2 * Math.PI; const t = Math.floor(d.st.t / T) * T; void t; near(d.st.x[0] / d.st.t, 0.3, 0.02);
    const sel = run({ kind: 'selector', Er: 1, B2r: 1 }, 600 * 2); near(sel.st.x[1], 0, 0.02); const bad = run({ kind: 'selector', Er: 0.6, B2r: 1 }, 600 * 2); expect(Math.abs(bad.st.x[1])).toBeGreaterThan(0.2);
    const mu = (st: any, Rm: number, L: number) => { const u = Math.abs(st.x[2] / L), B = 1 + (Rm - 1) * (u <= 1 ? u * u : 1); return (st.v[0] ** 2 + st.v[1] ** 2) / (2 * B); }; const mir = run({ kind: 'mirror', pitch: 70, Lm: 5, Rm: 3 }, 600 * 60); near(mu(mir.st, 3, 5) / mir.st.mu0, 1, 0.05); expect(Math.abs(mir.st.x[2])).toBeLessThan(5.6);
    const esc = run({ kind: 'mirror', pitch: 20, Lm: 5, Rm: 3 }, 600 * 40); expect(Math.abs(esc.st.x[2])).toBeGreaterThan(8);
    const cy = run({ kind: 'cyclotron', gain: 0.15 }, 600 * 8); expect(Math.hypot(...cy.st.v)).toBeGreaterThan(1); });
});
