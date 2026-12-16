// Data handling: joining CSV files, fixed-width files, log analysis, and seeded simulation and resampling.
import { ToolError } from './define';
import { parseCsv, toCsv } from './data-core';
import { mean, quantile, sd } from './more-stats';

// ── CSV join and lookup ──
export type JoinType = 'inner' | 'left' | 'right' | 'full' | 'anti';
export interface JoinOptions {
  leftKey: string;
  rightKey: string;
  type: JoinType;
  ignoreCase: boolean;
  trim: boolean;
  /** For a lookup: only bring these columns from the right file (empty = all). */
  take: string[];
  suffix: string;
}
const colIndex = (head: string[], spec: string, side: string): number[] =>
  spec.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const byName = head.findIndex((h) => h.trim().toLowerCase() === s.toLowerCase());
    if (byName >= 0) return byName;
    if (/^\d+$/.test(s) && Number(s) >= 1 && Number(s) <= head.length) return Number(s) - 1;
    throw new ToolError(`The ${side} file has no column “${s}”. Its columns are: ${head.join(', ')}.`);
  });
export function joinTables(left: string[][], right: string[][], o: JoinOptions): { rows: string[][]; matched: number; leftOnly: number; rightOnly: number } {
  if (left.length < 1 || right.length < 1) throw new ToolError('Both files need a header row.');
  const lh = left[0], rh = right[0];
  const lk = colIndex(lh, o.leftKey, 'first'), rk = colIndex(rh, o.rightKey || o.leftKey, 'second');
  if (!lk.length) throw new ToolError('Enter the key column(s) to join on.');
  if (lk.length !== rk.length) throw new ToolError('Use the same number of key columns in both files.');
  const norm = (v: string) => { let x = o.trim ? v.trim() : v; if (o.ignoreCase) x = x.toLowerCase(); return x; };
  const key = (r: string[], idx: number[]) => idx.map((i) => norm(r[i] ?? '')).join('\u0001');
  const rightCols = rh.map((_, i) => i).filter((i) => (o.take.length ? o.take.some((t) => t.trim().toLowerCase() === rh[i].trim().toLowerCase()) : !rk.includes(i)));
  if (o.take.length) for (const t of o.take) if (!rh.some((h) => h.trim().toLowerCase() === t.trim().toLowerCase())) throw new ToolError(`The second file has no column “${t}”.`);
  const taken = new Set(lh.map((h) => h.trim().toLowerCase()));
  const outHead = [...lh, ...rightCols.map((i) => { let n = rh[i]; while (taken.has(n.trim().toLowerCase())) n += o.suffix; taken.add(n.trim().toLowerCase()); return n; })];
  const index = new Map<string, string[][]>();
  for (const r of right.slice(1)) (index.get(key(r, rk)) ?? index.set(key(r, rk), []).get(key(r, rk))!).push(r);
  const used = new Set<string>(), rows: string[][] = [], blank = rightCols.map(() => '');
  let matched = 0, leftOnly = 0;
  for (const l of left.slice(1)) {
    const k = key(l, lk), hits = index.get(k);
    if (hits && !lk.every((i) => !(l[i] ?? '').trim())) {
      used.add(k);
      if (o.type !== 'anti') for (const h of o.take.length && hits.length ? [hits[0]] : hits) rows.push([...l, ...rightCols.map((i) => h[i] ?? '')]);
      matched++;
    } else {
      leftOnly++;
      if (o.type === 'left' || o.type === 'full' || o.type === 'anti') rows.push([...l, ...blank]);
    }
  }
  let rightOnly = 0;
  for (const [k, rs] of index) {
    if (used.has(k)) continue;
    rightOnly += rs.length;
    if (o.type === 'right' || o.type === 'full') for (const r of rs) { const row = lh.map(() => ''); lk.forEach((li, n) => (row[li] = r[rk[n]] ?? '')); rows.push([...row, ...rightCols.map((i) => r[i] ?? '')]); }
  }
  return { rows: [outHead, ...rows], matched, leftOnly, rightOnly };
}
export const csvRows = (text: string, delim: string): string[][] => {
  const t = text.replace(/^﻿/, '');
  if (!t.trim()) throw new ToolError('Paste the CSV, including its header row.');
  return parseCsv(t, delim === 'auto' ? (t.split('\n')[0].includes('\t') ? '\t' : t.split('\n')[0].includes(';') && !t.split('\n')[0].includes(',') ? ';' : ',') : delim === 'tab' ? '\t' : delim);
};
export { toCsv };

