// The right-click menu for the Writer document. `contextItems` decides, from what is under the cursor,
// which commands to offer (like Word's menu, it changes with the data: text, a selection, a link, a list,
// a table or a picture). `openContextMenu` draws it as an accessible menu with submenus and keyboard use.
// Both are independent of the editor so they can be tested on their own.

export interface ContextInfo {
  selection: boolean;
  link: string | null;
  marks: { bold: boolean; italic: boolean; underline: boolean; strike: boolean };
  list: null | 'bullet' | 'ordered' | 'task';
  style: string;
  styles: string[];
  codeBlock: boolean;
  table: null | { multiple: boolean; header: boolean };
  picture: null | { shape: boolean; icon: boolean; changed: boolean; wrap: string };
  canPasteFormat: boolean;
}
export interface Item {
  id: string;
  label: string;
  keys?: string;
  checked?: boolean;
  children?: Item[];
  separator?: boolean;
}
const sep: Item = { id: '-', label: '', separator: true };
const item = (id: string, label: string, extra: Partial<Item> = {}): Item => ({ id, label, ...extra });
const mod = /Mac|iPhone|iPad/.test(typeof navigator === 'undefined' ? '' : navigator.platform) ? '⌘' : 'Ctrl+';

/** Drop empty groups and make sure separators only ever sit between items. */
export function tidy(groups: Item[][]): Item[] {
  const out: Item[] = [];
  for (const group of groups.filter((g) => g.length)) {
    if (out.length) out.push(sep);
    out.push(...group);
  }
  return out;
}
export function contextItems(c: ContextInfo): Item[] {
  const picture = c.picture;
  const clipboard: Item[] = [];
  if (c.selection || picture) clipboard.push(item('cut', 'Cut', { keys: mod + 'X' }), item('copy', 'Copy', { keys: mod + 'C' }));
  clipboard.push(
    item('paste', 'Paste', {
      keys: mod + 'V',
      children: [item('paste', 'Keep source formatting'), item('pasteMerge', 'Merge formatting'), item('pastePlain', 'Keep text only', { keys: mod + 'Shift+V' })],
    }),
  );
  if (!c.selection && !picture) clipboard.push(item('selectAll', 'Select all', { keys: mod + 'A' }));

  const link: Item[] = c.link
    ? c.link.startsWith('#bm-')
      ? [item('gotoBookmark', 'Go to bookmark'), item('editLink', 'Edit link…'), item('removeLink', 'Remove link')]
      : [item('openLink', 'Open link'), item('editLink', 'Edit link…'), item('copyLink', 'Copy link address'), item('removeLink', 'Remove link')]
    : [];

  const pictureItems: Item[] = [];
  if (picture) {
    if (picture.shape) {
      pictureItems.push(item('formatShape', picture.icon ? 'Recolour icon…' : 'Format shape…'));
      if (!picture.icon) pictureItems.push(item('editShapeText', 'Edit text…'));
    } else {
      pictureItems.push(
        item('adjustPicture', 'Corrections and crop…'),
        item('recolor', 'Colour', { children: ['Grayscale', 'Sepia', 'Blue tone', 'Green tone', 'Washout', 'Invert', 'High contrast', 'No recolour'].map((n) => item('recolor:' + n, n)) }),
        item('cropRatio', 'Crop to shape', { children: ['Square (1:1)', 'Landscape (4:3)', 'Wide (16:9)', 'Portrait (3:4)', 'Tall (9:16)'].map((n) => item('crop:' + n, n)) }),
        item('changePicture', 'Change picture…'),
      );
      if (picture.changed) pictureItems.push(item('resetPicture', 'Reset picture'));
    }
    pictureItems.push(
      item('wrap', 'Wrap text', { children: [['inline', 'In line with text'], ['left', 'Float left'], ['center', 'Centre'], ['right', 'Float right']].map(([v, l]) => item('wrap:' + v, l, { checked: picture.wrap === v })) }),
      item('rotate', 'Rotate', { children: [item('rotateLeft', 'Rotate left 90°'), item('rotateRight', 'Rotate right 90°'), item('flipH', 'Flip horizontal'), item('flipV', 'Flip vertical'), item('rotation', 'More rotation options…')] }),
    );
    if (!picture.shape)
      pictureItems.push(item('frame', 'Picture style', { children: [['none', 'No frame'], ['Simple', 'Simple frame'], ['Rounded', 'Rounded corners'], ['Oval', 'Oval'], ['Shadow', 'Drop shadow'], ['Polaroid', 'Polaroid']].map(([v, l]) => item('frame:' + v, l)) }), item('pictureBorder', 'Picture border…'));
    pictureItems.push(item('altText', 'Edit alt text…'), item('deletePicture', 'Delete'));
  }

  const table: Item[] = [];
  if (c.table) {
    table.push(
      item('tableInsert', 'Insert', { children: [item('rowAbove', 'Row above'), item('rowBelow', 'Row below'), item('colLeft', 'Column to the left'), item('colRight', 'Column to the right')] }),
      item('tableDelete', 'Delete', { children: [item('deleteRow', 'Delete row'), item('deleteColumn', 'Delete column'), item('deleteTable', 'Delete table')] }),
    );
    if (c.table.multiple) table.push(item('mergeCells', 'Merge cells'));
    table.push(
      item('splitCell', 'Split cell'),
      item('tableSelect', 'Select', { children: [item('selectCell', 'Cell'), item('selectRow', 'Row'), item('selectColumn', 'Column'), item('selectTable', 'Table')] }),
      item('cellAlign', 'Cell alignment', { children: [item('cellTop', 'Top'), item('cellMiddle', 'Middle'), item('cellBottom', 'Bottom')] }),
      item('autofit', 'AutoFit', { children: [item('fitWindow', 'AutoFit to window'), item('fitContents', 'AutoFit to contents'), item('fitFixed', 'Fixed column width')] }),
      item('distributeRows', 'Distribute rows evenly'),
      item('distributeColumns', 'Distribute columns evenly'),
      item('headerRow', 'Header row', { checked: c.table.header }),
      item('splitTable', 'Split table'),
      item('tableProps', 'Cell margins…'),
      item('borderPainter', 'Border painter…'),
    );
  }

  const text: Item[] = [];
  if (!picture) {
    if (c.selection) {
      text.push(
        item('format', 'Font', {
          children: [
            item('bold', 'Bold', { keys: mod + 'B', checked: c.marks.bold }),
            item('italic', 'Italic', { keys: mod + 'I', checked: c.marks.italic }),
            item('underline', 'Underline', { keys: mod + 'U', checked: c.marks.underline }),
            item('strike', 'Strikethrough', { checked: c.marks.strike }),
            item('clearFormat', 'Clear formatting'),
          ],
        }),
      );
      text.push(item('copyFormat', 'Copy formatting'));
    }
    if (c.canPasteFormat) text.push(item('pasteFormat', 'Apply copied formatting'));
    text.push(item('paragraph', 'Paragraph…'));
    text.push(
      item('lists', 'Lists', {
        children: [
          item('bullets', 'Bulleted list', { checked: c.list === 'bullet' }),
          item('numbering', 'Numbered list', { checked: c.list === 'ordered' }),
          item('checklist', 'Checklist', { checked: c.list === 'task' }),
          ...(c.list ? [item('indent', 'Increase list level'), item('outdent', 'Decrease list level')] : []),
          ...(c.list === 'ordered' ? [item('restart', 'Restart numbering')] : []),
        ],
      }),
    );
    text.push(item('styles', 'Styles', { children: c.styles.map((s) => item('style:' + s, s, { checked: s === c.style })) }));
  }

  const insert: Item[] = [];
  if (!picture) {
    if (c.selection) insert.push(item('link', c.link ? 'Edit link…' : 'Link…'), item('bookmark', 'Bookmark…'), item('comment', 'New comment'), item('copyMarkdown', 'Copy as Markdown'));
    else insert.push(item('insert', 'Insert', { children: [item('insertTable', 'Table…'), item('insertPicture', 'Picture…'), item('insertEmoji', 'Emoji…'), item('insertDate', "Today's date"), item('pageBreak', 'Page break'), item('rule', 'Horizontal line')] }));
    if (!c.selection && !c.link) insert.push(item('link', 'Link…'));
  }
  if (c.codeBlock) insert.push(item('copyCode', 'Copy code block'));

  // The most specific thing under the cursor comes first, as in Word.
  return tidy([clipboard.slice(0, c.selection || picture ? 2 : 0), picture ? pictureItems : c.table ? table : [], link, clipboard.slice(c.selection || picture ? 2 : 0), text, insert]);
}

