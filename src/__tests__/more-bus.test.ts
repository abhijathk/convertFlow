import { describe, expect, it } from 'vitest';
import { buildJ1939, busLoad, bytesFromHex, canBits, canWorstBits, crc15, crc16Modbus, decodeJ1939, i2cPullup, i2cTransaction, modbusDecode, modbusFrame, modbusTiming, obdDecode, obdRequest, parseJ1939, parseMsgs, stuff, uartDivisor, uartFrame, uartRate } from '../lib/toolkit/more-bus';

describe('CAN', () => {
  it('bit stuffing follows the rule', () => {
    expect(stuff([0, 0, 0, 0, 0, 1])).toEqual([0, 0, 0, 0, 0, 1, 1]);
    expect(stuff([1, 1, 1, 1, 1, 1, 1, 1, 1])).toEqual([1, 1, 1, 1, 1, 0, 1, 1, 1, 1]);
    expect(stuff([0, 1, 0, 1])).toEqual([0, 1, 0, 1]);
    // a stuffed bit counts toward the next run
    expect(stuff([0, 0, 0, 0, 0, 1, 1, 1, 1, 1])).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 1]);
  });
  it('worst-case lengths match the published figures', () => {
    expect(canWorstBits(8, false)).toBe(135);
    expect(canWorstBits(8, true)).toBe(160);
    expect(canWorstBits(0, false)).toBe(34 + 8 + 10 + 3);
  });
  it('builds frames with a valid CRC and legal stuffing', () => {
    for (const f of [{ id: 0x123, extended: false, data: [1, 2, 3, 4, 5, 6, 7, 8] }, { id: 0x18fef100, extended: true, data: [0xff, 0, 0, 0xff, 0x55] }, { id: 0, extended: false, data: [] }, { id: 0x7ff, extended: false, data: [0xff, 0xff] }]) {
      const b = canBits(f);
      expect(b.core.length).toBe(b.unstuffed);
      expect(b.unstuffed).toBe((f.extended ? 54 : 34) + 8 * f.data.length);
      // the CRC is the remainder of the message, so running it over message + CRC gives zero
      expect(crc15(b.core)).toBe(0);
      expect(b.total).toBeLessThanOrEqual(canWorstBits(f.data.length, f.extended));
      const st = b.bits.slice(0, b.stuffed);
      let run = 1; for (let i = 1; i < st.length; i++) { run = st[i] === st[i - 1] ? run + 1 : 1; expect(run).toBeLessThanOrEqual(5); }
    }
    expect(() => canBits({ id: 0x800, extended: false, data: [] })).toThrow(/0x7FF/);
    expect(() => canBits({ id: 1, extended: false, data: Array(9).fill(0) })).toThrow(/at most 8/);
  });
  it('computes bus load', () => {
    const r = busLoad([{ id: 0x100, dlc: 8, periodMs: 10, extended: false }], 500000);
    expect(r.worst).toBeCloseTo((135 * 100) / 500000 * 100, 8);
    expect(r.typical).toBeLessThan(r.worst);
    expect(r.framesPerSec).toBe(100);
    expect(parseMsgs('0x100 8 10\n# note\n18FEF100 8 100')).toMatchObject([{ id: 0x100, extended: false }, { id: 0x18fef100, extended: true }]);
    expect(() => parseMsgs('0x100 8')).toThrow(/id dlc period-ms/);
    expect(() => parseMsgs('zz 8 10')).toThrow(/could not read/);
    expect(() => busLoad([], 500000)).toThrow(/at least one/);
  });
});
describe('J1939', () => {
  it('parses identifiers', () => {
    expect(parseJ1939(0x0cf00400)).toMatchObject({ priority: 3, pgn: 61444, sa: 0, da: null, name: expect.stringContaining('EEC1') });
    expect(parseJ1939(0x18fef100)).toMatchObject({ priority: 6, pgn: 65265, sa: 0 });
    expect(parseJ1939(0x18eaff00)).toMatchObject({ pgn: 59904, da: 255, format: 'PDU1 (addressed)' });
    expect(parseJ1939(0x18fef100).format).toBe('PDU2 (broadcast)');
    expect(() => parseJ1939(0x20000000)).toThrow(/29-bit/);
  });
  it('builds identifiers', () => {
    expect(buildJ1939(3, 61444, 0)).toBe(0x0cf00400);
    expect(buildJ1939(6, 65265, 0)).toBe(0x18fef100);
    expect(buildJ1939(6, 59904, 0x17, 0x00)).toBe(0x18ea0017);
    expect(() => buildJ1939(8, 61444, 0)).toThrow(/Priority/);
    expect(() => buildJ1939(3, 0xea05, 0)).toThrow(/low byte/);
  });
  it('decodes signals with J1939-71 scaling', () => {
    const eec1 = decodeJ1939(61444, [0xf0, 0x7d + 25, 0x7d + 50, 0x40, 0x1f, 0xff, 0xff, 0xff]);
    expect(eec1.find((s) => s.spn === 512)!.value).toBe('25 %');
    expect(eec1.find((s) => s.spn === 513)!.value).toBe('50 %');
    expect(eec1.find((s) => s.spn === 190)!.value).toBe('1000 rpm');
    expect(decodeJ1939(65265, [0, 0x00, 0x50, 0, 0, 0, 0, 0])[0].value).toBe('80.00 km/h');
    expect(decodeJ1939(65262, [130])[0].value).toBe('90 °C');
    expect(decodeJ1939(65262, [0xff])[0].value).toBe('n/a');
    expect(decodeJ1939(65266, [0xe8, 0x03])[0].value).toBe('50.00 L/h');
    expect(decodeJ1939(1, [0])).toEqual([]);
  });
});
describe('OBD-II', () => {
  it('decodes standard PIDs', () => {
    expect(obdDecode(0x0c, 0x1a, 0xf8)).toEqual({ name: 'Engine speed', value: '1726 rpm' });
    expect(obdDecode(0x0d, 60)!.value).toBe('60 km/h');
    expect(obdDecode(0x05, 0x7b)!.value).toBe('83 °C');
    expect(obdDecode(0x11, 255)!.value).toBe('100 %');
    expect(obdDecode(0x42, 0x39, 0x10)!.value).toBe('14.61 V');
    expect(obdDecode(0xee, 0)).toBeNull();
    expect(obdRequest(0x0c)).toEqual({ id: 0x7df, data: [2, 1, 12, 0, 0, 0, 0, 0] });
  });
});
describe('Modbus RTU', () => {
  it('computes the classic CRC', () => {
    expect(modbusFrame(bytesFromHex('01 03 00 00 00 0A'))).toEqual([1, 3, 0, 0, 0, 10, 0xc5, 0xcd]);
    expect(crc16Modbus(bytesFromHex('01 04 02 FF FF B8 80'))).toBe(0);
    expect(() => bytesFromHex('123')).toThrow(/pairs/);
  });
  it('decodes requests, responses and exceptions', () => {
    expect(modbusDecode(bytesFromHex('01 03 00 00 00 0A C5 CD')).join('\n')).toContain('start address 0, quantity 10');
    const resp = modbusDecode(modbusFrame([1, 3, 4, 0, 10, 1, 2])).join('\n');
    expect(resp).toContain('Registers: 10, 258');
    expect(modbusDecode(modbusFrame([1, 0x83, 2])).join('\n')).toContain('illegal data address');
    expect(modbusDecode([1, 3, 0, 0, 0, 10, 0, 0])[0]).toContain('INVALID');
    expect(() => modbusDecode([1, 2])).toThrow(/at least 4/);
  });
  it('computes timing', () => {
    const t = modbusTiming(9600, 8, false);
    expect(t.bitsPerChar).toBe(11);
    expect(t.charMs).toBeCloseTo(1.1458, 3);
    expect(t.gapMs).toBeCloseTo(4.0104, 3);
    expect(modbusTiming(115200, 8, false).gapMs).toBe(1.75);
  });
});
describe('UART, I2C, SPI', () => {
  it('frames a character LSB first', () => {
    expect(uartFrame(0x41, { baud: 9600, data: 8, parity: 'none', stop: 1 }).bits).toEqual([0, 1, 0, 0, 0, 0, 0, 1, 0, 1]);
    expect(uartFrame(0x41, { baud: 9600, data: 8, parity: 'even', stop: 1 }).bits).toEqual([0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1]);
    expect(uartFrame(0x41, { baud: 9600, data: 8, parity: 'odd', stop: 2 }).bits).toEqual([0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1]);
    expect(() => uartFrame(300, { baud: 9600, data: 8, parity: 'none', stop: 1 })).toThrow(/0 to 255/);
    const r = uartRate({ baud: 115200, data: 8, parity: 'none', stop: 1 });
    expect(r.bitsPerChar).toBe(10);
    expect(r.bytesPerSec).toBe(11520);
    expect(r.efficiency).toBe(80);
  });
  it('picks a baud divisor and reports the error', () => {
    const d = uartDivisor(16e6, 9600);
    expect(d.divisor).toBe(103);
    expect(d.actual).toBeCloseTo(9615.38, 1);
    expect(d.errorPct).toBeCloseTo(0.16, 2);
    expect(uartDivisor(16e6, 115200).errorPct).toBeCloseTo(-3.55, 1);
    expect(uartDivisor(16e6, 115200).ok).toBe(false);
    expect(uartDivisor(16e6, 115200, true).errorPct).toBeCloseTo(2.12, 1);
    expect(uartDivisor(16e6, 250000).errorPct).toBe(0);
  });
  it('times I²C transactions and sizes pull-ups', () => {
    const w = i2cTransaction('standard', 2, 0);
    expect(w.clocks).toBe(1 + 9 + 18 + 1);
    expect(w.us).toBeCloseTo(290, 6);
    expect(i2cTransaction('fast', 1, 2).clocks).toBe(1 + 9 + 9 + 1 + 9 + 18 + 1 - 0);
    expect(i2cTransaction('fast', 0, 1, true).clocks).toBe(1 + 18 + 9 + 1);
    expect(() => i2cTransaction('fast', 0, 0)).toThrow(/Enter how many/);
    const p = i2cPullup('standard', 3.3, 400);
    expect(p.max).toBeCloseTo(1000e-9 / (0.8473 * 400e-12), 3);
    expect(p.max).toBeCloseTo(2950.2, 0);
    expect(p.min).toBeCloseTo(966.67, 1);
    expect(i2cPullup('fastplus', 3.3, 400).ok).toBe(false);
  });
});
