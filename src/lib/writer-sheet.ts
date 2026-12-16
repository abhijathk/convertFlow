// A small spreadsheet engine for tables in the Word Editor: cell references (A1), ranges (B2:B9), SUM, AVERAGE, MIN, MAX,
// COUNT, ROUND, ABS, SQRT, the operators + - * / ^ and brackets. Errors are shown as #DIV/0!, #REF!, #NAME?, #VALUE! or #CYCLE!.
import { Extension, type Editor } from '@tiptap/core';

export type Cell = number | string | null;
export const colName = (i: number) => { let s = '', n = i + 1; while (n > 0) { n--; s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26); } return s; };
export const colIndex = (s: string) => s.toUpperCase().split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
class Err extends Error { constructor(public code: string) { super(code); } }
type Tok = { k: 'num'; v: number } | { k: 'ref'; c: number; r: number } | { k: 'name'; v: string } | { k: 'op'; v: string };
function lex(src: string): Tok[] {
  const out: Tok[] = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    const num = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i.exec(src.slice(i));
    if (num) { out.push({ k: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
    const ref = /^([A-Za-z]{1,2})(\d{1,4})(?![A-Za-z0-9(])/.exec(src.slice(i));
    if (ref) { out.push({ k: 'ref', c: colIndex(ref[1]), r: Number(ref[2]) - 1 }); i += ref[0].length; continue; }
    const name = /^[A-Za-z][A-Za-z0-9_.]*/.exec(src.slice(i));
    if (name) { out.push({ k: 'name', v: name[0].toUpperCase() }); i += name[0].length; continue; }
    if ('+-*/^(),:%'.includes(ch)) { out.push({ k: 'op', v: ch }); i++; continue; }
    throw new Err('#VALUE!');
  }
  return out;
}
export type Resolver = (col: number, row: number) => Cell | Err;
/** Evaluates one formula (without the leading =). `get` returns the value of another cell. */
export function evaluate(formula: string, get: (c: number, r: number) => number | string | null): number {
  const t = lex(formula); let p = 0;
  const peek = () => t[p], eat = () => t[p++], isOp = (v: string) => peek()?.k === 'op' && (peek() as { v: string }).v === v;
  const cellNum = (c: number, r: number): number => { const v = get(c, r); if (v === null || v === '') return 0; if (typeof v === 'number') return v; const n = Number(v); if (Number.isNaN(n)) throw new Err('#VALUE!'); return n; };
  const range = (a: { c: number; r: number }, b: { c: number; r: number }) => { const out: number[] = []; for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++) for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) { const v = get(c, r); if (typeof v === 'number') out.push(v); else if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) out.push(Number(v)); } return out; };
  const call = (name: string): number => {
    const args: number[][] = [];
    if (!isOp(')')) do {
      const first = peek();
      if (first?.k === 'ref' && t[p + 1]?.k === 'op' && (t[p + 1] as { v: string }).v === ':') { eat(); eat(); const e = eat(); if (e?.k !== 'ref') throw new Err('#REF!'); args.push(range(first, e)); }
      else args.push([expr()]);
    } while (isOp(',') && eat());
    if (!isOp(')')) throw new Err('#VALUE!'); eat();
    const all = args.flat();
    switch (name) {
      case 'SUM': return all.reduce((a, b) => a + b, 0);
      case 'AVERAGE': case 'AVG': if (!all.length) throw new Err('#DIV/0!'); return all.reduce((a, b) => a + b, 0) / all.length;
      case 'MIN': return all.length ? Math.min(...all) : 0;
      case 'MAX': return all.length ? Math.max(...all) : 0;
      case 'COUNT': return all.length;
      case 'ABS': return Math.abs(all[0] ?? 0);
      case 'SQRT': if ((all[0] ?? 0) < 0) throw new Err('#VALUE!'); return Math.sqrt(all[0] ?? 0);
      case 'ROUND': { const d = Math.max(0, Math.min(10, all[1] ?? 0)), f = 10 ** d; return Math.round((all[0] + Number.EPSILON) * f) / f; }
      default: throw new Err('#NAME?');
    }
  };
  const atom = (): number => {
    const tok = eat();
    if (!tok) throw new Err('#VALUE!');
    if (tok.k === 'num') return tok.v;
    if (tok.k === 'ref') return cellNum(tok.c, tok.r);
    if (tok.k === 'name') { if (!isOp('(')) throw new Err('#NAME?'); eat(); return call(tok.v); }
    if (tok.v === '(') { const v = expr(); if (!isOp(')')) throw new Err('#VALUE!'); eat(); return v; }
    if (tok.v === '-') return -pow();
    if (tok.v === '+') return pow();
    throw new Err('#VALUE!');
  };
  const pct = (): number => { let v = atom(); while (isOp('%')) { eat(); v /= 100; } return v; };
  const pow = (): number => { const b = pct(); if (isOp('^')) { eat(); return b ** pow(); } return b; };
  const mul = (): number => { let v = pow(); while (isOp('*') || isOp('/')) { const o = (eat() as { v: string }).v, r = pow(); if (o === '*') v *= r; else { if (r === 0) throw new Err('#DIV/0!'); v /= r; } } return v; };
  const expr = (): number => { let v = mul(); while (isOp('+') || isOp('-')) { const o = (eat() as { v: string }).v, r = mul(); v = o === '+' ? v + r : v - r; } return v; };
  const v = expr();
  if (p < t.length) throw new Err('#VALUE!');
  if (!Number.isFinite(v)) throw new Err('#VALUE!');
  return v;
}
export const fmtNumber = (n: number) => String(+n.toPrecision(12));
/** Calculates a whole grid. Cells starting with = are formulas; everything else is a value. Returns the displayed result of every cell. */
export function calculate(grid: string[][]): string[][] {
  const memo = new Map<string, string>(), busy = new Set<string>();
  const value = (c: number, r: number): number | string | null => {
    if (r < 0 || r >= grid.length || c < 0 || c >= (grid[r]?.length ?? 0)) throw new Err('#REF!');
    const key = `${c},${r}`, raw = grid[r][c].trim();
    if (!raw.startsWith('=')) return raw === '' ? null : Number.isNaN(Number(raw.replace(/,/g, ''))) ? raw : Number(raw.replace(/,/g, ''));
    if (busy.has(key)) throw new Err('#CYCLE!');
    if (!memo.has(key)) { busy.add(key); try { memo.set(key, fmtNumber(evaluate(raw.slice(1), value))); } catch (e) { memo.set(key, e instanceof Err ? e.code : '#VALUE!'); } finally { busy.delete(key); } }
    const m = memo.get(key)!; if (m.startsWith('#')) throw new Err(m); return Number(m);
  };
  return grid.map((row, r) => row.map((cell, c) => { if (!cell.trim().startsWith('=')) return cell; try { return fmtNumber(evaluate(cell.trim().slice(1), value)); } catch (e) { return e instanceof Err ? e.code : '#VALUE!'; } }));
}

