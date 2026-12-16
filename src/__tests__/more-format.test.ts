import { describe, expect, it } from 'vitest';
import { jsonToXml, parseIni, parseProperties, parseToml, stringifyIni, stringifyProperties, stringifyToml, xmlToJson } from '../lib/toolkit/more-format';

const X = { attrPrefix: '@', textKey: '#text', typed: true };
describe('XML ⇄ JSON', () => {
  it('turns attributes, text, repeats and mixed content into JSON', () => {
    const j = xmlToJson('<?xml version="1.0"?><lib name="A"><book id="1">Dune</book><book id="2">Emma</book><open>true</open><n>42</n><e/></lib>', X);
    expect(j).toEqual({ lib: { '@name': 'A', book: [{ '@id': 1, '#text': 'Dune' }, { '@id': 2, '#text': 'Emma' }], open: true, n: 42, e: '' } });
  });
  it('keeps text as text when typing is off, and reads CDATA', () => {
    expect(xmlToJson('<a><b>007</b><c><![CDATA[<x>&]]></c></a>', { ...X, typed: false })).toEqual({ a: { b: '007', c: '<x>&' } });
    expect(xmlToJson('<a>007</a>', X)).toEqual({ a: '007' });
  });
  it('rejects malformed XML with a message', () => {
    expect(() => xmlToJson('<a><b></a>', X)).toThrow(/not well-formed/);
  });
  it('writes XML back, escaping and using the attribute and text keys', () => {
    const xml = jsonToXml({ lib: { '@name': 'A & B', book: [{ '@id': 1, '#text': 'Dune' }, { '@id': 2, '#text': 'x<y' }], e: null } }, { ...X, root: '', declaration: false, indent: 2 });
    expect(xml).toBe('<lib name="A &amp; B">\n  <book id="1">Dune</book>\n  <book id="2">x&lt;y</book>\n  <e/>\n</lib>');
  });
  it('wraps a list or several keys in a root, and refuses bad names', () => {
    expect(jsonToXml({ a: 1, b: 2 }, { ...X, root: '', declaration: true, indent: 0 })).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<root><a>1</a><b>2</b></root>');
    expect(() => jsonToXml({ 'bad name': 1, x: 2 }, { ...X, root: 'r', declaration: false, indent: 0 })).toThrow(/cannot be an XML element name/);
  });
  it('round-trips', () => {
    const j = { cfg: { '@v': '2', item: ['a', 'b'], on: false } };
    const back = xmlToJson(jsonToXml(j, { ...X, root: '', declaration: false, indent: 2 }), X);
    expect(back).toEqual({ cfg: { '@v': 2, item: ['a', 'b'], on: false } });
  });
});

