import { it, expect } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { PageInk } from '../lib/writer-page-ink';
import { bounds, inside, transform } from '../lib/writer-ink';
import { extend, validStroke, type Stroke } from '../lib/writer-strokes';
import { checkDocument } from '../lib/writer-package';
import { DocumentTabs } from '../lib/writer-tabs';

const pen: Stroke = {
  tool: 'Pen',
  color: '#123456',
  width: 4,
  points: [
    [10, 10],
    [20, 20],
    [30, 20],
  ],
};
it('retains intermediate freehand samples and replaces shape endpoints', () => {
  for (const tool of ['Pen', 'Pencil', 'Highlighter', 'Eraser', 'Arrow', 'Line', 'Rectangle', 'Ellipse']) {
    const stroke: Stroke = { ...pen, tool, points: [[10, 10]] };
    extend(stroke, [20, 20]);
    extend(stroke, [20, 20]);
    extend(stroke, [30, 20]);
    expect(validStroke(stroke)).toBe(true);
    expect(stroke.points).toEqual(
      ['Pen', 'Pencil', 'Highlighter', 'Eraser'].includes(tool)
        ? pen.points
        : [
            [10, 10],
            [30, 20],
          ],
    );
  }
});
it('moves and resizes only strokes in the lasso, leaving undo data untouched', () => {
  const selected = new Set([0]);
  const strokes = [pen, { ...pen, points: [[90, 90]] } as Stroke];
  expect(
    inside(
      [20, 20],
      [
        [0, 0],
        [40, 0],
        [40, 40],
        [0, 40],
      ],
    ),
  ).toBe(true);
  expect(
    inside(
      [90, 90],
      [
        [0, 0],
        [40, 0],
        [40, 40],
        [0, 40],
      ],
    ),
  ).toBe(false);
  const moved = transform(strokes, selected, [20, 20], [50, 30], false);
  expect(moved[0].points[0]).toEqual([40, 20]);
  expect(moved[1]).toBe(strokes[1]);
  const resized = transform(strokes, selected, [36, 26], [68, 48], true);
  expect(bounds(resized, selected).right).toBeGreaterThan(36);
  expect(pen.points[0]).toEqual([10, 10]);
});
it('keeps page drawings across tab switches and undo without changing text', () => {
  const editor = new Editor({ extensions: [StarterKit, PageInk], content: '<p>Keep this</p>' });
  const tabs = new DocumentTabs();
  tabs.reset(editor);
  const ink = [{ page: 0, width: 794, height: 1123, strokes: [pen] }];
  editor.view.dispatch(editor.state.tr.setDocAttribute('pageInk', ink));
  const json = editor.getJSON();
  checkDocument(json);
  tabs.create(editor);
  expect(editor.state.doc.attrs.pageInk).toBeNull();
  tabs.activate(editor, 0);
  expect(editor.getJSON().attrs?.pageInk).toEqual(ink);
  editor.commands.undo();
  expect(editor.getJSON().attrs?.pageInk).toBeNull();
  editor.commands.redo();
  expect(editor.getJSON().attrs?.pageInk).toEqual(ink);
  expect(editor.getText()).toBe('Keep this');
  expect(() => checkDocument({ ...json, attrs: { pageInk: [{ ...ink[0], width: 1e8 }] } })).toThrow();
  editor.destroy();
});

import { recognizeShape } from '../lib/writer-strokes';
it('snaps only confident pen strokes and keeps the original source data intact', () => {
  const square: Stroke = {
    ...pen,
    points: [
      [0, 0],
      [100, 1],
      [100, 80],
      [1, 80],
      [0, 2],
    ],
  };
  expect(recognizeShape(square)).toMatchObject({
    tool: 'Rectangle',
    points: [
      [0, 0],
      [100, 80],
    ],
  });
  expect(square.points).toHaveLength(5);
  expect(
    recognizeShape({
      ...pen,
      points: [
        [0, 0],
        [50, 2],
        [100, 0],
      ],
    }).tool,
  ).toBe('Line');
  expect(
    recognizeShape({
      ...pen,
      points: Array.from({ length: 41 }, (_, i) => [
        50 * Math.cos((i * Math.PI) / 20),
        30 * Math.sin((i * Math.PI) / 20),
      ]),
    }).tool,
  ).toBe('Ellipse');
  expect(recognizeShape({ ...square, tool: 'Highlighter' }).tool).toBe('Highlighter');
  expect(
    recognizeShape({
      ...pen,
      points: [
        [0, 0],
        [0, 90],
        [90, 90],
      ],
    }).tool,
  ).toBe('Pen');
});
