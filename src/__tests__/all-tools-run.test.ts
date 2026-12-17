import { describe, expect, it } from 'vitest';
import { ALL_TOOLS, defaultOpts, runTool } from '../lib/toolkit/registry';

// Every tool that takes text or options runs on its own example (or defaults) and produces something readable.
// text-encryption needs a password the example cannot hold; image-maker needs a real canvas (checked in the browser sweep).
const skip = new Set(['text-encryption', 'image-maker', 'pgp-tools']); // pgp-tools is covered by pgp-core.test.ts (openpgp needs a real Uint8Array realm)
const runnable = ALL_TOOLS.filter((t) => !t.custom && t.input !== 'files' && !skip.has(t.id));

describe('every runnable tool', () => {
  it('has tools to test', () => expect(runnable.length).toBeGreaterThan(150));
  for (const t of runnable) {
    it(`${t.id} runs on its example`, async () => {
      const input = t.input === 'none' ? '' : (t.example ?? '');
      const r = await runTool(t, input, defaultOpts(t), t.example2 ?? '');
      const shown = (r.text ?? '').trim() || r.calc?.headline?.value || r.calc?.tables?.length || r.html || r.files?.length || r.audio;
      // A tool with no example may legitimately wait for input; one with an example must answer.
      if (t.example || t.input === 'none') expect(shown, `${t.id} gave no output`).toBeTruthy();
      expect(String(r.text ?? '')).not.toMatch(/undefined|NaN|\[object Object\]/);
    }, 60000);
  }
});
