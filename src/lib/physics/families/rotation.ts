// Rotation: rolling races, yo-yo / Maxwell wheel, gyroscope (heavy top), conservation of angular momentum, Coriolis, sliding ladder.
import type { SimDef, Values } from '../types';
import { num, sel, bool, ser, timePlot, xyPlot, sim, ode, advance, nv, type OdeState } from '../build';
import { TAU, clamp, fmt, wrapPi } from '../ode';
import { line, disc, arrow, text, trail, pushTrail, grid, axes, ground, circle, hsl, dot, path, poly, hatch } from '../gfx';

const R = 'Rolling & rotation', G = 'Gyroscopes & frames';
const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;

// ── Rolling race down an incline ─────────────────────────────────────────
const BODIES: { id: string; name: string; k: number; col: string }[] = [{ id: 'block', name: 'Frictionless block', k: 0, col: '#9aa3b2' }, { id: 'sphere', name: 'Solid sphere', k: 2 / 5, col: '#4f9dff' }, { id: 'cyl', name: 'Solid cylinder', k: 1 / 2, col: '#46c28e' }, { id: 'hsphere', name: 'Hollow sphere', k: 2 / 3, col: '#d96fd0' }, { id: 'ring', name: 'Hoop / ring', k: 1, col: '#e5a336' }];
interface Racer { s: number; v: number; w: number; slip: boolean; t: number | null; rot: number }
export const rollingRace = sim<{ r: Racer[] }>({
  id: 'rolling-race', title: 'Rolling race down an incline', group: R, keywords: ['rolling race', 'rolling without slipping', 'moment of inertia', 'sphere cylinder hoop', 'rolling friction', 'incline acceleration', 'radius of gyration'],
  blurb: 'A sphere, cylinder, hollow sphere, hoop and a frictionless block race down a slope: the smaller the moment of inertia, the faster the roll.',
  theory: ['A body that rolls without slipping converts part of its potential energy into rotation. Writing I = k m r², the acceleration is a = g sin θ / (1 + k), independent of mass and radius. The solid sphere (k = 2/5) always beats the solid cylinder (1/2), which beats the hollow sphere (2/3) and the hoop (1); the frictionless block (k = 0) is fastest of all because nothing goes into spin.', 'Rolling needs friction: the static friction force f = m k a must not exceed μₛ m g cos θ. If the slope is too steep or the surface too slippery the body slips, accelerating at g(sin θ − μₖ cos θ) while spinning up more slowly until rolling takes over.'],
  formulas: ['a = g sin θ / (1 + k),   I = k m r²', 'k: sphere 2/5, cylinder 1/2, hollow sphere 2/3, hoop 1', 'Rolling needs μₛ ≥ k tan θ / (1 + k)', 'Time down a length L: t = √(2L(1 + k) / (g sin θ))'],
  explore: ['Reduce μₛ until the hoop starts to slip.', 'Increase the angle and watch which bodies lose the grip first.', 'Confirm finish times ratio √((1 + k₁)/(1 + k₂)).'],
  params: [num('th', 'Slope angle', 3, 60, 20, { unit: '°', resets: true }), num('L', 'Slope length', 2, 20, 8, { unit: 'm', resets: true }), num('mus', 'Static friction μₛ', 0.05, 1.2, 0.6, { step: 0.01 }), num('muk', 'Kinetic friction μₖ', 0.02, 1, 0.4, { step: 0.01 }), num('g', 'Gravity', 1, 25, 9.81)],
  presets: [{ name: 'Steep and slippery', values: { th: 40, mus: 0.25, muk: 0.2 } }, { name: 'Gentle slope', values: { th: 8, mus: 0.6 } }],
  world: { width: 20, cx: 0, cy: 3, aspect: 16 / 9 }, dt: 1 / 2000,
  init: () => ({ r: BODIES.map(() => ({ s: 0, v: 0, w: 0, slip: false, t: null, rot: 0 })) }),
  step: (st, dt, p, t) => {
    const th = rad(nv(p, 'th')), g = nv(p, 'g'), L = nv(p, 'L'), mus = nv(p, 'mus'), muk = nv(p, 'muk');
    BODIES.forEach((b, i) => { const q = st.r[i]; if (q.t !== null) return; let a: number, alpha_r: number; // alpha_r = (angular acceleration × radius)
      if (b.k === 0) { a = g * Math.sin(th); alpha_r = 0; } else { const slipping = q.slip || Math.abs(q.v - q.w) > 1e-9; if (!slipping) { a = (g * Math.sin(th)) / (1 + b.k); alpha_r = a; if (b.k * a > mus * g * Math.cos(th) * (1 + 1e-12)) { q.slip = true; } } if (q.slip) { a = g * (Math.sin(th) - muk * Math.cos(th)); alpha_r = (muk * g * Math.cos(th)) / b.k; } a = a!; alpha_r = alpha_r!; }
      const vOld = q.v, wOld = q.w; q.v += a * dt; q.w += alpha_r * dt; q.s += 0.5 * (vOld + q.v) * dt; q.rot += (0.5 * (wOld + q.w) * dt) / 0.45; if (q.slip && wOld < vOld && q.w >= q.v) { q.slip = false; q.w = q.v; } if (q.s >= L) { q.t = t + dt; q.s = L; } });
  },
  draw: ({ c, cam, theme }, st, p) => {
    const th = rad(nv(p, 'th')), L = nv(p, 'L'), ux = Math.cos(th), uy = -Math.sin(th), nx = Math.sin(th), ny = Math.cos(th), P0: [number, number] = [-9, 0], rr = 0.45, lane = 1.05;
    poly(c, cam, [P0, [P0[0] + L * ux, L * uy], [P0[0] + L * ux, L * uy - 0.5], [P0[0], -0.5]], 'rgba(120,140,170,0.18)', theme.dim, 2);
    const fin = [P0[0] + L * ux, L * uy] as [number, number]; line(c, cam, fin[0], fin[1], fin[0] + nx * lane * BODIES.length, fin[1] + ny * lane * BODIES.length, theme.good, 1.5, [5, 4]);
    BODIES.forEach((b, i) => {
      const q = st.r[i], off = rr + i * lane, cx = P0[0] + q.s * ux + off * nx, cy = P0[1] + q.s * uy + off * ny; disc(c, cam, cx, cy, rr, b.col, '#fff');
      for (let k = 0; k < 3; k++) { const a = -q.rot + (k * TAU) / 3 + th; line(c, cam, cx, cy, cx + rr * 0.8 * Math.cos(a), cy + rr * 0.8 * Math.sin(a), 'rgba(0,0,0,0.55)', 2); }
      text(c, `${b.name}${q.t !== null ? `   ${q.t.toFixed(2)} s` : q.slip ? '   (slipping)' : ''}`, 12, 18 + i * 17, b.col, 12);
    });
  },
  readouts: (st, p) => { const th = rad(nv(p, 'th')), g = nv(p, 'g'), L = nv(p, 'L'); return BODIES.map((b, i) => [b.name, `${st.r[i].t !== null ? st.r[i].t!.toFixed(3) + ' s' : '…'}  (theory ${fmt(Math.sqrt((2 * L * (1 + b.k)) / (g * Math.sin(th))))} s)`] as [string, string]).concat([['Min μₛ to roll hoop', fmt((1 * Math.tan(th)) / 2)], ['Min μₛ to roll sphere', fmt((0.4 * Math.tan(th)) / 1.4)]]); },
  plots: [timePlot('Speed down the slope (m/s)', BODIES.map((b, i) => ser(b.name, (s: { r: Racer[] }) => s.r[i].v, b.col)), { window: 6 })],
  model: 'Exact rigid-body dynamics for rolling and slipping bodies on a plane (no air drag, no rolling resistance); constant-acceleration steps are integrated exactly except at the slip/roll transition.',
});

