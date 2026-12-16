// Table tools for Writer: sizing, distribute, cell margins, split, quick tables and custom table styles.
// The functions that read or change a table take the editor; the rest are pure and unit-tested.
import { Extension, type Editor, type JSONContent } from '@tiptap/core';
import { Fragment, type Node as ProseNode } from '@tiptap/pm/model';
import { CellSelection, TableMap } from '@tiptap/pm/tables';

// ── Attributes ──
export const FITS = ['window', 'contents', 'fixed'] as const;
export type Fit = (typeof FITS)[number];
export const clampNumber = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const colour = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);

export const TableTools = Extension.create({
  name: 'tableTools',
  addGlobalAttributes() {
    return [
      {
        types: ['table'],
        attributes: {
          fit: {
            default: 'window',
            parseHTML: (el: HTMLElement) => ((FITS as readonly string[]).includes(el.dataset.fit ?? '') ? el.dataset.fit : 'window'),
            renderHTML: (a: Record<string, unknown>) => ({ 'data-fit': (FITS as readonly string[]).includes(String(a.fit)) ? a.fit : 'window' }),
          },
          margins: {
            default: 6,
            parseHTML: (el: HTMLElement) => clampNumber(el.dataset.margins, 0, 24, 6),
            renderHTML: (a: Record<string, unknown>) => ({ 'data-margins': clampNumber(a.margins, 0, 24, 6) }),
          },
          borderColor: {
            default: null,
            parseHTML: (el: HTMLElement) => (el.dataset.bcolor ? colour(el.dataset.bcolor, '') || null : null),
            renderHTML: (a: Record<string, unknown>) => (a.borderColor ? { 'data-bcolor': colour(a.borderColor, '#aaaaaa') } : {}),
          },
          borderWidth: {
            default: null,
            parseHTML: (el: HTMLElement) => (el.dataset.bwidth ? clampNumber(el.dataset.bwidth, 0.25, 6, 1) : null),
            renderHTML: (a: Record<string, unknown>) => (a.borderWidth ? { 'data-bwidth': clampNumber(a.borderWidth, 0.25, 6, 1) } : {}),
          },
        },
      },
      {
        types: ['tableRow'],
        attributes: {
          height: {
            default: null,
            parseHTML: (el: HTMLElement) => (el.dataset.height ? clampNumber(el.dataset.height, 8, 600, 24) : null),
            renderHTML: (a: Record<string, unknown>) => {
              if (!a.height) return {};
              const h = clampNumber(a.height, 8, 600, 24);
              return { 'data-height': h, style: 'height:' + h + 'pt' };
            },
          },
        },
      },
    ];
  },
});

// ── Finding things in the document ──
export interface Found {
  node: ProseNode;
  pos: number;
  start: number;
  map: TableMap;
}
export function findTable(editor: Editor): Found | null {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === 'table') return { node, pos: $from.before(d), start: $from.start(d), map: TableMap.get(node) };
  }
  return null;
}
export interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** The cells the user has selected, or the single cell holding the cursor, as a grid rectangle. */
export function selectedRect(editor: Editor, t: Found): Rect | null {
  const sel = editor.state.selection;
  if (sel instanceof CellSelection) return t.map.rectBetween(sel.$anchorCell.pos - t.start, sel.$headCell.pos - t.start);
  const { $from } = sel;
  for (let d = $from.depth; d > 0; d--) {
    const role = $from.node(d).type.spec.tableRole;
    if (role === 'cell' || role === 'header_cell') return t.map.findCell($from.before(d) - t.start);
  }
  return null;
}