// ── Fixed-width files ──
/** Column boundaries (start, end exclusive) found where every line has a space; header words anchor the columns. */
export function detectFixed(lines: string[]): [number, number][] {
  const L = lines.filter((l) => l.trim());
  if (!L.length) throw new ToolError('Paste the fixed-width text.');
  const w = Math.max(...L.map((l) => l.length)), blank: boolean[] = Array.from({ length: w }, (_, i) => L.every((l) => (l[i] ?? ' ') === ' '));
  const cols: [number, number][] = [];
  for (let i = 0; i < w;) { if (blank[i]) { i++; continue; } let j = i; while (j < w && !blank[j]) j++; cols.push([i, j]); i = j; }
  // a column's cells run from where it starts to where the next one starts, so left-aligned text keeps its spaces
  return cols.map(([s], k) => [s, k + 1 < cols.length ? cols[k + 1][0] : w]);
}
/** "name:1-10, age:12-14" (1-based, inclusive) or "name:10, age:3" (widths in order). */
export function parseSpec(spec: string): { name: string; start: number; end: number }[] {
  const out: { name: string; start: number; end: number }[] = [];
  let pos = 0;
  for (const part of spec.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)) {
    const m = /^([^:]+):\s*(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!m) throw new ToolError(`Cannot read “${part}”. Write each column as name:start-end (for example id:1-5) or name:width (for example id:5).`);
    const a = Number(m[2]);
    if (m[3]) {
      const b = Number(m[3]);
      if (b < a || a < 1) throw new ToolError(`In “${part}” the end must not be before the start, and positions begin at 1.`);
      out.push({ name: m[1].trim(), start: a - 1, end: b });
      pos = b;
    } else { if (a < 1) throw new ToolError(`The width in “${part}” must be at least 1.`); out.push({ name: m[1].trim(), start: pos, end: pos + a }); pos += a; }
  }
  if (!out.length) throw new ToolError('Describe the columns, for example: id:1-5, name:6-25, amount:26-34');
  return out;
}
export function fixedToRows(text: string, spec: string, header: boolean): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  let cols: { name: string; start: number; end: number }[];
  if (spec.trim()) cols = parseSpec(spec);
  else {
    const b = detectFixed(lines);
    cols = b.map(([start, end], i) => ({ name: header ? lines[0].slice(start, end).trim() || `col${i + 1}` : `col${i + 1}`, start, end }));
  }
  const data = (spec.trim() && header ? lines.slice(1) : !spec.trim() && header ? lines.slice(1) : lines);
  return [cols.map((c) => c.name), ...data.map((l) => cols.map((c) => l.slice(c.start, c.end).trim()))];
}
export function rowsToFixed(rows: string[][], gap: number, rightNumbers: boolean): string {
  if (!rows.length) throw new ToolError('Paste the CSV.');
  const n = Math.max(...rows.map((r) => r.length)), w = Array.from({ length: n }, (_, i) => Math.max(...rows.map((r) => (r[i] ?? '').length)));
  const isNum = (i: number) => rows.slice(1).every((r) => r[i] === undefined || r[i] === '' || /^-?\d+([.,]\d+)?$/.test(r[i]));
  return rows.map((r) => w.map((width, i) => (rightNumbers && isNum(i) && r !== rows[0] ? (r[i] ?? '').padStart(width) : (r[i] ?? '').padEnd(width))).join(' '.repeat(gap)).trimEnd()).join('\n');
}

