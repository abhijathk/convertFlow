// Developer & security helpers added from the it-tools / CyberChef audit: extra encodings, classic ciphers,
// non-cryptographic hashes, ID validators, ID/timestamp decoders, X.509 parsing, docker → compose and a jq subset.
// Pure functions only — unit-tested.

const te = new TextEncoder(), td = new TextDecoder('utf-8', { fatal: false });
export const utf8 = (s: string) => te.encode(s);
export const fromUtf8 = (b: Uint8Array) => td.decode(b);

// ── Base-N encodings ─────────────────────────────────────────────────────
function baseXEncode(bytes: Uint8Array, alphabet: string): string {
  if (!bytes.length) return '';
  let zeros = 0; while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const base = BigInt(alphabet.length); let n = 0n; for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = ''; while (n > 0n) { out = alphabet[Number(n % base)] + out; n /= base; }
  return alphabet[0].repeat(zeros) + out;
}
function baseXDecode(s: string, alphabet: string, name: string): Uint8Array {
  const t = s.trim(); if (!t) return new Uint8Array();
  let zeros = 0; while (zeros < t.length && t[zeros] === alphabet[0]) zeros++;
  const base = BigInt(alphabet.length); let n = 0n;
  for (const ch of t) { const i = alphabet.indexOf(ch); if (i < 0) throw new Error(`“${ch}” is not a ${name} character.`); n = n * base + BigInt(i); }
  const out: number[] = []; while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n; }
  return new Uint8Array([...Array(zeros).fill(0), ...out]);
}
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export const base58 = { enc: (b: Uint8Array) => baseXEncode(b, B58), dec: (s: string) => baseXDecode(s, B58, 'Base58') };
export const base62 = { enc: (b: Uint8Array) => baseXEncode(b, B62), dec: (s: string) => baseXDecode(s, B62, 'Base62') };

/** Ascii85 (Adobe variant, with optional <~ ~> delimiters and z for four zero bytes). */
export function ascii85Encode(b: Uint8Array, delims = true): string {
  let out = '';
  for (let i = 0; i < b.length; i += 4) {
    const chunk = [b[i] ?? 0, b[i + 1] ?? 0, b[i + 2] ?? 0, b[i + 3] ?? 0], n = Math.min(4, b.length - i);
    let v = ((chunk[0] << 24) | (chunk[1] << 16) | (chunk[2] << 8) | chunk[3]) >>> 0;
    if (v === 0 && n === 4) { out += 'z'; continue; }
    const c: string[] = []; for (let k = 0; k < 5; k++) { c.unshift(String.fromCharCode(33 + (v % 85))); v = Math.floor(v / 85); }
    out += c.slice(0, n + 1).join('');
  }
  return delims ? `<~${out}~>` : out;
}
export function ascii85Decode(s: string): Uint8Array {
  const t = s.replace(/^\s*<~/, '').replace(/~>\s*$/, '').replace(/\s+/g, '').replace(/z/g, '!!!!!');
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 5) {
    const grp = t.slice(i, i + 5), n = grp.length; if (n === 1) throw new Error('A final Ascii85 group cannot be a single character.');
    const g = grp.padEnd(5, 'u'); let v = 0;
    for (const ch of g) { const c = ch.charCodeAt(0) - 33; if (c < 0 || c > 84) throw new Error(`“${ch}” is not an Ascii85 character.`); v = v * 85 + c; }
    if (v > 0xffffffff) throw new Error('Invalid Ascii85 group.');
    const bytes = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; out.push(...bytes.slice(0, n - 1));
  }
  return new Uint8Array(out);
}
const Z85 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#';
export function z85Encode(b: Uint8Array): string {
  if (b.length % 4) throw new Error('Z85 needs input whose length is a multiple of 4 bytes.');
  let out = ''; for (let i = 0; i < b.length; i += 4) { let v = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0; const c: string[] = []; for (let k = 0; k < 5; k++) { c.unshift(Z85[v % 85]); v = Math.floor(v / 85); } out += c.join(''); }
  return out;
}
export function z85Decode(s: string): Uint8Array {
  const t = s.replace(/\s+/g, ''); if (t.length % 5) throw new Error('Z85 text length must be a multiple of 5.');
  const out: number[] = []; for (let i = 0; i < t.length; i += 5) { let v = 0; for (const ch of t.slice(i, i + 5)) { const c = Z85.indexOf(ch); if (c < 0) throw new Error(`“${ch}” is not a Z85 character.`); v = v * 85 + c; } out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  return new Uint8Array(out);
}

// ── Punycode (RFC 3492) and IDNA domains ─────────────────────────────────
const PB = 36, TMIN = 1, TMAX = 26, SKEW = 38, DAMP = 700, IB = 72, IN = 128;
const adapt = (delta: number, num: number, first: boolean) => { delta = first ? Math.floor(delta / DAMP) : delta >> 1; delta += Math.floor(delta / num); let k = 0; while (delta > ((PB - TMIN) * TMAX) >> 1) { delta = Math.floor(delta / (PB - TMIN)); k += PB; } return k + Math.floor(((PB - TMIN + 1) * delta) / (delta + SKEW)); };
const digit = (d: number) => String.fromCharCode(d + 22 + 75 * +(d < 26));
export function punyEncode(input: string): string {
  const cps = [...input].map(c => c.codePointAt(0)!); let n = IN, delta = 0, bias = IB, out = cps.filter(c => c < 128).map(c => String.fromCharCode(c)).join('');
  const b = out.length; let h = b; if (b) out += '-';
  while (h < cps.length) {
    const m = Math.min(...cps.filter(c => c >= n)); delta += (m - n) * (h + 1); n = m;
    for (const c of cps) { if (c < n) delta++; if (c === n) { let q = delta; for (let k = PB; ; k += PB) { const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias; if (q < t) break; out += digit(t + ((q - t) % (PB - t))); q = Math.floor((q - t) / (PB - t)); } out += digit(q); bias = adapt(delta, h + 1, h === b); delta = 0; h++; } }
    delta++; n++;
  }
  return out;
}
export function punyDecode(input: string): string {
  const out: number[] = []; let n = IN, i = 0, bias = IB; const basic = input.lastIndexOf('-');
  for (let j = 0; j < Math.max(0, basic); j++) out.push(input.charCodeAt(j));
  for (let idx = basic > 0 ? basic + 1 : 0; idx < input.length;) {
    const oldi = i; let w = 1;
    for (let k = PB; ; k += PB) {
      if (idx >= input.length) throw new Error('Invalid Punycode.');
      const cp = input.charCodeAt(idx++), d = cp - 48 < 10 ? cp - 22 : cp - 65 < 26 ? cp - 65 : cp - 97 < 26 ? cp - 97 : PB;
      if (d >= PB) throw new Error('Invalid Punycode character.');
      i += d * w; const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias; if (d < t) break; w *= PB - t;
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0); n += Math.floor(i / (out.length + 1)); i %= out.length + 1; out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}
export const domainToAscii = (d: string) => d.split('.').map(l => (/[^\x00-\x7f]/.test(l) ? 'xn--' + punyEncode(l.toLowerCase()) : l)).join('.');
export const domainToUnicode = (d: string) => d.split('.').map(l => (/^xn--/i.test(l) ? punyDecode(l.slice(4)) : l)).join('.');

// ── Quoted-printable, uuencode, Braille ──────────────────────────────────
export function qpEncode(s: string): string {
  const b = utf8(s); let line = '', out = '';
  const push = (tok: string) => { if (line.length + tok.length > 75) { out += line + '=\r\n'; line = ''; } line += tok; };
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c === 13 && b[i + 1] === 10) { out += line.replace(/[ \t]$/, m => `=${m.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`) + '\r\n'; line = ''; i++; continue; }
    if (c === 10) { out += line.replace(/[ \t]$/, m => `=${m.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`) + '\r\n'; line = ''; continue; }
    push((c >= 33 && c <= 126 && c !== 61) || c === 32 || c === 9 ? String.fromCharCode(c) : `=${c.toString(16).toUpperCase().padStart(2, '0')}`);
  }
  return out + line.replace(/[ \t]$/, m => `=${m.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}
export function qpDecode(s: string): string {
  const t = s.replace(/=\r?\n/g, ''); const out: number[] = [];
  for (let i = 0; i < t.length; i++) { if (t[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) { out.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; } else out.push(...utf8(t[i])); }
  return fromUtf8(new Uint8Array(out));
}
export function uuencode(b: Uint8Array, name = 'file.txt'): string {
  const ch = (v: number) => String.fromCharCode(v ? v + 32 : 96); const lines: string[] = [`begin 644 ${name}`];
  for (let i = 0; i < b.length; i += 45) { const part = b.slice(i, i + 45); let l = ch(part.length); for (let j = 0; j < part.length; j += 3) { const [x, y, z] = [part[j], part[j + 1] ?? 0, part[j + 2] ?? 0]; l += ch(x >> 2) + ch(((x & 3) << 4) | (y >> 4)) + ch(((y & 15) << 2) | (z >> 6)) + ch(z & 63); } lines.push(l); }
  lines.push('`', 'end'); return lines.join('\n');
}
export function uudecode(s: string): { name: string; bytes: Uint8Array } {
  const lines = s.split(/\r?\n/); const start = lines.findIndex(l => /^begin\s+\d{3,4}\s+/.test(l)); if (start < 0) throw new Error('No “begin” line found.');
  const name = lines[start].replace(/^begin\s+\d+\s+/, ''); const out: number[] = []; const v = (c: string) => (c.charCodeAt(0) - 32) & 63;
  for (const l of lines.slice(start + 1)) { if (l === 'end' || l === '`' || !l) { if (l === 'end') break; continue; } const n = v(l[0]); const bytes: number[] = []; for (let i = 1; i + 3 < l.length + 1; i += 4) { const [a, b2, c, d] = [v(l[i] ?? '`'), v(l[i + 1] ?? '`'), v(l[i + 2] ?? '`'), v(l[i + 3] ?? '`')]; bytes.push((a << 2) | (b2 >> 4), ((b2 & 15) << 4) | (c >> 2), ((c & 3) << 6) | d); } out.push(...bytes.slice(0, n)); }
  return { name, bytes: new Uint8Array(out) };
}
// Grade-1 (uncontracted) English Braille as Unicode patterns.
const BR_LETTERS = '⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞⠥⠧⠺⠭⠽⠵', BR_PUNCT: Record<string, string> = { ',': '⠂', ';': '⠆', ':': '⠒', '.': '⠲', '!': '⠖', '?': '⠦', "'": '⠄', '-': '⠤', '(': '⠐⠣', ')': '⠐⠜', '"': '⠶', '/': '⠸⠌' };
const BR_NUM = '⠼', BR_CAP = '⠠';
export function toBraille(s: string): string {
  let out = '', inNum = false;
  for (const ch of s) {
    if (/[0-9]/.test(ch)) { if (!inNum) { out += BR_NUM; inNum = true; } out += BR_LETTERS[(+ch + 9) % 10]; continue; }
    if (ch === '.' && inNum) { out += '⠲'; continue; }
    inNum = false;
    if (/[a-z]/.test(ch)) out += BR_LETTERS[ch.charCodeAt(0) - 97];
    else if (/[A-Z]/.test(ch)) out += BR_CAP + BR_LETTERS[ch.charCodeAt(0) - 65];
    else if (ch === ' ') out += '⠀';
    else out += BR_PUNCT[ch] ?? ch;
  }
  return out;
}
export function fromBraille(s: string): string {
  let out = '', cap = false, num = false; const P = Object.fromEntries(Object.entries(BR_PUNCT).map(([k, v]) => [v, k]));
  const chars = [...s];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i], two = ch + (chars[i + 1] ?? '');
    if (ch === BR_CAP) { cap = true; continue; } if (ch === BR_NUM) { num = true; continue; }
    if (ch === '⠀' || ch === ' ') { out += ' '; num = false; continue; }
    if (P[two]) { out += P[two]; i++; num = false; continue; }
    const li = BR_LETTERS.indexOf(ch);
    if (li >= 0) { if (num && li < 10) out += String((li + 1) % 10); else { const l = String.fromCharCode(97 + li); out += cap ? l.toUpperCase() : l; num = false; } cap = false; continue; }
    if (num && ch === '⠲') { out += '.'; continue; }
    out += P[ch] ?? ch; num = false;
  }
  return out;
}

