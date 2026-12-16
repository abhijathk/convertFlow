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
    // Measure every group at its full width first: hidden groups take no space, so reset them before reading.
    for (const group of groups) {
      group.classList.remove('overflowed', 'partial');
      group.querySelectorAll('.overflowed').forEach(item => item.classList.remove('overflowed'));
    }
    const total = panel.offsetWidth;
    more.hidden = total <= bar.clientWidth;
    if (more.hidden) return;
    const limit = bar.clientWidth - more.offsetWidth - 4;
    // Pack greedily, in order: a group that does not fit goes to "More", but a later, narrower one may still
    // use the space left over, so the ribbon never shows a blank stretch beside a hidden group.
    const widths = groups.map(group => group.offsetWidth);
    const lefts = groups.map(group => group.offsetLeft);
    const items = groups.map(group => Array.from(group.querySelectorAll<HTMLElement>('.line > :not([hidden])')));
    const offsets = items.map(list => list.map(item => item.offsetLeft + item.offsetWidth));
    let used = 0;
    let splitDone = false;
    groups.forEach((group, i) => {
      if (used + widths[i] <= limit) {
        used += widths[i];
        return;
      }
      // A group made only of big buttons can show the buttons that fit and send the rest to "More" (once).
      const room = limit - used;
      const canSplit = !splitDone && room > 70 && group.childElementCount === 1 && items[i].every(item => item.matches('button.big'));
      const visible = canSplit ? items[i].filter((_, k) => offsets[i][k] - 0 <= room - 6) : [];
      if (visible.length) {
        splitDone = true;
        used = limit;
        group.classList.add('partial');
        items[i].forEach(item => item.classList.toggle('overflowed', !visible.includes(item)));
      } else {
        group.classList.add('overflowed');
      }
    });
    void lefts;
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
