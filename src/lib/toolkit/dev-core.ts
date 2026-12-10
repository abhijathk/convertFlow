import { ToolError } from './define';

export const utf8 = (s: string) => new TextEncoder().encode(s);
export const unutf8 = (b: Uint8Array) => new TextDecoder('utf-8', { fatal: false }).decode(b);

export function b64enc(s: string, url = false): string {
  let bin = ''; for (const b of utf8(s)) bin += String.fromCharCode(b);
  const r = btoa(bin);
  return url ? r.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : r;
}
export function b64dec(s: string): string {
  const t = s.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  try { return unutf8(Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), c => c.charCodeAt(0))); }
  catch { throw new ToolError('That is not valid Base64.'); }
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function b32enc(s: string): string {
  let bits = '', out = '';
  for (const b of utf8(s)) bits += b.toString(2).padStart(8, '0');
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out + '='.repeat((8 - (out.length % 8)) % 8);
}
export function b32dec(s: string): string {
  const t = s.toUpperCase().replace(/=+$/, '').replace(/\s/g, '');
  let bits = '';
  for (const ch of t) { const i = B32.indexOf(ch); if (i < 0) throw new ToolError(`Invalid Base32 character "${ch}".`); bits += i.toString(2).padStart(5, '0'); }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return unutf8(Uint8Array.from(bytes));
}

export const toHex = (s: string, sep = ' ') => [...utf8(s)].map(b => b.toString(16).padStart(2, '0')).join(sep);
export function fromHex(s: string): string {
  const t = s.replace(/0x/gi, '').replace(/[\s,:-]+/g, '');
  if (!/^[0-9a-fA-F]*$/.test(t) || t.length % 2) throw new ToolError('Hex input must contain pairs of 0–9 and a–f.');
  return unutf8(Uint8Array.from(t.match(/../g) ?? [], h => parseInt(h, 16)));
}
export const toBase = (s: string, base: number, pad: number, sep = ' ') => [...utf8(s)].map(b => b.toString(base).padStart(pad, '0')).join(sep);
export function fromBase(s: string, base: number): string {
  const parts = s.trim().split(/[\s,]+/).filter(Boolean);
  const valid = base === 2 ? /^[01]+$/ : /^[0-7]+$/;
  return unutf8(Uint8Array.from(parts.map(p => { if (!valid.test(p)) throw new ToolError(`"${p}" is not valid base ${base}.`); return parseInt(p, base); })));
}

const MORSE: Record<string, string> = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '@': '.--.-.', "'": '.----.' };
const UNMORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
export const toMorse = (s: string) => s.toLowerCase().split(/\n/).map(l => l.split(/\s+/).filter(Boolean).map(w => [...w].map(c => MORSE[c] ?? '?').join(' ')).join(' / ')).join('\n');
export const fromMorse = (s: string) => s.split(/\n/).map(l => l.split(/\s*\/\s*|\s{3,}/).map(w => w.trim().split(/\s+/).filter(Boolean).map(c => UNMORSE[c] ?? '?').join('')).join(' ')).join('\n');

export const rot = (s: string, n: number) => s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + n + 26 * 10) % 26) + b); });

