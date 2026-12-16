import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { OutlineView, currentHeading, hiddenBlocks, setCollapsed, setFirstLineOnly, setShowLevel, showLevel } from '../lib/writer-outline';

const B = (heading: number, collapsed = false) => ({ heading, collapsed });
describe('hiddenBlocks', () => {
  const doc = [B(1), B(0), B(2), B(0), B(1), B(0)];
  it('shows everything by default', () => expect([...hiddenBlocks(doc, 0)]).toEqual([]));
  it('a collapsed heading hides what is under it, up to the next heading of the same rank', () => {
    expect([...hiddenBlocks([B(1, true), B(0), B(2), B(0), B(1), B(0)], 0)]).toEqual([1, 2, 3]);
  });
  it('a collapsed sub-heading hides only its own text', () => {
    expect([...hiddenBlocks([B(1), B(0), B(2, true), B(0), B(1), B(0)], 0)]).toEqual([3]);
  });
  it('show level hides body text and deeper headings', () => {
    expect([...hiddenBlocks(doc, 1)].sort()).toEqual([1, 2, 3, 5]);
    expect([...hiddenBlocks(doc, 2)].sort()).toEqual([1, 3, 5]);
  });
  it('text before any heading is not hidden by a later collapse', () => {
    expect([...hiddenBlocks([B(0), B(1, true), B(0)], 0)]).toEqual([2]);
  });
});

describe('in the editor', () => {
  const make = () => new Editor({ extensions: [StarterKit, OutlineView], content: '<h1>One</h1><p>a</p><h2>Two</h2><p>b</p><h1>Three</h1><p>c</p>' });
  const hiddenText = (e: Editor) => [...e.view.dom.querySelectorAll('.outline-hidden')].map((n) => n.textContent);
  it('collapse and expand the heading at the cursor', () => {
    const e = make();
    e.commands.setTextSelection(2);
    expect(currentHeading(e)?.node.textContent).toBe('One');
    expect(setCollapsed(e, true)).toBe(1);
    expect(hiddenText(e)).toEqual(['a', 'Two', 'b']);
    expect(e.getHTML()).toContain('data-collapsed="true"');
    expect(setCollapsed(e, false)).toBe(1);
    expect(hiddenText(e)).toEqual([]);
    e.destroy();
  });
  it('collapse all, then expand all', () => {
    const e = make();
    expect(setCollapsed(e, true, true)).toBe(3);
    expect(hiddenText(e)).toEqual(['a', 'Two', 'b', 'c']);
    expect(setCollapsed(e, false, true)).toBe(3);
    e.destroy();
  });
  it('show level 1 leaves only the top headings, level 0 restores', () => {
    const e = make();
    setShowLevel(e, 1);
    expect(showLevel(e)).toBe(1);
    expect(hiddenText(e)).toEqual(['a', 'Two', 'b', 'c']);
    setShowLevel(e, 0);
    expect(hiddenText(e)).toEqual([]);
    e.destroy();
  });
  it('keeps hiding correctly as the document changes', () => {
    const e = make();
    setShowLevel(e, 1);
    e.commands.insertContentAt(e.state.doc.content.size, '<p>new</p>');
    expect(hiddenText(e)).toContain('new');
    e.destroy();
  });
  it('first-line-only is a view flag', () => {
    const a = document.createElement('div');
    setFirstLineOnly(a, true);
    expect(a.dataset.firstLine).toBe('true');
    setFirstLineOnly(a, false);
    expect(a.dataset.firstLine).toBe('');
  });
});
