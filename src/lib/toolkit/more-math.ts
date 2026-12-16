// Mathematics: an expression parser with symbolic differentiation, numeric integration and root finding,
// linear systems, polynomial roots, complex arithmetic and exact trigonometric values.
import { ToolError } from './define';

// ── Expressions ──
export type Ast = { t: 'num'; v: number } | { t: 'var'; n: string } | { t: 'neg'; a: Ast } | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Ast; b: Ast } | { t: 'fn'; n: string; a: Ast };
export const FUNCS = ['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'exp', 'ln', 'log', 'sqrt', 'abs'] as const;
const CONST: Record<string, number> = { pi: Math.PI, e: Math.E };
type Tok = { k: 'n' | 'i' | 'o' | '(' | ')'; s: string };
function lex(src: string): Tok[] {
  const out: Tok[] = [];
  const s = src.replace(/π/g, 'pi').replace(/×|·/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\*\*/g, '^');
  for (let i = 0; i < s.length;) {
    if (/\s/.test(s[i])) { i++; continue; } // spaces only separate names and numbers
    const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
    if (m) { out.push({ k: 'n', s: m[0] }); i += m[0].length; continue; }
    const id = /^[A-Za-z_][A-Za-z_0-9]*/.exec(s.slice(i));
    if (id) { out.push({ k: 'i', s: id[0].toLowerCase() }); i += id[0].length; continue; }
    const c = s[i];
    if ('+-*/^'.includes(c)) out.push({ k: 'o', s: c });
    else if (c === '(') out.push({ k: '(', s: c });
    else if (c === ')') out.push({ k: ')', s: c });
    else throw new ToolError(`Unexpected character “${c}” in the expression.`);
    i++;
  }
  // implicit multiplication: 2x, 2(x+1), x(x+1), )(, x sin(x)
  const res: Tok[] = [];
  out.forEach((t, k) => {
    const p = out[k - 1];
    if (p && (p.k === 'n' || p.k === ')' || (p.k === 'i' && !(FUNCS as readonly string[]).includes(p.s))) && (t.k === 'n' || t.k === 'i' || t.k === '(')) res.push({ k: 'o', s: '*' });
    res.push(t);
  });
  return res;
}
export function parse(src: string, variable = 'x'): Ast {
  const toks = lex(src);
  if (!toks.length) throw new ToolError('Enter an expression, for example x^2 * sin(x).');
  let i = 0;
  const peek = () => toks[i];
  const expect = (k: Tok['k']) => { if (peek()?.k !== k) throw new ToolError(k === ')' ? 'A bracket is not closed.' : 'The expression ends too early.'); return toks[i++]; };
  const primary = (): Ast => {
    const t = peek();
    if (!t) throw new ToolError('The expression ends too early.');
    if (t.k === 'n') { i++; return { t: 'num', v: Number(t.s) }; }
    if (t.k === '(') { i++; const a = add(); expect(')'); return a; }
    if (t.k === 'i') {
      i++;
      if ((FUNCS as readonly string[]).includes(t.s)) {
        if (peek()?.k === '(') { i++; const a = add(); expect(')'); return { t: 'fn', n: t.s, a }; }
        // sin x ^ 2 means sin(x^2)? keep it simple and strict
        throw new ToolError(`Write ${t.s} with brackets, for example ${t.s}(x).`);
      }
      if (t.s in CONST) return { t: 'num', v: CONST[t.s] };
      return { t: 'var', n: t.s };
    }
    throw new ToolError(`Unexpected “${t.s}”.`);
  };
  const power = (): Ast => { const a = primary(); if (peek()?.s === '^') { i++; const b = unary(); return { t: 'bin', op: '^', a, b }; } return a; };
  const unary = (): Ast => { if (peek()?.k === 'o' && (peek().s === '-' || peek().s === '+')) { const neg = toks[i++].s === '-'; const a = unary(); return neg ? { t: 'neg', a } : a; } return power(); };
  const mul = (): Ast => { let a = unary(); while (peek()?.k === 'o' && (peek().s === '*' || peek().s === '/')) { const op = toks[i++].s as '*' | '/'; a = { t: 'bin', op, a, b: unary() }; } return a; };
  const add = (): Ast => { let a = mul(); while (peek()?.k === 'o' && (peek().s === '+' || peek().s === '-')) { const op = toks[i++].s as '+' | '-'; a = { t: 'bin', op, a, b: mul() }; } return a; };
  const ast = add();
  if (i < toks.length) throw new ToolError(`Unexpected “${toks[i].s}”. Check the brackets and operators.`);
  const unknown = vars(ast).filter((v) => v !== variable);
  if (unknown.length) throw new ToolError(`Unknown name “${unknown[0]}”. Use ${variable} as the variable (constants: pi, e).`);
  return ast;
}
const vars = (a: Ast): string[] => (a.t === 'var' ? [a.n] : a.t === 'num' ? [] : a.t === 'neg' || a.t === 'fn' ? vars(a.a) : [...new Set([...vars(a.a), ...vars(a.b)])]);
export const hasVar = (a: Ast, v = 'x'): boolean => vars(a).includes(v);
const FN: Record<string, (x: number) => number> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x), asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs };
export function evaluate(a: Ast, x: number): number {
  switch (a.t) {
    case 'num': return a.v;
    case 'var': return x;
    case 'neg': return -evaluate(a.a, x);
    case 'fn': return FN[a.n](evaluate(a.a, x));
    case 'bin': { const l = evaluate(a.a, x), r = evaluate(a.b, x); return a.op === '+' ? l + r : a.op === '-' ? l - r : a.op === '*' ? l * r : a.op === '/' ? l / r : l ** r; }
  }
}
const N = (v: number): Ast => ({ t: 'num', v });
const isN = (a: Ast, v?: number): a is { t: 'num'; v: number } => a.t === 'num' && (v === undefined || a.v === v);
export function simplify(a: Ast): Ast {
  switch (a.t) {
    case 'num': case 'var': return a;
    case 'neg': { const s = simplify(a.a); return isN(s) ? N(-s.v) : s.t === 'neg' ? s.a : { t: 'neg', a: s }; }
    case 'fn': { const s = simplify(a.a); return isN(s) && Number.isFinite(FN[a.n](s.v)) && Number.isInteger(FN[a.n](s.v) * 1e9) ? N(FN[a.n](s.v)) : { t: 'fn', n: a.n, a: s }; }
    case 'bin': {
      const l = simplify(a.a), r = simplify(a.b);
      if (isN(l) && isN(r)) { const v = evaluate({ t: 'bin', op: a.op, a: l, b: r }, 0); if (Number.isFinite(v) && Math.abs(v * 1e9 - Math.round(v * 1e9)) < 1e-3) return N(v); }
      switch (a.op) {
        case '+': return isN(l, 0) ? r : isN(r, 0) ? l : r.t === 'neg' ? simplify({ t: 'bin', op: '-', a: l, b: r.a }) : { t: 'bin', op: '+', a: l, b: r };
        case '-': return isN(r, 0) ? l : isN(l, 0) ? simplify({ t: 'neg', a: r }) : { t: 'bin', op: '-', a: l, b: r };
        case '*': return isN(l, 0) || isN(r, 0) ? N(0) : isN(l, 1) ? r : isN(r, 1) ? l : isN(l, -1) ? simplify({ t: 'neg', a: r }) : isN(r, -1) ? simplify({ t: 'neg', a: l }) : l.t === 'neg' ? simplify({ t: 'neg', a: { t: 'bin', op: '*', a: l.a, b: r } }) : r.t === 'neg' ? simplify({ t: 'neg', a: { t: 'bin', op: '*', a: l, b: r.a } }) : { t: 'bin', op: '*', a: l, b: r };
        case '/': return isN(l, 0) ? N(0) : isN(r, 1) ? l : { t: 'bin', op: '/', a: l, b: r };
        case '^': return isN(r, 0) ? N(1) : isN(r, 1) ? l : isN(l, 1) ? N(1) : { t: 'bin', op: '^', a: l, b: r };
      }
    }
  }
}
export function derive(a: Ast, v = 'x'): Ast {
  const d = (n: Ast): Ast => derive(n, v);
  const B = (op: '+' | '-' | '*' | '/' | '^', x: Ast, y: Ast): Ast => ({ t: 'bin', op, a: x, b: y });
  const F = (n: string, x: Ast): Ast => ({ t: 'fn', n, a: x });
  switch (a.t) {
    case 'num': return N(0);
    case 'var': return N(a.n === v ? 1 : 0);
    case 'neg': return { t: 'neg', a: d(a.a) };
    case 'bin': {
      const { a: l, b: r } = a;
      if (a.op === '+' || a.op === '-') return B(a.op, d(l), d(r));
      if (a.op === '*') return B('+', B('*', d(l), r), B('*', l, d(r)));
      if (a.op === '/') return B('/', B('-', B('*', d(l), r), B('*', l, d(r))), B('^', r, N(2)));
      if (!hasVar(r, v)) return B('*', B('*', r, B('^', l, B('-', r, N(1)))), d(l));
      if (!hasVar(l, v)) return B('*', B('*', a, F('ln', l)), d(r));
      return B('*', a, B('+', B('*', d(r), F('ln', l)), B('/', B('*', r, d(l)), l)));
    }
    case 'fn': {
      const u = a.a, du = d(u), B2 = B;
      const outer: Record<string, Ast> = {
        sin: F('cos', u), cos: { t: 'neg', a: F('sin', u) }, tan: B2('^', F('sec', u), N(2)), sec: B2('*', F('sec', u), F('tan', u)), csc: { t: 'neg', a: B2('*', F('csc', u), F('cot', u)) }, cot: { t: 'neg', a: B2('^', F('csc', u), N(2)) },
        asin: B2('/', N(1), F('sqrt', B2('-', N(1), B2('^', u, N(2))))), acos: { t: 'neg', a: B2('/', N(1), F('sqrt', B2('-', N(1), B2('^', u, N(2))))) }, atan: B2('/', N(1), B2('+', N(1), B2('^', u, N(2)))),
        sinh: F('cosh', u), cosh: F('sinh', u), tanh: B2('-', N(1), B2('^', F('tanh', u), N(2))), exp: a, ln: B2('/', N(1), u), log: B2('/', N(1), B2('*', u, N(Math.LN10))), sqrt: B2('/', N(1), B2('*', N(2), a)), abs: B2('/', u, a),
      };
      return B('*', outer[a.n], du);
    }
  }
}
const prec = (a: Ast): number => (a.t === 'bin' ? ({ '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 } as const)[a.op] : a.t === 'neg' ? 3 : 5);
const num = (v: number) => (Number.isInteger(v) ? String(v) : String(+v.toPrecision(10)));
export function show(a: Ast): string {
  switch (a.t) {
    case 'num': return a.v === Math.PI ? 'π' : a.v === Math.E ? 'e' : num(a.v);
    case 'var': return a.n;
    case 'fn': return `${a.n}(${show(a.a)})`;
    case 'neg': return `-${prec(a.a) < 3 ? `(${show(a.a)})` : show(a.a)}`;
    case 'bin': {
      const p = prec(a), L = prec(a.a) < p || (a.op === '^' && prec(a.a) <= p) ? `(${show(a.a)})` : show(a.a);
      const rp = prec(a.b), R = rp < p || (rp === p && a.op !== '^' && (a.op === '-' || a.op === '/')) || (a.op === '^' && a.b.t === 'neg') ? `(${show(a.b)})` : show(a.b);
      return a.op === '*' && a.a.t === 'num' && (a.b.t === 'var' || a.b.t === 'fn' || (a.b.t === 'bin' && a.b.op === '^' && a.b.a.t === 'var')) ? `${L}${R}` : `${L} ${a.op === '^' ? '^' : a.op} ${R}`.replace(/ \^ /, '^');
    }
  }
}
export function differentiate(src: string, order: number): string[] {
  let a = parse(src);
  const out: string[] = [];
  for (let k = 0; k < order; k++) { a = simplify(simplify(derive(a))); out.push(show(a)); }
  return out;
}
/** Adaptive Simpson integration of f over [lo, hi], with an estimate of the error. */
export function integrate(f: (x: number) => number, lo: number, hi: number, tol = 1e-10): { value: number; error: number } {
  if (lo === hi) return { value: 0, error: 0 };
  const sign = lo > hi ? -1 : 1;
  if (lo > hi) [lo, hi] = [hi, lo];
  let err = 0, evals = 0;
  const g = (x: number) => { evals++; const v = f(x); if (!Number.isFinite(v)) throw new ToolError(`The function is not defined at x = ${+x.toPrecision(8)}, so the integral cannot be computed there.`); return v; };
  const simpson = (a: number, fa: number, b: number, fb: number, m: number, fm: number) => ((b - a) / 6) * (fa + 4 * fm + fb);
  const rec = (a: number, fa: number, b: number, fb: number, m: number, fm: number, whole: number, t: number, depth: number): number => {
    const lm = (a + m) / 2, rm = (m + b) / 2, flm = g(lm), frm = g(rm), l = simpson(a, fa, m, fm, lm, flm), r = simpson(m, fm, b, fb, rm, frm), delta = l + r - whole;
    if (depth <= 0 || Math.abs(delta) <= 15 * t) { err += Math.abs(delta) / 15; return l + r + delta / 15; }
    return rec(a, fa, m, fm, lm, flm, l, t / 2, depth - 1) + rec(m, fm, b, fb, rm, frm, r, t / 2, depth - 1);
  };
  // split into pieces first so narrow features are not missed
  const pieces = 16, h = (hi - lo) / pieces;
  let total = 0;
  for (let k = 0; k < pieces; k++) { const a = lo + k * h, b = a + h, m = (a + b) / 2, fa = g(a), fb = g(b), fm = g(m); total += rec(a, fa, b, fb, m, fm, simpson(a, fa, b, fb, m, fm), tol / pieces, 40); }
  return { value: sign * total, error: err };
}
/** Real roots of f in [lo, hi]: sign changes refined by bisection, plus roots where the curve only touches zero. */
export function findRoots(f: (x: number) => number, lo: number, hi: number): number[] {
  if (!(hi > lo)) throw new ToolError('The end of the range must be larger than the start.');
  const n = 4000, xs = Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n), ys = xs.map(f), roots: number[] = [];
  const add = (r: number) => { if (!roots.some((q) => Math.abs(q - r) < 1e-7 * Math.max(1, Math.abs(r)))) roots.push(r); };
  for (let i = 0; i < n; i++) {
    const a = xs[i], b = xs[i + 1], fa = ys[i], fb = ys[i + 1];
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue;
    if (fa === 0) { add(a); continue; }
    if (fa * fb < 0) {
      let l = a, r = b, fl = fa;
      for (let k = 0; k < 200 && r - l > 1e-15 * Math.max(1, Math.abs(l)); k++) { const m = (l + r) / 2, fm = f(m); if (fm === 0) { l = r = m; break; } if (fl * fm < 0) r = m; else { l = m; fl = fm; } }
      const x = (l + r) / 2;
      // a jump (like tan or 1/x) changes sign without being a root
      if (Math.abs(f(x)) < 1e-6 * Math.max(1, Math.abs(fa), Math.abs(fb))) add(x);
    }
  }
  if (Number.isFinite(ys[n]) && ys[n] === 0) add(xs[n]);
  for (let i = 1; i < n; i++) {
    // a root where the curve touches zero: |f| has a local minimum that is tiny
    const y0 = Math.abs(ys[i - 1]), y1 = Math.abs(ys[i]), y2 = Math.abs(ys[i + 1]);
    if (Number.isFinite(y0 + y1 + y2) && y1 <= y0 && y1 <= y2 && ys[i - 1] * ys[i + 1] >= 0 && y1 < 1e-3) {
      let a = xs[i - 1], b = xs[i + 1];
      for (let k = 0; k < 120; k++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; Math.abs(f(m1)) < Math.abs(f(m2)) ? (b = m2) : (a = m1); }
      const x = (a + b) / 2;
      if (Math.abs(f(x)) < 1e-9) add(x);
    }
  }
  return roots.sort((p, q) => p - q);
}

// ── Linear systems ──
export function toFraction(x: number, maxDen = 10000): string {
  if (!Number.isFinite(x)) return String(x);
  if (Math.abs(x - Math.round(x)) < 1e-9) return String(Math.round(x));
  let [h1, h0, k1, k0, b] = [1, 0, 0, 1, x];
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(b);
    [h1, h0] = [a * h1 + h0, h1];
    [k1, k0] = [a * k1 + k0, k1];
    if (k1 > maxDen) return String(+x.toPrecision(10));
    if (Math.abs(x - h1 / k1) < 1e-10) return `${h1}/${k1}`;
    b = 1 / (b - a);
  }
  return String(+x.toPrecision(10));
}
export function solveLinear(rows: number[][]): { kind: 'unique' | 'none' | 'infinite'; solution: number[]; text: string; rank: number } {
  const m = rows.length;
  if (!m) throw new ToolError('Enter the equations, one per line: coefficients then the constant, for example 2 1 -1 8.');
  const w = rows[0].length;
  if (w < 2 || rows.some((r) => r.length !== w)) throw new ToolError('Every line needs the same number of values: the coefficients followed by the constant on the right.');
  const n = w - 1, a = rows.map((r) => [...r]), scale = Math.max(1, ...a.flat().map(Math.abs)), eps = 1e-10 * scale;
  let r = 0;
  const pivots: number[] = [];
  for (let c = 0; c < n && r < m; c++) {
    let p = r;
    for (let i = r + 1; i < m; i++) if (Math.abs(a[i][c]) > Math.abs(a[p][c])) p = i;
    if (Math.abs(a[p][c]) < eps) continue;
    [a[r], a[p]] = [a[p], a[r]];
    const d = a[r][c];
    a[r] = a[r].map((v) => v / d);
    for (let i = 0; i < m; i++) if (i !== r) { const f = a[i][c]; if (f) a[i] = a[i].map((v, k) => v - f * a[r][k]); }
    pivots.push(c);
    r++;
  }
  for (let i = r; i < m; i++) if (Math.abs(a[i][n]) > eps) return { kind: 'none', solution: [], rank: r, text: 'No solution: the equations contradict each other (for example 0 = 5 appears after elimination).' };
  const names = Array.from({ length: n }, (_, i) => (n <= 3 ? 'xyz'[i] : `x${i + 1}`));
  if (pivots.length < n) {
    const free = names.filter((_, i) => !pivots.includes(i));
    const lines = pivots.map((c, i) => `${names[c]} = ${toFraction(a[i][n])}${free.map((f) => { const v = -a[i][names.indexOf(f)]; return Math.abs(v) < eps ? '' : ` ${v < 0 ? '−' : '+'} ${Math.abs(v) === 1 ? '' : toFraction(Math.abs(v))}${f}`; }).join('')}`);
    return { kind: 'infinite', solution: [], rank: r, text: `Infinitely many solutions. ${free.join(', ')} can be any value (rank ${r} of ${n} unknowns):\n${lines.join('\n')}` };
  }
  const solution = pivots.map((c, i) => a[i][n]);
  return { kind: 'unique', solution, rank: r, text: names.map((nm, i) => `${nm} = ${toFraction(solution[i])}${toFraction(solution[i]).includes('/') || !Number.isInteger(solution[i]) ? `  (${+solution[i].toPrecision(10)})` : ''}`).join('\n') };
}

// ── Complex numbers ──
export interface Cx { re: number; im: number }
const clean = (x: number) => (Math.abs(x) < 1e-12 ? 0 : x);
export const cx = (re: number, im = 0): Cx => ({ re, im });
export const cadd = (a: Cx, b: Cx) => cx(a.re + b.re, a.im + b.im);
export const csub = (a: Cx, b: Cx) => cx(a.re - b.re, a.im - b.im);
export const cmul = (a: Cx, b: Cx) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const cdiv = (a: Cx, b: Cx) => { const d = b.re * b.re + b.im * b.im; if (d === 0) throw new ToolError('Division by zero.'); return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
export const cabs = (a: Cx) => Math.hypot(a.re, a.im);
export const carg = (a: Cx) => Math.atan2(a.im, a.re);
export const cexp = (a: Cx) => cx(Math.exp(a.re) * Math.cos(a.im), Math.exp(a.re) * Math.sin(a.im));
export const cln = (a: Cx) => { if (cabs(a) === 0) throw new ToolError('The logarithm of zero is undefined.'); return cx(Math.log(cabs(a)), carg(a)); };
export const cpow = (a: Cx, b: Cx) => (cabs(a) === 0 ? (cabs(b) === 0 ? cx(1) : cx(0)) : cexp(cmul(b, cln(a))));
export function nthRoots(a: Cx, n: number): Cx[] {
  if (!Number.isInteger(n) || n < 1 || n > 100) throw new ToolError('The root index must be a whole number from 1 to 100.');
  const r = Math.pow(cabs(a), 1 / n), t = carg(a);
  return Array.from({ length: n }, (_, k) => cx(r * Math.cos((t + 2 * Math.PI * k) / n), r * Math.sin((t + 2 * Math.PI * k) / n)));
}
export function parseComplex(s: string): Cx {
  const t = s.replace(/\s+/g, '').replace(/[jJ]/g, 'i').replace(/−/g, '-');
  if (!t) throw new ToolError('Enter a complex number such as 3+4i.');
  const bare = /^\((.*)\)$/.exec(t)?.[1] ?? t, NUM = '(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?';
  const pureIm = new RegExp(`^([+-]?)(${NUM})?i$`).exec(bare);
  if (pureIm) return cx(0, (pureIm[1] === '-' ? -1 : 1) * (pureIm[2] === undefined ? 1 : Number(pureIm[2])));
  const full = new RegExp(`^([+-]?${NUM})([+-])(${NUM})?i$`).exec(bare);
  if (full) return cx(Number(full[1]), (full[2] === '-' ? -1 : 1) * (full[3] === undefined ? 1 : Number(full[3])));
  if (new RegExp(`^[+-]?${NUM}$`).test(bare)) return cx(Number(bare));
  throw new ToolError(`“${s}” is not a complex number. Use forms like 3+4i, -2i, i or 5.`);
}
export function showComplex(a: Cx, d = 6): string {
  const f = (x: number) => String(+clean(x).toFixed(d));
  const re = clean(a.re), im = clean(a.im);
  if (im === 0) return f(re);
  const ims = Math.abs(im) === 1 ? 'i' : `${f(Math.abs(im))}i`;
  return re === 0 ? `${im < 0 ? '-' : ''}${ims}` : `${f(re)} ${im < 0 ? '−' : '+'} ${ims}`;
}
export const polar = (a: Cx) => `${+cabs(a).toFixed(6)} ∠ ${+((carg(a) * 180) / Math.PI).toFixed(6)}°  =  ${+cabs(a).toFixed(6)}·e^(${+carg(a).toFixed(6)}i)`;
/** Roots of a polynomial given from the highest power down, by the Aberth method followed by Newton polishing. */
export function polyRoots(coef: number[]): Cx[] {
  const c = [...coef];
  while (c.length && c[0] === 0) c.shift();
  if (c.length < 2) throw new ToolError('Enter at least two coefficients with a non-zero first one.');
  const n = c.length - 1;
  if (n > 30) throw new ToolError('Polynomials up to degree 30 are supported.');
  const monic = c.map((v) => v / c[0]);
  const P = (z: Cx) => monic.reduce((acc, v) => cadd(cmul(acc, z), cx(v)), cx(0));
  const dP = (z: Cx) => { let acc = cx(0); for (let i = 0; i < n; i++) acc = cadd(cmul(acc, z), cx((n - i) * monic[i])); return acc; };
  const R = 1 + Math.max(...monic.slice(1).map(Math.abs));
  let z = Array.from({ length: n }, (_, k) => cx(R * 0.7 * Math.cos((2 * Math.PI * k) / n + 0.4), R * 0.7 * Math.sin((2 * Math.PI * k) / n + 0.4)));
  for (let it = 0; it < 500; it++) {
    let moved = 0;
    z = z.map((zi, i) => {
      const p = P(zi), d = dP(zi);
      if (cabs(p) === 0) return zi;
      const ratio = cdiv(p, d.re === 0 && d.im === 0 ? cx(1e-12) : d);
      let s = cx(0);
      z.forEach((zj, j) => { if (j !== i) s = cadd(s, cdiv(cx(1), csub(zi, zj).re === 0 && csub(zi, zj).im === 0 ? cx(1e-12) : csub(zi, zj))); });
      const step = cdiv(ratio, csub(cx(1), cmul(ratio, s)));
      moved = Math.max(moved, cabs(step));
      return csub(zi, step);
    });
    if (moved < 1e-15 * R) break;
  }
  return z.map((zi) => { const re = clean(Math.abs(zi.re) < 1e-9 * R ? 0 : zi.re), im = Math.abs(zi.im) < 1e-9 * R ? 0 : zi.im; return cx(re, im); }).sort((a, b) => a.re - b.re || a.im - b.im);
}

// ── Exact trigonometric values ──
const EXACT: Record<number, [string, string, string]> = { 0: ['0', '1', '0'], 15: ['(√6 − √2)/4', '(√6 + √2)/4', '2 − √3'], 30: ['1/2', '√3/2', '√3/3'], 45: ['√2/2', '√2/2', '1'], 60: ['√3/2', '1/2', '√3'], 75: ['(√6 + √2)/4', '(√6 − √2)/4', '2 + √3'], 90: ['1', '0', 'undefined'] };
export interface Trig { deg: number; quadrant: string; reference: number; sin: string; cos: string; tan: string; exact: boolean; radians: string }
export function unitCircle(degrees: number): Trig {
  if (!Number.isFinite(degrees)) throw new ToolError('Enter an angle.');
  const d = ((degrees % 360) + 360) % 360, q = d === 0 || d === 90 || d === 180 || d === 270 ? 'on an axis' : d < 90 ? 'I' : d < 180 ? 'II' : d < 270 ? 'III' : 'IV';
  const ref = d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
  const rad = (d * Math.PI) / 180, fmtN = (v: number) => String(+clean(v).toFixed(6));
  const radians = (() => { const g = (a: number, b: number): number => (b ? g(b, a % b) : a); const n = Math.round(d), k = g(n, 180) || 1; return Number.isInteger(d) ? (n === 0 ? '0' : `${n / k === 1 ? '' : n / k}π${180 / k === 1 ? '' : '/' + 180 / k}`) : `${fmtN(rad)} rad`; })();
  if (Number.isInteger(d) && ref in EXACT) {
    const [s, c, t] = EXACT[ref], sS = d > 180 ? -1 : 1, cS = d > 90 && d < 270 ? -1 : 1;
    const sg = (v: string, k: number) => (k < 0 && v !== '0' ? (v.includes(' ') && !v.startsWith('(') ? `-(${v})` : v.startsWith('(') ? `-${v}` : `-${v}`) : v);
    const tan = d === 90 || d === 270 ? 'undefined' : sg(t, sS * cS);
    return { deg: d, quadrant: q, reference: ref, sin: sg(s, sS), cos: sg(c, cS), tan, exact: true, radians };
  }
  return { deg: d, quadrant: q, reference: +ref.toFixed(10), sin: fmtN(Math.sin(rad)), cos: fmtN(Math.cos(rad)), tan: Math.abs(Math.cos(rad)) < 1e-12 ? 'undefined' : fmtN(Math.tan(rad)), exact: false, radians };
}

// ── Function plotting ──
export function niceStep(range: number, target = 8): number {
  const raw = range / target, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
export const ticks = (lo: number, hi: number, step: number) => { const out: number[] = []; for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + step * 1e-9; t += step) out.push(+t.toFixed(12)); return out; };
export interface PlotOpts { xmin: number; xmax: number; ymin?: number; ymax?: number; width?: number; height?: number; samples?: number }
export interface PlotResult { svg: string; xmin: number; xmax: number; ymin: number; ymax: number; pieces: number[] }
const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2'];
/** Draws y = f(x) for each expression. Lines break at gaps and asymptotes instead of joining across them. */
export function plot(exprs: string[], o: PlotOpts): PlotResult {
  if (!exprs.length) throw new ToolError('Enter at least one function of x, for example sin(x).');
  if (exprs.length > COLORS.length) throw new ToolError(`Plot up to ${COLORS.length} functions at once.`);
  if (!(o.xmax > o.xmin)) throw new ToolError('x max must be larger than x min.');
  const W = o.width ?? 720, H = o.height ?? 480, n = o.samples ?? 1200, fs = exprs.map((e) => { const a = parse(e); return (x: number) => evaluate(a, x); });
  const xs = Array.from({ length: n + 1 }, (_, i) => o.xmin + ((o.xmax - o.xmin) * i) / n), ys = fs.map((f) => xs.map(f));
  let ymin = o.ymin, ymax = o.ymax;
  if (ymin === undefined || ymax === undefined || !(ymax > ymin)) {
    const all = ys.flat().filter(Number.isFinite).sort((a, b) => a - b);
    if (!all.length) throw new ToolError('The function has no real values in this range.');
    const lo = all[Math.floor(all.length * 0.02)], hi = all[Math.ceil(all.length * 0.98) - 1], pad = (hi - lo || 1) * 0.08;
    ymin = lo - pad; ymax = hi + pad;
  }
  const L = 48, R = 14, T = 14, B = 30, X = (x: number) => L + ((x - o.xmin) / (o.xmax - o.xmin)) * (W - L - R), Y = (y: number) => T + (1 - (y - ymin!) / (ymax! - ymin!)) * (H - T - B);
  const xt = ticks(o.xmin, o.xmax, niceStep(o.xmax - o.xmin)), yt = ticks(ymin, ymax, niceStep(ymax - ymin)), f = (v: number) => String(+v.toPrecision(6));
  const parts: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="system-ui,sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="#fff"/><clipPath id="c"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath>`];
  for (const t of xt) parts.push(`<line x1="${X(t)}" y1="${T}" x2="${X(t)}" y2="${H - B}" stroke="${t === 0 ? '#555' : '#e5e5e5'}"/><text x="${X(t)}" y="${H - B + 14}" text-anchor="middle" fill="#555">${f(t)}</text>`);
  for (const t of yt) parts.push(`<line x1="${L}" y1="${Y(t)}" x2="${W - R}" y2="${Y(t)}" stroke="${t === 0 ? '#555' : '#e5e5e5'}"/><text x="${L - 5}" y="${Y(t) + 4}" text-anchor="end" fill="#555">${f(t)}</text>`);
  parts.push(`<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="#999"/>`);
  const span = ymax - ymin, pieces: number[] = [];
  ys.forEach((col, k) => {
    let d = '', pen = false, count = 0;
    for (let i = 0; i <= n; i++) {
      const y = col[i], ok = Number.isFinite(y) && Math.abs(y - (ymin! + ymax!) / 2) < span * 20, jump = pen && i > 0 && Number.isFinite(col[i - 1]) && Math.abs(y - col[i - 1]) > span * 0.9 && Math.sign(y) !== Math.sign(col[i - 1]);
      if (!ok || jump) { pen = false; if (!ok) continue; }
      d += `${pen ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(y).toFixed(1)}`; if (!pen) count++; pen = true;
    }
    pieces.push(count);
    parts.push(`<path d="${d}" fill="none" stroke="${COLORS[k]}" stroke-width="2" clip-path="url(#c)"/>`);
  });
  exprs.forEach((e, k) => parts.push(`<text x="${L + 8}" y="${T + 16 + k * 14}" fill="${COLORS[k]}">y = ${e.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`));
  parts.push('</svg>');
  return { svg: parts.join(''), xmin: o.xmin, xmax: o.xmax, ymin, ymax, pieces };
}
