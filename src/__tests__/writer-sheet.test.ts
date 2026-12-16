import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { SheetCells, buildTable, calculate, calculateTable, colIndex, colName, evaluate, fmtNumber } from '../lib/writer-sheet';

const grid = (rows: string[][]) => calculate(rows);
describe('formulas', () => {
  const v = (f: string, cells: Record<string, number | string> = {}) => evaluate(f, (c, r) => cells[`${String.fromCharCode(65 + c)}${r + 1}`] ?? null);
  it('does arithmetic with the right precedence', () => {
    expect(v('1+2*3')).toBe(7); expect(v('(1+2)*3')).toBe(9); expect(v('2^3^2')).toBe(512); expect(v('-2^2')).toBe(-4); expect(v('10/4')).toBe(2.5); expect(v('50%')).toBe(0.5); expect(v('200*10%')).toBe(20); expect(v('1.5e2+1')).toBe(151); expect(v('--3')).toBe(3); expect(v('+4')).toBe(4);
  });
  it('reads cells and ranges', () => {
    const c = { A1: 10, A2: 20, A3: 30, B1: 'text', B2: '5' };
    expect(v('A1+A2', c)).toBe(30); expect(v('SUM(A1:A3)', c)).toBe(60); expect(v('SUM(A1:A3,100)', c)).toBe(160); expect(v('AVERAGE(A1:A3)', c)).toBe(20); expect(v('MIN(A1:A3)', c)).toBe(10); expect(v('MAX(A1:A3, 99)', c)).toBe(99);
    expect(v('COUNT(A1:B3)', c)).toBe(4); // numbers only: A1, A2, A3 and the text-number B2
    expect(v('SUM(B1:B2)', c)).toBe(5); expect(v('Z9+1')).toBe(1); expect(v('ROUND(2.567,2)')).toBe(2.57); expect(v('ROUND(1.005,2)')).toBe(1.01); expect(v('ABS(-4)+SQRT(16)')).toBe(8); expect(v('SUM(A3:A1)', c)).toBe(60);
  });
  it('reports errors', () => {
    expect(() => v('1/0')).toThrow(); expect(() => v('FOO(1)')).toThrow(); expect(() => v('1+')).toThrow(); expect(() => v('B1+1', { B1: 'text' })).toThrow(); expect(() => v('SQRT(-1)')).toThrow(); expect(() => v('(1')).toThrow(); expect(() => v('1 2')).toThrow(); expect(() => v('AVERAGE(Z1:Z2)')).toThrow(); expect(() => v('A1 $')).toThrow();
    expect(fmtNumber(0.1 + 0.2)).toBe('0.3'); expect(fmtNumber(1234567.891)).toBe('1234567.891');
    expect([colName(0), colName(25), colName(26), colName(27)]).toEqual(['A', 'Z', 'AA', 'AB']); expect(colIndex('AB')).toBe(27);
  });
});
describe('whole sheet', () => {
  it('calculates formulas that depend on each other', () => {
    const out = grid([['Item', 'Qty', 'Price', 'Total'], ['Pens', '4', '2.5', '=B2*C2'], ['Pads', '3', '4', '=B3*C3'], ['Sum', '=SUM(B2:B3)', '', '=SUM(D2:D3)'], ['', '', 'Tax', '=ROUND(D4*10%,2)']]);
    expect(out[1][3]).toBe('10'); expect(out[2][3]).toBe('12'); expect(out[3][1]).toBe('7'); expect(out[3][3]).toBe('22'); expect(out[4][3]).toBe('2.2'); expect(out[0]).toEqual(['Item', 'Qty', 'Price', 'Total']);
  });
  it('flags problems and cycles without crashing', () => {
    const out = grid([['=B1', '=A1', '=1/0', '=C1+1', '=Z99'], ['=FOO()', '=A2', '1,000', '=C2*2', '=SUM(A1:E1)']]);
    expect(out[0].slice(0, 2)).toEqual(['#CYCLE!', '#CYCLE!']); expect(out[0][2]).toBe('#DIV/0!'); expect(out[0][3]).toBe('#DIV/0!'); expect(out[0][4]).toBe('#REF!'); expect(out[1][0]).toBe('#NAME?'); expect(out[1][2]).toBe('1,000'); expect(out[1][3]).toBe('2000');
  });
});
describe('tables in the editor', () => {
  const make = (extra = {}) => new Editor({ element: document.createElement('div'), extensions: [StarterKit, TableKit.configure({ table: { resizable: false } }), SheetCells], content: extra });
  it('builds a table with column letters and totals', () => {
    const t = buildTable(3, 3, true, true);
    expect(t.content).toHaveLength(5);
    const e = make({ type: 'doc', content: [t] });
    expect(e.getText({ blockSeparator: '|' })).toContain('A');
    expect(e.getHTML()).toContain('=SUM(B2:B4)');
  });
  it('calculates, keeps the formula, and recalculates after an edit', () => {
    const e = make({ type: 'doc', content: [buildTable(2, 2, true, true)] });
    const rows = () => (e.getJSON().content![0].content as { content: { content: { content?: { text: string }[] }[]; attrs?: { formula?: string } }[] }[]).map((r) => r.content.map((c) => (c.content[0].content?.[0]?.text ?? '') + (c.attrs?.formula ? `{${c.attrs.formula}}` : '')));
    expect(rows()).toEqual([['A', 'B'], ['2', '4'], ['4', '7'], ['=SUM(A2:A3)', '=SUM(B2:B3)']]);
    e.commands.setTextSelection(10);
    expect(calculateTable(e)).toBe(2);
    expect(rows()[3]).toEqual(['6{=SUM(A2:A3)}', '11{=SUM(B2:B3)}']);
    // change the first value, then recalculate from the stored formulas
    let at = 0; e.state.doc.descendants((n, pos) => { if (n.isText && n.text === '2') at = pos; });
    e.view.dispatch(e.state.tr.insertText('10', at, at + 1));
    e.commands.setTextSelection(10);
    expect(calculateTable(e)).toBe(2);
    expect(rows()[3][0]).toBe('14{=SUM(A2:A3)}');
    expect(calculateTable(e, true)).toBe(2);
    expect(rows()[3]).toEqual(['=SUM(A2:A3){=SUM(A2:A3)}', '=SUM(B2:B3){=SUM(B2:B3)}']);
    expect(calculateTable(e, false)).toBe(2);
    expect(rows()[3][1]).toBe('11{=SUM(B2:B3)}');
    expect(e.getHTML()).toContain('data-formula="=SUM(A2:A3)"');
  });
  it('does nothing outside a table', () => { const e = make(); e.commands.setContent('<p>x</p>'); expect(calculateTable(e)).toBe(-1); });
});
