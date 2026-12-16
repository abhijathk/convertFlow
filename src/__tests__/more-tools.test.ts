import { describe, expect, it } from 'vitest';
import { moreTools } from '../lib/toolkit/defs/more';
import { defaultOpts, runTool } from '../lib/toolkit/registry';

// Every mode of every tool added after the gap analysis runs on its own example and answers with something readable.
const skipModes = new Set<string>();
for (const t of moreTools.filter((x) => !x.custom)) { // interactive views have no text output to check
  describe(t.id, () => {
    const modes = t.modes?.map((m) => m.value) ?? [''];
    for (const m of modes) {
      if (skipModes.has(`${t.id}:${m}`)) continue;
      it(`${m || 'default'} runs on its example`, async () => {
        const opts = { ...defaultOpts(t), ...(m ? { mode: m } : {}) };
        const kind = (m && t.inputByMode?.[m]) || t.input;
        const input = kind === 'none' ? '' : (m ? t.examples?.[m] : undefined) ?? t.example ?? '';
        const input2 = (m ? t.examples2?.[m] : undefined) ?? t.example2 ?? '';
        const r = await runTool(t, input, opts, input2);
        const shown = (r.text ?? '').trim() || r.calc?.headline?.value || r.html || r.files?.length;
        expect(shown, `${t.id}/${m} gave no output`).toBeTruthy();
        expect(String(r.text ?? '')).not.toMatch(/undefined|NaN|\[object Object\]/);
      }, 30000);
    }
    it('has a name, description and keywords', () => {
      expect(t.name.length).toBeGreaterThan(5);
      expect(t.description.length).toBeGreaterThan(40);
      expect((t.keywords ?? []).length).toBeGreaterThan(5);
    });
  });
}
