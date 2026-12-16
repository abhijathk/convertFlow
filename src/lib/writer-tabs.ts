import type { Editor, JSONContent } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';

export type Sheet = { name: string; body: JSONContent; header?: string; footer?: string; headerLinked?: boolean; footerLinked?: boolean };
export type Sections = { current: number; items: Sheet[] };

export function joinSections(sections: Sections): JSONContent {
  if (sections.items.length === 1) return sections.items[0].body;
  return {
    type: 'doc',
    content: sections.items.flatMap(({ name, body }, index) => [
      ...(index ? [{ type: 'pageBreak' }] : []),
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: name }] },
      ...(body.content || []),
    ]),
  };
}

export class DocumentTabs {
  private items: Sheet[] = [];
  private current = 0;
  private history = new Map<Sheet, EditorState>();
  reset(editor: Editor, sections?: Sections) {
    this.history.clear();
    this.items = sections?.items.length
      ? sections.items.map((item) => ({ ...item }))
      : [{ name: 'Tab 1', body: editor.getJSON() }];
    this.current = sections?.current ?? 0;
  }
  get names() {
    return this.items.map((s) => s.name);
  }
  /** The sheets themselves, for reading and editing their header and footer settings. */
  get all(): Sheet[] {
    return this.items;
  }
  get index() {
    return this.current;
  }
  snapshot(editor: Editor): Sections {
    this.items[this.current].body = editor.getJSON();
    return { current: this.current, items: this.items.map((item) => ({ ...item })) };
  }
  private load(editor: Editor, index: number) {
    const next = this.items[index];
    const state =
      this.history.get(next) ??
      EditorState.create({ doc: editor.schema.nodeFromJSON(next.body), plugins: editor.state.plugins });
    this.current = index;
    editor.view.updateState(state);
    editor.commands.focus();
  }
  activate(editor: Editor, index: number) {
    if (!this.items[index] || index === this.current) return;
    this.snapshot(editor);
    this.history.set(this.items[this.current], editor.state);
    this.load(editor, index);
  }
  create(editor: Editor, duplicate = false) {
    const body = duplicate ? editor.getJSON() : { type: 'doc', content: [{ type: 'paragraph' }] };
    const name = duplicate ? this.items[this.current].name + ' copy' : 'Tab ' + (this.items.length + 1);
    this.items.splice(this.current + 1, 0, { name, body });
    this.activate(editor, this.current + 1);
  }
  rename(name: string) {
    if (name.trim()) this.items[this.current].name = name.trim().slice(0, 80);
  }
  move(delta: number) {
    const index = this.current + delta;
    if (!this.items[index]) return;
    this.items.splice(index, 0, this.items.splice(this.current, 1)[0]);
    this.current = index;
  }
  remove(editor: Editor) {
    if (this.items.length === 1) return;
    this.history.delete(this.items[this.current]);
    this.items.splice(this.current, 1);
    this.load(editor, Math.min(this.current, this.items.length - 1));
  }
}
