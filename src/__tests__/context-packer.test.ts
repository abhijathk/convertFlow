import { describe, it, expect } from 'vitest';
import contextPacker, { type ContextPackerResult } from '../lib/utilities/tools/context-packer';

function run(input: string, options: Record<string, unknown> = {}): ContextPackerResult {
  const res = contextPacker.run({ input, options });
  if (res instanceof Promise) throw new Error('sync expected');
  expect(res.ok).toBe(true);
  return res.data as ContextPackerResult;
}

// ~4 chars/token in the approximator; keep texts small and the budget generous
// so multiple units share a bin.
const short = (s: string) => JSON.stringify({ text: s });

describe('context-packer', () => {
  it('packs multiple small units into fewer bins', () => {
    const input = Array.from({ length: 10 }, (_, i) => short('unit ' + i)).join('\n');
    const d = run(input, { maxTokens: 512, separator: '\n', order: 'longest-first' });
    expect(d.stats.inputUnits).toBe(10);
    expect(d.stats.outputBins).toBeLessThan(10);
    expect(d.stats.compressionRatio).toBeGreaterThan(1);
  });

  it('never exceeds the token budget per bin', () => {
    const input = Array.from({ length: 30 }, (_, i) => short('some example text number ' + i)).join('\n');
    const d = run(input, { maxTokens: 64, separator: '\n' });
    for (const bin of d.bins) expect(bin.tokens).toBeLessThanOrEqual(64);
  });

  it('extracts text from chat messages', () => {
    const input = JSON.stringify({ messages: [{ role: 'user', content: 'hello world' }, { role: 'assistant', content: 'hi there' }] });
    const d = run(input, { maxTokens: 512 });
    expect(d.bins[0].text).toContain('hello world');
    expect(d.bins[0].text).toContain('hi there');
  });

  it('drops over-budget units when asked', () => {
    const big = 'x '.repeat(500);
    const input = [short('tiny'), short(big)].join('\n');
    const d = run(input, { maxTokens: 32, dropOversize: true });
    expect(d.stats.droppedOversize).toBe(1);
    expect(d.bins.every(b => b.tokens <= 32)).toBe(true);
  });

  it('keeps a lone over-budget unit as its own bin when not dropping', () => {
    const big = 'x '.repeat(500);
    const input = [short('tiny'), short(big)].join('\n');
    const d = run(input, { maxTokens: 32, dropOversize: false });
    expect(d.stats.droppedOversize).toBe(0);
    expect(d.stats.outputBins).toBe(2);
  });

  it('emits valid JSONL with a text field', () => {
    const d = run([short('a'), short('b')].join('\n'), { maxTokens: 512 });
    for (const line of d.packedJsonl.split('\n')) {
      const obj = JSON.parse(line);
      expect(typeof obj.text).toBe('string');
    }
  });

  it('errors on empty input', () => {
    const res = contextPacker.run({ input: '' });
    if (res instanceof Promise) throw new Error('sync expected');
    expect(res.ok).toBe(false);
  });
});
