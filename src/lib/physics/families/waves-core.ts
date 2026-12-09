// Pure wave-physics helpers shared by the simulations and checked directly by the tests.
import { TAU } from '../ode';
export interface Disp { name: string; omega: (k: number, q: Record<string, number>) => number; unit: string }
export const G_EARTH = 9.81;
/** Dispersion relations ω(k). */
export const DISPERSIONS: Record<string, Disp> = {
  none: { name: 'Non-dispersive (ω = c k)', omega: (k, q) => q.c * k, unit: '' },
  deep: { name: 'Deep-water gravity waves (ω² = g k)', omega: k => Math.sqrt(G_EARTH * Math.abs(k)), unit: '' },
  capillary: { name: 'Capillary waves (ω² = σ k³/ρ)', omega: (k, q) => Math.sqrt(q.sigma * Math.abs(k) ** 3), unit: '' },
  water: { name: 'Water waves of finite depth (gravity + surface tension)', omega: (k, q) => Math.sqrt((G_EARTH * Math.abs(k) + 0.073 / 1000 * Math.abs(k) ** 3) * Math.tanh(Math.abs(k) * q.h)), unit: '' },
  kg: { name: 'Klein–Gordon / plasma (ω² = c²k² + ω_p²)', omega: (k, q) => Math.sqrt((q.c * k) ** 2 + q.m ** 2), unit: '' },
  quantum: { name: 'Free quantum particle (ω = ħk²/2m, ħ/m = 1)', omega: k => 0.5 * k * k, unit: '' },
  beam: { name: 'Flexural waves on a beam (ω = b k²)', omega: (k, q) => q.c * k * k, unit: '' },
};
export const phaseVelocity = (w: (k: number) => number, k: number) => w(k) / k;
export const groupVelocity = (w: (k: number) => number, k: number) => { const h = Math.max(1e-5, Math.abs(k) * 1e-5); return (w(k + h) - w(k - h)) / (2 * h); };
/** Real part and envelope of a Gaussian wave packet at (x, t) built from `n` plane waves. */
export function packet(w: (k: number) => number, k0: number, sk: number, x: number, t: number, n = 96): { re: number; env: number } {
  let re = 0, im = 0, sum = 0; for (let j = 0; j < n; j++) { const k = k0 + sk * (-3.5 + (7 * j) / (n - 1)), a = Math.exp(-((k - k0) ** 2) / (2 * sk * sk)), ph = k * x - w(k) * t; re += a * Math.cos(ph); im += a * Math.sin(ph); sum += a; } return { re: re / sum, env: Math.hypot(re, im) / sum };
}
/** Speed of sound in air (ideal gas) at temperature T °C, m/s. */
export const soundAir = (tC: number, gamma = 1.4, M = 0.0289647) => Math.sqrt((gamma * 8.314462618 * (tC + 273.15)) / M);
/** Mackenzie (1981) speed of sound in sea water, m/s (T °C, salinity ‰, depth m). */
export const soundSea = (T: number, S: number, D: number) => 1448.96 + 4.591 * T - 5.304e-2 * T * T + 2.374e-4 * T ** 3 + 1.34 * (S - 35) + 1.63e-2 * D + 1.675e-7 * D * D - 1.025e-2 * T * (S - 35) - 7.139e-13 * T * D ** 3;
/** Array factor magnitude (0–1) of N isotropic elements spaced d (wavelengths) steered to θ0. */
export function arrayFactor(N: number, dOverLambda: number, theta: number, theta0: number): number { const psi = TAU * dOverLambda * (Math.sin(theta) - Math.sin(theta0)); const s = Math.sin(psi / 2); if (Math.abs(s) < 1e-9) return 1; return Math.abs(Math.sin((N * psi) / 2) / (N * s)); }
/** Relativistic-free Doppler frequency heard by an observer for a moving source/observer (speeds along the line joining them, positive when approaching). */
export const dopplerSound = (f: number, c: number, vSourceToward: number, vObserverToward: number) => (f * (c + vObserverToward)) / (c - vSourceToward);
export const sabine = (V: number, A: number) => (0.161 * V) / A;
export const eyring = (V: number, S: number, alpha: number) => (0.161 * V) / (-S * Math.log(1 - alpha));
const P1 = 20.598997, P2 = 107.65265, P3 = 737.86223, P4 = 12194.217;
export const aWeighting = (f: number) => { const f2 = f * f, R = (P4 ** 2 * f2 * f2) / ((f2 + P1 ** 2) * Math.sqrt((f2 + P2 ** 2) * (f2 + P3 ** 2)) * (f2 + P4 ** 2)); return 20 * Math.log10(R) + 1.9997; };
export const cWeighting = (f: number) => { const f2 = f * f, R = (P4 ** 2 * f2) / ((f2 + P1 ** 2) * (f2 + P4 ** 2)); return 20 * Math.log10(R) + 0.0619; };
/** Beam bending frequencies: β_n L for the common boundary conditions. */
export const BEAM_BETA: Record<string, number[]> = { cantilever: [1.8751041, 4.6940911, 7.8547574, 10.9955407, 14.1371684], pinned: [Math.PI, 2 * Math.PI, 3 * Math.PI, 4 * Math.PI, 5 * Math.PI], free: [4.7300407, 7.8532046, 10.9956078, 14.1371655, 17.2787597], clamped: [4.7300407, 7.8532046, 10.9956078, 14.1371655, 17.2787597] };
export function beamShape(kind: string, n: number, x: number): number { // x in [0, 1]
  const bl = BEAM_BETA[kind][n - 1], b = bl, X = b * x;
  if (kind === 'pinned') return Math.sin(n * Math.PI * x);
  if (kind === 'cantilever') { const sg = (Math.cosh(bl) + Math.cos(bl)) / (Math.sinh(bl) + Math.sin(bl)); return Math.cosh(X) - Math.cos(X) - sg * (Math.sinh(X) - Math.sin(X)); }
  const sg = (Math.cosh(bl) - Math.cos(bl)) / (Math.sinh(bl) - Math.sin(bl)); return kind === 'clamped' ? Math.cosh(X) - Math.cos(X) - sg * (Math.sinh(X) - Math.sin(X)) : Math.cosh(X) + Math.cos(X) - sg * (Math.sinh(X) + Math.sin(X));
}
export const beamFreq = (kind: string, n: number, L: number, E: number, I: number, rho: number, A: number) => (BEAM_BETA[kind][n - 1] ** 2 / (TAU * L * L)) * Math.sqrt((E * I) / (rho * A));
/** Frequencies of the principal tidal constituents (cycles per hour). */
export const TIDES: Record<string, { period: number; name: string }> = { M2: { period: 12.4206012, name: 'Principal lunar semidiurnal' }, S2: { period: 12, name: 'Principal solar semidiurnal' }, N2: { period: 12.65834751, name: 'Larger lunar elliptic' }, K1: { period: 23.93447213, name: 'Lunisolar diurnal' }, O1: { period: 25.81933871, name: 'Principal lunar diurnal' } };
