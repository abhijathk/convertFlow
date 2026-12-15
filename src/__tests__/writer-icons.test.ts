import { expect, it } from 'vitest';
import { createElement } from 'lucide';
import { lineIcons } from '../lib/writer-icons';

it('uses distinct thin outline glyphs for directional and destructive actions', () => {
  const glyphs = Object.values(lineIcons).map((icon) => createElement(icon));
  for (const svg of glyphs) {
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('fill')).toBe('none');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(Number(svg.getAttribute('stroke-width'))).toBeLessThanOrEqual(1.6);
    expect(svg.getAttribute('stroke-linejoin')).toBe('round');
  }
  expect(new Set(glyphs.map((svg) => svg.innerHTML)).size).toBe(glyphs.length);
});
