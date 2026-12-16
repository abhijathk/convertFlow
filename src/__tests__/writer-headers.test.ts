import { describe, expect, it } from 'vitest';
import { cleanOffset, effective, isLinked, offsetPx, setLinked, twips, writeText, type HF } from '../lib/writer-headers';

const three = (): HF[] => [{}, {}, {}];
describe('section headers', () => {
  it('later sections follow the previous one until unlinked', () => {
    const s = three();
    expect(effective(s, 2, 'header', 'Doc').owner).toBe(-1);
    expect(effective(s, 2, 'header', 'Doc').text).toBe('Doc');
    expect(isLinked(s, 0, 'header')).toBe(false); expect(isLinked(s, 1, 'header')).toBe(true);
    expect(setLinked(s, 1, 'header', false, 'Doc')).toBe(true);
    expect(s[1]).toMatchObject({ headerLinked: false, header: 'Doc' });
    expect(writeText(s, 1, 'header', 'Doc', 'Chapter 2')).toEqual({ base: 'Doc' });
    expect(effective(s, 1, 'header', 'Doc')).toEqual({ text: 'Chapter 2', owner: 1 });
    expect(effective(s, 2, 'header', 'Doc')).toEqual({ text: 'Chapter 2', owner: 1 }); // section 3 is still linked, so it follows section 2
    expect(effective(s, 0, 'header', 'Doc')).toEqual({ text: 'Doc', owner: -1 });
  });
  it('editing a linked section edits the section it follows', () => {
    const s = three(); setLinked(s, 1, 'footer', false, 'Page footer'); writeText(s, 1, 'footer', 'Page footer', 'Part A');
    expect(writeText(s, 2, 'footer', 'Page footer', 'Part A, revised')).toEqual({ base: 'Page footer' });
    expect(s[1].footer).toBe('Part A, revised');
    expect(writeText(s, 0, 'footer', 'Page footer', 'New base')).toEqual({ base: 'New base' });
    expect(effective(s, 1, 'footer', 'New base').text).toBe('Part A, revised');
  });
  it('relinking drops the section’s own text', () => {
    const s = three(); setLinked(s, 2, 'header', false, 'Doc'); writeText(s, 2, 'header', 'Doc', 'Own');
    expect(setLinked(s, 2, 'header', true, 'Doc')).toBe(true);
    expect(s[2].header).toBeUndefined();
    expect(effective(s, 2, 'header', 'Doc').text).toBe('Doc');
    expect(setLinked(s, 0, 'header', false, 'Doc')).toBe(false);
    expect(setLinked(s, 9, 'header', false, 'Doc')).toBe(false);
  });
  it('headers and footers are independent, and a short list is safe', () => {
    const s = three(); setLinked(s, 1, 'header', false, 'H');
    expect(isLinked(s, 1, 'footer')).toBe(true);
    expect(effective([], 0, 'header', 'x')).toEqual({ text: 'x', owner: -1 });
    expect(effective(s, 7, 'header', 'H').owner).toBe(1);
  });
  it('cleans distances', () => {
    expect(cleanOffset('0.5')).toBe(0.5); expect(cleanOffset(0.04)).toBe(0.1); expect(cleanOffset(9)).toBe(2); expect(cleanOffset('')).toBeUndefined(); expect(cleanOffset('x')).toBeUndefined(); expect(cleanOffset(0)).toBeUndefined(); expect(cleanOffset(-1)).toBeUndefined(); expect(cleanOffset(0.333)).toBe(0.33);
    expect(offsetPx(0.5, 30)).toBe(48); expect(offsetPx(undefined, 30)).toBe(30);
    expect(twips(0.5)).toBe(720); expect(twips(undefined)).toBeUndefined();
  });
});
