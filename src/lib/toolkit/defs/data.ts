import { consumer as c, dev, sel, num, txt, chk, fmt, ToolError } from '../define';
import type { ToolDef, ToolOutput } from '../types';
import { escapeHtml } from '../text-core';
import {
  parseCsv, toCsv, delimOf, rowsToObjects, inferValue, parseJson, flatten, unflatten, sortKeys, jsonPath, jsonDiff, jsonToTs,
  inferJsonSchema, sqlIdent, sqlVal, nums, mean, percentile, variance,
} from '../data-core';
import YAML from 'yaml';
import { combine, member } from '../combine';

const D = 'data' as const;
const CSV = 'name,age,city,score\nAda,36,London,91.5\nGrace,45,New York,88\nLinus,54,Portland,\nAda,36,London,91.5\nAlan,41,"Wilmslow, UK",79';
const JSON_SAMPLE = '{"user":{"name":"Ada","tags":["math","code"],"address":{"city":"London","zip":"N1"}},"active":true,"score":91.5}';
const delimOpt = sel('delim', 'Delimiter', [['auto', 'Auto-detect'], [',', 'Comma'], [';', 'Semicolon'], ['tab', 'Tab'], ['|', 'Pipe']]);
const headerOpt = chk('header', 'First row is a header', true);
const LIVE = { live: true } as const;

type Opts = Record<string, string | number | boolean>;
const read = (s: string, o: Opts) => {
  const d = delimOf(String(o.delim ?? 'auto'), s);
  const rows = parseCsv(s, d);
  if (!rows.length) throw new ToolError('Nothing to read — paste some CSV first.');
  return { rows, d, header: o.header !== false };
};
const outDelim = (k: string) => (k === 'tab' ? '\t' : k);

