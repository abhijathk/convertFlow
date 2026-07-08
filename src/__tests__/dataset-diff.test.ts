import { describe, it, expect } from 'vitest';
import datasetDiff, { type DatasetDiffResult } from '../lib/utilities/tools/dataset-diff';

const ex = (user: string, assistant: string) =>
  JSON.stringify({ messages: [{ role: 'user', content: user }, { role: 'assistant', content: assistant }] });

function run(a: string, b: string): DatasetDiffResult {
  const res = datasetDiff.run({ input: a, options: { inputB: b } });
  if (res instanceof Promise) throw new Error('expected sync result');
  expect(res.ok).toBe(true);
  return res.data as DatasetDiffResult;
}

describe('dataset-diff', () => {
  it('reports identical datasets as unchanged', () => {
    const a = [ex('q1', 'a1'), ex('q2', 'a2')].join('\n');
    const d = run(a, a);
    expect(d.counts).toMatchObject({ unchanged: 2, added: 0, removed: 0, modified: 0 });
  });

  it('ignores formatting-only differences (key order, whitespace)', () => {
    const a = '{"messages":[{"role":"user","content":"q"}],"id":1}';
    const b = '{"id":1, "messages":[{"role":"user","content":"q"}]}';
    const d = run(a, b);
    expect(d.counts.unchanged).toBe(1);
    expect(d.counts.added + d.counts.removed + d.counts.modified).toBe(0);
  });

  it('detects added and removed examples', () => {
    const a = [ex('q1', 'a1'), ex('q2', 'a2')].join('\n');
    const b = [ex('q1', 'a1'), ex('q3', 'a3')].join('\n');
    const d = run(a, b);
    expect(d.counts.added).toBe(1);
    expect(d.counts.removed).toBe(1);
    expect(d.added[0].preview).toContain('q3');
    expect(d.removed[0].preview).toContain('q2');
  });

  it('pairs same-question edits as modified', () => {
    const a = ex('what is rag?', 'old answer');
    const b = ex('what is rag?', 'better answer');
    const d = run(a, b);
    expect(d.counts.modified).toBe(1);
    expect(d.counts.added).toBe(0);
    expect(d.counts.removed).toBe(0);
    expect(d.modified[0].previewB).toContain('better answer');
  });

  it('handles duplicate lines as a multiset', () => {
    const a = [ex('q', 'a'), ex('q', 'a')].join('\n');
    const b = ex('q', 'a');
    const d = run(a, b);
    expect(d.counts.unchanged).toBe(1);
    // second copy pairs by identity with nothing left in B → modified 0, removed 1
    expect(d.counts.removed + d.counts.modified).toBe(1);
  });

  it('counts unparseable lines and still compares them as text', () => {
    const d = run('not json', 'not json');
    expect(d.invalidA).toBe(1);
    expect(d.invalidB).toBe(1);
    expect(d.counts.unchanged).toBe(1);
  });

  it('errors when both inputs are empty', () => {
    const res = datasetDiff.run({ input: '', options: { inputB: '' } });
    if (res instanceof Promise) throw new Error('expected sync result');
    expect(res.ok).toBe(false);
  });
});
