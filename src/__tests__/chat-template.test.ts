import { describe, it, expect } from 'vitest';
import chatTemplate, { type ChatTemplateResult } from '../lib/utilities/tools/chat-template';

function run(input: string): ChatTemplateResult {
  const res = chatTemplate.run({ input });
  if (res instanceof Promise) throw new Error('sync expected');
  expect(res.ok).toBe(true);
  return res.data as ChatTemplateResult;
}

const MSGS = JSON.stringify({
  messages: [
    { role: 'system', content: 'You are helpful.' },
    { role: 'user', content: 'Hi' },
    { role: 'assistant', content: 'Hello!' },
  ],
});

describe('chat-template', () => {
  it('renders all five families', () => {
    const d = run(MSGS);
    expect(d.messageCount).toBe(3);
    expect(d.templates.map(t => t.id).sort()).toEqual(['alpaca', 'chatml', 'gemma', 'llama3', 'mistral']);
  });

  it('ChatML uses im_start/im_end and ends with an open assistant turn', () => {
    const t = run(MSGS).templates.find(t => t.id === 'chatml')!;
    expect(t.text).toContain('<|im_start|>system\nYou are helpful.<|im_end|>');
    expect(t.text.endsWith('<|im_start|>assistant\n')).toBe(true);
    expect(t.segments.some(s => s.type === 'special' && s.value.includes('<|im_start|>'))).toBe(true);
  });

  it('Llama 3 uses header/eot tokens and a begin_of_text prefix', () => {
    const t = run(MSGS).templates.find(t => t.id === 'llama3')!;
    expect(t.text.startsWith('<|begin_of_text|>')).toBe(true);
    expect(t.text).toContain('<|start_header_id|>user<|end_header_id|>');
    expect(t.text).toContain('<|eot_id|>');
  });

  it('Mistral folds system into the first user turn and has no system role', () => {
    const t = run(MSGS).templates.find(t => t.id === 'mistral')!;
    expect(t.text).toContain('[INST]');
    expect(t.text).toContain('You are helpful.');
    expect(t.text).not.toContain('system');
  });

  it('accepts a bare array and ShareGPT conversations shape', () => {
    const arr = run('[{"role":"user","content":"yo"}]');
    expect(arr.messageCount).toBe(1);
    const sg = run(JSON.stringify({ conversations: [{ from: 'human', value: 'q' }, { from: 'gpt', value: 'a' }] }));
    const chatml = sg.templates.find(t => t.id === 'chatml')!;
    expect(chatml.text).toContain('<|im_start|>user\nq');
    expect(chatml.text).toContain('<|im_start|>assistant\na');
  });

  it('errors on invalid JSON and on empty input', () => {
    const bad = chatTemplate.run({ input: 'not json' });
    if (bad instanceof Promise) throw new Error('sync expected');
    expect(bad.ok).toBe(false);
    const empty = chatTemplate.run({ input: '' });
    if (empty instanceof Promise) throw new Error('sync expected');
    expect(empty.ok).toBe(false);
  });

  it('token counts are positive', () => {
    for (const t of run(MSGS).templates) expect(t.approxTokens).toBeGreaterThan(0);
  });
});
