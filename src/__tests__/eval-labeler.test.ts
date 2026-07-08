import { describe, it, expect } from 'vitest';
import { parseExamples, summarize, buildExport, buildReport, type Label } from '../lib/utilities/tools/eval-labeler';

const DATA = [
  JSON.stringify({ messages: [{ role: 'user', content: 'What is 2+2?' }, { role: 'assistant', content: '4' }] }),
  JSON.stringify({ instruction: 'Summarize this', input: 'long text' }),
  'not valid json',
].join('\n');

describe('parseExamples', () => {
  it('parses lines and extracts a human-readable preview', () => {
    const ex = parseExamples(DATA);
    expect(ex.length).toBe(3);
    expect(ex[0].valid).toBe(true);
    expect(ex[0].preview).toContain('What is 2+2?');
    expect(ex[1].preview).toContain('Summarize this');
    expect(ex[2].valid).toBe(false);
  });

  it('skips blank lines and indexes sequentially', () => {
    const ex = parseExamples('{"a":1}\n\n\n{"b":2}');
    expect(ex.length).toBe(2);
    expect(ex.map(e => e.index)).toEqual([0, 1]);
  });

  it('truncates very long previews', () => {
    const long = JSON.stringify({ text: 'x'.repeat(500) });
    const ex = parseExamples(long);
    expect(ex[0].preview.length).toBeLessThanOrEqual(201);
    expect(ex[0].preview.endsWith('…')).toBe(true);
  });
});

describe('summarize', () => {
  it('counts accepted / rejected / unlabeled and progress', () => {
    const labels: Record<number, Label> = { 0: 'accept', 1: 'reject' };
    const s = summarize(labels, 4);
    expect(s).toMatchObject({ total: 4, accepted: 1, rejected: 1, unlabeled: 2 });
    expect(s.progressPct).toBe(50);
  });

  it('is 0% progress with no labels', () => {
    expect(summarize({}, 3).progressPct).toBe(0);
  });
});

describe('buildExport / buildReport', () => {
  const examples = parseExamples(DATA);
  const labels: Record<number, Label> = { 0: 'accept', 1: 'reject' };
  const notes: Record<number, string> = { 1: 'off-topic' };

  it('exports only accepted raw lines', () => {
    const out = buildExport(examples, labels, 'accept');
    expect(out).toBe(examples[0].raw);
    expect(out).not.toContain('Summarize');
  });

  it('exports only rejected raw lines', () => {
    const out = buildExport(examples, labels, 'reject');
    expect(out).toBe(examples[1].raw);
  });

  it('builds a report including labels and notes', () => {
    const report = buildReport(examples, labels, notes);
    const lines = report.split('\n').map(l => JSON.parse(l));
    expect(lines.length).toBe(2);
    const rejected = lines.find(l => l.label === 'reject');
    expect(rejected.note).toBe('off-topic');
    expect(rejected.line).toBe(2);
  });

  it('report omits unlabeled examples with no note', () => {
    const report = buildReport(examples, {}, {});
    expect(report).toBe('');
  });
});
