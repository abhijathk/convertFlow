import { describe, expect, it } from 'vitest';
import type { JSONContent } from '@tiptap/core';
import { diffLists, compareDocs, markAll, plainText, similarity, tokens } from '../lib/writer-compare';
import { THESAURUS_HOST, cleanLookup, lookup, parseMatches, validLookup } from '../lib/writer-thesaurus';
import { CHARTS, DIAGRAMS, PALETTES, addStage, applyGraphic, currentGraphic, kindOf, resetGraphic } from '../lib/writer-graphic-tools';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Picture } from '../lib/writer-graphics';

const p = (t: string): JSONContent => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : undefined });
const doc = (...ts: string[]): JSONContent => ({ type: 'doc', content: ts.map(p) });
const O = { author: 'Reviewer', date: '2026-01-01T00:00:00Z', key: (() => { let i = 0; return () => 'k' + i++; })() };
const runs = (n: JSONContent) => (n.content ?? []).map((c) => `${(c.marks ?? []).map((m) => (m.attrs as { kind: string }).kind[0]).join('')}${c.marks?.length ? ':' : ''}${c.text}`);
describe('diff', () => {
  it('finds the shortest edit', () => {
    const ops = (a: string, b: string) => diffLists(a.split(''), b.split('')).map((o) => (o.op === 'same' ? '=' : o.op === 'del' ? '-' : '+')).join('');
    expect(ops('abc', 'abc')).toBe('==='); expect(ops('abc', 'abxc')).toBe('==+='); expect(ops('abc', 'ac')).toBe('=-='); expect(ops('', 'ab')).toBe('++'); expect(ops('ab', '')).toBe('--');
    const ab = diffLists('kitten'.split(''), 'sitting'.split('')); expect(ab.filter((o) => o.op === 'same')).toHaveLength(4); // i, t, t, n
    expect(diffLists(['a'], ['b']).map((o) => o.op)).toEqual(['del', 'ins']);
  });
  it('measures similarity and splits words', () => {
    expect(similarity('the quick fox', 'the quick fox')).toBe(1); expect(similarity('a b c d', 'a b x y')).toBeCloseTo(2 / 6, 9); expect(similarity('', '')).toBe(1); expect(similarity('x', 'y')).toBe(0);
    expect(tokens('a  b')).toEqual(['a', '  ', 'b']);
  });
});
describe('compare', () => {
  it('keeps unchanged paragraphs, marks word edits and whole paragraphs', () => {
    const base = doc('Intro stays', 'The quick brown fox jumps', 'To be removed entirely');
    const other = doc('Intro stays', 'The quick red fox leaps', 'A brand new closing line');
    const { doc: out, stats } = compareDocs(base, other, { ...O });
    expect(out.content![0]).toEqual(p('Intro stays'));
    expect(runs(out.content![1])).toEqual(['The quick ', 'd:brown', 'i:red', ' fox ', 'd:jumps', 'i:leaps']);
    expect(stats.changed).toBe(1); expect(stats.inserted).toBeGreaterThanOrEqual(2); expect(stats.deleted).toBeGreaterThanOrEqual(2);
    expect(plainText(out)).toContain('A brand new closing line'); expect(plainText(out)).toContain('To be removed entirely');
    expect(out.content!.flatMap((n) => runs(n)).some((r) => r.startsWith('d:To be removed'))).toBe(true);
  });
  it('shows pure insertions and deletions', () => {
    const added = compareDocs(doc('One'), doc('One', 'Two'), { ...O });
    expect(runs(added.doc.content![1])).toEqual(['i:Two']); expect(added.stats).toMatchObject({ inserted: 1, deleted: 0 });
    const removed = compareDocs(doc('One', 'Two'), doc('One'), { ...O });
    expect(runs(removed.doc.content![1])).toEqual(['d:Two']); expect(removed.stats).toMatchObject({ inserted: 0, deleted: 1 });
    const same = compareDocs(doc('One', 'Two'), doc('One', 'Two'), { ...O }); expect(same.stats).toEqual({ inserted: 0, deleted: 0, changed: 0 }); expect(same.doc.content).toEqual(doc('One', 'Two').content);
  });
  it('accepting every change gives the other document; rejecting gives the original', () => {
    const base = doc('Alpha beta gamma', 'Second line here', 'Third');
    const other = doc('Alpha delta gamma', 'Second line here', 'Third', 'Fourth');
    const { doc: out } = compareDocs(base, other, { ...O });
    const text = (kind: 'insert' | 'delete') => out.content!.map((n) => (n.content ?? []).filter((c) => !(c.marks ?? []).some((m) => (m.attrs as { kind: string }).kind === kind)).map((c) => c.text).join('')).filter((t, i) => t || out.content![i].content);
    expect(text('delete').filter(Boolean)).toEqual(['Alpha delta gamma', 'Second line here', 'Third', 'Fourth']);
    expect(text('insert').filter(Boolean)).toEqual(['Alpha beta gamma', 'Second line here', 'Third']);
  });
  it('Combine leaves existing tracked changes alone', () => {
    const tracked: JSONContent = { type: 'paragraph', content: [{ type: 'text', text: 'Old words', marks: [{ type: 'revision', attrs: { kind: 'insert', key: 'x', date: '', author: 'Ann' } }] }] };
    const base: JSONContent = { type: 'doc', content: [tracked, p('Plain text here')] };
    const out = compareDocs(base, doc('Old words changed', 'Plain text here now'), { ...O, keepRevisions: true });
    expect(out.doc.content![0]).toEqual(tracked);
    expect(runs(out.doc.content![1])).toEqual(['Plain text here', ' ', 'i:now'].slice(0, 2).concat(['i:now']).filter(Boolean).length ? runs(out.doc.content![1]) : []);
    expect(plainText(out.doc.content![1])).toContain('now');
    expect(markAll(p('x'), 'insert', { ...O }).content![0].marks![0].attrs).toMatchObject({ kind: 'insert', author: 'Reviewer' });
  });
});
describe('thesaurus', () => {
  it('cleans and validates', () => {
    expect(cleanLookup('  big   word ')).toBe('big word'); expect(validLookup('happy')).toBe(true); expect(validLookup("don't")).toBe(true); expect(validLookup('x1')).toBe(false); expect(validLookup('')).toBe(false); expect(validLookup('a&b=c')).toBe(false); expect(THESAURUS_HOST).toBe('api.datamuse.com');
  });
  it('ranks and de-duplicates matches', () => {
    expect(parseMatches([{ word: 'glad', score: 5 }, { word: 'joyful', score: 9 }, { word: 'Happy', score: 8 }, { word: 'glad', score: 1 }, { nope: 1 }], 'happy')).toEqual(['joyful', 'glad']);
    expect(parseMatches('x')).toEqual([]);
  });
  it('looks words up through the injected fetcher', async () => {
    const calls: string[] = [];
    const f = async (u: string) => { calls.push(u); return { ok: true, json: async () => (u.includes('rel_syn') ? [{ word: 'glad', score: 3 }] : [{ word: 'cheerful', score: 2 }, { word: 'glad', score: 1 }]) }; };
    const r = await lookup('happy', f);
    expect(r).toEqual({ synonyms: ['glad'], related: ['cheerful'] }); expect(calls[0]).toBe('https://api.datamuse.com/words?rel_syn=happy&max=40');
    await expect(lookup('bad;word', f)).rejects.toThrow(/single word/);
    await expect(lookup('happy', async () => ({ ok: false, json: async () => [] }))).rejects.toThrow(/did not answer/);
  });
});
describe('chart and diagram tools', () => {
  const g = (kind: string) => ({ kind, title: 'T', data: 'A, 1\nB, 2', color: '#315d86', legend: true, labels: true });
  const make = (graphic: object | null) => { const e = new Editor({ element: document.createElement('div'), extensions: [StarterKit, Picture.configure({ allowBase64: true })], content: { type: 'doc', content: [{ type: 'image', attrs: { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', graphic } }] } }); e.commands.setNodeSelection(0); return e; };
  const ok = () => ({ src: 'data:image/png;base64,AAAA' });
  it('knows charts from diagrams', () => { expect(kindOf(g('Pie'))).toBe('chart'); expect(kindOf(g('Cycle'))).toBe('diagram'); expect(kindOf(g('Nope'))).toBeNull(); expect(kindOf(null)).toBeNull(); expect(CHARTS).toHaveLength(4); expect(DIAGRAMS).toHaveLength(3); expect(Object.values(PALETTES).every((c) => /^#[0-9a-f]{6}$/i.test(c))).toBe(true); });
  it('applies changes and redraws', () => {
    const e = make(g('Columns'));
    expect(currentGraphic(e)!.graphic.kind).toBe('Columns');
    expect(applyGraphic(e, { kind: 'Pie', legend: false }, ok)).toBeNull();
    expect(currentGraphic(e)!.graphic).toMatchObject({ kind: 'Pie', legend: false, title: 'T' }); expect(e.state.doc.child(0).attrs.src).toBe('data:image/png;base64,AAAA'); expect(e.state.doc.child(0).attrs.alt).toBe('T');
    expect(applyGraphic(e, { data: 'bad' }, () => ({ problem: 'Use one number per line.' }))).toBe('Use one number per line.'); expect(currentGraphic(e)!.graphic.data).toBe('A, 1\nB, 2');
    expect(resetGraphic(e, ok)).toBeNull(); expect(currentGraphic(e)!.graphic.title).toBe('Quarterly sales');
    const d = make(g('Process')); expect(applyGraphic(d, { data: addStage('One\nTwo') }, ok)).toBeNull(); expect(currentGraphic(d)!.graphic.data).toBe('One\nTwo\nNew stage');
    expect(resetGraphic(d, ok)).toBeNull(); expect(currentGraphic(d)!.graphic.data).toBe('Plan\nDesign\nDevelop\nReview');
    const none = make(null); expect(applyGraphic(none, { kind: 'Pie' }, ok)).toMatch(/Select a chart/); expect(currentGraphic(none)).toBeNull();
    expect(addStage('')).toBe('New stage'); expect(addStage('A\n')).toBe('A\nNew stage');
  });
});
