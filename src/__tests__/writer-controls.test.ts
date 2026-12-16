import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Picture } from '../lib/writer-graphics';
import { ContentControl, addRepeat, controlJson, findControl, removeRepeat, setControlProps, CONTROL_KINDS } from '../lib/writer-controls';

const make = (content: unknown) => new Editor({ extensions: [StarterKit, Picture.configure({ allowBase64: true }), ContentControl], content: content as never });
const at = (e: Editor, text: string) => {
  let hit = -1;
  e.state.doc.descendants((n, pos) => { if (hit < 0 && n.isText && n.text === text) hit = pos + 1; return hit < 0; });
  e.commands.setTextSelection(hit);
};

describe('content controls', () => {
  it('every kind builds valid content', () => {
    for (const k of CONTROL_KINDS) {
      const e = make({ type: 'doc', content: [controlJson(k), { type: 'paragraph' }] });
      expect(e.getJSON().content![0]).toMatchObject({ type: 'contentControl', attrs: { kind: k } });
      e.destroy();
    }
  });
  it('a picture control holds a placeholder picture', () => {
    const e = make({ type: 'doc', content: [controlJson('picture')] });
    expect(JSON.stringify(e.getJSON())).toContain('Picture placeholder');
    e.destroy();
  });
  it('keep title, tag, lock and kind through HTML, and clean forged values', () => {
    const e = make('<div data-cc data-kind="repeating" data-title="Line items" data-tag="a&quot;b" data-locked="true"><p>x</p></div><div data-cc data-kind="evil"><p>y</p></div>');
    const [a, b] = e.getJSON().content!;
    expect(a.attrs).toMatchObject({ kind: 'repeating', title: 'Line items', tag: 'ab', locked: true });
    expect(b.attrs!.kind).toBe('rich');
    expect(make(e.getHTML()).getJSON().content![0].attrs).toMatchObject({ kind: 'repeating', locked: true });
    e.destroy();
  });
  it('finds the control around the cursor', () => {
    const e = make({ type: 'doc', content: [controlJson('rich', 'Intro', [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }]), { type: 'paragraph', content: [{ type: 'text', text: 'outside' }] }] });
    at(e, 'hello');
    expect(findControl(e)?.node.attrs.title).toBe('Intro');
    expect(findControl(e, 'repeating')).toBeNull();
    at(e, 'outside');
    expect(findControl(e)).toBeNull();
    e.destroy();
  });
  it('repeats and removes items, but keeps at least one', () => {
    const e = make({ type: 'doc', content: [controlJson('repeating', 'Rows', [{ type: 'paragraph', content: [{ type: 'text', text: 'row' }] }])] });
    at(e, 'row');
    expect(removeRepeat(e)).toMatch(/at least one/);
    expect(addRepeat(e)).toBeNull();
    expect(addRepeat(e)).toBeNull();
    const controls = () => e.getJSON().content!.filter((n) => n.type === 'contentControl').length;
    expect(controls()).toBe(3);
    at(e, 'row');
    expect(removeRepeat(e)).toBeNull();
    expect(controls()).toBe(2);
    e.destroy();
  });
  it('refuses outside a repeating section and when locked', () => {
    const e = make('<p>plain</p>');
    expect(addRepeat(e)).toMatch(/inside a repeating section/);
    expect(setControlProps(e, { title: 'x' })).toMatch(/inside a content control/);
    e.destroy();
    const l = make({ type: 'doc', content: [controlJson('repeating', 'R', [{ type: 'paragraph', content: [{ type: 'text', text: 'row' }] }])] });
    at(l, 'row');
    expect(setControlProps(l, { locked: true, title: 'New <b>' })).toBeNull();
    expect(findControl(l)?.node.attrs).toMatchObject({ locked: true, title: 'New b' });
    expect(addRepeat(l)).toMatch(/locked/);
    l.destroy();
  });
});
