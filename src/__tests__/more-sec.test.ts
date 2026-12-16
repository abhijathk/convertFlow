import { describe, expect, it } from 'vitest';
import { auditHeaders, caesarAll, caesarBest, checksumOk, crackRepeatingXor, crackSingleXor, cvss31, decodePacket, hexBytes, identifyHash, inspectDomain, parseCvssVector, skeleton, toText, xorBytes } from '../lib/toolkit/more-sec';

const hexToBytes = (h: string) => Array.from({ length: h.length / 2 }, (_, i) => parseInt(h.slice(2 * i, 2 * i + 2), 16));
describe('hash identifier', () => {
  it('recognises formats', () => {
    expect(identifyHash('5d41402abc4b2a76b9719d911017c592').map((g) => g.name)).toContain('MD5');
    expect(identifyHash('da39a3ee5e6b4b0d3255bfef95601890afd80709')[0].name).toBe('SHA-1');
    expect(identifyHash('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')[0].name).toBe('SHA-256');
    expect(identifyHash('$2b$12$' + 'a'.repeat(53))[0].name).toBe('bcrypt');
    expect(identifyHash('$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA')[0].name).toBe('Argon2id');
    expect(identifyHash('$6$salt$hash')[0].name).toContain('SHA-512 crypt');
    expect(identifyHash('*2470C0C06DEE42FD1618BB99005ADCA2EC9D1E19')[0].name).toContain('MySQL');
    expect(identifyHash('2jmj7l5rSw0yVb/vlWAYkK/YBwk=')[0].name).toContain('base64');
    expect(() => identifyHash('abc123')).toThrow(/common hash length/);
    expect(() => identifyHash('zzz!')).toThrow(/known hash/);
    expect(() => identifyHash('a b')).toThrow(/one hash/);
    expect(() => identifyHash('')).toThrow(/Paste a hash/);
  });
});
describe('CVSS 3.1', () => {
  const v = (s: string) => cvss31(parseCvssVector(s));
  it('matches published scores', () => {
    expect(v('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toMatchObject({ base: 9.8, severity: 'Critical' });
    expect(v('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H').base).toBe(10);
    expect(v('CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N').base).toBe(6.1);
    expect(v('CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H').base).toBe(7.8);
    expect(v('CVSS:3.1/AV:P/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N').base).toBe(1.6);
    expect(v('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N')).toMatchObject({ base: 0, severity: 'None' });
    expect(v('CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:L/I:L/A:N').base).toBe(6.4);
    expect(v('CVSS:3.1/AV:A/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H').base).toBe(6.5);
  });
  it('validates input', () => {
    expect(() => parseCvssVector('AV:N/AC:L')).toThrow(/missing/);
    expect(() => cvss31({ ...parseCvssVector('AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'), AV: 'X' })).toThrow(/AV must be/);
  });
});
describe('header audit', () => {
  it('flags problems and rewards good headers', () => {
    const bad = auditHeaders('HTTP/1.1 200 OK\nServer: nginx/1.18.0\nX-Powered-By: Express\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true\nSet-Cookie: sid=abc; Path=/');
    expect(bad.score).toBeLessThan(40);
    expect(bad.findings.some((f) => f.text.includes('Strict-Transport-Security is missing'))).toBe(true);
    expect(bad.findings.some((f) => f.text.includes('lacks: Secure, HttpOnly, SameSite'))).toBe(true);
    expect(bad.findings.some((f) => f.text.includes('“*” with credentials'))).toBe(true);
    const good = auditHeaders('Strict-Transport-Security: max-age=31536000; includeSubDomains\nContent-Security-Policy: default-src \'self\'; frame-ancestors \'none\'\nX-Content-Type-Options: nosniff\nReferrer-Policy: no-referrer\nPermissions-Policy: camera=()\nSet-Cookie: id=1; Secure; HttpOnly; SameSite=Lax');
    expect(good.score).toBe(100);
    expect(auditHeaders('Content-Security-Policy: script-src \'unsafe-inline\' \'unsafe-eval\' *').findings.filter((f) => f.level === 'medium').length).toBeGreaterThanOrEqual(3);
    expect(() => auditHeaders('not a header')).toThrow(/not a header line/);
    expect(() => auditHeaders('  ')).toThrow(/Paste the response/);
  });
});
describe('packet decoder', () => {
  it('decodes a known IPv4 header and checks its checksum', () => {
    const hdr = hexToBytes('450000730000400040 11b861c0a80001c0a800c7'.replace(' ', ''));
    expect(checksumOk(hdr)).toBe(true);
    expect(checksumOk([...hdr.slice(0, 10), 0, 0, ...hdr.slice(12)])).toBe(false);
    const out = decodePacket([...hdr, 0x1f, 0x90, 0x00, 0x35, 0x00, 0x08, 0, 0]);
    expect(out[0]).toContain('192.168.0.1 → 192.168.0.199');
    expect(out[0]).toContain('UDP');
    expect(out[0]).toContain('checksum valid');
    expect(out[0]).toContain('DF');
    expect(out[1]).toBe('UDP: port 8080 → 53, length 8');
  });
  it('decodes TCP flags and ICMP', () => {
    const ip = (proto: number, len: number) => [0x45, 0, 0, len, 0, 1, 0, 0, 64, proto, 0, 0, 10, 0, 0, 1, 10, 0, 0, 2];
    const tcp = decodePacket([...ip(6, 40), 0xc0, 0x00, 0x01, 0xbb, 0, 0, 0, 1, 0, 0, 0, 0, 0x50, 0x12, 0xff, 0xff, 0, 0, 0, 0]);
    expect(tcp[1]).toContain('port 49152 → 443');
    expect(tcp[1]).toContain('flags SYN+ACK');
    expect(decodePacket([...ip(1, 28), 8, 0, 0, 0, 0, 0, 0, 0])[1]).toContain('echo request');
  });
  it('rejects bad input', () => {
    expect(() => decodePacket([0x45, 0])).toThrow(/Too short/);
    expect(() => decodePacket(new Array(20).fill(0x60))).toThrow(/Not IPv4/);
    expect(hexBytes('45 00 0x1f')).toEqual([0x45, 0, 0x1f]);
    expect(() => hexBytes('abc')).toThrow(/even count/);
  });
});
describe('XOR and Caesar cracking', () => {
  it('solves the classic single-byte puzzle', () => {
    const r = crackSingleXor(hexToBytes('1b37373331363f78151b7f2b783431333d78397828372d363c78373e783a393b3736'), 1)[0];
    expect(r.key).toBe(0x58);
    expect(r.text).toBe("Cooking MC's like a pound of bacon");
  });
  it('recovers a repeating key', () => {
    const plain = 'It was the best of times, it was the worst of times, it was the age of wisdom, it was the age of foolishness, it was the epoch of belief, it was the epoch of incredulity, it was the season of Light, it was the season of Darkness.';
    const key = [...'ICE'].map((c) => c.charCodeAt(0)), enc = xorBytes([...plain].map((c) => c.charCodeAt(0)), key);
    const r = crackRepeatingXor(enc);
    expect(toText(r.key.map((x) => x))).toBe('ICE');
    expect(r.text).toBe(plain);
    expect(() => crackRepeatingXor([1, 2, 3])).toThrow(/at least 40/);
  });
  it('brute-forces Caesar', () => {
    expect(caesarAll('abc')[2].text).toBe('def');
    expect(caesarAll('xyz Xyz')[2].text).toBe('abc Abc');
    expect(caesarBest('Wkh txlfn eurzq ira mxpsv ryhu wkh odcb grj').text).toBe('The quick brown fox jumps over the lazy dog');
  });
});
describe('look-alike domains', () => {
  it('spots impersonation', () => {
    expect(skeleton('paypa1.com')).toBe('paypal.com');
    expect(skeleton('rnicrosoft.com')).toBe('microsoft.com');
    const r = inspectDomain('аpple.com', 'apple.com');
    expect(r.lookalike).toBe(true);
    expect(r.ascii).toBe('xn--pple-43d.com');
    expect(r.notes.join(' ')).toContain('Mixes writing systems');
    expect(inspectDomain('https://paypa1.com/login', 'paypal.com').lookalike).toBe(true);
    expect(inspectDomain('example.com', 'example.com').lookalike).toBe(false);
    expect(inspectDomain('example.org').notes).toEqual([]);
    expect(() => inspectDomain('')).toThrow(/Enter a domain/);
  });
});
