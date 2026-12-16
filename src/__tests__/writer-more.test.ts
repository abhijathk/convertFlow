import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Field } from '../lib/writer-fields';
import { CharScale, ColumnBreak, Enclose, MoreEditing, Phonetic, Spike, asianStyle, clampScale, editFieldCode, encloseStyle, fieldCodeOf, fieldPositions, goToField, lockField, moveBlock, selectObject, selectSimilar, spike, spikeCut, spikeInsert, toggleUnicode, toggleUnicodeAt, unlinkField } from '../lib/writer-more';

const make = (content: string) => new Editor({ element: document.createElement('div'), extensions: [StarterKit, Field, ColumnBreak, CharScale, Enclose, Phonetic, MoreEditing], content });
const texts = (e: Editor) => e.state.doc.content.content.map((n) => n.textContent);
describe('toggle Unicode', () => {
  it('turns hex into a character and a character into hex', () => {
    expect(toggleUnicode('caf 00e9', '')).toEqual({ remove: 4, insert: 'é' });
    expect(toggleUnicode('a 2603', '')).toEqual({ remove: 4, insert: '☃' });
    expect(toggleUnicode('x U+1F600', '')).toEqual({ remove: 7, insert: '😀' });
    expect(toggleUnicode('', 'é')).toEqual({ remove: 1, insert: '00E9' });
    expect(toggleUnicode('', '😀')).toEqual({ remove: 2, insert: '1F600' });
    expect(toggleUnicode('', 'ab')).toBeNull();
    expect(toggleUnicode('hello', '')).toBeNull();
    expect(toggleUnicode('x 1', '')).toBeNull();
    expect(toggleUnicode('x 7FFFFFF', '')).toEqual({ remove: 5, insert: String.fromCodePoint(0xfffff) }); // too big for 6 digits, so 5 are used
  });
});
describe('spike', () => {
  it('collects pieces and hands them back once', () => {
    const store = new Map<string, string>(), s = new Spike({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) });
    s.add('one'); s.add('  '); s.add('two');
    expect(s.count).toBe(2);
    expect(new Spike({ getItem: (k) => store.get(k) ?? null, setItem: () => {} }).peek()).toEqual(['one', 'two']);
    expect(s.take()).toEqual(['one', 'two']);
    expect(s.count).toBe(0);
    expect(new Spike({ getItem: () => '{bad', setItem: () => {} }).count).toBe(0);
  });
});
describe('formatting helpers', () => {
  it('clamps scale and builds styles', () => {
    expect(clampScale(150)).toBe(150); expect(clampScale(5)).toBe(33); expect(clampScale(900)).toBe(200); expect(clampScale('x')).toBe(100);
    expect(encloseStyle('circle')).toContain('border-radius:50%');
    expect(encloseStyle('triangle')).toContain('data:image/svg+xml');
    expect(encloseStyle('hacked')).toBe('');
    expect(asianStyle({ strict: true, hang: true })).toBe('line-break:strict;hanging-punctuation:allow-end');
    expect(asianStyle(null)).toBe('');
  });
});
describe('editing commands in a real editor', () => {
  it('moves paragraphs and list items up and down', () => {
    const e = make('<p>One</p><p>Two</p><p>Three</p>');
    e.commands.setTextSelection(7); // inside "Two"
    expect(moveBlock(e, -1)).toBe(true);
    expect(texts(e)).toEqual(['Two', 'One', 'Three']);
    expect(e.state.selection.$from.parent.textContent).toBe('Two');
    expect(moveBlock(e, -1)).toBe(false);
    moveBlock(e, 1); moveBlock(e, 1); expect(texts(e)).toEqual(['One', 'Three', 'Two']);
    expect(moveBlock(e, 1)).toBe(false);
    const l = make('<ul><li><p>a</p></li><li><p>b</p></li><li><p>c</p></li></ul>');
    let at = 0; l.state.doc.descendants((n, pos) => { if (n.isText && n.text === 'b') at = pos + 1; }); l.commands.setTextSelection(at);
    expect(moveBlock(l, 1)).toBe(true);
    const order: string[] = []; l.state.doc.descendants((n) => { if (n.isText) order.push(n.text!); }); expect(order).toEqual(['a', 'c', 'b']);
  });
  it('toggles unicode at the cursor', () => {
    const e = make('<p>caf 00e9</p>'); e.commands.setTextSelection(e.state.doc.content.size - 1);
    expect(toggleUnicodeAt(e)).toBe(true);
    expect(e.getText()).toBe('caf é');
    expect(toggleUnicodeAt(e)).toBe(false);
    e.commands.setTextSelection({ from: 5, to: 6 }); expect(toggleUnicodeAt(e)).toBe(true); expect(e.getText()).toBe('caf 00E9');
  });
  it('cuts to the spike and inserts everything back', () => {
    spike.take();
    const e = make('<p>keep</p><p>alpha beta</p>');
    e.commands.setTextSelection({ from: 7, to: 12 }); expect(spikeCut(e)).toBe(true);
    e.commands.setTextSelection({ from: 8, to: 12 }); spikeCut(e);
    expect(spike.count).toBe(2);
    e.commands.setTextSelection(e.state.doc.content.size - 1);
    expect(spikeInsert(e)).toBe(true);
    expect(spike.count).toBe(0);
    expect(e.getText()).toContain('alpha');
    expect(spikeInsert(e)).toBe(false);
    e.commands.setTextSelection(1); expect(spikeCut(e)).toBe(false);
  });
  it('finds passages with the same formatting', () => {
    const e = make('<p>plain <strong>bold one</strong> plain <strong>bold two</strong> end</p>');
    e.commands.setTextSelection({ from: 8, to: 12 });
    const r = selectSimilar(e, 1);
    expect(r.total).toBe(2);
    expect(e.state.doc.textBetween(e.state.selection.from, e.state.selection.to)).toBe('bold two');
    expect(e.state.doc.textBetween(selectSimilar(e, 1) && e.state.selection.from, e.state.selection.to)).toBe('bold one');
    selectSimilar(e, -1); expect(e.state.doc.textBetween(e.state.selection.from, e.state.selection.to)).toBe('bold two');
    e.commands.setTextSelection(2); expect(selectSimilar(e).total).toBe(3);
  });
  it('column break is a block that round-trips through HTML', () => {
    const e = make('<p>a</p>'); e.commands.insertContent({ type: 'columnBreak' });
    expect(e.getHTML()).toContain('data-column-break');
    expect(make(e.getHTML()).state.doc.content.content.some((n) => n.type.name === 'columnBreak')).toBe(true);
  });
  it('marks survive a save and reload', () => {
    const e = make('<p>text</p>'); e.commands.selectAll();
    e.chain().setMark('charScale', { pct: 150 }).setMark('enclose', { shape: 'diamond' }).setMark('phonetic', { text: 'tekst' }).run();
    const html = e.getHTML();
    expect(html).toContain('data-scale="150"'); expect(html).toContain('data-enclose="diamond"'); expect(html).toContain('data-ph="tekst"');
    const back = make(html); const marks = back.state.doc.firstChild!.firstChild!.marks.map((m) => [m.type.name, JSON.stringify(m.attrs)]);
    expect(marks).toEqual(expect.arrayContaining([['charScale', '{"pct":150}'], ['enclose', '{"shape":"diamond"}'], ['phonetic', '{"text":"tekst"}']]));
  });
  it('paragraph Asian typography attribute renders and parses', () => {
    const e = make('<p>x</p>'); e.commands.updateAttributes('paragraph', { asian: { strict: true, hang: true } });
    expect(e.getHTML()).toContain('line-break: strict'); expect(make(e.getHTML()).state.doc.firstChild!.attrs.asian).toEqual({ strict: true, hang: true });
  });
  it('field commands navigate, lock, edit and unlink', () => {
    const e = make('<p>a</p>');
    for (const [kind, label, value] of [['Text', 'Name', 'Ann'], ['Checkbox', 'Agree', 'yes']]) e.commands.insertContent({ type: 'formField', attrs: { kind, label, value } });
    expect(fieldPositions(e)).toHaveLength(2);
    expect(goToField(e, 1)).toBe(2);
    const first = e.state.selection.from; goToField(e, 1); const second = e.state.selection.from; expect(second).toBeGreaterThan(first);
    goToField(e, 1); expect(e.state.selection.from).toBe(first); // wraps round
    goToField(e, -1); expect(e.state.selection.from).toBe(second);
    expect(fieldCodeOf(e)).toMatchObject({ label: 'Field label', value: 'Agree' });
    const where = fieldCodeOf(e)!.pos;
    expect(lockField(e, true)).toBe(1);
    expect(editFieldCode(e, 'Changed')).toBe(false); expect(unlinkField(e)).toBe(false);
    expect(lockField(e, false)).toBe(1);
    e.commands.setTextSelection(1); // the dialog may have moved the selection away
    expect(editFieldCode(e, 'Changed', where)).toBe(true);
    expect(editFieldCode(e, 'x', 9999)).toBe(false);
    expect(fieldCodeOf(e)!.value).toBe('Changed');
    expect(unlinkField(e)).toBe(true);
    expect(fieldPositions(e)).toHaveLength(1);
    expect(e.getText()).toContain('☑');
    expect(lockField(e, true)).toBe(1);
  });
  it('selects the next object', () => {
    const e = make('<p>x</p>'); expect(selectObject(e)).toBe(0);
  });
});
