// Vehicle and hardware bus protocols: CAN frames and bus load, SAE J1939 (trucks), OBD-II, Modbus RTU, UART, I2C and SPI timing.
import { ToolError } from './define';

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
export function bytesFromHex(s: string): number[] {
  const chunks=s.trim().split(/[\s,:;-]+/).filter(Boolean).map(v=>v.replace(/^0x/i,''));
  if(chunks.some(v=>!/^(?:[a-fA-F0-9]{2})+$/.test(v))) throw new ToolError('Use pairs of hex digits, e.g. 01 0A FF.');
  const t = chunks.join('');
  if (t.length % 2) throw new ToolError('Hex bytes come in pairs of digits, for example 01 03 00 00.');
  return Array.from({ length: t.length / 2 }, (_, i) => parseInt(t.slice(2 * i, 2 * i + 2), 16));
}

// ── CAN ──
export const crc15 = (bits: number[]) => { let crc = 0; for (const b of bits) { const top = ((crc >> 14) & 1) ^ b; crc = (crc << 1) & 0x7fff; if (top) crc ^= 0x4599; } return crc; };
const toBits = (v: number, n: number) => Array.from({ length: n }, (_, i) => (v >> (n - 1 - i)) & 1);
export function stuff(bits: number[]): number[] {
  const out: number[] = []; let run = 0, last = -1;
  for (const b of bits) { out.push(b); run = b === last ? run + 1 : 1; last = b; if (run === 5) { const s = 1 - b; out.push(s); last = s; run = 1; } }
  return out;
}
export interface CanFrame { id: number; extended: boolean; data: number[]; remote?: boolean }
export function canBits(f: CanFrame) {
  const n = f.data.length;
  if (n > 8) throw new ToolError('A classic CAN frame carries at most 8 data bytes.');
  const max = f.extended ? 0x1fffffff : 0x7ff;
  if (!Number.isInteger(f.id) || f.id < 0 || f.id > max) throw new ToolError(`The identifier must be 0 to 0x${max.toString(16).toUpperCase()} for ${f.extended ? 'an extended (29-bit)' : 'a standard (11-bit)'} frame.`);
  const head = f.extended ? [0, ...toBits(f.id >> 18, 11), 1, 1, ...toBits(f.id & 0x3ffff, 18), f.remote ? 1 : 0, 0, 0, ...toBits(n, 4)] : [0, ...toBits(f.id, 11), f.remote ? 1 : 0, 0, 0, ...toBits(n, 4)];
  const body = [...head, ...(f.remote ? [] : f.data.flatMap((b) => toBits(b, 8)))];
  const crc = crc15(body), core = [...body, ...toBits(crc, 15)];
  const stuffed = stuff(core), tail = [1, 1, 1, ...Array(7).fill(1)], ifs = 3;
  return { crc, unstuffed: core.length, stuffed: stuffed.length, bits: [...stuffed, ...tail], total: stuffed.length + tail.length + ifs, stuffBits: stuffed.length - core.length, core };
}
/** Longest possible frame, with a stuff bit after every four bits following the first five. Includes 3 bits of interframe space. */
export function canWorstBits(dlc: number, extended: boolean): number {
  const g = (extended ? 54 : 34) + 8 * dlc;
  return g + Math.floor((g - 1) / 4) + 10 + 3;
}
export interface BusMsg { id: number; dlc: number; periodMs: number; extended: boolean }
export function busLoad(msgs: BusMsg[], bitrate: number) {
  if (!(bitrate > 0)) throw new ToolError('Enter the bit rate, for example 500000.');
  if (!msgs.length) throw new ToolError('Add at least one message: “id dlc period-ms”, for example 0x100 8 10.');
  let worst = 0, typical = 0;
  for (const m of msgs) {
    if (!(m.periodMs > 0)) throw new ToolError('Each message needs a period above zero (milliseconds).');
    const w = canWorstBits(m.dlc, m.extended), t = (m.extended ? 67 : 47) + 8 * m.dlc + Math.floor(((m.extended ? 54 : 34) + 8 * m.dlc - 1) / 4) * 0.5;
    worst += (w * 1000) / m.periodMs; typical += (t * 1000) / m.periodMs;
  }
  return { worst: (worst / bitrate) * 100, typical: (typical / bitrate) * 100, framesPerSec: msgs.reduce((a, m) => a + 1000 / m.periodMs, 0) };
}
export function parseMsgs(text: string): BusMsg[] {
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l, i) => {
    const p = l.split(/[\s,;]+/);
    if (p.length < 3) throw new ToolError(`Line ${i + 1}: use “id dlc period-ms”, for example 0x100 8 10.`);
    const id = p[0].toLowerCase().startsWith('0x') ? parseInt(p[0], 16) : parseInt(p[0], 16), dlc = Number(p[1]), period = Number(p[2]);
    if (!Number.isFinite(id) || !Number.isInteger(dlc) || dlc < 0 || dlc > 8 || !Number.isFinite(period)) throw new ToolError(`Line ${i + 1}: could not read “${l}”. The ID is hex, the data length 0–8, the period in milliseconds.`);
    return { id, dlc, periodMs: period, extended: id > 0x7ff || /^x/i.test(p[3] ?? '') };
  });
}

