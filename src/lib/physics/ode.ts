// Numerical integrators and small numeric helpers shared by the simulations.
export type Deriv = (y: number[], t: number, out: number[]) => void;
/** One classical RK4 step; `y` is updated in place. */
export function rk4(f: Deriv, y: number[], t: number, dt: number, scratch?: number[][]): void {
  const n = y.length, k = scratch ?? [0, 1, 2, 3, 4].map(() => new Array<number>(n).fill(0)), [k1, k2, k3, k4, tmp] = k;
  f(y, t, k1); for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * dt * k1[i];
  f(tmp, t + dt / 2, k2); for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * dt * k2[i];
  f(tmp, t + dt / 2, k3); for (let i = 0; i < n; i++) tmp[i] = y[i] + dt * k3[i];
  f(tmp, t + dt, k4); for (let i = 0; i < n; i++) y[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
}
/** Stepper that owns its scratch buffers. */
export function integrator(f: Deriv, n: number) { const k = [0, 1, 2, 3, 4].map(() => new Array<number>(n).fill(0)); return (y: number[], t: number, dt: number) => rk4(f, y, t, dt, k); }
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const wrapPi = (a: number) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
/** Deterministic PRNG (mulberry32) so simulations are reproducible after a reset. */
export function rng(seed = 1) { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; (f as any).normal = () => { let u = 0, v = 0; while (u === 0) u = f(); v = f(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); }; return f as (() => number) & { normal: () => number }; }
export const fmt = (v: number, d = 3): string => { if (!Number.isFinite(v)) return '—'; if (v === 0) return '0'; const a = Math.abs(v); if (a >= 1e5 || a < 1e-3) return v.toExponential(d - 1); return String(+v.toPrecision(d)); };
export const fmtU = (v: number, u: string, d = 3) => `${fmt(v, d)} ${u}`;