// ── Classic ciphers ──────────────────────────────────────────────────────
const shiftLetter = (c: string, k: number) => { const base = c <= 'Z' ? 65 : 97; return String.fromCharCode(((((c.charCodeAt(0) - base + k) % 26) + 26) % 26) + base); };
export function vigenere(s: string, key: string, decrypt: boolean): string {
  const k = key.toLowerCase().replace(/[^a-z]/g, ''); if (!k) throw new Error('The key needs at least one letter.');
  let j = 0; return s.replace(/[A-Za-z]/g, c => shiftLetter(c, (decrypt ? -1 : 1) * (k.charCodeAt(j++ % k.length) - 97)));
}
export const atbash = (s: string) => s.replace(/[A-Za-z]/g, c => { const base = c <= 'Z' ? 65 : 97; return String.fromCharCode(base + 25 - (c.charCodeAt(0) - base)); });
export function affine(s: string, a: number, b: number, decrypt: boolean): string {
  const g = (x: number, y: number): number => (y ? g(y, x % y) : x); if (g(((a % 26) + 26) % 26, 26) !== 1) throw new Error('“a” must be coprime with 26 (1, 3, 5, 7, 9, 11, 15, 17, 19, 21, 23 or 25).');
  let inv = 1; while (((a * inv) % 26 + 26) % 26 !== 1) inv++;
  return s.replace(/[A-Za-z]/g, c => { const base = c <= 'Z' ? 65 : 97, x = c.charCodeAt(0) - base; const y = decrypt ? inv * (x - b) : a * x + b; return String.fromCharCode((((y % 26) + 26) % 26) + base); });
}
export function railFence(s: string, rails: number, decrypt: boolean): string {
  if (rails < 2) return s; const n = s.length, cycle = 2 * rails - 2, pattern = Array.from({ length: n }, (_, i) => { const p = i % cycle; return p < rails ? p : cycle - p; });
  if (!decrypt) return Array.from({ length: rails }, (_, r) => [...s].filter((_, i) => pattern[i] === r).join('')).join('');
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => pattern[x] - pattern[y] || x - y); const out = Array<string>(n); order.forEach((pos, k) => (out[pos] = s[k])); return out.join('');
}
const BACON = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const baconEncode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').split('').map(c => (BACON.indexOf(c)).toString(2).padStart(5, '0').replace(/0/g, 'A').replace(/1/g, 'B')).join(' ');
export const baconDecode = (s: string) => (s.toUpperCase().replace(/[^AB]/g, '').match(/.{5}/g) ?? []).map(g => BACON[parseInt(g.replace(/A/g, '0').replace(/B/g, '1'), 2)] ?? '?').join('');

// ── Non-cryptographic hashes ─────────────────────────────────────────────
export function murmur3_32(b: Uint8Array, seed = 0): number {
  let h = seed >>> 0; const c1 = 0xcc9e2d51, c2 = 0x1b873593, n = b.length & ~3;
  for (let i = 0; i < n; i += 4) { let k = b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24); k = Math.imul(k, c1); k = (k << 15) | (k >>> 17); k = Math.imul(k, c2); h ^= k; h = (h << 13) | (h >>> 19); h = (Math.imul(h, 5) + 0xe6546b64) | 0; }
  let k = 0; switch (b.length & 3) { case 3: k ^= b[n + 2] << 16; // falls through
    case 2: k ^= b[n + 1] << 8; // falls through
    case 1: k ^= b[n]; k = Math.imul(k, c1); k = (k << 15) | (k >>> 17); k = Math.imul(k, c2); h ^= k; }
  h ^= b.length; h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0;
}
export function fnv1a32(b: Uint8Array): number { let h = 0x811c9dc5; for (const x of b) { h ^= x; h = Math.imul(h, 0x01000193); } return h >>> 0; }
export function fnv1a64(b: Uint8Array): bigint { let h = 0xcbf29ce484222325n; for (const x of b) { h ^= BigInt(x); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; } return h; }
export function fnv1_32(b: Uint8Array): number { let h = 0x811c9dc5; for (const x of b) { h = Math.imul(h, 0x01000193); h ^= x; } return h >>> 0; }
export function adler32(b: Uint8Array): number { let a = 1, c = 0; for (const x of b) { a = (a + x) % 65521; c = (c + a) % 65521; } return ((c << 16) | a) >>> 0; }
export function djb2(b: Uint8Array): number { let h = 5381; for (const x of b) h = (Math.imul(h, 33) + x) >>> 0; return h; }

