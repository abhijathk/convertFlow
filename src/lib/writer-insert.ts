// Insert tools for Writer: bookmarks and cross-references, text boxes, signature lines, cover pages,
// saved quick parts, document properties and text from a file. The data model and the pure helpers live
// here and are unit-tested; writer.ts only wires them to the ribbon.
import { Mark, Node, type Editor, type JSONContent } from '@tiptap/core';

/** A safe name for a bookmark, quick part or property: letters, digits, spaces, `_` and `-`. */
export const cleanKey = (s: unknown) =>
  String(s ?? '')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
/** An element id for a bookmark name (stable, ASCII-safe). */
export const bookmarkId = (name: string) => 'bm-' + Array.from(cleanKey(name)).map((c) => (/[A-Za-z0-9_-]/.test(c) ? c : 'u' + c.codePointAt(0)!.toString(16))).join('');

export const Bookmark = Mark.create({
  name: 'bookmark',
  inclusive: false,
  excludes: '',
  addAttributes() {
    return { name: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'span[data-bookmark]', getAttrs: (el) => ({ name: cleanKey((el as HTMLElement).getAttribute('data-bookmark')) }) }];
  },
  renderHTML({ HTMLAttributes }) {
    const name = cleanKey(HTMLAttributes.name);
    return ['span', { 'data-bookmark': name, id: bookmarkId(name) }, 0];
  },
});

export const TextBox = Node.create({
  name: 'textBox',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return { float: { default: 'none', parseHTML: (el) => (['left', 'right'].includes(el.getAttribute('data-float') ?? '') ? el.getAttribute('data-float') : 'none') } };
  },
  parseHTML() {
    return [{ tag: 'div[data-textbox]' }];
  },
  renderHTML({ node }) {
    return ['div', { 'data-textbox': '', 'data-float': ['left', 'right'].includes(node.attrs.float) ? node.attrs.float : 'none' }, 0];
  },
});

export const SignatureLine = Node.create({
  name: 'signatureLine',
  group: 'block',
  atom: true,
  addAttributes() {
    const text = (k: string) => ({ default: '', parseHTML: (el: HTMLElement) => cleanKey(el.getAttribute('data-' + k)) });
    return { signer: text('signer'), role: text('role') };
  },
  parseHTML() {
    return [{ tag: 'div[data-signature]' }];
  },
  renderHTML({ node }) {
    const signer = cleanKey(node.attrs.signer);
    const role = cleanKey(node.attrs.role);
    return ['div', { 'data-signature': '', 'data-signer': signer, 'data-role': role }, ['span', { class: 'sig-x' }, '×'], ['div', { class: 'sig-line' }], ['small', signer || 'Signer'], ['small', role]];
  },
});

// ── Cover pages ──
export type CoverStyle = 'Classic' | 'Bold' | 'Minimal';
export interface CoverFields {
  title: string;
  subtitle: string;
  author: string;
  date: string;
}
const para = (text: string, attrs: Record<string, unknown> = {}): JSONContent =>
  text ? { type: 'paragraph', attrs, content: [{ type: 'text', text }] } : { type: 'paragraph', attrs };
/** The blocks of a cover page, ending in a page break so the document starts on page 2. */
export function coverPage(style: CoverStyle, f: CoverFields): JSONContent[] {
  const centre = { textAlign: 'center' };
  const space = (before: number, after = 8) => ({ blockStyle: { before, after, firstLine: 0, widows: true } });
  const sized = (text: string, size: string, bold = false): JSONContent => ({
    type: 'paragraph',
    attrs: style === 'Minimal' ? {} : centre,
    content: text ? [{ type: 'text', text, marks: [{ type: 'textStyle', attrs: { fontSize: size } }, ...(bold ? [{ type: 'bold' }] : [])] }] : [],
  });
  const title = f.title.trim() || 'Document title';
  const out: JSONContent[] = [];
  if (style === 'Classic') {
    out.push(para('', space(150)), { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [{ type: 'text', text: title }] }, sized(f.subtitle.trim(), '16pt'), para('', space(90)), sized(f.author.trim(), '14pt'), sized(f.date.trim(), '12pt'));
  } else if (style === 'Bold') {
    out.push(para('', space(110)), sized(title.toUpperCase(), '34pt', true), sized(f.subtitle.trim(), '18pt'), para('', space(130)), sized(f.author.trim(), '14pt', true), sized(f.date.trim(), '12pt'));
  } else {
    out.push(para('', space(220)), { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: title }] }, sized(f.subtitle.trim(), '14pt'), para('', space(60)), sized([f.author.trim(), f.date.trim()].filter(Boolean).join(' · '), '11pt'));
  }
  out.push({ type: 'pageBreak' }, { type: 'paragraph' });
  return out;
}

