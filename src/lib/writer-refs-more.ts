// References extras for the Word Editor: footnote/endnote number formats, numbered captions, and "Add text" levels for the
// table of contents. Pure helpers plus one small extension.
import { Extension, type Editor } from '@tiptap/core';

export const NOTE_FORMATS = ['1, 2, 3', 'i, ii, iii', 'I, II, III', 'a, b, c', 'A, B, C', '*, †, ‡'] as const;
export type NoteFormat = (typeof NOTE_FORMATS)[number];
const CSS_STYLE: Record<NoteFormat, string> = { '1, 2, 3': 'decimal', 'i, ii, iii': 'lower-roman', 'I, II, III': 'upper-roman', 'a, b, c': 'lower-alpha', 'A, B, C': 'upper-alpha', '*, †, ‡': 'note-symbols' };
export const cleanNoteFormat = (v: unknown, fallback: NoteFormat): NoteFormat => ((NOTE_FORMATS as readonly string[]).includes(String(v)) ? (v as NoteFormat) : fallback);
export const cleanStart = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 1 && n <= 999 ? n : 1; };
export interface NoteOpts { foot: NoteFormat; end: NoteFormat; footStart: number; endStart: number }
export const DEFAULT_NOTES: NoteOpts = { foot: '1, 2, 3', end: 'i, ii, iii', footStart: 1, endStart: 1 };
/** CSS that numbers the notes the way the options say. The numbers come from CSS counters, so the format applies at once. */
export function noteCss(o: Partial<NoteOpts> | undefined, scope = 'article .tiptap'): string {
  const f = cleanNoteFormat(o?.foot, DEFAULT_NOTES.foot), e = cleanNoteFormat(o?.end, DEFAULT_NOTES.end), fs = cleanStart(o?.footStart), es = cleanStart(o?.endStart);
  if (f === DEFAULT_NOTES.foot && e === DEFAULT_NOTES.end && fs === 1 && es === 1) return '';
  return `@counter-style note-symbols{system:symbolic;symbols:'*' '†' '‡' '§';suffix:''}\n${scope}{counter-reset:footnotes ${fs - 1} endnotes ${es - 1}}\n${scope} sup[data-note-kind='footnote']::before{content:counter(footnotes,${CSS_STYLE[f]})}\n${scope} sup[data-note-kind='endnote']::before{content:counter(endnotes,${CSS_STYLE[e]})}`;
}
const ROMAN: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
export function formatNumber(n: number, format: NoteFormat): string {
  const v = Math.max(1, Math.floor(n));
  switch (format) {
    case 'i, ii, iii': case 'I, II, III': { let r = '', x = v; for (const [k, s] of ROMAN) while (x >= k) { r += s; x -= k; } return format === 'I, II, III' ? r.toUpperCase() : r; }
    case 'a, b, c': case 'A, B, C': { let r = '', x = v; while (x > 0) { x--; r = String.fromCharCode(97 + (x % 26)) + r; x = Math.floor(x / 26); } return format === 'A, B, C' ? r.toUpperCase() : r; }
    case '*, †, ‡': { const s = ['*', '†', '‡', '§']; return s[(v - 1) % 4].repeat(Math.floor((v - 1) / 4) + 1); }
    default: return String(v);
  }
}

// ── Captions ──
export const CAPTION_LABELS = ['Figure', 'Table', 'Equation', 'Chart', 'Photo', 'Diagram'] as const;
export const cleanLabel = (v: unknown) => { const t = String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, 24); return /^[\p{L}][\p{L}\p{N} .-]*$/u.test(t) ? t : 'Figure'; };
/** The number for the next caption with this label, given the text of the captions already in the document. */
export function nextCaptionNumber(captions: string[], label: string): number {
  const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(`^${esc}\\s+(\\d+)\\b`, 'i');
  return captions.reduce((m, c) => { const x = re.exec(c.trim()); return x ? Math.max(m, +x[1]) : m; }, 0) + 1;
}
export const captionText = (label: string, n: number, text: string) => `${label} ${n}${text.trim() ? ': ' + text.trim() : ''}`;
export function existingCaptions(editor: Editor): string[] {
  const out: string[] = [];
  editor.state.doc.descendants((node) => { if (node.isTextblock && node.childCount && node.firstChild!.marks.some((m) => m.type.name === 'reference' && m.attrs.kind === 'Figures')) out.push(node.textContent); });
  return out;
}
/** Inserts a numbered caption above or below the block that holds the cursor. */
export function insertCaption(editor: Editor, label: string, text: string, where: 'above' | 'below'): string {
  const clean = cleanLabel(label), line = captionText(clean, nextCaptionNumber(existingCaptions(editor), clean), text);
  const { $from } = editor.state.selection, depth = Math.max(1, $from.depth), at = where === 'above' ? $from.before(depth) : $from.after(depth);
  editor.chain().focus().insertContentAt(at, { type: 'paragraph', content: [{ type: 'text', text: line, marks: [{ type: 'reference', attrs: { kind: 'Figures' } }, { type: 'italic' }] }] }).run();
  return line;
}

// ── Table of contents: "Add text" ──
export const TocLevel = Extension.create({
  name: 'tocLevel',
  addGlobalAttributes() {
    return [{ types: ['paragraph'], attributes: { tocLevel: { default: 0, parseHTML: (el: HTMLElement) => cleanLevel(el.dataset.tocLevel), renderHTML: (a: Record<string, unknown>) => (cleanLevel(a.tocLevel) ? { 'data-toc-level': String(cleanLevel(a.tocLevel)) } : {}) } } }];
  },
});
export const cleanLevel = (v: unknown) => { const n = Math.round(Number(v)); return n >= 1 && n <= 3 ? n : 0; };
export function setTocLevel(editor: Editor, level: number): boolean {
  if (editor.isActive('heading')) return false;
  return editor.chain().focus().updateAttributes('paragraph', { tocLevel: cleanLevel(level) }).run();
}
