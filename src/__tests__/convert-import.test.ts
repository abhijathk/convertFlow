import { describe, it, expect } from 'vitest';
import {
  looksLikeJsonlDataset,
  jsonToJsonl,
  datasetJsonlFromFile,
  fileToConversationalJsonl,
} from '../lib/convert-import';

const JSONL_DATASET = [
  '{"messages":[{"role":"user","content":"What is 2+2?"},{"role":"assistant","content":"4"}]}',
  '{"messages":[{"role":"user","content":"Capital of France?"},{"role":"assistant","content":"Paris"}]}',
].join('\n');

describe('looksLikeJsonlDataset', () => {
  it('accepts line-delimited JSON objects', () => {
    expect(looksLikeJsonlDataset(JSONL_DATASET)).toBe(true);
  });

  it('tolerates blank lines between records', () => {
    expect(looksLikeJsonlDataset(JSONL_DATASET.replace('\n', '\n\n'))).toBe(true);
  });

  it('rejects prose', () => {
    expect(looksLikeJsonlDataset('This is a plain markdown document.\nWith two lines.')).toBe(false);
  });

  it('rejects mixed content (one bad line poisons the file)', () => {
    expect(looksLikeJsonlDataset(JSONL_DATASET + '\nnot json')).toBe(false);
  });

  it('rejects JSON scalar/array lines', () => {
    expect(looksLikeJsonlDataset('42\n"str"')).toBe(false);
    expect(looksLikeJsonlDataset('[1,2,3]')).toBe(false);
  });

  it('rejects empty input', () => {
    expect(looksLikeJsonlDataset('')).toBe(false);
    expect(looksLikeJsonlDataset('\n\n')).toBe(false);
  });
});

describe('jsonToJsonl', () => {
  it('converts a JSON array of records to one line per record', () => {
    const out = jsonToJsonl('[{"a":1},{"b":2}]');
    expect(out).toBe('{"a":1}\n{"b":2}');
  });

  it('converts a single JSON object to one line', () => {
    expect(jsonToJsonl('{\n  "a": 1\n}')).toBe('{"a":1}');
  });

  it('returns null for arrays holding non-records', () => {
    expect(jsonToJsonl('[1,2,3]')).toBeNull();
    expect(jsonToJsonl('[[1],[2]]')).toBeNull();
  });

  it('returns null for empty arrays, scalars, and invalid JSON', () => {
    expect(jsonToJsonl('[]')).toBeNull();
    expect(jsonToJsonl('42')).toBeNull();
    expect(jsonToJsonl('not json')).toBeNull();
  });
});

describe('datasetJsonlFromFile', () => {
  it('returns normalized content for a .jsonl dataset', () => {
    const out = datasetJsonlFromFile('train.jsonl', JSONL_DATASET + '\n\n');
    expect(out).toBe(JSONL_DATASET);
  });

  it('returns null for a .jsonl file holding prose', () => {
    expect(datasetJsonlFromFile('notes.jsonl', 'just some text')).toBeNull();
  });

  it('converts a .json array file', () => {
    expect(datasetJsonlFromFile('data.json', '[{"a":1}]')).toBe('{"a":1}');
  });

  it('returns null for other extensions so they go through chunk + template', () => {
    expect(datasetJsonlFromFile('doc.md', JSONL_DATASET)).toBeNull();
    expect(datasetJsonlFromFile('doc.txt', JSONL_DATASET)).toBeNull();
  });
});

describe('fileToConversationalJsonl', () => {
  it('wraps document text in the qa template', () => {
    const out = fileToConversationalJsonl('Some passage of text.', 'qa', 'You are helpful.', 512);
    const lines = out.split('\n');
    expect(lines.length).toBeGreaterThan(0);
    const first = JSON.parse(lines[0]);
    expect(first.messages[0]).toEqual({ role: 'system', content: 'You are helpful.' });
    expect(first.messages[1].role).toBe('user');
    expect(first.messages[1].content).toContain('Some passage');
    expect(first.messages[2]).toEqual({ role: 'assistant', content: '' });
  });
});
