// Number systems, bit twiddling, checksums and electronics / computer-hardware maths. Pure functions.

// ── Parsing and base conversion ─────────────────────────────────────────
export function parseInteger(text: string, base = 10): bigint {
  let t = text.trim().replace(/[_\s,]/g, ''); if (!t) throw new Error('Enter a number.');
  let neg = false; if (t[0] === '-') { neg = true; t = t.slice(1); } else if (t[0] === '+') t = t.slice(1);
  const m = t.match(/^(0x|0b|0o|#|&h|\$)/i); let b = base;
  if (m) { const p = m[1].toLowerCase(); b = p === '0x' || p === '#' || p === '&h' || p === '$' ? 16 : p === '0b' ? 2 : 8; t = t.slice(m[1].length); }
  const suf = t.match(/([hbod])$/i); if (!m && suf && base !== 16 && !(b === 16)) { const s = suf[1].toLowerCase(); const nb = s === 'h' ? 16 : s === 'b' ? 2 : s === 'o' ? 8 : 10; if (nb !== 2 || /^[01]+b$/i.test(t)) { b = nb; t = t.slice(0, -1); } }
  const digits = '0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, b); if (!t) throw new Error('Enter a number.');
  let v = 0n; for (const ch of t.toLowerCase()) { const d = digits.indexOf(ch); if (d < 0) throw new Error(`“${ch}” is not a base-${b} digit.`); v = v * BigInt(b) + BigInt(d); }
  return neg ? -v : v;
}
export const toBase = (v: bigint, base: number, pad = 0) => { const s = (v < 0n ? -v : v).toString(base).toUpperCase().padStart(pad, '0'); return (v < 0n ? '-' : '') + s; };
export const group = (s: string, n: number, sep = ' ') => { const neg = s.startsWith('-'), t = neg ? s.slice(1) : s, p = t.padStart(Math.ceil(t.length / n) * n, '0'); return (neg ? '-' : '') + (p.match(new RegExp(`.{1,${n}}`, 'g')) ?? [p]).join(sep); };
export const mask = (bits: number) => (1n << BigInt(bits)) - 1n;
export const toUnsigned = (v: bigint, bits: number) => v & mask(bits);
export const toSigned = (v: bigint, bits: number) => { const u = v & mask(bits); return u >> BigInt(bits - 1) ? u - (1n << BigInt(bits)) : u; };
export const fitsUnsigned = (v: bigint, bits: number) => v >= 0n && v <= mask(bits);
export const fitsSigned = (v: bigint, bits: number) => v >= -(1n << BigInt(bits - 1)) && v < 1n << BigInt(bits - 1);
export const popcount = (v: bigint) => { let n = 0; for (let x = v < 0n ? -v : v; x; x >>= 1n) if (x & 1n) n++; return n; };

export type BitOp = 'and' | 'or' | 'xor' | 'nand' | 'nor' | 'xnor' | 'not' | 'shl' | 'shr' | 'sar' | 'rol' | 'ror';
export function bitOp(op: BitOp, a: bigint, b: bigint, bits: number): bigint {
  const M = mask(bits), A = a & M, B = b & M, n = Number(b < 0n ? 0n : b);
  switch (op) {
    case 'and': return A & B; case 'or': return A | B; case 'xor': return A ^ B; case 'nand': return ~(A & B) & M; case 'nor': return ~(A | B) & M; case 'xnor': return ~(A ^ B) & M; case 'not': return ~A & M;
    case 'shl': return (A << BigInt(n)) & M; case 'shr': return A >> BigInt(n);
    case 'sar': return toUnsigned(toSigned(A, bits) >> BigInt(Math.min(n, bits)), bits);
    case 'rol': { const k = BigInt(n % bits); return ((A << k) | (A >> (BigInt(bits) - k))) & M; }
    case 'ror': { const k = BigInt(n % bits); return ((A >> k) | (A << (BigInt(bits) - k))) & M; }
  }
}
export function swapBytes(hex: string): string { const h = hex.replace(/[^0-9a-f]/gi, ''); if (h.length % 2) throw new Error('Use whole bytes (an even number of hex digits).'); return (h.match(/../g) ?? []).reverse().join('').toUpperCase(); }
export const toGray = (v: bigint) => v ^ (v >> 1n);
export const fromGray = (g: bigint) => { let v = g; for (let s = g >> 1n; s; s >>= 1n) v ^= s; return v; };
export function toBcd(n: bigint): string { if (n < 0n) throw new Error('BCD is for non-negative numbers.'); return n.toString().split('').map(d => Number(d).toString(2).padStart(4, '0')).join(' '); }
export function fromBcd(bits: string): bigint { const t = bits.replace(/[^01]/g, ''); if (!t || t.length % 4) throw new Error('BCD needs groups of 4 bits.'); let s = ''; for (let i = 0; i < t.length; i += 4) { const d = parseInt(t.slice(i, i + 4), 2); if (d > 9) throw new Error(`${t.slice(i, i + 4)} is not a valid BCD digit (0–9).`); s += d; } return BigInt(s); }

// ── IEEE 754 ────────────────────────────────────────────────────────────
export interface FloatFmt { name: string; bits: number; exp: number; man: number }
export const FLOATS: Record<string, FloatFmt> = { half: { name: 'float16 (half)', bits: 16, exp: 5, man: 10 }, bfloat: { name: 'bfloat16', bits: 16, exp: 8, man: 7 }, single: { name: 'float32 (single)', bits: 32, exp: 8, man: 23 }, double: { name: 'float64 (double)', bits: 64, exp: 11, man: 52 } };
export function encodeFloat(x: number, f: FloatFmt): bigint {
  const bias = (1 << (f.exp - 1)) - 1, sign = x < 0 || Object.is(x, -0) ? 1n : 0n, ax = Math.abs(x), eMax = (1n << BigInt(f.exp)) - 1n; let e: bigint, m: bigint;
  if (Number.isNaN(x)) { e = eMax; m = 1n << BigInt(f.man - 1); } else if (ax === Infinity) { e = eMax; m = 0n; } else if (ax === 0) { e = 0n; m = 0n; }
  else {
    let ex = Math.floor(Math.log2(ax)); if (2 ** ex > ax) ex--; if (2 ** (ex + 1) <= ax) ex++;
    if (ex + bias >= Number(eMax)) { e = eMax; m = 0n; } else if (ex + bias <= 0) { e = 0n; m = BigInt(Math.round(ax / 2 ** (1 - bias) * 2 ** f.man)); if (m >> BigInt(f.man)) { e = 1n; m = 0n; } }
    else { e = BigInt(ex + bias); m = BigInt(Math.round((ax / 2 ** ex - 1) * 2 ** f.man)); if (m >> BigInt(f.man)) { m = 0n; e += 1n; if (e >= eMax) { e = eMax; } } }
  }
  return (sign << BigInt(f.bits - 1)) | (e << BigInt(f.man)) | m;
}
export interface FloatParts { sign: number; exponent: number; mantissa: bigint; value: number; kind: 'zero' | 'subnormal' | 'normal' | 'infinity' | 'nan'; bias: number }
export function decodeFloat(bits: bigint, f: FloatFmt): FloatParts {
  const b = bits & mask(f.bits), sign = Number(b >> BigInt(f.bits - 1)), e = Number((b >> BigInt(f.man)) & mask(f.exp)), m = b & mask(f.man), bias = (1 << (f.exp - 1)) - 1, eMax = (1 << f.exp) - 1, s = sign ? -1 : 1, frac = Number(m) / 2 ** f.man;
  if (e === eMax) return { sign, exponent: e, mantissa: m, value: m ? NaN : s * Infinity, kind: m ? 'nan' : 'infinity', bias };
  if (e === 0) return { sign, exponent: e, mantissa: m, value: m ? s * frac * 2 ** (1 - bias) : s * 0, kind: m ? 'subnormal' : 'zero', bias };
  return { sign, exponent: e, mantissa: m, value: s * (1 + frac) * 2 ** (e - bias), kind: 'normal', bias };
}

// ── Checksums ───────────────────────────────────────────────────────────
export interface CrcSpec { name: string; width: number; poly: bigint; init: bigint; refin: boolean; refout: boolean; xorout: bigint; check: bigint }
const C = (name: string, width: number, poly: number | bigint, init: number | bigint, refin: boolean, refout: boolean, xorout: number | bigint, check: number | bigint): CrcSpec => ({ name, width, poly: BigInt(poly), init: BigInt(init), refin, refout, xorout: BigInt(xorout), check: BigInt(check) });
export const CRCS: CrcSpec[] = [
  C('CRC-8', 8, 0x07, 0, false, false, 0, 0xf4), C('CRC-8/MAXIM (Dallas 1-Wire)', 8, 0x31, 0, true, true, 0, 0xa1), C('CRC-8/CDMA2000', 8, 0x9b, 0xff, false, false, 0, 0xda),
  C('CRC-16/ARC (IBM)', 16, 0x8005, 0, true, true, 0, 0xbb3d), C('CRC-16/MODBUS', 16, 0x8005, 0xffff, true, true, 0, 0x4b37), C('CRC-16/CCITT-FALSE', 16, 0x1021, 0xffff, false, false, 0, 0x29b1), C('CRC-16/XMODEM', 16, 0x1021, 0, false, false, 0, 0x31c3), C('CRC-16/KERMIT', 16, 0x1021, 0, true, true, 0, 0x2189), C('CRC-16/USB', 16, 0x8005, 0xffff, true, true, 0xffff, 0xb4c8), C('CRC-16/X-25', 16, 0x1021, 0xffff, true, true, 0xffff, 0x906e),
  C('CRC-32 (Ethernet, ZIP)', 32, 0x04c11db7, 0xffffffff, true, true, 0xffffffff, 0xcbf43926), C('CRC-32C (Castagnoli)', 32, 0x1edc6f41, 0xffffffff, true, true, 0xffffffff, 0xe3069283), C('CRC-32/MPEG-2', 32, 0x04c11db7, 0xffffffff, false, false, 0, 0x0376e6e7), C('CRC-32/BZIP2', 32, 0x04c11db7, 0xffffffff, false, false, 0xffffffff, 0xfc891918),
  C('CRC-64/XZ', 64, 0x42f0e1eba9ea3693n, 0xffffffffffffffffn, true, true, 0xffffffffffffffffn, 0x995dc9bbdf1939fan),
];
const reflect = (v: bigint, w: number) => { let r = 0n; for (let i = 0; i < w; i++) if (v & (1n << BigInt(i))) r |= 1n << BigInt(w - 1 - i); return r; };
export function crc(data: Uint8Array, s: CrcSpec): bigint {
  const w = BigInt(s.width), top = 1n << (w - 1n), M = mask(s.width); let r = s.init & M;
  for (const byte of data) { const b = s.refin ? BigInt(reflect(BigInt(byte), 8)) : BigInt(byte); r ^= b << (w - 8n); for (let i = 0; i < 8; i++) r = r & top ? ((r << 1n) ^ s.poly) & M : (r << 1n) & M; }
  if (s.refout) r = reflect(r, s.width); return (r ^ s.xorout) & M;
}
export const adler32 = (d: Uint8Array) => { let a = 1, b = 0; for (const x of d) { a = (a + x) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; };
export const fletcher16 = (d: Uint8Array) => { let a = 0, b = 0; for (const x of d) { a = (a + x) % 255; b = (b + a) % 255; } return (b << 8) | a; };
export const fletcher32 = (d: Uint8Array) => { let a = 0, b = 0; const n = d.length + (d.length % 2); for (let i = 0; i < n; i += 2) { a = (a + ((d[i] ?? 0) | ((d[i + 1] ?? 0) << 8))) % 65535; b = (b + a) % 65535; } return ((b << 16) | a) >>> 0; };
export const sum8 = (d: Uint8Array) => d.reduce((a, x) => (a + x) & 0xff, 0);
export const xor8 = (d: Uint8Array) => d.reduce((a, x) => a ^ x, 0);
export const lrc = (d: Uint8Array) => (-sum8(d)) & 0xff; // two's complement (Modbus ASCII / NMEA uses xor8)
export const internetChecksum = (d: Uint8Array) => { let s = 0; for (let i = 0; i < d.length; i += 2) s += (d[i] << 8) | (d[i + 1] ?? 0); while (s >> 16) s = (s & 0xffff) + (s >> 16); return ~s & 0xffff; };

// ── Hex text ────────────────────────────────────────────────────────────
export function hexToBytes(hex: string): Uint8Array {
  const h = hex.replace(/0x/gi, '').replace(/[\s,:;\-_\\x]/g, '').replace(/^x/i, ''); if (!h) throw new Error('Enter some hex.'); if (/[^0-9a-f]/i.test(h)) throw new Error(`“${h.match(/[^0-9a-f]/i)![0]}” is not a hex digit.`); if (h.length % 2) throw new Error('Hex needs an even number of digits (two per byte).');
  return Uint8Array.from((h.match(/../g) ?? []).map(x => parseInt(x, 16)));
}
export const bytesToHex = (b: Uint8Array, sep = ' ', upper = true, prefix = '') => [...b].map(x => prefix + x.toString(16).padStart(2, '0')[upper ? 'toUpperCase' : 'toLowerCase']()).join(sep);
export function hexDump(b: Uint8Array, width = 16): string {
  const out: string[] = []; for (let o = 0; o < b.length; o += width) { const row = b.subarray(o, o + width), hex = [...row].map(x => x.toString(16).padStart(2, '0')).join(' ').padEnd(width * 3 - 1, ' '), asc = [...row].map(x => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join(''); out.push(`${o.toString(16).padStart(8, '0')}  ${hex.slice(0, width * 3 / 2)} ${hex.slice(width * 3 / 2)} |${asc}|`); } return out.join('\n');
}
export function bytesToText(b: Uint8Array, enc: 'utf8' | 'ascii' | 'latin1' | 'utf16le' | 'utf16be'): string {
  if (enc === 'utf8') return new TextDecoder('utf-8').decode(b); if (enc === 'utf16le') return new TextDecoder('utf-16le').decode(b); if (enc === 'utf16be') return new TextDecoder('utf-16be').decode(b);
  return [...b].map(x => (enc === 'ascii' && x > 127 ? '�' : String.fromCharCode(x))).join('');
}
export function textToBytes(t: string, enc: 'utf8' | 'ascii' | 'latin1' | 'utf16le' | 'utf16be'): Uint8Array {
  if (enc === 'utf8') return new TextEncoder().encode(t); if (enc === 'utf16le' || enc === 'utf16be') { const out = new Uint8Array(t.length * 2); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); out[i * 2 + (enc === 'utf16le' ? 0 : 1)] = c & 255; out[i * 2 + (enc === 'utf16le' ? 1 : 0)] = c >> 8; } return out; }
  return Uint8Array.from([...t].map(ch => { const c = ch.charCodeAt(0); if (c > (enc === 'ascii' ? 127 : 255)) throw new Error(`“${ch}” does not fit in ${enc === 'ascii' ? 'ASCII' : 'Latin-1'}. Use UTF-8.`); return c; }));
}

// ── Electronics ─────────────────────────────────────────────────────────
export const parallel = (...v: number[]) => 1 / v.reduce((s, x) => s + 1 / x, 0);
export interface Ohm { v: number; i: number; r: number; p: number }
export function ohm(g: Partial<Ohm>): Ohm {
  const { v, i, r, p } = g, has = (x?: number) => x !== undefined && Number.isFinite(x); const n = [v, i, r, p].filter(has).length; if (n < 2) throw new Error('Enter any two of voltage, current, resistance and power.');
  let V = v!, I = i!, R = r!, P = p!;
  if (has(v) && has(i)) { R = V / I; P = V * I; } else if (has(v) && has(r)) { I = V / R; P = (V * V) / R; } else if (has(v) && has(p)) { I = P / V; R = (V * V) / P; } else if (has(i) && has(r)) { V = I * R; P = I * I * R; } else if (has(i) && has(p)) { V = P / I; R = P / (I * I); } else { V = Math.sqrt(P * R); I = Math.sqrt(P / R); }
  return { v: V, i: I, r: R, p: P };
}
export const E_SERIES: Record<string, number[]> = {
  E6: [1.0, 1.5, 2.2, 3.3, 4.7, 6.8], E12: [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  E24: [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1],
  E48: [1.00, 1.05, 1.10, 1.15, 1.21, 1.27, 1.33, 1.40, 1.47, 1.54, 1.62, 1.69, 1.78, 1.87, 1.96, 2.05, 2.15, 2.26, 2.37, 2.49, 2.61, 2.74, 2.87, 3.01, 3.16, 3.32, 3.48, 3.65, 3.83, 4.02, 4.22, 4.42, 4.64, 4.87, 5.11, 5.36, 5.62, 5.90, 6.19, 6.49, 6.81, 7.15, 7.50, 7.87, 8.25, 8.66, 9.09, 9.53],
  E96: [1.00, 1.02, 1.05, 1.07, 1.10, 1.13, 1.15, 1.18, 1.21, 1.24, 1.27, 1.30, 1.33, 1.37, 1.40, 1.43, 1.47, 1.50, 1.54, 1.58, 1.62, 1.65, 1.69, 1.74, 1.78, 1.82, 1.87, 1.91, 1.96, 2.00, 2.05, 2.10, 2.15, 2.21, 2.26, 2.32, 2.37, 2.43, 2.49, 2.55, 2.61, 2.67, 2.74, 2.80, 2.87, 2.94, 3.01, 3.09, 3.16, 3.24, 3.32, 3.40, 3.48, 3.57, 3.65, 3.74, 3.83, 3.92, 4.02, 4.12, 4.22, 4.32, 4.42, 4.53, 4.64, 4.75, 4.87, 4.99, 5.11, 5.23, 5.36, 5.49, 5.62, 5.76, 5.90, 6.04, 6.19, 6.34, 6.49, 6.65, 6.81, 6.98, 7.15, 7.32, 7.50, 7.68, 7.87, 8.06, 8.25, 8.45, 8.66, 8.87, 9.09, 9.31, 9.53, 9.76],
};
export function nearestStandard(value: number, series: string): { value: number; error: number; below: number; above: number } {
  const base = E_SERIES[series]; const dec = Math.floor(Math.log10(value)), scale = 10 ** dec, m = value / scale, cands = [...base, base[0] * 10].map(x => x * scale).concat([base[base.length - 1] * scale / 10]);
  let best = cands[0]; for (const c of cands) if (Math.abs(Math.log(c / value)) < Math.abs(Math.log(best / value))) best = c;
  const below = Math.max(...cands.filter(c => c <= value * (1 + 1e-9)), 0), above = Math.min(...cands.filter(c => c >= value * (1 - 1e-9))); void m;
  return { value: Number(best.toPrecision(4)), error: ((best - value) / value) * 100, below: Number(below.toPrecision(4)), above: Number(above.toPrecision(4)) };
}
export const COLORS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'] as const;
export const COLOR_HEX: Record<string, string> = { black: '#111111', brown: '#7b4a22', red: '#d62828', orange: '#f77f00', yellow: '#fcd116', green: '#2a9d4a', blue: '#1d6fd6', violet: '#8a4fd6', grey: '#8d8d8d', white: '#f2f2f2', gold: '#cfa72d', silver: '#c0c0c0' };
const TOL: Record<string, number> = { brown: 1, red: 2, green: 0.5, blue: 0.25, violet: 0.1, grey: 0.05, gold: 5, silver: 10 };
const TEMPCO: Record<string, number> = { brown: 100, red: 50, orange: 15, yellow: 25, blue: 10, violet: 5 };
export function resistorFromBands(bands: string[]): { ohms: number; tol: number; tempco?: number } {
  const n = bands.length; if (n < 3 || n > 6) throw new Error('Use 3 to 6 bands.'); const dig = (c: string) => { const i = COLORS.indexOf(c as never); if (i < 0) throw new Error(`“${c}” cannot be a digit band.`); return i; };
  const nd = n >= 5 ? 3 : 2, digits = bands.slice(0, nd).map(dig).reduce((a, d) => a * 10 + d, 0), mc = bands[nd], mult = mc === 'gold' ? 0.1 : mc === 'silver' ? 0.01 : 10 ** dig(mc), tolc = n >= 4 ? bands[nd + 1] : undefined, tol = tolc ? TOL[tolc] : 20;
  if (tolc && tol === undefined) throw new Error(`“${tolc}” is not a tolerance colour.`); const tc = n === 6 ? bands[5] : undefined; if (tc && TEMPCO[tc] === undefined) throw new Error(`“${tc}” is not a temperature-coefficient colour.`);
  return { ohms: digits * mult, tol: tol ?? 20, tempco: tc ? TEMPCO[tc] : undefined };
}
export function bandsFromValue(ohms: number, nBands: 4 | 5, tol: string): string[] {
  if (!(ohms >= 0.01)) throw new Error('Resistance must be at least 0.01 Ω.'); const nd = nBands === 5 ? 3 : 2; let exp = Math.floor(Math.log10(ohms)) - (nd - 1), sig = Math.round(ohms / 10 ** exp); if (sig >= 10 ** nd) { sig = Math.round(sig / 10); exp++; }
  if (exp < -2 || exp > 9) throw new Error('That value is outside the colour-code range.'); const digs = String(sig).padStart(nd, '0').split('').map(d => COLORS[Number(d)]); const mc = exp === -1 ? 'gold' : exp === -2 ? 'silver' : COLORS[exp]; return [...digs, mc, tol];
}
export const ledResistor = (vs: number, vf: number, ma: number) => { if (vs <= vf) throw new Error('The supply voltage must be higher than the LED forward voltage.'); const r = (vs - vf) / (ma / 1000); return { r, pw: ((vs - vf) * ma) / 1000, ledMw: vf * ma }; };
export const divider = (vin: number, r1: number, r2: number, load?: number) => { const rb = load ? parallel(r2, load) : r2; const vout = (vin * rb) / (r1 + rb); return { vout, i: vin / (r1 + rb), pr1: (vin - vout) ** 2 / r1, pr2: vout ** 2 / r2 }; };
export const tau = (r: number, c: number) => r * c;
export const cutoff = (r: number, c: number) => 1 / (2 * Math.PI * r * c);
export const xc = (f: number, c: number) => 1 / (2 * Math.PI * f * c);
export const xl = (f: number, l: number) => 2 * Math.PI * f * l;
export const resonance = (l: number, c: number) => 1 / (2 * Math.PI * Math.sqrt(l * c));
export const timer555 = (r1: number, r2: number, c: number) => { const th = 0.693 * (r1 + r2) * c, tl = 0.693 * r2 * c, per = th + tl; return { f: 1 / per, th, tl, duty: (th / per) * 100 }; };
export const awg = (n: number) => { const d = 0.127 * 92 ** ((36 - n) / 39), a = (Math.PI * d * d) / 4, rho = 1.724e-8; return { mm: d, area: a, ohmPerM: rho / (a * 1e-6), ohmPerKft: (rho / (a * 1e-6)) * 304.8 }; };
export function traceWidth(amps: number, rise: number, oz: number, external: boolean): { mil: number; mm: number } { const k = external ? 0.048 : 0.024, area = (amps / (k * rise ** 0.44)) ** (1 / 0.725), mil = area / (1.378 * oz); return { mil, mm: mil * 0.0254 }; }
export const dbFromRatio = (r: number, kind: 'power' | 'voltage') => (kind === 'power' ? 10 : 20) * Math.log10(r);
export const ratioFromDb = (db: number, kind: 'power' | 'voltage') => 10 ** (db / (kind === 'power' ? 10 : 20));
export const dbmToMw = (dbm: number) => 10 ** (dbm / 10);
export const mwToDbm = (mw: number) => 10 * Math.log10(mw);
export const C_LIGHT = 299_792_458;
export const wavelength = (f: number, vf = 1) => (C_LIGHT * vf) / f;
export const adc = (bits: number, vref: number) => ({ levels: 2 ** bits, lsb: vref / 2 ** bits });

// ── Computer hardware ───────────────────────────────────────────────────
export function raid(level: string, disks: number, size: number): { usable: number; efficiency: number; tolerates: string; min: number; ok: boolean; note: string } {
  const spec: Record<string, { min: number; usable: (n: number) => number; tol: string; note: string }> = {
    '0': { min: 2, usable: n => n, tol: 'none — any single failure loses everything', note: 'Striping: fastest, no redundancy.' },
    '1': { min: 2, usable: () => 1, tol: 'all but one disk (a full mirror)', note: 'Mirroring: usable space is one disk.' },
    '5': { min: 3, usable: n => n - 1, tol: '1 disk', note: 'Striping with single parity.' },
    '6': { min: 4, usable: n => n - 2, tol: '2 disks', note: 'Striping with double parity.' },
    '10': { min: 4, usable: n => n / 2, tol: '1 disk per mirrored pair (at least 1, up to half)', note: 'Mirrored pairs, then striped. Needs an even number of disks.' },
  }; const s = spec[level]; const ok = disks >= s.min && (level !== '10' || disks % 2 === 0);
  return { usable: ok ? s.usable(disks) * size : NaN, efficiency: ok ? (s.usable(disks) / disks) * 100 : NaN, tolerates: s.tol, min: s.min, ok, note: s.note };
}
export const UNITS_BITS: Record<string, number> = { bps: 1, Kbps: 1e3, Mbps: 1e6, Gbps: 1e9, Tbps: 1e12, 'KB/s': 8e3, 'MB/s': 8e6, 'GB/s': 8e9, 'KiB/s': 8192, 'MiB/s': 8 * 1048576, 'GiB/s': 8 * 1073741824 };
export const UNITS_BYTES: Record<string, number> = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, PB: 1e15, KiB: 1024, MiB: 1048576, GiB: 1073741824, TiB: 1099511627776 };
export const transferSeconds = (size: number, sizeUnit: string, speed: number, speedUnit: string, overheadPct = 0) => (size * UNITS_BYTES[sizeUnit] * 8 * (1 + overheadPct / 100)) / (speed * UNITS_BITS[speedUnit]);
export const human = (s: number) => { if (!Number.isFinite(s)) return '—'; if (s < 1) return `${(s * 1000).toFixed(1)} ms`; if (s < 60) return `${s.toFixed(1)} s`; const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = Math.round(s % 60); return [d && `${d} d`, h && `${h} h`, m && `${m} min`, !d && sec && `${sec} s`].filter(Boolean).join(' '); };
export function cacheGeometry(sizeBytes: number, lineBytes: number, ways: number, addrBits: number) { const lines = sizeBytes / lineBytes, sets = lines / ways, off = Math.log2(lineBytes), idx = Math.log2(sets), tag = addrBits - idx - off; const ok = [lineBytes, sets, ways].every(x => Number.isInteger(x) && x > 0) && Number.isInteger(off) && Number.isInteger(idx); return { lines, sets, off, idx, tag, ok }; }
export const uart = (baud: number, data: number, parity: boolean, stop: number) => { const bits = 1 + data + (parity ? 1 : 0) + stop; return { bits, bytesPerSec: baud / bits, byteTime: bits / baud, efficiency: (data / bits) * 100 }; };
export const rawVideo = (w: number, h: number, fps: number, bitsPerPixel: number) => { const bps = w * h * fps * bitsPerPixel; return { bps, perFrame: (w * h * bitsPerPixel) / 8, perHour: (bps / 8) * 3600 }; };
export const cpuTime = (instr: number, cpi: number, ghz: number) => { const cycles = instr * cpi, sec = cycles / (ghz * 1e9); return { cycles, sec, mips: instr / sec / 1e6 }; };
export const batteryHours = (mah: number, loadMa: number, efficiencyPct = 85, depthPct = 100) => (mah * (efficiencyPct / 100) * (depthPct / 100)) / loadMa;
