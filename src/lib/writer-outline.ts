// Outline view for Writer: collapse and expand under a heading, show only headings up to a level, show only
// each paragraph's first line, and promote or demote. Collapsing is a heading attribute (so it is saved with the
// document); what is hidden is worked out from the document and drawn as decorations, never deleted.
import { Extension, type Editor } from '@tiptap/core';
import type { Node as ProseNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/**
 * Indexes of the top-level blocks to hide. `show` is the deepest heading level to display (0 = show everything,
 * including body text); a collapsed heading hides everything up to the next heading of the same or higher rank.
 */
export function hiddenBlocks(blocks: { heading: number; collapsed: boolean }[], show: number): Set<number> {
  const hidden = new Set<number>();
  let collapsedAt: number | null = null;
  blocks.forEach((b, i) => {
    if (b.heading) {
      if (collapsedAt !== null && b.heading > collapsedAt) return void hidden.add(i);
      collapsedAt = null;
      if (show && b.heading > show) hidden.add(i);
      if (b.collapsed) collapsedAt = b.heading;
    } else if (collapsedAt !== null || show) hidden.add(i);
  });
  return hidden;
}
const summarise = (doc: ProseNode) => {
  const out: { heading: number; collapsed: boolean }[] = [];
  doc.forEach((n) => out.push({ heading: n.type.name === 'heading' ? (n.attrs.level as number) : 0, collapsed: !!n.attrs.collapsed }));
  return out;
};

export const outlineKey = new PluginKey<{ show: number; decorations: DecorationSet }>('writerOutline');
function build(doc: ProseNode, show: number): DecorationSet {
  const hidden = hiddenBlocks(summarise(doc), show);
  const decorations: Decoration[] = [];
  let i = 0;
  doc.forEach((node, offset) => {
    if (hidden.has(i)) decorations.push(Decoration.node(offset, offset + node.nodeSize, { class: 'outline-hidden' }));
    i++;
  });
  return DecorationSet.create(doc, decorations);
}
export const OutlineView = Extension.create({
  name: 'outlineView',
  addGlobalAttributes() {
    return [
      {
        types: ['heading'],
        attributes: {
          collapsed: {
            default: false,
            parseHTML: (el: HTMLElement) => el.dataset.collapsed === 'true',
            renderHTML: (a: Record<string, unknown>) => (a.collapsed ? { 'data-collapsed': 'true' } : {}),
          },
        },
      },
    ];
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: outlineKey,
        state: {
          init: (_, state) => ({ show: 0, decorations: build(state.doc, 0) }),
          apply(tr, old) {
            const meta = tr.getMeta(outlineKey) as number | undefined;
            if (meta === undefined && !tr.docChanged) return old;
            const show = meta ?? old.show;
            return { show, decorations: build(tr.doc, show) };
          },
        },
        props: { decorations: (state) => outlineKey.getState(state)?.decorations },
      }),
    ];
  },
});

export const showLevel = (editor: Editor): number => outlineKey.getState(editor.state)?.show ?? 0;
/** Show headings up to `level` (0 = all levels and body text). */
export function setShowLevel(editor: Editor, level: number): void {
  editor.view.dispatch(editor.state.tr.setMeta(outlineKey, level));
}
/** The heading the cursor is in or under: its position, or null before the first heading. */
export function currentHeading(editor: Editor): { pos: number; node: ProseNode } | null {
  const { doc, selection } = editor.state;
  let found: { pos: number; node: ProseNode } | null = null;
  doc.forEach((node, offset) => {
    if (offset <= selection.from && node.type.name === 'heading') found = { pos: offset, node };
  });
  return found;
}
/** Expand or collapse the heading at the cursor (or all headings when `all`). Returns how many changed. */
export function setCollapsed(editor: Editor, collapsed: boolean, all = false): number {
  const tr = editor.state.tr;
  let changed = 0;
  const here = all ? null : currentHeading(editor);
  editor.state.doc.forEach((node, offset) => {
    if (node.type.name !== 'heading' || !!node.attrs.collapsed === collapsed) return;
    if (!all && offset !== here?.pos) return;
    tr.setNodeMarkup(offset, null, { ...node.attrs, collapsed });
    changed++;
  });
  if (changed) editor.view.dispatch(tr);
  return changed;
}
/** Show only the first line of each paragraph, a view setting on the article. */
export function setFirstLineOnly(article: HTMLElement, on: boolean) {
  article.dataset.firstLine = on ? 'true' : '';
}
