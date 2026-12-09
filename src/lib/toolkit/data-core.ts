import { ToolError } from './define';

export const DELIMS: Record<string, string> = { ',': ',', ';': ';', tab: '\t', '|': '|' };

/** RFC 4180 parser: quoted fields, escaped quotes, embedded newlines. */
export function parseCsv(text: string, delim = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], f = '', q = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch;
    } else if (ch === '"' && f === '') q = true;
    else if (ch === delim) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += ch;
  }
  if (q) throw new ToolError('Unterminated quoted field — a " is never closed.');
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => !(r.length === 1 && r[0] === ''));
}

export function toCsv(rows: unknown[][], delim = ',', quoteAll = false): string {
  const cell = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return quoteAll || s.includes(delim) || /["\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map(r => r.map(cell).join(delim)).join('\n');
}

/** Guess the delimiter by consistency of column counts across the first lines. */
export function sniffDelim(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 10).filter(Boolean);
  let best = ',', bestScore = -1;
  for (const d of [',', ';', '\t', '|']) {
    const counts = sample.map(l => l.split(d).length);
    const score = counts[0] > 1 && counts.every(c => c === counts[0]) ? counts[0] : 0;
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

export function delimOf(choice: string, text: string): string {
  return choice === 'auto' ? sniffDelim(text) : DELIMS[choice] ?? ',';
}

export function rowsToObjects(rows: string[][], header = true): Record<string, string>[] {
  if (!rows.length) return [];
  const head = header ? rows[0].map((h, i) => h.trim() || `column_${i + 1}`) : rows[0].map((_, i) => `column_${i + 1}`);
  return (header ? rows.slice(1) : rows).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

export function inferValue(v: string): string | number | boolean | null {
  const t = v.trim();
  if (t === '') return null;
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(t) && Math.abs(Number(t)) < 1e15) return Number(t);
  return v;
}

export function parseJson(text: string): unknown {
  try { return JSON.parse(text); } catch (e) {
    const m = String((e as Error).message);
    const pos = Number(m.match(/position (\d+)/)?.[1]);
    if (Number.isFinite(pos)) {
      const before = text.slice(0, pos).split('\n');
      throw new ToolError(`Invalid JSON at line ${before.length}, column ${before[before.length - 1].length + 1}: ${m.replace(/ in JSON at position \d+.*/, '')}`);
    }
    throw new ToolError('Invalid JSON: ' + m);
  }
}

export function flatten(v: unknown, sep = '.', prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (v !== null && typeof v === 'object' && (Array.isArray(v) ? v.length : Object.keys(v as object).length)) {
    for (const [k, x] of Object.entries(v as object)) flatten(x, sep, prefix ? `${prefix}${sep}${k}` : k, out);
  } else out[prefix] = v;
  return out;
}

export function unflatten(o: Record<string, unknown>, sep = '.'): unknown {
  const root: Record<string, unknown> = {};
  for (const [path, val] of Object.entries(o)) {
    const keys = path.split(sep);
    let cur: Record<string, unknown> = root;
    keys.forEach((k, i) => {
      if (['__proto__', 'constructor', 'prototype'].includes(k)) throw new ToolError(`Refusing unsafe key "${k}".`);
      if (i === keys.length - 1) cur[k] = val;
      else { cur = (cur[k] ??= /^\d+$/.test(keys[i + 1]) ? [] : {}) as Record<string, unknown>; }
    });
  }
  return root;
}

export function sortKeys(v: unknown, deep = true, desc = false): unknown {
  if (Array.isArray(v)) return deep ? v.map(x => sortKeys(x, deep, desc)) : v;
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as object).sort((a, b) => (desc ? -1 : 1) * a.localeCompare(b));
    return Object.fromEntries(keys.map(k => [k, deep ? sortKeys((v as Record<string, unknown>)[k], deep, desc) : (v as Record<string, unknown>)[k]]));
  }
  return v;
}

