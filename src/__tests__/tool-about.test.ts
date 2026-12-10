import { describe, it, expect } from 'vitest';
import { TOOL_ABOUT } from '../lib/toolkit/about';
import { TOOL_META } from '../lib/toolkit/meta.generated';

describe('every tool explains itself', () => {
  it('has an About paragraph of a sensible length for each tool, and none for tools that do not exist', () => {
    const ids = new Set(TOOL_META.map(t => t.id));
    expect(TOOL_META.filter(t => !TOOL_ABOUT[t.id]).map(t => t.id)).toEqual([]);
    expect(Object.keys(TOOL_ABOUT).filter(k => !ids.has(k))).toEqual([]);
    for (const [id, text] of Object.entries(TOOL_ABOUT)) { const w = text.trim().split(/\s+/).length; expect(w, id).toBeGreaterThanOrEqual(20); expect(w, id).toBeLessThanOrEqual(80); expect(text, id).toMatch(/[.)]$/); }
  });
});
