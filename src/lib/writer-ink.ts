import type { Editor } from '@tiptap/core';
import { type Stroke, type Point, validStroke } from './writer-strokes';

export function insertCanvas(editor: Editor) {
  const c = document.createElement('canvas');
  c.width = 840;
  c.height = 530;
  editor
    .chain()
    .insertContent({ type: 'image', attrs: { ink: [], src: c.toDataURL(), alt: 'Drawing canvas' } })
    .scrollIntoView()
    .run();
}
export function inlineCanvas(editor: Editor, e?: PointerEvent, at?: number) {
  let found: { pos: number; image: HTMLImageElement; strokes: Stroke[] } | undefined;
  editor.state.doc.descendants((node, pos) => {
    if (found || node.type.name !== 'image' || !Array.isArray(node.attrs.ink) || !node.attrs.ink.every(validStroke))
      return;
    const image = editor.view.nodeDOM(pos) as HTMLImageElement;
    if (!image) return;
    const rect = image.getBoundingClientRect();
    if (
      e
        ? e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom
        : (at ?? editor.state.selection.from) === pos
    )
      found = { pos, image, strokes: node.attrs.ink };
  });
  return found;
}

export function inside(p: Point, polygon: Point[]) {
  let hit = false;
  const [x, y] = p;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i],
      [c, d] = polygon[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
export function bounds(strokes: Stroke[], selected: Set<number>) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  strokes.forEach((s, i) => {
    if (!selected.has(i)) return;
    for (const [x, y] of s.points) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  });
  return { left: left - 6, top: top - 6, right: right + 6, bottom: bottom + 6 };
}
export function transform(strokes: Stroke[], selected: Set<number>, start: Point, end: Point, scale: boolean) {
  const { left, top, right, bottom } = bounds(strokes, selected);
  const dx = end[0] - start[0],
    dy = end[1] - start[1];
  return strokes.map((s, i) =>
    !selected.has(i)
      ? s
      : {
          ...s,
          points: s.points.map(([x, y]): Point =>
            scale
              ? [
                  left + (x - left) * Math.max(0.1, 1 + dx / (right - left)),
                  top + (y - top) * Math.max(0.1, 1 + dy / (bottom - top)),
                ]
              : [x + dx, y + dy],
          ),
        },
  );
}