// ── Sizes ──
/** `n` equal widths that add up to `total` (the last takes the rounding). */
export function equalWidths(total: number, n: number): number[] {
  if (n < 1) return [];
  const each = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? Math.round(total) - each * (n - 1) : each));
}
/** Column widths (px) the table currently has, or null where a column has none set. */
export function columnWidths(t: Found): (number | null)[] {
  const out: (number | null)[] = Array(t.map.width).fill(null);
  t.map.map.forEach((pos, i) => {
    const cell = t.node.nodeAt(pos)!;
    const col = i % t.map.width;
    const w = cell.attrs.colwidth as number[] | null;
    if (w && w.length === 1 && cell.attrs.colspan === 1 && !out[col]) out[col] = w[0];
  });
  return out;
}
/** Write one width per grid column into every cell. */
export function setColumnWidths(editor: Editor, t: Found, widths: (number | null)[]): void {
  const tr = editor.state.tr;
  const seen = new Set<number>();
  t.map.map.forEach((pos, i) => {
    if (seen.has(pos)) return;
    seen.add(pos);
    const cell = t.node.nodeAt(pos)!;
    const col = i % t.map.width;
    const span = widths.slice(col, col + cell.attrs.colspan);
    const colwidth = span.length === cell.attrs.colspan && span.every((w) => w) ? span.map((w) => Math.round(w!)) : null;
    tr.setNodeMarkup(t.start + pos, null, { ...cell.attrs, colwidth });
  });
  editor.view.dispatch(tr);
}
export function setSelectedColumnWidth(editor: Editor, px: number): string | null {
  const t = findTable(editor);
  const rect = t && selectedRect(editor, t);
  if (!t || !rect) return 'Put the cursor in a table first.';
  const next = columnWidths(t);
  const total = next.reduce<number>((s, w) => s + (w ?? 0), 0);
  // Columns that never had a width take an equal share of what is left, so the table keeps its shape.
  const unset = next.filter((w) => !w).length;
  if (unset) {
    const share = Math.max(40, Math.round((Math.max(total, px * t.map.width) - 0) / t.map.width));
    next.forEach((w, i) => !w && (next[i] = share));
  }
  for (let c = rect.left; c < rect.right; c++) next[c] = px;
  setColumnWidths(editor, t, next);
  return null;
}
export function distributeColumns(editor: Editor, totalPx: number): string | null {
  const t = findTable(editor);
  if (!t) return 'Put the cursor in a table first.';
  setColumnWidths(editor, t, equalWidths(totalPx, t.map.width));
  return null;
}
function rowOffsets(t: Found): number[] {
  const out: number[] = [];
  t.node.forEach((_, offset) => out.push(offset));
  return out;
}
export function setRowHeights(editor: Editor, rows: 'selected' | 'all', pt: number | null): string | null {
  const t = findTable(editor);
  const rect = t && selectedRect(editor, t);
  if (!t || !rect) return 'Put the cursor in a table first.';
  const tr = editor.state.tr;
  rowOffsets(t).forEach((offset, r) => {
    if (rows === 'selected' && (r < rect.top || r >= rect.bottom)) return;
    tr.setNodeMarkup(t.start + offset, null, { ...t.node.child(r).attrs, height: pt });
  });
  editor.view.dispatch(tr);
  return null;
}
export function setTableAttrs(editor: Editor, attrs: Record<string, unknown>): string | null {
  const t = findTable(editor);
  if (!t) return 'Put the cursor in a table first.';
  editor.view.dispatch(editor.state.tr.setNodeMarkup(t.pos, null, { ...t.node.attrs, ...attrs }));
  return null;
}

// ── Splitting ──
/** Split the table above the row holding the cursor; a paragraph is left between the two halves. */
export function splitTable(editor: Editor): string | null {
  const t = findTable(editor);
  const rect = t && selectedRect(editor, t);
  if (!t || !rect) return 'Put the cursor in a table first.';
  const row = rect.top;
  if (row === 0) return 'Put the cursor below the first row to split the table there.';
  // A merged cell reaching across the cut would be torn in half.
  for (let c = 0; c < t.map.width; c++) {
    if (t.map.map[(row - 1) * t.map.width + c] === t.map.map[row * t.map.width + c]) return 'A merged cell crosses that row; split the cell first.';
  }
  const rows: ProseNode[] = [];
  t.node.forEach((r) => rows.push(r));
  const type = t.node.type;
  const first = type.create(t.node.attrs, Fragment.from(rows.slice(0, row)));
  const second = type.create(t.node.attrs, Fragment.from(rows.slice(row)));
  const gap = editor.schema.nodes.paragraph.create();
  editor.view.dispatch(editor.state.tr.replaceWith(t.pos, t.pos + t.node.nodeSize, [first, gap, second]));
  return null;
}

