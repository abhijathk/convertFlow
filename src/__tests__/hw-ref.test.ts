import { describe, it, expect } from 'vitest';
import { REFS } from '../lib/toolkit/hw-ref';
describe('hardware reference tables', () => {
  it('are well formed', () => { expect(new Set(REFS.map(r => r.id)).size).toBe(REFS.length); for (const t of REFS) { expect(t.rows.length).toBeGreaterThan(5); for (const r of t.rows) expect(r.length, `${t.id}: ${r[0]}`).toBe(t.head.length); } });
  it('Raspberry Pi header is correct', () => { const t = REFS.find(r => r.id === 'rpi')!; expect(t.rows.length).toBe(20); expect(t.rows[0]).toEqual(['1', '3V3', '2', '5V']); expect(t.rows[1][1]).toBe('GPIO2 (SDA1)'); expect(t.rows[2].slice(0, 2)).toEqual(['5', 'GPIO3 (SCL1)']); expect(t.rows[19]).toEqual(['39', 'GND', '40', 'GPIO21 (PCM DOUT)']); const grounds = t.rows.flatMap(r => [r[1], r[3]]).filter(x => x === 'GND').length; expect(grounds).toBe(8); const pwr = t.rows.flatMap(r => [r[1], r[3]]).filter(x => x === '5V' || x === '3V3').length; expect(pwr).toBe(4); });
  it('ASCII table is right', () => { const a = REFS.find(r => r.id === 'ascii')!; expect(a.rows.length).toBe(128); expect(a.rows[65]).toEqual(['65', '0x41', '101', '01000001', 'A']); expect(a.rows[10][4]).toBe('LF'); expect(a.rows[32][4]).toBe('SP'); expect(a.rows[127][4]).toBe('DEL'); });
});
