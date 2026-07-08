import { describe, it, expect } from 'vitest';
import apiRequestBuilder, { type ApiRequestResult } from '../lib/utilities/tools/api-request-builder';

function run(options: Record<string, unknown>): ApiRequestResult {
  const res = apiRequestBuilder.run({ input: '', options });
  if (res instanceof Promise) throw new Error('sync expected');
  expect(res.ok).toBe(true);
  return res.data as ApiRequestResult;
}

describe('api-request-builder', () => {
  it('builds OpenAI snippets with model, curl, python, and typescript', () => {
    const d = run({ provider: 'openai', model: 'gpt-4.1', system: 'You are helpful.', userMessage: 'Hi', temperature: 0.5, maxTokens: 256 });
    expect(d.provider).toBe('openai');
    expect(d.curl).toContain('api.openai.com/v1/chat/completions');
    expect(d.curl).toContain('$OPENAI_API_KEY');
    expect(d.python).toContain('from openai import OpenAI');
    expect(d.typescript).toContain('import OpenAI');
    // system + user both present
    expect(d.python).toContain('You are helpful.');
    expect(d.python).toContain('Hi');
  });

  it('builds Anthropic snippets with the messages endpoint and system param', () => {
    const d = run({ provider: 'anthropic', model: 'claude-sonnet-4', system: 'Be terse.', userMessage: 'Yo', temperature: 1, maxTokens: 512 });
    expect(d.curl).toContain('api.anthropic.com/v1/messages');
    expect(d.curl).toContain('$ANTHROPIC_API_KEY');
    expect(d.python).toContain('import anthropic');
    expect(d.typescript).toContain('@anthropic-ai/sdk');
    expect(d.python).toContain('Be terse.');
  });

  it('estimates cost when the model is in the pricing table', () => {
    const d = run({ provider: 'openai', model: 'gpt-4.1', userMessage: 'hello there', maxTokens: 1000 });
    expect(d.estimate.priced).toBe(true);
    expect(d.estimate.inputTokens).toBeGreaterThan(0);
    expect(d.estimate.totalMaxCost).toBeGreaterThan(0);
  });

  it('marks unpriced for unknown models but still builds snippets', () => {
    const d = run({ provider: 'openai', model: 'my-local-model', userMessage: 'hi' });
    expect(d.estimate.priced).toBe(false);
    expect(d.estimate.totalMaxCost).toBeNull();
    expect(d.curl).toContain('my-local-model');
  });

  it('omits the system block when no system prompt is given', () => {
    const d = run({ provider: 'openai', model: 'gpt-4.1', system: '', userMessage: 'hi' });
    expect(d.python).not.toContain('"role": "system"');
  });

  it('errors when the user message is empty', () => {
    const res = apiRequestBuilder.run({ input: '', options: { provider: 'openai', model: 'gpt-4.1', userMessage: '' } });
    if (res instanceof Promise) throw new Error('sync expected');
    expect(res.ok).toBe(false);
  });

  it('falls back to the shared primary input for the user message', () => {
    const res = apiRequestBuilder.run({ input: 'from primary input', options: { provider: 'openai', model: 'gpt-4.1' } });
    if (res instanceof Promise) throw new Error('sync expected');
    expect(res.ok).toBe(true);
    expect((res.data as ApiRequestResult).curl).toContain('from primary input');
  });
});
