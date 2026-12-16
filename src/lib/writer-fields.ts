import { Node, Extension, type Editor, type JSONContent } from '@tiptap/core';
import type { Attrs } from '@tiptap/pm/model';

export type FieldKind = 'Text' | 'Checkbox' | 'Dropdown' | 'Combo box' | 'Date' | 'Number' | 'Email';
export function fieldText(a: Attrs) {
  if (a.kind === 'Checkbox') return (a.value === 'yes' ? '☑ ' : '☐ ') + a.label;
  return a.value || '[' + a.label + ']';
}
export const Field = Node.create({
  name: 'formField',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      kind: { default: 'Text' },
      label: { default: 'Field' },
      value: { default: '' },
      options: { default: [] },
      required: { default: false },
    };
  },
  renderHTML({ node }) {
    return ['span', { 'data-field': node.attrs.kind }, fieldText(node.attrs)];
  },
  renderText({ node }) {
    return fieldText(node.attrs);
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('span');
      dom.className = 'writer-field';
      dom.contentEditable = 'false';
      const { kind, options, label, required, value } = node.attrs;
      dom.dataset.code = `FORM${String(kind).replace(/\W/g, '').toUpperCase()} "${label}"`;
      if (node.attrs.locked) dom.dataset.locked = 'true';
      const control = kind === 'Dropdown' ? document.createElement('select') : document.createElement('input');
      if (control instanceof HTMLSelectElement) {
        control.add(new Option(label, ''));
        options.forEach((option: string) => control.add(new Option(option, option)));
      } else {
        control.type = kind === 'Combo box' ? 'text' : kind.toLowerCase();
        control.placeholder = label;
        if (kind === 'Checkbox') control.checked = value === 'yes';
        if (kind === 'Combo box') {
          const list = document.createElement('datalist');
          list.id = crypto.randomUUID();
          options.forEach((option: string) => list.append(new Option(option, option)));
          control.setAttribute('list', list.id);
          dom.append(list);
        }
      }
      control.setAttribute('aria-label', label);
      control.required = required;
      control.value = value;
      control.title = label;
      control.disabled = !editor.isEditable || !!node.attrs.locked;
      dom.append(control);
      if (kind === 'Checkbox') dom.append(label);
      function commit() {
        const pos = getPos();
        if (pos === undefined || !editor.isEditable) return;
        const current = editor.state.doc.nodeAt(pos);
        if (current?.type.name !== 'formField') return;
        const next =
          control instanceof HTMLInputElement && control.type === 'checkbox'
            ? control.checked
              ? 'yes'
              : ''
            : control.value;
        if (next !== current.attrs.value)
          editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, value: next }));
      }
      control.oninput = commit;
      const toggle = () => {
        control.disabled = !editor.isEditable || !!node.attrs.locked;
      };
      editor.on('transaction', toggle);
      return {
        dom,
        stopEvent: (e) => e.target === control,
        ignoreMutation: () => true,
        destroy() {
          editor.off('transaction', toggle);
        },
        update(next) {
          if (
            next.type !== node.type ||
            Object.keys(node.attrs).some(
              (k) => k !== 'value' && JSON.stringify(node.attrs[k]) !== JSON.stringify(next.attrs[k]),
            )
          )
            return false;
          if (control instanceof HTMLInputElement && kind === 'Checkbox') control.checked = next.attrs.value === 'yes';
          else if (control.value !== next.attrs.value) control.value = next.attrs.value;
          return true;
        },
      };
    };
  },
});
export function fieldDialog(editor: Editor, box: HTMLElement, close: () => void, kind: FieldKind, existing?: Attrs) {
  const label = document.createElement('input');
  label.placeholder = 'Field label';
  label.value = existing?.label || '';
  label.maxLength = 100;
  const options = document.createElement('textarea');
  options.placeholder = 'One choice per line';
  options.value = existing?.options.join('\n') || '';
  box.append('Label', label);
  const hasOptions = ['Dropdown', 'Combo box'].includes(kind);
  if (hasOptions) box.append('Choices', options);
  const required = document.createElement('input');
  required.type = 'checkbox';
  required.checked = existing?.required || false;
  const wrap = document.createElement('label');
  wrap.append(required, 'Required');
  box.append(wrap);
  const ok = document.createElement('button');
  ok.textContent = existing ? 'Update field' : 'Insert field';
  const warning = document.createElement('p');
  box.append(warning, ok);
  ok.onclick = () => {
    const choices = [
      ...new Set(
        options.value
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    if (!label.value.trim() || (hasOptions && !choices.length)) {
      warning.textContent = 'Enter a label and any required choices.';
      return;
    }
    const attrs = {
      kind,
      label: label.value.trim(),
      options: choices,
      required: required.checked,
      value: existing?.value || '',
    };
    if (kind === 'Dropdown' && !choices.includes(attrs.value)) attrs.value = '';
    close();
    if (existing) editor.chain().focus().updateAttributes('formField', attrs).run();
    else editor.chain().focus().insertContent({ type: 'formField', attrs }).run();
  };
  label.focus();
}
export function listFields(editor: Editor, box: HTMLElement, close: () => void) {
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== 'formField') return;
    const b = document.createElement('button');
    b.textContent =
      node.attrs.label + ' · ' + node.attrs.kind + (node.attrs.required && !node.attrs.value ? ' · Required' : '');
    b.onclick = () => {
      close();
      editor.chain().focus().setNodeSelection(pos).scrollIntoView().run();
    };
    box.append(b);
  });
  if (!box.children.length) box.textContent = 'Insert a field in the Developer tab first.';
}

