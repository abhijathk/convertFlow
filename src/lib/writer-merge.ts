// Mail merge for Writer: matching recipient columns to standard fields, the address block and greeting line,
// merge rules (If…Then…Else, Skip record if, record and sequence numbers), filtering and sorting recipients,
// and the envelope and label layouts. Everything here is pure so it can be tested without an editor.
import type { JSONContent } from '@tiptap/core';

export type Row = Record<string, string>;

// ── Matching fields ──
export const STANDARD_FIELDS = ['Title', 'First Name', 'Last Name', 'Company', 'Address Line 1', 'Address Line 2', 'City', 'State', 'Postal Code', 'Country', 'Email'] as const;
export type Standard = (typeof STANDARD_FIELDS)[number];
const SYNONYMS: Record<Standard, string[]> = {
  Title: ['title', 'salutation', 'prefix', 'courtesytitle'],
  'First Name': ['firstname', 'first', 'givenname', 'forename', 'fname'],
  'Last Name': ['lastname', 'last', 'surname', 'familyname', 'lname'],
  Company: ['company', 'companyname', 'organization', 'organisation', 'org', 'employer', 'business', 'firm'],
  'Address Line 1': ['address', 'address1', 'addressline1', 'street', 'streetaddress', 'addr1', 'line1'],
  'Address Line 2': ['address2', 'addressline2', 'addr2', 'line2', 'suite', 'apartment', 'unit'],
  City: ['city', 'town', 'locality'],
  State: ['state', 'province', 'region', 'county', 'stateprovince'],
  'Postal Code': ['postalcode', 'postcode', 'zip', 'zipcode', 'postal'],
  Country: ['country', 'countryregion', 'nation'],
  Email: ['email', 'emailaddress', 'mail', 'eaddress'],
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Guess which column holds each standard field; a column is used for one field only. */
export function autoMatch(columns: string[]): Partial<Record<Standard, string>> {
  const map: Partial<Record<Standard, string>> = {};
  const used = new Set<string>();
  for (const std of STANDARD_FIELDS) {
    const hit = columns.find((c) => !used.has(c) && (norm(c) === norm(std) || SYNONYMS[std].includes(norm(c))));
    if (hit) (map[std] = hit, used.add(hit));
  }
  return map;
}
const get = (row: Row, map: Partial<Record<Standard, string>>, std: Standard) => (map[std] ? (row[map[std]!] ?? '').trim() : '');

// ── Address block and greeting line ──
export interface AddressOptions {
  name: boolean;
  company: boolean;
  country: 'always' | 'never' | 'different';
  home: string;
}
export const defaultAddress: AddressOptions = { name: true, company: true, country: 'different', home: '' };
export function addressBlock(row: Row, map: Partial<Record<Standard, string>>, o: AddressOptions = defaultAddress): string {
  const g = (s: Standard) => get(row, map, s);
  const country = g('Country');
  const showCountry = o.country === 'always' ? !!country : o.country === 'different' ? !!country && norm(country) !== norm(o.home) : false;
  const lines = [
    o.name ? [g('Title'), g('First Name'), g('Last Name')].filter(Boolean).join(' ') : '',
    o.company ? g('Company') : '',
    g('Address Line 1'),
    g('Address Line 2'),
    [g('City'), [g('State'), g('Postal Code')].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    showCountry ? country : '',
  ];
  return lines.filter(Boolean).join('\n');
}
export const SALUTATIONS = ['Dear', 'Hello', 'Hi', 'To'] as const;
export const NAME_FORMATS = ['Mr. Randall', 'Josh', 'Josh Randall', 'Randall'] as const;
export interface GreetingOptions {
  salutation: (typeof SALUTATIONS)[number];
  format: (typeof NAME_FORMATS)[number];
  punctuation: ',' | ':' | '!' | '';
  fallback: string;
}
export const defaultGreeting: GreetingOptions = { salutation: 'Dear', format: 'Mr. Randall', punctuation: ',', fallback: 'Sir or Madam' };
export function greetingLine(row: Row, map: Partial<Record<Standard, string>>, o: GreetingOptions = defaultGreeting): string {
  const title = get(row, map, 'Title');
  const first = get(row, map, 'First Name');
  const last = get(row, map, 'Last Name');
  const name =
    o.format === 'Mr. Randall' ? (title && last ? title + ' ' + last : [first, last].filter(Boolean).join(' ')) : o.format === 'Josh' ? first : o.format === 'Randall' ? last : [first, last].filter(Boolean).join(' ');
  return o.salutation + ' ' + (name || o.fallback) + o.punctuation;
}

// ── Merge tokens and rules ──
export interface Context {
  row: Row;
  /** Position of the record in the full list, from 1. */
  record: number;
  /** Position among the records actually merged, from 1. */
  sequence: number;
  map: Partial<Record<Standard, string>>;
  address: AddressOptions;
  greeting: GreetingOptions;
}
export const compare = (a: string, op: string, b: string): boolean => {
  const na = Number(a);
  const nb = Number(b);
  const numeric = a.trim() !== '' && b.trim() !== '' && Number.isFinite(na) && Number.isFinite(nb);
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  switch (op.toLowerCase()) {
    case '=': return numeric ? na === nb : x === y;
    case '<>': return numeric ? na !== nb : x !== y;
    case '<': return numeric ? na < nb : x < y;
    case '>': return numeric ? na > nb : x > y;
    case '<=': return numeric ? na <= nb : x <= y;
    case '>=': return numeric ? na >= nb : x >= y;
    case 'contains': return x.includes(y);
    default: return false;
  }
};
const IF = /^IF\s+(.+?)\s*(<=|>=|<>|=|<|>|contains)\s*"([^"]*)"\s+THEN\s+"([^"]*)"(?:\s+ELSE\s+"([^"]*)")?$/i;
const SKIP = /^SKIPIF\s+(.+?)\s*(<=|>=|<>|=|<|>|contains)\s*"([^"]*)"$/i;
export type Evaluated = { text: string; skip?: boolean } | null;
/** The value of one `«…»` token, or null when it names nothing we know (it is then left as written). */
export function evaluate(token: string, c: Context): Evaluated {
  const t = token.trim();
  if (t === 'AddressBlock') return { text: addressBlock(c.row, c.map, c.address) };
  if (t === 'GreetingLine') return { text: greetingLine(c.row, c.map, c.greeting) };
  if (/^MERGEREC$/i.test(t)) return { text: String(c.record) };
  if (/^MERGESEQ$/i.test(t)) return { text: String(c.sequence) };
  let m = t.match(IF);
  if (m) return { text: compare(c.row[m[1].trim()] ?? '', m[2], m[3]) ? m[4] : (m[5] ?? '') };
  m = t.match(SKIP);
  if (m) return { text: '', skip: compare(c.row[m[1].trim()] ?? '', m[2], m[3]) };
  if (Object.hasOwn(c.row, t)) return { text: c.row[t] };
  return null;
}
export function renderText(text: string, c: Context): { text: string; skip: boolean } {
  let skip = false;
  const out = text.replace(/«([^»]+)»/g, (whole, token: string) => {
    const r = evaluate(token, c);
    if (!r) return whole;
    if (r.skip) skip = true;
    return r.text;
  });
  return { text: out, skip };
}
export const ruleToken = {
  ifThenElse: (field: string, op: string, value: string, then: string, otherwise: string) => `«IF ${field} ${op} "${value.replace(/"/g, "'")}" THEN "${then.replace(/"/g, "'")}"${otherwise ? ` ELSE "${otherwise.replace(/"/g, "'")}"` : ''}»`,
  skipIf: (field: string, op: string, value: string) => `«SKIPIF ${field} ${op} "${value.replace(/"/g, "'")}"»`,
};

