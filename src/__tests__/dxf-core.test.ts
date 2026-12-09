import { describe, it, expect } from 'vitest';
import { parseDxf, toSvg } from '../lib/toolkit/dxf-core';

const g = (...pairs: (string | number)[]) => pairs.join('\n') + '\n';
const wrap = (entities: string, extra = '') => g(0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC') + g(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 0, 'LAYER', 2, 'WALLS', 62, 1, 0, 'ENDTAB', 0, 'ENDSEC') + extra + g(0, 'SECTION', 2, 'ENTITIES') + entities + g(0, 'ENDSEC', 0, 'EOF');
describe('DXF reader', () => {
  const dxf = wrap(g(0, 'LINE', 8, 'WALLS', 10, 0, 20, 0, 11, 100, 21, 0) + g(0, 'CIRCLE', 8, 'WALLS', 10, 50, 20, 50, 40, 10) + g(0, 'ARC', 8, 'A', 10, 0, 20, 0, 40, 5, 50, 0, 51, 90) + g(0, 'LWPOLYLINE', 8, 'A', 90, 3, 70, 1, 10, 0, 20, 0, 10, 10, 20, 0, 10, 10, 20, 10) + g(0, 'TEXT', 8, 'T', 10, 5, 20, 5, 40, 3, 1, 'Hello %%d'));
  it('reads entities, layers, units and bounds', () => {
    const d = parseDxf(dxf); expect(d.counts).toEqual({ LINE: 1, CIRCLE: 1, ARC: 1, LWPOLYLINE: 1, TEXT: 1 }); expect(d.units).toBe(4);
    expect([...d.layers.keys()].sort()).toEqual(['A', 'T', 'WALLS']); expect(d.layers.get('WALLS')!.color).toBe(1); expect(d.bounds).toMatchObject({ minX: 0, minY: 0, maxX: 100 });
    expect(d.shapes.find(s => s.t === 'text')).toMatchObject({ text: 'Hello °', h: 3 });
  });
  it('makes SVG with paths, a closed polyline and text, honouring hidden layers', () => {
    const svg = toSvg(parseDxf(dxf), { width: 500 }); expect(svg).toMatch(/^<svg/); expect(svg).toContain('viewBox="0 0 500'); expect(svg.match(/<path/g)!.length).toBe(4); expect(svg).toContain('Z'); expect(svg).toContain('Hello °'); expect(svg).toContain('stroke="#ff0000"');
    expect(toSvg(parseDxf(dxf), { hidden: new Set(['WALLS', 'T']) }).match(/<path/g)!.length).toBe(2);
  });
  it('expands INSERT blocks with scale and rotation', () => {
    const blocks = g(0, 'SECTION', 2, 'BLOCKS', 0, 'BLOCK', 2, 'SQ', 10, 0, 20, 0, 0, 'LINE', 8, '0', 10, 0, 20, 0, 11, 10, 21, 0, 0, 'ENDBLK', 0, 'ENDSEC');
    const d = parseDxf(wrap(g(0, 'INSERT', 8, '0', 2, 'SQ', 10, 100, 20, 100, 41, 2, 42, 2, 50, 90), blocks)); const s = d.shapes[0]; expect(s.t).toBe('path'); if (s.t === 'path') { expect(s.d[0][0].x).toBeCloseTo(100); expect(s.d[0][1].x).toBeCloseTo(100); expect(s.d[0][1].y).toBeCloseTo(120); }
  });
  it('rejects bad input clearly', () => { expect(() => parseDxf('hello')).toThrow(/DXF/); expect(() => parseDxf('AutoCAD Binary DXF\r\n\x1a\0')).toThrow(/binary/); expect(() => parseDxf(wrap(''))).toThrow(/No drawing entities/); });
});
