import { parseCsv } from './data-core';
export type Table = string[][];
export function check(t: Table) {
  const [h, ...rows] = t;
  if (!h?.length || h.some((v) => !v.trim()) || new Set(h).size !== h.length)
    throw Error('Provide unique, non-empty column names.');
  const i = rows.findIndex((r) => r.length !== h.length);
  if (i >= 0) throw Error('Wrong column count on row ' + (i + 2));
  return t;
}
export function jsonRows(text: string) {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map((line, i) => {
      const obj = JSON.parse(line);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error('Expected object on line ' + (i + 1));
      const row = new Map<string, string>();
      function flatten(value: unknown, path: string) {
        if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length) {
          for (const [k, v] of Object.entries(value))
            flatten(v, path + '/' + k.replaceAll('~', '~0').replaceAll('/', '~1'));
        } else row.set(path.slice(1), typeof value === 'object' && value ? JSON.stringify(value) : String(value ?? ''));
      }
      flatten(obj, '');
      return row;
    });
  const h = [...new Set(rows.flatMap((r) => [...r.keys()]))];
  return check([h, ...rows.map((r) => h.map((k) => r.get(k) ?? ''))]);
}
export async function readTable(file: File, sheet = 1) {
  if (/\.(xlsx?|xls|ods)$/i.test(file.name)) {
    const x = await import('xlsx');
    const book = x.read(await file.arrayBuffer(), { sheets: sheet - 1 });
    const ws = book.Sheets[book.SheetNames[sheet - 1]];
    if (!ws) throw Error('Sheet ' + sheet + ' missing in ' + file.name);
    return check(x.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: '', blankrows: false }));
  }
  const text = await file.text();
  return /\.(jsonl|ndjson)$/i.test(file.name)
    ? jsonRows(text)
    : check(parseCsv(text, /\.tsv$/i.test(file.name) ? '\t' : ','));
}
function index(h: string[], key: string) {
  const i = h.indexOf(key);
  if (i < 0) throw Error('Missing column ' + key);
  return i;
}
export function compare(a: Table, b: Table, keys: string[]) {
  if (!keys.length) throw Error('Choose at least one key.');
  function group([h, ...rows]: Table) {
    const m = new Map<string, string[][]>(),
      cols = keys.map((k) => index(h, k));
    for (const r of rows) {
      const id = JSON.stringify(cols.map((i) => r[i]));
      if (!m.has(id)) m.set(id, []);
      m.get(id)!.push(r);
    }
    return m;
  }
  const x = group(a),
    y = group(b),
    cols = [...new Set([...a[0], ...b[0]])];
  const result = [['Change', 'Key', 'Column', 'Before', 'After']];
  for (const k of new Set([...x.keys(), ...y.keys()])) {
    const l = x.get(k) ?? [],
      r = y.get(k) ?? [];
    const describe = (rows: Table, h: string[]) =>
      JSON.stringify(rows.map((row) => Object.fromEntries(h.map((c, i) => [c, row[i]]))));
    if (l.length > 1 || r.length > 1 || JSON.parse(k).some((v: string) => !v.trim()) || !l.length || !r.length) {
      const status =
        l.length > 1 || r.length > 1 || JSON.parse(k).some((v: string) => !v.trim())
          ? 'Ambiguous'
          : l.length
            ? 'Removed'
            : 'Added';
      result.push([status, k, '', describe(l, a[0]), describe(r, b[0])]);
      continue;
    }
    for (const c of cols) {
      const old = l[0][a[0].indexOf(c)],
        next = r[0][b[0].indexOf(c)];
      if (old !== next) result.push(['Modified', k, c, old ?? '[missing column]', next ?? '[missing column]']);
    }
  }
  return result;
}
const numeric = (v: string) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim()) && Number.isFinite(Number(v));
export function pivot(
  [h, ...rows]: Table,
  row: string,
  col: string,
  value: string,
  op: string,
  filter: string,
  match: string,
) {
  const i = index(h, row),
    j = col ? index(h, col) : -1,
    v = op === 'Count' ? -1 : index(h, value);
  if (filter) {
    const f = index(h, filter);
    rows = rows.filter((r) => r[f] === match);
  }
  const groups = new Map<string | null, Map<string | null, number[]>>(),
    cols = new Set<string | null>();
  for (const r of rows) {
    if (j >= 0) cols.add(r[j]);
    for (const key of [r[i], null]) {
      if (!groups.has(key)) groups.set(key, new Map());
      const bucket = groups.get(key)!;
      for (const c of j >= 0 ? [r[j], null] : [null]) {
        if (!bucket.has(c)) bucket.set(c, [0, 0]);
        if (v >= 0 && !r[v].trim()) continue;
        if (v >= 0 && !numeric(r[v])) throw Error('Expected number in ' + value + ' · ' + r[v]);
        const agg = bucket.get(c)!;
        agg[0]++;
        agg[1] += v < 0 ? 1 : Number(r[v]);
      }
    }
  }
  cols.add(null);
  const label = (s: string | null) => (s === null ? 'Grand total' : s || '(blank)');
  const result = [[row, ...Array.from(cols, label)]];
  for (const k of groups.keys()) if (k !== null) result.push(line(k));
  result.push(line(null));
  return result;
  function line(k: string | null) {
    return [
      label(k),
      ...Array.from(cols, (c) => {
        const [n, s] = groups.get(k)?.get(c) ?? [0, 0];
        return op === 'Average' ? (n ? String(s / n) : '') : String(s);
      }),
    ];
  }
}
export function validate([h, ...rows]: Table, source: string) {
  const rules = JSON.parse(source);
  if (!rules || typeof rules !== 'object' || Array.isArray(rules) || !Object.keys(rules).length)
    throw Error('Provide rules keyed by column.');
  const report = [['Row', 'Column', 'Error', 'Value']];
  for (const [key, r] of Object.entries(rules) as [string, Record<string, unknown>][]) {
    const i = index(h, key),
      seen = new Map<string, number>();
    if (
      !r ||
      typeof r !== 'object' ||
      Array.isArray(r) ||
      Object.entries(r).some(([k, v]) => {
        if (['required', 'unique'].includes(k)) return typeof v !== 'boolean';
        if (['min', 'max'].includes(k)) return !Number.isFinite(v);
        if (k === 'allowed') return !Array.isArray(v);
        return k !== 'type' || !['number', 'integer', 'boolean', 'email', 'string'].includes(String(v));
      }) ||
      Number(r.min) > Number(r.max)
    )
      throw Error('Invalid rules for ' + key);
    rows.forEach((row, n) => {
      const val = row[i],
        fail = (msg: string) => report.push([String(n + 2), key, msg, val]);
      if (!val.trim()) {
        if (r.required) fail('Required');
        return;
      }
      if (r.unique && seen.has(val)) fail('Duplicates row ' + seen.get(val));
      else seen.set(val, n + 2);
      if (Array.isArray(r.allowed) && !r.allowed.map(String).includes(val)) fail('Outside allowed list');
      if (r.type === 'boolean' && !/^(true|false)$/i.test(val)) fail('Expected boolean');
      if (r.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val)) fail('Expected email');
      if (['number', 'integer'].includes(String(r.type)) || r.min != null || r.max != null) {
        if (!numeric(val) || (r.type === 'integer' && !Number.isInteger(+val)))
          fail('Expected ' + (r.type ?? 'number'));
        else if (+val < Number(r.min) || +val > Number(r.max)) fail('Outside range');
      }
    });
  }
  return report;
}
export function merge(tables: Table[]) {
  const h = [...new Set(tables.flatMap((t) => t[0]))];
  const rows = tables.flatMap(([head, ...data]) => {
    const ids = h.map((k) => head.indexOf(k));
    return data.map((r) => ids.map((i) => r[i] ?? ''));
  });
  const conflicts = h.filter((_, i) => new Set(rows.filter((r) => r[i].trim()).map((r) => numeric(r[i]))).size > 1);
  return { table: [h, ...rows], conflicts };
}
export function split([h, ...rows]: Table, col: string, size: number) {
  if (!rows.length || (!col && (!Number.isInteger(size) || size < 1)))
    throw Error('Provide rows and a positive whole row limit.');
  const parts = new Map<string, Table>(),
    i = col ? index(h, col) : -1;
  rows.forEach((r, n) => {
    const key = i < 0 ? String(Math.floor(n / size) + 1) : r[i];
    if (!parts.has(key)) parts.set(key, [h]);
    parts.get(key)!.push(r);
  });
  return parts;
}