// ── Merging a template ──
const textNodes = (nodes: JSONContent[]): JSONContent[] =>
  nodes.flatMap((n) => (n.text ? [n] : n.content ? textNodes(n.content) : []));
function fill(node: JSONContent, c: Context): JSONContent[] {
  if (node.text !== undefined) {
    const { text } = renderText(node.text, c);
    const parts = text.split('\n');
    return parts.flatMap((part, i): JSONContent[] => [
      ...(i ? [{ type: 'hardBreak' }] : []),
      ...(part ? [{ ...node, text: part }] : []),
    ]);
  }
  if (!node.content) return [node];
  return [{ ...node, content: node.content.flatMap((child) => fill(child, c)) }];
}
export interface MergeOptions {
  map: Partial<Record<Standard, string>>;
  address?: AddressOptions;
  greeting?: GreetingOptions;
  /** A page break between records (letters); off for a directory. */
  pageBreaks?: boolean;
}
export interface Merged {
  /** One list of blocks per merged record. */
  records: JSONContent[][];
  skipped: number;
}
export function mergeRecords(template: JSONContent, rows: Row[], o: MergeOptions): Merged {
  const records: JSONContent[][] = [];
  let skipped = 0;
  rows.forEach((row, i) => {
    const c: Context = { row, record: i + 1, sequence: records.length + 1, map: o.map, address: o.address ?? defaultAddress, greeting: o.greeting ?? defaultGreeting };
    const skip = textNodes(template.content ?? []).some((n) => renderText(n.text!, c).skip);
    if (skip) return void skipped++;
    records.push((template.content ?? []).flatMap((n) => fill(n, c)));
  });
  return { records, skipped };
}
export function mergeToDocument(template: JSONContent, rows: Row[], o: MergeOptions): { doc: JSONContent; count: number; skipped: number } {
  const { records, skipped } = mergeRecords(template, rows, o);
  const content: JSONContent[] = [];
  records.forEach((blocks, i) => {
    if (i && o.pageBreaks !== false) content.push({ type: 'pageBreak' });
    content.push(...blocks);
  });
  return { doc: { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }, count: records.length, skipped };
}
/** Problems to fix before merging: missing columns, empty values, and fields a block needs. */
export function mergeIssues(template: string, rows: Row[], map: Partial<Record<Standard, string>>): string[] {
  const issues: string[] = [];
  const tokens = Array.from(template.matchAll(/«([^»]+)»/g), (m) => m[1].trim());
  if (!tokens.length) return ['Insert at least one merge field.'];
  if (!rows.length) return ['Choose recipients first.'];
  const plain = new Set<string>();
  for (const t of tokens) {
    const rule = t.match(IF) ?? t.match(SKIP);
    if (rule) {
      if (!Object.hasOwn(rows[0], rule[1].trim())) issues.push('Rule uses a missing column: ' + rule[1].trim());
    } else if (t === 'AddressBlock') {
      if (!map['Address Line 1'] && !map.City) issues.push('Address Block needs the Address Line 1 or City field matched (Match Fields).');
    } else if (t === 'GreetingLine') {
      if (!map['First Name'] && !map['Last Name']) issues.push('Greeting Line needs the First Name or Last Name field matched (Match Fields).');
    } else if (!/^(MERGEREC|MERGESEQ)$/i.test(t)) plain.add(t);
  }
  for (const name of plain) {
    if (!Object.hasOwn(rows[0], name)) {
      issues.push('Missing column: ' + name);
      continue;
    }
    const missing: number[] = [];
    rows.forEach((r, i) => !r[name]?.trim() && missing.push(i + 1));
    if (missing.length) issues.push(name + ' is empty in records ' + missing.slice(0, 10).join(', ') + (missing.length > 10 ? '…' : ''));
  }
  return issues;
}