// ── IP / CIDR ────────────────────────────────────────────────────────────
export function ipToInt(ip: string): number {
  const p = ip.trim().split('.');
  if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || Number(x) > 255)) throw new ToolError(`"${ip}" is not a valid IPv4 address.`);
  return ((Number(p[0]) << 24) | (Number(p[1]) << 16) | (Number(p[2]) << 8) | Number(p[3])) >>> 0;
}
export const intToIp = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
export function parseCidr(s: string): { ip: number; prefix: number } {
  const [a, b] = s.trim().split('/');
  const prefix = b === undefined ? 32 : Number(b);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) throw new ToolError('Prefix must be between 0 and 32.');
  return { ip: ipToInt(a), prefix };
}
export const maskOf = (p: number) => (p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0);
export function subnetInfo(cidr: string) {
  const { ip, prefix } = parseCidr(cidr), mask = maskOf(prefix), net = (ip & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
  const total = 2 ** (32 - prefix);
  return { net, bc, mask, wildcard: ~mask >>> 0, prefix, total, usable: prefix >= 31 ? total : Math.max(0, total - 2), first: prefix >= 31 ? net : net + 1, last: prefix >= 31 ? bc : bc - 1 };
}
export function rangeToCidrs(a: number, b: number): string[] {
  if (a > b) throw new ToolError('Start address must not be after the end address.');
  const out: string[] = [];
  while (a <= b) {
    let size = a === 0 ? 2 ** 32 : a & -a;
    while (a + size - 1 > b) size /= 2;
    out.push(`${intToIp(a)}/${32 - Math.log2(size)}`);
    a += size; if (a > 0xffffffff) break;
  }
  return out;
}

// IPv6 ───────────────────────────────────────────────────────────────────
export function parseIpv6(s: string): bigint {
  let t = s.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*/, '');
  const v4 = t.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) { const n = ipToInt(v4[1]); t = t.replace(v4[1], `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`); }
  const [head, tail, extra] = t.split('::');
  if (extra !== undefined) throw new ToolError('An IPv6 address can contain "::" only once.');
  const h = head ? head.split(':') : [], tl = tail !== undefined && tail ? tail.split(':') : [];
  const fill = 8 - h.length - tl.length;
  if ((tail === undefined && h.length !== 8) || fill < (tail === undefined ? 0 : 1)) throw new ToolError('Not a valid IPv6 address.');
  const groups = [...h, ...Array(tail === undefined ? 0 : fill).fill('0'), ...tl];
  if (groups.length !== 8 || groups.some(g => !/^[0-9a-f]{1,4}$/.test(g))) throw new ToolError('Not a valid IPv6 address.');
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g, 16)), 0n);
}
export const ipv6Groups = (n: bigint) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt((7 - i) * 16)) & 0xffffn));
export function ipv6Short(n: bigint): string {
  const g = ipv6Groups(n).map(x => x.toString(16));
  let best = -1, bl = 0;
  for (let i = 0; i < 8;) { if (g[i] === '0') { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > bl && j - i > 1) { best = i; bl = j - i; } i = j; } else i++; }
  return best < 0 ? g.join(':') : `${g.slice(0, best).join(':')}::${g.slice(best + bl).join(':')}`;
}

