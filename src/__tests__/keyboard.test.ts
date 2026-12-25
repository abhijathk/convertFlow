// Every box in every tool (all present and future Flow apps share these definitions) asks for the right keys.
import { describe, it, expect } from 'vitest';
import { keyboardFor } from '../lib/toolkit/field-rules';
import { ALL_TOOLS } from '../lib/toolkit/registry';
import type { ToolOption } from '../lib/toolkit/types';

const all: ToolOption[] = ALL_TOOLS.flatMap(t => t.options ?? []);
const k = (o: Partial<ToolOption>) => keyboardFor({ key: 'x', type: 'text', ...o } as ToolOption);

describe('keys for each box', () => {
  it('number boxes get a number pad, whole-number boxes no point', () => {
    for (const o of all.filter(o => o.type === 'number')) expect(['decimal', 'whole'], o.key).toContain(keyboardFor(o).pad);
    expect(keyboardFor({ key: 'computer-hardware-calculators--uart.bytes', type: 'number', label: 'Bytes' } as ToolOption).pad).toBe('whole');
  });
  it('minus only where a value can be negative', () => {
    expect(k({ type: 'number', label: 'Home price', min: 0 }).sign).toBe(false);
    expect(k({ type: 'number', label: 'Resistance (Ω)' }).sign).toBe(false);
    expect(k({ type: 'number', label: 'Temperature change (°C)' }).sign).toBe(true);
    expect(k({ type: 'number', label: 'Rate per year (%)', min: -50 }).sign).toBe(true);
  });
  it('hex boxes get A–F, measurement boxes get SI prefixes, names get the phone keyboard', () => {
    expect(k({ label: 'Identifier (hex)', default: '123' }).pad).toBe('hex');
    expect(k({ label: 'Data bytes (hex, up to 8)', default: '11 22 33 44' }).extra).toContain(' ');
    expect(k({ label: 'Capacitance (F)', default: '10n' })).toMatchObject({ pad: 'measure', sign: false });
    expect(k({ label: 'Capacitance (F)', default: '10n' }).extra).toContain('n');
    expect(k({ label: 'Resistance (e.g. 470, 4.7k, 2M2)', default: '4k7' }).extra).toContain('R');
    expect(k({ label: 'Client name', default: '' })).toMatchObject({ pad: null, caps: 'sentences' });
  });
  it('every text box that holds a plain number or shorthand gets a keypad', () => {
    for (const o of all.filter(o => o.type === 'text' && /^\s*\d+(\.\d+)?\s*[pnuµmkMG]?\s*$/.test(String(o.default ?? '')) && !/^(number-systems|hex-tools|digital-design--seg)/.test(o.key) && !/hex|date|time|year|name|pattern/i.test(o.label ?? '')))
      expect(keyboardFor(o).pad, `${o.key} ${o.label}`).not.toBeNull();
  });
});