// ── Filter and sort ──
export const FILTER_OPS = ['equals', 'does not equal', 'contains', 'does not contain', 'is greater than', 'is less than', 'is blank', 'is not blank'] as const;
export interface Condition {
  field: string;
  op: (typeof FILTER_OPS)[number];
  value: string;
}
function holds(row: Row, c: Condition): boolean {
  const v = (row[c.field] ?? '').trim();
  switch (c.op) {
    case 'equals': return compare(v, '=', c.value);
    case 'does not equal': return compare(v, '<>', c.value);
    case 'contains': return compare(v, 'contains', c.value);
    case 'does not contain': return !compare(v, 'contains', c.value);
    case 'is greater than': return compare(v, '>', c.value);
    case 'is less than': return compare(v, '<', c.value);
    case 'is blank': return v === '';
    case 'is not blank': return v !== '';
  }
}
export function filterRows(rows: Row[], conditions: Condition[], join: 'and' | 'or' = 'and'): Row[] {
  const active = conditions.filter((c) => c.field && (FILTER_OPS as readonly string[]).includes(c.op));
  if (!active.length) return rows;
  return rows.filter((r) => (join === 'and' ? active.every((c) => holds(r, c)) : active.some((c) => holds(r, c))));
}
export function sortRows(rows: Row[], keys: { field: string; descending: boolean }[]): Row[] {
  const active = keys.filter((k) => k.field);
  if (!active.length) return rows;
  return rows
    .map((r, i) => [r, i] as const)
    .sort(([a, i], [b, j]) => {
      for (const k of active) {
        const d = (a[k.field] ?? '').localeCompare(b[k.field] ?? '', undefined, { numeric: true, sensitivity: 'base' });
        if (d) return k.descending ? -d : d;
      }
      return i - j;
    })
    .map(([r]) => r);
}