// ── Table commands ──
export const SheetCells = Extension.create({
  name: 'sheetCells',
  addGlobalAttributes() {
    return [{ types: ['tableCell', 'tableHeader'], attributes: { formula: { default: null, parseHTML: (el: HTMLElement) => (el.dataset.formula && el.dataset.formula.startsWith('=') ? el.dataset.formula.slice(0, 300) : null), renderHTML: (a: Record<string, unknown>) => (typeof a.formula === 'string' && a.formula.startsWith('=') ? { 'data-formula': a.formula } : {}) } } }];
  },
});
function findTable(editor: Editor, at?: number) {
  const $from = at === undefined ? editor.state.selection.$from : editor.state.doc.resolve(Math.max(0, Math.min(at, editor.state.doc.content.size)));
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'table') return { node: $from.node(d), pos: $from.before(d) };
  return null;
}
/** Evaluates every formula in the table that holds the cursor. Returns the number of formulas, or -1 when the cursor is not in a table. */
export function calculateTable(editor: Editor, showFormulas = false, at?: number): number {
  const t = findTable(editor, at); if (!t) return -1;
  const grid: string[][] = [], formulas: (string | null)[][] = [];
  t.node.forEach((row) => { const cells: string[] = [], fs: (string | null)[] = []; row.forEach((cell) => { const text = cell.textContent.trim(), f = typeof cell.attrs.formula === 'string' ? cell.attrs.formula : null; fs.push(text.startsWith('=') ? text : f); cells.push(text.startsWith('=') ? text : f ?? text); }); grid.push(cells); formulas.push(fs); });
  const results = calculate(grid), tr = editor.state.tr; let count = 0, r = 0;
  t.node.forEach((row, rowOffset) => { let c = 0; row.forEach((cell, cellOffset) => {
    const f = formulas[r][c];
    if (f) { count++; const text = showFormulas ? f : results[r][c], pos = t.pos + 1 + rowOffset + 1 + cellOffset, para = cell.firstChild;
      tr.setNodeMarkup(tr.mapping.map(pos), undefined, { ...cell.attrs, formula: f });
      if (para && cell.textContent !== text) { const from = tr.mapping.map(pos) + 2, to = from + para.content.size; if (text) tr.replaceWith(from, to, editor.schema.text(text)); else tr.delete(from, to); }
    }
    c++; }); r++; });
  if (tr.docChanged || count) editor.view.dispatch(tr);
  return count;
}
export function buildTable(rows: number, cols: number, sample: boolean, totals: boolean): { type: string; content: unknown[] } {
  const cell = (text: string, header = false) => ({ type: header ? 'tableHeader' : 'tableCell', content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : undefined }] });
  const body = Array.from({ length: rows }, (_, r) => ({ type: 'tableRow', content: Array.from({ length: cols }, (_, c) => cell(sample ? String((r + 1) * (c + 2) + c) : '')) }));
  const head = { type: 'tableRow', content: Array.from({ length: cols }, (_, c) => cell(colName(c), true)) };
  const sum = totals ? [{ type: 'tableRow', content: Array.from({ length: cols }, (_, c) => cell(`=SUM(${colName(c)}2:${colName(c)}${rows + 1})`)) }] : [];
  return { type: 'table', content: [head, ...body, ...sum] };
}
