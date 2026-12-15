import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import JSZip from 'jszip';
import { checkDocument } from '../lib/writer-package';
import { wordBlob } from '../lib/writer-docx';
import { htmlToMarkdown, markdownToHtml } from '../lib/toolkit/text-core';

const make = (content: string) => new Editor({ extensions: [StarterKit, TaskList, TaskItem.configure({ nested: true })], content });

describe('checklists', () => {
  it('turn paragraphs into tick-box items, toggle off again, and pass the document check', () => {
    const e = make('<p>Buy milk</p><p>Call Sam</p>');
    e.commands.selectAll();
    e.commands.toggleTaskList();
    expect(e.getJSON().content![0].type).toBe('taskList');
    expect(e.getJSON().content![0].content).toHaveLength(2);
    checkDocument(e.getJSON());
    e.commands.setTextSelection(3);
    e.commands.toggleTaskList();
    expect(e.getJSON().content!.some((n) => n.type === 'paragraph')).toBe(true);
    e.destroy();
  });
  it('read their ticked state from saved HTML', () => {
    const e = make('<p></p>');
    e.commands.setContent('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Done</p></li><li data-type="taskItem" data-checked="false"><p>To do</p></li></ul>');
    const items = e.getJSON().content![0].content!;
    expect(items.map((i) => (i as { attrs?: { checked?: boolean } }).attrs?.checked)).toEqual([true, false]);
    e.destroy();
  });
  it('export to Word as ticked and empty boxes', async () => {
    const e = make('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Done</p></li><li data-type="taskItem" data-checked="false"><p>To do</p></li></ul>');
    const blob = await wordBlob(e.getJSON(), { paper: 'A4', landscape: false, margin: 1 });
    const xml = await (await JSZip.loadAsync(await blob.arrayBuffer())).file('word/document.xml')!.async('string');
    expect(xml).toContain('☑ ');
    expect(xml).toContain('☐ ');
    expect(xml.indexOf('Done')).toBeLessThan(xml.indexOf('To do'));
    e.destroy();
  });
});

describe('Markdown copy and paste helpers', () => {
  it('round trip headings, bold and lists', () => {
    const html = markdownToHtml('# Plan\n\n- **one**\n- two');
    expect(html).toContain('<h1>');
    expect(html).toContain('<strong>one</strong>');
    const md = htmlToMarkdown(html);
    expect(md).toContain('# Plan');
    expect(md).toContain('**one**');
  });
});