// ── SAE J1939 ──
export interface J1939Id { priority: number; pgn: number; pf: number; ps: number; sa: number; da: number | null; format: 'PDU1 (addressed)' | 'PDU2 (broadcast)'; name: string }
export const PGNS: Record<number, string> = { 59904: 'Request (RQST)', 60416: 'Transport Protocol – data transfer (TP.DT)', 60160: 'Transport Protocol – connection management (TP.CM)', 61444: 'Electronic Engine Controller 1 (EEC1)', 61443: 'Electronic Engine Controller 2 (EEC2)', 65262: 'Engine Temperature 1 (ET1)', 65263: 'Engine Fluid Level/Pressure 1 (EFL/P1)', 65265: 'Cruise Control/Vehicle Speed (CCVS)', 65266: 'Fuel Economy – liquid (LFE)', 65270: 'Inlet/Exhaust Conditions 1 (IC1)', 65271: 'Vehicle Electrical Power 1 (VEP1)', 65253: 'Hours of Operation (HOURS)', 65257: 'Fuel Consumption – liquid (LFC)', 65226: 'Active Diagnostic Trouble Codes (DM1)', 65217: 'High Resolution Vehicle Distance (VDHR)', 65132: 'Tachograph (TCO1)', 61441: 'Electronic Brake Controller 1 (EBC1)', 65269: 'Ambient Conditions (AMB)', 65276: 'Dash Display (DD)', 61445: 'Electronic Transmission Controller 2 (ETC2)' };
export function parseJ1939(id: number): J1939Id {
  if (!Number.isInteger(id) || id < 0 || id > 0x1fffffff) throw new ToolError('A J1939 identifier is a 29-bit value, up to 0x1FFFFFFF.');
  const priority = (id >> 26) & 7, edp = (id >> 25) & 1, dp = (id >> 24) & 1, pf = (id >> 16) & 255, ps = (id >> 8) & 255, sa = id & 255, pdu1 = pf < 240;
  const pgn = ((edp << 17) | (dp << 16) | (pf << 8) | (pdu1 ? 0 : ps)) >>> 0;
  return { priority, pgn, pf, ps, sa, da: pdu1 ? ps : null, format: pdu1 ? 'PDU1 (addressed)' : 'PDU2 (broadcast)', name: PGNS[pgn] ?? 'Not in this list (see SAE J1939-71 for the full table)' };
}
export function buildJ1939(priority: number, pgn: number, sa: number, da = 0xff): number {
  if (!(priority >= 0 && priority <= 7) || !(sa >= 0 && sa <= 255) || !(pgn >= 0 && pgn <= 0x3ffff)) throw new ToolError('Priority is 0–7, source address 0–255 and PGN up to 0x3FFFF.');
  const pf = (pgn >> 8) & 255;
  if (pf < 240 && (pgn & 255) !== 0) throw new ToolError('For an addressed PGN (PF below 240) the low byte of the PGN must be 0; the destination address goes in that place.');
  return (((priority << 26) | ((pgn >> 16) << 24) | (pf << 16) | ((pf < 240 ? da : pgn & 255) << 8) | sa) >>> 0);
}
export interface Spn { spn: number; name: string; value: string }
/** Decodes the signals of a few common truck PGNs (SAE J1939-71 scaling). 0xFF/0xFFFF means “not available”. */
export function decodeJ1939(pgn: number, d: number[]): Spn[] {
  const u16 = (i: number) => d[i] | (d[i + 1] << 8), out: Spn[] = [], na = (v: number, max: number) => v >= max;
  if (pgn === 61444 && d.length >= 5) { out.push({ spn: 512, name: 'Driver’s demand engine torque', value: na(d[1], 251) ? 'n/a' : `${d[1] - 125} %` }, { spn: 513, name: 'Actual engine torque', value: na(d[2], 251) ? 'n/a' : `${d[2] - 125} %` }, { spn: 190, name: 'Engine speed', value: na(u16(3), 0xfb00) ? 'n/a' : `${(u16(3) * 0.125).toFixed(3).replace(/\.?0+$/, '')} rpm` }); }
  else if (pgn === 65265 && d.length >= 3) out.push({ spn: 84, name: 'Wheel-based vehicle speed', value: na(u16(1), 0xfb00) ? 'n/a' : `${(u16(1) / 256).toFixed(2)} km/h` });
  else if (pgn === 65262 && d.length >= 1) out.push({ spn: 110, name: 'Engine coolant temperature', value: na(d[0], 251) ? 'n/a' : `${d[0] - 40} °C` });
  else if (pgn === 65266 && d.length >= 2) out.push({ spn: 183, name: 'Engine fuel rate', value: na(u16(0), 0xfb00) ? 'n/a' : `${(u16(0) * 0.05).toFixed(2)} L/h` });
  else if (pgn === 65263 && d.length >= 4) out.push({ spn: 94, name: 'Fuel delivery pressure', value: na(d[0], 251) ? 'n/a' : `${d[0] * 4} kPa` }, { spn: 100, name: 'Engine oil pressure', value: na(d[3], 251) ? 'n/a' : `${d[3] * 4} kPa` });
  return out;
}

