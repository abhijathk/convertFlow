import { describe, it, expect } from 'vitest';
import { parseDate, parseTime, parseDateTime, dateOrder, offsetMin, fmtOffset, zonedToUtc, isDst, nextTransition, showTime, ALL_ZONES, cityOf } from '../lib/toolkit/dateio';
import { getCountry } from '../lib/toolkit/countries';

describe('date input follows the country', () => {
  it('orders', () => { expect(dateOrder(getCountry('US'))).toBe('mdy'); expect(dateOrder(getCountry('GB'))).toBe('dmy'); expect(dateOrder(getCountry('JP'))).toBe('ymd'); });
  it('parses numeric, ISO and named dates', () => { expect(parseDate('22/11/2031', 'dmy')).toEqual({ y: 2031, m: 11, d: 22 }); expect(parseDate('11/22/2031', 'mdy')).toEqual({ y: 2031, m: 11, d: 22 }); expect(parseDate('2031-11-22', 'dmy')).toEqual({ y: 2031, m: 11, d: 22 }); expect(parseDate('22 Nov 2031')).toEqual({ y: 2031, m: 11, d: 22 }); expect(parseDate('November 22, 2031')).toEqual({ y: 2031, m: 11, d: 22 }); expect(parseDate('31/02/2031', 'dmy')).toBeNull(); expect(parseDate('hello')).toBeNull(); expect(parseDate('5.3.24', 'dmy')).toEqual({ y: 2024, m: 3, d: 5 }); });
  it('parses times', () => { expect(parseTime('14:30')).toEqual({ h: 14, min: 30 }); expect(parseTime('2:30 pm')).toEqual({ h: 14, min: 30 }); expect(parseTime('12 am')).toEqual({ h: 0, min: 0 }); expect(parseTime('12:15pm')).toEqual({ h: 12, min: 15 }); expect(parseTime('25:00')).toBeNull(); expect(parseTime('13pm')).toBeNull(); });
  it('parses date + time together', () => { expect(parseDateTime('22/11/2031 14:30', 'dmy')).toEqual({ y: 2031, m: 11, d: 22, h: 14, min: 30 }); expect(parseDateTime('2031-11-22T09:05', 'mdy')).toEqual({ y: 2031, m: 11, d: 22, h: 9, min: 5 }); expect(parseDateTime('11/22/2031 2:30 PM', 'mdy')).toEqual({ y: 2031, m: 11, d: 22, h: 14, min: 30 }); expect(parseDateTime('22/11/2031', 'dmy')).toEqual({ y: 2031, m: 11, d: 22, h: 0, min: 0 }); expect(parseDateTime('nonsense')).toBeNull(); });
});
describe('time zones', () => {
  it('offsets, DST and conversions', () => {
    const jul = new Date(Date.UTC(2031, 6, 1, 12)), jan = new Date(Date.UTC(2031, 0, 15, 12)); expect(offsetMin('Asia/Kolkata', jul)).toBe(330); expect(offsetMin('America/New_York', jul)).toBe(-240); expect(offsetMin('America/New_York', jan)).toBe(-300); expect(offsetMin('UTC', jul)).toBe(0);
    expect(fmtOffset(330)).toBe('UTC+5:30'); expect(fmtOffset(-300)).toBe('UTC−5'); expect(isDst('America/New_York', jul)).toBe(true); expect(isDst('America/New_York', jan)).toBe(false); expect(isDst('Asia/Kolkata', jul)).toBe(false); expect(isDst('Australia/Sydney', jan)).toBe(true);
    const t = zonedToUtc(2031, 7, 1, 9, 0, 'America/New_York'); expect(t.toISOString()).toBe('2031-07-01T13:00:00.000Z'); expect(zonedToUtc(2031, 1, 15, 9, 0, 'Asia/Kolkata').toISOString()).toBe('2031-01-15T03:30:00.000Z');
    const nt = nextTransition('America/New_York', new Date(Date.UTC(2031, 0, 1)))!; expect(nt.from).toBe(-300); expect(nt.to).toBe(-240); expect(nt.at.getUTCMonth()).toBe(2); expect(nextTransition('Asia/Kolkata', jan)).toBeNull();
  });
  it('formats by country (12/24h and date order)', () => { const at = new Date(Date.UTC(2031, 10, 22, 15, 5)); expect(showTime(at, 'UTC', getCountry('US'))).toMatch(/11\/22\/2031.*3:05\s?PM/i); expect(showTime(at, 'UTC', getCountry('GB'))).toMatch(/22\/11\/2031.*15:05/); expect(showTime(at, 'UTC', getCountry('GB'), '12')).toMatch(/3:05\s?pm/i); expect(showTime(at, 'Asia/Tokyo', getCountry('JP'), 'auto', false)).toMatch(/0:05|00:05/); });
  it('lists every zone the browser knows', () => { expect(ALL_ZONES.length).toBeGreaterThan(300); expect(ALL_ZONES).toContain('Asia/Kolkata'); expect(cityOf('America/Argentina/Buenos_Aires')).toBe('Argentina / Buenos Aires'); });
});
