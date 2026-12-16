// Defensive security analysis, all local: hash identification, HTTP security-header and cookie audit, CVSS 3.1 scoring,
// packet-header decoding, XOR / Caesar cracking for CTF puzzles, and look-alike domain checks. Nothing here touches a network.
import { ToolError } from './define';

// ── Hash identifier ──
export interface HashGuess { name: string; note?: string }
export function identifyHash(raw: string): HashGuess[] {
  const h = raw.trim();
  if (!h) throw new ToolError('Paste a hash to identify.');
  if (/\s/.test(h)) throw new ToolError('Paste one hash at a time (no spaces).');
  const out: HashGuess[] = [], hex = /^[0-9a-fA-F]+$/.test(h), n = h.length;
  const add = (name: string, note?: string) => out.push({ name, note });
  if (/^\$2[abxy]?\$\d{2}\$[./A-Za-z0-9]{53}$/.test(h)) add('bcrypt', 'Slow, salted password hash (good).');
  else if (/^\$argon2(id|i|d)\$/.test(h)) add(`Argon2${h.match(/^\$argon2(id|i|d)/)![1]}`, 'Modern memory-hard password hash (good).');
  else if (/^\$6\$/.test(h)) add('SHA-512 crypt (Unix)', 'Salted, thousands of rounds.');
  else if (/^\$5\$/.test(h)) add('SHA-256 crypt (Unix)');
  else if (/^\$1\$/.test(h)) add('MD5 crypt (Unix)', 'Old; replace it.');
  else if (/^\$apr1\$/.test(h)) add('Apache MD5 (apr1)', 'Used in .htpasswd; old.');
  else if (/^\$y\$/.test(h)) add('yescrypt', 'Default on recent Linux distributions.');
  else if (/^\$scrypt\$|^SCRYPT:/i.test(h)) add('scrypt');
  else if (/^\$pbkdf2(-sha(1|256|512))?\$/.test(h)) add('PBKDF2', 'Slow, salted key derivation.');
  else if (/^pbkdf2_sha(256|1)\$/.test(h)) add('Django PBKDF2');
  else if (/^\{SSHA\}/.test(h)) add('Salted SHA-1 (LDAP {SSHA})');
  else if (/^\{SHA\}/.test(h)) add('Unsalted SHA-1, base64 (LDAP/htpasswd {SHA})', 'Weak; no salt.');
  else if (/^\*[0-9A-F]{40}$/.test(h)) add('MySQL 4.1+ (double SHA-1)');
  else if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(h)) add('JSON Web Token (not a hash)', 'Use the JWT tool to decode it.');
  else if (hex) {
    const by: Record<number, [string, string?][]> = {
      8: [['CRC-32', 'A checksum, not a security hash.'], ['Adler-32']], 16: [['MySQL (pre-4.1) / half MD5 / CRC-64']],
      32: [['MD5', 'Broken for security; fine as a checksum.'], ['NTLM', 'Windows password hash; unsalted.'], ['MD4'], ['LM', 'Very weak legacy Windows hash.']],
      40: [['SHA-1', 'Collisions are practical; avoid for security.'], ['RIPEMD-160']], 56: [['SHA-224'], ['SHA3-224']],
      64: [['SHA-256'], ['SHA3-256'], ['BLAKE2s-256'], ['Keccak-256 (Ethereum)']], 96: [['SHA-384'], ['SHA3-384']],
      128: [['SHA-512'], ['SHA3-512'], ['BLAKE2b-512'], ['Whirlpool']],
    };
    (by[n] ?? []).forEach(([a, b]) => add(a, b));
    if (!by[n]) throw new ToolError(`${n} hex digits does not match a common hash length (8, 16, 32, 40, 56, 64, 96 or 128).`);
  } else if (/^[A-Za-z0-9+/]+={0,2}$/.test(h) && [28, 44, 88].includes(n)) add(n === 28 ? 'SHA-1 or MD5, base64' : n === 44 ? 'SHA-256, base64' : 'SHA-512, base64');
  if (!out.length) throw new ToolError('This does not look like a known hash format.');
  return out;
}

