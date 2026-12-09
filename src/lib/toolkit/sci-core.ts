// Scientific calculator engine: expressions with functions, constants, implicit multiplication, percent and angle modes.
export type Angle = 'deg' | 'rad' | 'grad';
export class CalcError extends Error {}
const fail = (m: string): never => { throw new CalcError(m); };

const toRad = (x: number, a: Angle) => (a === 'deg' ? (x * Math.PI) / 180 : a === 'grad' ? (x * Math.PI) / 200 : x);
const fromRad = (x: number, a: Angle) => (a === 'deg' ? (x * 180) / Math.PI : a === 'grad' ? (x * 200) / Math.PI : x);
const snap = (v: number) => (Math.abs(v) < 1e-14 ? 0 : v);
export function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) { if (n > -1 && n <= 170.5 && !Number.isInteger(n)) return gamma(n + 1); return fail('Factorial needs a whole number ≥ 0.'); } if (n > 170) return fail('Factorial is too large (max 170).');
  let f = 1; for (let k = 2; k <= n; k++) f *= k; return f;
}
function gamma(z: number): number { // Lanczos approximation
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z)); z -= 1; let x = c[0]; for (let i = 1; i < g + 2; i++) x += c[i] / (z + i); const t = z + g + 0.5; return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}
const gcd = (a: number, b: number): number => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) [a, b] = [b, a % b]; return a; };
const nCr = (n: number, r: number) => { if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) return fail('nCr needs whole numbers with 0 ≤ r ≤ n.'); r = Math.min(r, n - r); let v = 1; for (let i = 1; i <= r; i++) v = (v * (n - r + i)) / i; return Math.round(v); };
const nPr = (n: number, r: number) => { if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) return fail('nPr needs whole numbers with 0 ≤ r ≤ n.'); let v = 1; for (let i = 0; i < r; i++) v *= n - i; return v; };

function fns(a: Angle): Record<string, (...x: number[]) => number> {
  const tri = (f: (x: number) => number) => (x: number) => snap(f(toRad(x, a)));
  return {
    sin: tri(Math.sin), cos: tri(Math.cos), tan: x => { const r = toRad(x, a); if (Math.abs(Math.cos(r)) < 1e-14) return fail('tan is undefined at this angle.'); return snap(Math.tan(r)); },
    asin: x => (Math.abs(x) > 1 ? fail('asin needs a value from −1 to 1.') : fromRad(Math.asin(x), a)), acos: x => (Math.abs(x) > 1 ? fail('acos needs a value from −1 to 1.') : fromRad(Math.acos(x), a)), atan: x => fromRad(Math.atan(x), a), atan2: (y, x) => fromRad(Math.atan2(y, x), a),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: x => (x < 1 ? fail('acosh needs a value ≥ 1.') : Math.acosh(x)), atanh: x => (Math.abs(x) >= 1 ? fail('atanh needs a value between −1 and 1.') : Math.atanh(x)),
    sec: x => 1 / Math.cos(toRad(x, a)), csc: x => 1 / Math.sin(toRad(x, a)), cot: x => 1 / Math.tan(toRad(x, a)),
    sqrt: x => (x < 0 ? fail('Square root of a negative number is not real.') : Math.sqrt(x)), cbrt: Math.cbrt, root: (n, x) => (x < 0 && n % 2 === 0 ? fail('Even root of a negative number is not real.') : x < 0 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)),
    ln: x => (x <= 0 ? fail('ln needs a positive number.') : Math.log(x)), log: (x, b) => (x <= 0 ? fail('log needs a positive number.') : b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)), log10: x => (x <= 0 ? fail('log needs a positive number.') : Math.log10(x)), log2: x => (x <= 0 ? fail('log needs a positive number.') : Math.log2(x)), exp: Math.exp,
    abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, trunc: Math.trunc, sign: Math.sign, frac: x => x - Math.trunc(x),
    fact: factorial, gamma: x => gamma(x), ncr: nCr, npr: nPr, gcd: (x, y) => gcd(x, y), lcm: (x, y) => (x && y ? Math.abs(Math.round(x) * Math.round(y)) / gcd(x, y) : 0), mod: (x, y) => (y === 0 ? fail('Division by zero.') : ((x % y) + y) % y),
    min: (...v) => Math.min(...v), max: (...v) => Math.max(...v), pow: Math.pow, hypot: (...v) => Math.hypot(...v), rand: () => Math.random(), deg: x => (x * 180) / Math.PI, rad: x => (x * Math.PI) / 180,
    sum: (...v) => v.reduce((p, c) => p + c, 0), avg: (...v) => v.reduce((p, c) => p + c, 0) / v.length,
  };
}
export const FUNCTION_NAMES = Object.keys(fns('rad'));

