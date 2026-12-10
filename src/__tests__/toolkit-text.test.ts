import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 30000 });
import { ALL_TOOLS, getTool, defaultOpts, runTool } from '../lib/toolkit/registry';
import { resolveTool } from './legacy-ids';
import { CASES, markdownToHtml, htmlToMarkdown, fancyToPlain, FANCY, slugify, countSentences } from '../lib/toolkit/text-core';

const run = async (id: string, input: string, opts: Record<string, string | number | boolean> = {}, in2?: string) => {
  const { def, opts: o } = resolveTool(id, opts);
  return runTool(def, input, o, in2);
};

describe('registry', () => {
  // Tools that, by design, need something typed in before they can work.
  const NEEDS_INPUT = new Set(['text-encryption']);
  // Draw on a <canvas>, which jsdom lacks. Covered by the headless-Chrome checks instead.
  const BROWSER_ONLY = new Set(['icon-generator', 'image-maker']);
  it('has unique ids and every tool (in every mode) runs on its example', async () => {
    const ids = new Set<string>(), failures: string[] = [];
    for (const t of ALL_TOOLS) {
      expect(ids.has(t.id), t.id).toBe(false); ids.add(t.id);
      const modes = t.modes?.map(m => m.value) ?? [undefined];
      for (const mode of modes) {
        if (NEEDS_INPUT.has(t.id) || BROWSER_ONLY.has(t.id)) continue;
        const o = { ...defaultOpts(t), ...(mode ? { mode } : {}) };
        const ex = mode ? t.examples?.[mode] ?? t.example : t.example, ex2 = mode ? t.examples2?.[mode] ?? t.example2 : t.example2;
        const kind = mode ? t.inputByMode?.[mode] ?? t.input : t.input;
        try { if (kind === 'files') continue; await runTool(t, ex ?? '', o, kind === 'two' ? ex2 : undefined); }
        catch (e) { failures.push(`${t.id}${mode ? ' [' + mode + ']' : ''}: ${(e as Error).message}`); }
      }
    }
    expect(failures).toEqual([]);
  });
  it('merged tools have no leftover duplicates', () => {
    const names = ALL_TOOLS.map(t => t.name.toLowerCase()); expect(new Set(names).size).toBe(names.length);
    for (const gone of ['lowercase', 'uppercase', 'title-case', 'camel-case', 'snake-case', 'kebab-case', 'base64-decode', 'url-decoder', 'minifier', 'json-minifier', 'wifi-qr', 'ean-barcode', 'tsv-to-csv', 'sentence-counter']) expect(ALL_TOOLS.some(t => t.id === gone), gone).toBe(false);
    for (const t of ALL_TOOLS) for (const m of t.modes ?? []) expect(t.options!.some(o => o.key === 'mode')).toBe(true);
  });
});

describe('case conversion', () => {
  it('handles word-based cases', () => {
    expect(CASES.camel('hello big_world-foo')).toBe('helloBigWorldFoo');
    expect(CASES.snake('HelloWorld fooBar')).toBe('hello_world_foo_bar');
    expect(CASES.kebab('XMLHttpRequest')).toBe('xml-http-request');
    expect(CASES.constant('some value')).toBe('SOME_VALUE');
    expect(CASES.title('the lord of the rings')).toBe('The Lord of the Rings');
    expect(CASES.sentence('hi there. how are you? fine')).toBe('Hi there. How are you? Fine');
  });
});

describe('counters', () => {
  it('word counter', async () => {
    const r = await run('word-counter', 'One two three. Four five!');
    const m = Object.fromEntries(r.stats!);
    expect(m.Words).toBe('5'); expect(m.Sentences).toBe('2');
  });
  it('sentences ignore decimals', () => expect(countSentences('Pi is 3.14 today. Ok.')).toBe(2));
});

describe('line tools', () => {
  it('dedupe keeps first', async () => expect((await run('remove-duplicate-lines', 'a\nb\na\nc')).text).toBe('a\nb\nc'));
  it('sort numeric desc', async () => expect((await run('sort-lines', '2\n10\n1', { by: 'numeric', order: 'desc' })).text).toBe('10\n2\n1'));
  it('line numbers', async () => expect((await run('line-numbers', 'x\ny', { sep: ') ' })).text).toBe('1) x\n2) y'));
});

describe('find & replace', () => {
  it('literal + regex + errors', async () => {
    expect((await run('find-replace', 'a.b a.b', { find: 'a.b', replace: 'X' })).text).toBe('X X');
    expect((await run('find-replace', 'foo123', { find: '(\\d+)', replace: '<$1>', regex: true })).text).toBe('foo<123>');
    await expect(run('find-replace', 'x', { find: '(', regex: true })).rejects.toThrow(/Invalid pattern/);
  });
});

describe('markdown / html', () => {
  it('escapes raw html and renders basics', () => {
    const h = markdownToHtml('# Hi\n\n<script>x</script> **b** and [l](https://a.b)');
    expect(h).toContain('<h1>Hi</h1>');
    expect(h).not.toContain('<script>');
    expect(h).toContain('<strong>b</strong>');
    expect(h).toContain('<a href="https://a.b">l</a>');
  });
  it('html → md', () => expect(htmlToMarkdown('<h2>T</h2><p>a <b>b</b></p>')).toBe('## T\n\na **b**\n'));
  it('toc', async () => expect((await run('markdown-toc', '# A\n## B c')).text).toBe('- [A](#a)\n  - [B c](#b-c)'));
});

describe('fancy text', () => {
  it('round-trips', () => {
    for (const k of ['bold', 'italic', 'cursive', 'fraktur', 'doubleStruck', 'monospace', 'bubble']) expect(fancyToPlain(FANCY[k]('Hello World 42')), k).toBe('Hello World 42');
  });
});

describe('diff', () => {
  it('reports added/removed', async () => {
    const r = await run('text-diff', 'a\nb\nc', {}, 'a\nc\nd');
    const m = Object.fromEntries(r.stats!);
    expect(m.Added).toBe('1'); expect(m.Removed).toBe('1');
  });
});

describe('extractors & slug', () => {
  it('extract', async () => {
    expect((await run('extract-emails', 'a@b.co, x@y.io a@b.co')).text).toBe('a@b.co\nx@y.io');
    expect((await run('extract-urls', 'see https://a.com/x, ok.')).text).toBe('https://a.com/x');
  });
  it('slug', () => expect(slugify('Héllo, Wörld!')).toBe('hello-world'));
});

describe('encrypt/decrypt', () => {
  it('round-trips and rejects wrong password', async () => {
    const enc = (await run('encrypt-text', 'secret', { password: 'pw' })).text;
    expect((await run('decrypt-text', enc, { password: 'pw' })).text).toBe('secret');
    await expect(run('decrypt-text', enc, { password: 'bad' })).rejects.toThrow(/Could not decrypt/);
  });
});

describe('data tools', () => {
  it('csv → json with types, quoted commas', async () => {
    const r = await run('csv-to-json', 'a,b\n1,"x, y"\ntrue,', { indent: 0 });
    expect(JSON.parse(r.text)).toEqual([{ a: 1, b: 'x, y' }, { a: true, b: null }]);
  });
  it('json → csv flattens', async () => {
    const r = await run('json-to-csv', '[{"a":1,"b":{"c":"x,y"}}]');
    expect(r.text).toBe('a,b.c\n1,"x,y"');
  });
  it('csv sort/filter', async () => {
    const r = await run('csv-sort-filter', 'n,v\na,3\nb,10\nc,2', { sortCol: 'v', order: 'desc', filterCol: 'v', op: 'gt', value: '2' });
    expect(r.text).toBe('n,v\nb,10\na,3');
  });
  it('csv duplicates removes', async () => expect((await run('csv-duplicates', 'a,b\n1,2\n1,2\n3,4', { action: 'remove' })).text).toBe('a,b\n1,2\n3,4'));
  it('csv validator flags ragged rows', async () => expect((await run('csv-validator', 'a,b\n1')).text).toMatch(/Row 2/));
  it('stats', async () => { const m = Object.fromEntries((await run('statistics-calculator', '1 2 3 4')).stats!); expect(m.Mean).toBe('2.5'); expect(m.Median).toBe('2.5'); });
  it('json flatten/unflatten round trip', async () => {
    const f = (await run('json-flatten', '{"a":{"b":[1,2]}}')).text;
    expect(JSON.parse(f)).toEqual({ 'a.b.0': 1, 'a.b.1': 2 });
    expect(JSON.parse((await run('json-unflatten', f)).text)).toEqual({ a: { b: [1, 2] } });
  });
  it('json path + diff + ts + errors', async () => {
    expect(JSON.parse((await run('json-path', '{"a":[{"x":1},{"x":2}]}', { path: '$.a[*].x' })).text)).toEqual([1, 2]);
    expect((await run('json-diff', '{"a":1}', {}, '{"a":2}')).text).toContain('~ $.a: 1 → 2');
    expect((await run('json-to-typescript', '{"a":1,"b":[{"c":"x"}]}')).text).toContain('b: B[]');
    await expect(run('json-formatter', '{"a":')).rejects.toThrow(/Invalid JSON/);
  });
  it('yaml ↔ json and sql', async () => {
    expect(JSON.parse((await run('yaml-json', 'a: 1\nb: [x, y]')).text)).toEqual({ a: 1, b: ['x', 'y'] });
    expect((await run('json-to-sql', '[{"n":"O\'Brien"}]', { table: 't' })).text).toContain("'O''Brien'");
  });
  it('unsafe unflatten key rejected', async () => { await expect(run('json-unflatten', '{"__proto__.x":1}')).rejects.toThrow(/unsafe/); });
});