// ── CVSS 3.1 ──
const W = { AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }, AC: { L: 0.77, H: 0.44 }, UI: { N: 0.85, R: 0.62 }, CIA: { H: 0.56, L: 0.22, N: 0 } } as const;
const roundUp = (x: number) => { const i = Math.round(x * 100000); return i % 10000 === 0 ? i / 100000 : (Math.floor(i / 10000) + 1) / 10; };
export interface Cvss { base: number; impact: number; exploitability: number; severity: string; vector: string }
export function cvss31(v: Record<'AV' | 'AC' | 'PR' | 'UI' | 'S' | 'C' | 'I' | 'A', string>): Cvss {
  const ok = (k: string, allowed: string) => { if (!allowed.includes(v[k as keyof typeof v])) throw new ToolError(`Metric ${k} must be one of ${[...allowed].join(', ')}.`); };
  ok('AV', 'NALP'); ok('AC', 'LH'); ok('PR', 'NLH'); ok('UI', 'NR'); ok('S', 'UC'); ok('C', 'HLN'); ok('I', 'HLN'); ok('A', 'HLN');
  const changed = v.S === 'C', pr = v.PR === 'N' ? 0.85 : v.PR === 'L' ? (changed ? 0.68 : 0.62) : changed ? 0.5 : 0.27;
  const iss = 1 - (1 - W.CIA[v.C as 'H'] ) * (1 - W.CIA[v.I as 'H']) * (1 - W.CIA[v.A as 'H']);
  const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15 : 6.42 * iss;
  const expl = 8.22 * W.AV[v.AV as 'N'] * W.AC[v.AC as 'L'] * pr * W.UI[v.UI as 'N'];
  const base = impact <= 0 ? 0 : roundUp(Math.min(changed ? 1.08 * (impact + expl) : impact + expl, 10));
  return { base, impact: +impact.toFixed(1), exploitability: +expl.toFixed(1), severity: base === 0 ? 'None' : base < 4 ? 'Low' : base < 7 ? 'Medium' : base < 9 ? 'High' : 'Critical', vector: `CVSS:3.1/AV:${v.AV}/AC:${v.AC}/PR:${v.PR}/UI:${v.UI}/S:${v.S}/C:${v.C}/I:${v.I}/A:${v.A}` };
}
export function parseCvssVector(s: string) {
  const m = Object.fromEntries(s.trim().replace(/^CVSS:3\.[01]\//, '').split('/').map((p) => p.split(':')));
  const need = ['AV', 'AC', 'PR', 'UI', 'S', 'C', 'I', 'A'];
  const miss = need.filter((k) => !m[k]);
  if (miss.length) throw new ToolError(`The vector is missing ${miss.join(', ')}. Example: CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H`);
  return m as Record<'AV' | 'AC' | 'PR' | 'UI' | 'S' | 'C' | 'I' | 'A', string>;
}

// ── HTTP header and cookie audit ──
export interface Finding { level: 'high' | 'medium' | 'low' | 'ok'; text: string }
export function parseHeaders(raw: string): [string, string][] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).filter((l) => !/^HTTP\/\d/i.test(l));
  const out: [string, string][] = lines.map((l) => { const i = l.indexOf(':'); if (i < 1) throw new ToolError(`“${l.slice(0, 40)}” is not a header line. Use “Name: value”, one per line.`); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; });
  if (!out.length) throw new ToolError('Paste the response headers (for example from your browser’s network panel or curl -I).');
  return out;
}
export function auditHeaders(raw: string): { score: number; findings: Finding[] } {
  const hs = parseHeaders(raw), get = (k: string) => hs.filter(([n]) => n === k).map(([, v]) => v), one = (k: string) => get(k)[0];
  const f: Finding[] = []; let score = 100;
  const bad = (level: Finding['level'], pts: number, text: string) => { f.push({ level, text }); score -= pts; };
  const hsts = one('strict-transport-security');
  if (!hsts) bad('high', 15, 'Strict-Transport-Security is missing: browsers may allow downgrade to HTTP. Add “max-age=31536000; includeSubDomains”.');
  else { const age = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0); if (age < 15552000) bad('medium', 8, `HSTS max-age is ${age} seconds; use at least 15552000 (180 days), ideally 31536000.`); else f.push({ level: 'ok', text: 'HSTS is set with a long max-age.' }); }
  const csp = one('content-security-policy');
  if (!csp) bad('high', 15, 'Content-Security-Policy is missing: it is the main defence against cross-site scripting.');
  else {
    if (/'unsafe-inline'/.test(csp) && /script-src|default-src/.test(csp)) bad('medium', 8, 'CSP allows \'unsafe-inline\' scripts, which defeats most of its protection. Use nonces or hashes.');
    if (/'unsafe-eval'/.test(csp)) bad('medium', 5, 'CSP allows \'unsafe-eval\'.');
    if (/(script-src|default-src)[^;]*\s\*(\s|;|$)/.test(csp)) bad('medium', 8, 'CSP allows scripts from any host (*).');
    if (!/(^|;)\s*(default-src|script-src)/.test(csp)) bad('low', 3, 'CSP sets neither default-src nor script-src.');
    else f.push({ level: 'ok', text: 'A Content-Security-Policy is present.' });
  }
  if ((one('x-content-type-options') ?? '').toLowerCase() !== 'nosniff') bad('medium', 8, 'X-Content-Type-Options: nosniff is missing (stops browsers guessing file types).'); else f.push({ level: 'ok', text: 'nosniff is set.' });
  if (!one('x-frame-options') && !/frame-ancestors/.test(csp ?? '')) bad('medium', 8, 'No clickjacking protection: set X-Frame-Options or CSP frame-ancestors.'); else f.push({ level: 'ok', text: 'Framing is restricted.' });
  const ref = one('referrer-policy');
  if (!ref) bad('low', 4, 'Referrer-Policy is missing; use strict-origin-when-cross-origin or stricter.'); else if (/unsafe-url|^no-referrer-when-downgrade$/i.test(ref)) bad('low', 3, `Referrer-Policy “${ref}” leaks full URLs.`);
  if (!one('permissions-policy')) bad('low', 3, 'Permissions-Policy is missing (limits camera, microphone and other features).');
  if (!one('cross-origin-opener-policy')) f.push({ level: 'low', text: 'Cross-Origin-Opener-Policy is not set (optional hardening).' });
  const server = one('server'); if (server && /\d/.test(server)) bad('low', 3, `Server header reveals a version (“${server}”). Remove the version.`);
  const xp = one('x-powered-by'); if (xp) bad('low', 3, `X-Powered-By reveals “${xp}”. Remove this header.`);
  const acao = one('access-control-allow-origin'), acac = (one('access-control-allow-credentials') ?? '').toLowerCase();
  if (acao === '*' && acac === 'true') bad('high', 15, 'CORS: “*” with credentials is invalid and dangerous; list exact origins.');
  else if (acao === '*') f.push({ level: 'low', text: 'CORS allows any origin (*). Fine for public data, wrong for private APIs.' });
  else if (acao === 'null') bad('high', 12, 'CORS allows the “null” origin, which sandboxed pages and local files can send.');
  for (const c of get('set-cookie')) {
    const name = c.split('=')[0].trim(), low = c.toLowerCase(), prob: string[] = [];
    if (!/;\s*secure/.test(low)) prob.push('Secure'); if (!/;\s*httponly/.test(low)) prob.push('HttpOnly'); if (!/;\s*samesite=/.test(low)) prob.push('SameSite');
    if (/;\s*samesite=none/.test(low) && !/;\s*secure/.test(low)) prob.push('Secure (required with SameSite=None)');
    if (name.startsWith('__Host-') && (!/;\s*secure/.test(low) || /;\s*domain=/.test(low) || !/;\s*path=\/(;|$)/.test(low))) prob.push('__Host- rules (Secure, Path=/, no Domain)');
    prob.length ? bad('medium', 5, `Cookie “${name}” lacks: ${prob.join(', ')}.`) : f.push({ level: 'ok', text: `Cookie “${name}” has Secure, HttpOnly and SameSite.` });
  }
  return { score: Math.max(0, score), findings: f };
}