// ── OBD-II ──
export function obdRequest(pid: number, mode = 1) { if (!(pid >= 0 && pid <= 255)) throw new ToolError('A PID is 00–FF.'); return { id: 0x7df, data: [2, mode, pid, 0, 0, 0, 0, 0] }; }
export function obdDecode(pid: number, a: number, b = 0): { name: string; value: string } | null {
  const t: Record<number, [string, number]> = {
    0x04: ['Calculated engine load', (a * 100) / 255], 0x05: ['Engine coolant temperature', a - 40], 0x0b: ['Intake manifold pressure', a], 0x0c: ['Engine speed', (256 * a + b) / 4], 0x0d: ['Vehicle speed', a], 0x0f: ['Intake air temperature', a - 40], 0x10: ['Mass air flow', (256 * a + b) / 100], 0x11: ['Throttle position', (a * 100) / 255], 0x2f: ['Fuel tank level', (a * 100) / 255], 0x33: ['Barometric pressure', a], 0x42: ['Control module voltage', (256 * a + b) / 1000], 0x46: ['Ambient air temperature', a - 40], 0x5c: ['Engine oil temperature', a - 40],
  };
  const unit: Record<number, string> = { 0x04: '%', 0x05: '°C', 0x0b: 'kPa', 0x0c: 'rpm', 0x0d: 'km/h', 0x0f: '°C', 0x10: 'g/s', 0x11: '%', 0x2f: '%', 0x33: 'kPa', 0x42: 'V', 0x46: '°C', 0x5c: '°C' };
  return t[pid] ? { name: t[pid][0], value: `${+t[pid][1].toFixed(2)} ${unit[pid]}` } : null;
}

