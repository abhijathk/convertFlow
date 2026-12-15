import type { Editor } from '@tiptap/core';
import type { Mark } from '@tiptap/pm/model';

export function textStatistics(text: string) {
  return [
    text.match(/\S+/gu)?.length ?? 0,
    Array.from(text).length,
    Array.from(text.replace(/\s/gu, '')).length,
    text.split(/\r?\n/).filter((line) => line.trim()).length,
  ];
}

// Exclude annotations, links and review history from a format transfer.
const formatting = ['bold', 'italic', 'strike', 'underline', 'code', 'highlight', 'textStyle', 'typography', 'script'];
export function readFormat(editor: Editor) {
  const { selection, storedMarks } = editor.state;
  const { $from } = selection;
  const marks = selection.empty ? (storedMarks ?? $from.marks()) : ($from.nodeAfter?.marks ?? $from.marks());
  return marks.filter((mark) => formatting.includes(mark.type.name));
}
export function applyFormat(editor: Editor, marks: readonly Mark[]) {
  const chain = editor.chain();
  for (const name of formatting) if (editor.schema.marks[name]) chain.unsetMark(name);
  for (const mark of marks) chain.setMark(mark.type.name, mark.attrs);
  return chain.run();
}

export function mergeClipboardHTML(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  // Retain structure, links and emphasis while inheriting the destination typography.
  for (const node of template.content.querySelectorAll('*')) {
    node.removeAttribute('style');
    node.removeAttribute('class');
    if (node.matches('font,span,mark')) node.replaceWith(...node.childNodes);
  }
  return template.innerHTML;
}

import { CellSelection, cellAround } from '@tiptap/pm/tables';

export function selectTablePart(editor: Editor, part: 'row' | 'column' | 'cell') {
  const { selection, tr } = editor.state;
  const cell = selection instanceof CellSelection ? selection.$anchorCell : cellAround(selection.$from);
  if (!cell) return false;
  const range =
    part === 'row'
      ? CellSelection.rowSelection(cell)
      : part === 'column'
        ? CellSelection.colSelection(cell)
        : new CellSelection(cell);
  editor.view.dispatch(tr.setSelection(range).scrollIntoView());
  editor.view.focus();
  return true;
}