// ── Yo-yo / Maxwell wheel ───────────────────────────────────────────────
export const yoyo = sim<OdeState>({
  id: 'yoyo-maxwell-wheel', title: 'Yo-yo & Maxwell wheel', group: R, keywords: ['yoyo', 'yo-yo', 'maxwell wheel', 'maxwell disk', 'string unwinding', 'moment of inertia', 'rotational kinetic energy'],
  blurb: 'A spool unwinds from a string: gravity gives it both downward speed and spin, so it falls much more slowly than free fall, then climbs back up.',
  theory: ['For a spool with axle radius r and moment of inertia I = k m R² the string constraint v = ωr couples translation and rotation. Newton’s laws give a = g/(1 + I/(m r²)), much smaller than g because most of the lost potential energy goes into rotation. The tension is T = m(g − a).', 'At the bottom of the string the rotation continues in the same sense, so the spool winds the string back on and climbs again. Without losses it returns to the starting height; each turnaround at the bottom loses some energy (set by the “bounce efficiency”).'],
  formulas: ['a = g / (1 + I/(m r²))', 'T = m (g − a)', 'v = ω r', 'E = ½ m v² + ½ I ω² + m g h'],
  explore: ['Make the axle thinner to slow the fall.', 'Lower the bounce efficiency and watch the climbs get shorter.', 'Compare a heavy rim (large k) with a solid disc.'],
  params: [num('R', 'Wheel radius', 0.03, 0.15, 0.1, { unit: 'm', step: 0.001, resets: true }), num('r', 'Axle radius', 0.002, 0.03, 0.01, { unit: 'm', step: 0.0005, resets: true }), num('k', 'I / (mR²)', 0.1, 1, 0.5, { step: 0.01, resets: true }), num('Lstr', 'String length', 0.3, 2, 1.2, { unit: 'm', resets: true }), num('eff', 'Bounce efficiency (energy kept)', 0.3, 1, 0.8, { step: 0.01 }), num('g', 'Gravity', 1, 25, 9.81, { resets: true })],
  world: { width: 3.2, cx: 0, cy: -0.7, aspect: 16 / 11 }, dt: 1 / 4000,
  init: p => ode(2, (y, _t, o, q) => { const a = nv(q, 'g') / (1 + (nv(q, 'k') * nv(q, 'R') ** 2) / nv(q, 'r') ** 2); o[0] = y[1]; o[1] = -a; }, [0, 0], p, { rot: 0, bounces: 0, hmin: 0 }),
  step: (s, dt, p, t) => { advance(s, dt, p, t); const Lstr = nv(p, 'Lstr'); if (s.y[0] <= -Lstr) { s.y[0] = -Lstr; if (s.y[1] < 0) { s.y[1] = -s.y[1] * Math.sqrt(nv(p, 'eff')); s.extra.bounces++; } } if (s.y[0] > 0) { s.y[0] = 0; s.y[1] = 0; } s.extra.rot += (Math.abs(s.y[1]) / nv(p, 'r')) * dt; s.extra.hmin = Math.min(s.extra.hmin, s.y[0]); },
  draw: ({ c, cam, theme }, s, p) => { const y = s.y[0] - nv(p, 'R'), R = nv(p, 'R') * 5, r = nv(p, 'r') * 5; hatch(c, cam, -0.5, 0.5, 0.45, theme); line(c, cam, 0, 0.45, 0, y + R * 0.2, theme.dim, 1.5); disc(c, cam, 0, y, R, 'rgba(79,157,255,0.5)', theme.a2); disc(c, cam, 0, y, r, theme.fg); for (let i = 0; i < 6; i++) { const a = s.extra.rot + (i * TAU) / 6; line(c, cam, 0, y, R * Math.cos(a), y + R * Math.sin(a), 'rgba(255,255,255,0.35)', 1.5); } text(c, `height ${(s.y[0]).toFixed(2)} m`, 12, 18, theme.fg, 12); },
  readouts: (s, p) => { const k = nv(p, 'k'), R = nv(p, 'R'), r = nv(p, 'r'), g = nv(p, 'g'), a = g / (1 + (k * R * R) / (r * r)); return [['Acceleration down', `${fmt(a)} m/s²  (${fmt((100 * a) / g)}% of g)`], ['String tension / weight', fmt(1 - a / g)], ['Spin rate ω = v/r', `${fmt(-s.y[1] / r)} rad/s`], ['Height', `${fmt(s.y[0])} m`], ['Time to unwind', `${fmt(Math.sqrt((2 * nv(p, 'Lstr')) / a))} s`], ['Bounces', String(s.extra.bounces)], ['Rotational share of KE', `${fmt((100 * (k * R * R)) / (k * R * R + r * r))}%`]]; },
  plots: [timePlot('Height (m)', [ser('h', s => s.y[0])], { window: 10 }), timePlot('Energy (J per kg)', [ser('translational', s => 0.5 * s.y[1] ** 2), ser('rotational', (s, _t, p) => 0.5 * nv(p, 'k') * (nv(p, 'R') / nv(p, 'r')) ** 2 * s.y[1] ** 2), ser('potential', (s, _t, p) => nv(p, 'g') * (s.y[0] + nv(p, 'Lstr')))], { window: 10 })],
  model: 'String is inextensible and unwinds from the axle; the turnaround at the string end is modelled as an instantaneous reversal that keeps a fixed fraction of the energy.',
});

