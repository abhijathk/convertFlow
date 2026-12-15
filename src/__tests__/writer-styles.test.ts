import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { CharacterStyle, ParagraphStyle, cleanName, cleanSheet, cleanStyle, cssFor, detach, styleFromSelection, usage } from '../lib/writer-styles';

const make = (html: string) => new Editor({ extensions: [StarterKit, TextStyleKit, ParagraphStyle, CharacterStyle], content: html });

describe('style definitions', () => {
  it('clean names and refuse built-in ones', () => {
    expect(cleanName('  My "Quote" <b> style  ')).toBe('My Quote b style');
    expect(cleanStyle({ name: 'Heading 1' })).toBeNull();
    expect(cleanStyle({ name: '' })).toBeNull();
  });
  it('drop unsafe values', () => {
    const s = cleanStyle({ name: 'Note', size: 9999, color: 'red;} body{display:none', font: 'Arial;}', bold: 'yes', before: -5 })!;
    expect(s.size).toBe(144);
    expect(s.color).toBeUndefined();
    expect(s.font).toBeUndefined();
    expect(s.bold).toBeUndefined();
    expect(s.before).toBe(0);
  });
  it('turn into scoped CSS that cannot escape its rule', () => {
    const css = cssFor(cleanSheet({ a: { name: 'Callout', kind: 'paragraph', font: 'Georgia', size: 14, color: '#336699', italic: true, align: 'center', before: 6, after: 6, lineHeight: 1.5 }, b: { name: 'Mark', kind: 'character', bold: true, color: '#cc0000' } }));
    expect(css).toContain('[data-pstyle="Callout"]{font-family:"Georgia"');
    expect(css).toContain('text-align:center');
    expect(css).toContain('[data-cstyle="Mark"]{color:#cc0000;font-weight:700}');
    expect((css.match(/\{/g) ?? []).length).toBe((css.match(/\}/g) ?? []).length);
  });
  it('keep a character style free of paragraph-only settings', () => {
    expect(cssFor(cleanSheet({ x: { name: 'Mark', kind: 'character', align: 'center', before: 4 } }))).toBe('');
  });
});

describe('styles in the editor', () => {
  it('read the selection and carry a name on blocks and runs', () => {
    const e = make('<p>Plain</p><p>Other</p>');
    e.commands.setTextSelection({ from: 1, to: 6 });
    e.chain().setFontSize('18pt').toggleBold().run();
    const def = styleFromSelection(e, 'Loud', 'character')!;
    expect(def).toMatchObject({ name: 'Loud', size: 18, bold: true });
    e.commands.updateAttributes('paragraph', { pstyle: 'Loud' });
    expect(e.getHTML()).toContain('data-pstyle="Loud"');
    e.commands.setMark('charStyle', { name: 'Loud' });
    expect(e.getHTML()).toContain('data-cstyle="Loud"');
    expect(usage(e).get('Loud')).toBe(2);
    expect(detach(e, 'Loud')).toBe(2);
    expect(e.getHTML()).not.toContain('Loud');
    e.destroy();
  });
});

import JSZip from 'jszip';
import { wordBlob } from '../lib/writer-docx';
describe('Word export of styles', () => {
  it('writes the styles and points paragraphs and runs at them', async () => {
    const styles = cleanSheet({
      a: { name: 'Callout', kind: 'paragraph', font: 'Georgia', size: 14, color: '#336699', align: 'center', before: 6, after: 6, lineHeight: 1.5 },
      b: { name: 'Mark', kind: 'character', bold: true, color: '#cc0000' },
    });
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', attrs: { pstyle: 'Callout' }, content: [{ type: 'text', text: 'Hello ' }, { type: 'text', text: 'there', marks: [{ type: 'charStyle', attrs: { name: 'Mark' } }] }] }],
    };
    const zip = await JSZip.loadAsync(await (await wordBlob(doc, { paper: 'A4', landscape: false, margin: 1, styles })).arrayBuffer());
    const stylesXml = await zip.file('word/styles.xml')!.async('string');
    const body = await zip.file('word/document.xml')!.async('string');
    expect(stylesXml).toContain('w:styleId="cfCallout"');
    expect(stylesXml).toContain('w:styleId="cfMark"');
    expect(stylesXml).toContain('Georgia');
    expect(body).toContain('<w:pStyle w:val="cfCallout"/>');
    expect(body).toContain('<w:rStyle w:val="cfMark"/>');
  });
});