function htmlTable(rows: string[][], header: boolean, max = 200): string {
  const head = header ? rows[0] : rows[0].map((_, i) => `col ${i + 1}`);
  const body = (header ? rows.slice(1) : rows).slice(0, max);
  return `<table><thead><tr>${head.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${head.map((_, i) => `<td>${escapeHtml(r[i] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>${(header ? rows.length - 1 : rows.length) > max ? `<p>Showing first ${max} rows.</p>` : ''}`;
}

const mdTable = (rows: string[][]) => {
  const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const w = rows[0].length;
  return [rows[0], Array(w).fill('---'), ...rows.slice(1)].map(r => `| ${Array.from({ length: w }, (_, i) => esc(r[i] ?? '')).join(' | ')} |`).join('\n');
};

// ── CSV conversion ───────────────────────────────────────────────────────
const csvToJson = c(D, {
  id: 'csv-to-json', name: 'CSV to JSON', icon: 'braces', ...LIVE, example: CSV, filename: 'data.json',
  description: 'Convert CSV to a JSON array with automatic number and boolean detection.',
  keywords: ['convert', 'spreadsheet'],
  options: [delimOpt, headerOpt, chk('types', 'Detect numbers & booleans', true), sel('shape', 'Output', [['array', 'Array of objects'], ['lines', 'JSON Lines (one per row)'], ['columns', 'Object of columns']]), num('indent', 'Indent', 2, 0, 8)],
  run: (s, o) => {
    const { rows, header } = read(s, o);
    const objs = rowsToObjects(rows, header).map(r => (o.types ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, inferValue(v)])) : r));
    const ind = Number(o.indent);
    const text = o.shape === 'lines' ? objs.map(x => JSON.stringify(x)).join('\n')
      : o.shape === 'columns' ? JSON.stringify(Object.fromEntries(Object.keys(objs[0] ?? {}).map(k => [k, objs.map(r => (r as Record<string, unknown>)[k])])), null, ind || undefined)
      : JSON.stringify(objs, null, ind || undefined);
    return { text, stats: [['Rows', String(objs.length)], ['Columns', String(Object.keys(objs[0] ?? {}).length)]] };
  },
});

const jsonToCsv = c(D, {
  id: 'json-to-csv', name: 'JSON to CSV', icon: 'table', ...LIVE, filename: 'data.csv',
  example: '[{"name":"Ada","tags":["a","b"],"address":{"city":"London"}},{"name":"Grace","address":{"city":"NYC"},"extra":1}]',
  description: 'Turn a JSON array into CSV. Nested objects become dotted columns.',
  options: [sel('delim', 'Delimiter', [[',', 'Comma'], [';', 'Semicolon'], ['tab', 'Tab'], ['|', 'Pipe']]), chk('flat', 'Flatten nested objects', true), chk('quote', 'Quote every field')],
  run: (s, o) => {
    let v = parseJson(s);
    if (!Array.isArray(v)) v = v && typeof v === 'object' ? (Object.values(v).find(Array.isArray) ?? [v]) : (() => { throw new ToolError('Expected a JSON array of objects.'); })();
    const rows = (v as unknown[]).map(r => (r && typeof r === 'object' && !Array.isArray(r) ? (o.flat ? flatten(r) : (r as Record<string, unknown>)) : { value: r }));
    const keys = [...new Set(rows.flatMap(r => Object.keys(r)))];
    return { text: toCsv([keys, ...rows.map(r => keys.map(k => r[k]))], outDelim(String(o.delim)), !!o.quote), stats: [['Rows', String(rows.length)], ['Columns', String(keys.length)]] };
  },
});

const delimConverter = c(D, {
  id: 'csv-delimiter-converter', name: 'CSV Delimiter Converter', icon: 'swap', ...LIVE, example: CSV, description: 'Change the separator of a CSV file — comma, semicolon, tab or pipe.',
  options: [sel('from', 'From', [['auto', 'Auto-detect'], [',', 'Comma'], [';', 'Semicolon'], ['tab', 'Tab'], ['|', 'Pipe']]), sel('to', 'To', [[';', 'Semicolon'], [',', 'Comma'], ['tab', 'Tab'], ['|', 'Pipe']])],
  run: (s, o) => { const rows = parseCsv(s, delimOf(String(o.from), s)); return toCsv(rows, outDelim(String(o.to))); },
});

// ── CSV inspection & cleaning ────────────────────────────────────────────
const csvValidator = c(D, {
  id: 'csv-validator', name: 'CSV Validator', icon: 'dedupe', ...LIVE, example: CSV + '\nbroken,row', description: 'Check a CSV for uneven rows, unclosed quotes, blank headers and duplicate columns.',
  options: [delimOpt],
  run: (s, o) => {
    let rows: string[][];
    const d = delimOf(String(o.delim), s);
    try { rows = parseCsv(s, d); } catch (e) { return { text: '✗ ' + (e as Error).message, stats: [['Valid', 'No']] }; }
    const w = rows[0]?.length ?? 0, issues: string[] = [];
    rows.forEach((r, i) => { if (r.length !== w) issues.push(`Row ${i + 1}: ${r.length} fields, expected ${w}`); });
    const heads = (rows[0] ?? []).map(h => h.trim());
    heads.forEach((h, i) => { if (!h) issues.push(`Header column ${i + 1} is blank`); });
    const dup = heads.filter((h, i) => h && heads.indexOf(h) !== i);
    if (dup.length) issues.push(`Duplicate headers: ${[...new Set(dup)].join(', ')}`);
    return { text: issues.length ? issues.join('\n') : '✓ No problems found.', stats: [['Valid', issues.length ? 'No' : 'Yes'], ['Rows', String(rows.length)], ['Columns', String(w)], ['Issues', String(issues.length)]] };
  },
});

const csvFormatter = c(D, {
  id: 'csv-formatter', name: 'CSV Formatter', icon: 'table', ...LIVE, example: 'a , b,c\n 1,"x ", 3', description: 'Normalise a CSV: trim cells, consistent quoting and line endings, aligned preview.',
  options: [delimOpt, chk('trim', 'Trim cells', true), chk('quote', 'Quote every field'), chk('align', 'Align columns for reading (not valid CSV)')],
  run: (s, o) => {
    const { rows, d } = read(s, { ...o, header: true });
    const r = rows.map(x => x.map(v => (o.trim ? v.trim() : v)));
    if (o.align) { const w = r[0].map((_, i) => Math.max(...r.map(x => (x[i] ?? '').length))); return r.map(x => x.map((v, i) => v.padEnd(w[i])).join(' | ')).join('\n'); }
    return toCsv(r, d, !!o.quote);
  },
});

type Col = { name: string; filled: number; missing: number; unique: number; numeric: boolean; min?: number; max?: number; mean?: number };
function profile(rows: string[][], header: boolean): Col[] {
  const head = header ? rows[0] : rows[0].map((_, i) => `column_${i + 1}`), body = header ? rows.slice(1) : rows;
  return head.map((name, i) => {
    const vals = body.map(r => (r[i] ?? '').trim()), filled = vals.filter(Boolean);
    const ns = filled.map(Number);
    const numeric = filled.length > 0 && ns.every(Number.isFinite);
    return { name, filled: filled.length, missing: vals.length - filled.length, unique: new Set(filled).size, numeric, ...(numeric ? { min: Math.min(...ns), max: Math.max(...ns), mean: mean(ns) } : {}) };
  });
}
const csvAnalyzer = c(D, {
  id: 'csv-analyzer', name: 'CSV Analyzer', icon: 'chart', ...LIVE, example: CSV, description: 'Profile every column: type, missing values, unique counts, min, max and mean.',
  options: [delimOpt, headerOpt],
  run: (s, o) => {
    const { rows, header } = read(s, o);
    const cols = profile(rows, header);
    const n = rows.length - (header ? 1 : 0);
    return {
      text: cols.map(x => `${x.name}\n  type: ${x.numeric ? 'number' : 'text'}   filled: ${x.filled}/${n}   missing: ${x.missing}   unique: ${x.unique}` + (x.numeric ? `\n  min ${fmt(x.min!, 4)} · max ${fmt(x.max!, 4)} · mean ${fmt(x.mean!, 4)}` : '')).join('\n\n'),
      stats: [['Rows', String(n)], ['Columns', String(cols.length)], ['Missing cells', String(cols.reduce((a, x) => a + x.missing, 0))], ['Numeric columns', String(cols.filter(x => x.numeric).length)]],
    };
  },
});

const csvMissing = c(D, {
  id: 'csv-missing', name: 'CSV Missing Values', icon: 'dedupe', ...LIVE, example: CSV, description: 'Find empty cells, or drop / fill rows that have them.',
  options: [delimOpt, headerOpt, sel('action', 'Action', [['report', 'Report empty cells'], ['drop', 'Drop rows with empty cells'], ['fill', 'Fill empty cells']]), txt('fill', 'Fill value', 'N/A')],
  run: (s, o) => {
    const { rows, d, header } = read(s, o), head = rows[0], body = header ? rows.slice(1) : rows;
    const gaps: string[] = [];
    body.forEach((r, i) => head.forEach((h, j) => { if (!(r[j] ?? '').trim()) gaps.push(`Row ${i + (header ? 2 : 1)}, ${header ? h : 'column ' + (j + 1)}`); }));
    if (o.action === 'drop') { const keep = body.filter(r => head.every((_, j) => (r[j] ?? '').trim())); return { text: toCsv(header ? [head, ...keep] : keep, d), stats: [['Rows dropped', String(body.length - keep.length)]] }; }
    if (o.action === 'fill') return { text: toCsv(header ? [head, ...body.map(r => head.map((_, j) => ((r[j] ?? '').trim() ? r[j] : String(o.fill))))] : body.map(r => head.map((_, j) => ((r[j] ?? '').trim() ? r[j] : String(o.fill)))), d), stats: [['Cells filled', String(gaps.length)]] };
    return { text: gaps.join('\n') || 'No empty cells.', stats: [['Empty cells', String(gaps.length)]] };
  },
});

const csvDuplicates = c(D, {
  id: 'csv-duplicates', name: 'CSV Duplicates', icon: 'dedupe', ...LIVE, example: CSV, description: 'Find or remove duplicate rows, by the whole row or chosen columns.',
  options: [delimOpt, headerOpt, txt('cols', 'Compare columns (names or numbers, comma separated; blank = all)'), sel('action', 'Action', [['report', 'Report duplicates'], ['remove', 'Remove duplicates']]), chk('ignoreCase', 'Ignore case', true)],
  run: (s, o) => {
    const { rows, d, header } = read(s, o), head = rows[0], body = header ? rows.slice(1) : rows;
    const sel = String(o.cols).split(',').map(x => x.trim()).filter(Boolean).map(x => (/^\d+$/.test(x) ? Number(x) - 1 : head.indexOf(x)));
    if (sel.some(i => i < 0)) throw new ToolError('One of the chosen columns was not found.');
    const idx = sel.length ? sel : head.map((_, i) => i);
    const seen = new Map<string, number>(), dupes: string[] = [], keep: string[][] = [];
    body.forEach((r, i) => {
      const k = idx.map(j => (o.ignoreCase ? (r[j] ?? '').toLowerCase() : r[j] ?? '').trim()).join('\u0001');
      if (seen.has(k)) dupes.push(`Row ${i + (header ? 2 : 1)} duplicates row ${seen.get(k)}`); else { seen.set(k, i + (header ? 2 : 1)); keep.push(r); }
    });
    return o.action === 'remove' ? { text: toCsv(header ? [head, ...keep] : keep, d), stats: [['Removed', String(dupes.length)], ['Kept', String(keep.length)]] } : { text: dupes.join('\n') || 'No duplicates.', stats: [['Duplicates', String(dupes.length)]] };
  },
});

const csvCleaner = c(D, {
  id: 'csv-cleaner', name: 'CSV Cleaner', icon: 'dedupe', ...LIVE, example: ' name , age\n Ada ,36\n\nAda ,36\n,\nGrace,  45 ', description: 'One-pass clean-up: trim cells, drop blank and duplicate rows, fix headers.',
  options: [delimOpt, chk('trim', 'Trim cells', true), chk('blank', 'Remove blank rows', true), chk('dupes', 'Remove duplicate rows', true), chk('headers', 'Tidy header names (snake_case)'), chk('collapse', 'Collapse inner whitespace', true)],
  run: (s, o) => {
    const { rows, d } = read(s, { ...o, header: true });
    let r = rows.map(x => x.map(v => { let t = v; if (o.collapse) t = t.replace(/\s+/g, ' '); return o.trim ? t.trim() : t; }));
    if (o.headers) r[0] = r[0].map(h => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
    const before = r.length;
    if (o.blank) r = r.filter(x => x.some(v => v.trim()));
    if (o.dupes) { const seen = new Set<string>(); r = r.filter(x => { const k = JSON.stringify(x); return !seen.has(k) && !!seen.add(k); }); }
    return { text: toCsv(r, d), stats: [['Rows removed', String(before - r.length)], ['Rows left', String(r.length)]] };
  },
});

const colIndex = (head: string[], ref: string): number => {
  const t = ref.trim(); const i = /^\d+$/.test(t) ? Number(t) - 1 : head.findIndex(h => h.trim().toLowerCase() === t.toLowerCase());
  if (i < 0 || i >= head.length) throw new ToolError(`Column "${ref}" not found. Available: ${head.join(', ')}`);
  return i;
};

const csvSplit = c(D, {
  id: 'csv-split-column', name: 'CSV Split Column', icon: 'swap', ...LIVE, example: 'full_name,city\nAda Lovelace,London\nGrace Brewster Hopper,NYC', description: 'Split one column into several by a separator.',
  options: [delimOpt, txt('col', 'Column (name or number)', 'full_name'), txt('sep', 'Split on', ' '), num('max', 'Max parts (0 = all)', 2, 0, 20), chk('keep', 'Keep original column')],
  run: (s, o) => {
    const { rows, d } = read(s, { ...o, header: true }), ci = colIndex(rows[0], String(o.col)), sep = String(o.sep) || ' ';
    const parts = rows.slice(1).map(r => { const p = (r[ci] ?? '').split(sep); const m = Number(o.max); return m > 0 && p.length > m ? [...p.slice(0, m - 1), p.slice(m - 1).join(sep)] : p; });
    const n = Math.max(1, ...parts.map(p => p.length));
    const names = Array.from({ length: n }, (_, i) => `${rows[0][ci]}_${i + 1}`);
    const ins = (r: string[], p: string[]) => [...r.slice(0, ci), ...(o.keep ? [r[ci]] : []), ...Array.from({ length: n }, (_, i) => p[i] ?? ''), ...r.slice(ci + 1)];
    return toCsv([ins(rows[0], names), ...rows.slice(1).map((r, i) => ins(r, parts[i]))], d);
  },
});
const csvMerge = c(D, {
  id: 'csv-merge-columns', name: 'CSV Merge Columns', icon: 'swap', ...LIVE, example: 'first,last,city\nAda,Lovelace,London\nGrace,Hopper,NYC', description: 'Join two or more columns into one.',
  options: [delimOpt, txt('cols', 'Columns to merge (comma separated)', 'first,last'), txt('sep', 'Join with', ' '), txt('name', 'New column name', 'full_name'), chk('drop', 'Remove the original columns', true)],
  run: (s, o) => {
    const { rows, d } = read(s, { ...o, header: true }), idx = String(o.cols).split(',').map(x => colIndex(rows[0], x));
    if (idx.length < 2) throw new ToolError('Pick at least two columns.');
    const first = Math.min(...idx);
    const build = (r: string[], isHead: boolean) => {
      const merged = isHead ? String(o.name) : idx.map(i => r[i] ?? '').filter(Boolean).join(String(o.sep));
      const out: string[] = [];
      r.forEach((v, i) => { if (i === first) out.push(merged); if (!(o.drop && idx.includes(i))) out.push(v); });
      return out;
    };
    return toCsv(rows.map((r, i) => build(r, i === 0)), d);
  },
});
const csvSortFilter = c(D, {
  id: 'csv-sort-filter', name: 'CSV Sort & Filter', icon: 'sort', ...LIVE, example: CSV, description: 'Sort by a column and keep only the rows that match a condition.',
  options: [delimOpt, txt('sortCol', 'Sort by column', 'age'), sel('order', 'Order', [['asc', 'Ascending'], ['desc', 'Descending']]), sel('type', 'Compare as', [['auto', 'Auto'], ['text', 'Text'], ['number', 'Number']]), txt('filterCol', 'Filter column'), sel('op', 'Condition', [['contains', 'contains'], ['equals', 'equals'], ['not', 'does not contain'], ['gt', '>'], ['lt', '<'], ['empty', 'is empty'], ['filled', 'is not empty']]), txt('value', 'Value')],
  run: (s, o) => {
    const { rows, d } = read(s, { ...o, header: true }), head = rows[0];
    let body = rows.slice(1);
    if (String(o.filterCol).trim()) {
      const fi = colIndex(head, String(o.filterCol)), v = String(o.value).toLowerCase();
      body = body.filter(r => {
        const x = (r[fi] ?? '').toLowerCase();
        switch (o.op) { case 'equals': return x === v; case 'not': return !x.includes(v); case 'gt': return parseFloat(x) > parseFloat(v); case 'lt': return parseFloat(x) < parseFloat(v); case 'empty': return !x.trim(); case 'filled': return !!x.trim(); default: return x.includes(v); }
      });
    }
    if (String(o.sortCol).trim()) {
      const si = colIndex(head, String(o.sortCol)), dir = o.order === 'desc' ? -1 : 1;
      const numeric = o.type === 'number' || (o.type === 'auto' && body.every(r => !r[si] || Number.isFinite(Number(r[si]))));
      body = [...body].sort((a, b) => dir * (numeric ? (Number(a[si]) || 0) - (Number(b[si]) || 0) : (a[si] ?? '').localeCompare(b[si] ?? '', undefined, { numeric: true })));
    }
    return { text: toCsv([head, ...body], d), stats: [['Rows shown', String(body.length)]] };
  },
});

const csvStudio = c(D, {
  id: 'csv-studio', name: 'CSV Studio', icon: 'table', ...LIVE, example: CSV, description: 'View a CSV as a table, then export it as CSV, JSON, TSV, Markdown or HTML.',
  options: [delimOpt, headerOpt, sel('out', 'Export as', [['csv', 'CSV'], ['json', 'JSON'], ['tsv', 'TSV'], ['md', 'Markdown table'], ['html', 'HTML table'], ['sql', 'SQL INSERT']])],
  run: (s, o) => {
    const { rows, header } = read(s, o);
    const text = o.out === 'json' ? JSON.stringify(rowsToObjects(rows, header).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, inferValue(v)]))), null, 2)
      : o.out === 'tsv' ? toCsv(rows, '\t') : o.out === 'md' ? mdTable(rows) : o.out === 'html' ? htmlTable(rows, header, 1e9).replace(/></g, '>\n<')
      : o.out === 'sql' ? rowsToObjects(rows, header).map(r => `INSERT INTO data (${Object.keys(r).map(sqlIdent).join(', ')}) VALUES (${Object.values(r).map(v => sqlVal(inferValue(v))).join(', ')});`).join('\n')
      : toCsv(rows, ',');
    return { text, html: htmlTable(rows, header), stats: [['Rows', String(rows.length - (header ? 1 : 0))], ['Columns', String(rows[0].length)]] };
  },
});

const csvChart = c(D, {
  id: 'csv-chart', name: 'CSV Chart', icon: 'chart', ...LIVE, example: 'month,sales\nJan,120\nFeb,180\nMar,150\nApr,210\nMay,260', description: 'Draw a bar chart from a label column and a number column.',
  options: [delimOpt, txt('label', 'Label column', '1'), txt('value', 'Value column', '2'), num('max', 'Max bars', 30, 1, 200)],
  run: (s, o) => {
    const { rows } = read(s, { ...o, header: true }), li = colIndex(rows[0], String(o.label)), vi = colIndex(rows[0], String(o.value));
    const data = rows.slice(1, 1 + Number(o.max)).map(r => ({ l: r[li] ?? '', v: Number(r[vi]) })).filter(x => Number.isFinite(x.v));
    if (!data.length) throw new ToolError('No numeric values found in that column.');
    const top = Math.max(...data.map(x => x.v), 0) || 1, bw = 28, gap = 8, H = 180, W = data.length * (bw + gap) + gap;
    const bars = data.map((x, i) => { const h = Math.max(1, (Math.max(x.v, 0) / top) * H); const X = gap + i * (bw + gap); return `<rect x="${X}" y="${H - h + 4}" width="${bw}" height="${h}" fill="currentColor" opacity=".8"><title>${escapeHtml(x.l)}: ${x.v}</title></rect><text x="${X + bw / 2}" y="${H + 18}" font-size="10" text-anchor="middle" fill="currentColor">${escapeHtml(x.l.slice(0, 5))}</text>`; }).join('');
    return { text: data.map(x => `${x.l.padEnd(12)} ${'█'.repeat(Math.round((Math.max(x.v, 0) / top) * 30))} ${x.v}`).join('\n'), html: `<svg viewBox="0 0 ${W} ${H + 26}" width="100%" style="max-width:${W * 1.6}px;color:var(--accent)" role="img" aria-label="Bar chart">${bars}</svg>`, stats: [['Bars', String(data.length)], ['Max', fmt(top, 4)], ['Total', fmt(data.reduce((a, x) => a + x.v, 0), 4)]] };
  },
});

// ── Statistics ───────────────────────────────────────────────────────────
const statsOut = (a: number[]): ToolOutput => {
  if (!a.length) throw new ToolError('Enter some numbers — separated by spaces, commas or new lines.');
  const s = [...a].sort((x, y) => x - y), m = mean(a);
  const counts = new Map<number, number>(); a.forEach(x => counts.set(x, (counts.get(x) ?? 0) + 1));
  const top = Math.max(...counts.values()), mode = top > 1 ? [...counts].filter(([, n]) => n === top).map(([k]) => k).join(', ') : 'none';
  const sd = a.length > 1 ? Math.sqrt(variance(a, true)) : 0;
  return {
    text: `Q1 ${fmt(percentile(s, 25), 6)} · median ${fmt(percentile(s, 50), 6)} · Q3 ${fmt(percentile(s, 75), 6)}\nPopulation variance ${fmt(variance(a, false), 6)}\nSample variance ${a.length > 1 ? fmt(variance(a, true), 6) : '—'}`,
    stats: [['Count', String(a.length)], ['Sum', fmt(a.reduce((x, y) => x + y, 0), 6)], ['Mean', fmt(m, 6)], ['Median', fmt(percentile(s, 50), 6)], ['Mode', mode], ['Min', fmt(s[0], 6)], ['Max', fmt(s[s.length - 1], 6)], ['Range', fmt(s[s.length - 1] - s[0], 6)], ['Std dev (sample)', fmt(sd, 6)], ['Std dev (population)', fmt(Math.sqrt(variance(a, false)), 6)]],
  };
};
const NUMS = '12, 15, 9, 22, 15, 18, 30, 7';
const statCalc = c(D, { id: 'statistics-calculator', name: 'Statistics Calculator', icon: 'calc', ...LIVE, example: NUMS, description: 'Mean, median, mode, range, variance, standard deviation and quartiles.', run: s => statsOut(nums(s)) });
const stdDev = c(D, {
  id: 'standard-deviation', name: 'Standard Deviation', icon: 'calc', ...LIVE, example: NUMS, description: 'Sample and population standard deviation, with the steps.',
  run: s => { const a = nums(s); if (a.length < 2) throw new ToolError('Need at least two numbers.'); const m = mean(a); return { text: `Mean ${fmt(m, 6)}\nSum of squared deviations ${fmt(a.reduce((t, x) => t + (x - m) ** 2, 0), 6)}\nSample variance (÷ ${a.length - 1}) ${fmt(variance(a, true), 6)}\nPopulation variance (÷ ${a.length}) ${fmt(variance(a, false), 6)}`, stats: [['Sample σ', fmt(Math.sqrt(variance(a, true)), 6)], ['Population σ', fmt(Math.sqrt(variance(a, false)), 6)], ['Count', String(a.length)]] }; },
});
const pctile = c(D, {
  id: 'percentile-calculator', name: 'Percentile Calculator', icon: 'calc', ...LIVE, example: NUMS, description: 'Find the value at any percentile, or the percentile rank of a value.',
  options: [num('p', 'Percentile (0–100)', 90, 0, 100), txt('rank', 'Percentile rank of value (optional)')],
  run: (s, o) => { const a = nums(s).sort((x, y) => x - y); if (!a.length) throw new ToolError('Enter some numbers.'); const out: [string, string][] = [[`P${o.p}`, fmt(percentile(a, Number(o.p)), 6)], ['P25', fmt(percentile(a, 25), 6)], ['P50', fmt(percentile(a, 50), 6)], ['P75', fmt(percentile(a, 75), 6)]]; if (String(o.rank).trim() && Number.isFinite(Number(o.rank))) { const v = Number(o.rank); out.push([`Rank of ${v}`, ((a.filter(x => x < v).length + a.filter(x => x === v).length / 2) / a.length * 100).toFixed(1) + '%']); } return { text: `Sorted: ${a.join(', ')}`, stats: out }; },
});

const FIRST = 'Ada Grace Linus Alan Margaret Dennis Barbara Ken Radia Tim Hedy Katherine Claude Donald Frances Guido Anita Bjarne Shafi Vint'.split(' '), LAST = 'Lovelace Hopper Torvalds Turing Hamilton Ritchie Liskov Thompson Perlman Berners Lamarr Johnson Shannon Knuth Allen Rossum Borg Stroustrup Goldwasser Cerf'.split(' '), CITY = 'London Paris Tokyo Lagos Lima Oslo Delhi Cairo Sydney Toronto Berlin Madrid'.split(' ');
export function mockRows(n: number, fields: string, seed = 7): string[][] {
  let a = seed; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = <T,>(x: T[]) => x[Math.floor(r() * x.length)];
  const f = fields.split(',').map(x => x.trim()).filter(Boolean);
  // One person per row, so the name, first/last name and email all agree.
  const people: [string, string][] = [];
  const person = (i: number) => (people[i] ??= [pick(FIRST), pick(LAST)]);
  const gen = (name: string, i: number): string => {
    const k = name.toLowerCase();
    if (k === 'id') return String(i + 1);
    if (k.includes('email')) { const [fn, ln] = person(i); return `${fn.toLowerCase()}.${ln.toLowerCase()}${i + 1}@example.com`; }
    if (k === 'name' || k.includes('full')) { const [fn, ln] = person(i); return `${fn} ${ln}`; }
    if (k.includes('first')) return person(i)[0]; if (k.includes('last')) return person(i)[1];
    if (k.includes('city')) return pick(CITY);
    if (k.includes('age')) return String(18 + Math.floor(r() * 60));
    if (k.includes('date') || k.includes('joined') || k.includes('created')) return new Date(Date.UTC(2020, 0, 1) + Math.floor(r() * 5 * 365) * 864e5).toISOString().slice(0, 10);
    if (k.includes('active') || k.startsWith('is')) return r() > 0.3 ? 'true' : 'false';
    if (k.includes('score') || k.includes('price') || k.includes('amount')) return (r() * 100).toFixed(2);
    if (k.includes('phone')) return `+1-202-555-01${String(Math.floor(r() * 100)).padStart(2, '0')}`; // 555-0100…0199 is reserved for fiction
    return Math.floor(r() * 1000).toString();
  };
  return [f, ...Array.from({ length: n }, (_, i) => f.map(x => gen(x, i)))];
}

// ── JSON & structured data (developer) ───────────────────────────────────
const J = (id: string, name: string, icon: string, description: string, run: ToolDef['run'], extra: Partial<ToolDef> = {}): ToolDef =>
  dev('developer', { id, name, description, icon, live: true, example: JSON_SAMPLE, ...extra, run });

const pretty = (v: unknown, o: Opts) => JSON.stringify(v, null, o.tabs ? '\t' : Number(o.indent) || 2);
const jsonFormatter = J('json-formatter', 'JSON Formatter', 'braces', 'Beautify JSON with your choice of indentation and error pointers.', (s, o) => {
  const v = parseJson(s); return { text: pretty(o.sort ? sortKeys(v) : v, o), stats: [['Valid', 'Yes'], ['Size', `${new TextEncoder().encode(s).length} B`]] };
}, { options: [num('indent', 'Indent', 2, 1, 8), chk('tabs', 'Use tabs'), chk('sort', 'Sort keys')], filename: 'formatted.json' });
const jsonMinifier = J('json-minifier', 'JSON Minifier', 'braces', 'Strip whitespace from JSON.', s => { const v = parseJson(s), t = JSON.stringify(v); return { text: t, stats: [['Before', `${s.length} chars`], ['After', `${t.length} chars`], ['Saved', `${Math.max(0, Math.round((1 - t.length / s.length) * 100))}%`]] }; }, { filename: 'min.json', example: '{\n  "user": {\n    "name": "Ada",\n    "tags": ["math", "code"],\n    "address": { "city": "London", "zip": "N1" }\n  },\n  "active": true,\n  "score": 91.5\n}' });
const jsonSort = J('json-sort-keys', 'JSON Sort Keys', 'sort', 'Sort object keys alphabetically, deeply.', (s, o) => pretty(sortKeys(parseJson(s), !!o.deep, o.order === 'desc'), o), { options: [sel('order', 'Order', [['asc', 'A → Z'], ['desc', 'Z → A']]), chk('deep', 'Sort nested objects', true), num('indent', 'Indent', 2, 1, 8)] });
const jsonFlat = J('json-flatten', 'JSON Flatten', 'swap', 'Flatten nested JSON into dotted keys.', (s, o) => pretty(flatten(parseJson(s), String(o.sep) || '.'), o), { options: [txt('sep', 'Key separator', '.'), num('indent', 'Indent', 2, 1, 8)] });
const jsonUnflat = J('json-unflatten', 'JSON Unflatten', 'swap', 'Expand dotted keys back into nested JSON.', (s, o) => { const v = parseJson(s); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new ToolError('Expected a flat JSON object.'); return pretty(unflatten(v as Record<string, unknown>, String(o.sep) || '.'), o); }, { example: '{"a.b":1,"a.c.0":2,"d":3}', options: [txt('sep', 'Key separator', '.'), num('indent', 'Indent', 2, 1, 8)] });
const jsonEscape = J('json-escape', 'JSON Escape', 'braces', 'Escape text so it can sit inside a JSON string.', s => JSON.stringify(s).slice(1, -1), { example: 'He said "hi"\nnew line\ttab' });
const jsonUnescape = J('json-unescape', 'JSON Unescape', 'braces', 'Turn an escaped JSON string back into plain text.', s => { try { return JSON.parse(`"${s.replace(/^"|"$/g, '').replace(/(?<!\\)"/g, '\\"')}"`) as string; } catch { throw new ToolError('That is not a valid escaped string.'); } }, { example: 'He said \\"hi\\"\\nnew line\\ttab' });
const jsonPathTool = J('json-path', 'JSON Path', 'code', 'Query JSON with $.a.b[0], $..key and wildcards.', (s, o) => { const r = jsonPath(parseJson(s), String(o.path)); return { text: JSON.stringify(r, null, 2), stats: [['Matches', String(r.length)]] }; }, { options: [txt('path', 'Path', '$.user.tags[*]')] });
const jsonDiffTool = dev('developer', { id: 'json-diff', name: 'JSON Diff', icon: 'diff', description: 'Compare two JSON documents by path, ignoring key order and formatting.', input: 'two', live: true, inputLabel: 'Original', input2Label: 'Changed', example: '{"a":1,"b":{"c":2},"d":[1,2]}', example2: '{"a":1,"b":{"c":3},"d":[1,2,3],"e":true}',
  run: (a, _o, b = '') => { const d = jsonDiff(parseJson(a), parseJson(b)); return { text: d.map(x => x.kind === 'added' ? `+ ${x.path}: ${JSON.stringify(x.to)}` : x.kind === 'removed' ? `- ${x.path}: ${JSON.stringify(x.from)}` : `~ ${x.path}: ${JSON.stringify(x.from)} → ${JSON.stringify(x.to)}`).join('\n') || 'Identical.', stats: [['Added', String(d.filter(x => x.kind === 'added').length)], ['Removed', String(d.filter(x => x.kind === 'removed').length)], ['Changed', String(d.filter(x => x.kind === 'changed').length)]] }; } });
const jsonSchema = J('json-schema', 'JSON Schema', 'code', 'Generate a JSON Schema from a sample document.', (s, o) => pretty({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...inferJsonSchema(parseJson(s)) }, o), { options: [num('indent', 'Indent', 2, 1, 8)] });
const jsonToTypescript = J('json-to-typescript', 'JSON to TypeScript', 'code', 'Generate TypeScript interfaces from JSON.', (s, o) => jsonToTs(parseJson(s), String(o.name) || 'Root'), { options: [txt('name', 'Root type name', 'Root')], filename: 'types.ts' });
const jsonViewer = J('json-viewer', 'JSON Viewer', 'braces', 'Explore JSON as an expandable tree.', s => {
  const v = parseJson(s);
  const node = (x: unknown, k?: string): string => {
    const key = k !== undefined ? `<span style="color:var(--syntax-key,var(--accent))">${escapeHtml(k)}</span>: ` : '';
    if (x && typeof x === 'object') { const e = Array.isArray(x) ? x.map((y, i) => [String(i), y] as const) : Object.entries(x); return `<details open><summary>${key}${Array.isArray(x) ? `[${e.length}]` : `{${e.length}}`}</summary><div style="margin-left:16px">${e.map(([a, b]) => node(b, a)).join('')}</div></details>`; }
    return `<div style="margin-left:16px">${key}<span>${escapeHtml(JSON.stringify(x))}</span></div>`;
  };
  return { text: JSON.stringify(v, null, 2), html: node(v) };
});
const yamlJson = dev('developer', {
  id: 'yaml-json', name: 'YAML ↔ JSON', icon: 'swap', description: 'Convert between YAML and JSON in either direction.', live: true, example: 'name: Ada\ntags:\n  - math\n  - code\naddress:\n  city: London\n',
  options: [sel('dir', 'Direction', [['y2j', 'YAML → JSON'], ['j2y', 'JSON → YAML']]), num('indent', 'Indent', 2, 1, 8)],
  run: (s, o) => { try { return o.dir === 'j2y' ? YAML.stringify(parseJson(s), { indent: Number(o.indent) }) : JSON.stringify(YAML.parse(s), null, Number(o.indent)); } catch (e) { if (e instanceof ToolError) throw e; throw new ToolError('Invalid YAML: ' + (e as Error).message.split('\n')[0]); } },
});
const yamlFormatter = dev('developer', { id: 'yaml-formatter', name: 'YAML Formatter', icon: 'braces', description: 'Validate and re-indent YAML.', live: true, example: 'a:   1\nb:\n    - x\n    -   y\n', options: [num('indent', 'Indent', 2, 1, 8), chk('sort', 'Sort keys')],
  run: (s, o) => { try { return YAML.stringify(YAML.parse(s), { indent: Number(o.indent), sortMapEntries: !!o.sort }); } catch (e) { throw new ToolError('Invalid YAML: ' + (e as Error).message.split('\n')[0]); } } });

const tabular = (s: string): { head: string[]; rows: Record<string, unknown>[] } => {
  const t = s.trim();
  let rows: Record<string, unknown>[];
  if (t.startsWith('[') || t.startsWith('{')) { const v = parseJson(t); rows = (Array.isArray(v) ? v : [v]).map(r => flatten(r) as Record<string, unknown>); }
  else { const p = parseCsv(t, delimOf('auto', t)); rows = rowsToObjects(p).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, inferValue(v)]))); }
  if (!rows.length) throw new ToolError('No rows found.');
  return { head: [...new Set(rows.flatMap(r => Object.keys(r)))], rows };
};
const sqlOpts = [txt('table', 'Table name', 'data'), sel('style', 'Statement', [['multi', 'One INSERT per row'], ['single', 'One multi-row INSERT'], ['create', 'CREATE TABLE + INSERTs']])];
const toSql = (s: string, o: Opts): string => {
  const { head, rows } = tabular(s), t = sqlIdent(String(o.table) || 'data');
  const cols = head.map(sqlIdent).join(', '), vals = (r: Record<string, unknown>) => `(${head.map(k => sqlVal(r[k])).join(', ')})`;
  const type = (k: string) => { const v = rows.map(r => r[k]).filter(x => x !== null && x !== undefined && x !== ''); return v.length && v.every(x => typeof x === 'number') ? (v.every(x => Number.isInteger(x)) ? 'INTEGER' : 'REAL') : v.length && v.every(x => typeof x === 'boolean') ? 'BOOLEAN' : 'TEXT'; };
  const create = o.style === 'create' ? `CREATE TABLE ${t} (\n${head.map(k => `  ${sqlIdent(k)} ${type(k)}`).join(',\n')}\n);\n\n` : '';
  return create + (o.style === 'single' ? `INSERT INTO ${t} (${cols}) VALUES\n${rows.map(vals).join(',\n')};` : rows.map(r => `INSERT INTO ${t} (${cols}) VALUES ${vals(r)};`).join('\n'));
};
const sqlInsertGen = dev('developer', { id: 'sql-insert-generator', name: 'SQL Insert Generator', icon: 'table', description: 'Build INSERT statements from CSV or JSON rows.', live: true, example: CSV, options: sqlOpts, filename: 'insert.sql', run: (s, o) => toSql(s, o) });

