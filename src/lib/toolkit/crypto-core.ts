import { ToolError } from './define';

export const bytesToHex = (b: Uint8Array) => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export const randBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

/** Unbiased random integer in [0, max). */
export function randInt(max: number): number {
  if (max <= 0 || max > 2 ** 32) throw new ToolError('Invalid range.');
  const lim = Math.floor(2 ** 32 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= lim);
  return buf[0] % max;
}

// MD5 (WebCrypto has none). RFC 1321.
export function md5(data: Uint8Array): string {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const n = data.length, padded = new Uint8Array(((n + 8) >> 6 << 6) + 64);
  padded.set(data); padded[n] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, (n * 8) >>> 0, true);
  dv.setUint32(padded.length - 4, Math.floor((n * 8) / 2 ** 32), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let off = 0; off < padded.length; off += 64) {
    const M = Array.from({ length: 16 }, (_, i) => dv.getUint32(off + i * 4, true));
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      const s = S[(i >> 4) * 4 + (i % 4)];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16), o = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => o.setUint32(i * 4, v, true));
  return bytesToHex(out);
}

const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(data: Uint8Array): string {
  let c = 0xffffffff;
  for (const b of data) c = CRC_T[(c ^ b) & 255] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export async function digest(algo: string, data: Uint8Array): Promise<string> {
  if (algo === 'MD5') return md5(data);
  if (algo === 'CRC32') return crc32(data);
  return bytesToHex(new Uint8Array(await crypto.subtle.digest(algo, data as BufferSource)));
}
export async function hmac(algo: string, key: Uint8Array, data: Uint8Array): Promise<string> {
  if (algo === 'MD5' || algo === 'CRC32') throw new ToolError('HMAC supports SHA-1/256/384/512.');
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: algo }, false, ['sign']);
  return bytesToHex(new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource)));
}

// ── Base32 / TOTP (RFC 6238) ─────────────────────────────────────────────
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Decode(s: string): Uint8Array {
  const t = s.toUpperCase().replace(/[\s=-]/g, '');
  if (!t) throw new ToolError('Enter a Base32 secret.');
  let bits = '';
  for (const ch of t) { const i = B32.indexOf(ch); if (i < 0) throw new ToolError(`"${ch}" is not valid in a Base32 secret.`); bits += i.toString(2).padStart(5, '0'); }
  return Uint8Array.from({ length: Math.floor(bits.length / 8) }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2));
}
export function base32Encode(b: Uint8Array): string {
  let bits = '', out = '';
  for (const x of b) bits += x.toString(2).padStart(8, '0');
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out;
}
export async function totp(secret: string, opts: { digits?: number; period?: number; algo?: string; time?: number } = {}): Promise<string> {
  const { digits = 6, period = 30, algo = 'SHA-1', time = Date.now() } = opts;
  const counter = BigInt(Math.floor(time / 1000 / period));
  const msg = new Uint8Array(8); new DataView(msg.buffer).setBigUint64(0, counter);
  const key = await crypto.subtle.importKey('raw', base32Decode(secret) as BufferSource, { name: 'HMAC', hash: algo }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const o = h[h.length - 1] & 15;
  const code = (((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 10 ** digits;
  return String(code).padStart(digits, '0');
}

// ── PEM / OpenSSH key export ─────────────────────────────────────────────
export const toB64 = (b: ArrayBuffer | Uint8Array) => { const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
export const pem = (label: string, der: ArrayBuffer) => `-----BEGIN ${label}-----\n${toB64(der).match(/.{1,64}/g)!.join('\n')}\n-----END ${label}-----\n`;
const u32 = (n: number) => Uint8Array.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const sshStr = (b: Uint8Array) => { const o = new Uint8Array(4 + b.length); o.set(u32(b.length)); o.set(b, 4); return o; };
const mpint = (b: Uint8Array) => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; const t = b.slice(i); return sshStr(t[0] & 0x80 ? Uint8Array.from([0, ...t]) : t); };
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((a, x) => a + x.length, 0)); let k = 0; for (const x of p) { o.set(x, k); k += x.length; } return o; };
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));

export async function sshPublicKey(key: CryptoKey, comment: string): Promise<string> {
  const jwk = await crypto.subtle.exportKey('jwk', key);
  const enc = new TextEncoder();
  let blob: Uint8Array;
  if (jwk.kty === 'RSA') blob = cat(sshStr(enc.encode('ssh-rsa')), mpint(unb64u(jwk.e!)), mpint(unb64u(jwk.n!)));
  else if (jwk.kty === 'OKP') blob = cat(sshStr(enc.encode('ssh-ed25519')), sshStr(unb64u(jwk.x!)));
  else throw new ToolError('Unsupported key type for OpenSSH export.');
  return `${jwk.kty === 'RSA' ? 'ssh-rsa' : 'ssh-ed25519'} ${toB64(blob)}${comment ? ' ' + comment : ''}`;
}

export async function deriveAesKey(pw: string, salt: Uint8Array, usage: KeyUsage[]): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, usage);
}
