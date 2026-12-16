import { Mark, Extension, type Editor, type JSONContent } from '@tiptap/core';
import type { Attrs, Node as PMNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';

const fontFields = {
  caps: ['Normal', 'Small caps', 'All caps'],
  decoration: ['None', 'Double underline', 'Double strikethrough', 'Dotted underline', 'Wavy underline'],
  decorationColor: '#222222',
  effect: ['None', 'Shadow', 'Outline', 'Emboss', 'Engrave'],
  tracking: 0,
  raise: 0,
  border: false,
  emphasis: false,
  shading: false,
  shade: '#fff2bb',
  hidden: false,
};
const blockFields = {
  direction: ['Auto', 'Left to right', 'Right to left'],
  before: 0,
  after: 8,
  firstLine: 0,
  keepNext: false,
  keepLines: false,
  widows: true,
  pageBefore: false,
  distributed: false,
  dropCap: false,
  outlineLevel: ['Body text', ...Array.from({ length: 9 }, (_, i) => 'Level ' + (i + 1))],
  tabWidth: 0.5,
  paragraphBorder: false,
  background: false,
  fill: '#eef3fc',
};
type Fields = Record<string, string | number | boolean | string[]>;
const labels: Record<string, string> = {
  tracking: 'Letter spacing (pt)',
  raise: 'Raise text (pt)',
  before: 'Space before (pt)',
  after: 'Space after (pt)',
  firstLine: 'First line indent (pt)',
  keepNext: 'Keep with next',
  keepLines: 'Keep lines together',
  widows: 'Widow and orphan control',
  pageBefore: 'Page break before',
  distributed: 'Distributed alignment',
  dropCap: 'Drop cap',
  outlineLevel: 'Outline level',
  tabWidth: 'Default tab width (in)',
  decorationColor: 'Line color',
  paragraphBorder: 'Paragraph border',
  background: 'Shading',
  hidden: 'Hide in print',
  shade: 'Shading color',
  fill: 'Shading color',
};
function attributes(fields: Fields) {
  return Object.fromEntries(
    Object.entries(fields).map(([k, v]) => [
      k,
      { default: Array.isArray(v) ? v[0] : v, rendered: false, parseHTML: () => null },
    ]),
  );
}
const validColor = (v: unknown) => (/^#[a-f0-9]{6}$/i.test(String(v)) ? String(v) : '#222222');
const pt = (v: unknown) => Math.min(144, Math.max(-144, Number(v) || 0)) + 'pt';
export function fontStyle(a: Attrs) {
  const effect: Record<string, string> = {
    Shadow: 'text-shadow:1px 2px 3px #0006',
    Outline: '-webkit-text-stroke:0.6px currentColor',
    Emboss: 'text-shadow:1px 1px white,-1px -1px #aaa',
    Engrave: 'text-shadow:-1px -1px white,1px 1px #666',
  };
  const styles = [effect[a.effect] || ''];
  if (a.caps === 'Small caps') styles.push('font-variant:small-caps');
  if (a.caps === 'All caps') styles.push('text-transform:uppercase');
  if (a.decoration && a.decoration !== 'None') {
    const line = a.decoration.includes('strike') ? 'line-through' : 'underline';
    const type = a.decoration.startsWith('Double') ? 'double' : a.decoration.startsWith('Dotted') ? 'dotted' : 'wavy';
    styles.push('text-decoration:' + line + ' ' + type + ' ' + validColor(a.decorationColor));
  }
  if (a.tracking) styles.push('letter-spacing:' + pt(a.tracking));
  if (a.raise) styles.push('vertical-align:' + pt(a.raise));
  if (a.border) styles.push('border:1px solid currentColor');
  if (a.emphasis) styles.push('text-emphasis:dot');
  if (a.shading) styles.push('background-color:' + validColor(a.shade));
  return styles.filter(Boolean).join(';');
}
export const Typography = Mark.create({
  name: 'typography',
  addAttributes() {
    return attributes(fontFields);
  },
  renderHTML({ mark }) {
    return ['span', { style: fontStyle(mark.attrs), 'data-hidden': String(!!mark.attrs.hidden) }, 0];
  },
});
export const BlockFormat = Extension.create({
  name: 'blockFormat',
  addGlobalAttributes() {
    return [
      {
        types: ['heading', 'paragraph'],
        attributes: {
          blockStyle: {
            default: null,
            parseHTML: () => null,
            renderHTML: (a) => {
              const b = a.blockStyle;
              if (!b) return {};
              const styles = [
                'margin-top:' + pt(b.before),
                'margin-bottom:' + pt(b.after),
                'text-indent:' + pt(b.firstLine),
                'widows:' + (b.widows ? 2 : 1),
                'orphans:' + (b.widows ? 2 : 1),
              ];
              if (b.keepNext) styles.push('break-after:avoid');
              if (b.keepLines) styles.push('break-inside:avoid');
              if (b.pageBefore) styles.push('break-before:page');
              if (b.distributed) styles.push('text-align:justify', 'text-align-last:justify');
              if (b.tabWidth) styles.push('tab-size:' + Math.min(4, Math.max(0.1, Number(b.tabWidth) || 0.5)) + 'in');
              if (b.paragraphBorder) styles.push('border:1px solid currentColor;padding:6px');
              if (b.background) styles.push('background-color:' + validColor(b.fill));
              return {
                style: styles.join(';'),
                dir: b.direction === 'Right to left' ? 'rtl' : b.direction === 'Left to right' ? 'ltr' : 'auto',
                'data-break-before': String(!!b.pageBefore),
                'data-keep-next': String(!!b.keepNext),
                'data-dropcap': b.dropCap ? 'true' : null,
                'data-outline': /^Level [1-9]$/.test(String(b.outlineLevel)) ? String(b.outlineLevel).slice(-1) : null,
              };
            },
          },
        },
      },
    ];
  },
});
export function formatCommands(register: (title: string, paragraph: boolean, key: string, value?: string) => void) {
  for (const paragraph of [false, true]) {
    const fields: Fields = paragraph ? blockFields : fontFields;
    for (const [key, setting] of Object.entries(fields)) {
      const name = labels[key] || key[0].toUpperCase() + key.slice(1);
      if (Array.isArray(setting)) {
        for (const option of setting.slice(1)) register(name + ' · ' + option, paragraph, key, option);
      } else register(name, paragraph, key);
    }
  }
}

export function formatDialog(
  editor: Editor,
  box: HTMLElement,
  close: () => void,
  paragraph = false,
  field?: string,
  preset?: string,
) {
  const fields: Fields = paragraph ? blockFields : fontFields;
  const type = editor.isActive('heading') ? 'heading' : 'paragraph';
  const active = paragraph ? editor.getAttributes(type).blockStyle : editor.getAttributes('typography');
  const values: Record<string, unknown> = {};
  const form = document.createElement('div');
  form.className = 'format-grid';
  box.append(form);
  const preview = document.createElement('p');
  preview.className = 'type-sample';
  preview.textContent = 'The quick brown fox';
  for (const [key, setting] of Object.entries(fields)) {
    const label = document.createElement('label');
    const input = Array.isArray(setting) ? document.createElement('select') : document.createElement('input');
    const value =
      (field === key ? (preset ?? (typeof setting === 'boolean' ? true : undefined)) : undefined) ??
      active?.[key] ??
      (Array.isArray(setting) ? setting[0] : setting);
    if (input instanceof HTMLSelectElement && Array.isArray(setting))
      setting.forEach((v) => input.add(new Option(v, v)));
    if (input instanceof HTMLInputElement) {
      input.type = typeof setting === 'boolean' ? 'checkbox' : typeof setting === 'number' ? 'number' : 'color';
      if (input.type === 'number') {
        input.min = key === 'tracking' ? '-4' : ['raise', 'firstLine'].includes(key) ? '-72' : '0';
        input.max = '144';
        input.step = '.5';
      }
      if (input.type === 'checkbox') input.checked = !!value;
    }
    input.value = String(value);
    function read() {
      values[key] =
        input instanceof HTMLInputElement && input.type === 'checkbox'
          ? input.checked
          : input.type === 'number'
            ? Number(input.value)
            : input.value;
      if (!paragraph) preview.style.cssText = fontStyle(values);
    }
    input.oninput = read;
    read();
    label.append(labels[key] || key[0].toUpperCase() + key.slice(1), input);
    form.append(label);
    if (field === key) input.focus();
  }
  if (!paragraph) box.append(preview);
  for (const reset of [false, true]) {
    const button = document.createElement('button');
    button.textContent = reset ? 'Clear these settings' : 'Apply';
    button.onclick = () => {
      if (!reset && Array.from(form.querySelectorAll('input')).some((n) => !n.reportValidity())) return;
      close();
      const chain = editor.chain().focus();
      if (paragraph) chain.updateAttributes(type, { blockStyle: reset ? null : values }).run();
      else if (reset) chain.unsetMark('typography').run();
      else chain.setMark('typography', values).run();
    };
    box.append(button);
  }
}

export function moveSection(editor: Editor, delta: number) {
  const { doc, selection } = editor.state,
    index = selection.$from.index(0);
  const heading = doc.maybeChild(index);
  if (heading?.type.name !== 'heading') return false;
  const level = heading.attrs.level;
  const siblings: number[] = [];
  doc.forEach((node, _, i) => {
    if (node.type.name === 'heading' && node.attrs.level <= level) siblings.push(i);
  });
  const n = siblings.indexOf(index),
    target = siblings[n + delta];
  if (target === undefined || doc.child(target).attrs.level !== level) return false;
  const left = Math.min(index, target),
    middle = Math.max(index, target),
    right = siblings[Math.max(n, n + delta) + 1] ?? doc.childCount;
  const positions = [0];
  doc.forEach((node, pos) => positions.push(pos + node.nodeSize));
  const [a, b, c] = [positions[left], positions[middle], positions[right]];
  const tr = editor.state.tr.replaceWith(a, c, doc.content.cut(b, c).append(doc.content.cut(a, b)));
  tr.setSelection(TextSelection.create(tr.doc, (delta < 0 ? a : a + c - b) + 1));
  editor.view.dispatch(tr.scrollIntoView());
  editor.commands.focus();
  return true;
}
export function sortParagraphs(editor: Editor, descending: boolean) {
  const { doc, selection } = editor.state;
  const blocks: PMNode[] = [];
  let start = -1,
    end = 0;
  doc.forEach((node, pos) => {
    if (pos < selection.to && pos + node.nodeSize > selection.from) {
      if (start === -1) start = pos;
      end = pos + node.nodeSize;
      blocks.push(node);
    }
  });
  if (blocks.length < 2 || blocks.some((n) => n.type.name !== 'paragraph')) return false;
  blocks.sort(
    (a, b) => (descending ? -1 : 1) * a.textContent.localeCompare(b.textContent, undefined, { numeric: true }),
  );
  editor.view.dispatch(editor.state.tr.replaceWith(start, end, blocks));
  return true;
}
export function textTable(text: string): JSONContent {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map((r) => r.split(text.includes('\t') ? '\t' : ','));
  const width = Math.max(...rows.map((r) => r.length));
  if (width > 100 || rows.length > 1000 || width * rows.length > 10000) throw Error('Table too large');
  return {
    type: 'table',
    content: rows.map((r, i) => ({
      type: 'tableRow',
      content: Array.from({ length: width }, (_, j) => ({
        type: i ? 'tableCell' : 'tableHeader',
        content: [{ type: 'paragraph', content: r[j] ? [{ type: 'text', text: r[j] }] : [] }],
      })),
    })),
  };
}
