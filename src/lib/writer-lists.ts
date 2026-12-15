// List tools for Writer: number and bullet formats, multilevel schemes, restart and set-start numbering,
// changing a list item's level, and custom bullet characters. Pure helpers are unit-tested; the ribbon calls the commands.
import { Extension, type Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';

export const NUMBER_FORMATS: Record<string, { label: string; css: string; word: string; suffix: string }> = {
  decimal: { label: '1. 2. 3.', css: 'decimal', word: 'decimal', suffix: '.' },
  'decimal-paren': { label: '1) 2) 3)', css: 'cf-decimal-paren', word: 'decimal', suffix: ')' },
  'decimal-zero': { label: '01. 02. 03.', css: 'decimal-leading-zero', word: 'decimalZero', suffix: '.' },
  'lower-alpha': { label: 'a. b. c.', css: 'lower-alpha', word: 'lowerLetter', suffix: '.' },
  'lower-alpha-paren': { label: 'a) b) c)', css: 'cf-lower-alpha-paren', word: 'lowerLetter', suffix: ')' },
  'upper-alpha': { label: 'A. B. C.', css: 'upper-alpha', word: 'upperLetter', suffix: '.' },
  'lower-roman': { label: 'i. ii. iii.', css: 'lower-roman', word: 'lowerRoman', suffix: '.' },
  'upper-roman': { label: 'I. II. III.', css: 'upper-roman', word: 'upperRoman', suffix: '.' },
};
export const BULLETS = ['•', '◦', '▪', '■', '–', '➢', '✓', '★', '→', '❖'];
export const SCHEMES: Record<string, { label: string; levels: string[] }> = {
  outline: { label: '1. a. i. (outline)', levels: ['decimal', 'lower-alpha', 'lower-roman'] },
  legal: { label: '1.1.1 (legal)', levels: ['decimal'] },
  outlineUpper: { label: 'A. 1. a.', levels: ['upper-alpha', 'decimal', 'lower-alpha'] },
  roman: { label: 'I. A. 1.', levels: ['upper-roman', 'upper-alpha', 'decimal'] },
  bullets: { label: '• ◦ ▪ (bullets)', levels: ['•', '◦', '▪'] },
};

/** A safe single bullet: one or two characters, nothing that could end a CSS string. */
export function cleanBullet(raw: unknown): string {
  const s = String(raw ?? '').trim();
  const first = Array.from(s).slice(0, 2).join('');
  return first && !/["'\\\n\r\u0000-\u001f<>&]/.test(first) ? first : '';
}
export const cleanFormat = (raw: unknown) => (typeof raw === 'string' && raw in NUMBER_FORMATS ? raw : 'decimal');
export const cleanScheme = (raw: unknown) => (typeof raw === 'string' && raw in SCHEMES ? raw : '');

/** The CSS `list-style-type` for an ordered list's format. */
export const numberCss = (format: unknown) => NUMBER_FORMATS[cleanFormat(format)].css;
/** The CSS `list-style-type` for a bullet list's marker (a quoted string, so any character works). */
export const bulletCss = (marker: unknown) => {
  const b = cleanBullet(marker);
  return b ? `"${b}  "` : 'disc';
};

export const ListFormat = Extension.create({
  name: 'listFormat',
  addGlobalAttributes() {
    return [
      {
        types: ['orderedList'],
        attributes: {
          format: {
            default: 'decimal',
            parseHTML: (el) => cleanFormat(el.getAttribute('data-format')),
            renderHTML: (a) => ({ 'data-format': cleanFormat(a.format), style: `list-style-type:${numberCss(a.format)}` }),
          },
        },
      },
      {
        types: ['bulletList'],
        attributes: {
          marker: {
            default: '',
            parseHTML: (el) => cleanBullet(el.getAttribute('data-marker')),
            renderHTML: (a) => (cleanBullet(a.marker) ? { 'data-marker': cleanBullet(a.marker), style: `list-style-type:${bulletCss(a.marker)}` } : {}),
          },
        },
      },
      {
        types: ['orderedList', 'bulletList'],
        attributes: {
          scheme: {
            default: '',
            parseHTML: (el) => cleanScheme(el.getAttribute('data-scheme')),
            renderHTML: (a) => (cleanScheme(a.scheme) ? { 'data-scheme': cleanScheme(a.scheme) } : {}),
          },
        },
      },
    ];
  },
});

const isList = (n: PMNode) => n.type.name === 'orderedList' || n.type.name === 'bulletList';

/** The lists around the selection, outermost first, with their document positions. */
export function listsAt(editor: Editor): { node: PMNode; pos: number; depth: number }[] {
  const { $from } = editor.state.selection;
  const out: { node: PMNode; pos: number; depth: number }[] = [];
  for (let d = 1; d <= $from.depth; d++) {
    const node = $from.node(d);
    if (isList(node)) out.push({ node, pos: $from.before(d), depth: out.length });
  }
  return out;
}
/** The nearest list (optionally of one type) around the selection. */
export function nearestList(editor: Editor, type?: 'orderedList' | 'bulletList') {
  const all = listsAt(editor).filter((l) => !type || l.node.type.name === type);
  return all[all.length - 1];
}
/** Nesting level of the list item at the selection: 1 for a top-level item, 0 when not in a list. */
export const listLevel = (editor: Editor) => listsAt(editor).length;

function patch(editor: Editor, target: { node: PMNode; pos: number } | undefined, attrs: Record<string, unknown>) {
  if (!target) return false;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(target.pos, undefined, { ...target.node.attrs, ...attrs }));
  editor.view.focus();
  return true;
}

export function setNumberFormat(editor: Editor, format: string): boolean {
  let target = nearestList(editor, 'orderedList');
  if (!target && editor.isActive('bulletList')) {
    editor.chain().focus().toggleOrderedList().run();
    target = nearestList(editor, 'orderedList');
  }
  if (!target) editor.chain().focus().toggleOrderedList().run(), (target = nearestList(editor, 'orderedList'));
  return patch(editor, target, { format: cleanFormat(format) });
}
export function setBullet(editor: Editor, marker: string): boolean {
  let target = nearestList(editor, 'bulletList');
  if (!target) editor.chain().focus().toggleBulletList().run(), (target = nearestList(editor, 'bulletList'));
  return patch(editor, target, { marker: cleanBullet(marker) });
}
export function restartNumbering(editor: Editor): boolean {
  return patch(editor, nearestList(editor, 'orderedList'), { start: 1 });
}
export function setNumberingValue(editor: Editor, value: number): boolean {
  const v = Math.floor(Number(value));
  if (!Number.isFinite(v) || v < 1 || v > 9999) return false;
  return patch(editor, nearestList(editor, 'orderedList'), { start: v });
}
/** Apply a multilevel scheme to the outermost list around the selection (nested lists follow it in CSS). */
export function applyScheme(editor: Editor, scheme: string): boolean {
  if (!cleanScheme(scheme)) return false;
  if (!listsAt(editor).length) {
    editor.chain().focus().toggleOrderedList().run();
  }
  const root = listsAt(editor)[0];
  if (!root) return false;
  const bullets = scheme === 'bullets';
  if (bullets !== (root.node.type.name === 'bulletList')) {
    editor.chain().focus()[bullets ? 'toggleBulletList' : 'toggleOrderedList']().run();
  }
  return patch(editor, listsAt(editor)[0], { scheme, ...(bullets ? {} : { format: SCHEMES[scheme].levels[0] === 'decimal' || scheme === 'legal' ? 'decimal' : SCHEMES[scheme].levels[0], start: 1 }) });
}
/** Move the current list item to `level` (1 = top level) by sinking or lifting it. */
export function changeListLevel(editor: Editor, level: number): boolean {
  const current = listLevel(editor);
  if (!current) return false;
  const target = Math.max(1, Math.min(9, Math.floor(level)));
  let guard = 12;
  while (listLevel(editor) < target && guard--) if (!editor.chain().focus().sinkListItem('listItem').run()) break;
  while (listLevel(editor) > target && guard--) if (!editor.chain().focus().liftListItem('listItem').run()) break;
  return listLevel(editor) === target;
}