// ── Quick parts (saved snippets) ──
export interface Part {
  name: string;
  content: JSONContent[];
}
export const MAX_PARTS = 40;
export const MAX_PART_BYTES = 100_000;
export function parseParts(raw: string | null): Part[] {
  try {
    const list = JSON.parse(raw ?? '[]');
    if (!Array.isArray(list)) return [];
    return list
      .map((p) => ({ name: cleanKey(p?.name), content: Array.isArray(p?.content) ? (p.content as JSONContent[]) : [] }))
      .filter((p) => p.name && p.content.length && JSON.stringify(p.content).length <= MAX_PART_BYTES)
      .slice(0, MAX_PARTS);
  } catch {
    return [];
  }
}
/** Add (or replace by name) a part; returns the new list, or an error message. */
export function withPart(parts: Part[], name: string, content: JSONContent[]): Part[] | string {
  const n = cleanKey(name);
  if (!n) return 'Give the quick part a name.';
  if (!content.length) return 'Select something to save first.';
  if (JSON.stringify(content).length > MAX_PART_BYTES) return 'That selection is too large for a quick part (100 KB at most).';
  const rest = parts.filter((p) => p.name !== n);
  if (rest.length >= MAX_PARTS) return 'You can keep ' + MAX_PARTS + ' quick parts; delete one first.';
  return [...rest, { name: n, content }];
}

// ── Document properties ──
export const PROPERTY_KEYS = ['title', 'author', 'subject', 'keywords', 'company'] as const;
export type DocProps = Record<(typeof PROPERTY_KEYS)[number], string>;
export const emptyProps = (): DocProps => ({ title: '', author: '', subject: '', keywords: '', company: '' });
export function cleanProps(raw: unknown): DocProps {
  const out = emptyProps();
  if (raw && typeof raw === 'object') for (const k of PROPERTY_KEYS) out[k] = String((raw as Record<string, unknown>)[k] ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
  return out;
}

// ── Text from a file ──
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Plain text as paragraphs: blank lines separate paragraphs, single newlines become line breaks. */
export function plainToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>')
    .join('');
}

// ── Bookmarks and cross-references ──
export interface Target {
  kind: 'Bookmark' | 'Heading';
  label: string;
  name: string;
}
/** Bookmarks and headings a cross-reference can point at, in document order. */
export function crossRefTargets(editor: Editor): Target[] {
  const out: Target[] = [];
  const seen = new Set<string>();
  editor.state.doc.descendants((node) => {
    if (node.isText) {
      for (const m of node.marks) if (m.type.name === 'bookmark' && m.attrs.name && !seen.has('b' + m.attrs.name)) (seen.add('b' + m.attrs.name), out.push({ kind: 'Bookmark', label: m.attrs.name, name: m.attrs.name }));
    } else if (node.type.name === 'heading' && node.textContent.trim()) {
      out.push({ kind: 'Heading', label: node.textContent.trim().slice(0, 60), name: 'Heading: ' + cleanKey(node.textContent) });
    }
    return true;
  });
  return out;
}
/** Where a bookmark starts, or -1. */
export function findBookmark(editor: Editor, name: string): number {
  let at = -1;
  editor.state.doc.descendants((node, pos) => {
    if (at < 0 && node.isText && node.marks.some((m) => m.type.name === 'bookmark' && m.attrs.name === name)) at = pos;
    return at < 0;
  });
  return at;
}
/** Bookmark the text of the heading `name` points to (a heading has no anchor of its own). */
export function ensureHeadingBookmark(editor: Editor, name: string): boolean {
  if (findBookmark(editor, name) >= 0) return true;
  let done = false;
  editor.state.doc.descendants((node, pos) => {
    if (!done && node.type.name === 'heading' && 'Heading: ' + cleanKey(node.textContent) === name && node.content.size) {
      editor.view.dispatch(editor.state.tr.addMark(pos + 1, pos + 1 + node.content.size, editor.schema.marks.bookmark.create({ name })));
      done = true;
    }
    return !done;
  });
  return done;
}
