import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 60000 });
import { GROUPS, STEPS, findRoutes, stepsFrom, stepsTo, MECHANISMS, NAMED } from '../lib/toolkit/chem-synth';
import { parseMolecule } from '../lib/toolkit/chem-ocl';
describe('synthesis planner', () => {
  it('every step uses a known group', () => { const ids = new Set(GROUPS.map(g => g[0])); for (const s of STEPS) { expect(ids.has(s.from), s.from).toBe(true); expect(ids.has(s.to), s.to).toBe(true); expect(s.reagent.length).toBeGreaterThan(2); } expect(STEPS.length).toBeGreaterThan(65); expect(NAMED.length).toBeGreaterThanOrEqual(20); });
  it('finds routes', () => { const r = findRoutes('alkene', 'acid', 4); expect(r.length).toBeGreaterThan(0); expect(r[0][0].from).toBe('alkene'); expect(r[0].at(-1)!.to).toBe('acid'); for (const route of r) for (let i = 1; i < route.length; i++) expect(route[i].from).toBe(route[i - 1].to); expect(findRoutes('alkane', 'amine').length).toBeGreaterThan(0); expect(findRoutes('alkane', 'alkane')).toEqual([]); expect(stepsFrom('alkene').length).toBeGreaterThan(3); expect(stepsTo('ester').length).toBeGreaterThan(1); });
});
describe('mechanisms', () => { it('has valid SMILES in every step', async () => { expect(MECHANISMS.length).toBeGreaterThanOrEqual(10); for (const m of MECHANISMS) { expect(m.steps.length).toBeGreaterThanOrEqual(3); for (const s of m.steps) for (const smi of s.smiles) { await expect(parseMolecule(smi), `${m.id}: ${smi}`).resolves.toBeTruthy(); } } }); });
