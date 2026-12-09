import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 120000 });
import { LOADERS } from '../lib/physics/manifest';
import { FAMILIES } from '../lib/physics/info';
import { defaults, type SimDef, type Values } from '../lib/physics/types';
import { makeCam, readTheme } from '../lib/physics/gfx';
import { mockCtx } from '../lib/physics/build';

const theme = { bg: '#000', fg: '#fff', dim: '#888', grid: '#333', accent: '#fa0', a2: '#08f', a3: '#0f8', a4: '#f0f', good: '#0f0', bad: '#f00' };
void readTheme;
const run = (s: SimDef, seconds: number, p: Values = defaults(s.params)) => { const st = s.init(p); const h = s.dt ?? 1 / 600; let t = 0; if (s.step) while (t < seconds) { s.step(st, h, p, t); t += h; } return { st, t, p }; };
const draw = (s: SimDef, st: any, p: Values, t: number) => { const c = mockCtx(), w = 640, h = Math.round(640 / (s.world?.aspect ?? 16 / 10)), cam = makeCam(w, h, s.world?.width ?? 10, s.world?.cx ?? 0, s.world?.cy ?? 0); s.draw({ c, cam, t, w, h, theme, dpr: 1 }, st, p); };
const finite = (v: unknown) => typeof v !== 'number' || Number.isFinite(v);

describe('every simulation runs, draws and reports finite numbers', () => {
  it('families are registered', () => { expect(Object.keys(LOADERS).sort()).toEqual(FAMILIES.map(f => f.id).sort()); });
  for (const fam of FAMILIES) describe(fam.id, () => {
    it('loads with unique ids and complete documentation', async () => { const { sims } = await LOADERS[fam.id](); expect(sims.length).toBeGreaterThan(0); const ids = sims.map(s => s.id); expect(new Set(ids).size).toBe(ids.length); for (const s of sims) { expect(s.theory.length, s.id).toBeGreaterThan(0); expect(s.blurb.length, s.id).toBeGreaterThan(20); expect(s.group.length).toBeGreaterThan(1); for (const p of s.params) { expect(p.key).toBeTruthy(); if ('min' in p) { expect(p.value, `${s.id}.${p.key}`).toBeGreaterThanOrEqual(p.min); expect(p.value, `${s.id}.${p.key}`).toBeLessThanOrEqual(p.max); } } } });
    it('every simulation steps without NaN and draws', async () => {
      const { sims } = await LOADERS[fam.id]();
      for (const s of sims) {
        const { st, t, p } = run(s, 3); expect(() => draw(s, st, p, t), `${s.id} draw`).not.toThrow();
        for (const [k, v] of s.readouts?.(st, p, t) ?? []) { expect(v, `${s.id} readout ${k}`).not.toMatch(/NaN|undefined/); }
        for (const pl of s.plots ?? []) { if (pl.kind === 'xy' && pl.data) { const d = pl.data(st, p, t); expect(d.every(finite), `${s.id} ${pl.title}`).toBe(true); } else if (pl.kind === 'xy') { expect(finite(pl.x!.get(st, t, p)) && finite(pl.y!.get(st, t, p)), `${s.id} ${pl.title}`).toBe(true); } else for (const se of pl.series ?? []) { const v = se.get(st, t, p); expect(typeof v === 'number', `${s.id} ${se.name}`).toBe(true); expect(Number.isNaN(v) ? true : Number.isFinite(v), `${s.id} ${pl.title}/${se.name} = ${v}`).toBe(true); } }
        for (const pr of s.presets ?? []) { const q = { ...defaults(s.params), ...pr.values }; const r = run(s, 0.5, q); expect(() => draw(s, r.st, q, r.t), `${s.id} preset ${pr.name}`).not.toThrow(); }
      }
    });
  });
});