// ── Modbus RTU ──
export function crc16Modbus(b: number[]): number { let c = 0xffff; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xa001 : c >> 1; } return c; }
export const modbusFrame = (b: number[]) => { const c = crc16Modbus(b); return [...b, c & 255, c >> 8]; };
export const MB_FUNCS: Record<number, string> = { 1: 'Read coils', 2: 'Read discrete inputs', 3: 'Read holding registers', 4: 'Read input registers', 5: 'Write single coil', 6: 'Write single register', 15: 'Write multiple coils', 16: 'Write multiple registers' };
export function modbusDecode(frame: number[]): string[] {
  if (frame.length < 4) throw new ToolError('A Modbus RTU frame has at least 4 bytes (address, function, data, 2 CRC).');
  const body = frame.slice(0, -2), got = frame[frame.length - 2] | (frame[frame.length - 1] << 8), want = crc16Modbus(body), out: string[] = [];
  out.push(`CRC: ${got === want ? 'valid' : `INVALID (expected ${hex2(want & 255)} ${hex2(want >> 8)})`}`);
  const [addr, fn] = body, base = fn & 0x7f;
  out.push(`Slave address: ${addr}${addr === 0 ? ' (broadcast)' : ''}`, `Function: ${base} – ${MB_FUNCS[base] ?? 'other'}${fn & 0x80 ? ' (EXCEPTION response)' : ''}`);
  if (fn & 0x80) out.push(`Exception code: ${body[2]} – ${({ 1: 'illegal function', 2: 'illegal data address', 3: 'illegal data value', 4: 'slave device failure', 6: 'slave busy' } as Record<number, string>)[body[2]] ?? 'other'}`);
  else if ([1, 2, 3, 4].includes(base) && body.length === 6) out.push(`Request: start address ${(body[2] << 8) | body[3]}, quantity ${(body[4] << 8) | body[5]}`);
  else if ([1, 2, 3, 4].includes(base) && body.length === 3 + body[2]) out.push(`Response: ${body[2]} data bytes: ${body.slice(3).map(hex2).join(' ')}`, ...(base >= 3 ? [`Registers: ${Array.from({ length: body[2] >> 1 }, (_, i) => (body[3 + 2 * i] << 8) | body[4 + 2 * i]).join(', ')}`] : []));
  else if ([5, 6].includes(base) && body.length === 6) out.push(`Address ${(body[2] << 8) | body[3]}, value ${base === 5 ? (body[4] === 0xff ? 'ON' : 'OFF') : (body[4] << 8) | body[5]}`);
  return out;
}
export function modbusTiming(baud: number, bytes: number, parity: boolean) {
  const char = 1 + 8 + (parity ? 1 : 0) + 1 + (parity ? 0 : 1), charMs = (char * 1000) / baud, gap = baud > 19200 ? 1.75 : 3.5 * charMs;
  return { bitsPerChar: char, charMs, frameMs: bytes * charMs, gapMs: gap, perSecond: 1000 / (bytes * charMs + gap) };
}