describe('developer tools', () => {
  it('encoders round-trip', async () => {
    const t = 'Héllo, wörld 👋';
    for (const [id, enc, dec] of [['base64', { dir: 'enc' }, { dir: 'dec' }], ['base32-encoder', { dir: 'enc' }, { dir: 'dec' }], ['unicode-converter', { dir: 'enc', all: true }, { dir: 'dec' }], ['code-point-converter', { dir: 'enc' }, { dir: 'dec' }], ['binary-converter', { dir: 'enc' }, { dir: 'dec' }], ['octal-converter', { dir: 'enc' }, { dir: 'dec' }], ['ascii-converter', { dir: 'enc' }, { dir: 'dec' }], ['morse-code', { dir: 'enc' }, { dir: 'dec' }]] as const) {
      if (id === 'morse-code') { expect((await run(id, 'sos 123', dec as never)).text).toBeTruthy(); const m = (await run(id, 'sos 123', enc as never)).text; expect((await run(id, m, dec as never)).text).toBe('sos 123'); continue; }
      const e = (await run(id, t, enc as never)).text;
      expect((await run(id, e, dec as never)).text, id).toBe(t);
    }
    expect((await run('hex-decoder', (await run('hex-encoder', t)).text)).text).toBe(t);
    expect((await run('rot13', (await run('rot13', 'Hello')).text)).text).toBe('Hello');
  });
  it('url tools', async () => {
    expect((await run('url-cleaner', 'https://a.com/p?id=7&utm_source=x&fbclid=1#h')).text).toBe('https://a.com/p?id=7#h');
    expect((await run('url-parser', 'https://u@h.com:81/p?a=1#f')).stats!.find(s => s[0] === 'Port')![1]).toBe('81');
    expect((await run('url-parser', 'https://x.com/?a=1&b=2')).text).toContain('b = 2');
  });
  it('curl converter', async () => {
    const out = (await run('curl-converter', `curl -X POST https://a.io/x -H 'A: b' -d '{"k":1}'`, { to: 'fetch' })).text;
    expect(out).toContain('fetch("https://a.io/x"'); expect(out).toContain('"A": "b"'); expect(out).toContain('body: "{\\"k\\":1}"');
    await expect(run('curl-converter', 'wget x')).rejects.toThrow(/start with/);
  });
  it('network math', async () => {
    const m = Object.fromEntries((await run('subnet-calculator', '192.168.10.77/26')).stats!);
    expect(m.Network).toBe('192.168.10.64'); expect(m.Broadcast).toBe('192.168.10.127'); expect(m['Usable hosts']).toBe('62');
    expect((await run('ip-range-to-cidr', '10.0.0.0 - 10.0.0.255')).text).toBe('10.0.0.0/24');
    expect((await run('ip-range-to-cidr', '10.0.0.5 - 10.0.0.6')).text).toBe('10.0.0.5/32\n10.0.0.6/32');
    expect((await run('cidr-splitter', '10.0.0.0/24', { prefix: 26 })).text.split('\n')).toHaveLength(4);
    expect((await run('ipv6-calculator', '2001:0db8:0000:0000:0000:ff00:0042:8329')).stats![0][1]).toBe('2001:db8::ff00:42:8329');
    expect((await run('chmod-calculator', '755')).stats![1][1]).toBe('rwxr-xr-x');
    expect((await run('chmod-calculator', 'rw-r--r--')).stats![0][1]).toBe('644');
    expect((await run('ip-converter', '192.168.1.1')).stats![1][1]).toBe('3232235777');
  });
  it('cron', async () => {
    expect((await run('cron-helper', '*/15 9-17 * * 1-5')).stats![0][1]).toBe('Every 15 minutes, between 09:00 and 17:59 on Monday to Friday');
    expect((await run('cron-helper', '0 9 * * 1', { count: 3 })).text.split('\n')).toHaveLength(3);
    await expect(run('cron-helper', '61 * * * *')).rejects.toThrow(/out of range/);
  });
  it('semver', async () => {
    expect((await run('semver-calculator', '1.4.2', { mode: 'minor' })).text).toBe('1.5.0');
    expect((await run('semver-calculator', '1.0.0\n1.0.0-rc.1\n0.9.9', { mode: 'sort' })).text).toBe('0.9.9\n1.0.0-rc.1\n1.0.0');
  });
  it('formatters', async () => {
    const sql = (await run('sql-formatter', 'select a,b from t where x=1 and y=2 order by a', { indent: '2', upper: true })).text;
    expect(sql).toBe('SELECT\n  a,\n  b\nFROM t\nWHERE x = 1 AND y = 2\nORDER BY a');
    expect((await run('sql-formatter', 'select count(*) as n, max(x) from t where id in (select id from u) group by a, b', { indent: '2', upper: true })).text).toBe('SELECT\n  count(*) AS n,\n  max(x)\nFROM t\nWHERE id IN (\n  SELECT\n    id\n  FROM u)\nGROUP BY\n  a,\n  b');
    expect((await run('html-formatter', '<ul><li>One</li><li>Two <b>2</b></li></ul><pre>  a\n b</pre>', { indent: '2' })).text).toBe('<ul>\n  <li>One</li>\n  <li>Two <b>2</b></li>\n</ul>\n<pre>  a\n b</pre>');
    expect((await run('sql-minifier', 'SELECT  a ,\n b -- c\nFROM t')).text).toBe('SELECT a,b FROM t');
    expect((await run('css-minifier', 'a { color : red ; }')).text).toBe('a{color:red}');
    expect((await run('css-formatter', 'a{color:red;margin:0}', { indent: '2' })).text).toBe('a {\n  color: red;\n  margin: 0;\n}');
    expect((await run('html-minifier', '<div>\n  <p> hi </p>\n</div>')).text).toBe('<div><p> hi </p></div>');
    expect((await run('xml-validator', '<a><b></a>')).text).toMatch(/✗/);
    expect((await run('xml-validator', '<a><b/></a>')).text).toMatch(/✓/);
    expect((await run('xml-formatter', '<a><b>1</b><c/></a>', { indent: '2' })).text).toBe('<a>\n  <b>1</b>\n  <c/>\n</a>');
  });
  it('generators and jwt', async () => {
    const ids = (await run('uuid-generator', '', { v: '7', n: 3 })).text.split('\n');
    expect(ids).toHaveLength(3); expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab]/);
    expect((await run('nanoid-generator', '', { len: 12, n: 2 })).text.split('\n')[0]).toHaveLength(12);
    const jwt = (await run('jwt-generator', '{"sub":"1"}', { alg: 'HS256', secret: 's', exp: 5 })).text;
    expect(JSON.parse((await run('jwt-decoder', jwt)).text.split('PAYLOAD\n')[1]).sub).toBe('1');
    expect((await run('jwt-decoder', jwt)).stats!.find(s => s[0] === 'Status')![1]).toBe('Valid (time)');
  });
  it('regex helpers', async () => {
    expect((await run('regex-escape', 'a.b*c')).text).toBe('a\\.b\\*c');
    expect((await run('regex-match-extractor', 'x1 y22', { pattern: '\\d+' })).text).toBe('1\n22');
    await expect(run('regex-match-extractor', 'x', { pattern: '(' })).rejects.toThrow(/Invalid pattern/);
  });
});

