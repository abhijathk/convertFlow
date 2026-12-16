import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Bookmark, SignatureLine, TextBox, bookmarkId, cleanKey, cleanProps, coverPage, crossRefTargets, ensureHeadingBookmark, findBookmark, parseParts, plainToHtml, withPart } from '../lib/writer-insert';
import { PageBreak } from '../lib/writer-marks';

const make = (html: string) => new Editor({ extensions: [StarterKit, Bookmark, TextBox, SignatureLine, PageBreak], content: html });

describe('names and ids', () => {
  it('clean and make safe ids', () => {
    expect(cleanKey('  My <b>mark</b>!  ')).toBe('My bmarkb');
    expect(bookmarkId('Café 1')).toBe('bm-Caf' + 'ue9' + 'u20' + '1');
    expect(bookmarkId('a"b')).not.toMatch(/["' ]/);
  });
});

describe('bookmarks and cross-references', () => {
  it('mark text, list targets and find positions', () => {
    const e = make('<h1>Intro</h1><p>Some <span data-bookmark="Key point">important</span> text.</p>');
    const t = crossRefTargets(e);
    expect(t.map((x) => x.kind + ':' + x.label)).toEqual(['Heading:Intro', 'Bookmark:Key point']);
    expect(findBookmark(e, 'Key point')).toBeGreaterThan(0);
    expect(findBookmark(e, 'Nope')).toBe(-1);
    expect(e.getHTML()).toContain('id="bm-Keyu20point"');
    e.destroy();
  });
  it('bookmark a heading on demand', () => {
    const e = make('<h2>Results</h2><p>Body</p>');
    expect(ensureHeadingBookmark(e, 'Heading: Results')).toBe(true);
    expect(findBookmark(e, 'Heading: Results')).toBeGreaterThan(0);
    expect(ensureHeadingBookmark(e, 'Heading: Missing')).toBe(false);
    e.destroy();
  });
});

describe('text boxes and signature lines', () => {
  it('keep their content and attributes through HTML', () => {
    const e = make('<div data-textbox data-float="right"><p>Boxed</p></div><div data-signature data-signer="Ada Lovelace" data-role="Director"></div>');
    expect(e.getJSON().content![0]).toMatchObject({ type: 'textBox', attrs: { float: 'right' } });
    expect(e.getJSON().content![1]).toMatchObject({ type: 'signatureLine', attrs: { signer: 'Ada Lovelace', role: 'Director' } });
    expect(e.getHTML()).toContain('Ada Lovelace');
    e.destroy();
  });
});

describe('cover pages', () => {
  it('end in a page break and carry the fields', () => {
    for (const style of ['Classic', 'Bold', 'Minimal'] as const) {
      const blocks = coverPage(style, { title: 'Annual report', subtitle: '2026', author: 'Ada', date: '1 Jan' });
      expect(blocks.at(-2)).toEqual({ type: 'pageBreak' });
      expect(JSON.stringify(blocks).toLowerCase()).toContain('annual report');
      expect(JSON.stringify(blocks)).toContain('Ada');
    }
  });
  it('insert into a document before its content', () => {
    const e = make('<p>Body</p>');
    e.commands.insertContentAt(0, coverPage('Classic', { title: 'T', subtitle: '', author: '', date: '' }));
    expect(e.getJSON().content![0].type).toBe('paragraph');
    expect(e.getText()).toContain('Body');
    e.destroy();
  });
});

describe('quick parts and properties', () => {
  it('refuse bad input and replace by name', () => {
    expect(withPart([], '', [{ type: 'paragraph' }])).toBe('Give the quick part a name.');
    expect(withPart([], 'x', [])).toBe('Select something to save first.');
    const a = withPart([], 'Greeting', [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }]) as { name: string }[];
    const b = withPart(a as never, 'Greeting', [{ type: 'paragraph' }]) as { name: string }[];
    expect(b).toHaveLength(1);
    expect(withPart([], 'Big', [{ type: 'paragraph', content: [{ type: 'text', text: 'x'.repeat(120000) }] }])).toMatch(/too large/);
  });
  it('read stored parts defensively', () => {
    expect(parseParts('not json')).toEqual([]);
    expect(parseParts(JSON.stringify([{ name: 'A<>', content: [{ type: 'paragraph' }] }, { name: '', content: [{}] }, 5]))).toEqual([{ name: 'A', content: [{ type: 'paragraph' }] }]);
  });
  it('clean document properties', () => {
    expect(cleanProps({ title: 'T\n\u0001x', author: 'A'.repeat(500), other: 'y' })).toMatchObject({ title: 'T  x', subject: '' });
    expect(cleanProps({ author: 'A'.repeat(500) }).author).toHaveLength(200);
  });
});

describe('text from a file', () => {
  it('make paragraphs and escape markup', () => {
    expect(plainToHtml('One\nline\n\nTwo <b>&')).toBe('<p>One<br>line</p><p>Two &lt;b&gt;&amp;</p>');
    expect(plainToHtml('  \n\n ')).toBe('');
  });
});
