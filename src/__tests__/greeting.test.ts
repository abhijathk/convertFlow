import { describe, it, expect, vi, afterEach } from 'vitest';
import { greetingFor } from '../lib/greeting';

describe('Home greeting follows the local time', () => {
  afterEach(() => { vi.useRealTimers(); });
  // 08:00 UTC is 18:00 in Brisbane: UTC says morning, the phone in Brisbane must say evening
  const at = new Date('2026-12-25T08:00:00Z');
  it('uses the given time zone, not UTC', () => {
    expect(greetingFor(at, 'UTC')).toBe('Good morning');
    expect(greetingFor(at, 'Australia/Brisbane')).toBe('Good evening');
    expect(greetingFor(at, 'Australia/Sydney')).toBe('Good evening');
    expect(greetingFor(at, 'Asia/Kolkata')).toBe('Good afternoon');
    expect(greetingFor(at, 'America/New_York')).toBe('Good evening');
  });
  it.each([
    ['00:30', 'Good evening'], ['04:59', 'Good evening'], ['05:00', 'Good morning'], ['11:59', 'Good morning'],
    ['12:00', 'Good afternoon'], ['16:59', 'Good afternoon'], ['17:00', 'Good evening'], ['23:00', 'Good evening'],
  ])('Brisbane %s says %s', (hm, want) => {
    // Brisbane is UTC+10 all year
    const [h, m] = hm.split(':').map(Number);
    const d = new Date(Date.UTC(2026, 11, 25, h - 10, m));
    expect(greetingFor(d, 'Australia/Brisbane')).toBe(want);
  });
  it('reads the device clock when no zone is given', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 25, 19, 0)); // 7 pm local
    expect(greetingFor()).toBe('Good evening');
    vi.setSystemTime(new Date(2026, 11, 25, 9, 0));
    expect(greetingFor()).toBe('Good morning');
  });
});
