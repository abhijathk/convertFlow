// Simulation framework: every simulator is a small declarative object that the Sim Lab view runs, draws, plots and documents.
export type Values = Record<string, number | string | boolean>;
export interface NumParam { key: string; label: string; min: number; max: number; step?: number; value: number; unit?: string; log?: boolean; hint?: string; resets?: boolean; when?: Record<string, string[]> }
export interface SelParam { key: string; label: string; options: [string, string][]; value: string; hint?: string; resets?: boolean; when?: Record<string, string[]> }
export interface BoolParam { key: string; label: string; value: boolean; hint?: string; resets?: boolean; when?: Record<string, string[]> }
export interface TextParam { key: string; label: string; text: true; value: string; rows?: number; hint?: string; resets?: boolean; when?: Record<string, string[]> }
/** Show a parameter only when another one has one of these values, e.g. { kind: ['loop','helmholtz'] }. */
export interface Visible { when?: Record<string, string[]> }
export type Param = (NumParam | SelParam | BoolParam | TextParam) & Visible;
/** World-to-screen mapping: `width` world units across, centred on (cx, cy), y up. */
export interface Cam { cx: number; cy: number; width: number; w: number; h: number; scale: number; sx(x: number): number; sy(y: number): number; wx(px: number): number; wy(py: number): number }
export interface Series { name: string; get: (s: any, t: number, p: Values) => number; color?: string }
export interface Plot {
  title: string; xLabel?: string; yLabel?: string;
  /** time series (default) or an x–y trace such as a phase portrait */
  kind?: 'time' | 'xy'; series?: Series[]; x?: Series; y?: Series; window?: number; trail?: number;
  /** Draw an x–y plot as dots instead of a line. */
  points?: boolean;
  /** Supply the whole x–y data set (flat x,y pairs) from the state instead of recording a trail. */
  data?: (s: any, p: Values, t: number) => number[];
  /** Fix the vertical range instead of auto-scaling. */
  yRange?: [number, number]; xRange?: [number, number];
}
export interface Theme { bg: string; fg: string; dim: string; grid: string; accent: string; a2: string; a3: string; a4: string; good: string; bad: string }
export interface DrawEnv { c: CanvasRenderingContext2D; cam: Cam; t: number; w: number; h: number; theme: Theme; dpr: number }
export interface SimDef<S = any> {
  id: string; title: string; group: string;
  /** One-line description shown under the title. */
  blurb: string;
  /** Explanatory paragraphs (shown in “How it works”). */
  theory: string[];
  /** Key equations, plain text. */
  formulas?: string[];
  /** Things to try. */
  explore?: string[];
  /** Honest statement of the model used: assumptions, numerical method, limits of validity. */
  model?: string;
  /** 'exact' (closed-form/validated numerics), 'numerical' (validated against invariants) or 'illustrative' (qualitative picture). */
  fidelity?: 'exact' | 'numerical' | 'illustrative';
  keywords?: string[];
  params: Param[];
  presets?: { name: string; values: Values }[];
  world?: { width: number; cx?: number; cy?: number; aspect?: number };
  /** Build the initial state from the parameter values. */
  init: (p: Values) => S;
  /** Advance by dt seconds (called several times per frame). Omit for static pictures. */
  step?: (s: S, dt: number, p: Values, t: number) => void;
  /** Maximum internal time step (default 1/600 s). */
  dt?: number;
  /** Redraw continuously even without `step` (animated pictures). */
  animate?: boolean;
  draw: (e: DrawEnv, s: S, p: Values) => void;
  readouts?: (s: S, p: Values, t: number) => [string, string][];
  plots?: Plot[];
  /** Pointer interaction in world coordinates. */
  pointer?: (s: S, p: Values, x: number, y: number, kind: 'down' | 'move' | 'up') => void;
  /** Restore a parameter-dependent state without a full reset (e.g. wall positions). */
  onParams?: (s: S, p: Values) => void;
  /** Default simulation speed multiplier. */
  speed?: number;
  /** Plot sampling interval in simulated seconds. */
  sample?: number;
}
export const isNum = (p: Param): p is NumParam => 'min' in p;
export const isSel = (p: Param): p is SelParam => 'options' in p;
export const isText = (p: Param): p is TextParam => 'text' in p;
export function defaults(params: Param[]): Values { const v: Values = {}; for (const p of params) v[p.key] = p.value; return v; }