describe('utilities', () => {
  const plain = (v: string) => v.replace(/^[-]?\$/, m => (m.startsWith('-') ? '-' : ''));
  const st = async (id: string, o: Record<string, string | number | boolean> = {}) => Object.fromEntries(((await run(id, '', o)).stats ?? []).map(([k, v]) => [k, plain(v)]));
  it('unit conversion', async () => {
    expect((await run('length-converter', '', { v: 1, from: 'mi', to: 'km' })).text).toBe('1 mi = 1.609344 km');
    expect((await run('temperature-converter', '', { v: 100, from: 'C' })).stats![1][1]).toBe('212');
    await expect(run('temperature-converter', '', { v: -300, from: 'C' })).rejects.toThrow(/absolute zero/);
    expect((await run('unit-converter', '', { kind: 'Data size', v: 1, from: 'GiB', to: 'MiB' })).text).toBe('1 GiB = 1024 MiB');
  });
  it('calculator expressions', async () => {
    expect((await run('scientific-calculator', '2*(3+4)^2 / sqrt(16) + 1')).text).toBe('25.5');
    expect((await run('scientific-calculator', 'sin(90)', { angle: 'deg' })).text).toBe('1');
    expect((await run('scientific-calculator', '5!')).text).toBe('120');
    await expect(run('scientific-calculator', '1/0')).rejects.toThrow(/zero/);
    await expect(run('scientific-calculator', 'process.exit()')).rejects.toThrow();
    expect((await run('scientific-calculator-pro', 'r = 2\nr*3\nans+1')).text).toBe('r = 2\n6\n7');
  });
  it('math', async () => {
    expect((await st('quadratic-solver', { a: 1, b: -3, c: 2 }))['x₁']).toBe('2');
    expect((await run('fraction-calculator', '', { a: '3/4', op: '+', b: '5/6' })).text).toBe('19/12');
    expect((await run('prime-checker', '', { n: 97 })).text).toBe('97 is prime.');
    expect((await run('prime-checker', '', { n: 84 })).text).toBe('84 = 2 × 2 × 3 × 7');
    expect((await run('gcd-lcm', '12, 18, 30')).text).toBe('GCD 6\nLCM 180');
    expect((await run('factorial-calculator', '', { n: 25 })).text).toBe('15511210043330985984000000');
    expect((await run('percentage-calculator', '', { mode: 'of', x: 15, y: 200 })).text).toBe('15% of 200 = 30');
  });
  it('finance', async () => {
    expect((await st('loan-calculator', { p: 10000, apr: 6, y: 1, x: 0 }))['Monthly payment']).toBe('860.66');
    expect((await st('vat-calculator', { a: 120, r: 20, mode: 'gross' })).Net).toBe('100.00');
    expect((await st('rule-of-72', { r: 8 }))['Rule of 72']).toBe('9.0 yrs');
    expect((await st('compound-interest', { p: 1000, r: 0, y: 1, n: 12, d: 0 }))['Final balance']).toBe('1,000.00');
  });
  it('words and numerals', async () => {
    expect((await run('number-to-words', '42\n1,250,003')).text).toBe('42 → forty-two\n1,250,003 → one million, two hundred and fifty thousand, three');
    expect((await run('roman-numerals', '1994\nMCMXCIV')).text).toBe('1994 → MCMXCIV\nMCMXCIV → 1994');
    expect((await run('amount-in-words', '', { a: 1234.56, major: 'dollars', minor: 'cents' })).text).toBe('One thousand, two hundred and thirty-four dollars and fifty-six cents only');
  });
  it('dates', async () => {
    expect((await st('age-calculator', { dob: '2000-02-29', on: '2024-03-01' })).Age).toBe('24y 0m 1d');
    expect((await st('date-difference', { a: '2024-01-01', b: '2024-03-01', end: false })).Days).toBe('60');
    expect((await st('working-days', { a: '2024-05-06', b: '2024-05-12', hol: '2024-05-08' }))['Working days']).toBe('4');
    expect((await run('add-days', '', { d: '2024-01-31', n: 1, u: 'm' })).stats![1][1]).toBe('2024-03-02'); // [0] is the date in the country's own style
    expect((await st('week-number', { d: '2024-12-30' }))['ISO week']).toBe('2025-W01');
    expect((await run('time-calculator', '', { a: '2:45:30', op: '+', b: '1:30:45' })).text).toBe('4:16:15');
    expect((await run('timezone-converter', '', { dt: '2024-07-01T09:00', from: 'America/New_York' })).stats![0][1]).toBe('2024-07-01 13:00');
  });
  it('random tools respect bounds', async () => {
    const r = (await run('random-number', '', { min: 5, max: 7, n: 3, uniq: true, dec: false })).text.split('\n').map(Number).sort();
    expect(r).toEqual([5, 6, 7]);
    expect((await run('dice-roller', '', { f: '3d6+2', times: 1 })).text).toMatch(/= \d+$/);
    await expect(run('dice-roller', '', { f: 'banana', times: 1 })).rejects.toThrow();
  });
});

