import { describe, it, expect } from 'vitest';
import schemaInferencer, { type SchemaInferResult } from '../lib/utilities/tools/schema-inferencer';

function run(input: string): SchemaInferResult {
  const res = schemaInferencer.run({ input });
  if (res instanceof Promise) throw new Error('sync expected');
  expect(res.ok).toBe(true);
  return res.data as SchemaInferResult;
}

describe('schema-inferencer', () => {
  it('infers object properties and required keys', () => {
    const d = run([
      '{"id":1,"name":"a","tag":"x"}',
      '{"id":2,"name":"b"}',
    ].join('\n'));
    const s = d.schema as any;
    expect(s.type).toBe('object');
    expect(Object.keys(s.properties).sort()).toEqual(['id', 'name', 'tag']);
    // id + name present in all rows → required; tag only in one → optional
    expect(s.required.sort()).toEqual(['id', 'name']);
    expect(s.properties.id.type).toBe('integer');
  });

  it('detects enums for small closed value sets', () => {
    const d = run([
      '{"role":"user"}', '{"role":"assistant"}', '{"role":"user"}', '{"role":"system"}',
    ].join('\n'));
    const s = d.schema as any;
    expect(s.properties.role.enum.sort()).toEqual(['assistant', 'system', 'user']);
  });

  it('unions differing scalar types', () => {
    const d = run(['{"v":1}', '{"v":"x"}'].join('\n'));
    const s = d.schema as any;
    expect(Array.isArray(s.properties.v.type)).toBe(true);
    expect([...s.properties.v.type].sort()).toEqual(['integer', 'string']);
  });

  it('recurses into nested objects and arrays', () => {
    const d = run('{"messages":[{"role":"user","content":"hi"}]}');
    const s = d.schema as any;
    expect(s.properties.messages.type).toBe('array');
    expect(s.properties.messages.items.type).toBe('object');
    expect(s.properties.messages.items.properties.role.type).toBe('string');
  });

  it('accepts a JSON array as well as JSONL', () => {
    const d = run('[{"a":1},{"a":2}]');
    expect(d.recordCount).toBe(2);
    expect((d.schema as any).properties.a).toBeTruthy();
  });

  it('counts invalid lines and still infers from valid ones', () => {
    const d = run(['{"a":1}', 'garbage', '{"a":2}'].join('\n'));
    expect(d.recordCount).toBe(2);
    expect(d.invalidLines).toBe(1);
  });

  it('errors on empty input', () => {
    const res = schemaInferencer.run({ input: '   ' });
    if (res instanceof Promise) throw new Error('sync expected');
    expect(res.ok).toBe(false);
  });
});