// ── Gyroscope / heavy symmetric top ─────────────────────────────────────
interface Gy { th: number; thd: number; phd: number; w3: number; phi: number; path: number[]; pphi: number; pps: number; t: number }
const gyroSteady = (I1: number, I3: number, w3: number, th: number, mgl: number, branch: 'slow' | 'fast') => { const a = I1 * Math.cos(th), b = -I3 * w3, c = mgl, D = b * b - 4 * a * c; if (D < 0) return -b / (2 * a); return branch === 'slow' ? (-b - Math.sqrt(D)) / (2 * a) : (-b + Math.sqrt(D)) / (2 * a); };
export const gyro = sim<Gy>({
  id: 'gyroscope-top', title: 'Gyroscope & spinning top (precession, nutation)', group: G, keywords: ['gyroscope precession', 'spinning top', 'heavy symmetric top', 'nutation', 'angular momentum', 'torque', 'euler angles', 'precession'],
  blurb: 'A fast-spinning top does not fall: gravity’s torque makes its axis precess slowly around the vertical, with a small wobble (nutation) on top.',
  theory: ['Torque equals the rate of change of angular momentum. For a fast spin the angular momentum points along the axis, so gravity’s horizontal torque m g l changes its direction instead of its size: the axis circles at Ω ≈ m g l/(I₃ ω₃), slower for faster spin. The tip also nods up and down (nutation) at about I₃ω₃/I₁.', 'The simulation integrates the full Lagrange equations of the heavy symmetric top (angle θ from the upward vertical, azimuth φ, spin ψ). The conserved spin component ω₃ and the vertical angular momentum p_φ remain constant, which the readouts verify.'],
  formulas: ['I₁ θ″ = I₁ φ′² sin θ cos θ − I₃ ω₃ φ′ sin θ + m g l sin θ', 'φ′ = (p_φ − p_ψ cos θ) / (I₁ sin²θ)', 'Slow precession: Ω ≈ m g l / (I₃ ω₃)', 'Steady precession needs I₁ φ′² cos θ − I₃ ω₃ φ′ + m g l = 0'],
  explore: ['Choose “steady precession” and see θ remain constant.', 'Start with zero precession rate: the top nutates and cycloidal loops appear.', 'Slow the spin until the top falls.'],
  params: [num('w3', 'Spin rate ω₃', 5, 120, 60, { unit: 'rad/s', resets: true }), num('th0', 'Tilt θ₀ from vertical', 5, 85, 35, { unit: '°', resets: true }), sel('start', 'Initial precession', [['steady', 'Steady (slow) precession'], ['zero', 'None (let it nutate)'], ['fast', 'Fast precession branch']], 'zero', { resets: true }), num('I1', 'Transverse inertia I₁', 0.2, 3, 1, { unit: '×10⁻³ kg·m²', resets: true }), num('I3', 'Axial inertia I₃', 0.2, 3, 0.8, { unit: '×10⁻³ kg·m²', resets: true }), num('ml', 'Weight moment m·l', 0.002, 0.05, 0.015, { unit: 'kg·m', step: 0.0005, resets: true })],
  world: { width: 3, cx: 0, cy: 0.5, aspect: 16 / 9 }, dt: 1 / 4000,
  init: p => { const I1 = nv(p, 'I1') * 1e-3, I3 = nv(p, 'I3') * 1e-3, w3 = nv(p, 'w3'), th = rad(nv(p, 'th0')), mgl = nv(p, 'ml') * 9.81; const phd = p.start === 'zero' ? 0 : gyroSteady(I1, I3, w3, th, mgl, p.start === 'fast' ? 'fast' : 'slow'); return { th, thd: 0, phd, w3, phi: 0, path: [], pphi: I1 * Math.sin(th) ** 2 * phd + I3 * w3 * Math.cos(th), pps: I3 * w3, t: 0 }; },
  step: (s, dt, p, t) => {
    const I1 = nv(p, 'I1') * 1e-3, mgl = nv(p, 'ml') * 9.81; // θ-equation with φ′ eliminated through the conserved momenta
    const f = (th: number, w: number): [number, number] => { const sn = Math.sin(th), ph = (s.pphi - s.pps * Math.cos(th)) / (I1 * sn * sn); return [w, (I1 * ph * ph * sn * Math.cos(th) - s.pps * ph * sn + mgl * sn) / I1]; };
    const [k1a, k1b] = f(s.th, s.thd), [k2a, k2b] = f(s.th + 0.5 * dt * k1a, s.thd + 0.5 * dt * k1b), [k3a, k3b] = f(s.th + 0.5 * dt * k2a, s.thd + 0.5 * dt * k2b), [k4a, k4b] = f(s.th + dt * k3a, s.thd + dt * k3b);
    s.th += (dt / 6) * (k1a + 2 * k2a + 2 * k3a + k4a); s.thd += (dt / 6) * (k1b + 2 * k2b + 2 * k3b + k4b); s.th = clamp(s.th, 1e-3, Math.PI - 1e-3); s.phd = (s.pphi - s.pps * Math.cos(s.th)) / (I1 * Math.sin(s.th) ** 2); s.phi += s.phd * dt; s.t = t + dt;
  },
  draw: ({ c, cam, theme }, s) => {
    const th = s.th, ph = s.phi, len = 1.4, X = len * Math.sin(th) * Math.cos(ph), Z = len * Math.sin(th) * Math.sin(ph), Y = len * Math.cos(th), proj = (x: number, y: number, z: number): [number, number] => [x + z * 0.5, y - z * 0.22];
    ground(c, cam, theme, 0); const tip = proj(X, Y, Z); pushTrail(s.path, tip[0], tip[1], 900); trail(c, cam, s.path, 'rgba(229,163,54,0.5)', 1.4); line(c, cam, 0, 0, 0, 1.6, 'rgba(150,170,200,0.25)', 1, [4, 4]); line(c, cam, 0, 0, tip[0], tip[1], theme.dim, 3);
    const r = 0.55, ring: [number, number][] = [], ax = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)], e1 = [Math.cos(th) * Math.cos(ph), -Math.sin(th), Math.cos(th) * Math.sin(ph)], e2 = [-Math.sin(ph), 0, Math.cos(ph)];
    for (let a = 0; a <= TAU + 0.1; a += 0.15) { const o = [0.7 * len * ax[0] + r * (Math.cos(a) * e1[0] + Math.sin(a) * e2[0]), 0.7 * len * ax[1] + r * (Math.cos(a) * e1[1] + Math.sin(a) * e2[1]), 0.7 * len * ax[2] + r * (Math.cos(a) * e1[2] + Math.sin(a) * e2[2])]; ring.push(proj(o[0], o[1], o[2])); } path(c, cam, ring, theme.a2, 3, true); disc(c, cam, tip[0], tip[1], 0.05, theme.accent); text(c, `θ = ${deg(th).toFixed(1)}°`, 12, 18, theme.fg, 12);
  },
  readouts: (s, p) => { const I1 = nv(p, 'I1') * 1e-3, I3 = nv(p, 'I3') * 1e-3, mgl = nv(p, 'ml') * 9.81; return [['Tilt θ', `${deg(s.th).toFixed(2)}°`], ['Precession rate φ′', `${fmt(s.phd)} rad/s`], ['Slow-precession estimate m g l/(I₃ω₃)', `${fmt(mgl / (I3 * s.w3))} rad/s`], ['Nutation frequency ≈ I₃ω₃/I₁', `${fmt((I3 * s.w3) / I1)} rad/s`], ['Spin ω₃', `${fmt(s.w3)} rad/s`], ['Vertical angular momentum p_φ', fmt(s.pphi)], ['Falls if ω₃ below', `${fmt(Math.sqrt((4 * I1 * mgl * Math.cos(s.th)) / (I3 * I3)))} rad/s`]]; },
  plots: [timePlot('Tilt θ (°)', [ser('θ', s => deg(s.th))], { window: 6 }), timePlot('Precession rate φ′ (rad/s)', [ser('φ′', s => s.phd)], { window: 6 })],
  model: 'Full Lagrangian heavy symmetric top integrated with RK4 using the conserved momenta p_φ and p_ψ; friction at the pivot is ignored.',
});

