import { describe, it, expect } from 'vitest';
import { pagesToMarkdown, pageTables, toCsv, toLines, buildXlsx, docxXmlToBlocks, pptxSlidesText, type TextItem } from '../lib/toolkit/pdf-convert';

const t = (str: string, x: number, y: number, size = 12, w = str.length * size * 0.5, bold = false): TextItem => ({ str, x, y, w, size, bold });
describe('pdf → markdown', () => {
  it('detects headings, bullets, numbers and paragraphs', () => {
    const items = [t('Annual Report', 50, 760, 26), t('Overview', 50, 720, 17), t('This is the first line of a', 50, 696), t('paragraph that wraps over two lines.', 50, 682), t('• First point', 60, 640), t('• Second point', 60, 626), t('1. Step one', 60, 590), t('2) Step two', 60, 576), t('A new paragraph after a gap.', 50, 520)];
    const md = pagesToMarkdown([items]);
    expect(md).toContain('# Annual Report'); expect(md).toContain('## Overview'); expect(md).toContain('This is the first line of a paragraph that wraps over two lines.');
    expect(md).toContain('- First point'); expect(md).toContain('- Second point'); expect(md).toContain('1. Step one'); expect(md).toContain('2. Step two'); expect(md).toContain('\n\nA new paragraph after a gap.');
  });
  it('joins words split across fragments and fixes hyphenation', () => {
    const l = toLines([t('Hel', 50, 700, 12, 18), t('lo', 68, 700, 12, 12), t('world', 90, 700, 12, 30)]); expect(l[0].text).toBe('Hello world');
    expect(pagesToMarkdown([[t('inter-', 50, 700), t('national', 50, 688)]])).toContain('international');
  });
});
describe('pdf → tables', () => {
  const grid = (rows: string[][], y0 = 600) => rows.flatMap((r, ri) => r.map((c, ci) => t(c, 50 + ci * 120, y0 - ri * 18, 11)));
  it('finds a table and keeps columns aligned, even with an empty cell', () => {
    const items = [t('Quarterly sales', 50, 700, 16), ...grid([['Region', 'Q1', 'Q2'], ['North', '10', '12'], ['South', '', '9'], ['West', '7', '8']])];
    const tabs = pageTables(items); expect(tabs.length).toBe(1); expect(tabs[0].cols).toBe(3);
    expect(tabs[0].rows).toEqual([['Region', 'Q1', 'Q2'], ['North', '10', '12'], ['South', '', '9'], ['West', '7', '8']]);
  });
  it('ignores plain prose and keeps multi-word cells together', () => {
    expect(pageTables([t('Just a sentence of prose here.', 50, 700), t('Another sentence follows.', 50, 686)]).length).toBe(0);
    const tabs = pageTables(grid([['Item name', 'Price'], ['Blue widget', '$4.00'], ['Red gadget', '$9.50']]).map(i => i)); expect(tabs[0].rows[1]).toEqual(['Blue widget', '$4.00']);
  });
  it('csv quoting', () => { expect(toCsv([['a,b', 'c"d', 'e']])).toBe('"a,b","c""d",e'); expect(toCsv([['x', 'y']], ';')).toBe('x;y'); });
  it('builds a readable xlsx zip', async () => {
    const blob = await buildXlsx([{ name: 'Page 1', rows: [['Name', 'Qty'], ['A & B', '5'], ['007', '1.5']] }]); const JSZip = (await import('jszip')).default, z = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = await z.file('xl/worksheets/sheet1.xml')!.async('string'); expect(xml).toContain('A &amp; B'); expect(xml).toContain('<c r="B2"><v>5</v></c>'); expect(xml).toContain('t="inlineStr"><is><t xml:space="preserve">007'); expect(await z.file('xl/workbook.xml')!.async('string')).toContain('name="Page 1"');
  });
});
describe('office → blocks', () => {
  it('docx paragraphs, headings, lists', () => {
    const xml = '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Title &amp; more</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Hello </w:t></w:r><w:r><w:t>world</w:t></w:r></w:p><w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>item</w:t></w:r></w:p>';
    expect(docxXmlToBlocks(xml)).toEqual([{ text: 'Title & more', kind: 'h1' }, { text: 'Hello world', kind: 'p' }, { text: 'item', kind: 'li' }]);
  });
  it('pptx slides', () => { const s = pptxSlidesText(['<a:p><a:r><a:t>Slide title</a:t></a:r></a:p><a:p><a:pPr lvl="0"/><a:r><a:t>Point</a:t></a:r></a:p>']); expect(s[0][0]).toEqual({ text: 'Slide title', kind: 'h1' }); expect(s[0][1].kind).toBe('li'); });
});