// ── cron ─────────────────────────────────────────────────────────────────
const FIELD_NAMES = ['minute', 'hour', 'day of month', 'month', 'day of week'];
const RANGES: [number, number][] = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 6]];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function expandField(f: string, i: number): Set<number> {
  const [lo, hi] = RANGES[i], out = new Set<number>();
  const alias = (x: string) => { if (i === 3) { const k = MONTHS.findIndex(m => m.slice(0, 3).toLowerCase() === x.toLowerCase()); if (k >= 0) return String(k + 1); } if (i === 4) { const k = DAYS.findIndex(d => d.slice(0, 3).toLowerCase() === x.toLowerCase()); if (k >= 0) return String(k); } return x; };
  for (const part of f.split(',')) {
    const [rng, stepS] = part.split('/'); const step = stepS === undefined ? 1 : Number(stepS);
    if (!Number.isInteger(step) || step < 1) throw new ToolError(`Bad step in "${part}".`);
    let a: number, b: number;
    if (rng === '*' || rng === '?') [a, b] = [lo, hi];
    else if (rng.includes('-')) { const [x, y] = rng.split('-'); a = Number(alias(x)); b = Number(alias(y)); }
    else { a = Number(alias(rng)); b = stepS === undefined ? a : hi; }
    if (i === 4) { if (a === 7) a = 0; if (b === 7) b = 6 + (a === 0 && rng.includes('-') ? 1 : 0); }
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < lo || b > (i === 4 ? 7 : hi) || a > b) throw new ToolError(`Value out of range for ${FIELD_NAMES[i]}: "${part}" (allowed ${lo}–${hi}).`);
    for (let v = a; v <= b; v += step) out.add(i === 4 && v === 7 ? 0 : v);
  }
  return out;
}
export function parseCron(expr: string): Set<number>[] {
  const alias: Record<string, string> = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
  const t = (alias[expr.trim().toLowerCase()] ?? expr).trim().split(/\s+/);
  if (t.length !== 5) throw new ToolError('Use 5 fields: minute hour day-of-month month day-of-week.');
  return t.map((f, i) => expandField(f, i));
}
export function describeCron(expr: string): string {
  const f = parseCron(expr), raw = (alias => (alias[expr.trim().toLowerCase()] ?? expr).trim().split(/\s+/))({ '@hourly': '0 * * * *', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@weekly': '0 0 * * 0', '@monthly': '0 0 1 * *', '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *' } as Record<string, string>);
  const list = (s: Set<number>, fn: (n: number) => string) => [...s].sort((a, b) => a - b).map(fn).join(', ');
  // Contiguous runs read better as ranges: 1,2,3,4,5 → "Monday to Friday", 9…17 → "9–17".
  const runs = (s: Set<number>) => { const a = [...s].sort((x, y) => x - y), out: [number, number][] = []; for (const n of a) { const last = out[out.length - 1]; if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]); } return out; };
  const ranged = (s: Set<number>, fn: (n: number) => string, sep = ' to ') => runs(s).map(([a, b]) => (a === b ? fn(a) : b === a + 1 ? `${fn(a)}, ${fn(b)}` : `${fn(a)}${sep}${fn(b)}`)).join(', ');
  const p2 = (n: number) => String(n).padStart(2, '0');
  const time = raw[0] !== '*' && !raw[0].includes('/') && raw[1] !== '*' && !raw[1].includes('/')
    ? `At ${list(f[1], h => p2(h)).split(', ').flatMap(h => list(f[0], m => `${h}:${p2(m)}`).split(', ')).join(', ')}`
    : `${raw[0] === '*' ? 'Every minute' : raw[0].startsWith('*/') ? `Every ${raw[0].slice(2)} minutes` : `At minute ${list(f[0], String)}`}${raw[1] === '*' ? '' : raw[1].startsWith('*/') ? `, every ${raw[1].slice(2)} hours` : (() => { const r = runs(f[1]); return r.length === 1 && r[0][0] !== r[0][1] ? `, between ${p2(r[0][0])}:00 and ${p2(r[0][1])}:59` : `, during hour${f[1].size > 1 ? 's' : ''} ${ranged(f[1], h => `${p2(h)}:00`, '–')}`; })()}`;
  const dom = raw[2] === '*' || raw[2] === '?' ? '' : ` on day ${ranged(f[2], String, '–')} of the month`;
  const mon = raw[3] === '*' ? '' : ` in ${ranged(f[3], n => MONTHS[n - 1])}`;
  const dow = raw[4] === '*' || raw[4] === '?' ? '' : ` on ${ranged(f[4], n => DAYS[n])}`;
  const both = dom && dow ? ' (either condition)' : '';
  return time + dom + (dom && dow ? ' or' : '') + dow + both + mon;
}
export function nextCronRuns(expr: string, count: number, from = new Date()): Date[] {
  const [mi, hr, dom, mo, dw] = parseCron(expr);
  const raw = expr.trim().split(/\s+/), domStar = raw[2] === '*' || raw[2] === '?', dowStar = raw[4] === '*' || raw[4] === '?';
  const out: Date[] = []; const d = new Date(from); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1);
  for (let i = 0; i < 366 * 24 * 60 * 5 && out.length < count; i++, d.setMinutes(d.getMinutes() + 1)) {
    if (!mo.has(d.getMonth() + 1) || !hr.has(d.getHours()) || !mi.has(d.getMinutes())) continue;
    const a = dom.has(d.getDate()), b = dw.has(d.getDay());
    if (domStar && dowStar ? true : domStar ? b : dowStar ? a : a || b) out.push(new Date(d));
  }
  return out;
}

