import { describe, it, expect } from 'vitest';
import { ALL_TOOLS, defaultOpts, runTool } from '../lib/toolkit/registry';

const ids = ['digital-embedded', 'circuit-design', 'components-wiring', 'power-batteries', 'rf-signals', 'pc-hardware'];
describe('hardware tools run with their defaults', () => {
  for (const id of ids) {
    const def = ALL_TOOLS.find(t => t.id === id)!;
    it(`${id} is registered under hardware`, () => { expect(def.category).toBe('hardware'); expect(def.modes!.length).toBeGreaterThanOrEqual(2); });
    for (const m of def.modes!) it(`${id} → ${m.value}`, async () => {
      const r = await runTool(def, def.examples?.[m.value] ?? '', { ...defaultOpts(def), mode: m.value });
      expect(r.text.length).toBeGreaterThan(5); expect(r.text).not.toMatch(/\bNaN\b|undefined|Infinity/); if (def.aboutByMode) expect(def.aboutByMode[m.value]?.text.length ?? 0, `${id}.${m.value} about`).toBeGreaterThan(1);
    });
  }
  const run = (id: string, mode: string, o: Record<string, unknown>, input = '') => { const full = `${id}--${mode}`, def = ALL_TOOLS.find(t => t.modes?.some(m => m.value === full))!; return runTool(def, input, { ...defaultOpts(def), mode: full, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`${full}.${k}`, v])) }); };
  it('known answers', async () => {
    expect((await run('number-systems', 'convert', { value: '255', width: '8' })).text).toMatch(/Hexadecimal\s+0xFF/);
    expect((await run('number-systems', 'convert', { value: '0xFF', width: '8' })).text).toMatch(/As signed \(two’s complement\)\s+-1/);
    expect((await run('number-systems', 'twos', { dir: 'toBits', value: '-100', width: '8' })).text).toMatch(/1001 1100/);
    expect((await run('number-systems', 'float', { dir: 'toBits', value: '0.1', fmt: 'single' })).text).toMatch(/0x3DCCCCCD/);
    expect((await run('number-systems', 'bitwise', { a: '0xF0F0', b: '0x0FF0', op: 'xor', width: '16' })).text).toMatch(/0xFF00/);
    expect((await run('electronics-calculators', 'ohm', { v: '12', i: '', r: '470', p: '' })).text).toMatch(/Current\s+25\.53 mA/);
    expect((await run('electronics-calculators', 'rcode', { dir: 'val', n: '4', b1: 'yellow', b2: 'violet', b3: 'red', b4: 'gold' })).text).toMatch(/Resistance\s+4\.7 kΩ/);
    expect((await run('electronics-calculators', 'rcode', { dir: 'bands', n: '4', value: '4.7k', tol: 'gold' })).text).toMatch(/yellow · violet · red · gold/);
    expect((await run('electronics-calculators', 'led', { vs: 5, vf: 2, ma: 20, n: 1, series: 'E12' })).text).toMatch(/Resistor needed\s+150 Ω/);
    expect((await run('hex-tools', 'crc', { kind: 'text', enc: 'utf8', algo: '10' }, '123456789')).text).toMatch(/0xCBF43926/);
    expect((await run('hex-tools', 'text', { dir: 'h2t', enc: 'utf8' }, '48 65 6C 6C 6F')).text).toBe('Hello');
    expect((await run('computer-hardware-calculators', 'raid', { level: '5', disks: 4, size: 4, rate: 1 })).text).toMatch(/Usable capacity\s+12 TB/);
    await expect(run('electronics-calculators', 'ohm', { v: '12', i: '', r: '', p: '' })).rejects.toThrow(/any two/);
    await expect(run('hex-tools', 'text', { dir: 'h2t', enc: 'utf8' }, 'xyz')).rejects.toThrow(/hex digit/);
  });
});
