import { Node, Mark, type Editor, type JSONContent } from '@tiptap/core';

export type Source = { author: string; title: string; year: string };
export type Kind = 'Contents' | 'Figures' | 'Index' | 'Authorities' | 'Bibliography';
export type References = { sources: Source[]; citationStyle: string };

export const ReferenceList = Node.create({
  name: 'referenceList',
  group: 'block',
  content: 'paragraph+',
  isolating: true,
  addAttributes() {
    return { kind: { default: 'Contents', rendered: false } };
  },
  parseHTML() {
    return [{ tag: 'div[data-reference-list]', getAttrs: (el) => ({ kind: el.dataset.referenceList }) }];
  },
  renderHTML({ node }) {
    return ['div', { 'data-reference-list': node.attrs.kind }, 0];
  },
});
export const Reference = Mark.create({
  name: 'reference',
  inclusive: false,
  clearable: false,
  addAttributes() {
    return { kind: { default: 'Index' }, source: { default: null }, key: { default: null } };
  },
  renderHTML({ mark }) {
    return ['span', { 'data-reference': mark.attrs.kind, 'data-source': mark.attrs.source }, 0];
  },
  parseHTML() {
    return [
      { tag: 'span[data-reference]', getAttrs: (el) => ({ kind: el.dataset.reference, source: el.dataset.source }) },
    ];
  },
});

export function citation(settings: References, index: number) {
  const item = settings.sources[index];
  if (!item) return '';
  return settings.citationStyle === 'Author and year'
    ? '(' + item.author + ', ' + item.year + ')'
    : '[' + (index + 1) + ']';
}

export function referenceRows(editor: Editor, kind: Kind, settings: References) {
  const rows: JSONContent[] = [];
  function add(text: string, indent = 0) {
    if (text) rows.push({ type: 'paragraph', attrs: { indent }, content: [{ type: 'text', text }] });
  }
  if (kind === 'Bibliography') {
    settings.sources.forEach((item, index) =>
      add(
        (settings.citationStyle === 'Numbered' ? '[' + (index + 1) + '] ' : '') +
          item.author +
          ' (' +
          item.year +
          '). ' +
          item.title,
      ),
    );
    if (rows.length)
      rows.unshift({ type: 'paragraph', content: [{ type: 'text', text: kind, marks: [{ type: 'bold' }] }] });
    return rows;
  }
  const words = new Set<string>();
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'referenceList') return false;
    if (kind === 'Contents' && node.type.name === 'heading') add(node.textContent, node.attrs.level - 1);
    if (kind === 'Contents' && node.type.name === 'paragraph' && node.attrs.tocLevel >= 1 && node.attrs.tocLevel <= 3 && node.textContent.trim()) add(node.textContent, node.attrs.tocLevel - 1);
    if (!node.isTextblock || kind === 'Contents') return;
    let run = '';
    function flush() {
      if (run.trim()) words.add(run.trim());
      run = '';
    }
    node.forEach((child) => {
      if (child.marks.some((m) => m.type.name === 'reference' && m.attrs.kind === kind)) run += child.textContent;
      else flush();
    });
    flush();
    return false;
  });
  const entries = [...words];
  if (kind !== 'Figures') entries.sort((a, b) => a.localeCompare(b));
  entries.forEach((text) => add(text));
  return rows;
}
export function insertList(editor: Editor, kind: Kind, settings: References) {
  const content = referenceRows(editor, kind, settings);
  if (!content.length) return false;
  return editor.chain().focus().insertContent({ type: 'referenceList', attrs: { kind }, content }).run();
}
export function refreshLists(editor: Editor, settings: References, kind?: Kind, remove = false) {
  const { doc, tr, schema } = editor.state;
  const replacements: { from: number; to: number; node?: typeof doc }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'referenceList') {
      if (!kind || kind === node.attrs.kind) {
        const rows = remove ? [] : referenceRows(editor, node.attrs.kind, settings);
        if (!rows.length && !remove && node.attrs.kind === 'Bibliography') return false;
        const next = rows.length
          ? schema.nodeFromJSON({ type: 'referenceList', attrs: node.attrs, content: rows })
          : undefined;
        if (!next || !next.eq(node)) replacements.push({ from: pos, to: pos + node.nodeSize, node: next });
      }
      return false;
    }
    if (!node.isTextblock || kind || remove) return;
    // A user may change emphasis midway through a citation.
    let start = -1,
      end = -1,
      source = -1,
      key: string | null = null;
    function flush() {
      if (start < 0) return;
      const value = citation(settings, source);
      if (value && doc.textBetween(start, end) !== value) {
        replacements.push({ from: start, to: end, node: schema.text(value, doc.nodeAt(start)!.marks) });
      }
      start = -1;
    }
    node.forEach((child, offset) => {
      const ref = child.marks.find((m) => m.type.name === 'reference' && m.attrs.kind === 'Citation');
      if (!ref || ref.attrs.source !== source || ref.attrs.key !== key) flush();
      if (!ref) return;
      if (start < 0) start = pos + 1 + offset;
      source = ref.attrs.source;
      key = ref.attrs.key;
      end = pos + 1 + offset + child.nodeSize;
    });
    flush();
    return false;
  });
  for (const r of replacements.reverse()) {
    if (r.node) tr.replaceWith(r.from, r.to, r.node);
    else tr.delete(r.from, r.to);
  }
  if (tr.docChanged) editor.view.dispatch(tr);
  return replacements.length;
}

export const NoteReference = Node.create({
  name: 'noteReference',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { kind: { default: 'footnote', rendered: false }, note: { default: '', rendered: false } };
  },
  renderText({ node }) {
    return '[' + node.attrs.note + ']';
  },
  parseHTML() {
    return [
      {
        tag: 'sup[data-note-kind]',
        getAttrs: (el) => ({ kind: el.dataset.noteKind === 'endnote' ? 'endnote' : 'footnote', note: el.title }),
      },
    ];
  },
  renderHTML({ node }) {
    return [
      'sup',
      {
        'data-note-kind': node.attrs.kind,
        title: node.attrs.note,
        'aria-label': node.attrs.kind + ' — ' + node.attrs.note,
      },
    ];
  },
});

export function documentNotes(editor: Editor) {
  const items: { pos: number; kind: string; number: number; note: string }[] = [];
  let foot = 0,
    end = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== 'noteReference') return;
    const { kind, note } = node.attrs;
    items.push({ pos, kind, note, number: kind === 'footnote' ? ++foot : ++end });
  });
  return items;
}
