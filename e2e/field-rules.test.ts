// What calculator boxes accept (run.ts and field-rules.ts), on a made-up calculator.
import { describe, it, expect } from 'vitest';
import { clampOpts, outOfRange, emptyNumber, rangeProblem } from '../src/lib/toolkit/run';
import { fieldProblem } from '../src/lib/toolkit/field-rules';
import type { ToolDef } from '../src/lib/toolkit/types';

const def = { id: 't', name: 't', options: [
  { key: 'm.years', label: 'Years', type: 'number', default: 10, min: 1, max: 40 },
  { key: 'electronics-calculators--led.n', label: 'LEDs in series', type: 'number', default: 1, min: 1, max: 50 },
  { key: 'm.extra', label: 'Extra (optional)', type: 'number', default: '' },
  { key: 'm.r', label: 'Resistance (Ω)', type: 'text', default: '470' },
  { key: 'm.t', label: 'Temperature T (K)', type: 'text', default: '298' },
  { key: 'm.c', label: 'Initial temperature (°C)', type: 'text', default: '20' },
  { key: 'm.gain', label: 'Antenna gain (dBi)', type: 'text', default: '2' },
  { key: 'm.load', label: 'Load resistance (Ω, blank = none)', type: 'text', default: '' },
  { key: 'm.addr', label: 'Base address (hex)', type: 'text', default: '0x0800' },
] } as unknown as ToolDef;
const o = (patch: Record<string, unknown>) => ({ mode: 'm', 'm.years': 10, 'm.r': '470', 'm.t': '298', 'm.c': '20', 'm.gain': '2', 'm.load': '', 'm.addr': '0x0800', ...patch });

describe('number boxes', () => {
  it('say what the limit is, and the form shows no result until the value fits', () => {
    expect(outOfRange(def.options![0], 500)).toBe('The highest is 40.');
    expect(outOfRange(def.options![0], 0)).toBe('The lowest is 1.');
    expect(rangeProblem(def.options!, { 'm.years': 500 })).toBe('Years can be 40 at the highest.');
    expect(rangeProblem(def.options!, { 'm.years': 10 })).toBe('');
    // the calculation itself still keeps to the limits, so nothing can run away
    expect(clampOpts(def, o({ 'm.years': 500 }))['m.years']).toBe(40);
  });
  it('take whole numbers only for counts', () => {
    expect(outOfRange(def.options![1], 2.6)).toBe('Whole numbers only.');
    expect(rangeProblem([def.options![1]], { 'electronics-calculators--led.n': 2.6 })).toBe('LEDs in series takes whole numbers only.');
    expect(clampOpts(def, { 'electronics-calculators--led.n': 2.6 })['electronics-calculators--led.n']).toBe(3);
  });
  it('ask for a required box that was emptied, and leave optional ones', () => {
    const shown = [def.options![0], def.options![2]];
    expect(emptyNumber(shown, { 'm.years': '', 'm.extra': '' })?.key).toBe('m.years');
    expect(emptyNumber(shown, { 'm.years': 5, 'm.extra': '' })).toBeUndefined();
  });
});

describe('measurement boxes', () => {
  it('accept numbers with SI shorthand', () => { for (const r of ['470', '4.7k', '4k7', '10 kΩ', '1e3', '3,3']) expect(fieldProblem(def, o({ 'm.r': r })), r).toBe(''); });
  it('refuse negatives, letters, 0 K and below absolute zero', () => {
    expect(fieldProblem(def, o({ 'm.r': '-470' }))).toBe("Resistance (Ω) can't be negative.");
    expect(fieldProblem(def, o({ 'm.r': 'ten' }))).toBe('Enter a number for Resistance (Ω).');
    expect(fieldProblem(def, o({ 'm.t': '0' }))).toBe('Temperature T (K) must be above 0 K.');
    expect(fieldProblem(def, o({ 'm.c': '-300' }))).toBe('Initial temperature (°C) is below absolute zero (−273.15 °C).');
    expect(fieldProblem(def, o({ 'm.load': 'x' }))).toBe('Enter a number for Load resistance (Ω, blank = none).');
    expect(fieldProblem(def, o({ 'm.addr': '0xZZ' }))).toBe('Enter hex digits (0–9, A–F) for Base address (hex).');
  });
  it('allow negatives where they mean something', () => { expect(fieldProblem(def, o({ 'm.gain': '-3', 'm.c': '-40' }))).toBe(''); });
});
