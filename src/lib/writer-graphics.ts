import ImageExtension from '@tiptap/extension-image';
import type { Editor } from '@tiptap/core';

export const Picture = ImageExtension.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      wrap: {
        default: 'inline',
        parseHTML: (element) => (element.dataset.wrap === 'center' ? 'center' : element.style.cssFloat || 'inline'),
        renderHTML: ({ wrap }) =>
          wrap === 'center'
            ? { 'data-wrap': 'center', style: 'display:block;margin:8px auto' }
            : ['left', 'right'].includes(wrap)
              ? { style: 'float:' + wrap + ';max-width:60%;margin:0 12px 8px; margin-' + wrap + ':0' }
              : {},
      },
      ink: { default: null, parseHTML: () => null, renderHTML: (attrs) => (attrs.ink ? { 'data-drawing': '' } : {}) },
      graphic: { default: null, rendered: false },
      original: { default: null, rendered: false },
    };
  },
});

export type Graphic = { kind: string; title: string; data: string; color: string; legend: boolean; labels: boolean };
const types = ['Columns', 'Bars', 'Line', 'Pie', 'Process', 'Hierarchy', 'Cycle'];
const defaults = (kind: string): Graphic => ({
  kind,
  title: types.indexOf(kind) < 4 ? 'Quarterly sales' : 'Project stages',
  data: types.indexOf(kind) < 4 ? 'North, 48\nSouth, 72\nWest, 63' : 'Plan\nDesign\nDevelop\nReview',
  color: '#315d86',
  legend: true,
  labels: true,
});
export function paint(canvas: HTMLCanvasElement, g: Graphic) {
  const lines = g.data
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const chart = types.indexOf(g.kind) < 4;
  if (!lines.length || lines.length > (chart ? 24 : 10)) return chart ? 'Enter 1 to 24 rows.' : 'Enter 1 to 10 stages.';
  const data = lines.map((line) => {
    const i = line.lastIndexOf(',');
    return {
      label: chart ? line.slice(0, i).trim() : line,
      value: i > 0 && line.slice(i + 1).trim() ? Number(line.slice(i + 1)) : NaN,
    };
  });
  if (chart && data.some((d) => !d.label || !Number.isFinite(d.value) || d.value < 0))
    return 'Enter a label and a nonnegative number per row.';
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (chart && (!total || !Number.isFinite(total))) return 'The chart needs a positive, finite total.';
  const max = Math.max(...data.map((d) => d.value));
  const ctx = canvas.getContext('2d')!;
  canvas.width = 1200;
  canvas.height = g.kind === 'Process' ? 100 + Math.ceil(data.length / 4) * 180 : 700;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1200, 700);
  const text = (s: string, x: number, y: number, w: number, size = 23, ink = '#162a3c') => {
    ctx.fillStyle = ink;
    ctx.font = '500 ' + size + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y, w);
  };
  text(g.title, 600, 52, 1100, 35);
  const color = (i: number) => [g.color, '#bc7136', '#288378', '#805599', '#b33f65', '#39779e'][i % 6];
  if (!chart) {
    const count = data.length;
    const points = data.map((_, i) => {
      const angle = (i * 2 * Math.PI) / count - Math.PI / 2;
      if (g.kind === 'Cycle') return [600 + 420 * Math.cos(angle), 380 + 235 * Math.sin(angle)];
      if (g.kind === 'Hierarchy') return i === 0 ? [600, 195] : [((i - 0.5) * 1140) / (count - 1) + 30, 510];
      const columns = Math.min(4, count),
        col = i % columns;
      return [
        60 + ((Math.floor(i / columns) % 2 ? columns - col - 0.5 : col + 0.5) * 1080) / columns,
        184 + Math.floor(i / columns) * 180,
      ];
    });
    const width = g.kind === 'Hierarchy' ? Math.min(240, 1000 / Math.max(1, count - 1)) : 210;
    ctx.strokeStyle = '#7e90a1';
    ctx.lineWidth = 4;
    for (let i = 1; i <= count; i++) {
      if (i === count && (g.kind !== 'Cycle' || count < 2)) break;
      const [x, y] = points[g.kind === 'Hierarchy' ? 0 : i - 1],
        [a, b] = points[i % count];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.stroke();
    }
    points.forEach(([x, y], i) => {
      ctx.fillStyle = i === 0 ? g.color : '#ebf0f5';
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y - 41, width, 82, 14);
      ctx.fill();
      text((g.labels ? i + 1 + '. ' : '') + data[i].label, x, y, width - 18, 23, i === 0 ? 'white' : g.color);
    });
    return '';
  }
  let angle = -Math.PI / 2;
  const step = 1080 / data.length;
  data.forEach(({ value, label }, i) => {
    const x = 60 + step * (i + 0.5),
      y = 600 - (440 * value) / max;
    ctx.fillStyle = color(i);
    if (g.kind === 'Pie') {
      const end = angle + (2 * Math.PI * value) / total;
      const cx = g.legend ? 390 : 600;
      ctx.beginPath();
      ctx.moveTo(cx, 383);
      ctx.arc(cx, 383, 260, angle, end);
      ctx.closePath();
      ctx.fill();
      if (g.labels && value / total > 0.035)
        text(
          Math.round((value / total) * 100) + '%',
          cx + 180 * Math.cos((angle + end) / 2),
          383 + 180 * Math.sin((angle + end) / 2),
          85,
          21,
          'white',
        );
      if (g.legend) {
        const ly = 125 + (i * 520) / data.length;
        ctx.fillStyle = color(i);
        ctx.fillRect(760, ly - 8, 16, 16);
        text(label, 957, ly, 320, Math.min(23, 475 / data.length));
      }
      angle = end;
    } else if (g.kind === 'Bars') {
      const h = 520 / data.length,
        top = 115 + i * h;
      ctx.fillStyle = g.color;
      ctx.fillRect(225, top, (value / max) * 830, h * 0.7);
      if (g.legend) text(label, 110, top + h * 0.35, 190, Math.min(22, h * 0.8));
      if (g.labels) text(String(value), 275 + (value / max) * 830, top + h * 0.35, 90, 20);
    } else {
      if (g.kind === 'Line') {
        if (i) {
          ctx.strokeStyle = g.color;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(x - step, 600 - (440 * data[i - 1].value) / max);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, 2 * Math.PI);
        ctx.fill();
      } else ctx.fillRect(x - step * 0.34, y, step * 0.68, 600 - y);
      if (g.labels) text(String(value), x, y - 28, step - 6);
      if (g.legend) text(label, x, 635, step - 8);
    }
  });
  return '';
}

