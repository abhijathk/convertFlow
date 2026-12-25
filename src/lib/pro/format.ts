// Professional mode: precision, scientific notation and uncertainty for values shown in the Flow apps.
// Plain functions so they can be unit tested; the switch itself lives in ./state.svelte.ts.

export type Sig = 'auto' | '3' | '4' | '6' | '8';
export interface ProSettings { on: boolean; sig: Sig; sci: boolean; sources: boolean; /** unitsFlow: the batch conversion box under each converter */ batch: boolean }
export const PRO_DEFAULTS: ProSettings = { on: false, sig: 'auto', sci: false, sources: true, batch: false };

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (n: number) => String(n).split('').map(c => SUP[c] ?? c).join('');

/** 1.235 × 10⁻⁴ with `digits` significant figures. */
export function sciText(x: number, digits = 4): string {
  if (x === 0 || !Number.isFinite(x)) return String(x);
  const [m, e] = x.toExponential(Math.max(0, digits - 1)).split('e');
  return `${m} × 10${sup(Number(e))}`;
}

/** One number in the shape Professional mode asks for. */
export function proNumber(x: number, s: Pick<ProSettings, 'sig' | 'sci'>): string {
  if (!Number.isFinite(x)) return String(x);
  const digits = s.sig === 'auto' ? 4 : Number(s.sig), a = Math.abs(x);
  if (s.sci && a !== 0 && (a >= 1e6 || a < 1e-3)) return sciText(x, digits);
  if (s.sig === 'auto') return x.toLocaleString('en-US', { maximumFractionDigits: 10 });
  return x.toLocaleString('en-US', { minimumSignificantDigits: digits, maximumSignificantDigits: digits });
}

const NUM = /-?\d[\d,]*(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
/**
 * Reformat the one number inside a shown value ("$2,880.95", "17.2 mm", "6.75") and keep its currency sign and unit.
 * Values with more than one number (dates, times, ranges, "3 years 4 months") or with a comma decimal stay as they are.
 */
export function proValue(text: string, s: Pick<ProSettings, 'sig' | 'sci'>): string {
  if (s.sig === 'auto' && !s.sci) return text;
  if (/\d[:/]\d|\d\.\d+\.\d|\d,\d{1,2}(?!\d)|×\s*10/.test(text)) return text;
  const hits = text.match(NUM); if (!hits || hits.length !== 1) return text;
  const tok = hits[0];
  if (/,/.test(tok) && !/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(tok)) return text;
  const x = Number(tok.replace(/,/g, '')); if (!Number.isFinite(x)) return text;
  return text.replace(tok, proNumber(x, s));
}

/** "69.723(1)" → "69.723 ± 0.001"; an interval "[1.007 84, 1.008 11]" → "1.00784 to 1.00811"; "[98]" (a mass number) and plain numbers stay as they are. */
export function plusMinus(v: string): string {
  const t = v.replace(/[\s\u2009\u202f]/g, '');
  const iv = /^\[(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)\]$/.exec(t); if (iv) return `${iv[1]} to ${iv[2]}`;
  const m = /^(-?\d+)(?:\.(\d+))?\((\d+)\)$/.exec(t); if (!m) return v;
  const dec = (m[2] ?? '').length, u = Number(m[3]) / 10 ** dec;
  return `${m[1]}${dec ? '.' + m[2] : ''} ± ${u.toFixed(dec)}`;
}
/** An IUPAC isotope abundance (a fraction, with uncertainty or as an interval) as a percentage: "0.6915(15)" → "69.15 ± 0.15%". */
export function abundancePct(a: string): string {
  return plusMinus(a).replace(/\d+(?:\.\d+)?/g, n => { const d = (n.split('.')[1] ?? '').length; return (Number(n) * 100).toFixed(Math.max(0, d - 2)); }) + '%';
}
/** The standard uncertainty in "69.723(1)" as a number (0.001), or 0 when none is given. */
export function uncertaintyOf(v: string): number {
  const m = /^-?\d+(?:\.(\d+))?\((\d+)\)$/.exec(v.replace(/[\s\u2009\u202f]/g, '')); return m ? Number(m[2]) / 10 ** (m[1] ?? '').length : 0;
}

/** A CAS Registry Number with a valid check digit (the weighted sum of the other digits, modulo 10). */
export function casValid(cas: string): boolean {
  const m = /^(\d{2,7})-(\d{2})-(\d)$/.exec(cas); if (!m) return false;
  const d = (m[1] + m[2]).split('').reverse().map(Number);
  return d.reduce((s, x, i) => s + x * (i + 1), 0) % 10 === Number(m[3]);
}

/** Range of a value whose parts carry ± tolerances: returns [low, high]. f must be monotonic in each part. */
export function toleranceRange(f: (...xs: number[]) => number, values: number[], tolsPct: number[]): [number, number] {
  let lo = Infinity, hi = -Infinity;
  const n = values.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const xs = values.map((v, i) => v * (1 + ((mask >> i) & 1 ? 1 : -1) * (tolsPct[i] ?? 0) / 100));
    const y = f(...xs); if (Number.isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  }
  return [lo, hi];
}