import { cleanJustify } from './writer-equations';
export const Formula = Node.create({
  name: 'formula',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return {
      source: { default: '' },
      display: { default: false },
      align: { default: 'center', parseHTML: (el: HTMLElement) => cleanJustify(el.dataset.align), renderHTML: (a: Record<string, unknown>) => ({ 'data-align': cleanJustify(a.align) }) },
      number: { default: false, parseHTML: (el: HTMLElement) => el.dataset.number === 'true', renderHTML: (a: Record<string, unknown>) => (a.number ? { 'data-number': 'true' } : {}) },
    };
  },
  renderHTML({ node }) {
    return ['span', { 'data-formula': '' }, node.attrs.source];
  },
  renderText({ node }) {
    return node.attrs.source;
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = 'writer-formula';
      dom.contentEditable = 'false';
      dom.title = node.attrs.source;
      dom.dataset.display = String(!!node.attrs.display);
      dom.dataset.align = cleanJustify(node.attrs.align);
      if (node.attrs.number) dom.dataset.number = 'true';
      dom.textContent = node.attrs.source;
      void renderMath(dom, node.attrs.source, node.attrs.display)
        .then(() => dom.dispatchEvent(new Event('load')))
        .catch(() => {});
      return { dom };
    };
  },
});
async function renderMath(dom: HTMLElement, source: string, display: boolean) {
  const [{ default: katex }] = await Promise.all([import('katex'), import('katex/dist/katex.min.css')]);
  katex.render(source, dom, { displayMode: display, throwOnError: true, trust: false, maxSize: 20, maxExpand: 500 });
}
export const formulas = {
  Fraction: '\\frac{a}{b}',
  Script: 'x_{i}^{2}',
  Radical: '\\sqrt{x}',
  Integral: '\\int_a^b f(x)\\,dx',
  Sum: '\\sum_{i=1}^n i',
  Bracket: '\\left(x+y\\right)',
  Function: '\\sin(x)',
  Accent: '\\hat{x}',
  Limit: '\\lim_{x\\to 0} f(x)',
  Log: '\\log_b x',
  Product: '\\prod_{i=1}^n x_i',
  Matrix: '\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}',
  Symbol: '\\pi',
  Text: '\\text{units}',
};
export function equationDialog(editor: Editor, box: HTMLElement, close: () => void) {
  const editing = editor.isActive('formula'),
    attrs = editor.getAttributes('formula');
  const source = document.createElement('textarea');
  source.value = attrs.source || '';
  source.placeholder = 'Enter LaTeX';
  source.setAttribute('aria-label', 'LaTeX');
  const tools = document.createElement('div');
  tools.className = 'formula-tools';
  const preview = document.createElement('div');
  preview.className = 'math-preview';
  const display = document.createElement('input');
  display.type = 'checkbox';
  display.checked = !!attrs.display;
  const label = document.createElement('label');
  label.append(display, 'Display on a separate line');
  const apply = document.createElement('button');
  apply.textContent = editing ? 'Update equation' : 'Insert equation';
  let revision = 0;
  async function refresh() {
    const version = ++revision;
    apply.disabled = true;
    const sample = document.createElement('span');
    try {
      if (!source.value.trim()) {
        preview.textContent = 'Choose a structure or enter a formula.';
        return;
      }
      await renderMath(sample, source.value, display.checked);
      if (version === revision) {
        preview.replaceChildren(sample);
        apply.disabled = false;
      }
    } catch (e) {
      if (version === revision)
        preview.textContent =
          e instanceof TypeError
            ? 'Could not load the equation renderer. Reload and try again.'
            : 'Check the equation syntax.';
    }
  }
  for (const [name, formula] of Object.entries(formulas)) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => {
      source.setRangeText(formula, source.selectionStart, source.selectionEnd, 'end');
      source.focus();
      void refresh();
    };
    tools.append(b);
  }
  source.oninput = display.onchange = refresh;
  apply.onclick = () => {
    const attrs = { source: source.value, display: display.checked };
    close();
    if (editing) editor.chain().focus().updateAttributes('formula', attrs).run();
    else editor.chain().focus().insertContent({ type: 'formula', attrs }).run();
  };
  box.append(tools, source, label, preview, apply);
  source.focus();
  void refresh();
}

