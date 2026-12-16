import { describe, expect, it } from 'vitest';
import { Panes, READ_WIDTHS, cleanReadLayout, cleanReadWidth, installViewStyles, syncedTop, zoomForPages } from '../lib/writer-views';

describe('view helpers', () => {
  it('computes the zoom that fits several pages', () => {
    expect(zoomForPages(1000, 500, 1)).toBe(200);
    expect(zoomForPages(1000, 400, 2, 80)).toBe(Math.floor((1000 / 880) * 100));
    expect(zoomForPages(300, 800, 2)).toBe(25);
    expect(zoomForPages(5000, 100, 1)).toBe(250);
    expect(zoomForPages(0, 800, 2)).toBe(100);
    expect(zoomForPages(900, 800, 0)).toBe(100);
  });
  it('scrolls the other window in proportion', () => {
    expect(syncedTop(500, 1000, 4000)).toBe(2000);
    expect(syncedTop(0, 1000, 4000)).toBe(0);
    expect(syncedTop(1000, 1000, 250)).toBe(250);
    expect(syncedTop(50, 0, 100)).toBe(0);
    expect(syncedTop(9999, 1000, 100)).toBe(100);
  });
  it('cleans read-mode settings', () => {
    expect(cleanReadWidth('Wide')).toBe('Wide'); expect(cleanReadWidth('x')).toBe('Default'); expect(READ_WIDTHS.Narrow).toBeLessThan(READ_WIDTHS.Default);
    expect(cleanReadLayout('Columns')).toBe('Columns'); expect(cleanReadLayout(null)).toBe('Paper');
  });
});
describe('second window pane', () => {
  const make = () => {
    document.body.innerHTML = '<div id="work"><main style="overflow:auto"><article></article></main></div>';
    const work = document.getElementById('work')!, main = work.querySelector('main')!; let closed = 0;
    const panes = new Panes(work, main, () => closed++);
    return { work, main, panes, closed: () => closed };
  };
  it('wraps the main area without moving anything else and shows a second document', () => {
    installViewStyles(); installViewStyles(); expect(document.querySelectorAll('#writer-view-styles')).toHaveLength(1);
    const { main, panes } = make();
    expect(main.parentElement!.id).toBe('panes');
    expect(panes.isOpen).toBe(false);
    panes.show('<p>Other document</p>', 'Notes', 'other', 'abc');
    expect(panes.isOpen).toBe(true); expect(panes.draftId).toBe('abc');
    expect(document.querySelector('#pane2 header b')!.textContent).toBe('Notes');
    expect(document.querySelector('#pane2 .pane-paper')!.innerHTML).toBe('<p>Other document</p>');
    panes.update('<p>ignored for another document</p>'); expect(document.querySelector('#pane2 .pane-paper')!.innerHTML).toBe('<p>Other document</p>');
    panes.close(); expect(panes.isOpen).toBe(false); expect(document.querySelector('#pane2 .pane-paper')!.innerHTML).toBe('');
  });
  it('mirrors the document in split mode, and arranges and swaps', () => {
    const { panes, closed } = make();
    panes.show('<p>one</p>', 'Document1', 'split');
    panes.update('<p>one two</p>'); expect(document.querySelector('#pane2 .pane-paper')!.innerHTML).toBe('<p>one two</p>');
    expect(panes.arrange).toBe('row'); panes.setArrange('column'); expect(panes.arrange).toBe('column'); expect(document.getElementById('panes')!.dataset.arrange).toBe('column');
    panes.swap(); expect(document.getElementById('panes')!.dataset.swap).toBe('true'); panes.swap(); expect(document.getElementById('panes')!.dataset.swap).toBe('');
    (document.querySelector('#pane2 header button') as HTMLButtonElement).click(); expect(panes.isOpen).toBe(false); expect(closed()).toBe(1);
  });
  it('syncs scrolling only when switched on', () => {
    const { main, panes } = make(); const body = document.querySelector<HTMLElement>('#pane2 .pane-body')!;
    for (const [el, scrollable] of [[main, 1000], [body, 4000]] as const) { Object.defineProperty(el, 'scrollHeight', { value: scrollable + 100, configurable: true }); Object.defineProperty(el, 'clientHeight', { value: 100, configurable: true }); }
    panes.show('<p>x</p>', 'T', 'other');
    main.scrollTop = 500; main.dispatchEvent(new Event('scroll')); expect(body.scrollTop).toBe(0);
    panes.setSync(true); expect(panes.sync).toBe(true);
    main.scrollTop = 500; main.dispatchEvent(new Event('scroll')); expect(body.scrollTop).toBe(2000);
  });
});
