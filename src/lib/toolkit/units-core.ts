// Shared engine for the Unit Converters section: a quantity is a list of units, each either a
// plain factor to the quantity's base unit or a pair of functions (for scales that are not linear,
// such as temperature, decibels or reciprocal units like L/100 km).

export type Unit = [key: string, label: string, toBase: number | ((v: number) => number), fromBase?: (b: number) => number];

export interface Quantity {
  id: string;
  name: string;
  units: Unit[];
  /** Default [from, to] unit keys. */
  def: [string, string];
  /** Extra sentence for the About panel. */
  note?: string;
  /** Throw a message if the value is physically impossible (e.g. below absolute zero). */
  check?: (v: number, from: string) => string | undefined;
}

export const unitLabel = (u: Unit) => (u[1].includes(`(${u[0]})`) || u[1] === u[0] ? u[1] : `${u[1]} (${u[0]})`);

export function toBase(u: Unit, v: number): number { return typeof u[2] === 'function' ? u[2](v) : v * u[2]; }
export function fromBase(u: Unit, b: number): number { return typeof u[2] === 'function' ? u[3]!(b) : b / u[2]; }

export function convert(q: Quantity, v: number, from: string, to: string): number {
  const f = q.units.find(u => u[0] === from), t = q.units.find(u => u[0] === to);
  if (!f || !t) throw new Error('Unknown unit');
  return fromBase(t, toBase(f, v));
}

/** Up to 10 significant digits, grouped, switching to exponent form for very large or small values. */
export function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e15 || a < 1e-6) return v.toExponential(8).replace(/\.?0+e/, 'e').replace('e+', 'e');
  return v.toLocaleString('en-US', { maximumSignificantDigits: 10, useGrouping: a >= 1e4 });
}
