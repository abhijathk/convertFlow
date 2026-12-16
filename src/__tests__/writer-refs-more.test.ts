import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { CAPTION_LABELS, DEFAULT_NOTES, NOTE_FORMATS, TocLevel, captionText, cleanLabel, cleanLevel, cleanNoteFormat, cleanStart, existingCaptions, formatNumber, insertCaption, nextCaptionNumber, noteCss, setTocLevel } from '../lib/writer-refs-more';
import { Reference, ReferenceList, referenceRows } from '../lib/writer-references';

const make = (content: string) => new Editor({ element: document.createElement('div'), extensions: [StarterKit, Reference, ReferenceList, TocLevel], content });
describe('note numbering', () => {
  it('formats numbers in every style', () => {
    expect([1, 4, 9, 14, 49, 1994].map((n) => formatNumber(n, 'i, ii, iii'))).toEqual(['i', 'iv', 'ix', 'xiv', 'xlix', 'mcmxciv']);
    expect(formatNumber(4, 'I, II, III')).toBe('IV');
    expect([1, 26, 27, 52, 53].map((n) => formatNumber(n, 'a, b, c'))).toEqual(['a', 'z', 'aa', 'az', 'ba']);
    expect(formatNumber(2, 'A, B, C')).toBe('B');
    expect([1, 2, 3, 4, 5, 8, 9].map((n) => formatNumber(n, '*, †, ‡'))).toEqual(['*', '†', '‡', '§', '**', '§§', '***']);
    expect(formatNumber(12, '1, 2, 3')).toBe('12'); expect(formatNumber(0, '1, 2, 3')).toBe('1');
  });
  it('writes CSS only when something differs from the default', () => {
    expect(noteCss(undefined)).toBe(''); expect(noteCss(DEFAULT_NOTES)).toBe('');
    const css = noteCss({ foot: 'a, b, c', end: 'I, II, III', footStart: 3, endStart: 2 });
    expect(css).toContain('counter-reset:footnotes 2 endnotes 1'); expect(css).toContain('counter(footnotes,lower-alpha)'); expect(css).toContain('counter(endnotes,upper-roman)');
    expect(noteCss({ foot: '*, †, ‡' })).toContain('@counter-style note-symbols');
    expect(noteCss({ foot: 'evil' as never, footStart: 5 })).toContain('counter-reset:footnotes 4');
    expect(cleanNoteFormat('x', '1, 2, 3')).toBe('1, 2, 3'); expect(cleanStart('0')).toBe(1); expect(cleanStart('7')).toBe(7); expect(cleanStart(5000)).toBe(1);
    expect(NOTE_FORMATS).toHaveLength(6);
  });
});
describe('captions', () => {
  it('numbers each label separately', () => {
    expect(nextCaptionNumber([], 'Figure')).toBe(1);
    expect(nextCaptionNumber(['Figure 1: a', 'Table 1', 'Figure 2: b'], 'Figure')).toBe(3);
    expect(nextCaptionNumber(['Figure 1: a', 'Table 4'], 'Table')).toBe(5);
    expect(nextCaptionNumber(['figure 7'], 'Figure')).toBe(8);
    expect(nextCaptionNumber(['Figure 10 text', 'Figure 2'], 'Figure')).toBe(11);
    expect(nextCaptionNumber(['Fig. 3'], 'Fig.')).toBe(4);
    expect(captionText('Figure', 3, '  Sales  ')).toBe('Figure 3: Sales'); expect(captionText('Table', 1, '')).toBe('Table 1');
    expect(cleanLabel('  my   label ')).toBe('my label'); expect(cleanLabel('<script>')).toBe('Figure'); expect(cleanLabel('')).toBe('Figure'); expect(CAPTION_LABELS[0]).toBe('Figure');
  });
  it('inserts numbered captions above or below the current block', () => {
    const e = make('<p>First</p><p>Second</p>'); e.commands.setTextSelection(3);
    expect(insertCaption(e, 'Figure', 'Cats', 'below')).toBe('Figure 1: Cats');
    expect(e.getText({ blockSeparator: '|' })).toBe('First|Figure 1: Cats|Second');
    e.commands.setTextSelection(3); expect(insertCaption(e, 'Figure', 'Dogs', 'above')).toBe('Figure 2: Dogs');
    expect(e.getText({ blockSeparator: '|' })).toBe('Figure 2: Dogs|First|Figure 1: Cats|Second');
    expect(existingCaptions(e)).toEqual(['Figure 2: Dogs', 'Figure 1: Cats']);
    e.commands.setTextSelection(3); expect(insertCaption(e, 'Table', '', 'below')).toBe('Table 1');
    expect(e.getHTML()).toContain('<em>');
  });
});
describe('table of contents “Add text”', () => {
  it('lets ordinary paragraphs appear in the contents', () => {
    const e = make('<h1>Intro</h1><p>Appendix A</p><p>Body</p>');
    e.commands.setTextSelection(e.state.doc.textContent.indexOf('Appendix') + 4);
    expect(setTocLevel(e, 2)).toBe(true);
    const rows = referenceRows(e, 'Contents', { sources: [], citationStyle: 'Numbered' });
    expect(rows.map((r) => [r.content![0].text, r.attrs!.indent])).toEqual([['Intro', 0], ['Appendix A', 1]]);
    expect(e.getHTML()).toContain('data-toc-level="2"');
    expect(make(e.getHTML()).state.doc.child(1).attrs.tocLevel).toBe(2);
    expect(setTocLevel(e, 0)).toBe(true); expect(referenceRows(e, 'Contents', { sources: [], citationStyle: 'Numbered' })).toHaveLength(1);
    e.commands.setTextSelection(2); expect(setTocLevel(e, 1)).toBe(false); // headings already appear
    expect(cleanLevel(9)).toBe(0); expect(cleanLevel('3')).toBe(3);
  });
});