const TOML_EXAMPLE = `# This is a TOML document
title = "TOML Example"

[owner]
name = "Tom Preston-Werner"
dob = 1979-05-27T07:32:00-08:00

[database]
enabled = true
ports = [ 8000, 8001, 8002 ]
data = [ ["delta", "phi"], [3.14] ]
temp_targets = { cpu = 79.5, case = 72.0 }

[servers]

[servers.alpha]
ip = "10.0.0.1"
role = "frontend"

[servers.beta]
ip = "10.0.0.2"
role = "backend"
`;
describe('TOML', () => {
  it('reads the official example', () => {
    expect(parseToml(TOML_EXAMPLE)).toEqual({
      title: 'TOML Example',
      owner: { name: 'Tom Preston-Werner', dob: '1979-05-27T07:32:00-08:00' },
      database: { enabled: true, ports: [8000, 8001, 8002], data: [['delta', 'phi'], [3.14]], temp_targets: { cpu: 79.5, case: 72 } },
      servers: { alpha: { ip: '10.0.0.1', role: 'frontend' }, beta: { ip: '10.0.0.2', role: 'backend' } },
    });
  });
  it('reads strings, numbers, dotted keys and arrays of tables', () => {
    const t = parseToml(`a.b.c = 1
s1 = "tab\\there \\u00e9"
s2 = 'C:\\path'
s3 = """
Roses
are \\
   red"""
s4 = '''
raw\\n'''
n = [ 1_000, 0xFF, 0o17, 0b101, -3, +4, 1e3, 6.02e23, inf, -inf ]
[[fruit]]
name = "apple"
[fruit.physical]
color = "red"
[[fruit]]
name = "banana"
`) as Record<string, any>;
    expect(t.a).toEqual({ b: { c: 1 } });
    expect(t.s1).toBe('tab\there é');
    expect(t.s2).toBe('C:\\path');
    expect(t.s3).toBe('Roses\nare red');
    expect(t.s4).toBe('raw\\n');
    expect(t.n).toEqual([1000, 255, 15, 5, -3, 4, 1000, 6.02e23, Infinity, -Infinity]);
    expect(t.fruit).toEqual([{ name: 'apple', physical: { color: 'red' } }, { name: 'banana' }]);
  });
  it('rejects duplicates, bad values and stray text, with a line number', () => {
    expect(() => parseToml('a = 1\na = 2')).toThrow(/line 2.*defined twice/);
    expect(() => parseToml('a = nope')).toThrow(/cannot read the value "nope"/);
    expect(() => parseToml('a = 1 b = 2')).toThrow(/unexpected text/);
    expect(() => parseToml('a = "x')).toThrow(/unterminated|line break/);
    expect(() => parseToml('a = 012')).toThrow(/cannot read/);
  });
  it('writes TOML that reads back identically', () => {
    const obj = { title: 'T', n: 3, f: 2.5, ok: true, list: [1, 2, 3], 'odd key': 'x', owner: { name: 'N', tags: ['a', 'b'] }, items: [{ id: 1, sub: { z: 1 } }, { id: 2 }] };
    expect(parseToml(stringifyToml(obj))).toEqual(obj);
    expect(stringifyToml({ a: 1, b: { c: 'x' } })).toBe('a = 1\n\n[b]\nc = "x"\n');
  });
  it('explains what TOML cannot hold', () => {
    expect(() => stringifyToml({ a: null })).toThrow(/no null/);
    expect(() => stringifyToml([1, 2])).toThrow(/object at the top level/);
  });
});

describe('INI', () => {
  it('reads sections, comments, quotes, types and list keys', () => {
    expect(parseIni('; c\nname = Ann\n[db]\nhost: localhost\nport=5432\nssl = true\npw = "a b"\nlist[] = x\nlist[] = y\n[a.b]\nk=1', true, true)).toEqual({ name: 'Ann', db: { host: 'localhost', port: 5432, ssl: true, pw: 'a b', list: ['x', 'y'] }, a: { b: { k: 1 } } });
    expect(parseIni('[a.b]\nk=1', false, false)).toEqual({ 'a.b': { k: '1' } });
  });
  it('names the bad line', () => expect(() => parseIni('ok=1\nbroken', true, true)).toThrow(/line 2/));
  it('writes INI that reads back', () => {
    const o = { top: 'x', db: { host: 'h', ports: ['1', '2'], deep: { k: 'v' } } };
    expect(parseIni(stringifyIni(o), false, true)).toEqual(o);
  });
});

describe('Java .properties', () => {
  it('follows the specification', () => {
    const p = parseProperties('# c\n! c2\nkey1 = value1\nkey2:value2\nkey3 value3\nlong = a \\\n   b\nesc\\ key = tab\\there\nuni = caf\\u00e9\nempty\n', false) as Record<string, string>;
    expect(p).toEqual({ key1: 'value1', key2: 'value2', key3: 'value3', long: 'a b', 'esc key': 'tab\there', uni: 'café', empty: '' });
  });
  it('nests dotted keys when asked', () => {
    expect(parseProperties('db.host=h\ndb.port=1\nname=n', true)).toEqual({ db: { host: 'h', port: '1' }, name: 'n' });
  });
  it('writes escaped properties that read back', () => {
    const text = stringifyProperties({ a: { b: 'café ☕', 'c d': 'x=y' }, list: ['p', 'q'], note: ' lead' });
    expect(text).toContain('a.b=caf\\u00e9 \\u2615');
    expect(text).toContain('a.c\\ d=x=y');
    expect(parseProperties(text, false)).toEqual({ 'a.b': 'café ☕', 'a.c d': 'x=y', 'list.0': 'p', 'list.1': 'q', note: ' lead' });
  });
});
