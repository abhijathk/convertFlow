import { describe, expect, it } from 'vitest';
import type { JSONContent } from '@tiptap/core';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {
  MergeHighlight, highlightOn, setHighlight,
  ENVELOPES, LABELS, addressBlock, autoMatch, compare, defaultGreeting, envelopesDocument, evaluate, filterRows, greetingLine, labelsDocument,
  mergeIssues, mergeToDocument, renderText, ruleToken, sortRows, type Context, type Row,
} from '../lib/writer-merge';

const rows: Row[] = [
  { Title: 'Mr.', 'First Name': 'Josh', Surname: 'Randall', Org: 'Acme', Street: '1 Main St', Town: 'Paris', Zip: '75001', Country: 'France', Age: '41' },
  { Title: '', 'First Name': 'Ana', Surname: '', Org: '', Street: '2 Oak Rd', Town: 'Lyon', Zip: '69001', Country: 'USA', Age: '9' },
  { Title: 'Dr.', 'First Name': '', Surname: 'Lee', Org: 'Lee & Co', Street: '', Town: '', Zip: '', Country: '', Age: '100' },
];
const map = autoMatch(Object.keys(rows[0]));
const ctx = (i: number, seq = i + 1): Context => ({ row: rows[i], record: i + 1, sequence: seq, map, address: { name: true, company: true, country: 'different', home: 'USA' }, greeting: defaultGreeting });

describe('matching fields', () => {
  it('guesses columns from their names', () => {
    expect(map).toMatchObject({ Title: 'Title', 'First Name': 'First Name', 'Last Name': 'Surname', Company: 'Org', 'Address Line 1': 'Street', City: 'Town', 'Postal Code': 'Zip', Country: 'Country' });
  });
  it('uses a column once and leaves unmatched fields out', () => {
    const m = autoMatch(['Name', 'Email Address', 'Mail']);
    expect(m.Email).toBe('Email Address');
    expect(m['First Name']).toBeUndefined();
  });
});

describe('address block and greeting', () => {
  it('lays out lines and skips empty ones; hides the home country', () => {
    expect(addressBlock(rows[0], map, ctx(0).address)).toBe('Mr. Josh Randall\nAcme\n1 Main St\nParis 75001\nFrance'.replace('Paris 75001', 'Paris, 75001'));
    expect(addressBlock(rows[1], map, ctx(1).address)).toBe('Ana\n2 Oak Rd\nLyon, 69001');
    expect(addressBlock(rows[2], map, ctx(2).address)).toBe('Dr. Lee\nLee & Co');
    expect(addressBlock(rows[1], map, { ...ctx(1).address, country: 'always' })).toContain('USA');
    expect(addressBlock(rows[0], map, { ...ctx(0).address, name: false, company: false, country: 'never' })).toBe('1 Main St\nParis, 75001');
  });
  it('builds greetings with a fallback when the name is missing', () => {
    expect(greetingLine(rows[0], map)).toBe('Dear Mr. Randall,');
    expect(greetingLine(rows[1], map)).toBe('Dear Ana,');
    expect(greetingLine({ ...rows[1], 'First Name': '' }, map)).toBe('Dear Sir or Madam,');
    expect(greetingLine(rows[0], map, { ...defaultGreeting, salutation: 'Hi', format: 'Josh', punctuation: '!' })).toBe('Hi Josh!');
    expect(greetingLine(rows[0], map, { ...defaultGreeting, format: 'Josh Randall', punctuation: ':' })).toBe('Dear Josh Randall:');
  });
});

describe('rules', () => {
  it('compares numbers as numbers and text without case', () => {
    expect(compare('9', '<', '41')).toBe(true);
    expect(compare('100', '>', '41')).toBe(true);
    expect(compare('Paris', '=', 'paris')).toBe(true);
    expect(compare('Hello world', 'contains', 'WORLD')).toBe(true);
    expect(compare('', '=', '')).toBe(true);
    expect(compare('a', '??', 'a')).toBe(false);
  });
  it('If … Then … Else', () => {
    const t = ruleToken.ifThenElse('Country', '=', 'France', 'Bonjour', 'Hello');
    expect(evaluate(t.slice(1, -1), ctx(0))).toEqual({ text: 'Bonjour' });
    expect(evaluate(t.slice(1, -1), ctx(1))).toEqual({ text: 'Hello' });
    expect(evaluate('IF Age > "50" THEN "senior"', ctx(0))).toEqual({ text: '' });
    expect(evaluate('IF Age > "50" THEN "senior"', ctx(2))).toEqual({ text: 'senior' });
  });
  it('Skip record if', () => {
    expect(evaluate('SKIPIF Country = "USA"', ctx(1))).toEqual({ text: '', skip: true });
    expect(evaluate('SKIPIF Country = "USA"', ctx(0))).toEqual({ text: '', skip: false });
  });
  it('record and sequence numbers, plain fields, and unknown tokens', () => {
    expect(renderText('#«MERGEREC» of «MERGESEQ»: «Town» «Nope»', ctx(1, 1)).text).toBe('#2 of 1: Lyon «Nope»');
  });
  it('a quote in rule text cannot break the token', () => {
    expect(ruleToken.ifThenElse('A', '=', 'x"y', 'p"q', '')).toBe('«IF A = "x\'y" THEN "p\'q"»');
  });
});

