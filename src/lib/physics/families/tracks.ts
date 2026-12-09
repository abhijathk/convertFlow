// Track dynamics: roller coaster (sliding or rolling balls, springs, loops, flight), energy conservation, tautochrone and brachistochrone races.
import type { SimDef, Values } from '../types';
import { num, sel, ser, timePlot, sim, nv } from '../build';
import { TAU, clamp, fmt } from '../ode';
import { line, disc, text, trail, pushTrail, ground, path, spring } from '../gfx';

const T = 'Roller coaster & tracks';

// ── Track geometry ──────────────────────────────────────────────────────
export interface Track { x: number[]; y: number[]; s: number[]; phi: number[]; kap: number[]; len: number }
/** One Chaikin corner-cutting pass, keeping the end points. */
const chaikin = (p: [number, number][]): [number, number][] => { const out: [number, number][] = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]]; out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } out.push(p[p.length - 1]); return out; };
const smooth = (p: [number, number][], n: number) => { let q = p; for (let i = 0; i < n; i++) q = chaikin(q); return q; };
export function buildTrack(pts: [number, number][]): Track {
  // resample at roughly uniform spacing so the arclength table is well conditioned
  const dense: [number, number][] = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(d / 0.03)); for (let j = 1; j <= k; j++) dense.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]); }
  const n = dense.length, x = dense.map(p => p[0]), y = dense.map(p => p[1]), s = [0], phi: number[] = [];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]));
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2); phi.push(Math.atan2(y[b] - y[a], x[b] - x[a])); }
  for (let i = 1; i < n; i++) { while (phi[i] - phi[i - 1] > Math.PI) phi[i] -= TAU; while (phi[i] - phi[i - 1] < -Math.PI) phi[i] += TAU; }
  const kap = phi.map((_, i) => { const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4); return (phi[b] - phi[a]) / (s[b] - s[a] || 1); });
  return { x, y, s, phi, kap, len: s[n - 1] };
}
/** Position, tangent angle and curvature at arclength q. */
export function at(tr: Track, q: number): { x: number; y: number; phi: number; kap: number } {
  q = clamp(q, 0, tr.len); let lo = 0, hi = tr.s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; tr.s[m] <= q ? (lo = m) : (hi = m); } const f = (q - tr.s[lo]) / (tr.s[hi] - tr.s[lo] || 1);
  return { x: tr.x[lo] + f * (tr.x[hi] - tr.x[lo]), y: tr.y[lo] + f * (tr.y[hi] - tr.y[lo]), phi: tr.phi[lo] + f * (tr.phi[hi] - tr.phi[lo]), kap: tr.kap[lo] + f * (tr.kap[hi] - tr.kap[lo]) };
}
const fn = (f: (x: number) => number, a: number, b: number, n = 300): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return [x, f(x)] as [number, number]; });
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 240): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number]; });
const TRACKS: Record<string, { name: string; make: () => [number, number][]; start: number }> = {
  valley: { name: 'Parabolic valley', make: () => fn(x => 0.18 * x * x, -6, 6), start: 0.12 },
  hills: { name: 'Hills and valleys', make: () => fn(x => 2.2 + 1.6 * Math.cos(0.75 * x) + 0.5 * Math.cos(1.9 * x), -7, 7, 500), start: 0.05 },
  loop: { name: 'Loop-the-loop', make: () => smooth([[-9, 7], [-6, 0.2], [-4, 0.2]], 4).concat(arc(-4, 1.7, 1.5, -Math.PI / 2, -Math.PI / 2 + TAU).slice(1), [[-3.5, 0.2], [6, 0.2]]), start: 0 },
  halfpipe: { name: 'Half-pipe (circular arc)', make: () => arc(0, 4, 4, Math.PI + 0.35, TAU - 0.35, 300), start: 0.03 },
  ramp: { name: 'Ramp, flat and rise', make: () => [...smooth([[-8, 5], [-3, 0.5], [0, 0.5]], 4), ...fn(x => 0.5 + 0.14 * x * x, 0.3, 5, 120)], start: 0.02 },
  ski: { name: 'Ski jump (leaves the track)', make: () => smooth([[-8, 6], [-3, 1.5], [-0.5, 0.3], [1.5, 1.1], [2.6, 1.9]], 5), start: 0.01 },
  cycloid: { name: 'Cycloid (tautochrone)', make: () => Array.from({ length: 500 }, (_, i) => { const th = 0.02 + (i / 499) * (TAU - 0.04), r = 2; return [r * (th - Math.sin(th)) - 6, r * (1 + Math.cos(th))] as [number, number]; }), start: 0.1 },
};
interface Ball { s: number; v: number; m: number; fl: boolean; x: number; y: number; vx: number; vy: number; trail: number[]; heat: number; hit: boolean; fly: number; gone: boolean }
interface RC { tr: Track; balls: Ball[]; t: number; k: number; base: number }
const kOf = (b: string) => ({ slide: 0, sphere: 2 / 5, cyl: 1 / 2, ring: 1 } as Record<string, number>)[b] ?? 0;
/** Along-track acceleration (per unit mass) and normal force (per unit mass). */
function trackAcc(tr: Track, s: number, v: number, g: number, mu: number, k: number): { a: number; N: number } {
  const q = at(tr, s), N = g * Math.cos(q.phi) + v * v * q.kap; let a = -g * Math.sin(q.phi); if (N > 0 && Math.abs(v) > 1e-12) a -= mu * N * Math.sign(v); return { a: a / (1 + k), N };
}
/** Nearest point on the track to (x, y): arclength, signed distance (positive on the side the ball rides, i.e. left of the direction of increasing s) and distance. */
export function nearest(tr: Track, x: number, y: number): { s: number; side: number; dist: number } {
  let bi = 0, bd = Infinity; for (let i = 0; i < tr.x.length; i++) { const d = (tr.x[i] - x) ** 2 + (tr.y[i] - y) ** 2; if (d < bd) { bd = d; bi = i; } }
  let best = { s: tr.s[bi], side: 0, dist: Math.sqrt(bd) }, bestD = bd;
  for (const i of [bi - 1, bi]) { if (i < 0 || i >= tr.x.length - 1) continue; const dx = tr.x[i + 1] - tr.x[i], dy = tr.y[i + 1] - tr.y[i], L2 = dx * dx + dy * dy; if (L2 === 0) continue; const u = clamp(((x - tr.x[i]) * dx + (y - tr.y[i]) * dy) / L2, 0, 1), qx = tr.x[i] + u * dx, qy = tr.y[i] + u * dy, d2 = (x - qx) ** 2 + (y - qy) ** 2; if (d2 <= bestD) { bestD = d2; const L = Math.sqrt(L2); best = { s: tr.s[i] + u * L, side: ((x - qx) * -dy + (y - qy) * dx) / L, dist: Math.sqrt(d2) }; } }
  if (best.side === 0) { const i = Math.min(bi, tr.x.length - 2), dx = tr.x[i + 1] - tr.x[i], dy = tr.y[i + 1] - tr.y[i], L = Math.hypot(dx, dy) || 1; best.side = ((x - tr.x[bi]) * -dy + (y - tr.y[bi]) * dx) / L; }
  return best;
}
const energy = (st: RC, b: Ball, g: number) => { const ke = b.fl ? 0.5 * (b.vx ** 2 + b.vy ** 2) : 0.5 * (1 + st.k) * b.v ** 2, pe = g * (b.y - st.base); return { ke, pe, heat: b.heat, total: ke + pe + b.heat }; };