// ── Validators ───────────────────────────────────────────────────────────
export function luhnValid(num: string): boolean { const d = num.replace(/\D/g, ''); if (d.length < 2) return false; let s = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } s += x; } return s % 10 === 0; }
export function luhnCheckDigit(num: string): number { const d = num.replace(/\D/g, '') + '0'; for (let c = 0; c < 10; c++) if (luhnValid(d.slice(0, -1) + c)) return c; return 0; }
export function cardBrand(num: string): string {
  const d = num.replace(/\D/g, '');
  const rules: [RegExp, string][] = [[/^4/, 'Visa'], [/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/, 'Mastercard'], [/^3[47]/, 'American Express'], [/^(6011|65|64[4-9]|622)/, 'Discover'], [/^35(2[89]|[3-8])/, 'JCB'], [/^3(0[0-5]|[68])/, 'Diners Club'], [/^62/, 'UnionPay'], [/^(5018|5020|5038|5893|6304|6759|676[1-3])/, 'Maestro'], [/^220[0-4]/, 'Mir'], [/^(60|65|81|82|508)/, 'RuPay']];
  return rules.find(([r]) => r.test(d))?.[1] ?? 'unknown issuer';
}
const IBAN_LEN: Record<string, number> = { AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BR: 29, BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20, LU: 20, LV: 21, LY: 25, MC: 27, MD: 24, ME: 22, MK: 19, MR: 27, MT: 31, MU: 30, NL: 18, NO: 15, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SC: 31, SD: 18, SE: 24, SI: 19, SK: 24, SM: 27, SO: 23, ST: 25, SV: 28, TL: 23, TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20 };
export function ibanCheck(iban: string): { ok: boolean; country: string; reason?: string; formatted: string; bban: string } {
  const t = iban.replace(/\s+/g, '').toUpperCase(), country = t.slice(0, 2), formatted = t.replace(/(.{4})/g, '$1 ').trim();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(t)) return { ok: false, country, reason: 'An IBAN is two letters, two check digits, then letters and digits.', formatted, bban: '' };
  if (!IBAN_LEN[country]) return { ok: false, country, reason: `${country} is not a country that uses IBAN.`, formatted, bban: '' };
  if (t.length !== IBAN_LEN[country]) return { ok: false, country, reason: `${country} IBANs have ${IBAN_LEN[country]} characters; this has ${t.length}.`, formatted, bban: t.slice(4) };
  const num = (t.slice(4) + t.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
  let r = 0; for (const ch of num) r = (r * 10 + +ch) % 97;
  return r === 1 ? { ok: true, country, formatted, bban: t.slice(4) } : { ok: false, country, reason: 'The check digits do not match (mod-97 test failed) — a character is probably mistyped.', formatted, bban: t.slice(4) };
}
export function isbnCheck(s: string): { ok: boolean; kind: string; isbn10?: string; isbn13?: string; reason?: string } {
  const t = s.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(t)) {
    const sum = [...t].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0); if (sum % 11) return { ok: false, kind: 'ISBN-10', reason: 'The check digit is wrong.' };
    const b = '978' + t.slice(0, 9), cd = (10 - ([...b].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10)) % 10; return { ok: true, kind: 'ISBN-10', isbn10: t, isbn13: b + cd };
  }
  if (/^\d{13}$/.test(t)) {
    const sum = [...t].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0); if (sum % 10) return { ok: false, kind: 'ISBN-13', reason: 'The check digit is wrong.' };
    if (!/^97[89]/.test(t)) return { ok: false, kind: 'EAN-13', reason: 'A valid EAN-13 barcode, but ISBNs start with 978 or 979.' };
    let i10: string | undefined; if (t.startsWith('978')) { const b = t.slice(3, 12), s10 = [...b].reduce((a, c, i) => a + +c * (10 - i), 0), cd = (11 - (s10 % 11)) % 11; i10 = b + (cd === 10 ? 'X' : String(cd)); }
    return { ok: true, kind: 'ISBN-13', isbn13: t, isbn10: i10 };
  }
  return { ok: false, kind: '?', reason: 'An ISBN has 10 or 13 digits (ISBN-10 may end in X).' };
}
const VIN_W = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2], VIN_V: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const WMI: [RegExp, string][] = [[/^1|^4|^5/, 'United States'], [/^2/, 'Canada'], [/^3[A-W]/, 'Mexico'], [/^J/, 'Japan'], [/^K[L-R]/, 'South Korea'], [/^L/, 'China'], [/^MA|^MB|^MC|^MD|^ME/, 'India'], [/^S[A-M]/, 'United Kingdom'], [/^V[F-R]/, 'France'], [/^V[S-W]/, 'Spain'], [/^W/, 'Germany'], [/^Y[S-W]/, 'Sweden'], [/^Z[A-R]/, 'Italy'], [/^9[A-E]|^93|^94/, 'Brazil'], [/^6[A-W]/, 'Australia'], [/^T[J-P]/, 'Czechia'], [/^V[1-5]/, 'Austria'], [/^XL/, 'Netherlands'], [/^Y[1-2]/, 'Finland'], [/^NM|^NT/, 'Turkey']];
const VIN_YEAR = 'ABCDEFGHJKLMNPRSTVWXY123456789';
export function vinCheck(s: string): { ok: boolean; reason?: string; country: string; years: string; checkDigit: string; expected: string } {
  const v = s.replace(/\s+/g, '').toUpperCase(); const base = { country: '—', years: '—', checkDigit: v[8] ?? '', expected: '' };
  if (v.length !== 17) return { ok: false, reason: `A VIN has 17 characters; this has ${v.length}.`, ...base };
  if (/[IOQ]/.test(v)) return { ok: false, reason: 'VINs never contain I, O or Q (they look like 1 and 0).', ...base };
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) return { ok: false, reason: 'Only letters and digits are allowed.', ...base };
  const sum = [...v].reduce((a, c, i) => a + (/\d/.test(c) ? +c : VIN_V[c]) * VIN_W[i], 0), r = sum % 11, expected = r === 10 ? 'X' : String(r);
  const yi = VIN_YEAR.indexOf(v[9]), years = yi < 0 ? '—' : `${1980 + yi} or ${2010 + yi}`;
  const country = WMI.find(([re]) => re.test(v))?.[1] ?? 'unknown';
  return { ok: v[8] === expected, reason: v[8] === expected ? undefined : `The check digit (9th character) should be ${expected} for North American VINs. Many vehicles built for other markets do not use a check digit.`, country, years, checkDigit: v[8], expected };
}

// ── IDs and timestamps ───────────────────────────────────────────────────
const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function ulid(ms = Date.now(), rand: Uint8Array = crypto.getRandomValues(new Uint8Array(10))): string {
  let t = ''; let m = ms; for (let i = 0; i < 10; i++) { t = CROCK[m % 32] + t; m = Math.floor(m / 32); }
  let r = 0n; for (const b of rand) r = (r << 8n) | BigInt(b); let rs = ''; for (let i = 0; i < 16; i++) { rs = CROCK[Number(r & 31n)] + rs; r >>= 5n; }
  return t + rs;
}
export const ulidTime = (id: string) => { const t = id.slice(0, 10).toUpperCase(); let ms = 0; for (const ch of t) { const v = CROCK.indexOf(ch); if (v < 0) throw new Error('Not a ULID.'); ms = ms * 32 + v; } return ms; };
export function randomMac(opts: { prefix?: string; local?: boolean; sep?: string; upper?: boolean } = {}): string {
  const b = crypto.getRandomValues(new Uint8Array(6)); const pre = (opts.prefix ?? '').replace(/[^0-9a-f]/gi, '');
  for (let i = 0; i < Math.min(6, pre.length >> 1); i++) b[i] = parseInt(pre.slice(i * 2, i * 2 + 2), 16);
  if (!pre && opts.local !== false) b[0] = (b[0] | 0x02) & 0xfe; // locally administered, unicast
  const hex = [...b].map(x => x.toString(16).padStart(2, '0')); const s = hex.join(opts.sep ?? ':'); return opts.upper ? s.toUpperCase() : s;
}
export const SNOWFLAKE_EPOCHS: Record<string, [string, number]> = { discord: ['Discord', 1420070400000], twitter: ['X / Twitter', 1288834974657], instagram: ['Instagram', 1314220021721], unix: ['Unix (no offset)', 0] };
export function snowflake(id: string, epoch: number) {
  const n = BigInt(id.trim()); const ms = Number(n >> 22n) + epoch;
  return { ms, worker: Number((n >> 17n) & 31n), process: Number((n >> 12n) & 31n), seq: Number(n & 4095n), machine: Number((n >> 12n) & 1023n) };
}
/** Windows FILETIME (100-ns ticks since 1601-01-01 UTC) ⇄ Unix ms. */
export const FILETIME_OFFSET = 11644473600000n;
export const filetimeToMs = (ft: bigint) => Number(ft / 10000n - FILETIME_OFFSET);
export const msToFiletime = (ms: number) => (BigInt(Math.round(ms)) + FILETIME_OFFSET) * 10000n;
/** .NET DateTime ticks (100 ns since 0001-01-01). */
export const dotnetTicksToMs = (t: bigint) => Number(t / 10000n - 62135596800000n);
/** Excel serial date (1900 system, with the 1900 leap-year bug) ⇄ Unix ms. */
export const excelToMs = (serial: number) => Math.round((serial - 25569) * 86400000);
export const msToExcel = (ms: number) => ms / 86400000 + 25569;
export const COCOA_EPOCH = 978307200000; // 2001-01-01 UTC
export const GPS_EPOCH = 315964800000; // 1980-01-06 UTC (ignoring leap seconds: GPS = UTC + 18 s since 2017)

