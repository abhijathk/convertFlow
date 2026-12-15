import { Mark, type Editor } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import type { Node } from '@tiptap/pm/model';

// A document editing aid. This does not encrypt, hide or authenticate content.
const cache = new WeakMap<Node, string>();
function protectedRuns(doc: Node) {
  const previous = cache.get(doc);
  if (previous !== undefined) return previous;
  const runs: string[] = [];
  let end = -1;
  doc.descendants((node, pos) => {
    if (!node.isText || !node.marks.some((mark) => mark.type.name === 'lockedText')) return;
    if (end !== pos) runs.push('');
    runs[runs.length - 1] += node.text;
    end = pos + node.nodeSize;
  });
  const result = JSON.stringify(runs);
  cache.set(doc, result);
  return result;
}

export function lockedText(blocked: () => void) {
  return Mark.create({
    name: 'lockedText',
    inclusive: false,
    clearable: false,
    renderHTML() {
      return ['span', { 'data-locked-text': '', title: 'Text locked · Review → Unlock text' }, 0];
    },
    addProseMirrorPlugins() {
      return [
        new Plugin({
          filterTransaction(tr, state) {
            if (!tr.docChanged || tr.getMeta('changeLock')) return true;
            if (protectedRuns(state.doc) === protectedRuns(tr.doc)) return true;
            if (!tr.getMeta('remoteEdit')) blocked();
            return false;
          },
        }),
      ];
    },
  });
}
export function toggleLock(editor: Editor, lock: boolean) {
  const { selection, doc, tr, schema } = editor.state;
  if (selection.empty || !doc.textBetween(selection.from, selection.to).length) return false;
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (!node.isText) return;
    const a = Math.max(pos, selection.from),
      b = Math.min(pos + node.nodeSize, selection.to);
    if (lock) tr.addMark(a, b, schema.marks.lockedText.create());
    else tr.removeMark(a, b, schema.marks.lockedText);
  });
  editor.view.dispatch(tr.setMeta('changeLock', true).setMeta('addToHistory', false));
  editor.commands.focus();
  return true;
}