/** Minimal JSONPath: $.a.b[0], $..key, $.a[*], $['k'], [?(@.x>1)] is not supported. */
export function jsonPath(root: unknown, path: string): unknown[] {
  const toks: string[] = [];
  const re = /\.\.([\w$-]+|\*)|\.([\w$-]+|\*)|\[(\d+|\*|'[^']*'|"[^"]*")\]/g;
  const p = path.trim().replace(/^\$/, '');
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(p))) {
    if (m.index !== last) throw new ToolError(`Unsupported path syntax near "${p.slice(last)}".`);
    last = re.lastIndex;
    toks.push(m[1] !== undefined ? '..' + m[1] : m[2] ?? m[3].replace(/^['"]|['"]$/g, ''));
  }
  if (last !== p.length) throw new ToolError(`Unsupported path syntax near "${p.slice(last)}".`);
  let cur: unknown[] = [root];
  const kids = (x: unknown): unknown[] => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []);
  const desc = (x: unknown, key: string, acc: unknown[]) => {
    if (x && typeof x === 'object') {
      if (key !== '*' && !Array.isArray(x) && key in (x as object)) acc.push((x as Record<string, unknown>)[key]);
      for (const c of kids(x)) { if (key === '*') acc.push(c); desc(c, key, acc); }
    }
  };
  for (const t of toks) {
    const next: unknown[] = [];
    for (const x of cur) {
      if (t.startsWith('..')) desc(x, t.slice(2), next);
      else if (t === '*') next.push(...kids(x));
      else if (Array.isArray(x) && /^\d+$/.test(t)) { if (Number(t) < x.length) next.push(x[Number(t)]); }
      else if (x && typeof x === 'object' && Object.prototype.hasOwnProperty.call(x, t)) next.push((x as Record<string, unknown>)[t]);
    }
    cur = next;
  }
  return cur;
}

export type DiffEntry = { path: string; kind: 'added' | 'removed' | 'changed'; from?: unknown; to?: unknown };
export function jsonDiff(a: unknown, b: unknown, path = '$', out: DiffEntry[] = []): DiffEntry[] {
  const isObj = (x: unknown) => x !== null && typeof x === 'object';
  if (isObj(a) && isObj(b) && Array.isArray(a) === Array.isArray(b)) {
    const ao = a as Record<string, unknown>, bo = b as Record<string, unknown>;
    for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)])) {
      const p = Array.isArray(a) ? `${path}[${k}]` : `${path}.${k}`;
      if (!(k in bo)) out.push({ path: p, kind: 'removed', from: ao[k] });
      else if (!(k in ao)) out.push({ path: p, kind: 'added', to: bo[k] });
      else jsonDiff(ao[k], bo[k], p, out);
    }
  } else if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path, kind: 'changed', from: a, to: b });
  return out;
}

export function jsonToTs(v: unknown, name = 'Root'): string {
  const decls: string[] = [];
  const names = new Set<string>();
  const pascal = (s: string) => s.replace(/[^A-Za-z0-9]+(.)?/g, (_m, c: string) => (c ?? '').toUpperCase()).replace(/^./, c => c.toUpperCase()) || 'Item';
  const uniq = (n: string) => { let r = n, i = 2; while (names.has(r)) r = n + i++; names.add(r); return r; };
  const key = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
  const type = (x: unknown, hint: string): string => {
    if (x === null) return 'null';
    if (Array.isArray(x)) {
      if (!x.length) return 'unknown[]';
      const ts = [...new Set(x.map(i => type(i, hint.replace(/s$/, ''))))];
      return (ts.length > 1 ? `(${ts.join(' | ')})` : ts[0]) + '[]';
    }
    if (typeof x === 'object') {
      const n = uniq(pascal(hint));
      const body = Object.entries(x as object).map(([k, val]) => `  ${key(k)}${val === undefined ? '?' : ''}: ${type(val, k)};`).join('\n');
      decls.push(`export interface ${n} {\n${body}\n}`);
      return n;
    }
    return typeof x;
  };
  const t = type(v, name);
  if (!decls.length || !decls.some(d => d.startsWith(`export interface ${t} `))) decls.push(`export type ${pascal(name)} = ${t};`);
  return decls.reverse().join('\n\n');
}

export function inferJsonSchema(v: unknown): Record<string, unknown> {
  if (v === null) return { type: 'null' };
  if (Array.isArray(v)) {
    const items = v.map(inferJsonSchema);
    const uniq = [...new Map(items.map(i => [JSON.stringify(i), i])).values()];
    return { type: 'array', ...(uniq.length ? { items: uniq.length === 1 ? uniq[0] : { anyOf: uniq } } : {}) };
  }
  if (typeof v === 'object') {
    const props = Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, inferJsonSchema(x)]));
    return { type: 'object', properties: props, required: Object.keys(props) };
  }
  if (typeof v === 'number') return { type: Number.isInteger(v) ? 'integer' : 'number' };
  return { type: typeof v };
}

export const sqlIdent = (s: string) => '"' + s.replace(/"/g, '""').replace(/\s+/g, '_') + '"';
export const sqlVal = (v: unknown): string =>
  v === null || v === undefined || v === '' ? 'NULL' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''")}'`;

// ── Stats ────────────────────────────────────────────────────────────────
export const nums = (s: string): number[] => (s.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) ?? []).map(Number).filter(Number.isFinite);
export const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return NaN;
  const idx = (p / 100) * (sorted.length - 1), lo = Math.floor(idx), hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}
export function variance(a: number[], sample: boolean): number {
  const m = mean(a);
  return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - (sample ? 1 : 0));
}