// ── Angular momentum (stool / skater) ───────────────────────────────────
export const angMom = sim<{ w: number; ang: number; r: number; L: number; I0: number; m: number; work: number; E0: number }>({
  id: 'angular-momentum', title: 'Conservation of angular momentum (spinning stool)', group: R, keywords: ['angular momentum', 'ice skater', 'spinning stool', 'conservation', 'moment of inertia change', 'rotational energy work'],
  blurb: 'Pull your arms in on a rotating stool and you spin faster: angular momentum stays constant while rotational kinetic energy rises, paid for by the work you do.',
  theory: ['With no external torque, angular momentum L = Iω is conserved. Moving the weights to radius r changes the moment of inertia I = I₀ + 2 m r², so ω = L/I: shrinking r makes ω bigger.', 'Kinetic energy ½Iω² = L²/2I increases as I decreases; the extra energy is the work done pulling the weights inwards against the centrifugal tendency. Moving them out gives the energy back.'],
  formulas: ['L = (I₀ + 2 m r²) ω = constant', 'ω₂ = ω₁ (I₁ / I₂)', 'KE = L² / 2I', 'Work done = ΔKE'],
  explore: ['Start with the weights out at r = 1 m, then pull in to 0.2 m.', 'Compare the energy before and after.'],
  params: [num('r', 'Weight radius r', 0.1, 1.2, 1, { unit: 'm', step: 0.005 }), num('m', 'Each weight', 0.5, 5, 2, { unit: 'kg', resets: true }), num('I0', 'Body + stool inertia I₀', 0.5, 5, 1.5, { unit: 'kg·m²', resets: true }), num('w0', 'Initial spin (at r = 1 m)', 0.5, 8, 2, { unit: 'rad/s', resets: true })],
  world: { width: 4.2, cx: 0, cy: 0, aspect: 16 / 9 }, animate: true,
  init: p => { const I = nv(p, 'I0') + 2 * nv(p, 'm'), L = I * nv(p, 'w0'); return { w: nv(p, 'w0'), ang: 0, r: 1, L, I0: nv(p, 'I0'), m: nv(p, 'm'), work: 0, E0: 0.5 * L * nv(p, 'w0') }; },
  step: (s, dt, p) => { const rt = nv(p, 'r'); s.r += (rt - s.r) * Math.min(1, dt * 6); const I = s.I0 + 2 * s.m * s.r * s.r, wNew = s.L / I; s.w = wNew; s.ang += s.w * dt; },
  draw: ({ c, cam, theme }, s) => { circle(c, cam, 0, 0, 1.45, 'rgba(150,170,200,0.2)', 1); disc(c, cam, 0, 0, 0.4, 'rgba(160,175,200,0.6)'); for (const sg of [1, -1]) { const x = sg * s.r * Math.cos(s.ang), y = sg * s.r * Math.sin(s.ang); line(c, cam, 0, 0, x, y, theme.dim, 3); disc(c, cam, x, y, 0.14 + 0.03 * Math.cbrt(s.m), theme.accent, '#fff'); } text(c, `ω = ${s.w.toFixed(2)} rad/s`, 12, 18, theme.fg, 13); },
  readouts: s => { const I = s.I0 + 2 * s.m * s.r * s.r, KE = 0.5 * I * s.w * s.w; return [['Angular momentum L', `${fmt(s.L)} kg·m²/s`], ['Moment of inertia I', `${fmt(I)} kg·m²`], ['Angular speed ω', `${fmt(s.w)} rad/s`], ['Rotational energy', `${fmt(KE)} J`], ['Energy relative to start', `${fmt(KE - s.E0)} J`]]; },
  plots: [timePlot('Angular speed ω (rad/s)', [ser('ω', s => s.w)], { window: 12 }), timePlot('Energy and momentum', [ser('KE (J)', s => 0.5 * (s.I0 + 2 * s.m * s.r * s.r) * s.w * s.w), ser('L (kg·m²/s)', s => s.L)], { window: 12 })],
  model: 'Exact conservation law: L is constant by construction and ω = L/I is recomputed as the radius changes smoothly towards the slider value.', fidelity: 'exact',
});

