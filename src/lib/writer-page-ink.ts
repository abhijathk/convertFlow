import { inlineCanvas, inside, bounds, transform } from './writer-ink';
import { Extension, type Editor, type JSONContent } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { recognizeShape, paint, extend, type Stroke, type Point } from './writer-strokes';

type Layer = { page: number; width: number; height: number; strokes: Stroke[] };
export const PageInk = Extension.create({
  name: 'pageInk',
  addGlobalAttributes() {
    return [{ types: ['doc'], attributes: { pageInk: { default: null, rendered: false, parseHTML: () => null } } }];
  },
});
function raster(layer: Layer) {
  const c = document.createElement('canvas');
  c.width = layer.width;
  c.height = layer.height;
  const ctx = c.getContext('2d')!;
  for (const stroke of layer.strokes) paint(ctx, stroke);
  return c;
}
export function inkPictures(body: JSONContent): JSONContent[] {
  return (body.attrs?.pageInk || []).map((layer: Layer) => ({
    type: 'image',
    attrs: { src: raster(layer).toDataURL(), alt: 'Page ' + (layer.page + 1) + ' drawing' },
  }));
}

export function pageDrawing(article: HTMLElement, getEditor: () => Editor) {
  const surface = document.createElement('div');
  surface.id = 'page-ink';
  article.append(surface);
  let snapShapes = false;
  let active = '',
    ranges: number[][] = [],
    signature = '',
    previous: Layer[] | null = null;
  let lastCanvas: number | undefined;
  let cancel: (() => void) | undefined;
  const color = document.createElement('input'),
    size = document.createElement('input');
  color.type = 'color';
  color.setAttribute('aria-label', 'Drawing color');
  size.type = 'range';
  size.min = '1';
  size.max = '48';
  size.setAttribute('aria-label', 'Drawing thickness');
  const settings = new Map<string, [string, string]>();
  const buttons = new Map<string, HTMLButtonElement>();
  function choose(tool: string) {
    cancel?.();
    resetSelection();
    if (active) settings.set(active, [color.value, size.value]);
    active = tool;
    if (!tool) lastCanvas = undefined;
    const high = tool === 'Highlighter';
    const [ink, weight] = settings.get(tool) ?? [
      high ? '#ffcf00' : '#245bad',
      high || tool === 'Eraser' ? '22' : tool === 'Pencil' ? '2' : '4',
    ];
    color.value = ink;
    size.value = weight;
    color.disabled = !tool || tool === 'Eraser';
    size.disabled = !tool;
    surface.classList.toggle('inking', !!tool);
    surface.style.cursor = tool === 'Eraser' ? 'cell' : 'crosshair';
    for (const [name, b] of buttons) b.setAttribute('aria-pressed', String(name === tool));
    if (tool) getEditor().view.dom.blur();
  }
  function commit(layers: Layer[]) {
    const ed = getEditor();
    if (!ed.isEditable) return;
    const tr = closeHistory(ed.state.tr).setDocAttribute('pageInk', layers.length ? layers : null);
    ed.view.dispatch(tr);
    ed.view.dispatch(closeHistory(ed.state.tr));
  }
  function refresh() {
    const editor = getEditor();
    if (!editor || editor.isDestroyed) return;
    if (!editor.isEditable && active) choose('');
    if (selection && selection.doc !== editor.state.doc) resetSelection();
    const layers: Layer[] | null = editor.state.doc.attrs.pageInk;
    const key = ranges.join('/') + '-' + article.clientWidth;
    if (previous === layers && signature === key) return;
    cancel?.();
    resetSelection();
    previous = layers;
    signature = key;
    surface.replaceChildren();
    for (const layer of layers || []) {
      const range = ranges[layer.page];
      if (!range) continue;
      const c = raster(layer);
      c.style.top = range[0] + 'px';
      c.style.height = (range[1] > 8192 ? range[1] : Math.min(range[1], layer.height)) + 'px';
      c.dataset.page = String(layer.page);
      surface.append(c);
    }
  }
  let selection:
    | {
        doc: Editor['state']['doc'];
        canvas: HTMLCanvasElement;
        strokes: Stroke[];
        ids: Set<number>;
        save: (s: Stroke[]) => void;
      }
    | undefined;
  let replayTimer = 0;
  function resetSelection() {
    selection?.canvas.remove();
    selection = undefined;
  }
  function remove() {
    if (!selection) return false;
    const { strokes, ids, save } = selection;
    resetSelection();
    save(strokes.filter((_, i) => !ids.has(i)));
    return true;
  }
  function restyle() {
    if (!selection) return;
    const { strokes, ids, save } = selection;
    resetSelection();
    save(strokes.map((s, i) => (ids.has(i) ? { ...s, color: color.value, width: +size.value } : s)));
  }
  color.onchange = size.onchange = restyle;
  function clear() {
    if (remove()) return;
    const editor = getEditor();
    const selected = lastCanvas == null ? undefined : inlineCanvas(editor, undefined, lastCanvas);
    if (selected) {
      const canvas = raster({ width: 840, height: 530, strokes: [], page: 0 });
      const node = editor.state.doc.nodeAt(selected.pos)!;
      editor.view.dispatch(
        closeHistory(editor.state.tr).setNodeMarkup(selected.pos, undefined, {
          ...node.attrs,
          ink: [],
          src: canvas.toDataURL(),
        }),
      );
      return;
    }
    if (editor.state.doc.attrs.pageInk?.length) commit([]);
  }
  function replay() {
    const editor = getEditor();
    const layers: Layer[] = editor.state.doc.attrs.pageInk || [];
    const inline = inlineCanvas(editor, undefined, lastCanvas);
    choose('');
    const canvases = inline
      ? [{ c: document.createElement('canvas'), strokes: inline.strokes }]
      : layers.flatMap((l) => {
          const c = surface.querySelector<HTMLCanvasElement>('canvas[data-page="' + l.page + '"]');
          return c ? [{ c, strokes: l.strokes }] : [];
        });
    if (inline) {
      const image = inline.image,
        c = canvases[0].c;
      const r = image.getBoundingClientRect(),
        rect = surface.getBoundingClientRect(),
        z = rect.width / article.clientWidth;
      c.width = 840;
      c.height = 530;
      c.style.cssText =
        'left:' +
        (r.left - rect.left) / z +
        'px;top:' +
        (r.top - rect.top) / z +
        'px;width:' +
        r.width / z +
        'px;height:' +
        r.height / z +
        'px';
      image.style.visibility = 'hidden';
      surface.append(c);
    }
    const jobs = canvases.flatMap(({ c, strokes }) => {
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      return strokes.map((s) => () => paint(ctx, s));
    });
    cancel = () => {
      clearTimeout(replayTimer);
      if (inline) {
        inline.image.style.visibility = '';
        canvases[0].c.remove();
      } else
        for (const { c, strokes } of canvases) {
          const ctx = c.getContext('2d')!;
          ctx.clearRect(0, 0, c.width, c.height);
          strokes.forEach((s) => paint(ctx, s));
        }
      cancel = undefined;
    };
    let i = 0;
    function next() {
      if (i === jobs.length) {
        cancel?.();
        return;
      }
      jobs[i++]();
      replayTimer = window.setTimeout(next, Math.min(300, 5000 / jobs.length));
    }
    replayTimer = window.setTimeout(next, 120);
  }
  surface.onpointerdown = (e) => {
    const editor = getEditor();
    if (!active || cancel || !e.isPrimary || e.button !== 0 || !editor.isEditable) return;
    e.preventDefault();
    const rect = surface.getBoundingClientRect();
    const zoom = rect.width / article.clientWidth;
    const y = (e.clientY - rect.top) / zoom;
    const page = ranges.findIndex(([start, height]) => y >= start && y < start + height);
    if (page < 0) return;
    const inline = inlineCanvas(editor, e);
    lastCanvas = inline?.pos;
    const layers: Layer[] = editor.state.doc.attrs.pageInk || [];
    const layer = layers.find((l) => l.page === page);
    const strokes = inline?.strokes ?? layer?.strokes ?? [];
    if (!strokes.length && active === 'Eraser') return;
    const [top, height] = ranges[page];
    const width = inline ? 840 : layer?.width || article.clientWidth;
    const h = inline ? 530 : Math.min(8192, Math.max(layer?.height || 0, Math.ceil(height)));
    const c = document.createElement('canvas');
    c.width = width;
    c.height = h;
    c.style.top = top + 'px';
    c.style.height = height + 'px';
    const base = inline ? null : surface.querySelector<HTMLCanvasElement>('canvas[data-page="' + page + '"]');
    if (inline) {
      const r = inline.image.getBoundingClientRect();
      c.style.cssText =
        'left:' +
        (r.left - rect.left) / zoom +
        'px;top:' +
        (r.top - rect.top) / zoom +
        'px;width:' +
        r.width / zoom +
        'px;height:' +
        r.height / zoom +
        'px';
      inline.image.style.visibility = 'hidden';
    }
    if (base) base.hidden = true;
    surface.append(c);
    const ctx = c.getContext('2d')!;
    const area = c.getBoundingClientRect();
    function point(ev: PointerEvent): Point {
      const x = Math.round(((ev.clientX - area.left) * width) / area.width),
        y = Math.round(((ev.clientY - area.top) * h) / area.height);
      if (ev.shiftKey && ev !== e) {
        const [a, b] = stroke.points[0],
          dx = x - a,
          dy = y - b;
        if (active === 'Rectangle' || active === 'Ellipse') {
          const length = Math.max(Math.abs(dx), Math.abs(dy));
          return [a + Math.sign(dx || 1) * length, b + Math.sign(dy || 1) * length];
        }
        if (active === 'Line' || active === 'Arrow') {
          const angle = (Math.round((Math.atan2(dy, dx) * 4) / Math.PI) * Math.PI) / 4,
            len = Math.hypot(dx, dy);
          return [a + Math.cos(angle) * len, b + Math.sin(angle) * len];
        }
      }
      return [x, y];
    }
    const stroke: Stroke = { tool: active, color: color.value, width: +size.value, points: [point(e)] };
    function save(next: Stroke[]) {
      if (editor !== getEditor() || !editor.isEditable) return;
      const update = { page, width, height: h, strokes: next };
      if (inline) {
        const node = editor.state.doc.nodeAt(inline.pos);
        if (node?.attrs.ink !== strokes) return;
        const tr = closeHistory(editor.state.tr).setNodeMarkup(inline.pos, undefined, {
          ...node.attrs,
          ink: next,
          src: raster(update).toDataURL(),
        });
        editor.view.dispatch(tr);
        editor.view.dispatch(closeHistory(editor.state.tr));
      } else {
        const remaining = layers.filter((l) => l.page !== page);
        if (next.length) remaining.push(update);
        commit(remaining.sort((a, b) => a.page - b.page));
      }
    }
    const [x0, y0] = stroke.points[0];
    let moving: Set<number> | undefined,
      resize = false;
    if (active === 'Lasso' && selection?.strokes === strokes) {
      const { left, top, right, bottom } = bounds(strokes, selection.ids);
      resize = Math.abs(x0 - right) < 10 && Math.abs(y0 - bottom) < 10;
      if (resize || (x0 >= left && x0 <= right && y0 >= top && y0 <= bottom)) moving = selection.ids;
    }
    resetSelection();
    function outline(items: Stroke[], ids: Set<number>) {
      const { left, top, right, bottom } = bounds(items, ids);
      ctx.save();
      ctx.strokeStyle = '#2671de';
      ctx.fillStyle = '#2671de';
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(left, top, right - left, bottom - top);
      ctx.fillRect(right - 5, bottom - 5, 10, 10);
      ctx.restore();
    }
    function moved() {
      return transform(strokes, moving!, stroke.points[0], stroke.points.at(-1)!, resize);
    }
    function preview() {
      ctx.clearRect(0, 0, width, h);
      if (moving) {
        const items = moved();
        items.forEach((s) => paint(ctx, s));
        outline(items, moving);
        return;
      }
      if (base) ctx.drawImage(base, 0, 0);
      if (inline) strokes.forEach((s) => paint(ctx, s));
      if (active === 'Lasso') {
        ctx.save();
        ctx.strokeStyle = '#2671de';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        for (const p of stroke.points) ctx.lineTo(...p);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      } else paint(ctx, stroke);
    }
    surface.setPointerCapture(e.pointerId);
    cancel = () => {
      surface.onpointermove = surface.onpointerup = surface.onlostpointercapture = surface.onpointercancel = null;
      if (surface.hasPointerCapture(e.pointerId)) surface.releasePointerCapture(e.pointerId);
      c.remove();
      if (base) base.hidden = false;
      if (inline) inline.image.style.visibility = '';
      cancel = undefined;
    };
    surface.onpointercancel = surface.onlostpointercapture = cancel;
    surface.onpointermove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      for (const event of ev.getCoalescedEvents?.() || []) extend(stroke, point(event));
      extend(stroke, point(ev));
      preview();
    };
    surface.onpointerup = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      extend(stroke, point(ev));
      cancel?.();
      if (moving) return save(moved());
      if (active === 'Lasso') {
        const ids = new Set<number>();
        strokes.forEach((s, i) => {
          if (s.tool === 'Eraser') return;
          const [x, y] = s.points[0],
            [u, v] = s.points.at(-1)!;
          if (s.points.some((p) => inside(p, stroke.points)) || inside([(x + u) / 2, (y + v) / 2], stroke.points))
            ids.add(i);
        });
        if (!ids.size) return;
        const first = strokes[ids.values().next().value!];
        color.value = first.color;
        size.value = String(first.width);
        ctx.clearRect(0, 0, width, h);
        outline(strokes, ids);
        surface.append(c);
        selection = { doc: editor.state.doc, canvas: c, ids, strokes, save };
        return;
      }
      save([...strokes, snapShapes ? recognizeShape(stroke) : stroke]);
    };
    preview();
  };
  return {
    remove,
    replay,
    choose,
    refresh,
    clear,
    buttons,
    color,
    size,
    toggleShapes: () => (snapShapes = !snapShapes),
    active: () => active,
    setPages(next: number[][]) {
      ranges = next;
      refresh();
    },
  };
}
