import { describe, it, expect } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Field, Formula, portableContent } from '../lib/writer-fields';
import { moveSection, sortParagraphs, textTable, Typography, BlockFormat } from '../lib/writer-format';
import { CommentMark, comments } from '../lib/writer-review';
import { checkDocument } from '../lib/writer-package';
import { wordBlob } from '../lib/writer-docx';
import { readWriterFile } from '../lib/writer-import';

describe('Writer document tools', () => {
  it('keeps field values in drafts and flattens fields only for export', () => {
    const editor = new Editor({ extensions: [StarterKit, Field, Formula], content: '<p></p>' });
    editor.commands.insertContent({ type: 'formField', attrs: { label: 'Name', kind: 'Text' } });
    const input = editor.view.dom.querySelector('input')!;
    input.value = 'Jane';
    input.dispatchEvent(new Event('input'));
    const draft = editor.getJSON();
    checkDocument(draft);
    expect(portableContent(draft).content![0].content![0].text).toBe('Jane');
    expect(draft.content![0].content![0].type).toBe('formField');
    editor.commands.undo();
    editor.destroy();
  });
  it('moves a heading with its nested content', () => {
    const editor = new Editor({
      extensions: [StarterKit],
      content: '<h1>One</h1><p>A</p><h2>Sub</h2><p>Nested</p><h1>Two</h1><p>B</p>',
    });
    editor.commands.setTextSelection(1);
    expect(moveSection(editor, 1)).toBe(true);
    expect(editor.getText({ blockSeparator: '|' })).toBe('Two|B|One|A|Sub|Nested');
    expect(moveSection(editor, 1)).toBe(false);
    expect(moveSection(editor, -1)).toBe(true);
    expect(editor.getText({ blockSeparator: '|' })).toBe('One|A|Sub|Nested|Two|B');
    editor.destroy();
  });
  it('sorts selected paragraphs without stripping formatting', () => {
    const editor = new Editor({ extensions: [StarterKit], content: '<p>B</p><p><strong>A</strong></p>' });
    editor.commands.selectAll();
    expect(sortParagraphs(editor, false)).toBe(true);
    expect(editor.getHTML()).toBe('<p><strong>A</strong></p><p>B</p>');
    editor.destroy();
  });
  it('pads uneven text rows and rejects external images in protected documents', () => {
    expect(textTable('Name,Role\nAlex').content![1].content).toHaveLength(2);
    expect(() =>
      checkDocument({ type: 'doc', content: [{ type: 'image', attrs: { src: 'https://example.org' } }] }),
    ).toThrow();
  });
  it('round trips comment replies, letter spacing and paragraph formatting', async () => {
    const editor = new Editor({
      extensions: [StarterKit, BlockFormat, Typography, CommentMark],
      content: '<p>First</p>',
    });
    editor
      .chain()
      .selectAll()
      .setMark('comment', { note: 'Question', key: 'thread', replies: ['Answer'] })
      .setMark('typography', { caps: 'Small caps', tracking: 2 })
      .updateAttributes('paragraph', { blockStyle: { before: 12, after: 4, firstLine: 18 } })
      .run();
    const blob = await wordBlob(editor.getJSON(), { paper: 'A4', margin: 1, landscape: false });
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
    });
    const imported = await readWriterFile(bytes);
    editor.commands.setContent(imported!.body);
    expect([...comments(editor).values()][0].replies).toEqual(['Answer']);
    expect(editor.getJSON().content![0].attrs?.blockStyle).toMatchObject({ before: 12, after: 4, firstLine: 18 });
    expect(editor.getJSON().content![0].content![0].marks?.find((m) => m.type === 'typography')?.attrs).toMatchObject({
      caps: 'Small caps',
      tracking: 2,
    });
    editor.destroy();
  });
});

import { DocumentTabs, joinSections } from '../lib/writer-tabs';
it('isolates tab history and exports all tabs in their current order', () => {
  const editor = new Editor({ extensions: [StarterKit] });
  const tabs = new DocumentTabs();
  tabs.reset(editor);
  editor.commands.insertContent('First');
  tabs.create(editor);
  editor.commands.insertContent('Second');
  tabs.rename('Summary');
  tabs.move(-1);
  tabs.activate(editor, 1);
  expect(editor.getText()).toBe('First');
  editor.commands.undo();
  expect(editor.getText()).toBe('');
  editor.commands.redo();
  tabs.activate(editor, 0);
  expect(editor.getText()).toBe('Second');
  const snapshot = tabs.snapshot(editor);
  expect(joinSections(snapshot).content!.map((n) => n.content?.[0]?.text)).toEqual([
    'Summary',
    'Second',
    undefined,
    'Tab 1',
    'First',
  ]);
  tabs.remove(editor);
  expect(editor.getText()).toBe('First');
  expect(snapshot.items).toHaveLength(2);
  editor.destroy();
});
