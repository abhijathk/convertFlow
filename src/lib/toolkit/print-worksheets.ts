// Maths worksheets with answer keys: arithmetic (with carry/borrow control), fractions, decimals, rounding, missing numbers,
// order of operations, number patterns and place value. Seeded and exact: all arithmetic is done in integers.
import { ToolError } from './define';
import { pageSize, rng, type Page, type Prim } from './print-core';
import { textWidth } from './print-text';

type R = () => number;
const ri = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
export type Tok = { k: 't'; s: string; bold?: boolean } | { k: 'f'; n: string; d: string } | { k: 'blank'; w: number };
export interface Prob { tokens: Tok[]; answer: string; vertical?: { top: string; bottom: string; op: string } }
const T = (s: string): Tok => ({ k: 't', s });
const BL = (w = 22): Tok => ({ k: 'blank', w });
const fmt = (n: number) => (Math.abs(n) >= 10000 ? n.toLocaleString('en') : String(n));

// ── Arithmetic ──
export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export const hasCarry = (a: number, b: number) => { let c = 0; while (a > 0 || b > 0) { const s = (a % 10) + (b % 10) + c; if (s >= 10) return true; c = 0; a = Math.floor(a / 10); b = Math.floor(b / 10); } return false; };
export const hasBorrow = (a: number, b: number) => { let br = 0; while (a > 0 || b > 0) { const d = (a % 10) - br - (b % 10); if (d < 0) return true; br = 0; a = Math.floor(a / 10); b = Math.floor(b / 10); } return false; };
export type Op = '+' | '-' | '×' | '÷' | 'mix';
export interface ArithOpts { op: Op; min: number; max: number; bmin: number; bmax: number; count: number; seed: number; regroup: 'any' | 'yes' | 'no'; negatives: boolean; remainder: boolean; vertical: boolean; missing?: boolean }
export function arithmetic(o: ArithOpts): Prob[] {
  if (!(o.count >= 1 && o.count <= 100)) throw new ToolError('Make 1–100 problems.');
  if (!(o.min <= o.max) || !(o.bmin <= o.bmax) || o.min < 0 || o.bmin < 0) throw new ToolError('Ranges must run from a smaller to a larger number, and not be negative.');
  if ((o.op === '÷' || o.op === 'mix') && o.bmin < 1) throw new ToolError('Divisors must be at least 1.');
  if (o.op === '+' && o.regroup === 'no' && o.max < 1) throw new ToolError('Use a larger range.');
  const r = rng(o.seed || 1), out: Prob[] = [], ops: Op[] = o.op === 'mix' ? ['+', '-', '×', '÷'] : [o.op];
  const seen = new Set<string>();
  for (let guard = 0; out.length < o.count && guard < 20000; guard++) {
    const op = ops[ops.length === 1 ? 0 : out.length % ops.length];
    let a = ri(r, o.min, o.max), b = ri(r, o.min, o.max), ans: string, show = op as string;
    if (op === '×' || op === '÷') b = ri(r, o.bmin, o.bmax);
    if (op === '+') { if ((o.regroup === 'yes') !== hasCarry(a, b) && o.regroup !== 'any') continue; ans = String(a + b); }
    else if (op === '-') { if (a < b && !o.negatives) [a, b] = [b, a]; if (o.regroup !== 'any' && a >= b && (o.regroup === 'yes') !== hasBorrow(a, b)) continue; ans = String(a - b); }
    else if (op === '×') ans = String(a * b);
    else { const q = ri(r, Math.max(o.min, 1), Math.max(o.max, 1)); let rem = 0; if (o.remainder && b > 1) rem = ri(r, 1, b - 1); a = b * q + rem; show = '÷'; ans = rem ? `${q} r ${rem}` : String(q); }
    const k = `${a}${op}${b}`; if (seen.has(k)) continue; seen.add(k);
    const sa = fmt(a), sb = fmt(b);
    if (o.missing) { const hide = r() < 0.5, val = hide ? a : b; if (op === '÷' && o.remainder) continue; const res = ans; out.push({ tokens: hide ? [BL(14), T(` ${show} ${sb} = ${res}`)] : [T(`${sa} ${show} `), BL(14), T(` = ${res}`)], answer: String(val) }); continue; }
    out.push(o.vertical && op !== '÷' ? { tokens: [], answer: ans, vertical: { top: sa, bottom: sb, op: show } } : { tokens: [T(`${sa} ${show} ${sb} = `), BL()], answer: ans });
  }
  if (out.length < o.count) throw new ToolError('Not enough different problems exist with those settings. Widen the number range or relax the carry option.');
  return out;
}

