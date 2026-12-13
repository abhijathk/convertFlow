import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as D from '../lib/toolkit/dev-core2';
import * as K from '../lib/toolkit/calc-core2';
import { getTool, defaultOpts, runTool } from '../lib/toolkit/registry';
import { TOOL_ABOUT } from '../lib/toolkit/about';

const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(tol);
const u8 = D.utf8;

describe('encodings', () => {
  it('match published vectors and round-trip', () => {
    expect(D.base58.enc(u8('Hello World!'))).toBe('2NEpo7TZRRrLZSi2U'); expect(D.fromUtf8(D.base58.dec('2NEpo7TZRRrLZSi2U'))).toBe('Hello World!');
    expect(D.base58.enc(new Uint8Array([0, 0, 1]))).toBe('112');
    expect(D.fromUtf8(D.base62.dec(D.base62.enc(u8('ConvertFlow'))))).toBe('ConvertFlow');
    expect(D.ascii85Encode(u8('Man '), false)).toBe('9jqo^'); expect(D.fromUtf8(D.ascii85Decode('<~9jqo^BlbD-BleB1DJ+*+F(f,q~>'))).toBe('Man is distinguished');
    expect(D.z85Encode(new Uint8Array([0x86, 0x4f, 0xd2, 0x6f, 0xb5, 0x59, 0xf7, 0x5b]))).toBe('HelloWorld');
    expect(D.domainToAscii('münchen.de')).toBe('xn--mnchen-3ya.de'); expect(D.domainToUnicode('xn--mnchen-3ya.de')).toBe('münchen.de');
    expect(D.punyEncode('日本語')).toBe('wgv71a119e'); expect(D.punyDecode('wgv71a119e')).toBe('日本語');
    expect(D.qpEncode('café = ok')).toBe('caf=C3=A9 =3D ok'); expect(D.qpDecode('caf=C3=A9 =3D ok')).toBe('café = ok');
    expect(D.uuencode(u8('Cat'), 'cat.txt')).toBe('begin 644 cat.txt\n#0V%T\n`\nend'); expect(D.fromUtf8(D.uudecode('begin 644 cat.txt\n#0V%T\n`\nend').bytes)).toBe('Cat');
    expect(D.toBraille('Hi 42')).toBe('⠠⠓⠊⠀⠼⠙⠃'); expect(D.fromBraille('⠠⠓⠊⠀⠼⠙⠃')).toBe('Hi 42');
  });
  it('classic ciphers', () => {
    expect(D.vigenere('ATTACKATDAWN', 'LEMON', false)).toBe('LXFOPVEFRNHR'); expect(D.vigenere('LXFOPVEFRNHR', 'LEMON', true)).toBe('ATTACKATDAWN');
    expect(D.atbash('Hello')).toBe('Svool');
    expect(D.affine(D.affine('AFFINE cipher', 5, 8, false), 5, 8, true)).toBe('AFFINE cipher'); expect(D.affine('AFFINE', 5, 8, false)).toBe('IHHWVC');
    expect(D.railFence('WEAREDISCOVEREDFLEEATONCE', 3, false)).toBe('WECRLTEERDSOEEFEAOCAIVDEN'); expect(D.railFence('WECRLTEERDSOEEFEAOCAIVDEN', 3, true)).toBe('WEAREDISCOVEREDFLEEATONCE');
    expect(D.baconDecode(D.baconEncode('Bacon'))).toBe('BACON');
  });
  it('non-cryptographic hashes', () => {
    expect(D.murmur3_32(u8('hello'), 0).toString(16)).toBe('248bfa47'); expect(D.murmur3_32(u8(''), 0)).toBe(0);
    expect(D.fnv1a32(u8('hello')).toString(16)).toBe('4f9f2cab'); expect(D.fnv1a64(u8('hello')).toString(16)).toBe('a430d84680aabd0b');
    expect(D.adler32(u8('Wikipedia')).toString(16)).toBe('11e60398');
  });
});