// ── UART ──
export interface UartOpts { baud: number; data: 5 | 6 | 7 | 8; parity: 'none' | 'even' | 'odd'; stop: 1 | 2 }
export function uartFrame(byte: number, o: UartOpts): { bits: number[]; label: string[] } {
  if (!(byte >= 0 && byte < 1 << o.data)) throw new ToolError(`A ${o.data}-bit character is 0 to ${(1 << o.data) - 1}.`);
  const d = Array.from({ length: o.data }, (_, i) => (byte >> i) & 1), ones = d.reduce((a, b) => a + b, 0);
  const bits = [0, ...d], label = ['start', ...d.map((_, i) => `D${i}`)];
  if (o.parity !== 'none') { bits.push(o.parity === 'even' ? ones % 2 : 1 - (ones % 2)); label.push('parity'); }
  for (let i = 0; i < o.stop; i++) { bits.push(1); label.push('stop'); }
  return { bits, label };
}
export function uartRate(o: UartOpts) { const bits = 1 + o.data + (o.parity === 'none' ? 0 : 1) + o.stop; return { bitsPerChar: bits, charsPerSec: o.baud / bits, bytesPerSec: o.baud / bits, efficiency: (o.data / bits) * 100, bitUs: 1e6 / o.baud }; }
/** Baud-rate generator with a 16× oversampling divider (UBRR = fosc / (16·baud) − 1), as on AVR. */
export function uartDivisor(fosc: number, baud: number, x2 = false) {
  if (!(fosc > 0 && baud > 0)) throw new ToolError('Clock and baud rate must be above zero.');
  const k = x2 ? 8 : 16, div = Math.max(0, Math.round(fosc / (k * baud) - 1)), actual = fosc / (k * (div + 1));
  return { divisor: div, actual, errorPct: ((actual - baud) / baud) * 100, ok: Math.abs((actual - baud) / baud) <= 0.02 };
}

// ── I2C and SPI ──
export const I2C_MODES: Record<string, { hz: number; tr: number; label: string }> = { standard: { hz: 100e3, tr: 1000, label: 'Standard (100 kHz)' }, fast: { hz: 400e3, tr: 300, label: 'Fast (400 kHz)' }, fastplus: { hz: 1e6, tr: 120, label: 'Fast-mode Plus (1 MHz)' } };
export function i2cTransaction(mode: string, writeBytes: number, readBytes: number, tenBit = false) {
  const m = I2C_MODES[mode]; if (!m) throw new ToolError('Unknown I²C mode.');
  if (!(writeBytes >= 0 && readBytes >= 0) || writeBytes + readBytes === 0) throw new ToolError('Enter how many bytes to write and/or read.');
  const addrBytes = tenBit ? 2 : 1;
  // START + address (9 clocks, plus a second address byte for 10-bit) + 9 clocks per data byte (8 + ACK) + [repeated START + address when a write is followed by a read] + STOP (about one clock)
  let clocks = 1 + 9 * addrBytes + 9 * writeBytes + 1;
  if (readBytes > 0) clocks += (writeBytes > 0 ? 1 + 9 : 0) + 9 * readBytes; // repeated start and address only when switching direction
  return { clocks, us: (clocks / m.hz) * 1e6, bytesPerSec: ((writeBytes + readBytes) * m.hz) / clocks };
}
export function i2cPullup(mode: string, vdd: number, cb: number, vol = 0.4, iol = 3e-3) {
  const m = I2C_MODES[mode]; if (!m || !(vdd > 0.9 && cb > 0)) throw new ToolError('Enter a supply voltage and a bus capacitance (pF) above zero.');
  const max = (m.tr * 1e-9) / (0.8473 * cb * 1e-12), min = (vdd - vol) / iol;
  return { min, max, ok: min < max };
}
export function spiTime(clockHz: number, bytes: number, cs: boolean) { if (!(clockHz > 0 && bytes > 0)) throw new ToolError('Clock and bytes must be above zero.'); return { us: ((bytes * 8) / clockHz) * 1e6 + (cs ? 0 : 0), bytesPerSec: clockHz / 8 }; }
export const spiModes = [{ mode: 0, cpol: 0, cpha: 0, text: 'Clock idles low; data is sampled on the rising edge and changes on the falling edge.' }, { mode: 1, cpol: 0, cpha: 1, text: 'Clock idles low; data is sampled on the falling edge and changes on the rising edge.' }, { mode: 2, cpol: 1, cpha: 0, text: 'Clock idles high; data is sampled on the falling edge and changes on the rising edge.' }, { mode: 3, cpol: 1, cpha: 1, text: 'Clock idles high; data is sampled on the rising edge and changes on the falling edge.' }];
