import { describe, expect, it } from 'vitest';
import { numberLines, watermarkImage } from '../lib/writer-pagefx';

describe('watermark', () => {
  it('is none for empty text and an escaped SVG otherwise', () => {
    expect(watermarkImage('  ', '#888888', 'Diagonal')).toBe('none');
    const url = decodeURIComponent(watermarkImage('A & B <x>', '#ff0000', 'Diagonal'));
    expect(url).toContain('A &amp; B &lt;x&gt;');
    expect(url).toContain('rotate(-45');
    expect(decodeURIComponent(watermarkImage('Draft', '#ff0000', 'Horizontal'))).not.toContain('rotate(');
  });
  it('refuses a colour that could break out of the attribute', () => {
    expect(decodeURIComponent(watermarkImage('X', '"><script>', 'Horizontal'))).not.toContain('<script>');
  });
  it('shrinks long text so it still fits the page', () => {
    const size = (t: string) => Number(decodeURIComponent(watermarkImage(t, '#888888', 'Horizontal')).match(/font-size="(\d+)"/)![1]);
    expect(size('A very long confidential watermark')).toBeLessThan(size('Draft'));
  });
});

describe('line numbers', () => {
  it('number every line of every block in order', () => {
    const out = numberLines([
      { top: 0, height: 54, lineHeight: 18 },
      { top: 70, height: 18, lineHeight: 18 },
      { top: 100, height: 36, lineHeight: 18 },
    ]);
    expect(out.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(out[1].top).toBe(18);
    expect(out[3].top).toBe(70);
  });
  it('count a tall image-like block as one line at least and skip empty ones', () => {
    expect(numberLines([{ top: 0, height: 5, lineHeight: 18 }, { top: 20, height: 0, lineHeight: 18 }]).map((l) => l.n)).toEqual([1]);
  });
});

import JSZip from 'jszip';
import { wordBlob } from '../lib/writer-docx';
describe('Word export of page effects', () => {
  it('writes line numbering and a page colour', async () => {
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }] };
    const blob = await wordBlob(doc, { paper: 'A4', landscape: false, margin: 1, lineNumbers: true, paperColor: '#eef4f9' });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const body = await zip.file('word/document.xml')!.async('string');
    expect(body).toMatch(/<w:lnNumType/);
    expect(body).toMatch(/w:background w:color="eef4f9"/);
    const plain = await wordBlob(doc, { paper: 'A4', landscape: false, margin: 1 });
    const bare = await (await JSZip.loadAsync(await plain.arrayBuffer())).file('word/document.xml')!.async('string');
    expect(bare).not.toMatch(/<w:lnNumType/);
    expect(bare).not.toMatch(/w:background/);
  });
});
