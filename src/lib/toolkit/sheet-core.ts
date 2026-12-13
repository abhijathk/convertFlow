// Spreadsheet formula engine: A1 references and ranges ($ absolute), + − × ÷ ^ %, & concatenation, comparisons,
// 60+ common functions, dependency-ordered recalculation with cycle detection and Excel-style error values.
// Pure — unit-tested; the grid UI lives in SpreadsheetView.svelte.

export type Val = number | string | boolean | null | SheetError;
export class SheetError { constructor(public code: '#DIV/0!' | '#VALUE!' | '#REF!' | '#NAME?' | '#N/A' | '#NUM!' | '#CYCLE!' | '#ERROR!') {} toString() { return this.code; } }
const E = (c: SheetError['code']) => new SheetError(c);
export const isErr = (v: unknown): v is SheetError => v instanceof SheetError;

export const colName = (c: number) => { let s = ''; c++; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
export const colIndex = (s: string) => [...s.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
export const addr = (r: number, c: number) => `${colName(c)}${r + 1}`;
export function parseAddr(a: string): [number, number] | null { const m = a.replace(/\$/g, '').toUpperCase().match(/^([A-Z]{1,3})(\d{1,6})$/); return m ? [Number(m[2]) - 1, colIndex(m[1])] : null; }

// ── Tokenizer & parser (Pratt) ──
type Tok = { t: 'num' | 'str' | 'ref' | 'range' | 'id' | 'op' | '(' | ')' | ',' | 'bool' | 'err'; v: string };
function lex(s: string): Tok[] {
  const out: Tok[] = []; let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"') { let j = i + 1, v = ''; while (j < s.length) { if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue; } break; } v += s[j++]; } out.push({ t: 'str', v }); i = j + 1; continue; }
    const num = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i); if (num) { out.push({ t: 'num', v: num[0] }); i += num[0].length; continue; }
    const rng = s.slice(i).match(/^\$?[A-Za-z]{1,3}\$?\d+:\$?[A-Za-z]{1,3}\$?\d+/); if (rng) { out.push({ t: 'range', v: rng[0] }); i += rng[0].length; continue; }
    const ref = s.slice(i).match(/^\$?[A-Za-z]{1,3}\$?\d+(?![A-Za-z0-9_(])/); if (ref) { out.push({ t: 'ref', v: ref[0] }); i += ref[0].length; continue; }
    const id = s.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*/); if (id) { const u = id[0].toUpperCase(); out.push(u === 'TRUE' || u === 'FALSE' ? { t: 'bool', v: u } : { t: 'id', v: u }); i += id[0].length; continue; }
    const err = s.slice(i).match(/^#(DIV\/0!|VALUE!|REF!|NAME\?|N\/A|NUM!)/); if (err) { out.push({ t: 'err', v: err[0] }); i += err[0].length; continue; }
    const op = s.slice(i).match(/^(<>|<=|>=|[-+*/^&=<>%])/); if (op) { out.push({ t: 'op', v: op[0] }); i += op[0].length; continue; }
    if (ch === '(' || ch === ')' || ch === ',') { out.push({ t: ch, v: ch }); i++; continue; }
    if (ch === ';') { out.push({ t: ',', v: ',' }); i++; continue; }
    throw E('#ERROR!');
  }
  return out;
}
export type Node = { k: 'num'; v: number } | { k: 'str'; v: string } | { k: 'bool'; v: boolean } | { k: 'err'; v: string } | { k: 'ref'; r: number; c: number } | { k: 'range'; r0: number; c0: number; r1: number; c1: number } | { k: 'un'; op: string; a: Node } | { k: 'post'; op: string; a: Node } | { k: 'bin'; op: string; a: Node; b: Node } | { k: 'fn'; name: string; args: Node[] };
const PREC: Record<string, number> = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };
export function parseFormula(src: string): Node {
  const toks = lex(src); let p = 0;
  const peek = () => toks[p], next = () => toks[p++];
  function primary(): Node {
    const t = next(); if (!t) throw E('#ERROR!');
    if (t.t === 'num') return { k: 'num', v: parseFloat(t.v) };
    if (t.t === 'str') return { k: 'str', v: t.v };
    if (t.t === 'bool') return { k: 'bool', v: t.v === 'TRUE' };
    if (t.t === 'err') return { k: 'err', v: t.v };
    if (t.t === 'ref') { const a = parseAddr(t.v)!; return { k: 'ref', r: a[0], c: a[1] }; }
    if (t.t === 'range') { const [x, y] = t.v.split(':'), a = parseAddr(x)!, b = parseAddr(y)!; return { k: 'range', r0: Math.min(a[0], b[0]), c0: Math.min(a[1], b[1]), r1: Math.max(a[0], b[0]), c1: Math.max(a[1], b[1]) }; }
    if (t.t === 'op' && (t.v === '-' || t.v === '+')) { let a = primary(); while (peek()?.t === 'op' && peek()!.v === '%') { next(); a = { k: 'post', op: '%', a }; } return { k: 'un', op: t.v, a }; } // Excel: unary minus binds tighter than ^
    if (t.t === '(') { const e = expr(0); if (next()?.t !== ')') throw E('#ERROR!'); return e; }
    if (t.t === 'id') { if (peek()?.t !== '(') throw E('#NAME?'); next(); const args: Node[] = []; if (peek()?.t !== ')') { for (;;) { args.push(peek()?.t === ',' || peek()?.t === ')' ? { k: 'str', v: '' } : expr(0)); if (peek()?.t === ',') { next(); continue; } break; } } if (next()?.t !== ')') throw E('#ERROR!'); return { k: 'fn', name: t.v, args }; }
    throw E('#ERROR!');
  }
  function expr(min: number): Node {
    let left = primary();
    for (;;) {
      const t = peek(); if (!t || t.t !== 'op') break;
      if (t.v === '%') { next(); left = { k: 'post', op: '%', a: left }; continue; }
      const pr = PREC[t.v]; if (pr === undefined || pr <= min) break;
      next(); left = { k: 'bin', op: t.v, a: left, b: expr(t.v === '^' ? pr - 0.5 : pr) };
    }
    return left;
  }
  const n = expr(0); if (p < toks.length) throw E('#ERROR!'); return n;
}
export function refsOf(n: Node, out: [number, number][] = []): [number, number][] {
  switch (n.k) { case 'ref': out.push([n.r, n.c]); break; case 'range': for (let r = n.r0; r <= n.r1; r++) for (let c = n.c0; c <= n.c1; c++) out.push([r, c]); break; case 'un': case 'post': refsOf(n.a, out); break; case 'bin': refsOf(n.a, out); refsOf(n.b, out); break; case 'fn': n.args.forEach(a => refsOf(a, out)); break; }
  return out;
}

