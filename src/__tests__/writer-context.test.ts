import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeContextMenu, contextItems, openContextMenu, tidy, type ContextInfo, type Item } from '../lib/writer-context';

const base: ContextInfo = {
  selection: false, link: null, marks: { bold: false, italic: false, underline: false, strike: false }, list: null,
  style: 'Normal', styles: ['Normal', 'Heading 1', 'Callout'], codeBlock: false, table: null, picture: null, canPasteFormat: false,
};
const ids = (items: Item[], out: string[] = []): string[] => {
  for (const i of items) (out.push(i.id), i.children && ids(i.children, out));
  return out;
};
const top = (c: Partial<ContextInfo>) => contextItems({ ...base, ...c });
const clean = (items: Item[]) => {
  expect(items[0]?.separator).not.toBe(true);
  expect(items.at(-1)?.separator).not.toBe(true);
  items.forEach((x, i) => items[i + 1] && expect(x.separator && items[i + 1].separator).not.toBe(true));
};

describe('what the menu offers', () => {
  it('plain cursor: paste and select all, insert menu, no cut or copy', () => {
    const t = top({});
    clean(t);
    const all = ids(t);
    expect(all).toContain('paste');
    expect(all).toContain('selectAll');
    expect(all).toContain('insert');
    expect(all).not.toContain('cut');
    expect(all).not.toContain('bold');
  });
  it('a selection adds cut, copy, font formatting, link, bookmark and comment', () => {
    const all = ids(top({ selection: true, marks: { bold: true, italic: false, underline: false, strike: false } }));
    for (const id of ['cut', 'copy', 'bold', 'link', 'bookmark', 'comment', 'copyMarkdown', 'copyFormat']) expect(all, id).toContain(id);
    expect(all).not.toContain('selectAll');
    expect(top({ selection: true, marks: { bold: true, italic: false, underline: false, strike: false } }).flatMap((i) => i.children ?? []).find((i) => i.id === 'bold')?.checked).toBe(true);
  });
  it('a link shows link commands; an internal link goes to its bookmark', () => {
    expect(ids(top({ link: 'https://example.com' }))).toEqual(expect.arrayContaining(['openLink', 'copyLink', 'editLink', 'removeLink']));
    const internal = ids(top({ link: '#bm-Key' }));
    expect(internal).toContain('gotoBookmark');
    expect(internal).not.toContain('openLink');
  });
  it('lists: level and restart only where they apply', () => {
    expect(ids(top({ list: 'bullet' }))).toContain('indent');
    expect(ids(top({ list: 'bullet' }))).not.toContain('restart');
    expect(ids(top({ list: 'ordered' }))).toContain('restart');
    expect(ids(top({}))).not.toContain('indent');
  });
  it('lists the document styles and ticks the current one', () => {
    const styles = top({}).find((i) => i.id === 'styles')!.children!;
    expect(styles.map((s) => s.label)).toEqual(['Normal', 'Heading 1', 'Callout']);
    expect(styles.find((s) => s.checked)?.label).toBe('Normal');
  });
  it('tables: merge only for several cells, header row is a checkbox', () => {
    const one = top({ table: { multiple: false, header: true } });
    clean(one);
    expect(ids(one)).toEqual(expect.arrayContaining(['rowAbove', 'deleteTable', 'splitCell', 'autofit', 'distributeRows', 'splitTable']));
    expect(ids(one)).not.toContain('mergeCells');
    expect(ids(top({ table: { multiple: true, header: false } }))).toContain('mergeCells');
    expect(one.find((i) => i.id === 'headerRow')?.checked).toBe(true);
  });
  it('pictures: photo tools for photos, shape tools for shapes, reset only when changed', () => {
    const photo = ids(top({ picture: { shape: false, icon: false, changed: false, wrap: 'inline' } }));
    expect(photo).toEqual(expect.arrayContaining(['adjustPicture', 'recolor', 'changePicture', 'wrap:center', 'rotateLeft', 'altText', 'deletePicture']));
    expect(photo).not.toContain('resetPicture');
    expect(photo).not.toContain('formatShape');
    expect(ids(top({ picture: { shape: false, icon: false, changed: true, wrap: 'inline' } }))).toContain('resetPicture');
    const shape = ids(top({ picture: { shape: true, icon: false, changed: false, wrap: 'inline' } }));
    expect(shape).toEqual(expect.arrayContaining(['formatShape', 'editShapeText']));
    expect(shape).not.toContain('adjustPicture');
    const icon = ids(top({ picture: { shape: true, icon: true, changed: false, wrap: 'inline' } }));
    expect(icon).not.toContain('editShapeText');
    expect(top({ picture: { shape: false, icon: false, changed: false, wrap: 'center' } }).find((i) => i.id === 'wrap')!.children!.find((c) => c.checked)?.id).toBe('wrap:center');
    expect(ids(top({ picture: { shape: false, icon: false, changed: false, wrap: 'inline' } }))).not.toContain('bold');
  });
  it('never leaves separators dangling', () => {
    for (const c of [{}, { selection: true }, { link: 'https://x.y' }, { table: { multiple: true, header: false } }, { codeBlock: true }, { picture: { shape: true, icon: true, changed: true, wrap: 'left' } }]) clean(top(c));
    expect(tidy([[], []])).toEqual([]);
  });
  it('ids are unique within each panel', () => {
    for (const c of [{ selection: true, link: 'https://x.y', list: 'ordered' as const }, { table: { multiple: true, header: false } }]) {
      const t = top(c);
      const own = t.filter((i) => !i.separator).map((i) => i.id);
      expect(new Set(own).size).toBe(own.length);
    }
  });
});

describe('the drawn menu', () => {
  afterEach(() => (closeContextMenu(), (document.body.innerHTML = '')));
  const items: Item[] = [{ id: 'cut', label: 'Cut' }, { id: '-', label: '', separator: true }, { id: 'sub', label: 'More', children: [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta', checked: true }] }];
  it('runs the chosen command once and closes', () => {
    const run = vi.fn();
    const closed = vi.fn();
    openContextMenu(items, { x: 10, y: 10 }, run, closed);
    expect(document.querySelectorAll('[role=menuitem]').length).toBe(2);
    document.querySelector<HTMLElement>('[role=menuitem]')!.click();
    expect(run).toHaveBeenCalledWith('cut');
    expect(run).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.ctx')).toBeNull();
  });
  it('opens submenus, marks checked items, and Escape steps back then closes', () => {
    openContextMenu(items, { x: 10, y: 10 }, () => undefined);
    const more = [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent!.startsWith('More'))!;
    more.click();
    expect(document.querySelectorAll('.ctx-panel').length).toBe(2);
    expect(document.querySelector('[role=menuitemcheckbox]')?.getAttribute('aria-checked')).toBe('true');
    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelectorAll('.ctx-panel').length).toBe(1);
    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.ctx')).toBeNull();
  });
  it('arrow keys move focus and wrap', () => {
    openContextMenu(items, { x: 0, y: 0 }, () => undefined);
    const first = document.activeElement as HTMLElement;
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement!.textContent).toContain('More');
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(first);
  });
  it('closes on an outside click and when another menu opens', () => {
    const closed = vi.fn();
    openContextMenu(items, { x: 0, y: 0 }, () => undefined, closed);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(document.querySelector('.ctx')).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
    openContextMenu(items, { x: 0, y: 0 }, () => undefined);
    openContextMenu(items, { x: 5, y: 5 }, () => undefined);
    expect(document.querySelectorAll('.ctx').length).toBe(1);
  });
});
