// Runs every phone-app check for every Flow app: node scripts/test-all-flavors.mjs [section ...]
// The list comes from BRANDS in src/lib/flavor.ts, so a new app is checked as soon as it is branded.
// The rules these checks hold every app to are in docs/flow-app-standards.md.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const src = readFileSync('src/lib/flavor.ts', 'utf8');
const block = src.slice(src.indexOf('const BRANDS'), src.indexOf('};', src.indexOf('const BRANDS')));
const all = [...block.matchAll(/^\s+(\w+): \{ accent/gm)].map(m => m[1]);
const list = process.argv.slice(2).length ? process.argv.slice(2) : all;
const results = [];
for (const f of list) {
  console.log(`\n── ${f}Flow ──`);
  const r = spawnSync('npx', ['vitest', 'run', '-c', 'vitest.e2e.config.ts', 'e2e/'], { stdio: 'inherit', env: { ...process.env, FLAVOR: f } });
  results.push([f, r.status === 0]);
}
console.log('\n' + results.map(([f, ok]) => `${ok ? 'pass' : 'FAIL'}  ${f}Flow`).join('\n'));
console.log('Standards: docs/flow-app-standards.md');
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