// ── Semver ───────────────────────────────────────────────────────────────
export interface Semver { major: number; minor: number; patch: number; pre: string[]; build: string }
export function parseSemver(v: string): Semver {
  const m = v.trim().replace(/^v/i, '').match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/);
  if (!m) throw new ToolError(`"${v.trim()}" is not a valid semantic version (expected MAJOR.MINOR.PATCH).`);
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [], build: m[5] ?? '' };
}
export function cmpSemver(a: Semver, b: Semver): number {
  for (const k of ['major', 'minor', 'patch'] as const) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (!a.pre.length || !b.pre.length) return a.pre.length === b.pre.length ? 0 : a.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i];
    if (x === undefined) return -1; if (y === undefined) return 1;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    if (nx && ny) { if (+x !== +y) return +x < +y ? -1 : 1; } else if (nx !== ny) return nx ? -1 : 1; else if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}
export const showSemver = (s: Semver) => `${s.major}.${s.minor}.${s.patch}${s.pre.length ? '-' + s.pre.join('.') : ''}${s.build ? '+' + s.build : ''}`;

// ── Formatters ───────────────────────────────────────────────────────────
const SQL_KW = ['select', 'from', 'where', 'group by', 'order by', 'having', 'limit', 'offset', 'insert into', 'values', 'update', 'set', 'delete from', 'left join', 'right join', 'inner join', 'full join', 'cross join', 'join', 'union all', 'union', 'on', 'and', 'or', 'as', 'in', 'not', 'null', 'is', 'like', 'between', 'case', 'when', 'then', 'else', 'end', 'distinct', 'create table', 'alter table', 'drop table', 'desc', 'asc', 'exists', 'with'];
export function sqlTokens(sql: string): string[] {
  const t: string[] = []; const re = /('(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|--[^\n]*|\/\*[\s\S]*?\*\/|[A-Za-z_][\w$.]*|\d+(?:\.\d+)?|<>|<=|>=|!=|\|\||[(),;*=<>+\-/%.]|\S)/g;
  let m; while ((m = re.exec(sql))) t.push(m[0]); return t;
}
export function sqlFormat(sql: string, upper = true, indent = '  '): string {
  const toks = sqlTokens(sql); const out: string[] = []; let depth = 0, extra = 0, line = '';
  const BREAK = new Set(['select', 'from', 'where', 'group by', 'order by', 'having', 'limit', 'offset', 'union', 'union all', 'values', 'set', 'left join', 'right join', 'inner join', 'full join', 'cross join', 'join', 'insert into', 'update', 'delete from', 'with']);
  let lineIndent = 0; // indentation fixed when a line starts, so a "(" opened later on the line doesn't shift it
  const flush = () => { if (line.trim()) out.push(indent.repeat(lineIndent) + line.trim()); line = ''; };
  const add = (t: string) => { if (!line.trim()) lineIndent = depth + extra; line += t; };
  let prevIdent = false; // previous token was a plain identifier (a function name when followed by "(")
  for (let i = 0; i < toks.length; i++) {
    let w = toks[i]; const lower = w.toLowerCase();
    const two = (toks[i + 1] ? `${lower} ${toks[i + 1].toLowerCase()}` : ''), three = toks[i + 2] ? `${two} ${toks[i + 2].toLowerCase()}` : '';
    let kw: string | undefined;
    if (SQL_KW.includes(three)) { kw = three; i += 2; } else if (SQL_KW.includes(two)) { kw = two; i += 1; } else if (SQL_KW.includes(lower)) kw = lower;
    if (kw) { w = upper ? kw.toUpperCase() : kw; if (BREAK.has(kw)) { flush(); extra = 0; } add((line ? ' ' : '') + w); if (kw === 'select' || kw === 'set' || kw === 'group by' || kw === 'order by') { flush(); extra = 1; } prevIdent = false; continue; }
    if (w === '(') { add((line && !/[(\s]$/.test(line) && !prevIdent ? ' ' : '') + '('); depth++; prevIdent = false; continue; }
    if (w === ')') { depth = Math.max(0, depth - 1); add(')'); prevIdent = false; continue; }
    if (w === ',') { add(','); const top = out.length ? out[out.length - 1] : ''; if (/^\s*(SELECT|select)$/.test(top) || depth === 0) { flush(); } continue; }
    if (w === ';') { add(';'); flush(); out.push(''); continue; }
    if (w.startsWith('--') || w.startsWith('/*')) { flush(); out.push(indent.repeat(depth) + w); continue; }
    add((line && !line.endsWith('(') && w !== '.' && !line.endsWith('.') ? ' ' : '') + w);
    prevIdent = /^[A-Za-z_][\w$]*$/.test(w);
  }
  flush();
  // GROUP BY / ORDER BY with a single item stay on one line ("ORDER BY a"); lists get one item per line.
  for (let i = 0; i < out.length - 1; i++) {
    const m = out[i].match(/^(\s*)(group by|order by)$/i), next = out[i + 1], after = out[i + 2];
    if (m && next.startsWith(m[1] + indent) && !next.trimEnd().endsWith(',') && (after === undefined || !after.startsWith(m[1] + indent))) { out[i] = `${out[i]} ${next.trim()}`; out.splice(i + 1, 1); }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
export function sqlMinify(sql: string): string {
  return sqlTokens(sql).filter(t => !t.startsWith('--') && !t.startsWith('/*')).reduce((acc, t, i, a) => {
    const prev = a[i - 1]; const tight = !prev || /^[(,;.]$/.test(prev) || /^[),;.]$/.test(t);
    return acc + (tight ? '' : ' ') + t;
  }, '').trim();
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'img', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr']);
export function htmlFormat(html: string, indent = '  '): string {
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+/gi;
  const out: string[] = []; let d = 0, raw: string | null = null, run = '';
  // Text and inline elements are collected into one run and written as a single line (whitespace collapsed, as browsers do).
  const flushRun = () => { const t = run.replace(/\s+/g, ' ').trim(); if (t) out.push(indent.repeat(d) + t); run = ''; };
  for (const m of html.match(re) ?? []) {
    // <pre>, <textarea>, <script> and <style> are kept exactly as written: whitespace there is significant.
    if (raw) { if (m.toLowerCase() === `</${raw}>`) { d--; raw = null; out[out.length - 1] += m; } else out[out.length - 1] += m; continue; }
    const tag = m.startsWith('<') && !m.startsWith('<!') ? m.match(/^<\/?([a-zA-Z0-9-]+)/)?.[1]?.toLowerCase() : undefined;
    if (!m.startsWith('<') || (tag && INLINE.has(tag))) { run += m; continue; }
    flushRun();
    if (m.startsWith('</')) { d = Math.max(0, d - 1); out.push(indent.repeat(d) + m); continue; }
    out.push(indent.repeat(d) + m);
    if (tag && !VOID.has(tag) && !m.endsWith('/>')) { d++; if (tag === 'script' || tag === 'style' || tag === 'pre' || tag === 'textarea') raw = tag; }
  }
  flushRun();
  // Multi-line raw blocks were appended to one entry; split them back into lines for the output.
  for (let i = 0; i < out.length; i++) if (out[i].includes('\n')) { const parts = out[i].split('\n'); out.splice(i, 1, ...parts); i += parts.length - 1; }
  // A block element whose only content is one short inline line is written on a single line: <li>One</li>.
  const lines = out, res: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(/^(\s*)<([a-zA-Z0-9-]+)(\s[^>]*)?>$/), mid = lines[i + 1], close = lines[i + 2];
    if (open && mid !== undefined && close !== undefined && close.trim() === `</${open[2]}>` && !/^\s*<(?!\/?(?:a|abbr|b|br|code|em|i|img|kbd|mark|small|span|strong|sub|sup|u)\b)/i.test(mid) && open[0].length + mid.trim().length + close.trim().length <= 110 && !['script', 'style', 'pre', 'textarea'].includes(open[2].toLowerCase())) {
      res.push(`${lines[i]}${mid.trim()}${close.trim()}`); i += 2;
    } else res.push(lines[i]);
  }
  return res.join('\n');
}
export function htmlMinify(html: string): string {
  const keep: string[] = [];
  let s = html.replace(/<(pre|script|style|textarea)[\s\S]*?<\/\1>/gi, m => { keep.push(m); return `\u0000${keep.length - 1}\u0000`; });
  s = s.replace(/<!--(?!\[if)[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').replace(/\s*\n\s*/g, '').trim();
  return s.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => keep[+i]);
}
export function cssFormat(css: string, indent = '  '): string {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, m => m), out: string[] = []; let d = 0, buf = '';
  const push = (t: string) => { if (t.trim()) out.push(indent.repeat(d) + t.trim()); };
  let str: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (str) { buf += c; if (c === str && s[i - 1] !== '\\') str = null; continue; }
    if (c === '"' || c === "'") { str = c; buf += c; continue; }
    if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); const end = e < 0 ? s.length : e + 2; push(buf); buf = ''; push(s.slice(i, end)); i = end - 1; continue; }
    if (c === '{') { push(buf.replace(/\s+/g, ' ') + ' {'); buf = ''; d++; }
    else if (c === '}') { if (buf.trim()) push(buf.replace(/\s*:\s*/, ': ').trim() + ';'); buf = ''; d = Math.max(0, d - 1); push('}'); if (d === 0) out.push(''); }
    else if (c === ';') { push(buf.replace(/\s*:\s*/, ': ') + ';'); buf = ''; }
    else buf += c;
  }
  push(buf);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
export function cssMinify(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{};,>~+])\s*/g, '$1').replace(/([{;][\w-]+)\s*:\s*/g, '$1:').replace(/;}/g, '}').trim();
}

