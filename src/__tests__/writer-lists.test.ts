import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { ListFormat, applyScheme, bulletCss, changeListLevel, cleanBullet, listLevel, restartNumbering, setBullet, setNumberFormat, setNumberingValue } from '../lib/writer-lists';

const make = (html: string) => new Editor({ extensions: [StarterKit, ListFormat], content: html });
const first = (e: Editor, text: string) => {
  let at = 0;
  e.state.doc.descendants((n, pos) => {
    if (n.isText && n.text!.includes(text) && !at) at = pos + 1;
  });
  e.commands.setTextSelection(at);
};

describe('bullets and formats', () => {
  it('only allow safe single-character bullets', () => {
    expect(cleanBullet('★')).toBe('★');
    expect(cleanBullet('"; x')).toBe('');
    expect(cleanBullet('')).toBe('');
    expect(bulletCss('★')).toBe('"★  "');
    expect(bulletCss('\\')).toBe('disc');
  });
  it('change an ordered list to letters and set a custom bullet', () => {
    const e = make('<ol><li><p>One</p></li><li><p>Two</p></li></ol><ul><li><p>Dot</p></li></ul>');
    first(e, 'One');
    expect(setNumberFormat(e, 'upper-roman')).toBe(true);
    expect(e.getHTML()).toContain('data-format="upper-roman"');
    expect(e.getHTML()).toMatch(/list-style-type:\s*upper-roman/);
    first(e, 'Dot');
    expect(setBullet(e, '★')).toBe(true);
    expect(e.getHTML()).toContain('data-marker="★"');
    e.destroy();
  });
  it('turn a bullet list into a numbered one when a number format is chosen', () => {
    const e = make('<ul><li><p>Dot</p></li></ul>');
    first(e, 'Dot');
    setNumberFormat(e, 'lower-alpha');
    expect(e.getHTML()).toContain('<ol');
    expect(e.getHTML()).toContain('data-format="lower-alpha"');
    e.destroy();
  });
});

describe('numbering values', () => {
  it('set the start and restart it', () => {
    const e = make('<ol start="7"><li><p>Seven</p></li><li><p>Eight</p></li></ol>');
    first(e, 'Eight');
    expect(setNumberingValue(e, 20)).toBe(true);
    expect(e.getHTML()).toContain('start="20"');
    expect(setNumberingValue(e, 0)).toBe(false);
    expect(restartNumbering(e)).toBe(true);
    expect(e.getHTML()).not.toContain('start="20"');
    e.destroy();
  });
  it('refuse when the cursor is not in a numbered list', () => {
    const e = make('<p>Plain</p>');
    first(e, 'Plain');
    expect(restartNumbering(e)).toBe(false);
    e.destroy();
  });
});

describe('levels and schemes', () => {
  it('move an item between levels', () => {
    const e = make('<ol><li><p>A</p></li><li><p>B</p></li></ol>');
    first(e, 'B');
    expect(listLevel(e)).toBe(1);
    expect(changeListLevel(e, 3)).toBe(false); // cannot nest two deep under a single parent item
    expect(changeListLevel(e, 2)).toBe(true);
    expect(listLevel(e)).toBe(2);
    expect(changeListLevel(e, 1)).toBe(true);
    expect(listLevel(e)).toBe(1);
    e.destroy();
  });
  it('apply a multilevel scheme to the outermost list', () => {
    const e = make('<ol><li><p>A</p><ol><li><p>Inner</p></li></ol></li></ol>');
    first(e, 'Inner');
    expect(applyScheme(e, 'legal')).toBe(true);
    const html = e.getHTML();
    expect(html.match(/data-scheme="legal"/g)).toHaveLength(1);
    expect(applyScheme(e, 'nonsense')).toBe(false);
    e.destroy();
  });
});
