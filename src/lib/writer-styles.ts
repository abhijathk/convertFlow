// Named styles for Writer: paragraph and character styles you create, modify, apply and delete.
// A style is a small definition kept with the document layout; a block or run carries only the style's
// name, and one generated stylesheet gives every use of the name its look. Direct formatting still wins,
// as in a desktop word processor.
import { Extension, Mark, type Editor } from '@tiptap/core';

export interface StyleDef {
  name: string;
  kind: 'paragraph' | 'character';
  font?: string;
  /** Points. */
  size?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center' | 'right' | 'justify';
  /** Points of space before and after a paragraph. */
  before?: number;
  after?: number;
  /** Line height as a multiple of the font size. */
  lineHeight?: number;
  /** First-line indent in points. */
  firstLine?: number;
  keepNext?: boolean;
}
export type StyleSheet = Record<string, StyleDef>;
export const MAX_STYLES = 60;
export const BUILT_IN = ['Normal', 'Heading 1', 'Heading 2', 'Heading 3', 'Heading 4', 'Heading 5', 'Heading 6'];

const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);

/** A safe style name: printable, no quotes or backslashes, 1–40 characters. */
export function cleanName(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[^\p{L}\p{N} _\-().,&+]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

/** Validate a style read from a saved document or a dialog; unknown or unsafe fields are dropped. */
export function cleanStyle(raw: unknown): StyleDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = cleanName(r.name);
  if (!name || BUILT_IN.includes(name)) return null;
  const out: StyleDef = { name, kind: r.kind === 'character' ? 'character' : 'paragraph' };
  if (typeof r.font === 'string' && /^[\p{L}\p{N} \-]{1,50}$/u.test(r.font.trim())) out.font = r.font.trim();
  const size = num(r.size, 4, 144);
  if (size !== undefined) out.size = size;
  if (typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color)) out.color = r.color.toLowerCase();
  for (const k of ['bold', 'italic', 'underline', 'keepNext'] as const) if (r[k] === true) out[k] = true;
  if (['left', 'center', 'right', 'justify'].includes(String(r.align))) out.align = r.align as StyleDef['align'];
  for (const [k, lo, hi] of [['before', 0, 144], ['after', 0, 144], ['firstLine', -144, 144]] as const) {
    const v = num(r[k], lo, hi);
    if (v !== undefined) out[k] = v;
  }
  const lh = num(r.lineHeight, 0.8, 4);
  if (lh !== undefined) out.lineHeight = lh;
  return out;
}

export function cleanSheet(raw: unknown): StyleSheet {
  const out: StyleSheet = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const v of Object.values(raw as object)) {
    const s = cleanStyle(v);
    if (s && Object.keys(out).length < MAX_STYLES) out[s.name] = s;
  }
  return out;
}

const selector = (s: StyleDef) => (s.kind === 'paragraph' ? `#body .ProseMirror [data-pstyle="${s.name}"]` : `#body .ProseMirror [data-cstyle="${s.name}"]`);

/** The stylesheet for a set of styles. Names and values are validated, so nothing here can break out of a rule. */
export function cssFor(sheet: StyleSheet): string {
  return Object.values(sheet)
    .map((raw) => {
      const s = cleanStyle(raw);
      if (!s) return '';
      const d: string[] = [];
      if (s.font) d.push(`font-family:"${s.font}",Inter,Arial,sans-serif`);
      if (s.size) d.push(`font-size:${s.size}pt`);
      if (s.color) d.push(`color:${s.color}`);
      if (s.bold) d.push('font-weight:700');
      if (s.italic) d.push('font-style:italic');
      if (s.underline) d.push('text-decoration:underline');
      if (s.kind === 'paragraph') {
        if (s.align) d.push(`text-align:${s.align}`);
        if (s.before !== undefined) d.push(`margin-top:${s.before}pt`);
        if (s.after !== undefined) d.push(`margin-bottom:${s.after}pt`);
        if (s.lineHeight) d.push(`line-height:${s.lineHeight}`);
        if (s.firstLine !== undefined) d.push(`text-indent:${s.firstLine}pt`);
        if (s.keepNext) d.push('break-after:avoid');
      }
      return d.length ? `${selector(s)}{${d.join(';')}}` : '';
    })
    .join('\n');
}

