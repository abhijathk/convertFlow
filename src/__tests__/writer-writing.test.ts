import { describe, expect, it } from 'vitest';
import { goalLabel, minutesLabel, qrSvg, readability, syllables } from '../lib/writer-writing';

describe('writing statistics', () => {
  it('counts syllables roughly like a reader would', () => {
    expect([syllables('cat'), syllables('table'), syllables('make'), syllables('organisation')]).toEqual([1, 2, 1, 5]);
  });
  it('harder text reads harder', () => {
    const easy = readability('The cat sat on the mat. It was warm. The dog ran in.');
    const hard = readability('Notwithstanding considerable organisational complexity, the institutional reconfiguration necessitated comprehensive deliberation.');
    expect(easy.ease).toBeGreaterThan(hard.ease);
    expect(easy.grade).toBeLessThan(hard.grade);
    expect(easy.words).toBe(13);
    expect(easy.sentences).toBe(3);
  });
  it('flags passive voice and long sentences', () => {
    expect(readability('The report was written by the team.').passive).toBe(1);
    expect(readability('The team wrote the report.').passive).toBe(0);
    expect(readability(Array(30).fill('word').join(' ') + '.').longSentences).toBe(1);
  });
  it('handles empty text', () => {
    expect(readability('')).toMatchObject({ words: 0, sentences: 0, ease: 0, band: '' });
  });
  it('formats times and the word goal', () => {
    expect(minutesLabel(0.5)).toBe('30 sec');
    expect(minutesLabel(2.34)).toBe('2.3 min');
    expect(goalLabel(5, 0)).toBe('5 words');
    expect(goalLabel(1, 0)).toBe('1 word');
    expect(goalLabel(250, 500)).toBe('250 of 500 words (50%)');
    expect(goalLabel(500, 500)).toBe('500 of 500 words (100%) ✓');
  });
});

describe('QR codes', () => {
  it('makes an SVG whose size grows with the text', async () => {
    const small = await qrSvg('https://convertflow.live');
    const large = await qrSvg('x'.repeat(300));
    const side = (s: string) => Number(s.match(/viewBox="0 0 (\d+)/)![1]);
    expect(small).toContain('<path');
    expect(side(large)).toBeGreaterThan(side(small));
  });
});
