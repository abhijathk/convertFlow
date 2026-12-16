import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { TableAppearance } from '../lib/writer-fields';
import {
  QUICK_TABLES, TableTools, calendarRows, cleanTableStyles, clampNumber, distributeColumns, equalWidths, findTable,
  quickTable, setRowHeights, setSelectedColumnWidth, setTableAttrs, splitTable, tableCss, tableJson, columnWidths,
} from '../lib/writer-tables';

const make = (content: unknown) => new Editor({ extensions: [StarterKit, TableKit, TableAppearance, TableTools], content: content as never });
const grid = (r: number, c: number) => tableJson(Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => `r${i}c${j}`)));
const at = (e: Editor, text: string) => {
  let hit = -1;
  e.state.doc.descendants((n, pos) => { if (hit < 0 && n.isText && n.text === text) hit = pos + 1; return hit < 0; });
  e.commands.setTextSelection(hit);
};

describe('helpers', () => {
  it('equalWidths adds up', () => {
    expect(equalWidths(100, 3)).toEqual([33, 33, 34]);
    expect(equalWidths(90, 0)).toEqual([]);
  });
  it('clamp ignores junk', () => {
    expect(clampNumber('x', 0, 10, 5)).toBe(5);
    expect(clampNumber(99, 0, 10, 5)).toBe(10);
  });
  it('calendar has the right days', () => {
    const rows = calendarRows(2026, 1); // February 2026 starts on a Sunday
    expect(rows[0]).toHaveLength(7);
    expect(rows[1].slice(0, 7)).toEqual(['', '', '', '', '', '', '1']);
    expect(rows.flat().filter(Boolean).length).toBe(7 + 28);
    expect(rows.every((r) => r.length === 7)).toBe(true);
  });
  it('every quick table builds a real table', () => {
    for (const name of QUICK_TABLES) {
      const e = make({ type: 'doc', content: [quickTable(name), { type: 'paragraph' }] });
      expect(e.getJSON().content![0].type).toBe('table');
      e.destroy();
    }
  });
});

describe('sizing', () => {
  it('sets a column width and keeps the others', () => {
    const e = make({ type: 'doc', content: [grid(3, 3)] });
    at(e, 'r1c1');
    expect(setSelectedColumnWidth(e, 200)).toBeNull();
    const w = columnWidths(findTable(e)!);
    expect(w[1]).toBe(200);
    expect(w[0]).toBeGreaterThan(0);
    e.destroy();
  });
  it('distributes columns evenly', () => {
    const e = make({ type: 'doc', content: [grid(2, 4)] });
    at(e, 'r0c0');
    expect(distributeColumns(e, 400)).toBeNull();
    expect(columnWidths(findTable(e)!)).toEqual([100, 100, 100, 100]);
    e.destroy();
  });
  it('sets row heights for one row or all', () => {
    const e = make({ type: 'doc', content: [grid(3, 2)] });
    at(e, 'r1c0');
    setRowHeights(e, 'selected', 40);
    expect(e.getHTML()).toContain('height: 40pt');
    expect(e.getHTML().match(/height: 40pt/g)).toHaveLength(1);
    setRowHeights(e, 'all', 30);
    expect(e.getHTML().match(/height: 30pt/g)).toHaveLength(3);
    e.destroy();
  });
  it('sets table attributes that survive HTML', () => {
    const e = make({ type: 'doc', content: [grid(2, 2)] });
    at(e, 'r0c0');
    setTableAttrs(e, { fit: 'contents', margins: 10, borderColor: '#ff0000', borderWidth: 2 });
    const html = e.getHTML();
    expect(html).toContain('data-fit="contents"');
    expect(html).toContain('data-margins="10"');
    const back = make(html);
    expect(back.getJSON().content![0].attrs).toMatchObject({ fit: 'contents', margins: 10, borderColor: '#ff0000', borderWidth: 2 });
    e.destroy();
    back.destroy();
  });
  it('refuses outside a table', () => {
    const e = make('<p>x</p>');
    expect(setSelectedColumnWidth(e, 100)).toMatch(/cursor in a table/);
    expect(splitTable(e)).toMatch(/cursor in a table/);
    e.destroy();
  });
});

describe('split table', () => {
  it('cuts above the cursor row and leaves a paragraph', () => {
    const e = make({ type: 'doc', content: [grid(4, 2)] });
    at(e, 'r2c0');
    expect(splitTable(e)).toBeNull();
    const kinds = e.getJSON().content!.map((n) => n.type);
    expect(kinds.slice(0, 3)).toEqual(['table', 'paragraph', 'table']);
    expect(e.getJSON().content![0].content).toHaveLength(2);
    expect(e.getJSON().content![2].content).toHaveLength(2);
    e.destroy();
  });
  it('will not split at the first row', () => {
    const e = make({ type: 'doc', content: [grid(2, 2)] });
    at(e, 'r0c0');
    expect(splitTable(e)).toMatch(/below the first row/);
    e.destroy();
  });
});

describe('custom table styles', () => {
  it('clean names and colours', () => {
    const s = cleanTableStyles({ 'Mine <x>': { header: '#112233', band: 'red; background:url(x)' }, '': { header: '#000000' } });
    expect(Object.keys(s)).toEqual(['Mine x']);
    expect(s['Mine x'].header).toBe('#112233');
    expect(s['Mine x'].band).toBe('#edf5f9');
  });
  it('make CSS from only safe values', () => {
    const css = tableCss(cleanTableStyles({ Brand: { header: '#112233', headerText: '#ffffff', band: '#eeeeee', border: '#999999' } }));
    expect(css).toContain('data-look="style:Brand"');
    expect(css).toContain('#112233');
    expect(css).not.toMatch(/url|;\s*background:url/);
  });
});

import JSZip from 'jszip';
import { wordBlob } from '../lib/writer-docx';
describe('Word export of tables', () => {
  it('writes row height, column widths, margins, borders and custom style fills', async () => {
    const cellNode = (t: string, w: number | null, header = false) => ({ type: header ? 'tableHeader' : 'tableCell', attrs: { colwidth: w ? [w] : null }, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'table',
          attrs: { look: 'style:Brand', margins: 10, borderColor: '#336699', borderWidth: 2, fit: 'fixed' },
          content: [
            { type: 'tableRow', attrs: { height: 30 }, content: [cellNode('A', 100, true), cellNode('B', 200, true)] },
            { type: 'tableRow', content: [cellNode('1', 100), cellNode('2', 200)] },
          ],
        },
      ],
    };
    const page = { paper: 'A4', landscape: false, margin: 1, tableStyles: { Brand: { header: '#aa3366', band: '#eeeeee', border: '#336699' } } };
    const zip = await JSZip.loadAsync(await (await wordBlob(doc, page)).arrayBuffer());
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('w:trHeight');
    expect(xml).toContain('w:val="600"'); // 30pt = 600 twips
    expect(xml).toContain('aa3366');
    expect(xml).toContain('eeeeee'); // banded second row
    expect(xml).toContain('336699');
    expect(xml).toMatch(/w:gridCol w:w="1500"/); // 100px = 1500 twips
    expect(xml).toMatch(/w:tblLayout w:type="fixed"/);
    expect(xml).toMatch(/w:tblCellMar/);
  });
});
