import { describe, it, expect } from 'vitest';
import { APP_DEFAULTS, unitPair, numberFormat, inchFraction, tidyValue, applyAppDefaults, secretResult, publicPart } from '../lib/app-settings';
import { LENGTH, VOLUME, MASS, TEMPERATURE, FUEL_ECONOMY, COOKING } from '../lib/toolkit/units-data';
import type { ToolOption } from '../lib/toolkit/types';

const S = APP_DEFAULTS;
describe('unitsFlow settings', () => {
  it('opens converters in your own system first', () => {
    expect(unitPair(LENGTH, S)).toEqual(['km', 'mi']);
    expect(unitPair(LENGTH, { ...S, system: 'imperial' })).toEqual(['mi', 'km']);
    expect(unitPair(TEMPERATURE, { ...S, system: 'imperial' })).toEqual(['F', 'C']);
    expect(unitPair(COOKING, S)).toEqual(['mL', 'cup']);
  });
  it('uses British gallons, pints and stone under Imperial UK', () => {
    const uk = { ...S, system: 'imperial' as const, imperial: 'uk' as const };
    expect(unitPair(VOLUME, uk)).toEqual(['igal', 'L']);
    expect(unitPair(FUEL_ECONOMY, uk)).toEqual(['mi/igal', 'L/100km']);
    expect(unitPair(MASS, uk)).toEqual(['st', 'kg']);
    expect(unitPair(VOLUME, { ...uk, imperial: 'us' })).toEqual(['gal', 'L']);
  });
  it('writes numbers the way you read them', () => {
    expect(numberFormat('1,234.5', 'en')).toBe('1,234.5');
    expect(numberFormat('1,234.5', 'eu')).toBe('1.234,5');
    expect(numberFormat('1,234,567.25', 'space')).toBe('1\u202f234\u202f567,25');
  });
  it('gives inch fractions to the nearest 1/16', () => {
    expect(inchFraction(0.375)).toBe('3/8');
    expect(inchFraction(2.5)).toBe('2 1/2');
    expect(inchFraction(3)).toBeNull();
    expect(inchFraction(1.0625)).toBe('1 1/16');
  });
});

describe('result values', () => {
  it('rounds money only when asked', () => {
    expect(tidyValue('$1,234.56', 'business', S)).toBe('$1,234.56');
    expect(tidyValue('$1,234.56', 'business', { ...S, money: 'whole' })).toBe('$1,234');
  });
  it('rounds molar mass to the chosen decimals', () => {
    expect(tidyValue('18.01528 g/mol', 'chemistry', S)).toBe('18.02 g/mol');
    expect(tidyValue('18.01528 g/mol', 'chemistry', { ...S, molarDecimals: 4 })).toBe('18.0153 g/mol');
    expect(tidyValue('44.0 g/mol', 'chemistry', S)).toBe('44.0 g/mol');
  });
  it('writes hex in the chosen style', () => {
    expect(tidyValue('0x1f', 'hardware', S)).toBe('0x1f');
    expect(tidyValue('0x1f', 'hardware', { ...S, hexStyle: 'h' })).toBe('1Fh');
    expect(tidyValue('0xFF and 0x10', 'hardware', { ...S, hexStyle: 'plain' })).toBe('FF and 10');
  });
});

describe('tool defaults', () => {
  const sel = (key: string, values: string[]): ToolOption => ({ key, label: key, type: 'select', default: values[0], choices: values.map(value => ({ value, label: value })) });
  it('fills invoices with your business and terms', () => {
    const o: Record<string, string | number | boolean> = { 'invoice.from': 'Your Business', 'invoice.date': '2027-01-04', 'invoice.due': '', 'invoice.notes': '' };
    applyAppDefaults('podcast-feed-and-invoice', 'invoice', o, { ...S, bizName: 'Acme Pty Ltd', taxNumber: 'ABN 12 345 678 901', terms: 30 }, []);
    expect(o['invoice.from']).toBe('Acme Pty Ltd\nABN 12 345 678 901');
    expect(o['invoice.due']).toBe('2027-02-03');
    expect(o['invoice.notes']).toBe('Payment due within 30 days. Thank you!');
  });
  it('starts the ideal gas law in your pressure unit, at one atmosphere', () => {
    const o: Record<string, string | number | boolean> = { 'ideal.pu': 'atm', 'ideal.p': '1' };
    applyAppDefaults('gas-laws', 'ideal', o, S, []);
    expect(o).toEqual({ 'ideal.pu': 'kPa', 'ideal.p': '101.325' });
  });
  it('picks your resistor series and wire sizes', () => {
    const o: Record<string, string | number | boolean> = { 'a.series': 'E6', 'awg.kind': 'awg' };
    applyAppDefaults('x', 'a', o, { ...S, series: 'E96' }, [sel('a.series', ['E6', 'E12', 'E24', 'E96']), sel('awg.kind', ['awg', 'dia', 'area'])]);
    expect(o).toEqual({ 'a.series': 'E96', 'awg.kind': 'area' });
  });
  it('opens the password screen with your usual password', () => {
    const o: Record<string, string | number | boolean> = { 'password.len': 20, 'password.syms': true };
    applyAppDefaults('password-generator', 'password', o, { ...S, pwLength: 32, pwSymbols: false }, []);
    expect(o).toEqual({ 'password.len': 32, 'password.syms': false });
  });
});

describe('securityFlow secrets', () => {
  it('knows which results are secrets and which parts are public', () => {
    expect(secretResult('password-generator', 'pin')).toBe(true);
    expect(secretResult('totp-generator', 'code')).toBe(false);
    expect(secretResult('totp-generator', 'new')).toBe(true);
    expect(publicPart('-----BEGIN PUBLIC KEY-----\nabc\n-----END PUBLIC KEY-----')).toBe(true);
    expect(publicPart('-----BEGIN PRIVATE KEY-----\nabc')).toBe(false);
  });
});

describe('molar mass columns', () => {
  it('rounds a value under a g/mol heading', () => {
    expect(tidyValue('18.015', 'chemistry', APP_DEFAULTS, false, 'Molar mass (g/mol)')).toBe('18.02');
    expect(tidyValue('18.015', 'chemistry', APP_DEFAULTS, true, 'Molar mass (g/mol)')).toBe('18.015');
    expect(tidyValue('11.2%', 'chemistry', APP_DEFAULTS, false, 'Composition')).toBe('11.2%');
  });
});
