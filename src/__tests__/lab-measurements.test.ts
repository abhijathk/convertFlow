import { expect, it } from 'vitest';
import { chromatography, materials } from '../lib/toolkit/defs/lab-measurements';

for (const [tool, mode, expected] of [
  [chromatography, 'tlc', 0.4], [chromatography, 'resolution', 1.5], [chromatography, 'plates', 10000],
  [materials, 'elastic', 198.9], [materials, 'wire', 1.689e-8], [materials, 'expansion', 12],
] as const) {
  it(mode, async () => {
    const opts = Object.fromEntries(tool.options!.map(o => [o.key, o.default]));
    const result = await tool.run('', { ...opts, mode });
    if (typeof result === 'string') throw new Error(result);
    const value = result.calc!.headline!.value.replace(' × 10^', 'e').replace('−', '-');
    expect(parseFloat(value) / expected).toBeCloseTo(1, 3);
  });
}
it('rejects inconsistent readings', () => {
  expect(() => chromatography.run('', { mode: 'tlc', 'tlc.spot': 8, 'tlc.front': 7 })).toThrow(/front/);
  expect(() => materials.run('', { mode: 'wire', 'wire.resistance': 0 })).toThrow(/positive/);
});
