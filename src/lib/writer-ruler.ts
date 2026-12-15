import type { Editor } from '@tiptap/core';

const labels = {
  topMargin: 'Top margin',
  lowerMargin: 'Bottom margin',
  left: 'Left margin',
  right: 'Right margin',
  first: 'First line indent',
  start: 'Left indent',
  end: 'Right indent',
};
type Handle = keyof typeof labels;
type Margins = { margin: number; bottomMargin: number; leftMargin: number; rightMargin: number };

export function setIndent(editor: Editor, key: 'start' | 'first' | 'end', pixels: number) {
  const { doc, selection, tr } = editor.state;
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (!['heading', 'paragraph'].includes(node.type.name)) return;
    const attrs = { ...node.attrs };
    if (key === 'first') {
      attrs.blockStyle = { before: 0, after: 8, widows: true, ...attrs.blockStyle, firstLine: pixels * 0.75 };
    } else if (key === 'start') attrs.indent = pixels / 24;
    else attrs.rightIndent = pixels / 24;
    tr.setNodeMarkup(pos, undefined, attrs);
    return false;
  });
  if (tr.docChanged) editor.view.dispatch(tr);
}

export function createRuler(
  root: HTMLElement,
  paper: HTMLElement,
  getEditor: () => Editor,
  getPage: () => Margins & { columns: number },
  change: (m: Partial<Margins>) => void,
) {
  const side = document.createElement('div');
  side.id = 'vertical-ruler';
  side.setAttribute('role', 'group');
  side.setAttribute('aria-label', 'Vertical ruler');
  const scroller = paper.closest('main')!;
  const workspace = scroller.parentElement!;
  const track = document.createElement('div');
  side.append(track);
  workspace.prepend(side);
  // Keep the scale at the window edge while the page moves in two axes.
  let paperTop = 0;
  function syncScroll() {
    track.style.transform = 'translateY(' + (paperTop - scroller.scrollTop) + 'px)';
  }
  scroller.addEventListener('scroll', syncScroll, { passive: true });
  side.addEventListener('wheel', (event) => {
    if (event.ctrlKey || event.shiftKey || !event.deltaY) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientHeight : 1;
    scroller.scrollTop += event.deltaY * unit;
  });
  let owner: Editor | undefined;
  let pages: number[][] = [],
    verticalKey = '';
  const unit = document.createElement('button');
  const scale = document.createElement('div');
  const tip = document.createElement('output');
  unit.className = 'ruler-unit';
  unit.title = 'Switch between centimetres and inches';
  unit.setAttribute('aria-label', unit.title);
  scale.className = 'ruler-scale';
  tip.hidden = true;
  root.append(unit, scale, tip);
  let inches = false,
    frame = 0,
    previous = '',
    dragging = false;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  unit.onclick = () => {
    inches = !inches;
    schedule();
  };
  const handles = new Map<Handle, HTMLButtonElement>();
  for (const key of Object.keys(labels) as Handle[]) {
    if (key === 'topMargin' || key === 'lowerMargin') continue;
    const b = document.createElement('button');
    b.className = 'ruler-handle ' + key;
    b.setAttribute('role', 'slider');
    b.setAttribute('aria-label', labels[key]);
    root.append(b);
    handles.set(key, b);
  }
  function render() {
    frame = 0;
    const editor = getEditor();
    if (dragging || !editor || editor.isDestroyed || paper.classList.contains('pageless')) return;
    if (owner !== editor) {
      verticalKey = '';
      owner = editor;
    }
    const rect = paper.getBoundingClientRect();
    const zoom = Number(paper.style.zoom) || 1;
    paperTop = rect.top - scroller.getBoundingClientRect().top + scroller.scrollTop + paper.clientTop * zoom;
    side.style.setProperty('--clip', root.offsetHeight + 'px');
    side.style.setProperty('--guide-width', workspace.clientWidth - side.offsetWidth + 'px');
    syncScroll();
    const width = rect.width / zoom;
    root.style.width = rect.width + 'px';
    const page = getPage();
    const style = getComputedStyle(editor.view.dom);
    const left = parseFloat(style.paddingLeft) + 1,
      right = parseFloat(style.paddingRight) + 1;
    const attrs = editor.state.selection.$from.parent.attrs;
    const start = (attrs.indent || 0) * 24,
      end = (attrs.rightIndent || 0) * 24,
      first = (attrs.blockStyle?.firstLine || 0) / 0.75;
    const measure = inches ? 96 : 96 / 2.54;
    const step = inches ? 6 : 96 / 25.4;
    const suffix = (unit.textContent = inches ? 'in' : 'cm');
    const format = (x: number) => Number((x / measure).toFixed(3)) + ' ' + suffix;
    const signature = [left, right, width, zoom, inches, page.columns].join('/');
    if (previous !== signature) {
      previous = signature;
      scale.replaceChildren();
      scale.style.setProperty('--left', left * zoom + 'px');
      scale.style.setProperty('--right', right * zoom + 'px');
      for (let i = 1; i < page.columns; i++) {
        const gap = document.createElement('span');
        gap.className = 'column-gap';
        gap.style.left = (left + (i * (width - left - right + 36)) / page.columns - 36) * zoom + 'px';
        gap.style.width = 36 * zoom + 'px';
        scale.append(gap);
      }

      const divisions = inches ? 8 : 10;
      for (let i = Math.ceil((-left / measure) * divisions); i <= ((width - left) * divisions) / measure; i++) {
        const x = (left + (i * measure) / divisions) * zoom;
        const major = i % divisions === 0;
        if (!major && i % 2 && (measure * zoom) / divisions < 3) continue;
        const tick = document.createElement('i');
        tick.style.left = x + 'px';
        tick.className = major ? 'major' : i % (divisions / 2) === 0 ? 'half' : '';
        if (
          major &&
          i > 0 &&
          x < rect.width - right * zoom + 1 &&
          (measure * zoom >= 24 || i % (zoom < 0.55 ? 3 : 2) === 0)
        )
          tick.textContent = String(i / divisions);
        scale.append(tick);
      }
    }
    const room = width - left - right - 36;
    const values: Partial<Record<Handle, number[]>> = {
      left: [page.leftMargin * 96, 1, 1, 24, 192],
      right: [page.rightMargin * 96, width - 1, -1, 24, 192],
      start: [start, left, 1, Math.max(0, -first), room - end - Math.max(first, 0)],
      first: [first, left + start, 1, Math.max(-start, -192), Math.min(192, room - end - start)],
      end: [end, width - right, -1, 0, room - start - Math.max(first, 0)],
    };
    for (const [key, b] of handles) bind(key, b, values[key]!, root, tip, false);
    const nextKey = [page.margin, page.bottomMargin, zoom, inches, editor.isEditable, width, ...pages].join('/');
    if (!side.hidden && verticalKey !== nextKey) {
      verticalKey = nextKey;
      const rows = document.createDocumentFragment();
      for (const [index, [offset, h]] of pages.entries()) {
        const strip = document.createElement('div');
        strip.className = 'vertical-strip';
        strip.style.top = offset * zoom + 'px';
        strip.style.height = h * zoom + 'px';
        const top = page.margin * 96,
          bottom = page.bottomMargin * 96;
        strip.style.setProperty('--top', top * zoom + 'px');
        strip.style.setProperty('--bottom', bottom * zoom + 'px');
        const pitch = measure * zoom;
        strip.style.setProperty('--pitch', pitch + 'px');
        const tick = pitch / (inches ? 8 : 10);
        strip.style.setProperty('--minor', tick * (tick < 3 ? 2 : 1) + 'px');
        const labels = document.createElement('div');
        labels.className = 'vertical-labels';
        for (let i = 1; i * measure < h - top - bottom; i++) {
          if (pitch < 24 && i % (zoom < 0.55 ? 3 : 2)) continue;
          const mark = document.createElement('span');
          mark.style.top = (top + i * measure) * zoom + 'px';
          mark.textContent = String(i);
          labels.append(mark);
        }
        const output = document.createElement('output');
        output.hidden = true;
        strip.append(labels, output);
        for (const key of ['topMargin', 'lowerMargin'] as const) {
          const button = document.createElement('button');
          button.className = key;
          button.setAttribute('role', 'slider');
          button.setAttribute('aria-orientation', 'vertical');
          button.setAttribute('aria-label', (key === 'topMargin' ? 'Top' : 'Bottom') + ' margin, page ' + (index + 1));
          strip.append(button);
          bind(key, button, key === 'topMargin' ? [top, 0, 1, 24, 192] : [bottom, h, -1, 24, 192], strip, output, true);
        }
        rows.append(strip);
      }
      const active = side.contains(document.activeElement) ? document.activeElement?.getAttribute('aria-label') : null;
      track.replaceChildren(rows);
      if (active)
        side.querySelector<HTMLButtonElement>('[aria-label="' + active + '"]')?.focus({ preventScroll: true });
    }
    function bind(
      key: Handle,
      b: HTMLButtonElement,
      params: number[],
      root: HTMLElement,
      tip: HTMLElement,
      vertical: boolean,
    ) {
      const [value, origin, sign, min, max] = params;
      const margin = vertical || key === 'left' || key === 'right';
      b.hidden =
        !editor.isEditable ||
        max < min ||
        (!margin &&
          (page.columns !== 1 ||
            editor.state.selection.$from.depth !== 1 ||
            !editor.state.selection.$from.parent.isTextblock));
      const position = (v: number) => (origin + sign * v) * zoom;
      const clamp = (v: number) => Math.max(min, Math.min(max, v));
      function show(v: number) {
        b.style[vertical ? 'top' : 'left'] = position(v) + 'px';
        b!.title = labels[key] + ' · ' + format(v);
        b!.setAttribute('aria-valuenow', String(v / measure));
        b!.setAttribute('aria-valuetext', format(v));
      }
      b.setAttribute('aria-valuemin', String(min / measure));
      b.setAttribute('aria-valuemax', String(max / measure));
      show(value);
      const commit = (v: number) => {
        if (v !== value && editor.isEditable) {
          if (key === 'left') change({ leftMargin: v / 96 });
          else if (key === 'right') change({ rightMargin: v / 96 });
          else if (key === 'topMargin') change({ margin: v / 96 });
          else if (key === 'lowerMargin') change({ bottomMargin: v / 96 });
          else setIndent(editor, key, v);
        }
        schedule();
      };
      b.onkeydown = (e) => {
        if (e.key === 'Escape' && dragging) {
          b.onpointercancel?.(new PointerEvent('pointercancel'));
          return;
        }
        if (
          ![
            vertical ? 'ArrowUp' : 'ArrowLeft',
            vertical ? 'ArrowDown' : 'ArrowRight',
            'Home',
            'End',
            'Delete',
          ].includes(e.key)
        )
          return;
        e.preventDefault();
        commit(
          clamp(
            e.key === 'Home'
              ? min
              : e.key === 'End'
                ? max
                : e.key === 'Delete'
                  ? margin
                    ? 96
                    : 0
                  : value +
                    sign * (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) * step * (e.shiftKey ? 4 : 1),
          ),
        );
      };
      b.onpointerdown = (e) => {
        if (e.button !== 0 || dragging) return;
        e.preventDefault();
        b.focus({ preventScroll: true });
        dragging = true;
        b.setPointerCapture(e.pointerId);
        let next = value;
        const preview = () => {
          show(next);
          tip.hidden = false;
          tip.textContent = b.title;
          if (vertical) tip.style.top = position(next) + 'px';
          else tip.style.left = Math.max(78, Math.min(rect.width - 78, position(next))) + 'px';
          root.style.setProperty('--guide', position(next) + 'px');
          root.classList.add('dragging');
        };
        preview();
        b.onpointermove = (move) => {
          const raw = value + (sign * (vertical ? move.clientY - e.clientY : move.clientX - e.clientX)) / zoom;
          next = clamp(move.altKey ? Math.round(raw) : Math.round(raw / step) * step);
          preview();
        };
        const finish = (save: boolean) => {
          dragging = false;
          b.onpointermove = b.onpointerup = b.onpointercancel = b.onlostpointercapture = null;
          if (b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId);
          tip.hidden = true;
          root.classList.remove('dragging');
          commit(save ? next : value);
          editor.view.focus();
        };
        b.onpointerup = () => finish(true);
        b.onpointercancel = b.onlostpointercapture = () => finish(false);
      };
    }
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(paper);
  resize.observe(scroller);
  return Object.assign(schedule, {
    isInches: () => inches,
    units(value: boolean) {
      inches = value;
      schedule();
    },
    setPages(ranges: number[][]) {
      pages = ranges;
      schedule();
    },
  });
}