// ── Evaluation ──
type Get = (r: number, c: number) => Val;
type Arg = Val | Val[][];
const num = (v: Val): number | SheetError => { if (isErr(v)) return v; if (v === null || v === '') return 0; if (typeof v === 'boolean') return v ? 1 : 0; if (typeof v === 'number') return v; const n = Number(String(v).replace(/,/g, '')); return Number.isFinite(n) && String(v).trim() !== '' ? n : E('#VALUE!'); };
const str = (v: Val) => (v === null ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'number' ? fmtNum(v) : String(v));
const bool = (v: Val): boolean | SheetError => (isErr(v) ? v : typeof v === 'string' ? (v.toUpperCase() === 'TRUE' ? true : v.toUpperCase() === 'FALSE' ? false : E('#VALUE!')) : Boolean(v));
export const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : String(+n.toPrecision(12)));
const flat = (args: Arg[]): Val[] => args.flatMap(a => (Array.isArray(a) ? a.flat() : [a]));
const nums = (args: Arg[]): number[] | SheetError => { const out: number[] = []; for (const a of args) { if (Array.isArray(a)) { for (const v of a.flat()) { if (isErr(v)) return v; if (typeof v === 'number') out.push(v); } } else { const n = num(a); if (isErr(n)) return n; out.push(n); } } return out; };
function crit(c: Val): (v: Val) => boolean {
  const s = str(c), m = s.match(/^(<=|>=|<>|<|>|=)?(.*)$/)!, op = m[1] ?? '=', rhs = m[2], rn = Number(rhs), isN = rhs.trim() !== '' && Number.isFinite(rn);
  const wild = !isN && /[*?]/.test(rhs) ? new RegExp(`^${rhs.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i') : null;
  return v => { if (isN && (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))))) { const x = Number(v); return op === '=' ? x === rn : op === '<>' ? x !== rn : op === '<' ? x < rn : op === '>' ? x > rn : op === '<=' ? x <= rn : x >= rn; } const sv = str(v).toLowerCase(), r = rhs.toLowerCase(); if (op === '=') return wild ? wild.test(str(v)) : sv === r; if (op === '<>') return wild ? !wild.test(str(v)) : sv !== r; return op === '<' ? sv < r : op === '>' ? sv > r : op === '<=' ? sv <= r : sv >= r; };
}
const serialOf = (d: Date) => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86400000;
const dateOf = (n: number) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
const FN: Record<string, (a: Arg[], raw: Node[], ev: (n: Node) => Arg) => Val> = {
  SUM: a => { const n = nums(a); return isErr(n) ? n : n.reduce((s, x) => s + x, 0); },
  AVERAGE: a => { const n = nums(a); return isErr(n) ? n : n.length ? n.reduce((s, x) => s + x, 0) / n.length : E('#DIV/0!'); },
  MIN: a => { const n = nums(a); return isErr(n) ? n : n.length ? Math.min(...n) : 0; }, MAX: a => { const n = nums(a); return isErr(n) ? n : n.length ? Math.max(...n) : 0; },
  COUNT: a => flat(a).filter(v => typeof v === 'number').length, COUNTA: a => flat(a).filter(v => v !== null && v !== '').length, COUNTBLANK: a => flat(a).filter(v => v === null || v === '').length,
  PRODUCT: a => { const n = nums(a); return isErr(n) ? n : n.reduce((s, x) => s * x, 1); },
  MEDIAN: a => { const n = nums(a); if (isErr(n)) return n; if (!n.length) return E('#NUM!'); const s = [...n].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; },
  STDEV: a => { const n = nums(a); if (isErr(n)) return n; if (n.length < 2) return E('#DIV/0!'); const m = n.reduce((s, x) => s + x, 0) / n.length; return Math.sqrt(n.reduce((s, x) => s + (x - m) ** 2, 0) / (n.length - 1)); },
  ROUND: a => { const x = num(a[0] as Val), d = num((a[1] ?? 0) as Val); if (isErr(x)) return x; if (isErr(d)) return d; const f = 10 ** d; return Math.sign(x) * Math.round(Math.abs(x) * f + 1e-9) / f; },
  ROUNDUP: a => { const x = num(a[0] as Val), d = num((a[1] ?? 0) as Val); if (isErr(x) || isErr(d)) return E('#VALUE!'); const f = 10 ** d; return Math.sign(x) * Math.ceil(Math.abs(x) * f - 1e-9) / f; },
  ROUNDDOWN: a => { const x = num(a[0] as Val), d = num((a[1] ?? 0) as Val); if (isErr(x) || isErr(d)) return E('#VALUE!'); const f = 10 ** d; return Math.sign(x) * Math.floor(Math.abs(x) * f + 1e-9) / f; },
  INT: a => { const x = num(a[0] as Val); return isErr(x) ? x : Math.floor(x); }, ABS: a => { const x = num(a[0] as Val); return isErr(x) ? x : Math.abs(x); },
  SQRT: a => { const x = num(a[0] as Val); return isErr(x) ? x : x < 0 ? E('#NUM!') : Math.sqrt(x); }, POWER: a => { const x = num(a[0] as Val), y = num(a[1] as Val); return isErr(x) ? x : isErr(y) ? y : x ** y; },
  MOD: a => { const x = num(a[0] as Val), y = num(a[1] as Val); if (isErr(x)) return x; if (isErr(y)) return y; if (y === 0) return E('#DIV/0!'); return x - y * Math.floor(x / y); },
  PI: () => Math.PI, RAND: () => Math.random(), RANDBETWEEN: a => { const lo = num(a[0] as Val), hi = num(a[1] as Val); if (isErr(lo) || isErr(hi)) return E('#VALUE!'); return Math.floor(lo + Math.random() * (hi - lo + 1)); },
  LN: a => { const x = num(a[0] as Val); return isErr(x) ? x : x <= 0 ? E('#NUM!') : Math.log(x); }, LOG10: a => { const x = num(a[0] as Val); return isErr(x) ? x : x <= 0 ? E('#NUM!') : Math.log10(x); }, EXP: a => { const x = num(a[0] as Val); return isErr(x) ? x : Math.exp(x); },
  IF: (_a, raw, ev) => { const c = bool(ev(raw[0]) as Val); if (isErr(c)) return c; const b = raw[c ? 1 : 2]; return b ? (ev(b) as Val) : c ? true : false; },
  IFERROR: (_a, raw, ev) => { const v = ev(raw[0]) as Val; return isErr(v) ? (ev(raw[1]) as Val) : v; },
  AND: a => { for (const v of flat(a)) { const b = bool(v); if (isErr(b)) return b; if (!b) return false; } return true; }, OR: a => { for (const v of flat(a)) { const b = bool(v); if (isErr(b)) return b; if (b) return true; } return false; },
  NOT: a => { const b = bool(a[0] as Val); return isErr(b) ? b : !b; },
  SUMIF: a => { const rng = (a[0] as Val[][]).flat(), test = crit(a[1] as Val), sum = (Array.isArray(a[2]) ? a[2] : a[0]) as Val[][]; const s = sum.flat(); return rng.reduce<number>((t, v, i) => t + (test(v) && typeof s[i] === 'number' ? (s[i] as number) : 0), 0); },
  COUNTIF: a => (a[0] as Val[][]).flat().filter(crit(a[1] as Val)).length,
  AVERAGEIF: a => { const rng = (a[0] as Val[][]).flat(), test = crit(a[1] as Val), s = ((Array.isArray(a[2]) ? a[2] : a[0]) as Val[][]).flat(); const hits = rng.map((v, i) => (test(v) && typeof s[i] === 'number' ? (s[i] as number) : null)).filter((x): x is number => x !== null); return hits.length ? hits.reduce((x, y) => x + y, 0) / hits.length : E('#DIV/0!'); },
  SUMIFS: a => { const s = (a[0] as Val[][]).flat(); let t = 0; for (let i = 0; i < s.length; i++) { let ok = true; for (let k = 1; k + 1 < a.length; k += 2) if (!crit(a[k + 1] as Val)((a[k] as Val[][]).flat()[i])) { ok = false; break; } if (ok && typeof s[i] === 'number') t += s[i] as number; } return t; },
  COUNTIFS: a => { const n = (a[0] as Val[][]).flat().length; let t = 0; for (let i = 0; i < n; i++) { let ok = true; for (let k = 0; k + 1 < a.length; k += 2) if (!crit(a[k + 1] as Val)((a[k] as Val[][]).flat()[i])) { ok = false; break; } if (ok) t++; } return t; },
  VLOOKUP: a => { const key = a[0] as Val, tbl = a[1] as Val[][], col = num(a[2] as Val), approx = a[3] === undefined || a[3] === '' ? true : bool(a[3] as Val); if (isErr(col)) return col; if (!Array.isArray(tbl) || col < 1 || col > (tbl[0]?.length ?? 0)) return E('#REF!'); if (approx === true) { let hit = -1; for (let i = 0; i < tbl.length; i++) { const v = tbl[i][0]; if (typeof v === 'number' && typeof key === 'number' ? v <= key : str(v).toLowerCase() <= str(key).toLowerCase()) hit = i; else break; } return hit < 0 ? E('#N/A') : tbl[hit][col - 1]; } const i = tbl.findIndex(r => (typeof key === 'number' ? r[0] === key || Number(r[0]) === key : str(r[0]).toLowerCase() === str(key).toLowerCase())); return i < 0 ? E('#N/A') : tbl[i][col - 1]; },
  HLOOKUP: a => { const key = a[0] as Val, tbl = a[1] as Val[][], row = num(a[2] as Val); if (isErr(row)) return row; const j = (tbl[0] ?? []).findIndex(v => str(v).toLowerCase() === str(key).toLowerCase()); return j < 0 || row < 1 || row > tbl.length ? E('#N/A') : tbl[row - 1][j]; },
  INDEX: a => { const t = a[0] as Val[][], r = num(a[1] as Val), c = a[2] === undefined ? 1 : num(a[2] as Val); if (isErr(r) || isErr(c)) return E('#VALUE!'); const rr = t.length === 1 && a[2] === undefined ? 1 : r, cc = t.length === 1 && a[2] === undefined ? r : c; return t[rr - 1]?.[cc - 1] ?? E('#REF!'); },
  MATCH: a => { const key = a[0] as Val, list = (a[1] as Val[][]).flat(), type = a[2] === undefined ? 1 : num(a[2] as Val); if (type === 0) { const i = list.findIndex(v => (typeof key === 'number' ? v === key : str(v).toLowerCase() === str(key).toLowerCase())); return i < 0 ? E('#N/A') : i + 1; } let hit = -1; list.forEach((v, i) => { if (typeof v === 'number' && typeof key === 'number' && v <= key) hit = i; }); return hit < 0 ? E('#N/A') : hit + 1; },
  XLOOKUP: a => { const key = a[0] as Val, look = (a[1] as Val[][]).flat(), ret = (a[2] as Val[][]).flat(); const i = look.findIndex(v => (typeof key === 'number' ? v === key : str(v).toLowerCase() === str(key).toLowerCase())); return i < 0 ? (a[3] !== undefined ? (a[3] as Val) : E('#N/A')) : ret[i]; },
  CONCAT: a => flat(a).map(str).join(''), CONCATENATE: a => flat(a).map(str).join(''), TEXTJOIN: a => flat(a.slice(2)).filter(v => !(bool(a[1] as Val) === true && (v === null || v === ''))).map(str).join(str(a[0] as Val)),
  LEN: a => str(a[0] as Val).length, UPPER: a => str(a[0] as Val).toUpperCase(), LOWER: a => str(a[0] as Val).toLowerCase(), TRIM: a => str(a[0] as Val).trim().replace(/\s+/g, ' '),
  PROPER: a => str(a[0] as Val).toLowerCase().replace(/\b\p{L}/gu, m => m.toUpperCase()),
  LEFT: a => str(a[0] as Val).slice(0, a[1] === undefined ? 1 : Number(num(a[1] as Val))), RIGHT: a => { const s = str(a[0] as Val), n = a[1] === undefined ? 1 : Number(num(a[1] as Val)); return n ? s.slice(-n) : ''; },
  MID: a => { const s = str(a[0] as Val), st = Number(num(a[1] as Val)), n = Number(num(a[2] as Val)); return s.substr(st - 1, n); },
  FIND: a => { const i = str(a[1] as Val).indexOf(str(a[0] as Val), (a[2] === undefined ? 1 : Number(num(a[2] as Val))) - 1); return i < 0 ? E('#VALUE!') : i + 1; },
  SEARCH: a => { const i = str(a[1] as Val).toLowerCase().indexOf(str(a[0] as Val).toLowerCase()); return i < 0 ? E('#VALUE!') : i + 1; },
  SUBSTITUTE: a => str(a[0] as Val).split(str(a[1] as Val)).join(str(a[2] as Val)), REPT: a => str(a[0] as Val).repeat(Math.max(0, Number(num(a[1] as Val)) || 0)),
  TEXT: a => { const v = num(a[0] as Val), f = str(a[1] as Val); if (isErr(v)) return str(a[0] as Val); const dec = (f.split('.')[1] ?? '').replace(/[^0#]/g, '').length, pct = f.includes('%'), x = pct ? v * 100 : v; const s = f.includes(',') ? x.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : x.toFixed(dec); return (f.match(/^[^0#,.]*/)?.[0] ?? '') + s + (pct ? '%' : ''); },
  VALUE: a => num(a[0] as Val), ISNUMBER: a => typeof a[0] === 'number', ISBLANK: a => a[0] === null || a[0] === '', ISERROR: a => isErr(a[0] as Val), ISTEXT: a => typeof a[0] === 'string' && a[0] !== '',
  TODAY: () => serialOf(new Date()), NOW: () => { const d = new Date(); return serialOf(d) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400; },
  DATE: a => { const [y, m, d] = a.map(x => num(x as Val)); if ([y, m, d].some(isErr)) return E('#VALUE!'); return (Date.UTC(y as number, (m as number) - 1, d as number) - Date.UTC(1899, 11, 30)) / 86400000; },
  YEAR: a => { const n = num(a[0] as Val); return isErr(n) ? n : dateOf(n).getUTCFullYear(); }, MONTH: a => { const n = num(a[0] as Val); return isErr(n) ? n : dateOf(n).getUTCMonth() + 1; }, DAY: a => { const n = num(a[0] as Val); return isErr(n) ? n : dateOf(n).getUTCDate(); },
  WEEKDAY: a => { const n = num(a[0] as Val); return isErr(n) ? n : dateOf(n).getUTCDay() + 1; },
  DAYS: a => { const x = num(a[0] as Val), y = num(a[1] as Val); return isErr(x) ? x : isErr(y) ? y : Math.round(x - y); },
  PMT: a => { const [r, n, pv, fv, t] = [a[0], a[1], a[2], a[3] ?? 0, a[4] ?? 0].map(x => num(x as Val)) as number[]; if ([r, n, pv].some(x => isErr(x))) return E('#VALUE!'); if (r === 0) return -(pv + fv) / n; const f = (1 + r) ** n; return -(r * (pv * f + fv)) / ((1 + r * t) * (f - 1)); },
  FV: a => { const [r, n, pmt, pv, t] = [a[0], a[1], a[2], a[3] ?? 0, a[4] ?? 0].map(x => num(x as Val)) as number[]; if (r === 0) return -(pv + pmt * n); const f = (1 + r) ** n; return -(pv * f + pmt * (1 + r * t) * (f - 1) / r); },
  NPV: a => { const r = num(a[0] as Val), cf = nums(a.slice(1)); if (isErr(r) || isErr(cf)) return E('#VALUE!'); return cf.reduce((s, x, i) => s + x / (1 + r) ** (i + 1), 0); },
};
FN.AVG = FN.AVERAGE; FN.STDEV_S = FN.STDEV; FN['STDEV.S'] = FN.STDEV; FN.LOG = a => { const x = num(a[0] as Val), b = a[1] === undefined ? 10 : num(a[1] as Val); return isErr(x) ? x : isErr(b) ? b : x <= 0 ? E('#NUM!') : Math.log(x) / Math.log(b); };
export const FUNCTIONS = Object.keys(FN).sort();

function evalNode(n: Node, get: Get): Arg {
  switch (n.k) {
    case 'num': return n.v; case 'str': return n.v; case 'bool': return n.v; case 'err': return E(n.v as SheetError['code']);
    case 'ref': return get(n.r, n.c);
    case 'range': { const out: Val[][] = []; for (let r = n.r0; r <= n.r1; r++) { const row: Val[] = []; for (let c = n.c0; c <= n.c1; c++) row.push(get(r, c)); out.push(row); } return out; }
    case 'un': { const v = num(scalar(evalNode(n.a, get))); return isErr(v) ? v : n.op === '-' ? -v : v; }
    case 'post': { const v = num(scalar(evalNode(n.a, get))); return isErr(v) ? v : v / 100; }
    case 'bin': {
      const a = scalar(evalNode(n.a, get)), b = scalar(evalNode(n.b, get)); if (isErr(a)) return a; if (isErr(b)) return b;
      if (n.op === '&') return str(a) + str(b);
      if (['=', '<>', '<', '>', '<=', '>='].includes(n.op)) { const both = typeof a === 'number' && typeof b === 'number', x = both ? a : str(a).toLowerCase(), y = both ? b : str(b).toLowerCase(); return n.op === '=' ? x === y : n.op === '<>' ? x !== y : n.op === '<' ? x < y : n.op === '>' ? x > y : n.op === '<=' ? x <= y : x >= y; }
      const x = num(a), y = num(b); if (isErr(x)) return x; if (isErr(y)) return y;
      return n.op === '+' ? x + y : n.op === '-' ? x - y : n.op === '*' ? x * y : n.op === '/' ? (y === 0 ? E('#DIV/0!') : x / y) : x ** y;
    }
    case 'fn': { const f = FN[n.name]; if (!f) return E('#NAME?'); const lazy = n.name === 'IF' || n.name === 'IFERROR'; const args = lazy ? [] : n.args.map(a => evalNode(a, get)); if (!lazy && !['IFERROR', 'ISERROR', 'COUNT', 'COUNTA', 'COUNTBLANK', 'ISBLANK'].includes(n.name)) { const e = args.find(x => isErr(x)); if (e) return e as SheetError; } try { const v = f(args, n.args, x => evalNode(x, get)); return typeof v === 'number' && !Number.isFinite(v) ? E('#NUM!') : v; } catch { return E('#VALUE!'); } }
  }
}
const scalar = (a: Arg): Val => (Array.isArray(a) ? (a.length === 1 && a[0].length === 1 ? a[0][0] : E('#VALUE!')) : a);

/** Raw cell input → literal value (numbers, booleans, percentages, text). */
export function literal(s: string): Val { const t = s.trim(); if (t === '') return null; if (/^(true|false)$/i.test(t)) return t.toUpperCase() === 'TRUE'; const pct = t.match(/^(-?[\d.,]+)%$/); if (pct) { const n = Number(pct[1].replace(/,/g, '')); if (Number.isFinite(n)) return n / 100; } const n = Number(t.replace(/^\$/, '').replace(/,(?=\d{3}\b)/g, '')); return Number.isFinite(n) && /[\d]/.test(t) && !/^0\d/.test(t) ? n : s; }

/** Recalculate every cell. raw: "r,c" → input text. Returns "r,c" → value. */
export function recalc(raw: Map<string, string>): Map<string, Val> {
  const vals = new Map<string, Val>(), state = new Map<string, 1 | 2>(), parsed = new Map<string, Node | SheetError>();
  const get = (r: number, c: number): Val => { const k = `${r},${c}`; if (!raw.has(k)) return null; return calc(k); };
  function calc(k: string): Val {
    const st = state.get(k); if (st === 2) return vals.get(k)!; if (st === 1) return E('#CYCLE!');
    const s = raw.get(k) ?? ''; if (!s.startsWith('=') || s.length < 2) { const v = literal(s); vals.set(k, v); state.set(k, 2); return v; }
    state.set(k, 1); let p = parsed.get(k); if (!p) { try { p = parseFormula(s.slice(1)); } catch (e) { p = isErr(e) ? e : E('#ERROR!'); } parsed.set(k, p); }
    const v = isErr(p) ? p : scalar(evalNode(p, get)); vals.set(k, v); state.set(k, 2); return v;
  }
  for (const k of raw.keys()) calc(k);
  return vals;
}
/** Shift relative references in a formula by (dr, dc) — used for fill and copy/paste. */
export function shiftFormula(f: string, dr: number, dc: number): string {
  if (!f.startsWith('=')) return f;
  return '=' + f.slice(1).replace(/("[^"]*")|(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(])/g, (m, q, dc$, col, dr$, row) => { if (q) return q; const c = dc$ ? colIndex(col) : colIndex(col) + dc, r = dr$ ? Number(row) : Number(row) + dr; return c < 0 || r < 1 ? '#REF!' : `${dc$}${colName(c)}${dr$}${r}`; });
}
export const display = (v: Val) => (v === null ? '' : isErr(v) ? v.code : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'number' ? (Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-9) ? v.toExponential(6) : fmtNum(v)) : v);
