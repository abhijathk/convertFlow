import { Mark, type Editor } from '@tiptap/core';

export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,
  clearable: false,
  addAttributes() {
    return { note: { default: '' }, key: { default: '' }, replies: { default: [] }, resolved: { default: false } };
  },
  parseHTML() {
    return [
      {
        tag: 'span[data-writer-note]',
        getAttrs: (node) => ({
          key: crypto.randomUUID(),
          note: node.getAttribute('data-writer-note') || '',
        }),
      },
    ];
  },
  renderHTML({ mark }) {
    return ['span', { 'data-writer-note': mark.attrs.note, title: mark.attrs.note }, 0];
  },
});

export function comments(editor: Editor) {
  const notes = new Map<
    string,
    { from: number; to: number; note: string; text: string; replies?: string[]; resolved?: boolean }
  >();
  editor.state.doc.descendants((node, pos) => {
    const mark = node.marks.find((m) => m.type.name === 'comment');
    if (!mark || !node.isText) return;
    const { key, note } = mark.attrs;
    const old = notes.get(key);
    notes.set(key, {
      from: old?.from ?? pos,
      to: pos + node.nodeSize,
      note,
      ...(mark.attrs.replies?.length ? { replies: mark.attrs.replies } : {}),
      ...(mark.attrs.resolved ? { resolved: true } : {}),
      text: (old?.text || '') + node.textContent,
    });
  });
  return notes;
}

// Keep contiguous runs together across mark boundaries, never across images or paragraphs.
export function matches(editor: Editor, query: string, exact: boolean, whole = false) {
  const hits: { from: number; to: number }[] = [];
  if (!query) return hits;
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const edge = String.raw`[\p{L}\p{M}\p{N}_]`;
  const pattern = new RegExp(whole ? `(?<!${edge})${literal}(?!${edge})` : literal, exact ? 'gu' : 'giu');
  editor.state.doc.descendants((block, pos) => {
    if (!block.isTextblock) return;
    let start = 0,
      run = '';
    const flush = () => {
      for (const m of run.matchAll(pattern)) {
        const from = pos + 1 + start + m.index!;
        hits.push({ from, to: from + m[0].length });
      }
      run = '';
    };
    block.forEach((node, offset) => {
      if (!node.isText) return flush();
      if (!run) start = offset;
      run += node.text!;
    });
    flush();
    return false;
  });
  return hits;
}

import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const FocusBlock = Extension.create({
  name: 'focusBlock',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations(state) {
            const pos = state.selection.$from;
            if (!pos.depth || !document.body.classList.contains('typing')) return null;
            return DecorationSet.create(state.doc, [
              Decoration.node(pos.before(1), pos.after(1), { class: 'current-block' }),
            ]);
          },
        },
      }),
    ];
  },
});

export function accessibilityIssues(editor: Editor) {
  const issues: { label: string; from: number; to: number; image: boolean }[] = [];
  let heading = 0;
  editor.state.doc.descendants((node, pos) => {
    function report(label: string) {
      const image = node.type.name === 'image';
      issues.push({
        label,
        from: node.isTextblock ? pos + 1 : pos,
        to: node.isTextblock ? pos + node.nodeSize - 1 : pos + node.nodeSize,
        image,
      });
    }
    switch (node.type.name) {
      case 'image':
        if (!node.attrs.alt?.trim()) report('Picture without alternative text');
        break;
      case 'heading':
        if (!node.textContent.trim()) report('Empty heading');
        if (node.attrs.level > heading + 1) report('Skipped heading level — ' + node.textContent.slice(0, 60));
        heading = node.attrs.level;
        break;
      case 'formField':
        if (!node.attrs.label?.trim()) report('Unlabelled form field');
        if (node.attrs.required && !node.attrs.value) report('Empty required field — ' + node.attrs.label);
        break;
      case 'table':
        if (!node.content.content.some((row) => row.content.content.some((cell) => cell.type.name === 'tableHeader')))
          report('Table without a header row or column');
        break;
      case 'text':
        if (
          node.marks.some((mark) => mark.type.name === 'link') &&
          /^(click here|here|more|read more)$/i.test(node.text?.trim() || '')
        )
          report('Use a descriptive link — ' + node.text);
    }
  });
  return issues;
}
