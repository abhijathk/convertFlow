import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { it, expect } from 'vitest';
import {
  NoteReference,
  Reference,
  ReferenceList,
  documentNotes,
  referenceRows,
  refreshLists,
  insertList,
} from '../lib/writer-references';
import { readWriterFile } from '../lib/writer-import';
import { wordBlob } from '../lib/writer-docx';
const settings = { sources: [{ title: 'History', author: 'Lee', year: '2020' }], citationStyle: 'Numbered' };
it('updates contents and bibliography after heading and source changes without copying surrounding body text', () => {
  const e = new Editor({ extensions: [StarterKit, Reference, ReferenceList], content: '<h1>Start</h1><p>Text</p>' });
  try {
    e.commands.setTextSelection(e.state.doc.content.size - 1);
    insertList(e, 'Contents', settings);
    e.commands.setTextSelection(e.state.doc.content.size - 1);
    insertList(e, 'Bibliography', settings);
    e.commands.insertContentAt(1, 'New ');
    expect(refreshLists(e, { ...settings, sources: [{ ...settings.sources[0], year: '2026' }] })).toBe(2);
    expect(e.getText().match(/New Start/g)).toHaveLength(2);
    expect(e.getText()).toContain('2026');
    expect(referenceRows(e, 'Contents', settings)).toHaveLength(1);
    expect(refreshLists(e, settings, 'Contents', true)).toBe(1);
    expect(e.getText().match(/New Start/g)).toHaveLength(1);
    expect(e.getText()).toContain('Text');
  } finally {
    e.destroy();
  }
});
it('round trips native Word footnotes and endnotes with independent numbering', async () => {
  const e = new Editor({ extensions: [StarterKit, NoteReference], content: '<p>Notes</p>' });
  try {
    for (const kind of ['footnote', 'endnote', 'footnote'])
      e.commands.insertContent({ type: 'noteReference', attrs: { kind, note: kind + ' text' } });
    expect(documentNotes(e).map((n) => n.number)).toEqual([1, 1, 2]);
    const blob = await wordBlob(e.getJSON(), { paper: 'A4', landscape: false, margin: 1 });
    const data = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
    });
    const copy = await readWriterFile(data);
    const content = copy!.body.content[0].content!;
    expect(content.filter((n) => n.type === 'noteReference').map((n) => n.attrs?.note)).toEqual([
      'footnote text',
      'endnote text',
      'footnote text',
    ]);
  } finally {
    e.destroy();
  }
});

it('refreshes marked entries, captions and citations without treating ordinary text as fields', () => {
  const e = new Editor({ extensions: [StarterKit, Reference, ReferenceList], content: '<p>[1] real</p>' });
  try {
    const markup = (kind: string, text: string, source: number | null = null) => ({
      type: 'paragraph',
      content: [{ type: 'text', text, marks: [{ type: 'reference', attrs: { kind, source } }] }],
    });
    e.commands.insertContentAt(e.state.doc.content.size, [
      markup('Figures', 'Table A'),
      markup('Authorities', 'Example case'),
      markup('Index', 'Z'),
      markup('Index', 'A'),
      markup('Citation', '[1]', 0),
    ]);
    expect(referenceRows(e, 'Index', settings).map((row) => row.content![0].text)).toEqual(['A', 'Z']);
    expect(referenceRows(e, 'Figures', settings)[0].content![0].text).toBe('Table A');
    expect(referenceRows(e, 'Authorities', settings)[0].content![0].text).toBe('Example case');
    refreshLists(e, { ...settings, citationStyle: 'Author and year' });
    expect(e.getText()).toContain('[1] real');
    expect(e.getText()).toContain('(Lee, 2020)');
  } finally {
    e.destroy();
  }
});
