// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import LZString from 'lz-string';
import { decodeShareFragment, encodeChunkShare, encodeConvertShare, encodeEditorShare } from '../lib/share-url';

const frag = (o: unknown) => '#t=x&s=' + LZString.compressToEncodedURIComponent(JSON.stringify(o));

describe('share links are validated', () => {
  it('round-trips genuine payloads', () => {
    expect(decodeShareFragment('#s=' + encodeConvertShare('openai', 'a\nb'))).toEqual({ tab: 'convert', presetId: 'openai', lines: ['a', 'b'] });
    expect(decodeShareFragment('#s=' + encodeChunkShare('fixed', 'e', 640, 80))).toMatchObject({ tab: 'chunk', strategy: 'fixed', chunkSize: 640 });
    expect(decodeShareFragment('#s=' + encodeEditorShare('a.txt', 'hi'))).toEqual({ tab: 'editor', name: 'a.txt', content: 'hi' });
  });
  it('rejects malformed or hostile payloads', () => {
    expect(decodeShareFragment(frag({ tab: 'convert', presetId: 'x', lines: 'nope' }))).toBeNull();
    expect(decodeShareFragment(frag({ tab: 'convert', presetId: {}, lines: [] }))).toBeNull();
    expect(decodeShareFragment(frag({ tab: 'chunk', strategy: '<img>', embedderId: 'e' }))).toBeNull();
    expect(decodeShareFragment(frag({ tab: 'chunk', strategy: 'fixed', embedderId: 'e', chunkSize: -5 }))).toBeNull();
    expect(decodeShareFragment(frag({ tab: 'chunk', strategy: 'fixed', embedderId: 'e', chunkOverlap: 1e12 }))).toBeNull();
    expect(decodeShareFragment(frag({ tab: 'editor', name: 1, content: 'x' }))).toBeNull();
    expect(decodeShareFragment(frag(['editor']))).toBeNull();
    expect(decodeShareFragment(frag({ tab: 'chunk', strategy: 'fixed', embedderId: 'e', __proto__: { polluted: 1 } }))).not.toHaveProperty('polluted');
  });
});

describe('config parsers cannot pollute Object.prototype', () => {
  it('rejects __proto__ paths in INI, TOML, properties and XML and keeps ordinary keys', async () => {
    const F = await import('../lib/toolkit/more-format');
    const attempts = [
      () => F.parseIni('[__proto__]\npolluted = yes', false, false),
      () => F.parseIni('[a.__proto__]\npolluted = yes', false, true),
      () => F.parseIni('__proto__[] = yes', false, false),
      () => F.parseToml('[__proto__]\npolluted = "yes"'),
      () => F.parseToml('__proto__.polluted = "yes"'),
      () => F.parseToml('a = { __proto__ = { polluted = "yes" } }'),
      () => F.parseToml('[[__proto__]]\npolluted = "yes"'),
      () => F.parseProperties('__proto__.polluted=yes', true),
      () => F.xmlToJson('<r><__proto__><polluted>yes</polluted></__proto__></r>', { attrPrefix: '', textKey: '#text', typed: false } as never),
    ];
    for (const run of attempts) { try { run(); } catch { /* refused */ } }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(Object.prototype)).toEqual([]);
    expect(F.parseToml('constructor = "x"\ntoString = 1')).toEqual({ constructor: 'x', toString: 1 });
    expect(F.parseIni('[constructor]\nvalueOf = 2', true, false)).toEqual({ constructor: { valueOf: 2 } });
    expect(F.xmlToJson('<r><toString>a</toString><toString>b</toString></r>', { attrPrefix: '@', textKey: '#text', typed: false } as never)).toEqual({ r: { toString: ['a', 'b'] } });
  });
});

describe('archive parsing terminates on hostile input', () => {
  it('stops at a PAX record with a negative length instead of looping', async () => {
    const { buildTar, parseTar } = await import('../lib/toolkit/tar-core');
    // A long non-ASCII path forces a PAX header; corrupt its record length to "-9" (same width, checksum fixed up).
    const tar = buildTar([{ name: 'é'.repeat(80) + '/f.txt', data: new TextEncoder().encode('x'), mtime: 0 }]);
    const body = 512, at = tar.indexOf(0x20, body);
    tar.set(new TextEncoder().encode('-' + '9'.padStart(at - body - 1, '0')), body);
    let sum = 0; for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 0x20 : tar[i];
    tar.set(new TextEncoder().encode(sum.toString(8).padStart(6, '0') + '\0 '), 148);
    expect(parseTar(tar).items).toHaveLength(1);
  });
});

describe('pdf.js from the CDN', () => {
  it('refuses a script whose bytes do not match the pinned SHA-512', async () => {
    const { fetchVerified, SAFE_PDF } = await import('../lib/pdf-loader');
    const fake = (async () => new Response('alert(1)')) as unknown as typeof fetch;
    await expect(fetchVerified('pdf.min.js', fake)).rejects.toThrow(/integrity/);
    await expect(fetchVerified('unknown.js', fake)).rejects.toThrow(/integrity/);
    expect(SAFE_PDF.isEvalSupported).toBe(false);
  });
});
