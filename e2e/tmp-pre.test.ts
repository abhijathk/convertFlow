import { it } from 'vitest';
import { TOOL_META } from '../src/lib/toolkit/meta';
import { loadToolDef } from '../src/lib/toolkit/loader';
import { defaultOpts, runTool } from '../src/lib/toolkit/run';
import { FLAVOR, HIDDEN_TOOLS } from '../src/lib/flavor';
import { polyfill } from './shell-sweep';
it('x', async () => { polyfill(); let n = 0, kvOnly = 0, multi = 0, para = 0; const ex: string[] = [];
 for (const m of TOOL_META.filter(t => t.category === FLAVOR && !HIDDEN_TOOLS.includes(t.id))) { const d = await loadToolDef(m.id); if (d.custom && !d.modes?.length) continue;
  for (const mode of (d.modes ?? [{ value: '' }]).map(x => x.value)) { try { const r = await runTool(d, (mode && d.examples?.[mode]) ?? d.example ?? '', { ...defaultOpts(d), ...(mode ? { mode } : {}) }, (mode && d.examples2?.[mode]) ?? d.example2 ?? ''); if (r.calc || r.stats?.length || !r.text) continue; n++;
   const ls = r.text.split('\n').filter(l => l.trim()); const kv = ls.filter(l => /^\S.*?\S\s{3,}\S/.test(l) && !/\S\s{3,}\S.*\S\s{3,}\S/.test(l)).length; const mu = ls.filter(l => /\S\s{3,}\S.*\S\s{3,}\S/.test(l)).length;
   if (mu) { multi++; if (ex.length < 6) ex.push(`MULTI ${m.id}/${mode}:\n${r.text.slice(0, 300)}`); } else if (kv) kvOnly++; else { para++; if (ex.length < 8) ex.push(`PROSE ${m.id}/${mode} html=${!!r.html}:\n${r.text.slice(0, 260)}`); } } catch {} } }
 process.stdout.write(`PRE screens ${n}: kv ${kvOnly}, multi-column ${multi}, prose ${para}\n${ex.join('\n---\n')}\n`); });
