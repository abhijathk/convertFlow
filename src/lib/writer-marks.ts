import { Extension, Mark, Node, type Editor } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { isHistoryTransaction } from '@tiptap/pm/history';
import { canJoin, ReplaceStep } from '@tiptap/pm/transform';
import { Fragment } from '@tiptap/pm/model';

export const ScriptMark = Mark.create({
  name: 'script',
  addAttributes() {
    return { position: { default: 'sup' } };
  },
  parseHTML() {
    return ['sub', 'sup'].map((position) => ({ tag: position, attrs: { position } }));
  },
  renderHTML({ mark }) {
    return [mark.attrs.position === 'sub' ? 'sub' : 'sup', {}, 0];
  },
});
export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break]' }];
  },
  renderHTML() {
    return ['div', { 'data-page-break': '', style: 'break-after:page' }];
  },
});
export const ParagraphLayout = Extension.create({
  name: 'paragraphLayout',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (e) => Number(e.dataset.indent) || 0,
            renderHTML: (a) =>
              a.indent ? { 'data-indent': a.indent, style: 'margin-left:' + a.indent * 24 + 'px' } : {},
          },
          rightIndent: {
            default: 0,
            parseHTML: (e) => Number(e.dataset.rightIndent) || 0,
            renderHTML: (a) =>
              a.rightIndent
                ? { 'data-right-indent': a.rightIndent, style: 'margin-right:' + a.rightIndent * 24 + 'px' }
                : {},
          },
          spacing: {
            default: null,
            parseHTML: (e) => e.style.lineHeight || null,
            renderHTML: (a) => (a.spacing ? { style: 'line-height:' + a.spacing } : {}),
          },
        },
      },
    ];
  },
});

export const Revision = Mark.create({
  name: 'revision',
  inclusive: false,
  clearable: false,
  addAttributes() {
    return { kind: { default: 'insert' }, key: { default: '' }, date: { default: '' }, author: { default: 'Writer' } };
  },
  parseHTML() {
    return ['ins', 'del'].map((tag) => ({
      tag,
      getAttrs: () => ({ kind: tag === 'ins' ? 'insert' : 'delete', key: crypto.randomUUID() }),
    }));
  },
  renderHTML({ mark }) {
    return [mark.attrs.kind === 'insert' ? 'ins' : 'del', { 'data-change': mark.attrs.key }, 0];
  },
});

// Track a single paragraph split or join by attaching the pending boundary to the following block.
// Only plain, top-level paragraph pairs are safe to rejoin without changing container semantics.
export function tracking(enabled: () => boolean, author = () => 'Writer') {
  return Extension.create({
    name: 'tracking',
    addGlobalAttributes() {
      return [
        {
          types: ['paragraph', 'heading'],
          attributes: {
            boundary: {
              default: null,
              keepOnSplit: false,
              parseHTML: () => null,
              renderHTML: (attrs) => (attrs.boundary ? { 'data-boundary': attrs.boundary.kind } : {}),
            },
          },
        },
      ];
    },
    addProseMirrorPlugins() {
      return [
        new Plugin({
          appendTransaction(transactions, old, state) {
            if (
              !enabled() ||
              transactions.some(
                (t) => isHistoryTransaction(t) || t.getMeta('remoteEdit') || t.getMeta('reviewDecision'),
              ) ||
              !transactions.some((t) => t.docChanged)
            )
              return;
            const steps = transactions.flatMap((t) => t.steps);
            const step = steps[0];
            if (steps.length === 1 && step instanceof ReplaceStep) {
              const split =
                step.from === step.to &&
                step.slice.size === 2 &&
                step.slice.openStart === 1 &&
                step.slice.openEnd === 1;
              const join = step.to - step.from === 2 && step.slice.size === 0;
              if (split || join) {
                const pair = split ? state.doc : old.doc;
                const at = step.from + 1;
                const boundary = pair.resolve(at);
                const before = boundary.nodeBefore,
                  after = boundary.nodeAfter;
                if (boundary.depth === 0 && before?.type.name === 'paragraph' && after?.type.name === 'paragraph') {
                  const tr = state.tr;
                  if (join && after.attrs.boundary?.kind === 'insert') return;
                  if (join) tr.split(step.from, 1, [{ type: after.type, attrs: after.attrs }]);
                  const revision = after.attrs.boundary ?? {
                    key: crypto.randomUUID(),
                    kind: split ? 'insert' : 'delete',
                  };
                  return tr.setNodeAttribute(at, 'boundary', revision);
                }
              }
            }
            const from = old.doc.content.findDiffStart(state.doc.content);
            const end = old.doc.content.findDiffEnd(state.doc.content);
            if (from == null || !end) return;
            const overlap = Math.max(0, from - Math.min(end.a, end.b));
            const a = end.a + overlap,
              b = end.b + overlap;
            if (
              !old.doc.resolve(from).sameParent(old.doc.resolve(a)) ||
              !state.doc.resolve(from).sameParent(state.doc.resolve(b))
            )
              return;
            const before = old.doc.slice(from, a).content,
              after = state.doc.slice(from, b).content;
            if (
              before.content.some((n) => !n.isText) ||
              after.content.some((n) => !n.isText) ||
              before.textBetween(0, before.size) === after.textBetween(0, after.size)
            )
              return;
            const tr = state.tr,
              mark = state.schema.marks.revision;
            const attrs = { author: author(), key: crypto.randomUUID(), date: new Date().toISOString() };
            if (b > from) tr.addMark(from, b, mark.create({ ...attrs, kind: 'insert' }));
            const removed = before.content
              .filter((n) => mark.isInSet(n.marks)?.attrs.kind !== 'insert')
              .map((n) => n.mark(mark.create({ ...attrs, kind: 'delete' }).addToSet(n.marks)));
            if (removed.length) tr.insert(from, Fragment.fromArray(removed));
            return tr.docChanged ? tr : null;
          },
        }),
      ];
    },
  });
}
export function edits(editor: Editor) {
  const changes = new Map<string, { from: number; to: number }>();
  editor.state.doc.descendants((node, pos) => {
    if (node.attrs.boundary) changes.set(node.attrs.boundary.key, { from: pos + 1, to: pos + 1 });
    const change = editor.schema.marks.revision.isInSet(node.marks);
    if (!change) return;
    const key = change.attrs.key;
    changes.set(key, { from: changes.get(key)?.from ?? pos, to: pos + node.nodeSize });
  });
  return changes;
}
export function decide(editor: Editor, accept: boolean, all: boolean) {
  const changes = edits(editor);
  const next = [...changes].find(([, r]) => r.to >= editor.state.selection.from) ?? [...changes][0];
  if (!next) return;
  const tr = editor.state.tr.setMeta('reviewDecision', true);
  editor.state.doc.descendants((node, pos) => {
    const boundary = node.attrs.boundary;
    if (boundary && (all || boundary.key === next[0])) {
      const at = tr.mapping.map(pos);
      if ((boundary.kind === 'delete') === accept && canJoin(tr.doc, at)) tr.join(at);
      else tr.setNodeAttribute(at, 'boundary', null);
    }
    const mark = editor.schema.marks.revision.isInSet(node.marks);
    if (!mark || (!all && mark.attrs.key !== next[0])) return;
    const from = tr.mapping.map(pos),
      to = from + node.nodeSize;
    if ((mark.attrs.kind === 'delete') === accept) tr.delete(from, to);
    else tr.removeMark(from, to, mark);
  });
  editor.view.dispatch(tr);
  editor.commands.focus();
}
