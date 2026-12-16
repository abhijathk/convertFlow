import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import ImageExtension from '@tiptap/extension-image';
import { PictureTools } from '../lib/writer-shapes';
import { Picture } from '../lib/writer-graphics';
import { ArrangeAttrs, FIT_STEPS, alignObject, bringToFront, cleanFontScale, cleanGrid, cleanVAlign, clampZ, fitToOnePage, flipObject, listObjects, positionObject, rotateObject, selectAt, selectedPictures, sendToBack, setHidden, shiftZ } from '../lib/writer-arrange';

void ImageExtension;
const PX = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const make = (n = 3) => new Editor({ element: document.createElement('div'), extensions: [StarterKit, Picture.configure({ allowBase64: true }), PictureTools, ArrangeAttrs], content: `<p>text</p>${Array.from({ length: n }, (_, i) => `<p><img src="${PX}" alt="pic ${i + 1}"></p>`).join('')}` });
describe('arranging objects', () => {
  it('lists pictures and selects them', () => {
    const e = make();
    const l = listObjects(e);
    expect(l.map((o) => o.label)).toEqual(['pic 1', 'pic 2', 'pic 3']);
    expect(l.every((o) => o.type === 'Picture' && !o.hidden && o.z === 0)).toBe(true);
    selectAt(e, l[1].pos);
    expect(e.state.selection.from).toBe(l[1].pos);
  });
  it('orders objects front and back, and stays within limits', () => {
    const e = make(); const l = listObjects(e);
    selectAt(e, l[0].pos); expect(bringToFront(e)).toBe(true);
    expect(listObjects(e)[0].z).toBe(1);
    selectAt(e, l[1].pos); expect(bringToFront(e)).toBe(true);
    expect(listObjects(e)[1].z).toBe(2);
    selectAt(e, l[2].pos); expect(sendToBack(e)).toBe(true);
    expect(listObjects(e)[2].z).toBe(-1);
    expect(shiftZ(e, 1)).toBe(true); expect(listObjects(e)[2].z).toBe(0);
    for (let i = 0; i < 20; i++) shiftZ(e, 1);
    expect(listObjects(e)[2].z).toBe(9);
    expect(e.getHTML()).toContain('z-index: 9');
    expect(clampZ(99)).toBe(9); expect(clampZ(-99)).toBe(-9); expect(clampZ('x')).toBe(0);
    e.commands.setTextSelection(2); expect(bringToFront(e)).toBe(false);
  });
  it('hides objects and survives a save', () => {
    const e = make(); const l = listObjects(e);
    expect(setHidden(e, l[1].pos, true)).toBe(true);
    expect(listObjects(e)[1].hidden).toBe(true);
    const back = new Editor({ element: document.createElement('div'), extensions: [StarterKit, Picture.configure({ allowBase64: true }), PictureTools, ArrangeAttrs], content: e.getHTML() });
    expect(listObjects(back).map((o) => o.hidden)).toEqual([false, true, false]);
    expect(setHidden(e, 99999, true)).toBe(false);
  });
  it('positions, aligns, rotates and flips', () => {
    const e = make(); const l = listObjects(e); selectAt(e, l[0].pos);
    expect(positionObject(e, 'right')).toBe(true); expect(e.state.doc.nodeAt(l[0].pos)!.attrs.wrap).toBe('right');
    expect(alignObject(e, 'center')).toBe(true); expect(e.state.doc.nodeAt(l[0].pos)!.attrs.wrap).toBe('center');
    expect(positionObject(e, 'inline')).toBe(true);
    expect(rotateObject(e, 90)).toBe(true); expect(rotateObject(e, 90)).toBe(true); expect(e.state.doc.nodeAt(l[0].pos)!.attrs.rotation).toBe(180);
    rotateObject(e, -270); expect(e.state.doc.nodeAt(l[0].pos)!.attrs.rotation).toBe(270);
    expect(flipObject(e, 'h')).toBe(true); expect(e.state.doc.nodeAt(l[0].pos)!.attrs.flipH).toBe(true);
    flipObject(e, 'h'); expect(e.state.doc.nodeAt(l[0].pos)!.attrs.flipH).toBe(false);
    e.commands.setTextSelection(2); expect(rotateObject(e, 90)).toBe(false); expect(flipObject(e, 'v')).toBe(false); expect(alignObject(e, 'left')).toBe(false);
  });
  it('finds the pictures in a selection', () => {
    const e = make(); e.commands.selectAll();
    expect(selectedPictures(e)).toHaveLength(3);
    e.commands.setTextSelection(2); expect(selectedPictures(e)).toHaveLength(0);
  });
});
describe('layout settings', () => {
  it('cleans values', () => {
    expect(cleanGrid('Lines')).toBe('Lines'); expect(cleanGrid('x')).toBe('None');
    expect(cleanVAlign('Center')).toBe('Center'); expect(cleanVAlign(undefined)).toBe('Top');
    expect(cleanFontScale(0.8)).toBe(0.8); expect(cleanFontScale(5)).toBe(1); expect(cleanFontScale(0.1)).toBe(0.5); expect(cleanFontScale('x')).toBe(1);
  });
  it('fit steps get tighter in order', () => {
    expect(FIT_STEPS[0].patch).toEqual({ spacing: 'Compact' });
    const scales = FIT_STEPS.filter((s) => 'fontScale' in s.patch).map((s) => s.patch.fontScale as number);
    expect(scales).toEqual([...scales].sort((a, b) => b - a));
    expect(Math.min(...scales)).toBeGreaterThanOrEqual(0.5);
  });
  it('stops at the first step that fits', async () => {
    let pages = 3, calls = 0; const applied: unknown[] = [];
    const r = await fitToOnePage(async () => { calls++; return pages; }, (p) => { applied.push(p); if (applied.length === 3) pages = 1; });
    expect(r).toEqual({ fitted: true, used: ['compact spacing', 'no paragraph spacing', '0.75 in margins'] });
    expect(applied).toHaveLength(3); expect(calls).toBe(4);
    expect(await fitToOnePage(async () => 1, () => { throw new Error('no change needed'); })).toEqual({ fitted: true, used: [] });
    const never = await fitToOnePage(async () => 2, () => {}); expect(never.fitted).toBe(false); expect(never.used).toHaveLength(FIT_STEPS.length);
  });
});