// ── Packet header decoder ──
export function hexBytes(s: string): number[] {
  const t = s.replace(/0x/gi, '').replace(/^\s*[0-9a-f]{4,8}\s{2,}/gim, '').replace(/[^0-9a-fA-F]/g, '');
  if (!t || t.length % 2) throw new ToolError('Paste the packet as hex digits (an even count), for example from Wireshark’s “Copy as Hex Stream”.');
  return Array.from({ length: t.length / 2 }, (_, i) => parseInt(t.slice(2 * i, 2 * i + 2), 16));
}
const u16 = (b: number[], i: number) => (b[i] << 8) | b[i + 1], u32 = (b: number[], i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const ip4 = (b: number[], i: number) => b.slice(i, i + 4).join('.');
const PROTO: Record<number, string> = { 1: 'ICMP', 6: 'TCP', 17: 'UDP', 41: 'IPv6', 47: 'GRE', 50: 'ESP', 58: 'ICMPv6' };
export const checksumOk = (b: number[]) => { let s = 0; for (let i = 0; i + 1 < b.length; i += 2) s += u16(b, i); while (s >> 16) s = (s & 0xffff) + (s >> 16); return s === 0xffff; };
export function decodePacket(bytes: number[]): string[] {
  const out: string[] = []; let o = 0;
  if (bytes.length >= 34 && u16(bytes, 12) === 0x0800 && bytes[14] >> 4 === 4) {
    const mac = (i: number) => bytes.slice(i, i + 6).map((x) => x.toString(16).padStart(2, '0')).join(':');
    out.push(`Ethernet: ${mac(6)} → ${mac(0)}, type 0x0800 (IPv4)`); o = 14;
  }
  if (bytes.length - o < 20) throw new ToolError('Too short for an IPv4 header (20 bytes needed).');
  if (bytes[o] >> 4 !== 4) throw new ToolError(`Not IPv4 (version ${bytes[o] >> 4}). Only IPv4 packets, optionally with an Ethernet header, are decoded.`);
  const ihl = (bytes[o] & 15) * 4; if (ihl < 20 || bytes.length - o < ihl) throw new ToolError('The IPv4 header length is invalid or the data is cut short.');
  const proto = bytes[o + 9], flags = bytes[o + 6] >> 5, frag = ((bytes[o + 6] & 31) << 8) | bytes[o + 7];
  out.push(`IPv4: ${ip4(bytes, o + 12)} → ${ip4(bytes, o + 16)}, ${PROTO[proto] ?? 'protocol ' + proto}, TTL ${bytes[o + 8]}, total length ${u16(bytes, o + 2)}, id ${u16(bytes, o + 4)}, flags ${[flags & 2 ? 'DF' : '', flags & 1 ? 'MF' : ''].filter(Boolean).join('+') || 'none'}, fragment offset ${frag * 8}, header checksum ${checksumOk(bytes.slice(o, o + ihl)) ? 'valid' : 'INVALID'}`);
  const p = o + ihl;
  if (frag > 0) { out.push('This is a later fragment, so there is no transport header.'); return out; }
  if (proto === 6 && bytes.length - p >= 20) {
    const fl = bytes[p + 13], names = ['FIN', 'SYN', 'RST', 'PSH', 'ACK', 'URG', 'ECE', 'CWR'].filter((_, i) => fl & (1 << i)), off = (bytes[p + 12] >> 4) * 4;
    out.push(`TCP: port ${u16(bytes, p)} → ${u16(bytes, p + 2)}, flags ${names.join('+') || 'none'}, seq ${u32(bytes, p + 4)}, ack ${u32(bytes, p + 8)}, window ${u16(bytes, p + 14)}, header ${off} bytes, payload ${Math.max(0, u16(bytes, o + 2) - ihl - off)} bytes`);
  } else if (proto === 17 && bytes.length - p >= 8) out.push(`UDP: port ${u16(bytes, p)} → ${u16(bytes, p + 2)}, length ${u16(bytes, p + 4)}`);
  else if (proto === 1 && bytes.length - p >= 4) { const t = bytes[p], names: Record<number, string> = { 0: 'echo reply', 3: 'destination unreachable', 8: 'echo request', 11: 'time exceeded' }; out.push(`ICMP: type ${t} (${names[t] ?? 'other'}), code ${bytes[p + 1]}`); }
  else out.push(`${PROTO[proto] ?? 'Protocol ' + proto}: not decoded further.`);
  return out;
}

// ── XOR and Caesar cracking (CTF) ──
const FREQ: Record<string, number> = { ' ': 13, e: 12.7, t: 9.1, a: 8.2, o: 7.5, i: 7, n: 6.7, s: 6.3, h: 6.1, r: 6, d: 4.3, l: 4, c: 2.8, u: 2.8, m: 2.4, w: 2.4, f: 2.2, g: 2, y: 2, p: 1.9, b: 1.5, v: 1, k: 0.8 };
export function englishScore(bytes: number[]): number {
  let s = 0;
  for (const b of bytes) { if (b === 10 || b === 13 || b === 9) continue; if (b < 32 || b > 126) { s -= 20; continue; } s += FREQ[String.fromCharCode(b).toLowerCase()] ?? (/[A-Za-z0-9.,'"!?-]/.test(String.fromCharCode(b)) ? 0.5 : -3); }
  return s / bytes.length;
}
export const xorBytes = (b: number[], key: number[]) => b.map((x, i) => x ^ key[i % key.length]);
export const toText = (b: number[]) => b.map((x) => String.fromCharCode(x)).join('');
export function crackSingleXor(bytes: number[], top = 3) {
  return Array.from({ length: 256 }, (_, k) => { const p = xorBytes(bytes, [k]); return { key: k, score: englishScore(p), text: toText(p) }; }).sort((a, b) => b.score - a.score).slice(0, top);
}
const hamming = (a: number[], b: number[]) => a.reduce((s, x, i) => { let v = x ^ b[i], c = 0; while (v) { c += v & 1; v >>= 1; } return s + c; }, 0);
export function crackRepeatingXor(bytes: number[], maxKey = 40) {
  if (bytes.length < 40) throw new ToolError('Repeating-key XOR needs at least 40 bytes of ciphertext to find the key length.');
  const cands: [number, number][] = [];
  for (let k = 2; k <= Math.min(maxKey, bytes.length >> 2); k++) {
    const blocks = Math.min(8, Math.floor(bytes.length / k) - 1); let d = 0, c = 0;
    for (let i = 0; i < blocks; i++) { d += hamming(bytes.slice(i * k, (i + 1) * k), bytes.slice((i + 1) * k, (i + 2) * k)) / k; c++; }
    cands.push([k, d / c]);
  }
  cands.sort((a, b) => a[1] - b[1]);
  let best: { key: number[]; text: string; score: number } | null = null;
  // multiples of the true length score nearly as well, and their short columns solve badly: try the shortest near-best lengths first
  const near = cands.filter(([, d]) => d <= cands[0][1] * 1.12).map(([k]) => k).sort((x, y) => x - y).slice(0, 4);
  for (const k of near) {
    const key = Array.from({ length: k }, (_, c) => crackSingleXor(bytes.filter((_, i) => i % k === c), 1)[0].key), p = xorBytes(bytes, key), score = englishScore(p);
    if (!best || score > best.score) best = { key, text: toText(p), score };
  }
  // a key that is a repeat of a shorter key (for example “ICEICE”) is reduced to its shortest form
  let key = best!.key; for (let k = 1; k < key.length; k++) if (key.length % k === 0 && key.every((x, i) => x === key[i % k])) { key = key.slice(0, k); break; }
  return { ...best!, key };
}
export function caesarAll(s: string) { return Array.from({ length: 25 }, (_, i) => { const n = i + 1; return { shift: n, text: s.replace(/[a-z]/gi, (c) => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + n) % 26) + b); }) }; }); }
export function caesarBest(s: string) { return caesarAll(s).map((r) => ({ ...r, score: englishScore([...r.text].map((c) => c.charCodeAt(0))) })).sort((a, b) => b.score - a.score)[0]; }

