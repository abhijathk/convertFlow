import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { ellipsize, fitLine, fitText, textWidth, wrap } from '../lib/toolkit/print-text';
import { pagesToPdf } from '../lib/toolkit/print-pdf';
import { pageToSvg } from '../lib/toolkit/print-core';

describe('text measurement', () => {
  it('matches the PDF font metrics for every printable character', async () => {
    const doc = await PDFDocument.create(), reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    for (let c = 32; c <= 126; c++) {
      const ch = String.fromCharCode(c);
      expect(textWidth(ch, 10, false), `regular ${ch}`).toBeCloseTo(reg.widthOfTextAtSize(ch, 10 * 72 / 25.4) * 25.4 / 72, 6);
      expect(textWidth(ch, 10, true), `bold ${ch}`).toBeCloseTo(bold.widthOfTextAtSize(ch, 10 * 72 / 25.4) * 25.4 / 72, 6);
    }
  });
  it('wraps and fits', () => {
    expect(wrap('the quick brown fox', 10, 1000)).toEqual(['the quick brown fox']);
    const lines = wrap('the quick brown fox jumps over the lazy dog', 5, 30);
    expect(lines.length).toBeGreaterThan(2);
    lines.forEach((l) => expect(textWidth(l, 5)).toBeLessThanOrEqual(30 + 1e-9));
    expect(lines.join(' ')).toBe('the quick brown fox jumps over the lazy dog');
    wrap('Supercalifragilisticexpialidocious', 5, 20).forEach((l) => expect(textWidth(l, 5)).toBeLessThanOrEqual(20 + 1e-9));
    expect(wrap('a\nb', 5, 100)).toEqual(['a', 'b']);
    const f = fitText('A fairly long caption that needs shrinking to fit', 40, 12, 10);
    expect(f.overflow).toBe(false);
    expect(f.lines.length * f.size * 1.2).toBeLessThanOrEqual(12 + 1e-9);
    expect(fitText('x '.repeat(500), 20, 10, 10).overflow).toBe(true);
    expect(textWidth('Hello', fitLine('Hello', 30, 100))).toBeCloseTo(30, 6);
    expect(fitLine('Hello', 30, 3)).toBe(3);
    expect(textWidth(ellipsize('A very long string indeed', 20, 5), 5)).toBeLessThanOrEqual(20);
    expect(ellipsize('ok', 20, 5)).toBe('ok');
  });
});
describe('rotated text', () => {
  it('writes to SVG and PDF', async () => {
    const page = { w: 100, h: 100, prims: [{ t: 'text' as const, x: 50, y: 50, s: 'Hi', size: 8, anchor: 'middle' as const, rot: 180 }] };
    expect(pageToSvg(page)).toContain('transform="rotate(180 50.00 50.00)"');
    const bytes = await pagesToPdf([page], 't');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
