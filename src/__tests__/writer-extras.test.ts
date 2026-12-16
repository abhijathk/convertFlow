import { describe, expect, it } from 'vitest';
import { ANGLES, MAX_MODEL_BYTES, cameraDirection, fitDistance, modelExt, modelSnapshot } from '../lib/writer-model';
import { MAX_PENS, addPen, cleanPen, cleanPens, removePen, type Pen } from '../lib/writer-pens';
import { cleanAfter, cleanBodyFont, cleanBodySize, cleanDefaults, cleanLine, designCss } from '../lib/writer-design';

describe('3D model helpers', () => {
  it('recognises model files', () => {
    expect(['a.STL', 'b.obj', 'c.ply', 'd.glb', 'e.gltf'].map(modelExt)).toEqual(['stl', 'obj', 'ply', 'glb', 'gltf']);
    expect(modelExt('a.png')).toBe(''); expect(modelExt('noext')).toBe('');
    expect(MAX_MODEL_BYTES).toBe(40 * 1024 * 1024);
  });
  it('places the camera and fits the model', () => {
    expect(cameraDirection('Front')[2]).toBeGreaterThan(0); expect(cameraDirection('Top')[1]).toBe(1); expect(ANGLES).toHaveLength(4);
    // a unit sphere at 35° fills the height from just over 1/sin(17.5°)
    expect(fitDistance(1, 35, 1)).toBeCloseTo((1 / Math.sin((17.5 * Math.PI) / 180)) * 1.05, 9);
    expect(fitDistance(1, 35, 0.5)).toBeGreaterThan(fitDistance(1, 35, 2)); // narrow frames need more distance
    expect(fitDistance(2, 35, 1.5)).toBeCloseTo(2 * fitDistance(1, 35, 1.5), 9);
  });
  it('rejects unsuitable files before loading anything', async () => {
    await expect(modelSnapshot(new File(['x'], 'photo.png'))).rejects.toThrow(/STL, OBJ/);
    await expect(modelSnapshot(new File([new Uint8Array(10)], 'big.stl'), {})).rejects.not.toThrow(/larger than 40 MB/);
  });
});
describe('pen presets', () => {
  it('validates pens', () => {
    expect(cleanPen({ name: ' Red  marker ', base: 'Highlighter', color: '#FF0000', width: 12.34 })).toEqual({ name: 'Red marker', base: 'Highlighter', color: '#ff0000', width: 12.3 });
    for (const bad of [null, {}, { name: '', base: 'Pen', color: '#000000', width: 2 }, { name: 'x', base: 'Brush', color: '#000000', width: 2 }, { name: 'x', base: 'Pen', color: 'red', width: 2 }, { name: 'x', base: 'Pen', color: '#000000', width: 99 }, { name: 'x', base: 'Pen', color: '#000000', width: 0 }]) expect(cleanPen(bad)).toBeNull();
  });
  it('adds, rejects duplicates and limits, removes', () => {
    const p: Pen = { name: 'Blue', base: 'Pen', color: '#0000ff', width: 3 };
    let list = addPen([], p) as Pen[]; expect(list).toEqual([p]);
    expect(addPen(list, { ...p, name: 'blue' })).toMatch(/already a pen/);
    expect(addPen(list, { name: '', base: 'Pen', color: '#000000', width: 3 })).toMatch(/Give the pen/);
    for (let i = 0; i < MAX_PENS - 1; i++) list = addPen(list, { ...p, name: 'P' + i }) as Pen[];
    expect(list).toHaveLength(MAX_PENS); expect(addPen(list, { ...p, name: 'one more' })).toMatch(/up to 12/);
    expect(removePen(list, 'Blue')).toHaveLength(MAX_PENS - 1);
    expect(cleanPens([p, p, { bad: true }, { ...p, name: 'Other' }])).toHaveLength(2); expect(cleanPens('x')).toEqual([]);
  });
});
describe('saved fonts and paragraph defaults', () => {
  it('cleans each value', () => {
    expect(cleanBodyFont('Georgia')).toBe('Georgia'); expect(cleanBodyFont('Comic Evil')).toBeUndefined();
    expect(cleanBodySize(11.3)).toBe(11.5); expect(cleanBodySize(3)).toBeUndefined(); expect(cleanBodySize(99)).toBeUndefined();
    expect(cleanLine(1.5)).toBe(1.5); expect(cleanLine(5)).toBeUndefined(); expect(cleanAfter(6)).toBe(6); expect(cleanAfter(-1)).toBeUndefined();
    expect(cleanDefaults({ bodyFont: 'Verdana', bodySize: 12, spacing: 'Custom', spacingLine: 1.4, spacingAfter: 6, styles: { Heading1: { size: 20 } } })).toEqual({ bodyFont: 'Verdana', bodySize: 12, spacing: 'Custom', spacingLine: 1.4, spacingAfter: 6, styles: { Heading1: { size: 20 } } });
    expect(cleanDefaults({ styles: 'x', bodyFont: 'Nope' })).toEqual({});
    expect(cleanDefaults({ styles: { big: 'x'.repeat(30000) } })).toEqual({});
  });
  it('turns them into CSS', () => {
    expect(designCss('Office', 'Custom', 'p', { line: 1.4, after: 6 })).toContain('line-height: 1.4');
    expect(designCss('Office', 'Custom', 'p', { line: 1.4, after: 6 })).toContain('margin-bottom: 6pt');
    expect(designCss('Office', 'Custom', 'p', {})).toBe('');
    expect(designCss('Office', 'Default', 'p', { font: 'Georgia' })).toContain("font-family: 'Georgia'");
    expect(designCss('Office', 'Default', 'p', { font: 'x; evil' })).toBe('');
  });
});