// ── Drawing the menu ──
let current: { close: () => void } | null = null;
export const closeContextMenu = () => current?.close();

export function openContextMenu(items: Item[], at: { x: number; y: number }, run: (id: string) => unknown, onClose?: () => void): () => void {
  closeContextMenu();
  const root = document.createElement('div');
  root.className = 'ctx';
  const panels: HTMLElement[] = [];

  function place(panel: HTMLElement, x: number, y: number, alt?: number) {
    panel.style.maxHeight = innerHeight - 12 + 'px';
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    let left = x + w + 6 > innerWidth ? (alt ?? x) - w : x;
    left = Math.max(6, Math.min(left, innerWidth - w - 6));
    panel.style.left = left + 'px';
    panel.style.top = Math.max(6, Math.min(y, innerHeight - h - 6)) + 'px';
  }
  function closeFrom(depth: number) {
    while (panels.length > depth) panels.pop()!.remove();
  }
  function build(list: Item[], depth: number): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'ctx-panel';
    panel.setAttribute('role', 'menu');
    panel.dataset.depth = String(depth);
    for (const it of list) {
      if (it.separator) {
        const hr = document.createElement('div');
        hr.setAttribute('role', 'separator');
        hr.className = 'ctx-sep';
        panel.append(hr);
        continue;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', it.checked === undefined ? 'menuitem' : 'menuitemcheckbox');
      if (it.checked !== undefined) b.setAttribute('aria-checked', String(it.checked));
      if (it.children) b.setAttribute('aria-haspopup', 'menu');
      const label = document.createElement('span');
      label.textContent = it.label;
      b.append(label);
      if (it.checked) b.classList.add('on');
      if (it.keys) b.append(Object.assign(document.createElement('kbd'), { textContent: it.keys }));
      if (it.children) b.append(Object.assign(document.createElement('i'), { textContent: '›' }));
      const openSub = (focus: boolean) => {
        closeFrom(depth + 1);
        panel.querySelectorAll(':scope > button[aria-expanded]').forEach((x) => x.removeAttribute('aria-expanded'));
        if (!it.children) return;
        b.setAttribute('aria-expanded', 'true');
        const sub = build(it.children, depth + 1);
        root.append(sub);
        panels.push(sub);
        const r = b.getBoundingClientRect();
        place(sub, r.right - 2, r.top - 4, r.left + 2);
        if (focus) sub.querySelector<HTMLElement>('button')?.focus();
      };
      b.onmouseenter = () => openSub(false);
      b.onclick = () => {
        if (it.children) return openSub(true);
        close();
        void run(it.id);
      };
      b.onkeydown = (e) => {
        if (e.key === 'ArrowRight' && it.children) (e.preventDefault(), openSub(true));
      };
      panel.append(b);
    }
    return panel;
  }
  const top = build(items, 0);
  root.append(top);
  panels.push(top);
  document.body.append(root);
  place(top, at.x, at.y);
  top.querySelector<HTMLElement>('button')?.focus();

  function close() {
    if (current?.close !== close) return;
    current = null;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('scroll', close, true);
    removeEventListener('resize', close);
    removeEventListener('blur', close);
    root.remove();
    onClose?.();
  }
  const outside = (e: Event) => {
    if (!root.contains(e.target as Node)) close();
  };
  root.addEventListener('keydown', (e) => {
    const focused = document.activeElement as HTMLElement | null;
    const panel = focused?.closest<HTMLElement>('.ctx-panel');
    if (!panel) return;
    const buttons = Array.from(panel.querySelectorAll<HTMLElement>(':scope > button'));
    const i = buttons.indexOf(focused!);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      buttons[(i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      buttons[e.key === 'Home' ? 0 : buttons.length - 1]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'Escape') {
      e.preventDefault();
      const depth = Number(panel.dataset.depth);
      if (depth === 0) return close();
      closeFrom(depth);
      panels[depth - 1].querySelector<HTMLElement>(':scope > button[aria-expanded="true"]')?.focus();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      close();
    }
  });
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('scroll', close, true);
  addEventListener('resize', close);
  addEventListener('blur', close);
  current = { close };
  return close;
}