// ── URL defanging ────────────────────────────────────────────────────────
export const defang = (s: string) => s.replace(/\bhttps?:\/\//gi, m => m.replace(/^h/i, c => (c === 'H' ? 'HXX' : 'hxx')).replace(/tt/i, 'xx').replace(/^hxxxx/i, 'hxx')).replace(/\b(hxxps?|ftp)/gi, m => m).replace(/(\w)\.(?=\w)/g, '$1[.]').replace(/@/g, '[@]').replace(/:\/\//g, '[://]');
export const refang = (s: string) => s.replace(/\[\.\]|\(\.\)|\{\.\}/g, '.').replace(/\[@\]|\(@\)/g, '@').replace(/\[:\/\/\]/g, '://').replace(/\bhxxp/gi, m => (m[0] === 'H' ? 'HTTP' : 'http')).replace(/\[:\]/g, ':');

// ── X.509 / ASN.1 DER ────────────────────────────────────────────────────
export interface Asn1 { tag: number; cls: number; constructed: boolean; start: number; hdr: number; len: number; children?: Asn1[]; bytes: Uint8Array }
export function asn1Parse(b: Uint8Array, off = 0, end = b.length): Asn1[] {
  const out: Asn1[] = [];
  while (off < end) {
    const t = b[off]; let p = off + 1, len = b[p++]; if (len === undefined) throw new Error('Truncated ASN.1 data.');
    if (len & 0x80) { const n = len & 0x7f; if (n > 4) throw new Error('ASN.1 length too large.'); len = 0; for (let i = 0; i < n; i++) len = len * 256 + b[p++]; }
    if (p + len > end) throw new Error('ASN.1 element runs past the end of the data.');
    const node: Asn1 = { tag: t & 0x1f, cls: t >> 6, constructed: !!(t & 0x20), start: off, hdr: p - off, len, bytes: b.subarray(p, p + len) };
    if (node.constructed) node.children = asn1Parse(b, p, p + len);
    else if (node.cls === 0 && node.tag === 3 && len > 1 && b[p] === 0) { try { const inner = asn1Parse(b, p + 1, p + len); if (inner.length && inner[0].start === p + 1 && inner.reduce((a, x) => a + x.hdr + x.len, 0) === len - 1) node.children = inner; } catch { /* plain bit string */ } }
    out.push(node); off = p + len;
  }
  return out;
}
export function pemToDer(pem: string): { label: string; der: Uint8Array }[] {
  const re = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g; const out: { label: string; der: Uint8Array }[] = []; let m;
  while ((m = re.exec(pem))) { const b64 = m[2].replace(/[^A-Za-z0-9+/=]/g, ''); const bin = atob(b64); out.push({ label: m[1], der: Uint8Array.from(bin, c => c.charCodeAt(0)) }); }
  if (!out.length) { const b64 = pem.replace(/\s+/g, ''); if (/^[A-Za-z0-9+/=]+$/.test(b64) && b64.length > 40) out.push({ label: 'CERTIFICATE', der: Uint8Array.from(atob(b64), c => c.charCodeAt(0)) }); }
  return out;
}
export function oidString(b: Uint8Array): string { const parts = [Math.floor(b[0] / 40), b[0] % 40]; let v = 0; for (let i = 1; i < b.length; i++) { v = v * 128 + (b[i] & 0x7f); if (!(b[i] & 0x80)) { parts.push(v); v = 0; } } return parts.join('.'); }
export const OIDS: Record<string, string> = {
  '2.5.4.3': 'CN', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.5': 'serialNumber', '1.2.840.113549.1.9.1': 'emailAddress', '2.5.4.97': 'organizationIdentifier', '0.9.2342.19200300.100.1.25': 'DC',
  '1.2.840.113549.1.1.1': 'RSA', '1.2.840.10045.2.1': 'EC', '1.3.101.112': 'Ed25519', '1.3.101.113': 'Ed448', '1.2.840.113549.1.1.11': 'sha256WithRSAEncryption', '1.2.840.113549.1.1.12': 'sha384WithRSAEncryption', '1.2.840.113549.1.1.13': 'sha512WithRSAEncryption', '1.2.840.113549.1.1.5': 'sha1WithRSAEncryption', '1.2.840.113549.1.1.10': 'RSASSA-PSS', '1.2.840.10045.4.3.2': 'ecdsa-with-SHA256', '1.2.840.10045.4.3.3': 'ecdsa-with-SHA384', '1.2.840.10045.4.3.4': 'ecdsa-with-SHA512',
  '1.2.840.10045.3.1.7': 'P-256', '1.3.132.0.34': 'P-384', '1.3.132.0.35': 'P-521',
  '2.5.29.17': 'Subject Alternative Name', '2.5.29.19': 'Basic Constraints', '2.5.29.15': 'Key Usage', '2.5.29.37': 'Extended Key Usage', '2.5.29.14': 'Subject Key Identifier', '2.5.29.35': 'Authority Key Identifier', '2.5.29.31': 'CRL Distribution Points', '1.3.6.1.5.5.7.1.1': 'Authority Information Access', '2.5.29.32': 'Certificate Policies', '1.3.6.1.4.1.11129.2.4.2': 'Signed Certificate Timestamps',
  '1.3.6.1.5.5.7.3.1': 'TLS server auth', '1.3.6.1.5.5.7.3.2': 'TLS client auth', '1.3.6.1.5.5.7.3.3': 'Code signing', '1.3.6.1.5.5.7.3.4': 'Email protection', '1.3.6.1.5.5.7.3.8': 'Time stamping', '1.3.6.1.5.5.7.3.9': 'OCSP signing',
  '1.2.840.113549.1.9.14': 'Requested extensions',
};
const hex = (b: Uint8Array, sep = ':') => [...b].map(x => x.toString(16).padStart(2, '0')).join(sep).toUpperCase();
function asn1Time(n: Asn1): Date { const s = fromUtf8(n.bytes); const m = n.tag === 23 ? s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/) : s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/); if (!m) return new Date(NaN); const y = n.tag === 23 ? (+m[1] < 50 ? 2000 + +m[1] : 1900 + +m[1]) : +m[1]; return new Date(Date.UTC(y, +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0))); }
function asn1Name(n: Asn1): string { return (n.children ?? []).map(set => (set.children ?? []).map(atv => { const [o, v] = atv.children ?? []; return `${OIDS[oidString(o.bytes)] ?? oidString(o.bytes)}=${fromUtf8(v.bytes)}`; }).join('+')).join(', '); }
function bigHex(b: Uint8Array) { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; return hex(b.subarray(i)); }
export interface CertInfo { kind: 'certificate' | 'csr'; subject: string; issuer?: string; serial?: string; notBefore?: Date; notAfter?: Date; sigAlg: string; keyAlg: string; keySize: string; san: string[]; extensions: [string, string][]; version: number }
function keyInfo(spki: Asn1): [string, string] {
  const [algSeq, bits] = spki.children ?? []; const algOid = oidString(algSeq.children![0].bytes), alg = OIDS[algOid] ?? algOid;
  if (alg === 'RSA' && bits?.children?.[0]?.children) { const mod = bits.children[0].children[0].bytes; const lead = mod[0] === 0 ? 1 : 0; return ['RSA', `${(mod.length - lead) * 8} bits`]; }
  if (alg === 'EC') { const curve = algSeq.children![1]; return ['EC', curve ? OIDS[oidString(curve.bytes)] ?? oidString(curve.bytes) : 'unknown curve']; }
  return [alg, alg.startsWith('Ed') ? (alg === 'Ed25519' ? '256 bits' : '456 bits') : '—'];
}
function parseExtensions(seq: Asn1 | undefined): { ext: [string, string][]; san: string[] } {
  const ext: [string, string][] = [], san: string[] = [];
  for (const e of seq?.children ?? []) {
    const oid = oidString(e.children![0].bytes), name = OIDS[oid] ?? oid, critical = e.children!.length === 3 && e.children![1].tag === 1 && e.children![1].bytes[0] !== 0, valOct = e.children![e.children!.length - 1];
    let desc = critical ? 'critical' : '';
    try {
      const inner = asn1Parse(valOct.bytes)[0];
      if (oid === '2.5.29.17') for (const g of inner.children ?? []) { const v = g.tag === 7 ? [...g.bytes].join(g.bytes.length === 4 ? '.' : ':') : fromUtf8(g.bytes); san.push(`${['', 'email', 'DNS', '', '', '', 'URI', 'IP'][g.tag] || 'name'}:${v}`); }
      else if (oid === '2.5.29.19') desc = [(inner.children ?? []).some(c => c.tag === 1 && c.bytes[0]) ? 'CA: yes' : 'CA: no', desc].filter(Boolean).join(', ');
      else if (oid === '2.5.29.37') desc = [(inner.children ?? []).map(k => OIDS[oidString(k.bytes)] ?? oidString(k.bytes)).join(', '), desc].filter(Boolean).join(' · ');
      else if (oid === '2.5.29.15') { const bitsArr = ['digital signature', 'non-repudiation', 'key encipherment', 'data encipherment', 'key agreement', 'cert sign', 'CRL sign']; const by = inner.bytes[1] ?? 0; desc = [bitsArr.filter((_, i) => by & (0x80 >> i)).join(', '), desc].filter(Boolean).join(' · '); }
      else if (oid === '2.5.29.14') desc = hex(inner.bytes);
    } catch { /* leave description empty */ }
    ext.push([name, desc || 'present']);
  }
  return { ext, san };
}
export function parseCert(der: Uint8Array, label = 'CERTIFICATE'): CertInfo {
  const root = asn1Parse(der)[0]; if (!root?.children) throw new Error('Not a DER certificate or CSR.');
  const info = root.children[0], sigAlg = OIDS[oidString(root.children[1].children![0].bytes)] ?? oidString(root.children[1].children![0].bytes);
  if (/REQUEST/.test(label) || (info.children?.[0]?.tag === 2 && info.children.length === 4 && info.children[3].cls === 2)) {
    const [ver, subj, spki, attrs] = info.children!; const [ka, ks] = keyInfo(spki);
    let ext: ReturnType<typeof parseExtensions> = { ext: [], san: [] };
    for (const a of attrs?.children ?? []) if (oidString(a.children![0].bytes) === '1.2.840.113549.1.9.14') ext = parseExtensions(a.children![1].children![0]);
    return { kind: 'csr', version: ver.bytes[0] + 1, subject: asn1Name(subj), sigAlg, keyAlg: ka, keySize: ks, san: ext.san, extensions: ext.ext };
  }
  const f = info.children!; let i = 0; let version = 1; if (f[0].cls === 2 && f[0].tag === 0) { version = (f[0].children![0].bytes[0] ?? 0) + 1; i = 1; }
  const serial = bigHex(f[i].bytes), issuer = asn1Name(f[i + 2]), [nb, na] = f[i + 3].children!, subject = asn1Name(f[i + 4]), [ka, ks] = keyInfo(f[i + 5]);
  const extWrap = f.slice(i + 6).find(x => x.cls === 2 && x.tag === 3); const ext = parseExtensions(extWrap?.children?.[0]);
  return { kind: 'certificate', version, serial, issuer, subject, notBefore: asn1Time(nb), notAfter: asn1Time(na), sigAlg, keyAlg: ka, keySize: ks, san: ext.san, extensions: ext.ext };
}

// ── List converter ───────────────────────────────────────────────────────
export interface ListOpts { split: string; join: string; trim: boolean; dedupe: boolean; sort: 'none' | 'asc' | 'desc' | 'num' | 'len'; quote: string; prefix: string; suffix: string; wrapStart: string; wrapEnd: string; removeEmpty: boolean; lower: boolean; reverse: boolean }
export function convertList(s: string, o: ListOpts): string[] {
  const sep = o.split === 'auto' ? (s.includes('\n') ? /\r?\n/ : s.includes(',') ? /,/ : s.includes(';') ? /;/ : s.includes('\t') ? /\t/ : /\s+/) : o.split === 'newline' ? /\r?\n/ : o.split === 'comma' ? /,/ : o.split === 'space' ? /\s+/ : o.split === 'tab' ? /\t/ : o.split === 'semicolon' ? /;/ : /\|/;
  let items = s.split(sep); if (o.trim) items = items.map(x => x.trim()); if (o.removeEmpty) items = items.filter(x => x !== ''); if (o.lower) items = items.map(x => x.toLowerCase());
  if (o.dedupe) items = [...new Set(items)];
  if (o.sort === 'asc') items.sort((a, b) => a.localeCompare(b)); else if (o.sort === 'desc') items.sort((a, b) => b.localeCompare(a)); else if (o.sort === 'num') items.sort((a, b) => parseFloat(a) - parseFloat(b)); else if (o.sort === 'len') items.sort((a, b) => a.length - b.length);
  if (o.reverse) items.reverse();
  return items.map(x => `${o.prefix}${o.quote}${x.replace(new RegExp(o.quote.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || '(?!)', 'g'), o.quote === "'" ? "\\'" : o.quote === '"' ? '\\"' : o.quote)}${o.quote}${o.suffix}`);
}