// ── Fractions ──
export interface Frac { n: number; d: number }
export const simp = (f: Frac): Frac => { const g = gcd(f.n, f.d) || 1; return { n: f.n / g, d: f.d / g }; };
export const fAdd = (a: Frac, b: Frac): Frac => simp({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
export const fSub = (a: Frac, b: Frac): Frac => simp({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
export const fMul = (a: Frac, b: Frac): Frac => simp({ n: a.n * b.n, d: a.d * b.d });
export const fDiv = (a: Frac, b: Frac): Frac => simp({ n: a.n * b.d, d: a.d * b.n });
export const fracText = (f: Frac, mixed: boolean) => { if (f.d === 1) return String(f.n); if (mixed && f.n > f.d) { const w = Math.floor(f.n / f.d), n = f.n % f.d; return n ? `${w} ${n}/${f.d}` : String(w); } return `${f.n}/${f.d}`; };
export function fractions(o: { op: '+' | '-' | '×' | '÷' | 'mix'; maxDen: number; sameDen: boolean; count: number; seed: number; mixed: boolean; proper: boolean }): Prob[] {
  if (!(o.maxDen >= 2 && o.maxDen <= 20)) throw new ToolError('Use a largest denominator from 2 to 20.');
  if (!(o.count >= 1 && o.count <= 60)) throw new ToolError('Make 1–60 problems.');
  const r = rng(o.seed || 1), out: Prob[] = [], ops = o.op === 'mix' ? (['+', '-', '×', '÷'] as const) : ([o.op] as const);
  for (let guard = 0; out.length < o.count && guard < 20000; guard++) {
    const op = ops[out.length % ops.length], d1 = ri(r, 2, o.maxDen), d2 = o.sameDen ? d1 : ri(r, 2, o.maxDen), n1 = ri(r, 1, o.proper ? d1 - 1 : d1 * 2), n2 = ri(r, 1, o.proper ? d2 - 1 : d2 * 2);
    const a = { n: n1, d: d1 }, b = { n: n2, d: d2 };
    if ((op === '-' && n1 * d2 <= n2 * d1)) continue;
    if (!o.sameDen && d1 === d2 && (op === '+' || op === '-') && guard < 200) continue;
    const ans = op === '+' ? fAdd(a, b) : op === '-' ? fSub(a, b) : op === '×' ? fMul(a, b) : fDiv(a, b);
    out.push({ tokens: [{ k: 'f', n: String(n1), d: String(d1) }, T(` ${op} `), { k: 'f', n: String(n2), d: String(d2) }, T(' = '), BL(24)], answer: fracText(ans, o.mixed) });
  }
  return out;
}

// ── Decimals, rounding, missing numbers ──
export function decimals(o: { op: '+' | '-'; places: number; max: number; count: number; seed: number; vertical: boolean }): Prob[] {
  if (!(o.places >= 1 && o.places <= 3) || !(o.max >= 1 && o.max <= 10000)) throw new ToolError('Use 1–3 decimal places and a largest number from 1 to 10,000.');
  const r = rng(o.seed || 1), k = 10 ** o.places, out: Prob[] = [], s = (v: number) => (v / k).toFixed(o.places);
  for (let i = 0; i < o.count; i++) { let a = ri(r, k, o.max * k), b = ri(r, k, o.max * k); if (o.op === '-' && a < b) [a, b] = [b, a]; const ans = o.op === '+' ? a + b : a - b; out.push(o.vertical ? { tokens: [], answer: s(ans), vertical: { top: s(a), bottom: s(b), op: o.op } } : { tokens: [T(`${s(a)} ${o.op} ${s(b)} = `), BL()], answer: s(ans) }); }
  return out;
}
export const roundTo = (n: number, unit: number) => { const q = n / unit, f = Math.floor(q), frac = q - f; return (frac >= 0.5 - 1e-12 ? f + 1 : f) * unit; };
export function rounding(o: { unit: 1 | 10 | 100 | 1000 | 0.1; max: number; count: number; seed: number }): Prob[] {
  const r = rng(o.seed || 1), out: Prob[] = [], name = o.unit === 1 ? 'whole number' : o.unit === 0.1 ? 'tenth' : o.unit === 10 ? 'ten' : o.unit === 100 ? 'hundred' : 'thousand';
  if (!(o.max >= 20)) throw new ToolError('Use a largest number of at least 20.');
  for (let i = 0; i < o.count; i++) { const dec = o.unit < 1 ? 2 : o.unit === 1 ? 1 : 0, n = ri(r, Math.round(o.unit * 12 * 10 ** dec), o.max * 10 ** dec) / 10 ** dec; if (!(n > o.unit)) { i--; continue; } const sh = dec ? n.toFixed(dec) : String(n), ans = roundTo(Math.round(n * 1000) / 1000, o.unit); out.push({ tokens: [T(`${dec ? sh : fmt(n)} to the nearest ${name} = `), BL(20)], answer: o.unit < 1 ? ans.toFixed(1) : String(Math.round(ans)) }); }
  return out;
}

// ── Order of operations ──
type Expr = { v: number; s: string; p: number };
export function orderOfOps(o: { terms: 3 | 4; max: number; count: number; seed: number; brackets: boolean; exponent?: boolean }): Prob[] {
  if (!(o.max >= 3 && o.max <= 30)) throw new ToolError('Use a largest number from 3 to 30.');
  const r = rng(o.seed || 1), out: Prob[] = [];
  for (let guard = 0; out.length < o.count && guard < 20000; guard++) {
    let e: Expr = { v: ri(r, 2, o.max), s: '', p: 9 }; e.s = String(e.v);
    for (let i = 1; i < o.terms; i++) {
      const n = ri(r, 2, o.max), op = ['+', '-', '×', '÷'][ri(r, 0, 3)];
      const prec = op === '+' || op === '-' ? 1 : 2, wrapLeft = o.brackets && e.p < prec && r() < 0.7, left = wrapLeft ? { v: e.v, s: `(${e.s})`, p: 9 } : e;
      // a lower-precedence left side without brackets keeps its own meaning, so the value is built by true precedence below
      const s = `${left.s} ${op} ${n}`;
      let v: number;
      if (op === '+') v = left.v + n; else if (op === '-') v = left.v - n; else if (op === '×') v = left.v * n; else { if (left.v % n) { v = NaN; } else v = left.v / n; }
      if (!Number.isFinite(v)) { i--; if (guard++ > 19000) break; continue; }
      e = { v, s, p: wrapLeft ? prec : Math.min(e.p, prec) };
    }
    // evaluate the printed string with real precedence and keep only integer, positive results that agree
    const real = evalInt(e.s);
    if (real === null || real < 0 || real > 999) continue;
    if (!/[+\-×÷]/.test(e.s.replace(/^\(|\)$/g, '')) ) continue;
    out.push({ tokens: [T(`${e.s} = `), BL(18)], answer: String(real) });
  }
  if (out.length < o.count) throw new ToolError('Could not make enough expressions with those settings.');
  return out;
}
/** Evaluates + − × ÷ with brackets and normal precedence, in exact integers; returns null when a division is not exact. */
export function evalInt(src: string): number | null {
  const t = src.replace(/\s+/g, ''); let i = 0, bad = false;
  const atom = (): number => { if (t[i] === '(') { i++; const v = add(); i++; return v; } let j = i; while (/\d/.test(t[j] ?? '')) j++; const v = Number(t.slice(i, j)); i = j; return v; };
  const mul = (): number => { let v = atom(); while (t[i] === '×' || t[i] === '÷') { const op = t[i++], b = atom(); if (op === '×') v *= b; else { if (b === 0 || v % b) bad = true; v = b ? v / b : 0; } } return v; };
  const add = (): number => { let v = mul(); while (t[i] === '+' || t[i] === '-') { const op = t[i++], b = mul(); v = op === '+' ? v + b : v - b; } return v; };
  const v = add();
  return bad ? null : v;
}
export function missingNumber(o: { op: '+' | '-' | '×' | '÷'; max: number; count: number; seed: number }): Prob[] {
  if (!(o.max >= 5)) throw new ToolError('Use a largest number of at least 5.');
  const r = rng(o.seed || 1), out: Prob[] = [];
  for (let i = 0; i < o.count; i++) {
    let a = ri(r, 1, o.max), b = ri(r, 1, o.max), res: number;
    if (o.op === '+') res = a + b; else if (o.op === '-') { if (a < b) [a, b] = [b, a]; res = a - b; } else if (o.op === '×') { a = ri(r, 2, Math.min(12, o.max)); b = ri(r, 2, Math.min(12, o.max)); res = a * b; } else { b = ri(r, 2, Math.min(12, o.max)); res = ri(r, 2, Math.min(12, o.max)); a = b * res; }
    const hide = ri(r, 0, 2); const parts = [String(a), String(b), String(res)], ans = parts[hide]; parts[hide] = '';
    out.push({ tokens: [hide === 0 ? BL(12) : T(parts[0]), T(` ${o.op} `), hide === 1 ? BL(12) : T(parts[1]), T(' = '), hide === 2 ? BL(12) : T(parts[2])], answer: ans });
  }
  return out;
}
export function patterns(o: { kind: 'add' | 'mul' | 'mixed'; length: number; count: number; seed: number }): Prob[] {
  if (!(o.length >= 4 && o.length <= 8)) throw new ToolError('Use 4–8 numbers per pattern.');
  const r = rng(o.seed || 1), out: Prob[] = [];
  for (let i = 0; i < o.count; i++) {
    const geo = o.kind === 'mul' || (o.kind === 'mixed' && i % 2), start = geo ? ri(r, 1, 5) : ri(r, 1, 30), step = geo ? ri(r, 2, 3) : ri(r, 2, 12) * (r() < 0.3 ? -1 : 1), seq = Array.from({ length: o.length }, (_, k) => (geo ? start * step ** k : start + step * k)), hide = ri(r, 1, o.length - 1);
    out.push({ tokens: [T(seq.map((v, k) => (k === hide ? '____' : String(v))).join(',  ')), T(',  ...')], answer: String(seq[hide]) });
  }
  return out;
}
export function placeValue(o: { kind: 'expanded' | 'digit'; digits: number; count: number; seed: number }): Prob[] {
  if (!(o.digits >= 3 && o.digits <= 7)) throw new ToolError('Use numbers of 3–7 digits.');
  const r = rng(o.seed || 1), out: Prob[] = [], names = ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands', 'hundred thousands', 'millions'];
  for (let i = 0; i < o.count; i++) {
    const n = ri(r, 10 ** (o.digits - 1), 10 ** o.digits - 1), s = String(n);
    if (o.kind === 'expanded') out.push({ tokens: [T(`${fmt(n)} = `), BL(70)], answer: [...s].map((d, k) => (d === '0' ? '' : String(+d * 10 ** (s.length - 1 - k)))).filter(Boolean).join(' + ') });
    else { const k = ri(r, 0, s.length - 1), d = s[k], place = s.length - 1 - k; out.push({ tokens: [T(`In ${fmt(n)}, the digit ${d} is worth `), BL(24)], answer: `${+d * 10 ** place} (${names[place]})` }); }
  }
  return out;
}

// ── Layout ──
const tokW = (t: Tok, size: number) => (t.k === 't' ? textWidth(t.s, size, t.bold) : t.k === 'blank' ? t.w : Math.max(textWidth(t.n, size * 0.8), textWidth(t.d, size * 0.8)) + 2);
export function drawTokens(toks: Tok[], x: number, y: number, size: number): { prims: Prim[]; width: number } {
  const pr: Prim[] = []; let cx = x;
  for (const t of toks) {
    const w = tokW(t, size);
    if (t.k === 't') pr.push({ t: 'text', x: cx, y, s: t.s, size, bold: t.bold });
    else if (t.k === 'blank') pr.push({ t: 'line', x1: cx, y1: y + 0.6, x2: cx + w, y2: y + 0.6, w: 0.3, c: '#000' });
    else { const ly = y - size * 0.3; pr.push({ t: 'text', x: cx + w / 2, y: ly - 0.7, s: t.n, size: size * 0.8, anchor: 'middle' }, { t: 'line', x1: cx + 0.5, y1: ly, x2: cx + w - 0.5, y2: ly, w: 0.35, c: '#000' }, { t: 'text', x: cx + w / 2, y: ly + size * 0.8 * 0.85, s: t.d, size: size * 0.8, anchor: 'middle' }); }
    cx += w;
  }
  return { prims: pr, width: cx - x };
}
export interface SheetOpts { paper: string; landscape: boolean; title: string; cols: number; size: number; color: string; key: boolean; instruction?: string }
export function worksheetPages(probs: Prob[], o: SheetOpts): Page[] {
  if (!probs.length) throw new ToolError('No problems to print.');
  const [W, H] = pageSize(o.paper, o.landscape), mx = 14, vert = probs.some((p) => p.vertical), frac = probs.some((p) => p.tokens.some((t) => t.k === 'f')), rowH = vert ? 36 : frac ? 17 : 12.5, cw = (W - 2 * mx) / o.cols, top = o.instruction ? 41 : 36, perPage = o.cols * Math.floor((H - top - 12) / rowH), pages: Page[] = [];
  const head = (title: string, k: Prim[]) => { k.push({ t: 'text', x: mx, y: 15, s: title, size: 8, bold: true, c: o.color }, { t: 'text', x: mx, y: 24, s: 'Name: ______________________________   Date: ______________   Score: ____ / ' + probs.length, size: 4 }, { t: 'line', x1: mx, y1: 27, x2: W - mx, y2: 27, w: 0.5, c: o.color }); if (o.instruction) k.push({ t: 'text', x: mx, y: 34, s: o.instruction, size: 4, c: '#444' }); };
  for (let s = 0; s < probs.length; s += perPage) {
    const pr: Prim[] = []; head(o.title, pr);
    probs.slice(s, s + perPage).forEach((p, i) => {
      const r = Math.floor(i / o.cols), c = i % o.cols, x = mx + c * cw, y = top + r * rowH + (vert ? 4 : rowH * 0.7);
      pr.push({ t: 'text', x, y: vert ? y + 4 : y, s: `${s + i + 1}.`, size: o.size * 0.8, bold: true, c: '#555' });
      if (p.vertical) { const rx = x + cw * 0.55, v = p.vertical, sz = o.size * 1.15; pr.push({ t: 'text', x: rx, y: y + 5, s: v.top, size: sz, anchor: 'end' }, { t: 'text', x: rx - Math.max(textWidth(v.top, sz), textWidth(v.bottom, sz)) - 3, y: y + 13, s: v.op, size: sz }, { t: 'text', x: rx, y: y + 13, s: v.bottom, size: sz, anchor: 'end' }, { t: 'line', x1: rx - Math.max(textWidth(v.top, sz), textWidth(v.bottom, sz)) - 6, y1: y + 15.5, x2: rx + 1, y2: y + 15.5, w: 0.5, c: '#000' }); }
      else pr.push(...drawTokens(p.tokens, x + 8, y, o.size).prims);
    });
    pages.push({ w: W, h: H, prims: pr });
  }
  if (o.key) {
    const kcols = Math.max(2, Math.min(5, Math.floor((W - 2 * mx) / 42))), kw = (W - 2 * mx) / kcols, kh = 7, per = kcols * Math.floor((H - 40) / kh);
    for (let s = 0; s < probs.length; s += per) { const pr: Prim[] = []; pr.push({ t: 'text', x: mx, y: 15, s: `${o.title}: answer key`, size: 8, bold: true, c: o.color }, { t: 'line', x1: mx, y1: 20, x2: W - mx, y2: 20, w: 0.5, c: o.color }); probs.slice(s, s + per).forEach((p, i) => pr.push({ t: 'text', x: mx + (i % kcols) * kw, y: 30 + Math.floor(i / kcols) * kh, s: `${s + i + 1}.  ${p.answer}`, size: 4.2 })); pages.push({ w: W, h: H, prims: pr }); }
  }
  return pages;
}