// ── Coriolis effect ─────────────────────────────────────────────────────
interface Cor { x: number; y: number; vx: number; vy: number; th: number; tr: number[]; ti: number[] }
export const coriolis = sim<Cor>({
  id: 'coriolis-effect', title: 'Coriolis & centrifugal effects (rotating frame)', group: G, keywords: ['coriolis effect', 'rotating frame', 'centrifugal force', 'rotating platform', 'inertial frame', 'cyclone', 'fictitious forces'],
  blurb: 'Roll a ball across a turntable: in the ground frame it goes straight; on the turntable it curves. See the same motion in both frames.',
  theory: ['In a frame rotating at Ω, a free body appears to feel two fictitious accelerations: the centrifugal a = Ω²r outward and the Coriolis acceleration a = −2Ω × v perpendicular to its velocity. Together they bend straight-line motion into a curve even though no real force acts.', 'A ball launched with speed v at the rim of a turntable follows a straight line in the inertial frame. The turntable rotates beneath it, so the ball’s track on the turntable is a spiral. On Earth the same effect deflects winds to the right in the Northern Hemisphere, producing cyclones.'],
  formulas: ['a_rot = −2 Ω × v_rot − Ω × (Ω × r)', 'Coriolis acceleration magnitude 2Ωv', 'Inertial frame: straight line, constant velocity'],
  explore: ['Increase Ω and watch the curved path on the turntable.', 'Launch toward the centre and note the sideways deflection.'],
  params: [num('om', 'Turntable rate Ω', -2, 2, 0.8, { unit: 'rad/s', step: 0.01, resets: true }), num('v', 'Launch speed', 0.5, 8, 3, { unit: 'm/s', resets: true }), num('ang', 'Launch direction (0° = toward centre)', -80, 80, 0, { unit: '°', resets: true }), sel('view', 'Show', [['rot', 'Rotating frame (turntable)'], ['inert', 'Inertial frame (ground)'], ['both', 'Both paths']], 'both')],
  world: { width: 14, cx: 0, cy: 0, aspect: 16 / 9 },
  dt: 1 / 1500,
  init: p => { const a = rad(nv(p, 'ang')), v = nv(p, 'v'); return { x: 5, y: 0, vx: -v * Math.cos(a), vy: v * Math.sin(a), th: 0, tr: [], ti: [] }; },
  step: (s, dt, p) => { s.x += s.vx * dt; s.y += s.vy * dt; s.th += nv(p, 'om') * dt; },
  draw: ({ c, cam, theme }, s, p) => { const om = nv(p, 'om'); circle(c, cam, 0, 0, 5.5, theme.dim, 2); for (let k = 0; k < 8; k++) { const a = s.th + (k * Math.PI) / 4; line(c, cam, 0, 0, 5.5 * Math.cos(a), 5.5 * Math.sin(a), 'rgba(150,170,200,0.25)', 1); } disc(c, cam, 0, 0, 0.12, theme.fg); const cos = Math.cos(-s.th), sin = Math.sin(-s.th), rx = s.x * cos - s.y * sin, ry = s.x * sin + s.y * cos; pushTrail(s.tr, rx, ry, 1500); pushTrail(s.ti, s.x, s.y, 1500); if (p.view !== 'inert') trail(c, cam, s.tr, theme.accent, 2); if (p.view !== 'rot') trail(c, cam, s.ti, theme.a2, 2); const showRot = p.view !== 'inert'; const px = showRot ? rx : s.x, py = showRot ? ry : s.y; disc(c, cam, px, py, 0.22, theme.accent, '#fff'); text(c, `Ω = ${om.toFixed(2)} rad/s   orange: path on the turntable · blue: path seen from the ground`, 12, 18, theme.fg, 11); },
  readouts: (s, p) => { const om = nv(p, 'om'), r = Math.hypot(s.x, s.y), sp = Math.hypot(s.vx, s.vy); return [['Distance from centre', `${fmt(r)} m`], ['Speed in ground frame', `${fmt(sp)} m/s`], ['Coriolis acceleration 2Ωv', `${fmt(Math.abs(2 * om * sp))} m/s²`], ['Centrifugal acceleration Ω²r', `${fmt(om * om * r)} m/s²`], ['Turntable angle', `${deg(s.th).toFixed(0)}°`]]; },
  model: 'Exact: free motion in the inertial frame is a straight line; the rotating-frame path is its rotation by −Ωt.', fidelity: 'exact',
});

