// End-to-end sweep of one section app's shell: every tool and every screen in it opens with its
// default values and gives a result, and every screen passes the phone readability check (phone-check.ts).
// Run: FLAVOR=units npm run test:flavor
import { describe, it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { sweep } from './shell-sweep';
import { examples } from './phone-check';

const flavor = process.env.FLAVOR || 'units';
const keyOf = (line: string) => line.split(/ (?:at|drawn at|needs|about|is|grid needs|grid scrolls|scrolls) /)[0];

describe(`${flavor}Flow app shell`, () => {
  it('every tool and screen gives a result and reads well on a phone', async () => {
    const r = await sweep(flavor);
    process.stdout.write(`\n${flavor}Flow: ${r.tools} tools, ${r.screens} screens checked, ${r.problems.length} problems${r.offline.length ? `, ${r.offline.length} online screen(s) showed the no-connection message` : ''}\n`);
    const ph = r.phone; const n = ph.text.size + ph.wide.size + ph.tap.size;
    const dump = (k: 'text' | 'wide' | 'tap' | 'notes', head: string) => {
      if (!ph[k].size) return;
      process.stdout.write(`  ${head} (${ph[k].size}):\n`);
      for (const [line, where] of ph[k]) {
        const ex = examples.get(keyOf(line));
        process.stdout.write(`    - ${line}${ex ? ` ("${ex}")` : ''} | ${where.slice(0, 3).join('; ')}${where.length > 3 ? ` +${where.length - 3} more` : ''}\n`);
      }
    };
    process.stdout.write(`${flavor}Flow screens showing: ${Object.entries(r.shown).map(([k, v]) => `${k} ${v}`).join(', ')}\n`);
    process.stdout.write(`${flavor}Flow phone check: ${n} problem(s)\n`);
    dump('text', 'Text too small'); dump('wide', 'Wider than the screen'); dump('tap', 'Tap target too small'); dump('notes', 'Notes');
    if (process.env.REPORT_JSON) writeFileSync(process.env.REPORT_JSON, JSON.stringify({ text: [...ph.text], wide: [...ph.wide], tap: [...ph.tap], notes: [...ph.notes] }, null, 1));
    expect(r.tools).toBeGreaterThan(0);
    expect(r.problems).toEqual([]);
    expect(r.consoleErrors).toEqual([]);
    expect({ text: [...ph.text.keys()], wide: [...ph.wide.keys()], tap: [...ph.tap.keys()] }).toEqual({ text: [], wide: [], tap: [] });
  }, 900000);
});