// ── docker run → compose ─────────────────────────────────────────────────
function shellSplit(s: string): string[] {
  const out: string[] = []; let cur = '', q: string | null = null, has = false; const t = s.replace(/\\\r?\n/g, ' ');
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === q) q = null; else if (c === '\\' && q === '"' && i + 1 < t.length) cur += t[++i]; else cur += c; } else if (c === '"' || c === "'") { q = c; has = true; } else if (/\s/.test(c)) { if (cur || has) { out.push(cur); cur = ''; has = false; } } else if (c === '\\' && i + 1 < t.length) cur += t[++i]; else cur += c; }
  if (q) throw new Error('Unclosed quote in the command.'); if (cur || has) out.push(cur); return out;
}
const yq = (v: string) => (/^[\w./@:-]+$/.test(v) && !/^(true|false|yes|no|null|on|off|~|\d[\d.e+-]*)$/i.test(v) && !v.includes(': ') ? v : JSON.stringify(v));
export function dockerRunToCompose(cmd: string): string {
  const services: string[] = [];
  const volumesNamed = new Set<string>(), networks = new Set<string>();
  for (const one of cmd.split(/\n\s*\n|&&|;\s*(?=docker)/).map(x => x.trim()).filter(Boolean)) {
    const a = shellSplit(one); let i = 0; while (i < a.length && a[i] !== 'run') i++; if (i >= a.length) throw new Error('Paste a command that starts with “docker run”.'); i++;
    const svc: Record<string, string | string[] | Record<string, string>> = {}; const ports: string[] = [], vols: string[] = [], env: string[] = [], envFiles: string[] = [], labels: string[] = [], caps: string[] = [], dropCaps: string[] = [], devices: string[] = [], dns: string[] = [], hosts: string[] = [], tmpfs: string[] = [], nets: string[] = [], sec: string[] = [], ul: string[] = [];
    const takesValue = new Set(['-p', '--publish', '-v', '--volume', '-e', '--env', '--env-file', '--name', '--restart', '--network', '--net', '-w', '--workdir', '--entrypoint', '-u', '--user', '-h', '--hostname', '-l', '--label', '--cap-add', '--cap-drop', '--device', '--dns', '--add-host', '--memory', '-m', '--cpus', '--shm-size', '--tmpfs', '--log-driver', '--platform', '--pid', '--ipc', '--security-opt', '--ulimit', '--mount', '--expose', '--health-cmd', '--health-interval', '--health-retries', '--health-timeout', '--stop-signal', '--gpus', '--pull', '--user', '--mac-address', '--runtime', '--cgroupns', '--uts', '--memory-reservation', '--cpu-shares']);
    let image = ''; const command: string[] = []; const extra: string[] = [];
    while (i < a.length) {
      let f = a[i], val: string | undefined; if (image) { command.push(f); i++; continue; }
      if (!f.startsWith('-')) { image = f; i++; continue; }
      if (f.startsWith('--') && f.includes('=')) { val = f.slice(f.indexOf('=') + 1); f = f.slice(0, f.indexOf('=')); }
      else if (/^-[a-zA-Z]{2,}$/.test(f) && !takesValue.has(f)) { for (const ch of f.slice(1)) { if (ch === 'd') { /* detached */ } else if (ch === 'i') svc.stdin_open = 'true'; else if (ch === 't') svc.tty = 'true'; } i++; continue; }
      else if (takesValue.has(f)) { val = a[++i]; if (val === undefined) throw new Error(`${f} needs a value.`); }
      i++;
      switch (f) {
        case '-p': case '--publish': ports.push(val!); break; case '--expose': extra.push(`expose: [${yq(val!)}]`); break;
        case '-v': case '--volume': { vols.push(val!); const src = val!.split(':')[0]; if (src && !/^[./~$]/.test(src) && !src.includes('/')) volumesNamed.add(src); break; }
        case '--mount': vols.push(`# --mount ${val} (convert to long syntax by hand)`); break;
        case '-e': case '--env': env.push(val!); break; case '--env-file': envFiles.push(val!); break; case '--name': svc.container_name = val!; break; case '--restart': svc.restart = val!; break;
        case '--network': case '--net': if (['host', 'bridge', 'none'].includes(val!)) svc.network_mode = val!; else { nets.push(val!); networks.add(val!); } break;
        case '-w': case '--workdir': svc.working_dir = val!; break; case '--entrypoint': svc.entrypoint = val!; break; case '-u': case '--user': svc.user = val!; break; case '-h': case '--hostname': svc.hostname = val!; break;
        case '-l': case '--label': labels.push(val!); break; case '--cap-add': caps.push(val!); break; case '--cap-drop': dropCaps.push(val!); break; case '--device': devices.push(val!); break; case '--dns': dns.push(val!); break; case '--add-host': hosts.push(val!); break; case '--tmpfs': tmpfs.push(val!); break; case '--security-opt': sec.push(val!); break; case '--ulimit': ul.push(val!); break;
        case '-m': case '--memory': svc.mem_limit = val!; break; case '--memory-reservation': svc.mem_reservation = val!; break; case '--cpus': svc.cpus = val!; break; case '--cpu-shares': svc.cpu_shares = val!; break; case '--shm-size': svc.shm_size = val!; break; case '--log-driver': extra.push(`logging:\n      driver: ${yq(val!)}`); break; case '--platform': svc.platform = val!; break; case '--pid': svc.pid = val!; break; case '--ipc': svc.ipc = val!; break; case '--stop-signal': svc.stop_signal = val!; break; case '--pull': svc.pull_policy = val!; break; case '--mac-address': svc.mac_address = val!; break; case '--runtime': svc.runtime = val!; break;
        case '--privileged': svc.privileged = 'true'; break; case '--read-only': svc.read_only = 'true'; break; case '--init': svc.init = 'true'; break; case '-i': case '--interactive': svc.stdin_open = 'true'; break; case '-t': case '--tty': svc.tty = 'true'; break;
        case '--rm': case '-d': case '--detach': break;
        case '--gpus': extra.push(`deploy:\n      resources:\n        reservations:\n          devices:\n            - driver: nvidia\n              count: ${val === 'all' ? 'all' : yq(String(val).replace(/^count=/, ''))}\n              capabilities: [gpu]`); break;
        case '--health-cmd': extra.push(`healthcheck:\n      test: ${JSON.stringify(['CMD-SHELL', val])}`); break;
        default: extra.push(`# unsupported flag: ${f}${val !== undefined ? ' ' + val : ''}`);
      }
    }
    if (!image) throw new Error('No image name found after the flags.');
    const name = (typeof svc.container_name === 'string' ? svc.container_name : image.split('/').pop()!.split(':')[0]).replace(/[^a-zA-Z0-9_-]/g, '-');
    const L: string[] = [`  ${name}:`, `    image: ${yq(image)}`];
    for (const [k, v] of Object.entries(svc)) L.push(`    ${k}: ${v === 'true' ? 'true' : yq(String(v))}`);
    const list = (k: string, arr: string[]) => { if (arr.length) { L.push(`    ${k}:`); for (const x of arr) L.push(x.startsWith('#') ? `      ${x}` : `      - ${yq(x)}`); } };
    list('ports', ports); list('volumes', vols); list('environment', env); list('env_file', envFiles); list('labels', labels); list('cap_add', caps); list('cap_drop', dropCaps); list('devices', devices); list('dns', dns); list('extra_hosts', hosts); list('tmpfs', tmpfs); list('security_opt', sec); list('networks', nets);
    if (ul.length) { L.push('    ulimits:'); for (const u of ul) { const [k, v] = u.split('='); const [soft, hard] = (v ?? '').split(':'); L.push(hard ? `      ${k}:\n        soft: ${soft}\n        hard: ${hard}` : `      ${k}: ${soft}`); } }
    for (const e of extra) L.push(`    ${e}`);
    if (command.length) L.push(`    command: ${JSON.stringify(command)}`);
    services.push(L.join('\n'));
  }
  let y = `services:\n${services.join('\n')}`;
  if (volumesNamed.size) y += `\n\nvolumes:\n${[...volumesNamed].map(v => `  ${v}:`).join('\n')}`;
  if (networks.size) y += `\n\nnetworks:\n${[...networks].map(v => `  ${v}:\n    external: true`).join('\n')}`;
  return y + '\n';
}