describe('validators and decoders', () => {
  it('check digits', () => {
    expect(D.luhnValid('4539 1488 0343 6467')).toBe(true); expect(D.luhnValid('4111111111111112')).toBe(false); expect(D.cardBrand('5555555555554444')).toBe('Mastercard');
    expect(D.ibanCheck('GB82 WEST 1234 5698 7654 32').ok).toBe(true); expect(D.ibanCheck('GB82 WEST 1234 5698 7654 33').ok).toBe(false); expect(D.ibanCheck('DE89370400440532013000').ok).toBe(true);
    const i = D.isbnCheck('0-306-40615-2'); expect(i.ok).toBe(true); expect(i.isbn13).toBe('9780306406157'); expect(D.isbnCheck('9780306406157').isbn10).toBe('0306406152'); expect(D.isbnCheck('9780306406158').ok).toBe(false);
    expect(D.vinCheck('1M8GDM9AXKP042788').ok).toBe(true); expect(D.vinCheck('1HGCM82633A004352').ok).toBe(true); expect(D.vinCheck('1HGCM82633A004353').ok).toBe(false);
  });
  it('IDs and timestamps', () => {
    const id = D.ulid(1700000000000); expect(id).toHaveLength(26); expect(D.ulidTime(id)).toBe(1700000000000);
    expect(new Date(D.snowflake('175928847299117063', D.SNOWFLAKE_EPOCHS.discord[1]).ms).toISOString()).toBe('2016-04-30T11:18:25.796Z');
    expect(D.filetimeToMs(D.msToFiletime(1700000000000))).toBe(1700000000000); expect(new Date(D.filetimeToMs(116444736000000000n)).toISOString()).toBe('1970-01-01T00:00:00.000Z');
    expect(new Date(D.excelToMs(45000)).toISOString().slice(0, 10)).toBe('2023-03-15');
    expect(D.randomMac({ local: true })).toMatch(/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/);
  });
  it('defangs and refangs', () => { const s = 'see https://evil.example.com/x and 10.0.0.1'; const d = D.defang(s); expect(d).not.toMatch(/https:\/\/|evil\.example/); expect(D.refang(d)).toBe(s); });
  it('decodes a real certificate and CSR', () => {
    const c = D.parseCert(D.pemToDer(readFileSync('src/__tests__/fixtures/test-cert.pem', 'utf8'))[0].der);
    expect(c.subject).toContain('CN=test.example.com'); expect(c.issuer).toBe(c.subject); expect(c.keyAlg).toBe('EC'); expect(c.keySize).toBe('P-256'); expect(c.sigAlg).toBe('ecdsa-with-SHA256');
    expect(c.san).toEqual(['DNS:test.example.com', 'DNS:www.test.example.com', 'IP:192.0.2.1']); expect(c.serial).toBe('3C:20:76:0B:F8:F9:3B:17:66:B7:71:68:96:C8:21:7C:39:C1:AC:1E'); expect(c.notAfter!.toISOString().slice(0, 10)).toBe('2036-12-09');
    const r = D.parseCert(D.pemToDer(readFileSync('src/__tests__/fixtures/test-csr.pem', 'utf8'))[0].der, 'CERTIFICATE REQUEST'); expect(r.kind).toBe('csr'); expect(r.subject).toContain('CN=csr.example.com'); expect(r.san).toEqual(['DNS:csr.example.com']);
  });
});

describe('converters', () => {
  it('docker run → compose', () => {
    const y = D.dockerRunToCompose('docker run -d --name web -p 8080:80 -v data:/srv -e A=1 --restart unless-stopped nginx:1.27 nginx -g "daemon off;"');
    expect(y).toContain('  web:\n    image: nginx:1.27'); expect(y).toContain('    ports:\n      - 8080:80'); expect(y).toContain('volumes:\n  data:'); expect(y).toContain('restart: unless-stopped'); expect(y).toContain('command: ["nginx","-g","daemon off;"]');
  });
  it('jq subset', () => {
    const data = { users: [{ name: 'Ada', age: 36 }, { name: 'Alan', age: 41 }, { name: 'Grace', age: 85 }] };
    expect(D.runJq('.users[] | select(.age > 40) | .name', data).values).toEqual(['Alan', 'Grace']);
    expect(D.runJq('[.users[].age] | add / length', data).values).toEqual([54]);
    expect(D.runJq('.users | map({n: .name, old: (.age >= 60)})', data).values[0]).toEqual([{ n: 'Ada', old: false }, { n: 'Alan', old: false }, { n: 'Grace', old: true }]);
    expect(D.runJq('.users | sort_by(-.age) | first | .name', data).values).toEqual(['Grace']);
    expect(D.runJq('.users | group_by(.age > 40) | map(length)', data).values).toEqual([[1, 2]]);
    expect(D.runJq('.users[0] | to_entries | map("\\(.key)=\\(.value)") | join("&")', data).values).toEqual(['name=Ada&age=36']);
    expect(D.runJq('.users[] | [.name, .age] | @csv', data).lines).toEqual(['"Ada",36', '"Alan",41', '"Grace",85']);
    expect(D.runJq('.missing // "default"', data).values).toEqual(['default']);
    expect(D.runJq('if .users | length > 2 then "many" else "few" end', data).values).toEqual(['many']);
    expect(D.runJq('.users | .[1:] | length', data).values).toEqual([2]);
    expect(() => D.runJq('.users | frobnicate', data)).toThrow(/not supported/);
  });
  it('list converter', () => { expect(D.convertList('b\na\n a \n\nb', { split: 'auto', join: 'comma', trim: true, dedupe: true, sort: 'asc', quote: "'", prefix: '', suffix: '', wrapStart: '', wrapEnd: '', removeEmpty: true, lower: false, reverse: false })).toEqual(["'a'", "'b'"]); });
});

