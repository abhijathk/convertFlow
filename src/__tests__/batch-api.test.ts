import { describe, it, expect } from 'vitest';
import batchApi, { type BatchApiResult } from '../lib/utilities/tools/batch-api';

function run(input: string, options: Record<string, unknown> = {}): BatchApiResult {
  const res = batchApi.run({ input, options });
  if (res instanceof Promise) throw new Error('sync expected');
  expect(res.ok).toBe(true);
  return res.data as BatchApiResult;
}

const chat = (q: string, a = 'ans') =>
  JSON.stringify({ messages: [{ role: 'user', content: q }, { role: 'assistant', content: a }] });

describe('batch-api', () => {
  it('wraps chat lines into Batch API request objects', () => {
    const d = run([chat('q1'), chat('q2')].join('\n'), { model: 'gpt-4.1', idPrefix: 'req' });
    expect(d.count).toBe(2);
    const first = JSON.parse(d.jsonl.split('\n')[0]);
    expect(first.custom_id).toBe('req-1');
    expect(first.method).toBe('POST');
    expect(first.url).toBe('/v1/chat/completions');
    expect(first.body.model).toBe('gpt-4.1');
    expect(Array.isArray(first.body.messages)).toBe(true);
    expect(first.body.max_tokens).toBeGreaterThan(0);
  });

  it('supports the embeddings endpoint with an input field', () => {
    const d = run(JSON.stringify({ text: 'embed me' }), { endpoint: '/v1/embeddings', model: 'text-embedding-3-small' });
    const obj = JSON.parse(d.jsonl);
    expect(obj.url).toBe('/v1/embeddings');
    expect(obj.body.input).toBe('embed me');
    expect(obj.body).not.toHaveProperty('messages');
  });

  it('supports the responses endpoint', () => {
    const d = run(chat('hi'), { endpoint: '/v1/responses', model: 'gpt-4.1' });
    const obj = JSON.parse(d.jsonl);
    expect(obj.url).toBe('/v1/responses');
    expect(obj.body.max_output_tokens).toBeGreaterThan(0);
    expect(Array.isArray(obj.body.input)).toBe(true);
  });

  it('derives messages from instruction/prompt shapes', () => {
    const d = run(JSON.stringify({ instruction: 'Do X', input: 'with Y' }), { model: 'gpt-4.1' });
    const obj = JSON.parse(d.jsonl);
    expect(obj.body.messages[0].content).toContain('Do X');
    expect(obj.body.messages[0].content).toContain('with Y');
  });

  it('skips unparseable / empty lines and counts them', () => {
    const d = run([chat('ok'), 'garbage', '{}'].join('\n'), { model: 'gpt-4.1' });
    expect(d.count).toBe(1);
    expect(d.skipped).toBe(2);
  });

  it('errors when nothing usable is found', () => {
    const res = batchApi.run({ input: 'garbage\nmore garbage', options: {} });
    if (res instanceof Promise) throw new Error('sync expected');
    expect(res.ok).toBe(false);
  });

  it('assigns sequential custom_ids with the given prefix', () => {
    const d = run([chat('a'), chat('b'), chat('c')].join('\n'), { idPrefix: 'x' });
    const ids = d.jsonl.split('\n').map(l => JSON.parse(l).custom_id);
    expect(ids).toEqual(['x-1', 'x-2', 'x-3']);
  });
});