// ── Quick tables ──
const cell = (text: string, header = false): JSONContent => ({
  type: header ? 'tableHeader' : 'tableCell',
  content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
});
export function tableJson(rows: string[][], attrs: Record<string, unknown> = {}): JSONContent {
  return {
    type: 'table',
    attrs,
    content: rows.map((r, i) => ({ type: 'tableRow', content: r.map((t) => cell(t, i === 0)) })),
  };
}
/** Rows of a month calendar: a weekday header and one row per week, Monday first, blanks around the month. */
export function calendarRows(year: number, month: number): string[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cells: string[] = [...Array(lead).fill(''), ...Array.from({ length: days }, (_, i) => String(i + 1))];
  while (cells.length % 7) cells.push('');
  const rows: string[][] = [['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}
export const QUICK_TABLES = ['Calendar', 'Schedule', 'Invoice', 'Comparison', 'Matrix', 'Pros and cons'] as const;
export type QuickTable = (typeof QUICK_TABLES)[number];
export function quickTable(name: QuickTable, now = new Date()): JSONContent {
  const blank = (n: number, c: number) => Array.from({ length: n }, () => Array<string>(c).fill(''));
  switch (name) {
    case 'Calendar':
      return tableJson(calendarRows(now.getFullYear(), now.getMonth()), { look: 'accent' });
    case 'Schedule':
      return tableJson([['Time', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], ...['9:00', '10:00', '11:00', '12:00', '13:00', '14:00'].map((h) => [h, '', '', '', '', ''])], { look: 'ledger' });
    case 'Invoice':
      return tableJson([['Description', 'Quantity', 'Unit price', 'Amount'], ...blank(4, 4), ['', '', 'Total', '']], { look: 'bands' });
    case 'Comparison':
      return tableJson([['Feature', 'Option A', 'Option B', 'Option C'], ...['Price', 'Quality', 'Support', 'Delivery'].map((f) => [f, '', '', ''])], { look: 'ledger' });
    case 'Matrix':
      return tableJson([['', 'A', 'B', 'C'], ...['1', '2', '3'].map((r) => [r, '', '', ''])], { look: 'ledger' });
    case 'Pros and cons':
      return tableJson([['Pros', 'Cons'], ...blank(4, 2)], { look: 'accent' });
  }
}

// ── Custom table styles ──
export interface TableStyle {
  header: string;
  headerText: string;
  band: string;
  border: string;
}
export type TableStyles = Record<string, TableStyle>;
export const MAX_TABLE_STYLES = 20;
export const tableStyleName = (raw: unknown) =>
  String(raw ?? '')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30);
export function cleanTableStyles(raw: unknown): TableStyles {
  const out: TableStyles = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, v] of Object.entries(raw as Record<string, Partial<TableStyle>>)) {
    const name = tableStyleName(key);
    if (!name || !v || typeof v !== 'object' || Object.keys(out).length >= MAX_TABLE_STYLES) continue;
    out[name] = { header: colour(v.header, '#255571'), headerText: colour(v.headerText, '#ffffff'), band: colour(v.band, '#edf5f9'), border: colour(v.border, '#aaaaaa') };
  }
  return out;
}
export const styleLook = (name: string) => 'style:' + name;
export function tableCss(styles: TableStyles): string {
  return Object.entries(styles)
    .map(([name, s]) => {
      const t = `.tiptap table[data-look="style:${name}"]`;
      return `${t} :is(td,th){border-color:${s.border}}${t} tr:first-child > *{background:${s.header};color:${s.headerText}}${t} tr:nth-child(even) > *{background:${s.band}}${t} tr:first-child > *{background:${s.header}}`;
    })
    .join('\n');
}