export function xmlFormat(xml: string, indent = '  '): string {
  const toks = xml.replace(/>\s+</g, '><').match(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[^>]+>|[^<]+/g) ?? [];
  const out: string[] = []; let d = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t.startsWith('<') || t.startsWith('<!') || t.startsWith('<?')) { out.push(indent.repeat(d) + t.trim()); continue; }
    if (t.startsWith('</')) { d = Math.max(0, d - 1); out.push(indent.repeat(d) + t); continue; }
    if (t.endsWith('/>')) { out.push(indent.repeat(d) + t); continue; }
    // <a>text</a> on a single line
    if (toks[i + 1] && !toks[i + 1].startsWith('<') && toks[i + 2]?.startsWith('</')) { out.push(indent.repeat(d) + t + toks[i + 1].trim() + toks[i + 2]); i += 2; continue; }
    out.push(indent.repeat(d) + t); d++;
  }
  return out.join('\n');
}
export function xmlValidate(xml: string): string | null {
  const stack: string[] = [];
  const re = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  const stripped = xml.replace(re, '');
  if (/[<>]/.test(stripped.replace(/&[a-z]+;/g, ''))) {
    const line = xml.slice(0, xml.indexOf(stripped.match(/[<>]/)![0])).split('\n').length;
    if (/</.test(stripped)) return `Malformed tag or stray "<" near line ${line}.`;
  }
  let m: RegExpExecArray | null; re.lastIndex = 0; let roots = 0;
  while ((m = re.exec(xml))) {
    if (!m[2]) continue;
    const line = xml.slice(0, m.index).split('\n').length;
    if (m[1]) { const top = stack.pop(); if (top !== m[2]) return `Line ${line}: </${m[2]}> closes ${top ? `<${top}>` : 'nothing'}.`; }
    else if (m[4] !== '/') stack.push(m[2]);
    if (!stack.length && (m[4] === '/' || m[1])) roots++;
  }
  if (stack.length) return `Unclosed element <${stack[stack.length - 1]}>.`;
  if (roots > 1) return 'Document has more than one root element.';
  if (roots === 0) return 'No root element found.';
  return null;
}
