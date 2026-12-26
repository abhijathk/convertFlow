// Every box in every tool (all present and future Flow apps share these definitions) asks for the right keys.
import { describe, it, expect } from 'vitest';
import { keyboardFor, fieldProblem } from '../lib/toolkit/field-rules';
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
  it('a letter ring size is accepted', () => {
    const def = { id: 'x', name: 'x', options: [{ key: 'rings.v', type: 'text', label: 'Size', default: '7' }] } as never;
    expect(fieldProblem(def, { mode: 'rings', 'rings.v': 'N½' })).toBe('');
  });
  it('boxes that can hold letters keep the phone keyboard', () => {
    expect(k({ label: 'Size', default: '7' }).pad).toBeNull(); // UK and Australian ring sizes are letters
    expect(k({ label: 'Number (e.g. 0.1, -2.5e10, inf, nan) or hex bits (0x3F800000)', default: '0.1' }).pad).toBeNull();
    expect(k({ label: 'Register value (hex 0x…, binary 0b… or decimal)', default: '0x1234' }).pad).toBeNull();
    expect(k({ label: 'Salt (e.g. AgCl)', default: 'AgCl' }).pad).toBeNull();
    expect(k({ label: 'Ksp (blank = table)', default: '' }).pad).toBeNull();
  });
  it('number boxes that may be left blank still get the keypad', () => {
    expect(k({ label: 'V₂ (blank = unknown)', default: '' }).pad).toBe('measure');
    expect(k({ label: 'Current (A)', default: '' })).toMatchObject({ pad: 'measure' });
    expect(k({ label: 'Current (A)', default: '' }).extra).toContain('m');
    expect(k({ label: 'Load resistance (Ω, blank = none)', default: '' }).extra).toContain('k');
  });
  it('SI prefixes only where the quantity takes them, and no minus on a ratio, target voltage or code', () => {
    expect(k({ label: 'Diagonal size (inches)', default: '27' }).extra).toEqual([]);
    expect(k({ label: 'Switching frequency (Hz)', default: '500k' }).extra).toContain('k');
    expect(k({ label: 'Target voltage (V)', default: '2.5' }).sign).toBe(false);
    expect(k({ label: 'Vout ÷ Vin (divider)', default: '0.5' }).sign).toBe(false);
    expect(k({ label: 'Code or value', default: '104' })).toMatchObject({ pad: 'measure', sign: false });
    expect(k({ label: 'Code or value', default: '104' }).extra).toContain('n');
  });
  it('every text box that holds a plain number or shorthand gets a keypad', () => {
    for (const o of all.filter(o => o.type === 'text' && /^\s*\d+(\.\d+)?\s*[pnuµmkMG]?\s*$/.test(String(o.default ?? '')) && !/^(number-systems|hex-tools|digital-design--seg)/.test(o.key) && !/hex|date|time|year|name|pattern|quotient|ksp|^size$/i.test(o.label ?? '')))
      expect(keyboardFor(o).pad, `${o.key} ${o.label}`).not.toBeNull();
  });
});
