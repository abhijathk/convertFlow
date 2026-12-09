// Concise builders for simulation parameters, plots and the common ODE-driven simulation shape.
import type { BoolParam, NumParam, Plot, SelParam, Series, SimDef, TextParam, Values } from './types';
import { integrator, type Deriv } from './ode';
export const num = (key: string, label: string, min: number, max: number, value: number, o: Partial<NumParam> = {}): NumParam => ({ key, label, min, max, value, ...o });
export const sel = (key: string, label: string, options: [string, string][], value = options[0][0], o: Partial<SelParam> = {}): SelParam => ({ key, label, options, value, ...o });
export const bool = (key: string, label: string, value = false, o: Partial<BoolParam> = {}): BoolParam => ({ key, label, value, ...o });
export const txt = (key: string, label: string, value: string, o: Partial<TextParam> = {}): TextParam => ({ key, label, text: true, value, rows: 6, ...o });
export const ser = (name: string, get: Series['get'], color?: string): Series => ({ name, get, color });
export const timePlot = (title: string, series: Series[], o: Partial<Plot> = {}): Plot => ({ title, series, kind: 'time', ...o });
export const xyPlot = (title: string, x: Series, y: Series, o: Partial<Plot> = {}): Plot => ({ title, kind: 'xy', x, y, xLabel: x.name, yLabel: y.name, ...o });
export const sim = <S>(d: SimDef<S>): SimDef<S> => d;
export const nv = (p: Values, k: string) => Number(p[k]);
/** State for a simulation integrated with RK4 whose derivative reads the live parameters. */
export interface OdeState { y: number[]; t: number; p: Values; step: (y: number[], t: number, dt: number) => void; extra: Record<string, any> }
export function ode(n: number, f: (y: number[], t: number, out: number[], p: Values, s: OdeState) => void, y0: number[], p: Values, extra: Record<string, any> = {}): OdeState {
  const s: OdeState = { y: y0.slice(), t: 0, p, step: () => {}, extra }; const d: Deriv = (y, t, out) => f(y, t, out, s.p, s); s.step = integrator(d, n); return s;
}
export const advance = (s: OdeState, dt: number, p: Values, t: number) => { s.p = p; s.step(s.y, t, dt); s.t = t + dt; };
/** Mock canvas context for headless tests (records nothing, never throws). */
export function mockCtx(): CanvasRenderingContext2D {
  const fn = () => undefined; const grad = { addColorStop: fn }; const store: Record<string, unknown> = {};
  return new Proxy({} as CanvasRenderingContext2D, { get: (_, k: string) => (k in store ? store[k] : k === 'measureText' ? () => ({ width: 10 }) : k.startsWith('create') ? () => grad : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : k === 'canvas' ? { width: 640, height: 400 } : fn), set: (_, k: string, v) => { store[k] = v; return true; } });
}
