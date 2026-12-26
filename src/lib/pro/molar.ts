// Atomic and molar masses with uncertainty, for Professional mode in chemistryFlow.
// Standard atomic weights and their uncertainties are IUPAC/CIAAW values (from the app's element data). Following the IUPAC
// Technical Report on interpreting them (Possolo et al., Pure Appl. Chem. 2018), a value A(U) and an interval [a, b] are
// both read as a uniform distribution: A ± U, or the midpoint ± half the width. The standard uncertainty is half-width ÷ √3,
// and a molar mass M = Σ nᵢ Aᵢ combines them in quadrature (GUM, uncorrelated elements): u(M) = √Σ (nᵢ u(Aᵢ))².
import W from './atomic-weights.json';

type Entry = { v?: string; U?: string; i?: [string, string]; n?: number };
const TABLE = W as Record<string, Entry>;
const decimals = (s: string) => (s.split('.')[1] ?? '').length;

export interface Weight { value: number; half: number; u: number; kind: 'value' | 'interval' | 'mass-number' }
export function atomicWeight(sym: string): Weight | undefined {
  const e = TABLE[sym]; if (!e) return undefined;
  if (e.i) { const a = Number(e.i[0]), b = Number(e.i[1]), half = (b - a) / 2; return { value: (a + b) / 2, half, u: half / Math.sqrt(3), kind: 'interval' }; }
  if (e.n !== undefined) return { value: e.n, half: 0, u: 0, kind: 'mass-number' };
  const half = Number(e.U ?? 0) / 10 ** decimals(e.v ?? ''); return { value: Number(e.v), half, u: half / Math.sqrt(3), kind: 'value' };
}

/** M ± u(M) for a set of atoms; elements without a standard atomic weight (a mass number only) are listed in `noStandard`. */
export function molarMassU(atoms: Iterable<[string, number]>): { M: number; u: number; noStandard: string[] } {
  let M = 0, v = 0; const noStandard: string[] = [];
  for (const [sym, n] of atoms) { const w = atomicWeight(sym); if (!w) throw new Error(`Unknown element ${sym}`); if (w.kind === 'mass-number') noStandard.push(sym); M += n * w.value; v += (n * w.u) ** 2; }
  return { M, u: Math.sqrt(v), noStandard };
}

/** "58.4425 ± 0.0034": the uncertainty to two significant figures and the value to the same decimal place (GUM 7.2.6). */
export function withU(x: number, u: number): string {
  if (!(u > 0)) return String(x);
  const d = Math.max(0, 1 - Math.floor(Math.log10(u)));
  return `${x.toFixed(d)} ± ${u.toFixed(d)}`;
}