// ── Labels and envelopes ──
export interface LabelSpec {
  cols: number;
  rows: number;
  note: string;
}
export const LABELS: Record<string, LabelSpec> = {
  'Address labels, 30 per page (3 × 10)': { cols: 3, rows: 10, note: 'Avery 5160 / L7160 style' },
  'Address labels, 21 per page (3 × 7)': { cols: 3, rows: 7, note: 'Avery L7160 style' },
  'Shipping labels, 10 per page (2 × 5)': { cols: 2, rows: 5, note: 'Avery 5163 style' },
  'Small labels, 80 per page (4 × 20)': { cols: 4, rows: 20, note: 'Avery 5167 style' },
  'Large labels, 6 per page (2 × 3)': { cols: 2, rows: 3, note: 'Avery 5164 style' },
};
const cellOf = (blocks: JSONContent[]): JSONContent => ({ type: 'tableCell', content: blocks.length ? blocks : [{ type: 'paragraph' }] });
/** Sheets of labels as tables, one record per label, with a page break between sheets. */
export function labelsDocument(records: JSONContent[][], spec: LabelSpec): JSONContent {
  const per = spec.cols * spec.rows;
  const content: JSONContent[] = [];
  for (let start = 0; start < Math.max(records.length, 1); start += per) {
    if (start) content.push({ type: 'pageBreak' });
    const rows: JSONContent[] = [];
    for (let r = 0; r < spec.rows; r++) {
      rows.push({ type: 'tableRow', content: Array.from({ length: spec.cols }, (_, c) => cellOf(records[start + r * spec.cols + c] ?? [])) });
    }
    content.push({ type: 'table', attrs: { look: 'plain', edges: 'none', margins: 4 }, content: rows });
  }
  content.push({ type: 'paragraph' });
  return { type: 'doc', content };
}
export const ENVELOPES = ['Envelope 10', 'Envelope DL', 'Envelope C5', 'Envelope C6', 'Envelope Monarch'] as const;
/** One envelope per record: a small return address at the top left, the delivery address lower and to the right. */
export function envelopesDocument(addresses: string[], returnAddress: string): JSONContent {
  const lines = (s: string, attrs: Record<string, unknown>, size?: string): JSONContent[] =>
    s
      .split('\n')
      .filter(Boolean)
      .map((line) => ({ type: 'paragraph', attrs: { ...attrs, blockStyle: { before: 0, after: 0, firstLine: 0, widows: true } }, content: [{ type: 'text', text: line, ...(size ? { marks: [{ type: 'textStyle', attrs: { fontSize: size } }] } : {}) }] }));
  const content: JSONContent[] = [];
  addresses.forEach((address, i) => {
    if (i) content.push({ type: 'pageBreak' });
    content.push(...lines(returnAddress, {}, '9pt'));
    content.push({ type: 'paragraph', attrs: { blockStyle: { before: 90, after: 0, firstLine: 0, widows: true } } });
    content.push(...lines(address, { indent: 7 }, '12pt'));
  });
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

// ── Highlighting merge fields in the editor ──
import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const highlightKey = new PluginKey<boolean>('mergeHighlight');
function marks(doc: import('@tiptap/pm/model').Node): DecorationSet {
  const out: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    for (const m of node.text!.matchAll(/«[^»]+»/g)) out.push(Decoration.inline(pos + m.index!, pos + m.index! + m[0].length, { class: 'merge-field' }));
    return true;
  });
  return DecorationSet.create(doc, out);
}
export const MergeHighlight = Extension.create({
  name: 'mergeHighlight',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: highlightKey,
        state: { init: () => false, apply: (tr, on) => (tr.getMeta(highlightKey) as boolean | undefined) ?? on },
        props: { decorations: (state) => (highlightKey.getState(state) ? marks(state.doc) : null) },
      }),
    ];
  },
});
export const highlightOn = (editor: Editor) => !!highlightKey.getState(editor.state);
export const setHighlight = (editor: Editor, on: boolean) => editor.view.dispatch(editor.state.tr.setMeta(highlightKey, on));
