import { describe, it, expect } from 'vitest';
import * as C from '../lib/toolkit/codegen-core';

const sample = { id: 1, name: 'Ada', created_at: '2026-01-05T10:00:00Z', orders: [{ sku: 'A', qty: 2, price: 9.5 }, { sku: 'B', qty: 1, price: 12, note: null }] };

describe('JSON → types', () => {
  it('TypeScript marks merged-array fields optional and nullable', () => {
    const t = C.generate(sample, 'ts');
    expect(t).toContain('export interface Order {');
    expect(t).toContain('note?: null;');
    expect(t).toContain('orders: Order[];');
    expect(t).toContain('price: number;');
  });
  it('Zod uses int, datetime and optional', () => {
    const z = C.generate(sample, 'zod');
    expect(z).toContain('id: z.number().int(),');
    expect(z).toContain('created_at: z.string().datetime({ offset: true }),');
    expect(z).toContain('orders: z.array(OrderSchema),');
    expect(z.indexOf('OrderSchema = z.object')).toBeLessThan(z.indexOf('RootSchema = z.object'));
  });
  it('Go, Rust, Python, Prisma and SQL', () => {
    expect(C.generate(sample, 'go')).toContain('CreatedAt time.Time `json:"created_at"`');
    const rs = C.generate(sample, 'rust'); expect(rs).toContain('pub price: f64,'); expect(rs).toContain('pub orders: Vec<Order>,');
    expect(C.generate(sample, 'python')).toContain('created_at: datetime');
    const pr = C.generate(sample, 'prisma'); expect(pr).toContain('id        Int @id @default(autoincrement())'); expect(pr).toContain('createdAt DateTime @map("created_at")');
    expect(C.generate(sample, 'sql')).toContain('id BIGINT PRIMARY KEY');
  });
  it('JSON Schema lists required keys', () => {
    const j = JSON.parse(C.generate(sample, 'jsonschema'));
    expect(j.required).toEqual(['id', 'name', 'created_at', 'orders']);
    expect(j.properties.orders.items.required).toEqual(['sku', 'qty', 'price']);
  });
  it('quotes keys that are not identifiers', () => { expect(C.generate({ 'first-name': 'x' }, 'ts')).toContain('"first-name": string;'); });
});

const har = JSON.stringify({ log: { entries: [
  { time: 120, request: { method: 'GET', url: 'https://api.example.com/v1/me?access_token=abc&x=1', headers: [{ name: 'Authorization', value: 'Bearer s3cret' }, { name: 'Accept', value: '*/*' }], cookies: [{ name: 'sid', value: '1' }], queryString: [{ name: 'access_token', value: 'abc' }] }, response: { status: 200, headers: [{ name: 'Set-Cookie', value: 'sid=1' }], content: { size: 2048, mimeType: 'application/json', text: '{"ok":true}' } } },
  { time: 40, request: { method: 'POST', url: 'https://api.example.com/login', postData: { text: '{"user":"a","password":"hunter2"}' } }, response: { status: 401, content: { size: 10 } } },
] } });
describe('HAR', () => {
  it('summarises', () => { const r = C.harSummary(C.parseHar(har)); expect(r.total).toBe(2); expect(r.errors).toBe(1); expect(r.bytes).toBe(2058); expect(r.slowest[0].time).toBe(120); });
  it('redacts secrets', () => {
    const r = C.redactHar(har, { bodies: true, responses: false });
    expect(r.har).not.toContain('s3cret'); expect(r.har).not.toContain('hunter2'); expect(r.har).not.toMatch(/access_token=abc/); expect(r.har).toContain('*/*');
    expect(r.count).toBeGreaterThanOrEqual(6);
  });
  it('rejects non-HAR', () => { expect(() => C.parseHar('{"a":1}')).toThrow(/HAR/); });
});