// ── Sliding ladder ──────────────────────────────────────────────────────
export const ladder = sim<{ th: number; w: number; phase: 1 | 2; x0: number; vx: number; sepT: number; sepTh: number }>({
  id: 'sliding-ladder', title: 'Sliding ladder (frictionless wall and floor)', group: R, keywords: ['sliding ladder', 'falling ladder', 'ladder slipping', 'rigid body constraint', 'wall separation', 'leaves the wall'],
  blurb: 'A ladder slips on a smooth wall and floor. It leaves the wall when its top has fallen to two-thirds of its starting height.',
  theory: ['With both ends frictionless the ladder is a one-degree-of-freedom rigid body: I_P θ″ = −(mgL/2) cos θ about the instantaneous contact geometry, with I_P = mL²/3 and θ the angle to the floor. Energy gives θ′² = (3g/L)(sin θ₀ − sin θ).', 'The wall pushes only while N > 0. N = ½ m L cos θ [ (3g/2L) sin θ − θ′² ]… which falls to zero when sin θ = (2/3) sin θ₀: the ladder leaves the wall when it has dropped to 2/3 of its initial height. Afterwards the top end flies away from the wall while the bottom still slides on the floor.'],
  formulas: ['θ′² = (3g/L)(sin θ₀ − sin θ)  (while touching the wall)', 'Leaves the wall at sin θ = (2/3) sin θ₀', 'After leaving: (L²/4 cos²θ + L²/12) θ″ − (L²/4) sin θ cos θ θ′² + (gL/2) cos θ = 0'],
  explore: ['Start from different angles; verify the 2/3 rule.', 'Notice the speed of the top end just before leaving.'],
  params: [num('L', 'Ladder length', 1, 6, 3, { unit: 'm', resets: true }), num('th0', 'Starting angle with the floor', 10, 85, 70, { unit: '°', resets: true }), num('g', 'Gravity', 1, 25, 9.81)],
  world: { width: 8, cx: 2, cy: 2, aspect: 16 / 9 }, dt: 1 / 4000,
  init: p => ({ th: rad(nv(p, 'th0')) , w: 0, phase: 1, x0: 0, vx: 0, sepT: NaN, sepTh: NaN }),
  step: (s, dt, p, t) => { const L = nv(p, 'L'), g = nv(p, 'g'), th0 = rad(nv(p, 'th0')); const acc = (th: number, w: number) => s.phase === 1 ? -(3 * g / (2 * L)) * Math.cos(th) : (((L * L) / 4) * Math.sin(th) * Math.cos(th) * w * w - (g * L / 2) * Math.cos(th)) / ((L * L) / 4 * Math.cos(th) ** 2 + (L * L) / 12); const f = (th: number, w: number): [number, number] => [w, acc(th, w)]; const [a1, b1] = f(s.th, s.w), [a2, b2] = f(s.th + 0.5 * dt * a1, s.w + 0.5 * dt * b1), [a3, b3] = f(s.th + 0.5 * dt * a2, s.w + 0.5 * dt * b2), [a4, b4] = f(s.th + dt * a3, s.w + dt * b3); s.th += (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4); s.w += (dt / 6) * (b1 + 2 * b2 + 2 * b3 + b4); if (s.phase === 1 && Math.sin(s.th) <= (2 / 3) * Math.sin(th0)) { s.phase = 2; s.sepT = t; s.sepTh = s.th; s.x0 = (L / 2) * Math.cos(s.th); s.vx = -(L / 2) * Math.sin(s.th) * s.w; } if (s.phase === 2) s.x0 += s.vx * dt; if (s.th < 0.02) { s.th = 0.02; s.w = 0; } },
  draw: ({ c, cam, theme }, s, p) => {
    const L = nv(p, 'L'), th = s.th, cx = s.phase === 1 ? (L / 2) * Math.cos(th) : s.x0, cy = (L / 2) * Math.sin(th), bx = cx + (L / 2) * Math.cos(th), tx = cx - (L / 2) * Math.cos(th);
    ground(c, cam, theme, 0); line(c, cam, 0, 0, 0, 7, theme.dim, 5); line(c, cam, tx, 2 * cy, bx, 0, theme.accent, 5); disc(c, cam, tx, 2 * cy, 0.07, theme.fg); disc(c, cam, bx, 0, 0.07, theme.fg); dot(c, cam.sx(cx), cam.sy(cy), 4, theme.bad); text(c, s.phase === 1 ? 'touching the wall' : 'left the wall', 12, 18, theme.fg, 12);
  },
  readouts: (s, p) => { const th0 = rad(nv(p, 'th0')); return [['Angle with floor', `${deg(s.th).toFixed(1)}°`], ['Angular speed', `${fmt(s.w)} rad/s`], ['Wall separation at θ =', `${deg(Math.asin((2 / 3) * Math.sin(th0))).toFixed(2)}°`], ['Separation reached', Number.isFinite(s.sepT) ? `at ${deg(s.sepTh).toFixed(2)}° (t = ${fmt(s.sepT)} s)` : 'not yet']]; },
  plots: [timePlot('Angle with the floor (°)', [ser('θ', s => deg(s.th))], { window: 6 })],
  model: 'Rigid uniform ladder with frictionless contacts, integrated with RK4; the separation angle matches the closed form sin θ = (2/3) sin θ₀ (checked in the tests). After separation the floor contact is kept (the bottom end stays on the floor).',
});

export const sims: SimDef[] = [rollingRace, yoyo, angMom, gyro, coriolis, ladder] as SimDef[];
void sel; void bool; void xyPlot; void wrapPi; void grid; void axes; void hsl; void clamp;