export function graphicDialog(editor: Editor, box: HTMLElement, close: () => void, kind: string) {
  const editing = kind === 'Edit';
  const spec: Graphic = editing ? editor.getAttributes('image').graphic : defaults(kind);
  if (!spec) {
    box.textContent = 'Select an editable chart or diagram first.';
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  const selector = document.createElement('select');
  const chart = types.indexOf(spec.kind) < 4;
  for (const name of chart ? types.slice(0, 4) : types.slice(4)) selector.add(new Option(name, name));
  selector.value = spec.kind;
  const title = document.createElement('input');
  title.value = spec.title;
  const data = document.createElement('textarea');
  data.value = spec.data;
  const color = document.createElement('input');
  color.type = 'color';
  color.value = spec.color;
  const legend = document.createElement('input');
  legend.type = 'checkbox';
  legend.checked = spec.legend;
  const labels = document.createElement('input');
  labels.type = 'checkbox';
  labels.checked = spec.labels;
  const apply = document.createElement('button');
  apply.textContent = editing ? 'Update graphic' : 'Insert graphic';
  const warning = document.createElement('p');
  box.append(canvas);
  for (const [caption, input] of [
    ['Layout', selector],
    ['Title', title],
    [chart ? 'Label, value per line' : 'One stage per line', data],
    ['Color', color],
    ['Legend', legend],
    [chart ? 'Data labels' : 'Number stages', labels],
  ] as const) {
    if (!chart && input === legend) continue;
    const label = document.createElement('label');
    label.append(caption, input);
    box.append(label);
    input.oninput = refresh;
  }
  box.append(warning, apply);
  function refresh() {
    const graphic = {
      kind: selector.value,
      title: title.value,
      data: data.value,
      color: color.value,
      labels: labels.checked,
      legend: legend.checked,
    };
    const problem = paint(canvas, graphic);
    warning.textContent = problem;
    apply.disabled = !!problem;
    return graphic;
  }
  apply.onclick = () => {
    const graphic = refresh();
    if (apply.disabled) return;
    const attrs = { graphic, src: canvas.toDataURL(), alt: graphic.title || graphic.kind, original: null };
    close();
    if (editing) editor.chain().focus().updateAttributes('image', attrs).run();
    else editor.chain().focus().insertContent({ type: 'image', attrs }).run();
  };
  refresh();
}

export async function photoDialog(editor: Editor, box: HTMLElement, close: () => void) {
  const img = new Image();
  const attrs = editor.getAttributes('image');
  if (!attrs.src || attrs.graphic || attrs.ink) {
    box.textContent = 'Select a photograph first.';
    return;
  }
  img.src = attrs.src;
  await img.decode();
  if (!box.closest('dialog')?.open || editor.getAttributes('image').src !== img.src) return;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%;max-height:230px;object-fit:contain';
  box.append(canvas);
  function slide(name: string, max: number, value = 0) {
    const label = document.createElement('label'),
      input = document.createElement('input'),
      out = document.createElement('output');
    input.type = 'range';
    input.max = String(max);
    input.value = String(value);
    input.oninput = () => {
      out.value = input.value;
      render();
    };
    out.value = input.value;
    label.append(name, input, out);
    box.append(label);
    return () => Number(input.value);
  }
  const rotate = slide('Quarter turns', 3),
    brightness = slide('Brightness', 200, 100),
    contrast = slide('Contrast', 200, 100),
    saturation = slide('Saturation', 200, 100),
    alpha = slide('Opacity', 100, 100);
  const left = slide('Crop left', 49),
    right = slide('Crop right', 49),
    top = slide('Crop top', 49),
    bottom = slide('Crop bottom', 49);
  const size = slide('Resolution %', 100, 100),
    border = slide('Border', 16),
    round = slide('Round corners', 100);
  const style = document.createElement('select');
  for (const [name, v] of [
    ['Original', 'none'],
    ['Grayscale', 'grayscale(1)'],
    ['Sepia', 'sepia(1)'],
    ['Blur', 'blur(3px)'],
    ['Invert', 'invert(1)'],
  ])
    style.add(new Option(name, v));
  style.onchange = () => render();
  box.append(style);
  function render(final = false) {
    const w = img.naturalWidth,
      h = img.naturalHeight;
    const sw = (w * (100 - left() - right())) / 100,
      sh = (h * (100 - top() - bottom())) / 100;
    const scale = Math.min((final ? 8192 : 740) / Math.max(sw, sh), Math.max(1, size()) / 100);
    const dw = Math.max(1, Math.round(sw * scale)),
      dh = Math.max(1, Math.round(sh * scale));
    canvas.width = rotate() % 2 ? dh : dw;
    canvas.height = rotate() % 2 ? dw : dh;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotate() * Math.PI) / 2);
    ctx.beginPath();
    ctx.roundRect(-dw / 2, -dh / 2, dw, dh, (round() * Math.min(dw, dh)) / 200);
    ctx.clip();
    ctx.filter =
      'brightness(' +
      brightness() +
      '%) contrast(' +
      contrast() +
      '%) saturate(' +
      saturation() +
      '%) ' +
      (style.value === 'none' ? '' : style.value);
    ctx.globalAlpha = alpha() / 100;
    ctx.drawImage(img, (w * left()) / 100, (h * top()) / 100, sw, sh, -dw / 2, -dh / 2, dw, dh);
    if (border()) {
      ctx.filter = 'none';
      ctx.lineWidth = border() * 2;
      ctx.strokeStyle = '#283747';
      ctx.stroke();
    }
  }
  const apply = document.createElement('button');
  apply.textContent = 'Apply changes';
  apply.onclick = () => {
    render(true);
    const src = canvas.toDataURL();
    if (src === 'data:,') return;
    close();
    editor
      .chain()
      .focus()
      .updateAttributes('image', { src, original: attrs.original || attrs.src, height: null })
      .run();
  };
  box.append(apply);
  render();
}