interface Tok { t: 'num' | 'id' | 'op'; v: string }
function tokenize(src: string): Tok[] {
  const s = src.replace(/×|·|⋅/g, '*').replace(/÷/g, '/').replace(/−|–/g, '-').replace(/π/g, ' pi ').replace(/φ/g, ' phi ').replace(/τ/g, ' tau ').replace(/√/g, ' sqrt ').replace(/∛/g, ' cbrt ').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁻¹/g, '^-1').replace(/,(?=\d{3}(\D|$))/g, ',');
  const out: Tok[] = []; const re = /\s*(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z_0-9]*|\*\*|[-+*/^%!(),=])/y; let m: RegExpExecArray | null, pos = 0; re.lastIndex = 0;
  while (pos < s.length) { if (/^\s*$/.test(s.slice(pos))) break; re.lastIndex = pos; m = re.exec(s); if (!m) return fail(`Unexpected "${s.slice(pos).trim()[0]}".`); pos = re.lastIndex; const v = m[1]; out.push({ t: /^[\d.]/.test(v) ? 'num' : /^[A-Za-z_]/.test(v) ? 'id' : 'op', v }); }
  return out;
}
export interface EvalOpts { angle?: Angle; vars?: Record<string, number> }
export function evaluate(src: string, o: EvalOpts = {}): number {
  const angle = o.angle ?? 'rad', toks = tokenize(src), F = fns(angle); let i = 0;
  const C: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2, ...o.vars };
  const peek = () => toks[i], is = (v: string) => toks[i]?.t === 'op' && toks[i].v === v, startsAtom = () => { const t = toks[i]; return !!t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && t.v === '(')); };
  type R = { v: number; pct?: boolean };
  function expr(): number { let { v } = term(); for (;;) { if (is('+') || is('-')) { const op = toks[i++].v, r = term(); const rv = r.pct ? v * r.v : r.v; v = op === '+' ? v + rv : v - rv; } else break; } return v; }
  function term(): R { let l = unary(); for (;;) { if (is('*') || is('/')) { const op = toks[i++].v, r = unary(); if (op === '/' && r.v === 0) return fail('Division by zero.'); l = { v: op === '*' ? l.v * r.v : l.v / r.v }; } else if (startsAtom() && !(peek().t === 'id' && peek().v.toLowerCase() === 'mod' && false)) { if (peek().t === 'id' && peek().v.toLowerCase() === 'mod') { i++; const r = unary(); if (r.v === 0) return fail('Division by zero.'); l = { v: ((l.v % r.v) + r.v) % r.v }; } else { const r = unary(); l = { v: l.v * r.v }; } } else break; } return l; }
  function unary(): R { if (is('-')) { i++; const r = unary(); return { v: -r.v, pct: r.pct }; } if (is('+')) { i++; return unary(); } return power(); }
  function power(): R { const b = postfix(); if (is('^') || is('**')) { i++; const e = unary(); const r = Math.pow(b.v, e.v); if (Number.isNaN(r)) return fail('That power is not a real number.'); return { v: r }; } return b; }
  function postfix(): R { let v = atom(), pct = false; for (;;) { if (is('!')) { i++; v = factorial(v); pct = false; } else if (is('%')) { i++; v = v / 100; pct = true; } else break; } return { v, pct }; }
  function args(): number[] { const a: number[] = []; if (!is(')')) { do a.push(expr()); while (is(',') && ++i); } if (!is(')')) return fail('Missing closing parenthesis.'); i++; return a; }
  function atom(): number {
    const t = toks[i++]; if (!t) return fail('The expression ended unexpectedly.');
    if (t.t === 'num') return Number(t.v);
    if (t.t === 'op') { if (t.v === '(') { const v = expr(); if (!is(')')) return fail('Missing closing parenthesis.'); i++; return v; } return fail(`Unexpected "${t.v}".`); }
    const k = t.v.toLowerCase();
    if (k in F) { if (is('(')) { i++; const a = args(); const f = F[k]; if (!a.length && k !== 'rand') return fail(`${t.v} needs a value.`); const r = f(...a); if (!Number.isFinite(r)) return fail(`${t.v} is not defined for that value.`); return r; } if (startsAtom() || is('-')) { const a = unary().v; const r = F[k](a); if (!Number.isFinite(r)) return fail(`${t.v} is not defined for that value.`); return r; } return fail(`${t.v} needs a value.`); }
    if (k in C) return C[k]; if (t.v in C) return C[t.v];
    return fail(`Unknown name “${t.v}”.`);
  }
  if (!toks.length) return fail('Enter an expression.');
  const v = expr(); if (i < toks.length) return fail(`Unexpected “${toks[i].v}”.`);
  if (Number.isNaN(v)) return fail('Not a number.'); if (!Number.isFinite(v)) return fail('The result is too large.');
  return v;
}

export type NumFormat = 'auto' | 'fix' | 'sci' | 'eng';
export function formatNumber(v: number, fmt: NumFormat = 'auto', digits = 10): string {
  if (!Number.isFinite(v)) return 'Error'; if (v === 0) return fmt === 'fix' ? (0).toFixed(digits) : '0';
  const clean = Number(v.toPrecision(12));
  if (fmt === 'fix') return clean.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
  if (fmt === 'sci') return clean.toExponential(Math.min(digits, 14)).replace(/e\+?(-?)/, 'E$1').replace(/(\.\d*?)0+E/, '$1E').replace(/\.E/, 'E');
  if (fmt === 'eng') { const exp = Math.floor(Math.log10(Math.abs(clean)) / 3) * 3, m = clean / 10 ** exp; return `${Number(m.toPrecision(Math.min(digits, 12)))}E${exp}`; }
  const a = Math.abs(clean); if (a >= 1e15 || a < 1e-9) return clean.toExponential(9).replace(/e\+?(-?)/, 'E$1').replace(/(\.\d*?)0+E/, '$1E').replace(/\.E/, 'E');
  return String(clean);
}