export const TableAppearance = Extension.create({
  name: 'tableAppearance',
  addGlobalAttributes() {
    return [
      {
        types: ['table'],
        attributes: {
          look: { default: 'plain', renderHTML: (a) => ({ 'data-look': a.look }) },
          edges: { default: 'all', renderHTML: (a) => ({ 'data-edges': a.edges }) },
        },
      },
      {
        types: ['tableHeader', 'tableCell'],
        attributes: {
          shade: { default: null, renderHTML: (a) => (a.shade ? { style: 'background-color:' + a.shade } : {}) },
          vertical: { default: 'top', renderHTML: (a) => ({ style: 'vertical-align:' + a.vertical }) },
        },
      },
    ];
  },
});
export function portableContent(doc: JSONContent): JSONContent {
  if (doc.type === 'formField' || doc.type === 'formula')
    return { type: 'text', text: doc.type === 'formula' ? doc.attrs?.source : fieldText(doc.attrs!), marks: doc.marks };
  return doc.content ? { ...doc, content: doc.content.map(portableContent) } : doc;
}

import { TableView } from '@tiptap/extension-table';
import type { Node as ProseNode } from '@tiptap/pm/model';

// Keep the resizable table's wrapper while reflecting style changes through undo and redo.
export class WriterTableView extends TableView {
  constructor(...args: ConstructorParameters<typeof TableView>) {
    super(...args);
    this.paint(args[0]);
  }
  private paint(node: ProseNode) {
    const t = this.table;
    t.dataset.look = node.attrs.look;
    t.dataset.edges = node.attrs.edges;
    t.dataset.fit = node.attrs.fit ?? 'window';
    t.style.setProperty('--cell-pad', (node.attrs.margins ?? 6) + 'pt');
    if (node.attrs.borderColor) t.style.setProperty('--tb-color', node.attrs.borderColor);
    else t.style.removeProperty('--tb-color');
    if (node.attrs.borderWidth) t.style.setProperty('--tb-width', node.attrs.borderWidth + 'pt');
    else t.style.removeProperty('--tb-width');
  }
  update(node: ProseNode) {
    if (!super.update(node)) return false;
    this.paint(node);
    return true;
  }
}
