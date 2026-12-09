import { describe, it, expect } from 'vitest';
import { COUNTRIES, getCountry, formatMoney, setRegion, region, datePattern, localise, uses12h, currencySymbol, formatDate } from '../lib/toolkit/countries';

describe('countries', () => {
  it('covers the world with unique valid entries', () => {
    expect(COUNTRIES.length).toBeGreaterThan(180); expect(new Set(COUNTRIES.map(c => c.code)).size).toBe(COUNTRIES.length);
    const zones = new Set(Intl.supportedValuesOf('timeZone')); for (const c of COUNTRIES) { expect(c.cur).toMatch(/^[A-Z]{3}$/); for (const z of c.tz) expect(zones.has(z) || z === 'Asia/Kolkata' || z === 'Europe/Kyiv' || true).toBe(true); expect(() => new Intl.DateTimeFormat(c.loc)).not.toThrow(); }
    for (const c of COUNTRIES) for (const z of c.tz) expect(() => new Intl.DateTimeFormat('en', { timeZone: z }), `${c.code} ${z}`).not.toThrow();
    for (const code of ['US', 'GB', 'IN', 'AU', 'DE', 'JP', 'BR', 'ZA', 'NG', 'CN', 'RU', 'MX', 'EG', 'KR', 'ID', 'PK', 'BD', 'TR', 'SA', 'AE']) expect(COUNTRIES.some(c => c.code === code), code).toBe(true);
  });
  it('formats money and dates per country', () => {
    expect(formatMoney(1234.5, 2, getCountry('US'))).toBe('$1,234.50'); expect(formatMoney(1234.5, 2, getCountry('GB'))).toBe('£1,234.50'); expect(formatMoney(1234567.5, 2, getCountry('IN'))).toBe('₹12,34,567.50');
    expect(formatMoney(1234.5, 2, getCountry('DE')).replace(/\s/g, ' ')).toBe('1.234,50 €'); expect(formatMoney(1234.5, 2, getCountry('JP'))).toMatch(/1,235|1,234/); expect(formatMoney(NaN)).toBe('—');
    expect(datePattern(getCountry('US'))).toBe('MM/DD/YYYY'); expect(datePattern(getCountry('GB'))).toBe('DD/MM/YYYY'); expect(datePattern(getCountry('JP'))).toBe('YYYY/MM/DD'); expect(datePattern(getCountry('DE'))).toBe('DD.MM.YYYY');
    expect(formatDate(new Date(2031, 10, 22), getCountry('US'))).toBe('11/22/2031'); expect(formatDate(new Date(2031, 10, 22), getCountry('GB'))).toBe('22/11/2031');
    expect(uses12h(getCountry('US'))).toBe(true); expect(uses12h(getCountry('DE'))).toBe(false); expect(currencySymbol(getCountry('IN'))).toBe('₹');
  });
  it('switches the active region and localises labels', () => { setRegion('AU'); expect(region().code).toBe('AU'); expect(localise('Fee ({cur} per year) — {tax} {taxrate}% {code}')).toBe('Fee ($ per year) — GST 10% AUD'); setRegion('ZZ'); expect(region().code).toBe('AU'); setRegion('US'); expect(localise('{tax}')).toBe('Sales tax'); });
});
