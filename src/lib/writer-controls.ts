// Content controls for Writer: rich-text, picture, building-block and repeating-section containers with a title
// and tag, plus the helpers to add and remove repeated items. Plain text, drop-down, combo box and date
// controls are the existing form fields.
import { Node, type Editor, type JSONContent } from '@tiptap/core';
import type { Node as ProseNode } from '@tiptap/pm/model';
import { cleanKey, } from './writer-insert';
import { svgUri } from './writer-shapes';

export const CONTROL_KINDS = ['rich', 'picture', 'building', 'repeating'] as const;
export type ControlKind = (typeof CONTROL_KINDS)[number];
const KIND_NAMES: Record<ControlKind, string> = { rich: 'Rich text', picture: 'Picture', building: 'Building block', repeating: 'Repeating section' };
export const kindName = (k: ControlKind) => KIND_NAMES[k];

export const ContentControl = Node.create({
  name: 'contentControl',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      kind: { default: 'rich', parseHTML: (el: HTMLElement) => ((CONTROL_KINDS as readonly string[]).includes(el.dataset.kind ?? '') ? el.dataset.kind : 'rich') },
      title: { default: '', parseHTML: (el: HTMLElement) => cleanKey(el.dataset.title) },
      tag: { default: '', parseHTML: (el: HTMLElement) => cleanKey(el.dataset.tag) },
      locked: { default: false, parseHTML: (el: HTMLElement) => el.dataset.locked === 'true' },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-cc]' }];
  },
  renderHTML({ node }) {
    const a = node.attrs;
    return ['div', { 'data-cc': '', 'data-kind': (CONTROL_KINDS as readonly string[]).includes(a.kind) ? a.kind : 'rich', 'data-title': cleanKey(a.title), 'data-tag': cleanKey(a.tag), ...(a.locked ? { 'data-locked': 'true' } : {}) }, 0];
  },
});

const placeholderSvg = svgUri('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140" viewBox="0 0 240 140"><rect width="240" height="140" fill="#eef2f6" stroke="#9aa7b4" stroke-dasharray="6 4"/><text x="120" y="76" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#5b6877">Click to add a picture</text></svg>');
export function controlJson(kind: ControlKind, title = '', inner?: JSONContent[]): JSONContent {
  const body: JSONContent[] =
    inner ??
    (kind === 'picture'
      ? [{ type: 'image', attrs: { src: placeholderSvg, width: 240, height: 140, alt: 'Picture placeholder' } }]
      : [{ type: 'paragraph', content: [{ type: 'text', text: kind === 'repeating' ? 'Item' : 'Click to enter text' }] }]);
  return { type: 'contentControl', attrs: { kind, title: title || kindName(kind), tag: '', locked: false }, content: body };
}

export interface Found {
  node: ProseNode;
  pos: number;
}
/** The innermost content control around the cursor, optionally of one kind. */
export function findControl(editor: Editor, kind?: ControlKind): Found | null {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === 'contentControl' && (!kind || node.attrs.kind === kind)) return { node, pos: $from.before(d) };
  }
  return null;
}
/** Repeat the item the cursor is in (inside a repeating section) just after it. */
export function addRepeat(editor: Editor): string | null {
  const c = findControl(editor, 'repeating');
  if (!c) return 'Put the cursor inside a repeating section first.';
  if (c.node.attrs.locked) return 'This control is locked.';
  const copy = c.node.type.create(c.node.attrs, c.node.content);
  editor.view.dispatch(editor.state.tr.insert(c.pos + c.node.nodeSize, copy));
  return null;
}
/** Remove the item the cursor is in, unless it is the only one left in a run of repeated items. */
export function removeRepeat(editor: Editor): string | null {
  const c = findControl(editor, 'repeating');
  if (!c) return 'Put the cursor inside a repeating section first.';
  if (c.node.attrs.locked) return 'This control is locked.';
  const { doc } = editor.state;
  const after = doc.resolve(c.pos + c.node.nodeSize).nodeAfter;
  const before = doc.resolve(c.pos).nodeBefore;
  const sibling = (n: ProseNode | null | undefined) => n?.type.name === 'contentControl' && n.attrs.kind === 'repeating' && n.attrs.title === c.node.attrs.title;
  if (!sibling(after) && !sibling(before)) return 'A repeating section needs at least one item.';
  editor.view.dispatch(editor.state.tr.delete(c.pos, c.pos + c.node.nodeSize));
  return null;
}
export function setControlProps(editor: Editor, props: { title?: string; tag?: string; locked?: boolean }): string | null {
  const c = findControl(editor);
  if (!c) return 'Put the cursor inside a content control first.';
  editor.view.dispatch(editor.state.tr.setNodeMarkup(c.pos, null, { ...c.node.attrs, ...(props.title !== undefined ? { title: cleanKey(props.title) } : {}), ...(props.tag !== undefined ? { tag: cleanKey(props.tag) } : {}), ...(props.locked !== undefined ? { locked: props.locked } : {}) }));
  return null;
}
