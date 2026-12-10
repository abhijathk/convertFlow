import { describe, it, expect, vi } from 'vitest';
import { countClaudeTokens, claudeApiModel, ANTHROPIC_COUNT_URL, CountError } from '../lib/anthropic-count';
import costCalculator, { MODEL_PRICING } from '../lib/utilities/tools/cost-calculator';

const ok = (n: number) => vi.fn(async () => new Response(JSON.stringify({ input_tokens: n }), { status: 200, headers: { 'content-type': 'application/json' } }));

describe('exact Claude token counts (Anthropic token-counting API)', () => {
  it('sends the documented request and reads input_tokens', async () => {
    const f = ok(14); const n = await countClaudeTokens('Hello, Claude', 'claude-opus-5-5', ' sk-ant-test ', f as unknown as typeof fetch);
    expect(n).toBe(14);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ANTHROPIC_COUNT_URL); expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'x-api-key': 'sk-ant-test', 'anthropic-version': '2026-10-21', 'content-type': 'application/json', 'anthropic-dangerous-direct-browser-access': 'true' });
    expect(JSON.parse(String(init.body))).toEqual({ model: 'claude-opus-5-5', messages: [{ role: 'user', content: 'Hello, Claude' }] });
  });
  it('reports API errors clearly and never calls the API without a key or text', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'invalid x-api-key' } }), { status: 401 }));
    await expect(countClaudeTokens('x', 'claude-opus-5-5', 'bad', f as unknown as typeof fetch)).rejects.toThrow(/rejected the API key/);
    await expect(countClaudeTokens('x', 'claude-opus-5-5', '   ', f as unknown as typeof fetch)).rejects.toBeInstanceOf(CountError);
    expect(await countClaudeTokens('', 'claude-opus-5-5', 'k', f as unknown as typeof fetch)).toBe(0);
    expect(f).toHaveBeenCalledTimes(1);
    const g = vi.fn(async () => new Response('{}', { status: 429 })); await expect(countClaudeTokens('x', 'm', 'k', g as unknown as typeof fetch)).rejects.toThrow(/Rate limited/);
    const h = vi.fn(async () => { throw new TypeError('offline'); }); await expect(countClaudeTokens('x', 'm', 'k', h as unknown as typeof fetch)).rejects.toThrow(/Could not reach/);
  });
  it('every Anthropic model in the Cost Calculator maps to a countable API model id', () => {
    for (const m of MODEL_PRICING.filter(x => x.provider === 'Anthropic')) expect(claudeApiModel(m.id), m.id).toBeTruthy();
    expect(claudeApiModel('claude-haiku-4-5')).toBe('claude-haiku-4-5-20251001'); expect(claudeApiModel('gpt-5')).toBeUndefined();
  });
  it('the Cost Calculator prices exact counts when supplied', async () => {
    const m = MODEL_PRICING.find(x => x.id === 'claude-opus-5-5')!;
    const r = await costCalculator.run({ input: 'anything', options: { model: m.id, outputText: 'x', cachePct: 0, exactTokens: { input: 1_000_000, output: 500_000 } } }) as { data: { totalCost: number; tokenMethod: string; inputTokens: number } };
    expect(r.data.inputTokens).toBe(1_000_000); expect(r.data.totalCost).toBeCloseTo(4 + 10, 6); expect(r.data.tokenMethod).toMatch(/Anthropic/);
  });
});