describe('security', () => {
  const file = (name: string, data: string | Uint8Array) => new File([data as BlobPart], name);
  it('password generator honours options', async () => {
    const r = (await run('password-generator', '', { len: 24, lower: true, upper: false, digits: true, syms: false, ambiguous: false, n: 4 })).text.split('\n');
    expect(r).toHaveLength(4);
    for (const p of r) { expect(p).toHaveLength(24); expect(p).toMatch(/^[a-z0-9]+$/); expect(p).toMatch(/[a-z]/); expect(p).toMatch(/\d/); expect(p).not.toMatch(/[l1o0]/); }
    await expect(run('password-generator', '', { len: 8, lower: false, upper: false, digits: false, syms: false, n: 1 })).rejects.toThrow(/at least one/);
  });
  it('passphrase, pin, random', async () => {
    expect((await run('passphrase-generator', '', { words: 4, sep: '.', cap: false, num: false, n: 1 })).text.split('.')).toHaveLength(4);
    expect((await run('pin-generator', '', { len: 6, n: 20, avoid: true })).text.split('\n').every(p => /^\d{6}$/.test(p) && !/^(\d)\1+$/.test(p))).toBe(true);
    expect((await run('random-hex', '', { bytes: 8, n: 1, upper: false })).text).toMatch(/^[0-9a-f]{16}$/);
  });
  it('totp matches RFC 6238 vectors', async () => {
    const { totp, base32Encode } = await import('../lib/toolkit/crypto-core');
    const secret = base32Encode(new TextEncoder().encode('12345678901234567890'));
    expect(await totp(secret, { digits: 8, time: 59_000 })).toBe('94287082');
    expect(await totp(secret, { digits: 8, time: 1111111109_000 })).toBe('07081804');
  });
  it('hashes known values', async () => {
    const t = (await run('hash-generator', 'abc')).text;
    expect(t).toContain('900150983cd24fb0d6963f7d28e17f72');
    expect(t).toContain('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(t).toContain('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect((await run('hash-generator', '')).text).toContain('d41d8cd98f00b204e9800998ecf8427e');
    expect((await run('hash-generator', 'The quick brown fox jumps over the lazy dog', { hmacKey: 'key' })).text).toContain('de7c9b85b8b78aa6bc8a7a36f70a90701c9db4d9');
    expect((await run('hash-generator', '123456789')).text).toContain('cbf43926');
  });
  it('file hash verifies', async () => {
    const d = getTool('file-hash')!;
    const r = await d.runFiles!([file('a.txt', 'abc')], { ...defaultOpts(d), expect: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' });
    expect(r.stats!.find(s => s[0] === 'Matches')![1]).toBe('✓ SHA-256');
  });
  it('encrypt/decrypt file round trip', async () => {
    const E = resolveTool('encrypt-file', { password: 'pw' }), D = (pw: string) => resolveTool('decrypt-file', { password: pw });
    const enc = await E.def.runFiles!([file('secret.bin', new Uint8Array([1, 2, 3, 250]))], E.opts);
    const blob = enc.files![0].blob; expect(enc.files![0].name).toBe('secret.bin.jkenc');
    const back = await D('pw').def.runFiles!([new File([blob], 'x.jkenc')], D('pw').opts);
    expect(back.files![0].name).toBe('secret.bin');
    expect([...(await (await import('../lib/toolkit/define')).readBytes(back.files![0].blob))]).toEqual([1, 2, 3, 250]);
    await expect(D('no').def.runFiles!([new File([blob], 'x.jkenc')], D('no').opts)).rejects.toThrow(/Wrong password/);
  });
  it('key generation', async () => {
    const r = await run('ssh-key-generator', '', { algo: 'ed25519', comment: 'me@x' });
    expect(r.text).toContain('BEGIN PRIVATE KEY'); expect(r.text).toMatch(/ssh-ed25519 AAAA\S+ me@x/);
    const rsa = await run('rsa-key-generator', '', { algo: 'rsa-2048', comment: '' });
    expect(rsa.text).toMatch(/ssh-rsa AAAAB3NzaC1yc2E/);
  }, 30000);
  it('strength checker', async () => {
    expect((await run('password-strength', 'password123')).stats![0][1]).toBe('Weak');
    expect((await run('password-strength', 'k#9Lq!vR2$mZx7@Pw4')).stats![0][1]).toMatch(/strong/i);
  });
});

describe('files', () => {
  const F = (name: string, data: string | Uint8Array) => new File([data as BlobPart], name);
  const rf = (id: string, files: File[], o: Record<string, string | number | boolean> = {}) => { const { def, opts } = resolveTool(id, o); return def.runFiles!(files, opts); };
  it('zip create → browse → extract', async () => {
    const z = await rf('zip-create', [F('a.txt', 'hello'), F('b.txt', 'world world world')], { name: 'x.zip', level: '9' });
    const zf = new File([z.files![0].blob], 'x.zip');
    expect((await rf('zip-browser', [zf])).stats![0][1]).toBe('2');
    const ex = await rf('zip-tool', [zf]);
    expect(ex.files!.map(f => f.name).sort()).toEqual(['a.txt', 'b.txt']);
    await expect(rf('zip-tool', [F('n.zip', 'not a zip')])).rejects.toThrow(/valid ZIP/);
  });
  it('inspector and detector', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect((await rf('file-type-detector', [F('x.jpg', png)])).text).toContain('PNG image');
    const r = await rf('file-inspector', [F('x.jpg', png)]);
    expect(Object.fromEntries(r.stats!)['Extension matches']).toMatch(/looks like \.png/);
    const t = Object.fromEntries((await rf('file-inspector', [F('a.txt', 'a\r\nb\r\n')])).stats!);
    expect(t['Line endings']).toBe('CRLF (Windows)'); expect(t['Detected type']).toBe('Plain text');
  });
  it('hex viewer, compare, duplicates', async () => {
    expect((await rf('hex-viewer', [F('a', 'Hello, World!!!!')], { start: 0, len: 16, width: '16' })).text).toBe('00000000  48 65 6c 6c 6f 2c 20 57 6f 72 6c 64 21 21 21 21  |Hello, World!!!!|');
    expect((await rf('file-compare', [F('a', 'abcdef'), F('b', 'abcxef')])).stats![0][1]).toBe('No');
    expect((await rf('file-compare', [F('a', 'same'), F('b', 'same')])).text).toMatch(/identical/);
    const d = await rf('duplicate-files', [F('1.txt', 'dup'), F('2.txt', 'dup'), F('3.txt', 'other'), F('4.txt', 'dup')]);
    expect(Object.fromEntries(d.stats!)['Duplicate groups']).toBe('1');
  });
  it('batch rename and size analyzer', async () => {
    const r = await rf('batch-rename', [F('Holiday Photo.JPG', 'x'), F('Holiday Pic.JPG', 'y')], { find: 'Holiday ', replace: '', prefix: 'trip_', case: 'lower', ext: 'lower', number: true, sep: '-', start: 1, pad: 2 });
    expect(r.files!.map(f => f.name)).toEqual(['trip_photo-01.jpg', 'trip_pic-02.jpg']);
    const s = await rf('file-size-analyzer', [F('a.txt', '12345'), F('b.txt', '12'), F('c.md', '1')]);
    expect(Object.fromEntries(s.stats!).Total).toBe('8 B');
  });
});

describe('pdf', async () => {
  const { PDFDocument, StandardFonts } = await import('pdf-lib');
  const { readBytes } = await import('../lib/toolkit/define');
  const mk = async (pages: number, label = 'Page', size: [number, number] = [595, 842]) => { const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica); for (let i = 1; i <= pages; i++) d.addPage(size).drawText(`${label} ${i} hello`, { x: 50, y: 700, size: 24, font: f }); return new File([await d.save() as BlobPart], `${label}.pdf`, { type: 'application/pdf' }); };
  const pf = (id: string, files: File[], o: Record<string, string | number | boolean> = {}) => { const { def, opts } = resolveTool(id, o); return def.runFiles!(files, opts); };
  const pages = async (b: Blob) => (await PDFDocument.load(await readBytes(b))).getPageCount();
  const text = async (b: Blob) => { const { extractText } = await import('../lib/toolkit/pdf-core'); return extractText(b); };

  it('merge / split / extract / delete / reorder / reverse', async () => {
    const a = await mk(3, 'A'), b = await mk(2, 'B');
    const m = await pf('pdf-merge', [a, b]); expect(await pages(m.files![0].blob)).toBe(5);
    const s = await pf('pdf-split', [a], { mode: 'each' }); expect(s.files).toHaveLength(3);
    expect((await pf('pdf-split', [a], { mode: 'ranges', ranges: '1-2; 3' })).files).toHaveLength(2);
    expect(await pages((await pf('pdf-extract', [a], { pages: '3,1' })).files![0].blob)).toBe(2);
    expect(await pages((await pf('pdf-delete-pages', [a], { pages: '2' })).files![0].blob)).toBe(2);
    await expect(pf('pdf-delete-pages', [a], { pages: '1-3' })).rejects.toThrow(/every page/);
    await expect(pf('pdf-extract', [a], { pages: '9' })).rejects.toThrow(/outside/);
    const r = await pf('pdf-reverse', [a]); expect(await pages(r.files![0].blob)).toBe(3);
    expect((await text(r.files![0].blob))[0]).toContain('A 3 hello');
    const o = await pf('pdf-reorder', [a], { order: '3,1,2' }); expect((await text(o.files![0].blob))[0]).toContain('A 3');
    expect(await pages((await pf('pdf-odd-even', [a], { which: 'odd' })).files![0].blob)).toBe(2);
    expect(await pages((await pf('pdf-duplicate', [a], { pages: '1', times: 3, mode: 'inline' })).files![0].blob)).toBe(5);
    expect(await pages((await pf('pdf-interleave', [a, b], { reverseB: false })).files![0].blob)).toBe(5);
    await expect(pf('pdf-merge', [new File(['nope'], 'x.pdf')])).rejects.toThrow(/does not look like a PDF/);
  });
  it('page geometry', async () => {
    const a = await mk(2, 'G');
    const rot = await PDFDocument.load(await readBytes((await pf('pdf-rotate', [a], { deg: '90', pages: '' })).files![0].blob)); expect(rot.getPage(0).getRotation().angle).toBe(90);
    const crop = await PDFDocument.load(await readBytes((await pf('pdf-crop', [a], { top: 10, right: 10, bottom: 10, left: 10 })).files![0].blob)); expect(Math.round(crop.getPage(0).getWidth())).toBe(Math.round(595 - 2 * 28.35));
    const rs = await PDFDocument.load(await readBytes((await pf('pdf-resize', [a], { size: 'Letter', orient: 'portrait' })).files![0].blob)); expect(rs.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    expect(await pages((await pf('pdf-nup', [await mk(5)], { per: '4', size: 'A4', border: true })).files![0].blob)).toBe(2);
    expect(await pages((await pf('pdf-booklet', [await mk(5)], { flip: 'short' })).files![0].blob)).toBe(4);
    expect(await pages((await pf('pdf-margins', [a], { top: 10, right: 10, bottom: 10, left: 10 })).files![0].blob)).toBe(2);
    expect((await pf('pdf-page-dimensions', [a])).text).toContain('A4');
  });
  it('stamping is visible to text extraction', async () => {
    const a = await mk(3, 'S');
    const n = await text((await pf('pdf-page-numbers', [a], { fmt: 'Page {n} of {total}', pos: 'bottom-center', start: 1, from: 1, size: 10 })).files![0].blob);
    expect(n[1]).toContain('Page 2 of 3');
    const w = await text((await pf('pdf-watermark', [a], { text: 'DRAFT', size: 60, angle: 45, opacity: 0.2, color: '#888888' })).files![0].blob); expect(w[0]).toContain('DRAFT');
    const hf = await text((await pf('pdf-header-footer', [a], { header: 'Top {file}', footer: 'Foot {n}', align: 'center', size: 9 })).files![0].blob); expect(hf[2]).toContain('Foot 3');
    expect((await text((await pf('pdf-bates', [a], { prefix: 'ABC-', suffix: '', start: 7, digits: 6, pos: 'bottom-right', size: 10 })).files![0].blob))[0]).toContain('ABC-000007');
    await expect(pf('pdf-watermark', [a], { text: 'x', size: 20, angle: 0, opacity: 0.3, color: 'red' })).rejects.toThrow(/hex colour/);
  });
  it('inspect tools', async () => {
    const a = await mk(2, 'I');
    const i = Object.fromEntries((await pf('pdf-inspector', [a])).stats!); expect(i.Pages).toBe('2'); expect(i['PDF version']).toMatch(/1\.\d/);
    expect(Object.fromEntries((await pf('pdf-page-counter', [a, await mk(3)])).stats!)['Total pages']).toBe('5');
    expect((await pf('pdf-fonts', [a])).text).toContain('Helvetica');
    expect((await pf('pdf-structure', [a])).stats![0][1]).toBe('2');
    expect((await pf('pdf-size-analyzer', [a])).text).toBeTruthy();
    expect((await pf('pdf-version', [a])).stats![0][1]).toMatch(/1\.\d/);
    const clean = await PDFDocument.load(await readBytes((await pf('pdf-remove-metadata', [a])).files![0].blob)); expect(clean.getAuthor() ?? '').toBe('');
    expect((await pf('pdf-compress', [a])).files).toHaveLength(1);
    expect((await pf('pdf-flatten', [a])).text).toMatch(/No form fields/);
  });
  it('blank page removal', async () => {
    const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.Helvetica); d.addPage([300, 300]).drawText('content', { x: 20, y: 20, font: f }); d.addPage([300, 300]); d.addPage([300, 300]).drawText('more', { x: 20, y: 20, font: f });
    const r = await pf('pdf-delete-blank', [new File([await d.save() as BlobPart], 'b.pdf')], { threshold: 30 });
    expect(await pages(r.files![0].blob)).toBe(2);
  });
  it('text out and in', async () => {
    const a = await mk(2, 'T');
    const t = await pf('pdf-to-text', [a], { marks: true }); expect(t.text).toContain('--- Page 2 ---'); expect(t.text).toContain('T 1 hello');
    expect(Object.fromEntries((await pf('pdf-word-counter', [a])).stats!).Pages).toBe('2');
    expect((await pf('pdf-to-html', [a])).text).toContain('<section id="page-2">');
    expect((await pf('pdf-compare', [a, await mk(2, 'U')])).stats!.find(s => s[0] === 'Identical text')![1]).toBe('No');
    const gen = await run('markdown-to-pdf', '# Title\n\n- one\n- two\n\nParagraph text '.repeat(1) , { size: 'A4', fontSize: 11, margin: 20, title: 'My Doc' });
    expect(gen.files![0].name).toBe('My-Doc.pdf'); expect((await text(gen.files![0].blob))[0]).toContain('Title');
    const long = await run('text-to-pdf', Array.from({ length: 200 }, (_, i) => `Line number ${i} with some words`).join('\n'), { size: 'Letter', fontSize: 11, margin: 20, title: '' });
    expect(await pages(long.files![0].blob)).toBeGreaterThan(2);
    expect((await text((await run('html-to-pdf', '<h1>Hi</h1><p>there <b>bold</b></p>', { size: 'A4', fontSize: 11, margin: 20, title: '' })).files![0].blob))[0]).toContain('there bold');
    await expect(run('text-to-pdf', '  ', { size: 'A4', fontSize: 11, margin: 20, title: '' })).rejects.toThrow(/first/);
  });
});

describe('business, design, social', () => {
  const stats = async (id: string, input = '', o: Record<string, string | number | boolean> = {}) => Object.fromEntries(((await run(id, input, o)).stats ?? []).map(([k, v]) => [k, v.replace(/^(-?)\$/, '$1')]));
  it('business calculators', async () => {
    expect((await stats('profit-margin', '', { cost: 60, price: 100, target: 40 })).Margin).toBe('40.00%');
    expect((await stats('profit-margin', '', { cost: 60, price: 100, target: 40 }))['Price for 40% margin']).toBe('100.00');
    expect((await stats('markup-calculator', '', { mode: 'price', cost: 40, markup: 50, price: 0 }))['Selling price']).toBe('60.00');
    expect((await stats('break-even-calculator', '', { fixed: 12000, price: 50, var: 20, target: 0 }))['Break-even units']).toBe('400');
    await expect(run('break-even-calculator', '', { fixed: 1, price: 10, var: 12, target: 0 })).rejects.toThrow(/higher than the variable/);
    expect((await stats('roas-calculator', '', { rev: 15000, spend: 3000, margin: 40 })).ROAS).toBe('5.00x');
    expect((await stats('commission-calculator', '', { sales: 25000, type: 'tier', rate: 5, thresh: 20000, rate2: 8, base: 1000 }))['Total pay']).toBe('2,400.00');
    expect((await stats('invoice-hours', '', { h: 1, m: 10, rate: 100, round: '15', tax: 10 })).Total).toBe('137.50');
    expect((await stats('ctr-calculator', '', { a: 50, b: 1000 })).CTR).toBe('5.00%');
    await expect(run('ctr-calculator', '', { a: 5, b: 1 })).rejects.toThrow(/cannot exceed/);
  });
  it('document totals and pdf', async () => {
    const { totals, defaultSpec, renderDocPdf, validateSpec, DOC_KINDS } = await import('../lib/toolkit/doc-core');
    const s = { ...defaultSpec('invoice-generator'), items: [{ desc: 'A', qty: 2, rate: 50 }, { desc: 'B', qty: 1, rate: 100 }], taxPct: 10, discountPct: 10, shipping: 5, paid: 50 };
    const t = totals(s); expect(t.sub).toBe(200); expect(t.total).toBeCloseTo(200 * 0.9 * 1.1 + 5); expect(t.due).toBeCloseTo(t.total - 50);
    expect(validateSpec({ ...s, items: [{ desc: '', qty: -1, rate: 1 }] })).toHaveLength(2);
    for (const k of Object.keys(DOC_KINDS)) { const bytes = await renderDocPdf(defaultSpec(k)); expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-'); }
    const many = { ...s, items: Array.from({ length: 80 }, (_, i) => ({ desc: `Item ${i} with a rather long description that should wrap across the column width nicely`, qty: 1, rate: i })) };
    const { PDFDocument } = await import('pdf-lib'); expect((await PDFDocument.load(await renderDocPdf(many))).getPageCount()).toBeGreaterThan(1);
  });
  it('colour tools', async () => {
    const cs = Object.fromEntries((await run('color-tools', '#3366ff')).stats!); expect(cs['Best text colour']).toBe('#ffffff');
    expect((await run('color-tools', 'rgb(255 0 0)')).text).toContain('HEX   #ff0000'); expect((await run('color-tools', 'hsl(120 100% 25%)')).text).toContain('#008000');
    expect((await run('color-tools', 'navy')).text).toContain('#000080'); expect((await run('color-tools', 'fff')).text).toContain('#ffffff');
    await expect(run('color-tools', 'nonsense')).rejects.toThrow(/Could not read/);
    const c = Object.fromEntries((await run('contrast-checker', '#000000', { bg: '#ffffff' })).stats!); expect(c.Ratio).toBe('21.00 : 1'); expect(c['AAA normal (7)']).toBe('✓ Pass');
    expect(Object.fromEntries((await run('contrast-checker', '#777777', { bg: '#ffffff' })).stats!)['AA normal (4.5)']).toBe('✗ Fail');
    expect((await run('palette-generator', '#ff0000', { scheme: 'complementary', n: 6 })).text).toContain('#00ffff');
    expect((await run('color-blindness-simulator', '#ff0000\n#00ff00')).text).toContain('protanopia');
  });
  it('css generators', async () => {
    expect((await run('gradient-generator', '', { type: 'linear', angle: 90, stops: '#fff, #000' })).text).toBe('background: linear-gradient(90deg, #ffffff, #000000);');
    await expect(run('gradient-generator', '', { type: 'linear', angle: 90, stops: '#fff' })).rejects.toThrow(/two colours/);
    expect((await run('css-shadow', '', { x: 0, y: 4, blur: 10, spread: 0, color: '#000', op: 0.2, inset: false, layers: 1 })).text).toBe('box-shadow: 0px 4px 10px 0px rgba(0, 0, 0, 0.2);');
    expect((await run('border-radius', '', { tl: 8, tr: 8, br: 8, bl: 8, unit: 'px', ellipse: false, v: 0 })).text).toBe('border-radius: 8px 8px 8px 8px;');
    expect((await run('clamp-generator', '', { min: 16, max: 32, vmin: 320, vmax: 1280, prop: 'font-size' })).text).toBe('font-size: clamp(1rem, 0.6667rem + 1.6667vw, 2rem);');
    for (const id of ['css-pattern-generator', 'pattern-generator', 'mesh-gradient-generator', 'background-generator', 'css-noise-generator', 'noise-texture-generator', 'css-button-generator', 'css-blob-generator', 'glassmorphism-generator', 'neumorphism-generator', 'neo-brutalism-generator', 'text-shadow-generator', 'type-scale', 'spacing-calculator', 'font-pairing', 'responsive-font-calculator']) expect((await run(id, '')).text, id).toBeTruthy();
    expect((await run('type-scale', '', { base: 16, ratio: '1.25', up: 3, down: 1, unit: 'px' })).text).toContain('20px');
  });
  it('svg tools', async () => {
    const svg = '<?xml version="1.0"?><!-- c --><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10"><metadata>x</metadata><circle cx="5.00000" cy="5.0" r="4" fill="#ff0000"/></svg>';
    const o = (await run('svg-optimizer', svg, { precision: 2, meta: true, ids: false })).text; expect(o).not.toContain('metadata'); expect(o).not.toContain('<!--'); expect(o).toContain('cx="5"');
    expect((await run('svg-optimizer', svg, { precision: 2, meta: true, ids: false })).html).toMatch(/^<img /);
    await expect(run('svg-optimizer', '<p>hi</p>', { precision: 2, meta: true, ids: false })).rejects.toThrow(/does not look like SVG/);
    expect((await run('svg-inspector', '<svg><script>1</script></svg>')).text).toContain('script');
    expect((await run('svg-tools', svg, { action: 'recolor', from: '#ff0000', to: '#00ff00', w: 1, h: 1 })).text).toContain('#00ff00');
  });
  it('social tools', async () => {
    const t = (await run('thread-splitter', 'Sentence one is here. '.repeat(40), { platform: 'x', numbering: 'slash', prefer: 'sentence' }));
    const posts = t.text.split('\n\n———\n\n'); expect(posts.length).toBeGreaterThan(2); for (const p of posts) expect([...p].length).toBeLessThanOrEqual(280); expect(posts[0]).toMatch(new RegExp(`1/${posts.length}$`));
    const x = Object.fromEntries((await run('social-character-counter', 'hi https://example.com/a/very/long/link/that/goes/on/and/on/and/on')).stats!); expect(x.Links).toBe('1');
    expect((await run('social-character-counter', 'hi https://example.com/a/very/long/link/that/goes/on/and/on/and/on')).text).toMatch(/X \/ Twitter\s+26 \/ 280/);
    expect((await run('hashtag-formatter', 'summer sale\nBuild in Public\nsummer sale', { style: 'camel', sep: 'space', unique: true, max: 30 })).text).toBe('#summerSale #buildInPublic');
    expect((await run('caption-formatter', 'Hi\n\nThere #a #b', { mode: 'spacers', hashtagsBottom: true, dotsBefore: 2 })).text).toContain('#a #b');
  });
});

describe('qr and barcodes', () => {
  const bar = async (id: string, input: string, o: Record<string, string | number | boolean> = {}) => run(id, input, o);
  it('EAN/UPC check digits and structure', async () => {
    const { normalizeEan, ean13, ean8, upca, code128, code39, eanCheck } = await import('../lib/toolkit/barcode-core');
    expect(eanCheck('400638133393')).toBe(1); expect(normalizeEan('4006381333931', 'ean13')).toBe('4006381333931'); expect(normalizeEan('73513537', 'ean8')).toBe('73513537'); expect(normalizeEan('03600029145', 'upca')).toBe('036000291452');
    expect(() => normalizeEan('4006381333932', 'ean13')).toThrow(/Check digit is wrong: should be 1/); expect(() => normalizeEan('12', 'ean13')).toThrow(/12 or 13/);
    expect(ean13('4006381333931')).toHaveLength(95); expect(ean8('73513537')).toHaveLength(67); expect(upca('036000291452')).toHaveLength(95);
    expect(code128('Hello')).toMatch(/^11010010000/); expect(code128('Hello').endsWith('1100011101011')).toBe(true); expect(code39('AB-1')).toContain('1');
    expect(() => code39('a*b')).toThrow(/cannot encode/); expect(() => code128('é')).toThrow(/ASCII/);
    expect(code128('12345678').length).toBeLessThan(code128('abcdefgh').length);
  });
  it('barcode tools produce svg', async () => {
    const r = await bar('barcode-generator', '4006381333931', { kind: 'ean13', mw: 2, h: 90, text: true, fg: '#000', bg: '#fff' });
    expect(r.html).toContain('data:image/svg+xml'); expect(r.files![0].name).toBe('barcode.svg'); expect(await (await import('../lib/toolkit/define')).readBytes(r.files![0].blob)).toBeTruthy();
    await expect(bar('ean-barcode', '1234', { kind: 'ean13', mw: 2, h: 90, text: true, fg: '#000', bg: '#fff' })).rejects.toThrow(/digits/);
    expect((await bar('upc-barcode', '03600029145', { mw: 2, h: 90, text: true, fg: '#000', bg: '#fff' })).text).toBe('036000291452');
  });
  it('qr payloads', async () => {
    const base = { ecc: 'M', size: 200, margin: 2, fg: '#000000', bg: '#ffffff' };
    expect((await bar('qr-generator', 'https://x.dev', { kind: 'text', ...base })).files![0].name).toBe('qr.svg');
    expect((await bar('qr-generator', 'a@b.co', { kind: 'email', ...base })).text).toBe('mailto:a@b.co');
    expect((await bar('qr-generator', '-33.8688, 151.2093', { kind: 'geo', ...base })).text).toBe('geo:-33.8688,151.2093');
    await expect(bar('qr-generator', '95, 10', { kind: 'geo', ...base })).rejects.toThrow(/latitude/);
    await expect(bar('qr-generator', '  ', { kind: 'text', ...base })).rejects.toThrow(/Enter something/);
    await expect(bar('qr-generator', 'x'.repeat(5000), { kind: 'text', ...base, ecc: 'H' })).rejects.toThrow(/too much data/);
    expect((await bar('wifi-qr', '', { ssid: 'My;Net', pass: 'p:w,d', sec: 'WPA', hidden: false, ...base })).text).toBe('WIFI:T:WPA;S:My\\;Net;P:p\\:w\\,d;;');
    await expect(bar('wifi-qr', '', { ssid: 'x', pass: '', sec: 'WPA', hidden: false, ...base })).rejects.toThrow(/password/);
    expect((await bar('vcard-qr', '', { name: 'Ada Lovelace', org: '', title: '', phone: '+1 555', email: 'a@b.co', url: '', adr: '', ...base })).text).toContain('FN:Ada Lovelace');
  });
});

describe('audio', () => {
  const A = import('../lib/toolkit/audio-core');
  const wavFile = async (secs = 1, freq = 440, amp = 0.5, name = 'a.wav') => { const a = await A; return new File([a.encodeWav(a.tone({ type: 'sine', freq, secs, amp, rate: 8000 })) as BlobPart], name); };
  const af = (id: string, files: File[], o: Record<string, string | number | boolean> = {}) => { const { def, opts } = resolveTool(id, o); return def.runFiles!(files, opts); };
  const pcmOf = async (r: { files?: { blob: Blob }[] }) => { const a = await A; return a.decodeWav(await (await import('../lib/toolkit/define')).readBytes(r.files![0].blob)); };
  it('wav round trip at each bit depth', async () => {
    const a = await A; const p = a.tone({ type: 'sine', freq: 300, secs: 0.2, rate: 8000, amp: 0.7 });
    for (const bits of [16, 24, 32] as const) { const q = a.decodeWav(a.encodeWav(p, bits)); expect(q.rate).toBe(8000); expect(q.ch[0]).toHaveLength(p.ch[0].length); expect(Math.abs(q.ch[0][100] - p.ch[0][100])).toBeLessThan(bits === 16 ? 1e-4 : 1e-6); }
    expect(() => a.decodeWav(new Uint8Array(100))).toThrow(/Not a WAV/);
  });
  it('editing tools change length and level correctly', async () => {
    const f = await wavFile(2);
    expect((await pcmOf(await af('audio-trimmer', [f], { start: 0.5, end: 1.5 }))).ch[0].length).toBe(8000);
    await expect(af('audio-trimmer', [f], { start: 1.5, end: 1 })).rejects.toThrow(/End time/);
    expect((await pcmOf(await af('audio-speed', [f], { factor: 2 }))).ch[0].length).toBe(8000);
    const t = (await pcmOf(await af('audio-tempo', [f], { rate: 2 }))).ch[0].length; expect(t).toBeGreaterThan(7500); expect(t).toBeLessThan(8500);
    expect((await pcmOf(await af('audio-pitch', [f], { semi: 5 }))).ch[0].length).toBeGreaterThan(15000);
    const a = await A; const loud = a.peak(await pcmOf(await af('audio-volume', [f], { db: 6 }))); expect(loud).toBeCloseTo(0.5 * 1.995, 1);
    expect(a.peak(await pcmOf(await af('normalize-audio', [f], { target: -6 })))).toBeCloseTo(0.501, 2);
    const fd = await pcmOf(await af('audio-fade', [f], { inS: 0.5, outS: 0.5, curve: 'linear' })); expect(Math.abs(fd.ch[0][0])).toBeLessThan(0.01); expect(Math.abs(fd.ch[0][fd.ch[0].length - 1])).toBeLessThan(0.01);
    const orig = a.decodeWav(new Uint8Array(await (await import('../lib/toolkit/define')).readBytes(f))); const rv = await pcmOf(await af('reverse-audio', [f])); expect(rv.ch[0][10]).toBeCloseTo(orig.ch[0][orig.ch[0].length - 11], 3);
  });
  it('joiner, mono, silence, converter', async () => {
    const f = await wavFile(1); const j = await pcmOf(await af('audio-joiner', [f, f], { gap: 0.5 })); expect(j.ch[0].length).toBe(8000 * 2.5);
    const a = await A; const st = new File([a.encodeWav({ rate: 8000, ch: [new Float32Array(800).fill(0.5), new Float32Array(800).fill(-0.5)] }) as BlobPart], 's.wav');
    const m = await pcmOf(await af('stereo-to-mono', [st])); expect(m.ch).toHaveLength(1); expect(m.ch[0][0]).toBeCloseTo(0, 3);
    const gap = new Float32Array(8000 * 3); gap.set(a.tone({ type: 'sine', freq: 440, secs: 0.5, rate: 8000 }).ch[0], 0); gap.set(a.tone({ type: 'sine', freq: 440, secs: 0.5, rate: 8000 }).ch[0], 8000 * 2.5);
    const sf = new File([a.encodeWav({ rate: 8000, ch: [gap] }) as BlobPart], 'g.wav'); const rs = await af('remove-silence', [sf], { th: -45, min: 0.4, keep: 0.05 }); const out = await pcmOf(rs); expect(out.ch[0].length).toBeLessThan(8000 * 1.6); expect(out.ch[0].length).toBeGreaterThan(8000 * 1.0);
    const cv = await pcmOf(await af('audio-converter', [f], { bits: '16', rate: '4000', mono: true })); expect(cv.rate).toBe(4000); expect(cv.ch[0].length).toBeGreaterThan(3990); expect(cv.ch[0].length).toBeLessThan(4010);
  });
  it('inspector, waveform, spectrogram', async () => {
    const f = await wavFile(1, 1000, 1, 'loud.wav'); const s = Object.fromEntries((await af('audio-inspector', [f])).stats!); expect(s['Sample rate']).toBe('8000 Hz'); expect(s.Duration).toBe('1.00 s'); expect(s.Peak).toMatch(/-0\.\d dBFS|0\.0 dBFS/);
    expect((await af('audio-waveform', [f], { h: 120, color: '#fff' })).html).toContain('<path'); expect((await af('audio-spectrogram', [await wavFile(1, 1000)])).html).toContain('<rect');
    await expect(af('audio-inspector', [new File(['not audio'], 'x.mp3')])).rejects.toThrow(/decode|Not a WAV|cannot/i);
  });
  it('generators', async () => {
    const t = await pcmOf(await run('tone-generator', '', { freq: 1000, type: 'sine', secs: 1, amp: 0.4 })); expect(t.ch[0].length).toBe(44100);
    expect((await pcmOf(await run('noise-generator', '', { kind: 'pink', secs: 1, amp: 0.4 }))).ch[0].length).toBe(44100);
    expect((await pcmOf(await run('binaural-beats', '', { base: 200, beat: 10, secs: 5 }))).ch).toHaveLength(2);
    expect((await pcmOf(await run('frequency-sweep', '', { f0: 20, f1: 20000, secs: 2, log: true }))).ch[0].length).toBe(88200);
    await expect(run('frequency-sweep', '', { f0: 100, f1: 100, secs: 2, log: true })).rejects.toThrow(/differ/);
    expect((await pcmOf(await run('dtmf-generator', '123#', { tone: 100, gap: 50 }))).ch[0].length).toBeGreaterThan(10000);
    await expect(run('dtmf-generator', '12z', { tone: 100, gap: 50 })).rejects.toThrow(/not a DTMF key/);
    const a = await A, { re, im } = { re: Float64Array.from({ length: 64 }, (_, i) => Math.sin((2 * Math.PI * 4 * i) / 64)), im: new Float64Array(64) }; a.fft(re, im); expect(Math.hypot(re[4], im[4])).toBeCloseTo(32, 3);
  });
});

describe('pdf security', async () => {
  const { PDFDocument: P0 } = await import('pdf-lib'); const { PDFDocument: P1 } = await import('@cantoo/pdf-lib'); const { readBytes } = await import('../lib/toolkit/define');
  const base = async () => { const d = await P0.create(); d.addPage([200, 200]).drawText('secret', { x: 10, y: 10 }); d.addPage([200, 200]); return new File([await d.save() as BlobPart], 'doc.pdf'); };
  const sf = (id: string, f: File[], o: Record<string, string | number | boolean> = {}) => { const { def, opts } = resolveTool(id, o); return def.runFiles!(f, opts); };
  it('protect → needs password → unlock → change → restrict', async () => {
    const enc = await sf('pdf-protect', [await base()], { password: 'abcd1', confirm: 'abcd1' });
    const encFile = new File([enc.files![0].blob], 'p.pdf'); const bytes = await readBytes(enc.files![0].blob);
    await expect(P0.load(bytes)).rejects.toThrow(/encrypted/); await expect(P1.load(bytes, { password: 'nope' })).rejects.toThrow(/incorrect/i);
    await expect(sf('pdf-unlock', [encFile], { password: 'wrong' })).rejects.toThrow(/Wrong password/); await expect(sf('pdf-unlock', [encFile], { password: '' })).rejects.toThrow(/password/);
    const un = await sf('pdf-unlock', [encFile], { password: 'abcd1' }); expect((await P0.load(await readBytes(un.files![0].blob))).getPageCount()).toBe(2);
    const ch = await sf('pdf-change-password', [encFile], { current: 'abcd1', next: 'zzzz9', owner: '' }); const cb = await readBytes(ch.files![0].blob);
    await expect(P1.load(cb, { password: 'abcd1' })).rejects.toThrow(/incorrect/i); expect((await P1.load(cb, { password: 'zzzz9' })).getPageCount()).toBe(2);
    const rs = await sf('pdf-restrict', [await base()], { owner: 'ownr', current: '', printing: true, copying: false, modifying: false, annotating: false }); const rb = await readBytes(rs.files![0].blob);
    expect((await P1.load(rb, { password: '' })).getPageCount()).toBe(2); expect(Buffer.from(rb).toString('latin1')).toContain('/Encrypt');
    await expect(sf('pdf-protect', [await base()], { password: 'ab', confirm: 'ab' })).rejects.toThrow(/at least/); await expect(sf('pdf-protect', [await base()], { password: 'abcd1', confirm: 'abcd2' })).rejects.toThrow(/do not match/);
  });
  it('other PDF tools explain encrypted input', async () => {
    const enc = await sf('pdf-protect', [await base()], { password: 'abcd1', confirm: 'abcd1' });
    await expect(sf('pdf-rotate', [new File([enc.files![0].blob], 'e.pdf')], { deg: '90', pages: '' })).rejects.toThrow(/PDF Unlock/);
  });
});

describe('pdf editing engine', async () => {
  const { PDFDocument } = await import('pdf-lib'); const E = await import('../lib/toolkit/pdf-edit'); const C = await import('../lib/toolkit/pdf-core');
  const src = async (n = 3) => { const d = await PDFDocument.create(); for (let i = 1; i <= n; i++) d.addPage([300, 400]).drawText(`Original ${i}`, { x: 20, y: 360, size: 14 }); return new Uint8Array(await d.save()); };
  it('applyOps stamps text, shapes and lines at top-left coordinates', async () => {
    const out = await E.applyOps(await src(), [{ page: 0, type: 'text', x: 20, y: 100, text: 'Hello Stamp', size: 12, color: '#ff0000' }, { page: 1, type: 'rect', x: 10, y: 10, w: 50, h: 20, color: '#000000' }, { page: 2, type: 'line', points: [[0, 0], [100, 100]], color: '#0000ff', width: 2 }]);
    const t = await C.extractText(new Blob([out as BlobPart])); expect(t[0]).toContain('Hello Stamp'); expect(t[0]).toContain('Original 1'); expect((await PDFDocument.load(out)).getPageCount()).toBe(3);
    await expect(E.applyOps(await src(), [{ page: 9, type: 'rect', x: 0, y: 0, w: 1, h: 1, color: '#000' }])).rejects.toThrow(/does not exist/);
  });
  it('organize reorders, rotates, deletes, duplicates', async () => {
    const out = await E.organize(new Blob([await src() as BlobPart]), [{ src: 2, rotate: 0 }, { src: 0, rotate: 90 }, { src: 0, rotate: 0 }]);
    const d = await PDFDocument.load(out); expect(d.getPageCount()).toBe(3); expect(d.getPage(1).getRotation().angle).toBe(90);
    const t = await C.extractText(new Blob([out as BlobPart])); expect(t[0]).toContain('Original 3'); expect(t[2]).toContain('Original 1');
    await expect(E.organize(new Blob([await src() as BlobPart]), [])).rejects.toThrow(/at least one/);
  });
});

describe('tool index', () => {
  it('generated meta matches the registry (run `npm run gen:toolkit` if this fails)', async () => {
    const { TOOL_META } = await import('../lib/toolkit/meta.generated'); const { GROUPS, ALL_TOOLS } = await import('../lib/toolkit/registry');
    expect(TOOL_META.length).toBe(ALL_TOOLS.length);
    const byId = new Map(TOOL_META.map(m => [m.id, m]));
    for (const [group, tools] of Object.entries(GROUPS)) for (const t of tools) { const m = byId.get(t.id); expect(m, t.id).toBeTruthy(); expect(m!.group, t.id).toBe(group); expect(m!.name, t.id).toBe(t.name); expect(m!.audience).toBe(t.audience); expect(m!.category).toBe(t.category); expect(m!.description).toBe(t.description); }
  });
  it('loader returns the real definition for every tool', async () => {
    const { loadToolDef, GROUP_NAMES } = await import('../lib/toolkit/loader'); const { TOOL_META } = await import('../lib/toolkit/meta.generated'); const { GROUPS } = await import('../lib/toolkit/registry');
    expect(GROUP_NAMES.sort()).toEqual(Object.keys(GROUPS).sort());
    for (const m of TOOL_META.filter((_, i) => i % 7 === 0)) expect((await loadToolDef(m.id)).id).toBe(m.id);
    await expect(loadToolDef('nope')).rejects.toThrow(/Unknown tool/);
  });
});

describe('merged tools: new capabilities', () => {
  it('case converter covers every case in one tool', async () => {
    const c = async (mode: string, s = 'hello big_world-fooBar') => (await run('case-converter', s, { mode })).text;
    expect(await c('flat')).toBe('hellobigworldfoobar'); expect(await c('train')).toBe('Hello-Big-World-Foo-Bar'); expect(await c('cobol')).toBe('HELLO-BIG-WORLD-FOO-BAR');
    expect(await c('capital', 'the quick brown fox')).toBe('The Quick Brown Fox'); expect(await c('inverse', 'aBc')).toBe('AbC'); expect(await c('alternating', 'abcd')).toBe('aBcD');
    expect(await c('camel')).toBe('helloBigWorldFooBar'); expect(await c('constant')).toBe('HELLO_BIG_WORLD_FOO_BAR');
    // per-line handling for the word-based cases
    expect(await c('snake', 'First Line\nSecond Line')).toBe('first_line\nsecond_line');
    const d = getTool('case-converter')!; expect(d.options![0].choices!.length).toBeGreaterThanOrEqual(17);
  });
  it('regex tester: test / extract / replace / split in one tool', async () => {
    const r = (o: Record<string, string | number | boolean>) => run('regex-tester', 'ada@lab.com, grace@navy.com', { pattern: '(\\w+)@(\\w+)\\.com', ...o });
    const t = await r({ mode: 'test' }); expect(t.html).toContain('<mark>ada@lab.com</mark>'); expect(Object.fromEntries(t.stats!).Matches).toBe('2'); expect(t.text).toContain('groups: "ada", "lab"');
    expect((await r({ mode: 'extract', groups: true })).text).toBe('ada\tlab\ngrace\tnavy');
    expect((await r({ mode: 'replace', replacement: '$2:$1' })).text).toBe('lab:ada, navy:grace');
    expect((await run('regex-tester', 'a, b;c', { pattern: '[,;]\\s*', mode: 'split' })).text).toBe('a\nb\nc');
    await expect(r({ mode: 'test', pattern: '(' })).rejects.toThrow(/Invalid pattern/);
    expect(t.html).not.toContain('<script');
    expect((await run('regex-tester', '<b>x</b>', { pattern: 'x', mode: 'test' })).html).toContain('&lt;b&gt;');
  });
  it('unit converter handles every kind from dropdowns', async () => {
    const ud = getTool('unit-converter')!, u = (o: Record<string, string | number | boolean>) => runTool(ud, '', { ...defaultOpts(ud), ...o });
    expect((await u({ kind: 'Temperature', v: 0, from_temperature: 'C' })).stats![1][1]).toBe('32'); expect((await u({ kind: 'Weight', v: 1, from_weight: 'kg', to_weight: 'g' })).text).toBe('1 kg = 1000 g');
    expect((await u({ kind: 'Time', v: 2, from_time: 'h', to_time: 'min' })).text).toBe('2 h = 120 min'); expect((await u({ kind: 'Pressure', v: 1, from_pressure: 'atm', to_pressure: 'Pa' })).text).toBe('1 atm = 101325 Pa');
  });
  it('merged option sets only show for their own mode', () => {
    const d = getTool('line-tools')!; const sortOpts = d.options!.filter(o => o.showIf?.is === 'sort'); expect(sortOpts.length).toBeGreaterThan(0); expect(sortOpts.every(o => o.key.startsWith('sort.'))).toBe(true);
    for (const t of ALL_TOOLS.filter(x => x.modes)) for (const o of t.options!.slice(1)) expect(o.showIf, `${t.id}:${o.key}`).toBeTruthy();
  });
  it('document generator is one tool for every document type', async () => {
    const { DOC_KINDS } = await import('../lib/toolkit/doc-core'); expect(Object.keys(DOC_KINDS)).toHaveLength(9);
    expect(ALL_TOOLS.filter(t => t.custom === 'document')).toHaveLength(1);
  });
});

describe('LLM tools live in the Tools menu', () => {
  it('every legacy utility is listed under AI & LLM or LLM Dataset Prep', async () => {
    const { TOOLS } = await import('../lib/utilities/registry'); const { CATEGORY_LABELS } = await import('../lib/toolkit/types');
    for (const t of TOOLS) { const d = getTool(t.id); expect(d, t.id).toBeTruthy(); expect(['llm', 'dataprep']).toContain(d!.category); expect(d!.custom).toBe('legacy'); expect(d!.ownHeader).toBe(true); expect(d!.name).toBe(t.name); }
    expect(CATEGORY_LABELS.llm).toBe('AI & LLM'); expect(Object.keys(CATEGORY_LABELS).slice(0, 2)).toEqual(['llm', 'dataprep']);
    expect(ALL_TOOLS.filter(t => t.category === 'llm').map(t => t.id)).toContain('token-estimator'); expect(ALL_TOOLS.filter(t => t.category === 'dataprep').map(t => t.id)).toContain('jsonl-repair');
  });
  it('colour fields use the colour option types', () => {
    const colourish = ALL_TOOLS.flatMap(t => (t.options ?? []).map(o => ({ t: t.id, o }))).filter(({ o }) => o.type === 'text' && /colou?r|background|backdrop|tint|foreground|bars\b/i.test(o.label));
    expect(colourish.map(x => `${x.t}:${x.o.key}`)).toEqual([]);
    expect(ALL_TOOLS.flatMap(t => t.options ?? []).filter(o => o.type === 'color').length).toBeGreaterThan(20);
    expect(ALL_TOOLS.filter(t => t.colorInput).map(t => t.id).sort()).toEqual(['color-tools', 'contrast-checker', 'palette-generator']);
  });
});