describe('statistics, matrices and construction', () => {
  it('distributions', () => {
    near(K.normInv(0.975), 1.959963985, 1e-8); near(K.normCdf(1.96), 0.9750021, 1e-6); near(K.tInv(0.975, 10), 2.228138852, 1e-6); near(K.tInv(0.995, 30), 2.749995654, 1e-6);
    expect(K.choose(52, 5)).toBe(2598960); near(K.binomPmf(10, 3, 0.5), 0.1171875, 1e-12); near(K.poissonPmf(2, 3), 0.2240418, 1e-6);
  });
  it('matrices', () => {
    const A = K.parseMatrix('4 7\n2 6'); expect(K.rref(A).det).toBeCloseTo(10, 10); const inv = K.inverse(A); near(inv[0][0], 0.6, 1e-12); near(inv[0][1], -0.7, 1e-12);
    expect(K.eigen([[2, 1], [1, 2]])).toEqual([3, 1]); const e = K.eigen([[2, 0, 0], [0, 3, 4], [0, 4, 9]])!; near(e[0], 11, 1e-8); near(e[1], 2, 1e-8); near(e[2], 1, 1e-8);
    expect(K.solveLinear([[2, 1], [1, 3]], [3, 5]).map(x => +x.toFixed(10))).toEqual([0.8, 1.4]); expect(() => K.inverse([[1, 2], [2, 4]])).toThrow(/singular/);
  });
  it('rounding and notation', () => {
    expect(K.sigFigs('0.004560')).toBe(4); expect(K.sigFigs('1500')).toBe(2); expect(K.sigFigs('1500.')).toBe(4); expect(K.sigFigs('1.20e5')).toBe(3);
    expect(K.roundMode(2.5, 0, 'half-even')).toBe(2); expect(K.roundMode(3.5, 0, 'half-even')).toBe(4); expect(K.roundMode(2.345, 2, 'half-up')).toBe(2.35); expect(K.roundMode(-2.5, 0, 'half-up')).toBe(-3); expect(K.roundMode(2.349, 2, 'down')).toBe(2.34);
    const e = K.engineering(0.000456789, 4); expect(e.exp).toBe(-6); expect(e.mant).toBe(456.8); expect(e.prefix).toBe('µ');
  });
  it('stairs and cut lists', () => {
    const s = K.stairs(108, 7.75, 10); expect(s.risers).toBe(14); near(s.riser, 7.714, 0.001); expect(s.run).toBe(130);
    const c = K.cutList(96, 0.125, [{ len: 30, qty: 4, label: 'legs' }, { len: 18.5, qty: 6, label: 'rails' }]); expect(c.boards.length).toBe(3); expect(c.boards.every(b => b.waste >= 0)).toBe(true);
    expect(() => K.cutList(50, 0, [{ len: 60, qty: 1, label: 'x' }])).toThrow(/longer than the stock/);
  });
});

describe('new tools run in every mode', () => {
  const IDS = ['probability-statistics', 'construction-calculators', 'certificate-decoder', 'number-validators', 'web-generators', 'docker-compose-converter', 'jq-playground', 'id-timestamp-decoder', 'ascii-art-banner', 'list-converter', 'classic-ciphers', 'text-encoder', 'hash-generator', 'id-generator', 'code-formatter', 'url-tools', 'password-generator', 'health-calculators', 'math-tools'];
  it('with defaults and examples', async () => {
    for (const id of IDS) {
      const t = getTool(id)!; expect(t, id).toBeTruthy(); expect(TOOL_ABOUT[id], `${id} about`).toBeTruthy();
      for (const m of t.modes ?? [{ value: '', label: '' }]) {
        const o = { ...defaultOpts(t), ...(m.value ? { mode: m.value } : {}) }, input = (m.value ? t.examples?.[m.value] : t.example) ?? '', input2 = (m.value ? t.examples2?.[m.value] : t.example2) ?? '';
        const r = await runTool(t, input, o, input2); expect(r.text, `${id}/${m.value}`).not.toMatch(/NaN|undefined/);
        if (id === 'certificate-decoder') continue;
        expect(r.text.length, `${id}/${m.value} empty`).toBeGreaterThan(0);
      }
    }
  }, 60000);
  it('specific outputs', async () => {
    const h = getTool('hash-generator')!; const r = await runTool(h, 'abc', { ...defaultOpts(h) });
    expect(r.text).toContain('3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532'); // SHA3-256("abc")
    expect(r.text).toContain('6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85'); // BLAKE3("abc")
    const b = getTool('ascii-art-banner')!; expect((await runTool(b, 'Hi', { ...defaultOpts(b) })).text).toContain(' _   _ _ ');
    const pw = getTool('password-generator')!; const m = (await runTool(pw, '', { ...defaultOpts(pw), mode: 'bip39' })).text; expect(m.split(' ')).toHaveLength(12);
    expect((await runTool(pw, '', { ...defaultOpts(pw), mode: 'bip39', 'bip39.check': m })).text).toMatch(/^✓/);
    const cert = getTool('certificate-decoder')!; expect((await runTool(cert, readFileSync('src/__tests__/fixtures/test-cert.pem', 'utf8'), {})).text).toContain('3C:CB:C3:D9:35:7B:95:FD');
  });
});