// ── Look-alike domains ──
const CONF: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ԛ: 'q', ԝ: 'w', ο: 'o', ν: 'v', ι: 'i', α: 'a', ρ: 'p', τ: 't', κ: 'k', ɡ: 'g', ℓ: 'l', '０': '0', '１': '1', 'ⅼ': 'l', 'ǀ': 'l', 'ı': 'i' };
export const skeleton = (d: string) => [...d.toLowerCase().normalize('NFKC')].map((c) => CONF[c] ?? c).join('').replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd').replace(/[1|]/g, 'l').replace(/0/g, 'o');
export const scriptOf = (c: string) => (/[A-Za-z0-9.-]/.test(c) ? 'Latin' : /[Ѐ-ӿ]/.test(c) ? 'Cyrillic' : /[Ͱ-Ͽ]/.test(c) ? 'Greek' : /[԰-֏]/.test(c) ? 'Armenian' : /[À-ɏ]/.test(c) ? 'Latin (accented)' : /[一-鿿]/.test(c) ? 'Han' : 'Other');
export function inspectDomain(d: string, brand?: string) {
  const t = d.trim().replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '');
  if (!t) throw new ToolError('Enter a domain name.');
  let puny: string; try { puny = new URL('http://' + t).hostname; } catch { throw new ToolError(`“${t}” is not a valid domain name.`); }
  const scripts = [...new Set([...t.replace(/[.-]/g, '')].map(scriptOf))], notes: string[] = [];
  if (/[^\x00-\x7f]/.test(t)) notes.push('Contains non-ASCII characters; browsers may show it as xn-- punycode.');
  if (scripts.length > 1 && scripts.some((s) => !s.startsWith('Latin'))) notes.push(`Mixes writing systems (${scripts.join(', ')}): a classic spoofing sign.`);
  if (/\d[a-z]|[a-z]\d/i.test(t.split('.')[0]) && /[01]/.test(t.split('.')[0])) notes.push('Contains 0/1 next to letters, which can imitate o/l.');
  if (puny.split('.').some((l) => l.length > 63)) notes.push('A label is longer than 63 characters.');
  const sk = skeleton(t), b = brand?.trim() ? skeleton(brand.trim().replace(/^https?:\/\//i, '')) : '';
  const lookalike = !!b && sk === b && t.toLowerCase() !== brand!.trim().toLowerCase();
  if (lookalike) notes.push(`Looks the same as ${brand!.trim()} once look-alike characters are mapped: likely an impersonation.`);
  return { ascii: puny, skeleton: sk, scripts, notes, lookalike };
}
