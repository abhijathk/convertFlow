import { describe, expect, it } from 'vitest';
import { paperFromTwips, PAPERS, PAPER_NAMES, cleanPaper, isPaper, pageSizeCss, paperPx, paperTwips } from '../lib/writer-paper';

describe('paper sizes', () => {
  it('keep the sizes the editor always used', () => {
    expect(paperPx('A4')).toEqual([794, 1123]);
    expect(paperPx('Letter')).toEqual([816, 1056]);
    expect(paperTwips('A4')).toEqual([11906, 16838]);
    expect(paperTwips('Letter')).toEqual([12240, 15840]);
  });
  it('are all portrait and sensible', () => {
    for (const [name, p] of Object.entries(PAPERS)) {
      expect(p.w, name).toBeLessThan(p.h);
      expect(p.w, name).toBeGreaterThan(90);
    }
    expect(PAPER_NAMES).toEqual(expect.arrayContaining(['A4', 'Letter', 'Legal', 'A3', 'Envelope 10', 'Envelope DL']));
  });
  it('fall back to A4 for anything unknown, including prototype names', () => {
    expect(cleanPaper('Foolscap')).toBe('A4');
    expect(cleanPaper('toString')).toBe('A4');
    expect(isPaper('constructor')).toBe(false);
    expect(paperPx('nope')).toEqual([794, 1123]);
  });
  it('page size CSS turns for landscape', () => {
    expect(pageSizeCss('A4', false)).toBe('210mm 297mm');
    expect(pageSizeCss('A4', true)).toBe('297mm 210mm');
  });
});

describe('reading a Word page size', () => {
  it('finds the named paper in either orientation', () => {
    expect(paperFromTwips(12240, 15840)).toBe('Letter');
    expect(paperFromTwips(16838, 11906)).toBe('A4');
    expect(paperFromTwips(12240, 20160)).toBe('Legal');
    expect(paperFromTwips(8392, 11906)).toBe('A5');
  });
  it('falls back to A4 when nothing matches or the size is missing', () => {
    expect(paperFromTwips(1000, 2000)).toBe('A4');
    expect(paperFromTwips(NaN, NaN)).toBe('A4');
  });
});
