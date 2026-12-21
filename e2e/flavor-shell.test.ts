// End-to-end sweep of one section app's shell: every tool and every screen in it opens with its
// default values and gives a result. Run: FLAVOR=units npm run test:flavor
import { describe, it, expect } from 'vitest';
import { sweep } from './shell-sweep';

const flavor = process.env.FLAVOR || 'units';

describe(`${flavor}Flow app shell`, () => {
  it('every tool and screen gives a result', async () => {
    const r = await sweep(flavor);
    process.stdout.write(`\n${flavor}Flow: ${r.tools} tools, ${r.screens} screens checked, ${r.problems.length} problems${r.offline.length ? `, ${r.offline.length} online screen(s) showed the no-connection message` : ''}\n`);
    expect(r.tools).toBeGreaterThan(0);
    expect(r.problems).toEqual([]);
    expect(r.consoleErrors).toEqual([]);
  }, 900000);
});