/** A stable, XML-safe id for a style name (used by Word export). */
export const styleId = (name: string) => 'cf' + cleanName(name).replace(/[^A-Za-z0-9]/g, '');

export function describe(s: StyleDef): string {
  const parts: string[] = [];
  if (s.font) parts.push(s.font);
  if (s.size) parts.push(s.size + ' pt');
  if (s.bold) parts.push('bold');
  if (s.italic) parts.push('italic');
  if (s.underline) parts.push('underlined');
  if (s.color) parts.push(s.color);
  if (s.kind === 'paragraph') {
    if (s.align) parts.push(s.align);
    if (s.before !== undefined || s.after !== undefined) parts.push(`space ${s.before ?? 0}/${s.after ?? 0} pt`);
    if (s.lineHeight) parts.push(`line ${s.lineHeight}×`);
  }
  return parts.join(' · ') || 'No formatting';
}

/** Paragraph style: a name on a paragraph or heading. */
export const ParagraphStyle = Extension.create({
  name: 'paragraphStyle',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          pstyle: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-pstyle'),
            renderHTML: (a) => (a.pstyle ? { 'data-pstyle': cleanName(a.pstyle) } : {}),
          },
        },
      },
    ];
  },
});

/** Character style: a name on a run of text. */
export const CharacterStyle = Mark.create({
  name: 'charStyle',
  addAttributes() {
    return { name: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'span[data-cstyle]', getAttrs: (el) => ({ name: cleanName((el as HTMLElement).getAttribute('data-cstyle')) }) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', { 'data-cstyle': cleanName(HTMLAttributes.name) }, 0];
  },
});

/** Build a style from the formatting at the selection (the way "Create a style from selection" does). */
export function styleFromSelection(editor: Editor, name: string, kind: StyleDef['kind']): StyleDef | null {
  const text = editor.getAttributes('textStyle') as { fontFamily?: string; fontSize?: string; color?: string };
  const block = editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph') as {
    textAlign?: string;
    spacing?: number;
    blockStyle?: { before?: number; after?: number; firstLine?: number; keepNext?: boolean };
  };
  const raw: Record<string, unknown> = {
    name,
    kind,
    font: text.fontFamily?.replace(/["']/g, '').split(',')[0].trim(),
    size: text.fontSize ? parseFloat(text.fontSize) : undefined,
    color: /^#[0-9a-f]{6}$/i.test(text.color ?? '') ? text.color : undefined,
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
  };
  if (kind === 'paragraph') {
    raw.align = block.textAlign;
    raw.lineHeight = block.spacing;
    raw.before = block.blockStyle?.before;
    raw.after = block.blockStyle?.after;
    raw.firstLine = block.blockStyle?.firstLine;
    raw.keepNext = block.blockStyle?.keepNext;
  }
  return cleanStyle(raw);
}

/** Names of the styles in use by the document, and how many places use each. */
export function usage(editor: Editor): Map<string, number> {
  const counts = new Map<string, number>();
  editor.state.doc.descendants((node) => {
    const p = node.attrs?.pstyle;
    if (p) counts.set(p, (counts.get(p) ?? 0) + 1);
    for (const m of node.marks ?? []) if (m.type.name === 'charStyle' && m.attrs.name) counts.set(m.attrs.name, (counts.get(m.attrs.name) ?? 0) + 1);
    return true;
  });
  return counts;
}

/** Remove a style's name from every block and run that uses it (formatting returns to the default). */
export function detach(editor: Editor, name: string): number {
  let n = 0;
  const tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    if (node.attrs?.pstyle === name) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, pstyle: null });
      n++;
    }
    return true;
  });
  const mark = editor.schema.marks.charStyle;
  if (mark) {
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.marks.some((m) => m.type === mark && m.attrs.name === name)) {
        tr.removeMark(pos, pos + node.nodeSize, mark.create({ name }));
        n++;
      }
      return true;
    });
  }
  if (n) editor.view.dispatch(tr);
  return n;
}