describe('CSP and headers', () => {
  it('flags unsafe policies', () => {
    const f = C.checkCsp("default-src 'self'; script-src 'self' 'unsafe-inline' *").findings;
    expect(f.filter(x => x.level === 'high').length).toBe(2);
    expect(f.some(x => /object-src/.test(x.text))).toBe(true);
  });
  it('approves nonce + strict-dynamic', () => {
    const f = C.checkCsp("script-src 'nonce-abc' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; default-src 'self'").findings;
    expect(f.some(x => x.level === 'high')).toBe(false);
  });
  it('the starter policy has no high or medium findings', () => { expect(C.checkCsp(C.STARTER_CSP).findings.filter(x => x.level === 'high' || x.level === 'medium')).toEqual([]); });
  it('audits headers', () => {
    const f = C.checkHeaders('server: nginx/1.18.0\nset-cookie: sid=1; Path=/\nx-content-type-options: nosniff');
    expect(f.some(x => /Strict-Transport-Security/.test(x.text))).toBe(true);
    expect(f.some(x => /sid is missing Secure, HttpOnly, SameSite/.test(x.text))).toBe(true);
    expect(f.some(x => /server reveals/.test(x.text))).toBe(true);
  });
});

describe('.env', () => {
  it('parses quotes, export and comments', () => {
    const m = C.parseEnv('export A=1\nB="two words" # c\nC=\'x#y\'\n# skip\nD=plain # note');
    expect([...m.entries()]).toEqual([['A', '1'], ['B', 'two words'], ['C', 'x#y'], ['D', 'plain']]);
  });
  it('diffs', () => { const d = C.envDiff('A=1\nB=2\nC=3', 'A=1\nB=9\nD=4'); expect(d).toMatchObject({ onlyA: ['C'], onlyB: ['D'], changed: ['B'], same: ['A'] }); });
  it('makes an example with secrets blanked', () => { expect(C.envExample('API_KEY=abc\nPORT=3000\nNODE_ENV=production\nDATABASE_URL=postgres://u:p@h/db')).toBe('API_KEY=\nPORT=3000\nNODE_ENV=production\nDATABASE_URL=\n'); });
  it('masks', () => { expect(C.mask('API_KEY', 'abcdef')).toBe('ab••••ef'); expect(C.mask('PORT', '3000')).toBe('3000'); });
});

import * as F from '../lib/toolkit/font-core';
import { readFileSync, readdirSync } from 'node:fs';
describe('fonts', () => {
  const dir = 'public/fonts', file = readdirSync(dir).find(f => /\.ttf$/i.test(f))!;
  const ttf = new Uint8Array(readFileSync(`${dir}/${file}`));
  it('sniffs and reads names', () => {
    expect(F.sniffFont(ttf)).toBe('ttf');
    const i = F.fontInfo(ttf); expect(i.family).toMatch(/\w/); expect(i.glyphs).toBeGreaterThan(50); expect(i.unitsPerEm).toBeGreaterThan(0);
  });
  it('TTF → WOFF → TTF keeps every table', async () => {
    const w = await F.sfntToWoff(ttf); expect(F.sniffFont(w)).toBe('woff'); expect(w.length).toBeLessThan(ttf.length);
    const back = await F.woffToSfnt(w), a = F.readSfnt(ttf).tables, b = F.readSfnt(back).tables;
    expect(b.map(t => t.tag).sort()).toEqual(a.map(t => t.tag).sort());
    for (const t of a) expect(Buffer.from(b.find(x => x.tag === t.tag)!.data).equals(Buffer.from(t.data))).toBe(true);
  });
  it('WOFF2 round trip', async () => {
    const W = await import('../lib/toolkit/woff2'); const w2 = await W.woff2Compress(ttf); expect(F.sniffFont(w2)).toBe('woff2'); expect(w2.length).toBeLessThan(ttf.length);
    expect(F.fontInfo(await W.woff2Decompress(w2)).family).toBe(F.fontInfo(ttf).family);
  }, 30000);
});