// ── jq (a practical subset) ──────────────────────────────────────────────
// Supports: . .a .a.b ."key" .[n] .[a:b] .[] ? | , ( ) literals, object/array construction, arithmetic and
// comparisons, and/or/not, // alternative, if/then/elif/else/end, as $var, and the common builtins.
type J = unknown;
type Tok = { t: string; v?: string | number };
function jqLex(src: string): Tok[] {
  const out: Tok[] = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '"') {
      let j = i + 1, s = ''; const parts: (string | { src: string })[] = [];
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\' && src[j + 1] === '(') { // string interpolation \( … )
          let depth = 1, k = j + 2; while (k < src.length && depth) { if (src[k] === '(') depth++; else if (src[k] === ')') depth--; if (depth) k++; }
          if (depth) throw new Error('Unclosed \\( in a string.'); if (s) parts.push(s); s = ''; parts.push({ src: src.slice(j + 2, k) }); j = k + 1; continue;
        }
        if (src[j] === '\\') { s += src[j + 1] === 'u' ? JSON.parse(`"${src.slice(j, j + 6)}"`) : JSON.parse(`"${src.slice(j, j + 2)}"`); j += src[j + 1] === 'u' ? 6 : 2; } else s += src[j++];
      }
      if (j >= src.length) throw new Error('Unclosed string.');
      if (parts.length) { if (s) parts.push(s); out.push({ t: 'tmpl', v: JSON.stringify(parts) }); } else out.push({ t: 'str', v: s });
      i = j + 1; continue;
    }
    if (/[0-9]/.test(c)) { const m = src.slice(i).match(/^\d+(\.\d+)?([eE][+-]?\d+)?/)!; out.push({ t: 'num', v: Number(m[0]) }); i += m[0].length; continue; }
    if (c === '$') { const m = src.slice(i + 1).match(/^[A-Za-z_]\w*/); if (!m) throw new Error('Bad variable name.'); out.push({ t: 'var', v: m[0] }); i += m[0].length + 1; continue; }
    if (/[A-Za-z_]/.test(c)) { const m = src.slice(i).match(/^[A-Za-z_][\w]*/)!; out.push({ t: 'id', v: m[0] }); i += m[0].length; continue; }
    const two = src.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '//', '..', '|=', '+=', '-='].includes(two)) { out.push({ t: two }); i += 2; continue; }
    if ('.[]{}()|,:;<>+-*/%?'.includes(c)) { out.push({ t: c }); i++; continue; }
    throw new Error(`Unexpected “${c}” in the filter.`);
  }
  return out;
}
type Node = { k: string; [x: string]: unknown };
function jqParse(src: string): Node {
  const toks = jqLex(src); let p = 0;
  const peek = (o = 0) => toks[p + o]?.t, eat = (t: string) => { if (toks[p]?.t !== t) throw new Error(`Expected “${t}”${toks[p] ? ` but found “${toks[p].v ?? toks[p].t}”` : ' at the end'}.`); return toks[p++]; };
  const isKw = (w: string) => toks[p]?.t === 'id' && toks[p].v === w;
  function pipe(): Node { let l = comma(); if (isKw('as')) { p++; const name = String(eat('var').v); eat('|'); return { k: 'as', src: l, name, body: pipe() }; } while (peek() === '|') { p++; l = { k: 'pipe', l, r: pipe() }; return l; } return l; }
  function comma(): Node { let l = alt(); while (peek() === ',') { p++; l = { k: 'comma', l, r: alt() }; } return l; }
  function alt(): Node { let l = or(); while (peek() === '//') { p++; l = { k: 'alt', l, r: or() }; } return l; }
  function or(): Node { let l = and(); while (isKw('or')) { p++; l = { k: 'or', l, r: and() }; } return l; }
  function and(): Node { let l = cmp(); while (isKw('and')) { p++; l = { k: 'and', l, r: cmp() }; } return l; }
  function cmp(): Node { const l = add(); const op = peek(); if (['==', '!=', '<', '<=', '>', '>='].includes(op!)) { p++; return { k: 'bin', op, l, r: add() }; } return l; }
  function add(): Node { let l = mul(); while (peek() === '+' || peek() === '-') { const op = toks[p++].t; l = { k: 'bin', op, l, r: mul() }; } return l; }
  function mul(): Node { let l = post(); while (peek() === '*' || peek() === '/' || peek() === '%') { const op = toks[p++].t; l = { k: 'bin', op, l, r: post() }; } return l; }
  function post(): Node {
    let n = primary();
    for (;;) {
      if (peek() === '.' && (toks[p + 1]?.t === 'id' || toks[p + 1]?.t === 'str')) { p++; n = { k: 'field', of: n, name: String(toks[p++].v) }; continue; }
      if (peek() === '.' && toks[p + 1]?.t === '[') { p++; continue; }
      if (peek() === '[') { n = bracket(n); continue; }
      if (peek() === '?') { p++; n = { k: 'try', body: n }; continue; }
      return n;
    }
  }
  function bracket(of: Node): Node {
    eat('['); if (peek() === ']') { p++; return { k: 'iter', of }; }
    let from: Node | null = null, to: Node | null = null;
    if (peek() !== ':') from = pipe();
    if (peek() === ':') { p++; if (peek() !== ']') to = pipe(); eat(']'); return { k: 'slice', of, from, to }; }
    eat(']'); return { k: 'index', of, idx: from };
  }
  function primary(): Node {
    const t = toks[p]; if (!t) throw new Error('The filter ended early.');
    if (t.t === '.') { p++; if (toks[p]?.t === 'id' && !['and', 'or', 'as', 'then', 'else', 'elif', 'end'].includes(String(toks[p].v))) return { k: 'field', of: { k: 'id' }, name: String(toks[p++].v) }; if (toks[p]?.t === 'str') return { k: 'field', of: { k: 'id' }, name: String(toks[p++].v) }; if (toks[p]?.t === '[') return bracket({ k: 'id' }); return { k: 'id' }; }
    if (t.t === '..') { p++; return { k: 'recurse' }; }
    if (t.t === 'num') { p++; return { k: 'lit', v: t.v }; }
    if (t.t === 'str') { p++; return { k: 'lit', v: t.v }; }
    if (t.t === 'tmpl') { p++; return { k: 'tmpl', parts: (JSON.parse(String(t.v)) as (string | { src: string })[]).map(x => (typeof x === 'string' ? x : jqParse(x.src))) }; }
    if (t.t === 'var') { p++; return { k: 'var', name: t.v }; }
    if (t.t === '-') { p++; return { k: 'neg', e: post() }; }
    if (t.t === '(') { p++; const e = pipe(); eat(')'); return e; }
    if (t.t === '[') { p++; if (peek() === ']') { p++; return { k: 'arr', e: null }; } const e = pipe(); eat(']'); return { k: 'arr', e }; }
    if (t.t === '{') {
      p++; const entries: [Node, Node | null][] = [];
      while (peek() !== '}') {
        let key: Node; const kt = toks[p];
        if (kt.t === 'id' || kt.t === 'str') { p++; key = { k: 'lit', v: kt.v }; } else if (kt.t === 'var') { p++; key = { k: 'lit', v: kt.v }; entries.push([key, { k: 'var', name: kt.v }]); if (peek() === ',') p++; continue; } else if (kt.t === '(') { p++; key = pipe(); eat(')'); } else throw new Error('Object keys must be names, strings or (expressions).');
        if (peek() === ':') { p++; entries.push([key, alt()]); } else entries.push([key, null]);
        if (peek() === ',') p++; else break;
      }
      eat('}'); return { k: 'obj', entries };
    }
    if (t.t === 'id') {
      p++; const name = String(t.v);
      if (name === 'true' || name === 'false') return { k: 'lit', v: name === 'true' }; if (name === 'null') return { k: 'lit', v: null }; if (name === 'not') return { k: 'call', name, args: [] };
      if (name === 'if') { const c = pipe(); if (!isKw('then')) throw new Error('Expected “then”.'); p++; const a = pipe(); const elifs: [Node, Node][] = []; while (isKw('elif')) { p++; const ec = pipe(); if (!isKw('then')) throw new Error('Expected “then”.'); p++; elifs.push([ec, pipe()]); } let b: Node = { k: 'id' }; if (isKw('else')) { p++; b = pipe(); } if (!isKw('end')) throw new Error('Expected “end”.'); p++; const tail = elifs.reduceRight<Node>((acc, [ec, ea]) => ({ k: 'if', c: ec, a: ea, b: acc }), b); return { k: 'if', c, a, b: tail }; }
      const args: Node[] = []; if (peek() === '(') { p++; args.push(pipe()); while (peek() === ';') { p++; args.push(pipe()); } eat(')'); }
      return { k: 'call', name, args };
    }
    throw new Error(`Unexpected “${t.v ?? t.t}”.`);
  }
  const ast = pipe(); if (p < toks.length) throw new Error(`Unexpected “${toks[p].v ?? toks[p].t}”.`); return ast;
}
const jtype = (v: J) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const truthy = (v: J) => v !== false && v !== null;
function cmpJ(a: J, b: J): number {
  const order = ['null', 'boolean', 'number', 'string', 'array', 'object'], ta = order.indexOf(jtype(a)), tb = order.indexOf(jtype(b)); if (ta !== tb) return ta - tb;
  if (Array.isArray(a)) { const bb = b as J[]; for (let i = 0; i < Math.min(a.length, bb.length); i++) { const c = cmpJ(a[i], bb[i]); if (c) return c; } return a.length - bb.length; }
  if (jtype(a) === 'object') { const ka = Object.keys(a as object).sort(), kb = Object.keys(b as object).sort(); const c = cmpJ(ka, kb); if (c) return c; for (const k of ka) { const d = cmpJ((a as Record<string, J>)[k], (b as Record<string, J>)[k]); if (d) return d; } return 0; }
  return a === b ? 0 : (a as number) < (b as number) ? -1 : 1;
}
function* evalJq(n: Node, v: J, env: Record<string, J>): Generator<J> {
  switch (n.k) {
    case 'id': yield v; return;
    case 'lit': yield n.v as J; return;
    case 'tmpl': { let acc = ['']; for (const part of n.parts as (string | Node)[]) { if (typeof part === 'string') acc = acc.map(a => a + part); else { const vals = [...evalJq(part, v, env)].map(x => (typeof x === 'string' ? x : JSON.stringify(x))); acc = acc.flatMap(a => vals.map(x => a + x)); } } yield* acc; return; }
    case 'var': if (!(String(n.name) in env)) throw new Error(`$${n.name} is not defined.`); yield env[String(n.name)]; return;
    case 'recurse': { const walk = function* (x: J): Generator<J> { yield x; if (Array.isArray(x)) for (const y of x) yield* walk(y); else if (x && typeof x === 'object') for (const y of Object.values(x)) yield* walk(y); }; yield* walk(v); return; }
    case 'field': for (const o of evalJq(n.of as Node, v, env)) { if (o === null) { yield null; continue; } if (typeof o !== 'object' || Array.isArray(o)) throw new Error(`Cannot index ${jtype(o)} with “${n.name}”.`); yield (o as Record<string, J>)[String(n.name)] ?? null; } return;
    case 'index': for (const o of evalJq(n.of as Node, v, env)) for (const i of evalJq(n.idx as Node, v, env)) { if (o === null) { yield null; continue; } if (typeof i === 'number') { if (!Array.isArray(o)) throw new Error(`Cannot index ${jtype(o)} with a number.`); yield o[i < 0 ? o.length + i : i] ?? null; } else if (typeof i === 'string') { if (typeof o !== 'object' || Array.isArray(o)) throw new Error(`Cannot index ${jtype(o)} with “${i}”.`); yield (o as Record<string, J>)[i] ?? null; } else throw new Error('Index must be a number or a string.'); } return;
    case 'slice': for (const o of evalJq(n.of as Node, v, env)) { if (o === null) { yield null; continue; } const f = n.from ? [...evalJq(n.from as Node, v, env)][0] as number : undefined, t = n.to ? [...evalJq(n.to as Node, v, env)][0] as number : undefined; if (typeof o === 'string' || Array.isArray(o)) yield o.slice(f, t); else throw new Error(`Cannot slice ${jtype(o)}.`); } return;
    case 'iter': for (const o of evalJq(n.of as Node, v, env)) { if (Array.isArray(o)) yield* o; else if (o && typeof o === 'object') yield* Object.values(o); else throw new Error(`Cannot iterate over ${jtype(o)}.`); } return;
    case 'try': try { yield* [...evalJq(n.body as Node, v, env)]; } catch { /* suppressed */ } return;
    case 'pipe': for (const x of evalJq(n.l as Node, v, env)) yield* evalJq(n.r as Node, x, env); return;
    case 'comma': yield* evalJq(n.l as Node, v, env); yield* evalJq(n.r as Node, v, env); return;
    case 'as': for (const x of evalJq(n.src as Node, v, env)) yield* evalJq(n.body as Node, v, { ...env, [String(n.name)]: x }); return;
    case 'alt': { const l = [...(function* () { try { yield* evalJq(n.l as Node, v, env); } catch { /* treated as empty */ } })()].filter(truthy); if (l.length) yield* l; else yield* evalJq(n.r as Node, v, env); return; }
    case 'and': for (const a of evalJq(n.l as Node, v, env)) { if (!truthy(a)) { yield false; continue; } for (const b of evalJq(n.r as Node, v, env)) yield truthy(b); } return;
    case 'or': for (const a of evalJq(n.l as Node, v, env)) { if (truthy(a)) { yield true; continue; } for (const b of evalJq(n.r as Node, v, env)) yield truthy(b); } return;
    case 'neg': for (const x of evalJq(n.e as Node, v, env)) { if (typeof x !== 'number') throw new Error(`Cannot negate ${jtype(x)}.`); yield -x; } return;
    case 'if': for (const c of evalJq(n.c as Node, v, env)) yield* evalJq((truthy(c) ? n.a : n.b) as Node, v, env); return;
    case 'arr': yield n.e ? [...evalJq(n.e as Node, v, env)] : []; return;
    case 'obj': {
      let acc: Record<string, J>[] = [{}];
      for (const [kn, vn] of n.entries as [Node, Node | null][]) {
        const next: Record<string, J>[] = [];
        for (const base of acc) for (const k of evalJq(kn, v, env)) { if (typeof k !== 'string') throw new Error('Object keys must be strings.'); const vals = vn ? [...evalJq(vn, v, env)] : [(v as Record<string, J> | null)?.[k] ?? null]; for (const x of vals) next.push({ ...base, [k]: x }); }
        acc = next;
      }
      yield* acc; return;
    }
    case 'bin': for (const r of evalJq(n.r as Node, v, env)) for (const l of evalJq(n.l as Node, v, env)) yield binop(String(n.op), l, r); return;
    case 'call': yield* callJq(String(n.name), n.args as Node[], v, env); return;
  }
  throw new Error(`Unsupported expression.`);
}
function binop(op: string, a: J, b: J): J {
  switch (op) {
    case '==': return cmpJ(a, b) === 0; case '!=': return cmpJ(a, b) !== 0; case '<': return cmpJ(a, b) < 0; case '<=': return cmpJ(a, b) <= 0; case '>': return cmpJ(a, b) > 0; case '>=': return cmpJ(a, b) >= 0;
    case '+': if (a === null) return b; if (b === null) return a; if (typeof a === 'number' && typeof b === 'number') return a + b; if (typeof a === 'string' && typeof b === 'string') return a + b; if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b]; if (jtype(a) === 'object' && jtype(b) === 'object') return { ...(a as object), ...(b as object) }; break;
    case '-': if (typeof a === 'number' && typeof b === 'number') return a - b; if (Array.isArray(a) && Array.isArray(b)) return a.filter(x => !b.some(y => cmpJ(x, y) === 0)); break;
    case '*': if (typeof a === 'number' && typeof b === 'number') return a * b; if (typeof a === 'string' && typeof b === 'number') return b > 0 ? a.repeat(b) : null; break;
    case '/': if (typeof a === 'number' && typeof b === 'number') { if (b === 0) throw new Error('Division by zero.'); return a / b; } if (typeof a === 'string' && typeof b === 'string') return a.split(b); break;
    case '%': if (typeof a === 'number' && typeof b === 'number') { if (b === 0) throw new Error('Modulo by zero.'); return Math.trunc(a) % Math.trunc(b); } break;
  }
  throw new Error(`Cannot apply ${op} to ${jtype(a)} and ${jtype(b)}.`);
}
function* callJq(name: string, args: Node[], v: J, env: Record<string, J>): Generator<J> {
  const one = (i: number, x: J = v) => [...evalJq(args[i], x, env)][0];
  const arr = () => { if (!Array.isArray(v)) throw new Error(`${name} needs an array, not ${jtype(v)}.`); return v as J[]; };
  switch (name) {
    case 'empty': return; case 'not': yield !truthy(v); return; case 'length': yield v === null ? 0 : typeof v === 'string' || Array.isArray(v) ? v.length : typeof v === 'object' ? Object.keys(v as object).length : typeof v === 'number' ? Math.abs(v) : (() => { throw new Error('boolean has no length.'); })(); return;
    case 'keys': case 'keys_unsorted': if (Array.isArray(v)) yield v.map((_, i) => i); else if (v && typeof v === 'object') yield name === 'keys' ? Object.keys(v).sort() : Object.keys(v); else throw new Error(`${jtype(v)} has no keys.`); return;
    case 'values': if (v !== null) yield v; return; case 'type': yield jtype(v); return; case 'tostring': yield typeof v === 'string' ? v : JSON.stringify(v); return; case 'tonumber': { const n = Number(v); if (Number.isNaN(n)) throw new Error(`Cannot parse “${v}” as a number.`); yield n; return; }
    case 'tojson': yield JSON.stringify(v); return; case 'fromjson': yield JSON.parse(String(v)); return; case 'ascii_downcase': yield String(v).toLowerCase(); return; case 'ascii_upcase': yield String(v).toUpperCase(); return;
    case 'add': { const a = arr(); yield a.reduce<J>((s, x) => (s === null ? x : binop('+', s, x)), null); return; } case 'reverse': yield typeof v === 'string' ? [...v].reverse().join('') : [...arr()].reverse(); return;
    case 'sort': yield [...arr()].sort(cmpJ); return; case 'unique': yield [...arr()].sort(cmpJ).filter((x, i, a) => !i || cmpJ(x, a[i - 1])); return; case 'flatten': { const d = args.length ? (one(0) as number) : 1e9; const f = (a: J[], depth: number): J[] => a.flatMap(x => (Array.isArray(x) && depth > 0 ? f(x, depth - 1) : [x])); yield f(arr(), d); return; }
    case 'min': yield arr().length ? [...arr()].sort(cmpJ)[0] : null; return; case 'max': yield arr().length ? [...arr()].sort(cmpJ).pop()! : null; return; case 'first': if (args.length) { const r = evalJq(args[0], v, env).next(); if (!r.done) yield r.value; } else yield arr()[0] ?? null; return; case 'last': if (args.length) { const all = [...evalJq(args[0], v, env)]; if (all.length) yield all[all.length - 1]; } else yield arr()[arr().length - 1] ?? null; return;
    case 'floor': yield Math.floor(v as number); return; case 'ceil': yield Math.ceil(v as number); return; case 'round': yield Math.round(v as number); return; case 'sqrt': yield Math.sqrt(v as number); return; case 'fabs': case 'abs': yield Math.abs(v as number); return;
    case 'to_entries': yield Object.entries(v as object).map(([key, value]) => ({ key, value })); return; case 'from_entries': yield Object.fromEntries(arr().map(e => { const o = e as Record<string, J>; return [String(o.key ?? o.k ?? o.name ?? o.Name ?? o.Key), o.value ?? o.v ?? o.Value ?? null]; })); return;
    case 'map': yield arr().flatMap(x => [...evalJq(args[0], x, env)]); return; case 'map_values': if (Array.isArray(v)) yield v.map(x => [...evalJq(args[0], x, env)][0]); else yield Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, [...evalJq(args[0], x, env)][0]])); return;
    case 'select': for (const c of evalJq(args[0], v, env)) if (truthy(c)) yield v; return; case 'has': { const k = one(0); yield Array.isArray(v) ? (k as number) >= 0 && (k as number) < v.length : Object.prototype.hasOwnProperty.call(v, String(k)); return; }
    case 'contains': { const b = one(0); const c = (x: J, y: J): boolean => typeof x === 'string' && typeof y === 'string' ? x.includes(y) : Array.isArray(x) && Array.isArray(y) ? y.every(e => x.some(f => c(f, e))) : x && y && typeof x === 'object' && typeof y === 'object' ? Object.entries(y).every(([k, e]) => k in x && c((x as Record<string, J>)[k], e)) : cmpJ(x, y) === 0; yield c(v, b); return; }
    case 'sort_by': { const a = arr(); yield [...a].map(x => [[...evalJq(args[0], x, env)], x] as [J[], J]).sort((p, q) => cmpJ(p[0], q[0])).map(p => p[1]); return; }
    case 'group_by': { const a = [...arr()].map(x => [[...evalJq(args[0], x, env)], x] as [J[], J]).sort((p, q) => cmpJ(p[0], q[0])); const out: J[][] = []; for (const [k, x] of a) { const last = out[out.length - 1]; if (last && cmpJ(([...evalJq(args[0], last[0], env)]), k) === 0) last.push(x); else out.push([x]); } yield out; return; }
    case 'unique_by': { const seen: J[] = []; const out: J[] = []; for (const x of [...arr()].sort((p, q) => cmpJ([...evalJq(args[0], p, env)], [...evalJq(args[0], q, env)]))) { const k = [...evalJq(args[0], x, env)]; if (!seen.some(s => cmpJ(s, k) === 0)) { seen.push(k); out.push(x); } } yield out; return; }
    case 'min_by': case 'max_by': { const a = [...arr()].sort((p, q) => cmpJ([...evalJq(args[0], p, env)], [...evalJq(args[0], q, env)])); yield (name === 'min_by' ? a[0] : a[a.length - 1]) ?? null; return; }
    case 'any': yield args.length ? arr().some(x => truthy([...evalJq(args[0], x, env)][0])) : arr().some(truthy); return; case 'all': yield args.length ? arr().every(x => truthy([...evalJq(args[0], x, env)][0])) : arr().every(truthy); return;
    case 'range': { const a = args.map((_, i) => one(i) as number); const [from, to, step] = a.length === 1 ? [0, a[0], 1] : a.length === 2 ? [a[0], a[1], 1] : a; for (let i = from; step > 0 ? i < to : i > to; i += step) yield i; return; }
    case 'split': yield String(v).split(String(one(0))); return; case 'join': { const sep = String(one(0)); yield arr().map(x => (x === null ? '' : typeof x === 'string' ? x : JSON.stringify(x))).join(sep); return; }
    case 'test': { const re = new RegExp(String(one(0)), args[1] ? String(one(1)).replace('x', '') : ''); yield re.test(String(v)); return; } case 'match': { const m = String(v).match(new RegExp(String(one(0)))); yield m ? { offset: m.index, length: m[0].length, string: m[0], captures: m.slice(1).map(s => ({ string: s ?? null })) } : null; return; }
    case 'sub': case 'gsub': { const flags = (name === 'gsub' ? 'g' : '') + (args[2] ? String(one(2)) : ''); yield String(v).replace(new RegExp(String(one(0)), flags), String(one(1))); return; }
    case 'ltrimstr': { const p = String(one(0)); yield typeof v === 'string' && v.startsWith(p) ? v.slice(p.length) : v; return; } case 'rtrimstr': { const p = String(one(0)); yield typeof v === 'string' && v.endsWith(p) ? v.slice(0, -p.length) : v; return; }
    case 'startswith': yield String(v).startsWith(String(one(0))); return; case 'endswith': yield String(v).endsWith(String(one(0))); return; case 'ascii': yield String.fromCharCode(v as number); return; case 'explode': yield [...String(v)].map(c => c.codePointAt(0)); return; case 'implode': yield String.fromCodePoint(...(arr() as number[])); return;
    case 'paths': { const out: J[] = []; const walk = (x: J, p: J[]) => { if (Array.isArray(x)) x.forEach((y, i) => { out.push([...p, i]); walk(y, [...p, i]); }); else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) { out.push([...p, k]); walk(y, [...p, k]); } }; walk(v, []); yield* out; return; }
    case 'getpath': { let x: J = v; for (const k of one(0) as J[]) x = x === null ? null : (x as Record<string, J>)[k as string] ?? null; yield x; return; }
    case 'del': { const clone = structuredClone(v) as Record<string, J>; const target = args[0]; if (target.k === 'field' && (target.of as Node).k === 'id') delete clone[String(target.name)]; else if (target.k === 'index' && (target.of as Node).k === 'id') { const i = [...evalJq(target.idx as Node, v, env)][0]; if (Array.isArray(clone)) clone.splice(i as number, 1); else delete clone[String(i)]; } else throw new Error('del() supports .key and .[index] here.'); yield clone; return; }
    case 'to_array': yield Array.isArray(v) ? v : [v]; return; case 'arrays': if (Array.isArray(v)) yield v; return; case 'objects': if (jtype(v) === 'object') yield v; return; case 'strings': if (typeof v === 'string') yield v; return; case 'numbers': if (typeof v === 'number') yield v; return; case 'nulls': if (v === null) yield v; return; case 'booleans': if (typeof v === 'boolean') yield v; return; case 'iterables': if (v && typeof v === 'object') yield v; return; case 'scalars': if (!v || typeof v !== 'object') yield v; return;
    case 'env': yield {}; return; case 'now': yield Date.now() / 1000; return; case 'todate': case 'todateiso8601': yield new Date((v as number) * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z'); return; case 'fromdate': case 'fromdateiso8601': yield Date.parse(String(v)) / 1000; return;
    case 'splits': yield* String(v).split(new RegExp(String(one(0)))); return; case 'indices': case 'index': case 'rindex': { const t = one(0); if (typeof v === 'string') { const idx: number[] = []; let i = v.indexOf(String(t)); while (i >= 0 && String(t)) { idx.push(i); i = v.indexOf(String(t), i + 1); } yield name === 'indices' ? idx : name === 'index' ? idx[0] ?? null : idx[idx.length - 1] ?? null; } else { const a = arr(); const idx = a.map((x, i) => (cmpJ(x, t) === 0 ? i : -1)).filter(i => i >= 0); yield name === 'indices' ? idx : name === 'index' ? idx[0] ?? null : idx[idx.length - 1] ?? null; } return; }
    case 'limit': { const n = one(0) as number; let c = 0; if (n <= 0) return; for (const x of evalJq(args[1], v, env)) { yield x; if (++c >= n) return; } return; }
    case 'with_entries': { const e = Object.entries(v as object).map(([key, value]) => ({ key, value })); const m = e.flatMap(x => [...evalJq(args[0], x, env)]); yield Object.fromEntries(m.map(x => [String((x as Record<string, J>).key), (x as Record<string, J>).value])); return; }
    case 'recurse': { const f = args[0]; const walk = function* (x: J): Generator<J> { yield x; if (f) { for (const y of (function* () { try { yield* evalJq(f, x, env); } catch { /* stop */ } })()) yield* walk(y); } else if (Array.isArray(x)) for (const y of x) yield* walk(y); else if (x && typeof x === 'object') for (const y of Object.values(x)) yield* walk(y); }; yield* walk(v); return; }
    case 'error': throw new Error(args.length ? String(one(0)) : String(v));
    case 'ascii_lowercase': yield String(v).toLowerCase(); return; case 'utf8bytelength': yield utf8(String(v)).length; return; case 'tostream': case 'input': case 'inputs': case 'debug': yield v; return;
    case 'transpose': { const a = arr() as J[][]; const len = Math.max(0, ...a.map(r => r.length)); yield Array.from({ length: len }, (_, i) => a.map(r => r[i] ?? null)); return; }
    case 'input_line_number': yield 0; return;
  }
  throw new Error(`${name} is not supported in this jq subset.`);
}
/** Run a filter; a trailing “| @csv”-style format is applied to the results. */
export function runJq(filter: string, input: J): { values: J[]; lines?: string[] } {
  const m = filter.trim().match(/^(.*?)(?:\|\s*)?(@[a-z0-9]+)\s*$/s);
  if (m && m[2]) { const values = [...evalJq(jqParse(m[1].trim() || '.'), input, {})]; return { values, lines: jqFormat(values, m[2]) }; }
  return { values: [...evalJq(jqParse(filter.trim() || '.'), input, {})] };
}
/** Output formats such as @csv / @base64 written as the last stage (“… | @csv”). */
export function jqFormat(values: J[], fmt: string): string[] {
  const s = (x: J) => (typeof x === 'string' ? x : JSON.stringify(x));
  switch (fmt) {
    case '@csv': return values.map(r => (r as J[]).map(x => (typeof x === 'string' ? `"${x.replace(/"/g, '""')}"` : x === null ? '' : String(x))).join(','));
    case '@tsv': return values.map(r => (r as J[]).map(x => (x === null ? '' : s(x).replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n'))).join('\t'));
    case '@base64': return values.map(x => btoa(String.fromCharCode(...utf8(s(x)))));
    case '@base64d': return values.map(x => fromUtf8(Uint8Array.from(atob(String(x)), c => c.charCodeAt(0))));
    case '@uri': return values.map(x => encodeURIComponent(s(x)));
    case '@html': return values.map(x => s(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;').replace(/"/g, '&quot;'));
    case '@json': return values.map(x => JSON.stringify(x)); case '@text': return values.map(s); case '@sh': return values.map(x => (Array.isArray(x) ? x : [x]).map(y => `'${s(y).replace(/'/g, "'\\''")}'`).join(' '));
  }
  throw new Error(`Unknown format ${fmt}.`);
}
