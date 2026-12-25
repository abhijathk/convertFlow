// Runs every calculator in a section app with its defaults and with edge values (0, negative, very large, empty)
// and reports results that show NaN, Infinity, undefined or a raw crash instead of a readable message.
import { describe, it, expect } from 'vitest';
import { TOOL_META } from '../src/lib/toolkit/meta';
import { loadToolDef } from '../src/lib/toolkit/loader';
import { defaultOpts, runTool, emptyNumber } from '../src/lib/toolkit/run';
import { HIDDEN_TOOLS, HIDDEN_MODES, FLAVOR } from '../src/lib/flavor';
import { polyfill } from './shell-sweep';

const flavor = process.env.FLAVOR || 'units';
const BAD = /\bNaN\b(?!₃)|\bundefined\b|Infinity|\[object |\bnull\b/;
const flat = (o: unknown): string => JSON.stringify(o, (k, v) => (v instanceof Blob ? '[blob]' : v));

describe(`${flavor}Flow logic fuzz`, () => {
  it('no NaN, Infinity, undefined or crash in any calculator', async () => {
    polyfill();
    const out: string[] = [];
    for (const m of TOOL_META.filter(t => t.category === FLAVOR && !HIDDEN_TOOLS.includes(t.id))) {
      const d = await loadToolDef(m.id);
      if (d.custom && !d.modes?.length) continue;
      const modes = d.modes?.length ? d.modes.map(x => x.value).filter(v => !(HIDDEN_MODES[m.id] ?? []).includes(v)) : [''];
      for (const mode of modes) {
        const base = { ...defaultOpts(d), ...(mode ? { mode } : {}) };
        const input = (mode && d.examples?.[mode]) ?? d.example ?? '';
        const input2 = (mode && d.examples2?.[mode]) ?? d.example2 ?? '';
        const nums = (d.options ?? []).filter(o => o.type === 'number' && (!mode || o.key.startsWith(mode + '.')));
        const cases: [string, Record<string, unknown>, string][] = [['defaults', {}, input]];
        for (const o of nums) for (const v of [0, -5, 1e12, '']) cases.push([`${o.key}=${v}`, { [o.key]: v }, input]);
        if (d.input === 'text' || d.input === 'two' || !d.input) cases.push(['empty input', {}, '']);
        for (const [label, patch, inp] of cases) {
          if (process.env.TRACE) process.stdout.write(`TRACE ${m.id} ${mode} ${label}\n`);
          // the form asks for a value instead of running when a number box is empty (MobileShell)
          if (emptyNumber(nums, { ...base, ...patch })) continue;
          try {
            const r = await Promise.race([runTool(d, inp, { ...base, ...patch }, input2), new Promise<never>((_, no) => setTimeout(() => no(new Error('TIMEOUT')), 4000))]);
            const s = flat({ t: r.text, c: r.calc, s: r.stats, h: r.html?.replace(/<[^>]+>/g, ' ') });
            const hit = s.match(BAD);
            if (hit) { const i = s.indexOf(hit[0]); out.push(`${m.id} › ${mode || '-'} [${label}]: shows "${hit[0]}" …${s.slice(Math.max(0, i - 80), i + 40)}…`); }
          } catch (e) {
            const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
            if (/TypeError|RangeError|ReferenceError|TIMEOUT|undefined|NaN|Cannot read/.test(msg)) out.push(`${m.id} › ${mode || '-'} [${label}]: crash ${msg}`);
          }
        }
      }
    }
    process.stdout.write(`\n${flavor}Flow fuzz findings (${out.length}):\n${out.map(x => '  - ' + x).join('\n')}\n`);
    expect(out).toEqual([]);
  }, 900000);
});