describe('merging a template', () => {
  const template: JSONContent = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: '«AddressBlock»' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '«GreetingLine» «Age»' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '«SKIPIF Age > "99"»' }] },
    ],
  };
  const o = { map, address: { name: true, company: false, country: 'never' as const, home: '' } };
  it('skips records, numbers the rest, and turns address lines into line breaks', () => {
    const { doc, count, skipped } = mergeToDocument(template, rows, o);
    expect(count).toBe(2);
    expect(skipped).toBe(1);
    const first = doc.content![0].content!;
    expect(first.filter((n) => n.type === 'hardBreak').length).toBe(2);
    expect(first[0].text).toBe('Mr. Josh Randall');
    expect(doc.content!.some((n) => n.type === 'pageBreak')).toBe(true);
    expect(JSON.stringify(doc)).toContain('Dear Mr. Randall, 41');
  });
  it('leaves out the page breaks for a directory', () => {
    expect(mergeToDocument(template, rows, { ...o, pageBreaks: false }).doc.content!.some((n) => n.type === 'pageBreak')).toBe(false);
  });
  it('never leaves an empty text node', () => {
    const t: JSONContent = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '«Org»' }] }] };
    const { doc } = mergeToDocument(t, rows, { map });
    expect(JSON.stringify(doc)).not.toContain('"text":""');
  });
});

describe('problems', () => {
  it('reports missing columns, empty values and unmatched blocks', () => {
    expect(mergeIssues('no fields', rows, map)).toEqual(['Insert at least one merge field.']);
    expect(mergeIssues('«Nope»', rows, map)).toEqual(['Missing column: Nope']);
    expect(mergeIssues('«Org»', rows, map)[0]).toMatch(/Org is empty in records 2/);
    expect(mergeIssues('«AddressBlock»', rows, {})[0]).toMatch(/Match Fields/);
    expect(mergeIssues('«GreetingLine»', rows, {})[0]).toMatch(/Match Fields/);
    expect(mergeIssues('«IF Nope = "x" THEN "y"»', rows, map)[0]).toMatch(/missing column/);
    expect(mergeIssues('«AddressBlock» «MERGEREC» «Town»', rows, map)).toHaveLength(1);
  });
});

describe('filter and sort', () => {
  it('filters with and / or', () => {
    expect(filterRows(rows, [{ field: 'Country', op: 'equals', value: 'France' }]).length).toBe(1);
    expect(filterRows(rows, [{ field: 'Org', op: 'is not blank', value: '' }, { field: 'Age', op: 'is greater than', value: '50' }]).length).toBe(1);
    expect(filterRows(rows, [{ field: 'Org', op: 'is blank', value: '' }, { field: 'Age', op: 'is greater than', value: '50' }], 'or').length).toBe(2);
    expect(filterRows(rows, [{ field: 'Town', op: 'does not contain', value: 'Par' }]).length).toBe(2);
    expect(filterRows(rows, [{ field: '', op: 'equals', value: 'x' }]).length).toBe(3);
  });
  it('sorts by several keys, numerically, and keeps the original order for ties', () => {
    expect(sortRows(rows, [{ field: 'Age', descending: false }]).map((r) => r.Age)).toEqual(['9', '41', '100']);
    expect(sortRows(rows, [{ field: 'Age', descending: true }]).map((r) => r.Age)).toEqual(['100', '41', '9']);
    const tied = [{ a: '1', b: 'x' }, { a: '1', b: 'y' }, { a: '0', b: 'z' }];
    expect(sortRows(tied, [{ field: 'a', descending: false }]).map((r) => r.b)).toEqual(['z', 'x', 'y']);
    expect(sortRows(rows, [])).toBe(rows);
  });
});

describe('labels and envelopes', () => {
  const rec = (n: number): JSONContent[][] => Array.from({ length: n }, (_, i) => [{ type: 'paragraph', content: [{ type: 'text', text: 'R' + i }] }]);
  it('fills sheets row by row and starts a new sheet when full', () => {
    const spec = LABELS['Shipping labels, 10 per page (2 × 5)'];
    const doc = labelsDocument(rec(12), spec);
    const kinds = doc.content!.map((n) => n.type);
    expect(kinds).toEqual(['table', 'pageBreak', 'table', 'paragraph']);
    const t1 = doc.content![0];
    expect(t1.content).toHaveLength(5);
    expect(t1.content![0].content).toHaveLength(2);
    expect(JSON.stringify(t1.content![0])).toContain('R0');
    expect(JSON.stringify(t1.content![0].content![1])).toContain('R1');
    expect(JSON.stringify(doc.content![2].content![0].content![0])).toContain('R10');
    expect(JSON.stringify(doc.content![2].content![1])).not.toContain('"text"');
  });
  it('every label product has sensible counts', () => {
    for (const s of Object.values(LABELS)) expect(s.cols * s.rows).toBeGreaterThan(3);
  });
  it('one envelope per address with the return address first', () => {
    const doc = envelopesDocument(['A\nB', 'C'], 'Me\nHere');
    expect(doc.content!.filter((n) => n.type === 'pageBreak')).toHaveLength(1);
    expect(JSON.stringify(doc.content![0])).toContain('Me');
    expect(doc.content!.find((n) => n.attrs?.indent === 7)).toBeTruthy();
    expect(ENVELOPES).toContain('Envelope DL');
  });
});

describe('highlighting fields in the editor', () => {
  it('marks «fields» only while switched on', () => {
    const e = new Editor({ extensions: [StarterKit, MergeHighlight], content: '<p>Dear «First Name», see «City».</p>' });
    expect(e.view.dom.querySelectorAll('.merge-field')).toHaveLength(0);
    setHighlight(e, true);
    expect(highlightOn(e)).toBe(true);
    expect([...e.view.dom.querySelectorAll('.merge-field')].map((n) => n.textContent)).toEqual(['«First Name»', '«City»']);
    e.commands.insertContentAt(1, '«Zip» ');
    expect(e.view.dom.querySelectorAll('.merge-field')).toHaveLength(3);
    setHighlight(e, false);
    expect(e.view.dom.querySelectorAll('.merge-field')).toHaveLength(0);
    e.destroy();
  });
});
