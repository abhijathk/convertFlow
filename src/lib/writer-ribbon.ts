import { createElement, Ellipsis } from 'lucide';

// Keep the source panel at its intrinsic width so it can be measured even when
// some groups are invisible. The overflow list forwards to the original tools.
export function ribbonOverflow(bar: HTMLElement) {
  const more = document.createElement('button');
  more.id = 'ribbonMore';
  more.title = 'More tools';
  more.setAttribute('aria-label', more.title);
  more.setAttribute('aria-expanded', 'false');
  more.append(createElement(Ellipsis), 'More');
  more.hidden = true;
  bar.append(more);

  const list = document.createElement('div');
  list.id = 'ribbonList';
  list.hidden = true;
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'More ribbon tools');
  more.setAttribute('aria-controls', list.id);
  bar.after(list);

  function close() {
    list.hidden = true;
    more.setAttribute('aria-expanded', 'false');
    list.replaceChildren();
  }

  function fit() {
    close();
    const panel = bar.querySelector<HTMLElement>('.panel:not([hidden])');
    if (!panel || !bar.clientWidth) return;
    const groups = Array.from(panel.querySelectorAll<HTMLElement>('.group:not([hidden])'));
    more.hidden = panel.offsetWidth <= bar.clientWidth;
    const limit = bar.clientWidth - more.offsetWidth;
    // Read all geometry before writing styles. Use layout pixels so interface
    // scaling and browser zoom don't change where a group breaks.
    const layout = groups.map(group => {
      const room = limit - group.offsetLeft;
      const overflow = !more.hidden && group.offsetWidth > room;
      const items = Array.from(group.querySelectorAll<HTMLElement>('.line > :not([hidden])'));
      const split = overflow && room > 0 && group.childElementCount === 1 &&
        items.every(item => item.matches('button.big'));
      const visible = split ? items.filter(item => item.offsetLeft + item.offsetWidth <= room - 6) : [];
      return { group, overflow, items, visible };
    });
    for (const { group, overflow, items, visible } of layout) {
      group.classList.toggle('overflowed', overflow && !visible.length);
      group.classList.toggle('partial', visible.length > 0);
      for (const item of items) item.classList.toggle('overflowed', !!visible.length && !visible.includes(item));
    }
  }

  function show() {
    if (more.hidden || !list.hidden) return;
    const panel = bar.querySelector<HTMLElement>('.panel:not([hidden])')!;
    for (const group of panel.querySelectorAll<HTMLElement>('.group:not([hidden])')) {
      const tools = Array.from(group.querySelectorAll<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>(
        'button:not([hidden]), select:not([hidden]), input:not([hidden])',
      )).filter(tool => tool.closest('.overflowed'));
      if (!tools.length) continue;
      const heading = document.createElement('strong');
      heading.textContent = group.dataset.label || '';
      list.append(heading);
      for (const tool of tools) {
        const name = tool.getAttribute('aria-label') || tool.title;
        if (tool instanceof HTMLButtonElement) {
          const entry = tool.cloneNode(true) as HTMLButtonElement;
          entry.removeAttribute('id');
          entry.className = '';
          const icon = entry.querySelector('svg');
          entry.replaceChildren(...(icon ? [icon, name] : [name]));
          entry.onmousedown = event => event.preventDefault();
          entry.onclick = () => {
            close();
            more.focus({ preventScroll: true });
            tool.click();
          };
          list.append(entry);
        } else {
          const label = document.createElement('label');
          const input = tool.cloneNode(true) as HTMLInputElement | HTMLSelectElement;
          input.removeAttribute('id');
          input.className = '';
          input.value = tool.value;
          input.onchange = () => {
            tool.value = input.value;
            tool.dispatchEvent(new Event('change', { bubbles: true }));
          };
          label.append(name, input);
          list.append(label);
        }
      }
    }
    more.setAttribute('aria-expanded', 'true');
    list.hidden = false;
    const scale = bar.getBoundingClientRect().width / bar.offsetWidth;
    const bottom = more.getBoundingClientRect().bottom;
    list.style.maxHeight = Math.max(80, (innerHeight - bottom - 24) / scale) + 'px';
    list.scrollTop = 0;
    list.querySelector<HTMLElement>('button:enabled, select:enabled, input:enabled')?.focus({ preventScroll: true });
  }

  more.onmousedown = e => e.preventDefault();
  more.onclick = () => list.hidden ? show() : close();
  document.addEventListener('pointerdown', e => {
    if (!list.hidden && !list.contains(e.target as Node) && !more.contains(e.target as Node)) close();
  });
  document.addEventListener('focusin', e => {
    if (!list.hidden && !list.contains(e.target as Node) && e.target !== more) close();
  });
  document.addEventListener('keydown', e => {
    if (list.hidden || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
    more.focus();
  }, true);
  const observer = new ResizeObserver(fit);
  observer.observe(bar);
  bar.querySelectorAll('.panel').forEach(panel => observer.observe(panel));
  return {
    fit,
    reveal(control: HTMLElement) {
      if (!control.closest('.overflowed')) return control;
      show();
      return Array.from(list.querySelectorAll('select')).find(s => s.title === control.title) || control;
    },
  };
}