const mockData = dev('developer', { id: 'mock-data-generator', name: 'Mock Data Generator', icon: 'dice', input: 'none', description: 'Generate sample rows as JSON, CSV or SQL.', options: [num('rows', 'Rows', 10, 1, 2000), txt('fields', 'Fields', 'id,name,email,city,age,joined,active,score'), sel('fmt', 'Format', [['json', 'JSON'], ['csv', 'CSV'], ['sql', 'SQL']]), num('seed', 'Seed', 7)],
  run: (_s, o) => { const rows = mockRows(Number(o.rows), String(o.fields), Number(o.seed)); const [h, ...b] = rows; return o.fmt === 'csv' ? toCsv(rows) : o.fmt === 'sql' ? toSql(toCsv(rows), { table: 'mock', style: 'create' }) : JSON.stringify(b.map(r => Object.fromEntries(h.map((k, i) => [k, inferValue(r[i])]))), null, 2); } });

const D0 = { category: D, audience: 'consumer' } as const, V0 = { category: 'developer', audience: 'dev' } as const;
const csvJson = combine({ id: 'csv-json-converter', name: 'CSV ⇄ JSON Converter', description: 'Convert CSV to a JSON array (with number detection) or JSON back to CSV.', icon: 'braces', keywords: ['csv to json', 'json to csv', 'convert', 'spreadsheet'], modeLabel: 'Direction', ...D0 }, [member('csv2json', 'CSV → JSON', csvToJson), member('json2csv', 'JSON → CSV', jsonToCsv)]);
const csvAnalyze = combine({ id: 'csv-analyzer', name: 'CSV Analyzer', description: 'Profile every column, or validate the file’s structure (uneven rows, bad quotes, duplicate headers).', icon: 'chart', keywords: ['csv validator', 'profile', 'columns'], ...D0 }, [member('profile', 'Profile columns', csvAnalyzer), member('validate', 'Validate structure', csvValidator)]);
const csvClean = combine({ id: 'csv-cleaner', name: 'CSV Cleaner', description: 'Clean up a CSV: trim and tidy, handle empty cells, find or remove duplicate rows, or reformat.', icon: 'dedupe', keywords: ['csv duplicates', 'csv missing', 'csv formatter', 'blank rows', 'empty cells'], ...D0 }, [member('clean', 'Tidy & trim', csvCleaner), member('missing', 'Empty cells', csvMissing), member('duplicates', 'Duplicate rows', csvDuplicates), member('format', 'Reformat / quote', csvFormatter)]);
const csvCols = combine({ id: 'csv-columns', name: 'CSV Columns', description: 'Split one column into several, or merge several columns into one.', icon: 'swap', keywords: ['split column', 'merge columns'], ...D0 }, [member('split', 'Split a column', csvSplit), member('merge', 'Merge columns', csvMerge)]);
const stats = combine({ id: 'statistics-calculator', name: 'Statistics Calculator', description: 'Mean, median, mode, spread, standard deviation and percentiles for a list of numbers.', icon: 'calc', keywords: ['standard deviation', 'percentile', 'average', 'variance'], ...D0 }, [member('summary', 'Summary statistics', statCalc), member('stddev', 'Standard deviation (with steps)', stdDev), member('percentile', 'Percentiles', pctile)]);
const jsonFmt = combine({ id: 'json-formatter', name: 'JSON Formatter', description: 'Pretty-print, minify or sort JSON — with error pointers and an expandable tree view.', icon: 'braces', keywords: ['json minifier', 'json sort keys', 'json viewer', 'beautify', 'validate'], ...V0 }, [member('format', 'Format (pretty-print)', jsonFormatter), member('minify', 'Minify', jsonMinifier), member('sort', 'Sort keys', jsonSort), member('tree', 'Tree view', jsonViewer)]);
const jsonFlatten = combine({ id: 'json-flatten', name: 'JSON Flatten / Unflatten', description: 'Flatten nested JSON into dotted keys, or expand dotted keys back into nested JSON.', icon: 'swap', keywords: ['flatten', 'unflatten'], modeLabel: 'Direction', ...V0 }, [member('flatten', 'Flatten', jsonFlat), member('unflatten', 'Unflatten', jsonUnflat)]);
const jsonEsc = combine({ id: 'json-escape', name: 'JSON Escape / Unescape', description: 'Escape text for use inside a JSON string, or turn an escaped string back into text.', icon: 'braces', keywords: ['escape', 'unescape'], modeLabel: 'Direction', ...V0 }, [member('escape', 'Escape', jsonEscape), member('unescape', 'Unescape', jsonUnescape)]);
const yamlTools = combine({ id: 'yaml-tools', name: 'YAML Tools', description: 'Convert between YAML and JSON, or validate and re-indent YAML.', icon: 'swap', keywords: ['yaml to json', 'json to yaml', 'yaml formatter'], ...V0 }, [member('convert', 'YAML ⇄ JSON', yamlJson), member('format', 'Format YAML', yamlFormatter)]);
const sqlGen = { ...sqlInsertGen, id: 'sql-insert-generator', name: 'CSV / JSON to SQL', description: 'Generate CREATE TABLE and INSERT statements from CSV or a JSON array (auto-detected).', keywords: ['csv to sql', 'json to sql', 'insert statements'] } as ToolDef;

export const dataTools: ToolDef[] = [
  csvStudio, csvJson, delimConverter, csvAnalyze, csvClean, csvCols, csvSortFilter, csvChart, stats,
  jsonFmt, jsonFlatten, jsonEsc, jsonPathTool, jsonDiffTool, jsonSchema, jsonToTypescript, yamlTools, sqlGen, mockData,
];
