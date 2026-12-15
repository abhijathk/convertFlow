import { afterEach, expect, it, vi } from 'vitest';
import { ribbonOverflow } from '../lib/writer-ribbon';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('lists only tools outside the available space and forwards commands and selections', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} });
  document.body.innerHTML = `<header><div id="bar"><div class="panel">
    <div class="group" data-label="Clipboard"><div class="line"><button>Copy</button></div></div>
    <div class="group" data-label="Font"><div class="line">
      <button aria-label="Bold" aria-pressed="true"></button><button hidden>Disabled by user</button>
      <select title="Font"><option>Arial</option><option>Georgia</option></select>
    </div></div>
  </div></div></header>`;
  const bar = document.querySelector<HTMLElement>('#bar')!;
  const panel = bar.querySelector<HTMLElement>('.panel')!;
  const bold = panel.querySelector<HTMLButtonElement>('[aria-label="Bold"]')!;
  const font = panel.querySelector('select')!;
  const click = vi.fn();
  const change = vi.fn();
  bold.onclick = click;
  font.onchange = change;
  let width = 180;
  Object.defineProperty(bar, 'clientWidth', { get: () => width });
  Object.defineProperty(panel, 'offsetWidth', { value: 240 });
  panel.querySelectorAll('.group').forEach((group, i) => {
    Object.defineProperty(group, 'offsetWidth', { value: 120 });
    Object.defineProperty(group, 'offsetLeft', { value: 120 * i });
  });
  const ribbon = ribbonOverflow(bar);
  const more = bar.querySelector<HTMLButtonElement>('#ribbonMore')!;
  const list = document.querySelector<HTMLElement>('#ribbonList')!;
  Object.defineProperty(more, 'offsetWidth', { value: 54 });
  ribbon.fit();
  expect(more.hidden).toBe(false);
  more.click();
  expect(list.querySelectorAll('button')).toHaveLength(1);
  expect(list.querySelector('button')?.textContent).toBe('Bold');
  expect(list.querySelector('button')?.getAttribute('aria-pressed')).toBe('true');
  list.querySelector('button')!.click();
  expect(click).toHaveBeenCalledOnce();
  expect(list.hidden).toBe(true);
  const select = ribbon.reveal(font) as HTMLSelectElement;
  expect(select).not.toBe(font);
  select.value = 'Georgia';
  select.dispatchEvent(new Event('change'));
  expect(change).toHaveBeenCalledOnce();
  expect(font.value).toBe('Georgia');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(document.activeElement).toBe(more);
  width = 240;
  ribbon.fit();
  expect(more.hidden).toBe(true);
  expect(panel.querySelector('.overflowed')).toBeNull();
});
