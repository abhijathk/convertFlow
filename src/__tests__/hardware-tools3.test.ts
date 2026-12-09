import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 30000 });
import { pe, hardwareTools3 } from '../lib/toolkit/defs/hardware3';
import { runTool, defaultOpts } from '../lib/toolkit/registry';

describe('engineering notation parser', () => {
  it('parses suffixes', () => { const c = (s: string, v: number) => expect(pe(s)).toBeCloseTo(v, 12); c('4700', 4700); c('4.7k', 4700); c('4k7', 4700); c('2M2', 2.2e6); c('100n', 1e-7); c('10u', 1e-5); c('10µF', 1e-5); c('1e-6', 1e-6); c('16M', 16e6); c('16MHz', 16e6); c('2.2 kΩ', 2200); c('10m', 0.01); c('5V', 5); c('1meg', 1e6); c('12p', 1.2e-11); c('0.5', 0.5); expect(() => pe('abc')).toThrow(/valid/); expect(() => pe('')).toThrow(); });
});
describe('merged hardware tools run', () => {
  it('every mode of every tool runs with its defaults', async () => { let n = 0; for (const t of hardwareTools3) for (const m of t.modes ?? [{ value: '' }]) { const o = { ...defaultOpts(t), ...(t.modes ? { mode: m.value } : {}) }; const r: any = await runTool(t, t.examples?.[m.value] ?? '', o); expect(r, `${t.id}/${m.value}`).toBeTruthy(); n++; } expect(n).toBeGreaterThan(20); });
  it('computes known answers', async () => {
    const T = (id: string) => hardwareTools3.find(t => t.id === id)!;
    const logic: any = await runTool(T('digital-design'), 'AB + A!B', { mode: 'logic', 'logic.style': 'and' }); expect(logic.text).toMatch(/Minimal sum of products: A\n/);
    const buck: any = await runTool(T('power-design'), '', { mode: 'conv', 'conv.type': 'buck', 'conv.vin': '12', 'conv.vout': '5', 'conv.iout': '2', 'conv.f': '500k', 'conv.ripple': 30, 'conv.vr': '0.05' }); expect(buck.text).toMatch(/41\.7%/);
    const baud: any = await runTool(T('mcu-timing'), '', { mode: 'baud', 'baud.fclk': '16M', 'baud.baud': '115200', 'baud.os': '16' }); expect(baud.text).toMatch(/-3\.55%/);
    const cap: any = await runTool(T('component-tools'), '', { mode: 'codes', 'codes.type': 'cap', 'codes.code': '473K' }); expect(cap.text).toMatch(/47 nF/); expect(cap.text).toMatch(/±10%/);
    const hex: any = await runTool(T('digital-design'), ':10010000214601360121470136007EFE09D2190140\n:00000001FF', { mode: 'ihexParse' }); expect(hex.text).toMatch(/All checksums are valid/);
    const ref: any = await runTool(T('hardware-reference'), 'SDA', { mode: 'ref', 'ref.table': 'rpi' }); expect(ref.text).toMatch(/GPIO2/);
    await expect(runTool(T('power-design'), '', { mode: 'conv', 'conv.type': 'buck', 'conv.vin': '3', 'conv.vout': '5', 'conv.iout': '1', 'conv.f': '500k', 'conv.ripple': 30, 'conv.vr': '0.05' })).rejects.toThrow(/lower than Vin/);
  });
});

import { hardwareFinal } from '../lib/toolkit/defs/hardware-all';
describe('merged hardware section', () => {
  it('has a small grouped set and every mode runs', async () => {
    expect(hardwareFinal.length).toBeLessThanOrEqual(8); expect(new Set(hardwareFinal.map(t => t.id)).size).toBe(hardwareFinal.length); let n = 0;
    for (const t of hardwareFinal) for (const m of t.modes!) { expect(m.group || t.id === 'hardware-reference', `${t.id}/${m.value}`).toBeTruthy(); if (t.aboutByMode) expect(t.aboutByMode[m.value], `${t.id}/${m.value}`).toBeTruthy(); const o = { ...defaultOpts(t), mode: m.value }; const r: any = await runTool(t, t.examples?.[m.value] ?? '', o); expect(r, `${t.id}/${m.value}`).toBeTruthy(); n++; }
    expect(n).toBeGreaterThan(55);
    const all = hardwareFinal.flatMap(t => t.modes!.map(m => m.value)); expect(new Set(all).size).toBe(all.length);
  });
});
