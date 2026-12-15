import { afterEach, beforeEach, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { CommentMark, comments, matches } from '../lib/writer-review';

let editor: Editor;
beforeEach(() => {
  editor = new Editor({
    extensions: [StarterKit, CommentMark],
    content: '<p>Ab<strong>c.</strong> abc.</p><p>abc<br>.</p>',
  });
});
afterEach(() => editor.destroy());

it('finds literal text across styles and respects case and breaks', () => {
  expect(matches(editor, 'abc.', false)).toEqual([
    { from: 1, to: 5 },
    { from: 6, to: 10 },
  ]);
  expect(matches(editor, 'abc.', true)).toEqual([{ from: 6, to: 10 }]);
  expect(matches(editor, '.', true)).toHaveLength(3);
  expect(matches(editor, '', true)).toEqual([]);
});

it('retains a single local comment across formatting changes and draft reload', () => {
  editor.chain().setTextSelection({ from: 1, to: 5 }).setMark('comment', { key: 'a', note: 'Review' }).run();
  expect(comments(editor).get('a')?.text).toBe('Abc.');
  editor.commands.unsetAllMarks();
  editor.commands.setContent(editor.getJSON());
  expect(comments(editor).get('a')).toEqual({ from: 1, to: 5, note: 'Review', text: 'Abc.' });
});

import { Revision, tracking, decide, edits } from '../lib/writer-marks';
import { parseRows, mergeDocument } from '../lib/writer-extras';
import { wordBlob } from '../lib/writer-docx';
import { readWriterFile } from '../lib/writer-import';

it('can reject a tracked replacement or accept and undo it', () => {
  editor.destroy();
  editor = new Editor({ extensions: [StarterKit, Revision, tracking(() => true)], content: '<p>Before</p>' });
  editor.commands.insertContentAt({ from: 1, to: 7 }, 'After');
  expect(edits(editor).size).toBe(1);
  decide(editor, false, true);
  expect(editor.getText()).toBe('Before');
  editor.commands.insertContentAt({ from: 1, to: 7 }, 'After');
  decide(editor, true, true);
  expect(editor.getText()).toBe('After');
  expect(edits(editor).size).toBe(0);
});

it('accepts deletion of tracked insertions without creating a second change', () => {
  editor.destroy();
  editor = new Editor({ extensions: [StarterKit, Revision, tracking(() => true)], content: '<p>Title</p>' });
  editor.commands.insertContentAt(6, '!');
  editor.commands.deleteRange({ from: 6, to: 7 });
  expect(editor.getText()).toBe('Title');
  expect(edits(editor).size).toBe(0);
});

it('merges quoted CSV without changing the template', () => {
  const rows = parseRows('Name,City\n"Smith, Jane",London\nSam,Paris');
  expect(rows).toHaveLength(2);
  const template = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Dear «Name»' }] }] };
  const merged = mergeDocument(template, rows);
  expect(merged.content?.[0].content?.[0].text).toBe('Dear Smith, Jane');
  expect(merged.content?.[1].type).toBe('pageBreak');
  expect(template.content[0].content[0].text).toBe('Dear «Name»');
  expect(parseRows('Name,City\nJane')).toEqual([]);
});

it('round trips Word comments, insertions, deletions, columns and page settings', async () => {
  const body = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        attrs: { indent: 2, rightIndent: 1, blockStyle: { firstLine: -18, before: 0, after: 8 } },
        content: [
          { type: 'text', text: 'old', marks: [{ type: 'revision', attrs: { kind: 'delete' } }] },
          {
            type: 'text',
            text: 'new',
            marks: [
              { type: 'revision', attrs: { kind: 'insert' } },
              { type: 'comment', attrs: { key: 'a', note: 'Check' } },
            ],
          },
        ],
      },
    ],
  };
  const page = {
    paper: 'Letter',
    landscape: true,
    margin: 0.75,
    bottomMargin: 1.5,
    leftMargin: 1.25,
    rightMargin: 0.5,
    columns: 3,
    startNumber: 8,
    differentFirst: true,
    differentEven: true,
    evenHeader: 'Left header',
    evenFooter: 'Left footer',
    firstHeader: 'Front',
    firstFooter: 'Intro',
    pageBorder: true,
    header: 'Team',
    footer: 'Footer',
    numbered: true,
  };
  const file = await wordBlob(body, page);
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
  const copy = await readWriterFile(buffer);
  expect(copy?.layout).toMatchObject(page);
  expect(copy?.body.content[0].attrs).toMatchObject({ indent: 2, rightIndent: 1, blockStyle: { firstLine: -18 } });
  const content = copy?.body.content[0].content;
  expect(content?.map((n) => n.text)).toEqual(['old', 'new']);
  expect(content?.map((n) => n.marks?.find((m) => m.type === 'revision')?.attrs?.kind)).toEqual(['delete', 'insert']);
  expect(content?.[1].marks?.find((m) => m.type === 'comment')?.attrs?.note).toBe('Check');
});