// ── Log analysis ──
const MONTH = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 } as Record<string, number>;
const WEB = /^(\S+) \S+ \S+ \[([^\]]+)\] "(?:(\S+) (\S+)(?: [^"]*)?|[^"]*)" (\d{3}) (\d+|-)(?: "([^"]*)" "([^"]*)")?/;
export interface WebEntry {
  ip: string;
  time: Date | null;
  method: string;
  path: string;
  status: number;
  bytes: number;
  ref: string;
  agent: string;
}
export function parseWebLine(line: string): WebEntry | null {
  const m = WEB.exec(line);
  if (!m) return null;
  const t = /^(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-]\d{4})$/.exec(m[2]);
  const time = t && t[2] in MONTH ? new Date(Date.UTC(+t[3], MONTH[t[2]], +t[1], +t[4], +t[5], +t[6]) - ((t[7][0] === '-' ? -1 : 1) * (Number(t[7].slice(1, 3)) * 60 + Number(t[7].slice(3, 5))) * 60000)) : null;
  return { ip: m[1], time, method: m[3] ?? '', path: m[4] ?? '', status: Number(m[5]), bytes: m[6] === '-' ? 0 : Number(m[6]), ref: m[7] ?? '', agent: m[8] ?? '' };
}
const top = <T,>(items: T[], key: (x: T) => string, n: number): [string, number][] => {
  const m = new Map<string, number>();
  for (const x of items) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
};
export const humanBytes = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`);
export const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headlesschrome|curl|wget|python-requests|httpclient/i;
export function analyseWebLog(text: string, o: { stripQuery: boolean; top: number }): { text: string; parsed: number; skipped: number } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()), es: WebEntry[] = [];
  for (const l of lines) { const e = parseWebLine(l); if (e) es.push(e); }
  if (!es.length) throw new ToolError('No lines look like an Apache or Nginx access log (common or combined format). A line should start like: 127.0.0.1 - - [10/Oct/2023:13:55:36 +0000] "GET /index.html HTTP/1.1" 200 2326');
  const times = es.filter((e) => e.time).map((e) => e.time!.getTime()).sort((a, b) => a - b);
  const path = (e: WebEntry) => (o.stripQuery ? e.path.split('?')[0] : e.path);
  const sec = (title: string, rows: [string, number][], total = es.length) => `${title}\n${rows.map(([k, v]) => `  ${String(v).padStart(7)}  ${((v / total) * 100).toFixed(1).padStart(5)}%  ${k}`).join('\n')}`;
  const bots = es.filter((e) => BOT.test(e.agent)).length, bytes = es.reduce((a, e) => a + e.bytes, 0);
  const hours = Array.from({ length: 24 }, (_, h) => [`${String(h).padStart(2, '0')}:00`, es.filter((e) => e.time && e.time.getUTCHours() === h).length] as [string, number]);
  const peak = Math.max(...hours.map((h) => h[1]), 1);
  const out = [
    `Requests: ${es.length}   Unique visitors (IPs): ${new Set(es.map((e) => e.ip)).size}   Data sent: ${humanBytes(bytes)}`,
    times.length ? `Period: ${new Date(times[0]).toISOString().replace('T', ' ').slice(0, 19)} to ${new Date(times[times.length - 1]).toISOString().replace('T', ' ').slice(0, 19)} UTC` : '',
    `Robots / scripts (by user agent): ${bots} (${((bots / es.length) * 100).toFixed(1)}%)`, '',
    sec('Status codes', top(es, (e) => `${e.status} ${e.status >= 500 ? '(server error)' : e.status >= 400 ? '(client error)' : e.status >= 300 ? '(redirect)' : '(ok)'}`, 12)), '',
    sec('Methods', top(es, (e) => e.method || '-', 8)), '',
    sec('Top pages', top(es, path, o.top)), '',
    sec('Top visitors (IP)', top(es, (e) => e.ip, o.top)), '',
    sec('Top errors (4xx/5xx pages)', top(es.filter((e) => e.status >= 400), (e) => `${e.status} ${path(e)}`, o.top), es.filter((e) => e.status >= 400).length || 1), '',
    sec('Top referrers', top(es.filter((e) => e.ref && e.ref !== '-'), (e) => e.ref, o.top), es.filter((e) => e.ref && e.ref !== '-').length || 1), '',
    sec('Top user agents', top(es.filter((e) => e.agent), (e) => e.agent.slice(0, 90), 8), es.filter((e) => e.agent).length || 1), '',
    `Requests by hour (UTC)\n${hours.map(([h, n]) => `  ${h}  ${String(n).padStart(6)}  ${'█'.repeat(Math.round((n / peak) * 30))}`).join('\n')}`,
  ];
  return { text: out.filter((x, i) => x !== '' || out[i - 1] !== '').join('\n'), parsed: es.length, skipped: lines.length - es.length };
}
const LEVELS = ['TRACE', 'DEBUG', 'INFO', 'NOTICE', 'WARN', 'WARNING', 'ERROR', 'SEVERE', 'FATAL', 'CRITICAL'];
const LEVEL_RE = new RegExp(`\\b(${LEVELS.join('|')})\\b`);
/** Collapse the parts of a message that change (numbers, ids, addresses) so repeats group together. */
export const messageShape = (m: string) => m.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>').replace(/\b0x[0-9a-f]+\b/gi, '<hex>').replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '<ip>').replace(/\b\d+(\.\d+)?\b/g, '<n>').replace(/\s+/g, ' ').trim();
export function analyseAppLog(text: string, topN: number): { text: string; lines: number } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) throw new ToolError('Paste the log text.');
  const lv = lines.map((l) => { const m = LEVEL_RE.exec(l); return m ? (m[1] === 'WARNING' ? 'WARN' : m[1] === 'SEVERE' || m[1] === 'CRITICAL' ? 'FATAL' : m[1]) : ''; });
  const counts = top(lv.filter(Boolean).map((x) => ({ x })), (e) => e.x, 10);
  const bad = lines.filter((_, i) => ['ERROR', 'FATAL', 'WARN'].includes(lv[i]));
  const stamp = /(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/;
  const byHour = new Map<string, number>();
  for (const l of lines) { const s = stamp.exec(l); if (s) byHour.set(`${s[1]} ${s[2]}:00`, (byHour.get(`${s[1]} ${s[2]}:00`) ?? 0) + 1); }
  const sec = (t: string, rows: [string, number][]) => `${t}\n${rows.map(([k, v]) => `  ${String(v).padStart(7)}  ${k}`).join('\n') || '  (none)'}`;
  const msg = (l: string) => messageShape(l.replace(stamp, '').replace(/^[\s\[\]:,.\-T+Z0-9]*/, '').replace(LEVEL_RE, '').replace(/^[\s\]:\-]+/, ''));
  return { lines: lines.length, text: [`Lines: ${lines.length}   With a log level: ${lv.filter(Boolean).length}`, '', sec('Levels', counts), '', sec(`Most repeated warnings and errors`, top(bad, msg, topN)), '', byHour.size ? sec('Lines per hour', [...byHour].sort().slice(0, 48)) : 'No ISO timestamps (2026-03-01 12:30:00) were found, so there is no timeline.'].join('\n') };
}

// ── Simulation and resampling ──
/** A small, repeatable random generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function bootstrap(data: number[], stat: string, reps: number, level: number, seed: number): { estimate: number; low: number; high: number; se: number } {
  if (data.length < 2) throw new ToolError('Bootstrapping needs at least 2 values.');
  const r = rng(seed), f = stat === 'median' ? (a: number[]) => quantile([...a].sort((x, y) => x - y), 0.5) : stat === 'sd' ? sd : mean;
  const est: number[] = [];
  for (let i = 0; i < reps; i++) est.push(f(Array.from({ length: data.length }, () => data[Math.floor(r() * data.length)])));
  est.sort((a, b) => a - b);
  const a = (1 - level) / 2;
  return { estimate: f(data), low: quantile(est, a), high: quantile(est, 1 - a), se: sd(est) };
}
export function monteCarloPi(points: number, seed: number): { estimate: number; inside: number; error: number } {
  const r = rng(seed);
  let inside = 0;
  for (let i = 0; i < points; i++) { const x = r(), y = r(); if (x * x + y * y <= 1) inside++; }
  const est = (4 * inside) / points;
  return { estimate: est, inside, error: Math.abs(est - Math.PI) };
}
/** Simulate rolling `dice` dice with `sides` sides `trials` times, returning the share of each total. */
export function diceDistribution(dice: number, sides: number, trials: number, seed: number): { total: number; share: number; exact: number }[] {
  const r = rng(seed), counts = new Map<number, number>();
  for (let t = 0; t < trials; t++) { let s = 0; for (let d = 0; d < dice; d++) s += 1 + Math.floor(r() * sides); counts.set(s, (counts.get(s) ?? 0) + 1); }
  // exact probabilities by convolution
  let dist = new Map<number, number>([[0, 1]]);
  for (let d = 0; d < dice; d++) { const next = new Map<number, number>(); for (const [s, p] of dist) for (let f = 1; f <= sides; f++) next.set(s + f, (next.get(s + f) ?? 0) + p / sides); dist = next; }
  return [...dist].sort((a, b) => a[0] - b[0]).map(([total, exact]) => ({ total, exact, share: (counts.get(total) ?? 0) / trials }));
}
export function sampleRows<T>(items: T[], n: number, seed: number, replace: boolean): T[] {
  if (!items.length) throw new ToolError('Paste the list to sample from, one item per line.');
  if (!replace && n > items.length) throw new ToolError(`You asked for ${n} items but the list has only ${items.length}. Ask for fewer, or allow repeats.`);
  const r = rng(seed);
  if (replace) return Array.from({ length: n }, () => items[Math.floor(r() * items.length)]);
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