export const roller = sim<RC>({
  id: 'roller-coaster', title: 'Roller coaster, energy conservation & loops', group: T, keywords: ['roller coaster', 'roller coaster with spring', 'two balls', 'flight', 'rigid body roller coaster', 'energy conservation', 'loop the loop', 'skate park', 'potential energy kinetic energy', 'friction track', 'ski jump', 'tautochrone'],
  blurb: 'A ball (sliding or rolling) on a track: see kinetic, potential and heat energy trade places, test the loop-the-loop, add a spring or a second ball, and watch it fly off a jump.',
  theory: ['On a frictionless track the mechanical energy is constant: ½(1 + k)mv² + mgh, with k = I/mr² for a rolling body, so a rolling ball is slower than a sliding block released from the same height. The normal force is N = m(g cos φ + v²κ): it vanishes — and the ball leaves the track — when the ball is too slow at the top of a curve. A sliding ball must start at least 2.5R above the bottom to complete a loop of radius R.', 'With friction the lost energy appears as heat. The simulation integrates the motion along the track by arclength, switches to projectile flight when the normal force would become negative, and reattaches the ball when it lands on the track again (keeping only its tangential speed). On the cycloid every release height reaches the bottom at the same time (tautochrone).'],
  formulas: ['(1 + k) s″ = −g sin φ − μ (g cos φ + v²κ) sign(v)', 'N = m (g cos φ + v² κ)', 'E = ½(1 + k) m v² + m g h + heat', 'Loop (sliding, no friction): start height h ≥ 2.5 R above the bottom'],
  explore: ['Release the ball in the loop-the-loop from different heights and find the minimum.', 'Add friction and see the heat bar grow.', 'On the ski jump watch the ball leave the track, fly and land.', 'Compare a rolling sphere with a sliding block.', 'On the cycloid put two balls at different heights: they meet at the bottom together.'],
  params: [sel('track', 'Track', Object.entries(TRACKS).map(([k, v]) => [k, v.name] as [string, string]), 'hills', { resets: true }), sel('body', 'Body', [['slide', 'Sliding point mass'], ['sphere', 'Rolling solid sphere'], ['cyl', 'Rolling solid cylinder'], ['ring', 'Rolling hoop']], 'slide', { resets: true }), num('start', 'Start position along the track', 0, 1, 0.05, { step: 0.005, resets: true }), num('v0', 'Initial speed', 0, 10, 0, { unit: 'm/s', resets: true }), num('mu', 'Friction / rolling resistance', 0, 0.3, 0, { step: 0.005 }), num('g', 'Gravity', 1, 25, 9.81), sel('end', 'At the ends', [['wall', 'Elastic wall'], ['spring', 'Spring buffer'], ['open', 'Open (ball may leave)']], 'wall', { resets: true }), num('nb', 'Number of balls', 1, 2, 1, { step: 1, resets: true }), num('m2', 'Mass of ball 2 (collides elastically)', 0.5, 5, 1, { unit: 'kg', resets: true })],
  presets: [{ name: 'Loop-the-loop (start high)', values: { track: 'loop', start: 0, mu: 0, end: 'wall' } }, { name: 'Ski jump', values: { track: 'ski', start: 0.01, end: 'open' } }, { name: 'Friction on the hills', values: { track: 'hills', mu: 0.03 } }, { name: 'Rolling sphere in a valley', values: { track: 'valley', body: 'sphere', start: 0.1 } }, { name: 'Two balls colliding', values: { track: 'valley', nb: 2, start: 0.12 } }, { name: 'Tautochrone: two heights, one arrival', values: { track: 'cycloid', nb: 2, start: 0.12, m2: 1 } }],
  world: { width: 22, cx: -1, cy: 3, aspect: 16 / 9 }, dt: 1 / 2000,
  init: p => {
    const spec = TRACKS[String(p.track)] ?? TRACKS.hills, tr = buildTrack(spec.make()), k = kOf(String(p.body)), n = Math.round(nv(p, 'nb')), base = Math.min(...tr.y);
    const mk = (frac: number, m: number): Ball => { const s = clamp(frac, 0, 1) * tr.len, q = at(tr, s); return { s, v: nv(p, 'v0'), m, fl: false, x: q.x, y: q.y, vx: 0, vy: 0, trail: [], heat: 0, hit: false, fly: 0, gone: false }; };
    const balls = [mk(nv(p, 'start'), 1)]; if (n > 1) balls.push(mk(1 - nv(p, 'start') - (p.track === 'cycloid' ? 0 : 0.02), nv(p, 'm2'))); return { tr, balls, t: 0, k, base };
  },
  step: (st, dt, p, t) => {
    const tr = st.tr, g = nv(p, 'g'), k = st.k, mu = nv(p, 'mu'), end = String(p.end), ks = 60;
    for (const b of st.balls) {
      if (b.gone) continue;
      if (b.fl) {
        b.vy -= g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.fly += dt; const nr = nearest(tr, b.x, b.y);
        if (b.fly > 2 * dt && nr.side <= 0 && nr.dist < 0.6) { const q = at(tr, nr.s), vt = b.vx * Math.cos(q.phi) + b.vy * Math.sin(q.phi), ke0 = 0.5 * (b.vx ** 2 + b.vy ** 2), ke1 = 0.5 * (1 + k) * vt * vt; b.fl = false; b.s = nr.s; b.v = vt; b.heat += Math.max(0, ke0 + g * (b.y - q.y) - ke1); b.x = q.x; b.y = q.y; }
        else if (b.y < st.base - 40) { b.gone = true; }
        continue;
      }
      const f = (s: number, v: number) => trackAcc(tr, s, v, g, mu, k).a, a1 = f(b.s, b.v), s2 = b.s + 0.5 * dt * b.v, v2 = b.v + 0.5 * dt * a1, a2 = f(s2, v2), s3 = b.s + 0.5 * dt * v2, v3 = b.v + 0.5 * dt * a2, a3 = f(s3, v3), s4 = b.s + dt * v3, v4 = b.v + dt * a3, a4 = f(s4, v4);
      const N0 = trackAcc(tr, b.s, b.v, g, mu, k).N; if (N0 < 0 && Math.abs(b.v) > 1e-3) { const q = at(tr, b.s); b.fl = true; b.fly = 0; b.x = q.x; b.y = q.y; b.vx = b.v * Math.cos(q.phi); b.vy = b.v * Math.sin(q.phi); continue; }
      const ds = (dt / 6) * (b.v + 2 * v2 + 2 * v3 + v4), dv = (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      if (mu > 0 && N0 > 0) b.heat += mu * N0 * Math.abs(ds); b.s += ds; b.v += dv;
      if (b.s <= 0 || b.s >= tr.len) { const lo = b.s <= 0, e = lo ? 0 : tr.len; if (end === 'open') { const q = at(tr, e); b.fl = true; b.fly = 0; b.x = q.x; b.y = q.y; b.vx = b.v * Math.cos(q.phi); b.vy = b.v * Math.sin(q.phi); b.s = e; } else if (end === 'wall') { b.s = e; b.v = -b.v; } else { const pen = lo ? -b.s : b.s - tr.len; b.v += (lo ? 1 : -1) * ((ks * pen) / (1 + k)) * dt; if (pen > 1.5) { b.s = e; b.v = -b.v; } } }
    }
    if (st.balls.length === 2) { const [A, B] = st.balls; if (!A.fl && !B.fl && A.s >= B.s - 0.12 && A.v > B.v) { const m1 = A.m, m2 = B.m, v1 = A.v, v2 = B.v; A.v = ((m1 - m2) * v1 + 2 * m2 * v2) / (m1 + m2); B.v = ((m2 - m1) * v2 + 2 * m1 * v1) / (m1 + m2); A.hit = B.hit = true; } if (!A.fl && !B.fl && A.s > B.s - 0.12) { const mid = (A.s + B.s) / 2; A.s = mid - 0.06; B.s = mid + 0.06; } }
    for (const b of st.balls) if (!b.fl) { const q = at(tr, b.s); b.x = q.x; b.y = q.y; }
    st.t = t + dt;
  },
  draw: ({ c, cam, theme, w, h }, st, p) => {
    const tr = st.tr; ground(c, cam, theme, st.base - 0.6); path(c, cam, tr.x.map((x, i) => [x, tr.y[i]] as [number, number]), theme.fg, 3);
    if (String(p.end) === 'spring') for (const i of [0, tr.x.length - 1]) { const dir = i === 0 ? -1 : 1, q = at(tr, i === 0 ? 0 : tr.len); spring(c, cam, q.x, q.y, q.x + dir * 1.2 * Math.cos(q.phi), q.y + dir * 1.2 * Math.sin(q.phi), theme.a2, 6, 0.12, 2); }
    st.balls.forEach((b, i) => { pushTrail(b.trail, b.x, b.y, 260); trail(c, cam, b.trail, i ? 'rgba(79,157,255,0.35)' : 'rgba(229,163,54,0.35)', 1.3); disc(c, cam, b.x, b.y, 0.22 + 0.04 * Math.cbrt(b.m), i ? theme.a2 : theme.accent, '#fff'); });
    const g = nv(p, 'g'), e = energy(st, st.balls[0], g), top = Math.max(...tr.y) - st.base, scale = (h * 0.4) / Math.max(g * top, e.total, 1e-6), bx = w - 150, by = h - 30;
    ([['KE', e.ke, theme.good], ['PE', e.pe, theme.a2], ['heat', e.heat, theme.bad], ['total', e.total, theme.accent]] as [string, number, string][]).forEach(([n, v, col], j) => { c.fillStyle = col; c.fillRect(bx + j * 34, by - Math.max(0, v) * scale, 26, Math.max(0, v) * scale); text(c, n, bx + j * 34 + 13, by + 10, theme.dim, 10, 'center'); });
    text(c, st.balls[0].fl ? 'ball 1: in flight' : 'ball 1: on the track', 12, 18, theme.fg, 12);
  },
  readouts: (st, p) => { const b = st.balls[0], g = nv(p, 'g'), e = energy(st, b, g), q = at(st.tr, b.s), N = b.fl ? 0 : g * Math.cos(q.phi) + b.v * b.v * q.kap; return [['Speed', `${fmt(b.fl ? Math.hypot(b.vx, b.vy) : Math.abs(b.v))} m/s`], ['Height above the lowest point', `${fmt(b.y - st.base)} m`], ['Kinetic energy / kg', `${fmt(e.ke)} J/kg`], ['Potential energy / kg', `${fmt(e.pe)} J/kg`], ['Heat / kg', `${fmt(e.heat)} J/kg`], ['Total / kg', `${fmt(e.total)} J/kg`], ['Normal force / weight', b.fl ? '0 (flight)' : fmt(N / g)], ['State', b.gone ? 'left the track' : b.fl ? 'flying' : 'on the track'], ['Rolling factor 1 + k', fmt(1 + st.k)]]; },
  plots: [timePlot('Energy per kg of ball 1 (J/kg)', [ser('kinetic', (st: RC, _t, p) => energy(st, st.balls[0], nv(p, 'g')).ke), ser('potential', (st: RC, _t, p) => energy(st, st.balls[0], nv(p, 'g')).pe), ser('total incl. heat', (st: RC, _t, p) => energy(st, st.balls[0], nv(p, 'g')).total)], { window: 12 }), timePlot('Speed (m/s)', [ser('ball 1', (st: RC) => (st.balls[0].fl ? Math.hypot(st.balls[0].vx, st.balls[0].vy) : st.balls[0].v)), ser('ball 2', (st: RC) => (st.balls[1] ? (st.balls[1].fl ? Math.hypot(st.balls[1].vx, st.balls[1].vy) : st.balls[1].v) : NaN))], { window: 12 })],
  model: 'Point-contact model: motion along the track by arclength with exact normal-force bookkeeping; the radius of the ball is neglected and rolling is handled through the factor 1 + k. Flight uses ideal projectile equations with an inelastic landing. Energy is conserved without friction (verified in the tests).',
});

// ── Brachistochrone & tautochrone race ──────────────────────────────────
const BA = { x: -6, y: 4 }, BB = { x: 0, y: 0 };
function brachPaths(): { name: string; col: string; pts: [number, number][] }[] {
  const dx = BB.x - BA.x, dy = BA.y - BB.y; // horizontal run and drop
  // cycloid x = r(θ − sinθ), y = r(1 − cosθ) through (dx, dy): solve for θ_end
  let lo = 0.1, hi = TAU - 0.01; const f = (th: number) => (1 - Math.cos(th)) / (th - Math.sin(th)) - dy / dx; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; f(m) > 0 ? (lo = m) : (hi = m); } const th = (lo + hi) / 2, r = dx / (th - Math.sin(th));
  const cyc = Array.from({ length: 300 }, (_, i) => { const a = (i / 299) * th; return [BA.x + r * (a - Math.sin(a)), BA.y - r * (1 - Math.cos(a))] as [number, number]; });
  const line1: [number, number][] = [[BA.x, BA.y], [BB.x, BB.y]];
  const par = Array.from({ length: 200 }, (_, i) => { const u = i / 199; return [BA.x + dx * u, BA.y - dy * (1 - (1 - u) ** 2)] as [number, number]; });
  // circular arc tangent to the horizontal at B (centre above B): (x − xB)² + (y − R − yB)² = R², through A
  const Rc = (dx * dx + dy * dy) / (2 * dy), ca = Math.atan2(BA.y - (BB.y + Rc), BA.x - BB.x), arcPts = Array.from({ length: 200 }, (_, i) => { const a = ca + (((-Math.PI / 2 - ca)) * i) / 199; return [BB.x + Rc * Math.cos(a), BB.y + Rc + Rc * Math.sin(a)] as [number, number]; });
  return [{ name: 'Straight line', col: '#9aa3b2', pts: line1 }, { name: 'Parabola', col: '#4f9dff', pts: par }, { name: 'Circular arc', col: '#46c28e', pts: arcPts }, { name: 'Cycloid', col: '#e5a336', pts: cyc }];
}
interface BR { tracks: { name: string; col: string; tr: Track; s: number; v: number; t: number | null }[] }
export const brachistochrone = sim<BR>({
  id: 'brachistochrone-race', title: 'Brachistochrone race (fastest curve)', group: T, keywords: ['brachistochrone', 'fastest descent', 'cycloid', 'curve of fastest descent', 'bernoulli problem', 'race'],
  blurb: 'Four beads slide without friction from the same start to the same finish along a straight line, a parabola, a circular arc and a cycloid — the cycloid wins.',
  theory: ['Johann Bernoulli’s 1696 challenge: which frictionless curve between two points, not vertically aligned, gives the shortest descent time? The straight line is the shortest path but not the fastest: a steeper start gains speed early. The answer is the cycloid, the curve traced by a point on a rolling wheel.', 'By energy conservation the speed at depth y is v = √(2gy). The descent time along a curve is T = ∫ ds / v. For the cycloid x = r(θ − sin θ), y = r(1 − cos θ) the time is exactly T = θ_end √(r/g).'],
  formulas: ['v = √(2 g y)', 'T = ∫ ds / √(2 g y)', 'Cycloid: x = r(θ − sin θ), y = r(1 − cos θ)', 'T_cycloid = θ_end √(r / g)'],
  explore: ['Watch the order of arrival: cycloid, circle, parabola, line.', 'Raise gravity and see all times scale as 1/√g.'],
  params: [num('g', 'Gravity', 1, 25, 9.81, { resets: true })],
  world: { width: 9, cx: -3, cy: 1.8, aspect: 16 / 8 }, dt: 1 / 4000,
  init: () => ({ tracks: brachPaths().map(b => ({ name: b.name, col: b.col, tr: buildTrack(b.pts), s: 0, v: 0, t: null })) }),
  step: (st, dt, p, t) => { const g = nv(p, 'g'); for (const k of st.tracks) { if (k.t !== null) continue; const f = (s: number, v: number) => -g * Math.sin(at(k.tr, s).phi), a1 = f(k.s, k.v), a2 = f(k.s + 0.5 * dt * k.v, k.v + 0.5 * dt * a1), a3 = f(k.s + 0.5 * dt * (k.v + 0.5 * dt * a1), k.v + 0.5 * dt * a2), a4 = f(k.s + dt * (k.v + 0.5 * dt * a2), k.v + dt * a3); const dv = (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4); k.s += dt * (k.v + dv * 0.5); k.v += dv; if (k.s >= k.tr.len) { k.s = k.tr.len; k.t = t + dt; } } },
  draw: ({ c, cam, theme }, st) => { ground(c, cam, theme, BB.y - 0.3); for (const k of st.tracks) { path(c, cam, k.tr.x.map((x, i) => [x, k.tr.y[i]] as [number, number]), k.col + '88', 2); } for (const k of st.tracks) { const q = at(k.tr, k.s); disc(c, cam, q.x, q.y, 0.14, k.col, '#fff'); } st.tracks.forEach((k, i) => text(c, `${k.name}${k.t !== null ? `  ${k.t.toFixed(3)} s` : ''}`, 12, 18 + i * 17, k.col, 12)); },
  readouts: (st, p) => { const g = nv(p, 'g'); const dx = BB.x - BA.x, dy = BA.y - BB.y; let lo = 0.1, hi = TAU - 0.01; const f = (th: number) => (1 - Math.cos(th)) / (th - Math.sin(th)) - dy / dx; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; f(m) > 0 ? (lo = m) : (hi = m); } const th = (lo + hi) / 2, r = dx / (th - Math.sin(th)); return [...st.tracks.map(k => [k.name, k.t !== null ? `${k.t.toFixed(3)} s` : '…'] as [string, string]), ['Cycloid time (exact) θ√(r/g)', `${fmt(th * Math.sqrt(r / g))} s`], ['Straight-line time (exact)', `${fmt(Math.hypot(dx, dy) * Math.sqrt(2 / (g * dy)))} s`]]; },
  plots: [timePlot('Speed along each curve (m/s)', ['Straight line', 'Parabola', 'Circular arc', 'Cycloid'].map((n, i) => ser(n, (s: BR) => s.tracks[i].v, ['#9aa3b2', '#4f9dff', '#46c28e', '#e5a336'][i])), { window: 3 })],
  model: 'Frictionless point masses on exact curves; arrival times are compared with the closed-form results in the test-suite.',
});

export const sims: SimDef[] = [roller, brachistochrone] as SimDef[];
void sel;