it('reviews paragraph breaks without discarding neighboring text', () => {
  editor.destroy();
  editor = new Editor({ extensions: [StarterKit, Revision, tracking(() => true)], content: '<p>OneTwo</p>' });
  editor.commands.setTextSelection(4);
  editor.commands.splitBlock();
  expect(edits(editor).size).toBe(1);
  decide(editor, false, true);
  expect(editor.getHTML()).toBe('<p>OneTwo</p>');
  editor.commands.setTextSelection(4);
  editor.commands.splitBlock();
  decide(editor, true, true);
  expect(editor.getHTML()).toBe('<p>One</p><p>Two</p>');
  editor.commands.setTextSelection(6);
  editor.commands.joinBackward();
  expect(edits(editor).size).toBe(1);
  decide(editor, false, true);
  expect(editor.getHTML()).toBe('<p>One</p><p>Two</p>');
  editor.commands.setTextSelection(6);
  editor.commands.joinBackward();
  decide(editor, true, true);
  expect(editor.getHTML()).toBe('<p>OneTwo</p>');
});

import { setIndent } from '../lib/writer-ruler';
import { ParagraphLayout } from '../lib/writer-marks';
import { BlockFormat } from '../lib/writer-format';
it('applies ruler indents across selected paragraphs while preserving spacing', () => {
  editor.destroy();
  editor = new Editor({
    extensions: [StarterKit, ParagraphLayout, BlockFormat],
    content: '<p>One</p><h2>Two</h2><p>Three</p>',
  });
  editor.commands.updateAttributes('paragraph', { blockStyle: { before: 14, after: 7 } });
  editor.commands.setTextSelection({ from: 1, to: 8 });
  setIndent(editor, 'start', 48);
  setIndent(editor, 'first', -24);
  setIndent(editor, 'end', 24);
  const blocks = editor.getJSON().content!;
  expect(blocks[0].attrs?.blockStyle).toMatchObject({ before: 14, after: 7, firstLine: -18 });
  expect(blocks[1].attrs).toMatchObject({ indent: 2, rightIndent: 1, blockStyle: { firstLine: -18 } });
  expect(blocks[2].attrs?.indent).toBe(0);
});

import { applyFormat, readFormat, mergeClipboardHTML, textStatistics } from '../lib/writer-editing';

it('matches whole words across formatting without matching fragments in accented words', () => {
  editor.commands.setContent('<p>écat cat_2 c<strong>at</strong> Cat caté scatter</p>');
  expect(matches(editor, 'cat', false, true)).toHaveLength(2);
  expect(matches(editor, 'cat', true, true)).toHaveLength(1);
});

it('transfers emphasis from the first selected character and preserves target comments', () => {
  editor.commands.setContent('<p><strong>A</strong>B</p>');
  editor.commands.setTextSelection({ from: 1, to: 2 });
  const format = readFormat(editor);
  editor.chain().setTextSelection({ from: 2, to: 3 }).setMark('comment', { key: 'b', note: 'Keep' }).setItalic().run();
  applyFormat(editor, format);
  expect(editor.isActive('bold')).toBe(true);
  expect(editor.isActive('italic')).toBe(false);
  expect(comments(editor).get('b')?.note).toBe('Keep');
  applyFormat(editor, []);
  expect(editor.isActive('bold')).toBe(false);
});

it('removes clipboard fonts but retains semantic emphasis and paragraph structure', () => {
  expect(mergeClipboardHTML('<p class="a"><span style="color:red"><strong>A</strong></span></p>')).toBe(
    '<p><strong>A</strong></p>',
  );
});

it('counts code points and nonempty paragraphs separately', () => {
  expect(textStatistics('One  two\n\n🌳')).toEqual([3, 11, 7, 2]);
});

import { mergeProblems } from '../lib/writer-extras';
import { TableKit } from '@tiptap/extension-table';
import { selectTablePart } from '../lib/writer-editing';
import { CellSelection } from '@tiptap/pm/tables';

it('validates missing merge columns and blank values against the chosen records', () => {
  const rows = [{ Name: 'A' }, { Name: '' }];
  expect(mergeProblems('«Name» «Postal» «Name»', rows)).toEqual([
    'Name is empty in records 2',
    'Missing column: Postal',
  ]);
  expect(mergeProblems('«Name»', rows.slice(0, 1))).toEqual([]);
});

it('selects a row, column or individual cell from inside a table', () => {
  const table = new Editor({ extensions: [StarterKit, TableKit] });
  try {
    table.commands.insertTable({ rows: 3, cols: 2 });
    for (const [part, count] of [
      ['row', 2],
      ['column', 3],
      ['cell', 1],
    ] as const) {
      expect(selectTablePart(table, part)).toBe(true);
      expect((table.state.selection as CellSelection).ranges).toHaveLength(count);
    }
  } finally {
    table.destroy();
  }
});

import { accessibilityIssues } from '../lib/writer-review';
it('locates blank and skipped headings and generic links without editing the document', () => {
  editor.commands.setContent(
    '<h1>Title</h1><h3>Results</h3><p><a href="https://example.org">Click here</a></p><h2></h2>',
  );
  const problems = accessibilityIssues(editor);
  expect(problems).toHaveLength(3);
  expect(problems.map((p) => editor.state.doc.textBetween(p.from, p.to))).toEqual(['Results', 'Click here', '']);
});
