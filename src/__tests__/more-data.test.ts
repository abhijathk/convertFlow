import { describe, expect, it } from 'vitest';
import { analyseAppLog, analyseWebLog, bootstrap, csvRows, detectFixed, diceDistribution, fixedToRows, joinTables, messageShape, monteCarloPi, parseSpec, parseWebLine, rng, rowsToFixed, sampleRows } from '../lib/toolkit/more-data';

const opts = { leftKey: 'id', rightKey: '', type: 'inner' as const, ignoreCase: true, trim: true, take: [], suffix: '_2' };
const L = csvRows('id,name\n1,Ann\n2,Bob\n3,Cy\n4,Di', ',');
const R = csvRows('id,city,name\n2,Paris,B.\n3,Rome,C.\n3,Milan,C.\n9,Oslo,Z', ',');

describe('CSV join', () => {
  it('inner join keeps matches and repeats for many matches', () => {
    const r = joinTables(L, R, opts);
    expect(r.rows[0]).toEqual(['id', 'name', 'city', 'name_2']);
    expect(r.rows.slice(1)).toEqual([['2', 'Bob', 'Paris', 'B.'], ['3', 'Cy', 'Rome', 'C.'], ['3', 'Cy', 'Milan', 'C.']]);
    expect(r).toMatchObject({ matched: 2, leftOnly: 2, rightOnly: 1 });
  });
  it('left, right, full and anti joins', () => {
    expect(joinTables(L, R, { ...opts, type: 'left' }).rows).toHaveLength(1 + 5);
    expect(joinTables(L, R, { ...opts, type: 'left' }).rows[1]).toEqual(['1', 'Ann', '', '']);
    const right = joinTables(L, R, { ...opts, type: 'right' }).rows;
    expect(right).toHaveLength(1 + 4);
    expect(right[right.length - 1]).toEqual(['9', '', 'Oslo', 'Z']);
    expect(joinTables(L, R, { ...opts, type: 'full' }).rows).toHaveLength(1 + 3 + 2 + 1);
    expect(joinTables(L, R, { ...opts, type: 'anti' }).rows.slice(1)).toEqual([['1', 'Ann', '', ''], ['4', 'Di', '', '']].map((r) => r.slice(0, 4)));
  });
  it('lookup takes chosen columns and only the first match', () => {
    const r = joinTables(L, R, { ...opts, type: 'left', take: ['city'] });
    expect(r.rows[0]).toEqual(['id', 'name', 'city']);
    expect(r.rows.slice(1)).toEqual([['1', 'Ann', ''], ['2', 'Bob', 'Paris'], ['3', 'Cy', 'Rome'], ['4', 'Di', '']]);
  });
  it('matches ignoring case and spaces on request, by name or number, and explains problems', () => {
    const a = csvRows('Key,v\n A ,1', ','), b = csvRows('key,w\na,2', ',');
    expect(joinTables(a, b, { ...opts, leftKey: 'KEY' }).rows[1]).toEqual([' A ', '1', '2']);
    expect(joinTables(a, b, { ...opts, leftKey: 'KEY', ignoreCase: false, trim: false }).matched).toBe(0);
    expect(joinTables(a, b, { ...opts, leftKey: '1' }).matched).toBe(1);
    expect(() => joinTables(a, b, { ...opts, leftKey: 'nope' })).toThrow(/no column “nope”.*Key, v/);
    expect(() => joinTables(a, b, { ...opts, leftKey: 'Key,v', rightKey: 'key' })).toThrow(/same number of key columns/);
    expect(() => csvRows('  ', ',')).toThrow(/header row/);
  });
  it('joins on several columns', () => {
    const a = csvRows('a,b,x\n1,u,p\n1,v,q', ','), b = csvRows('a,b,y\n1,v,Z', ',');
    expect(joinTables(a, b, { ...opts, leftKey: 'a,b' }).rows.slice(1)).toEqual([['1', 'v', 'q', 'Z']]);
  });
});

describe('fixed-width files', () => {
  const text = 'ID   NAME        AMOUNT\n1    Alice          9.50\n22   Bob Marley   120.00\n333  Cy             0.25';
  it('detects columns from the blank gaps', () => {
    expect(detectFixed(text.split('\n'))).toEqual([[0, 5], [5, 17], [17, 24]]);
    expect(fixedToRows(text, '', true)).toEqual([['ID', 'NAME', 'AMOUNT'], ['1', 'Alice', '9.50'], ['22', 'Bob Marley', '120.00'], ['333', 'Cy', '0.25']]);
  });
  it('reads a column specification by positions or widths', () => {
    expect(parseSpec('id:1-5, name:6-17')).toEqual([{ name: 'id', start: 0, end: 5 }, { name: 'name', start: 5, end: 17 }]);
    expect(parseSpec('id:5, name:12, amt:7')).toEqual([{ name: 'id', start: 0, end: 5 }, { name: 'name', start: 5, end: 17 }, { name: 'amt', start: 17, end: 24 }]);
    expect(fixedToRows(text, 'id:1-5, name:6-17, amount:18-24', true)[2]).toEqual(['22', 'Bob Marley', '120.00']);
    expect(() => parseSpec('id=1-5')).toThrow(/Cannot read/);
    expect(() => parseSpec('id:5-2')).toThrow(/not be before/);
    expect(() => parseSpec('')).toThrow(/Describe the columns/);
  });
  it('writes fixed-width text, right-aligning numbers', () => {
    expect(rowsToFixed([['id', 'name', 'amt'], ['1', 'Al', '9.5'], ['22', 'Bob', '120']], 2, true)).toBe('id  name  amt\n 1  Al    9.5\n22  Bob   120');
  });
});

describe('web log analysis', () => {
  const lines = [
    '203.0.113.5 - - [10/Oct/2023:13:55:36 +0000] "GET /index.html?x=1 HTTP/1.1" 200 2326 "https://ref.example/" "Mozilla/5.0"',
    '203.0.113.5 - - [10/Oct/2023:13:56:00 +0000] "GET /about HTTP/1.1" 404 120 "-" "Mozilla/5.0"',
    '198.51.100.7 - - [10/Oct/2023:14:01:10 -0500] "POST /api/login HTTP/1.1" 500 - "-" "curl/8.0"',
    'garbage line',
  ];
  it('parses one line, converting the time zone to UTC', () => {
    expect(parseWebLine(lines[0])).toMatchObject({ ip: '203.0.113.5', method: 'GET', path: '/index.html?x=1', status: 200, bytes: 2326, ref: 'https://ref.example/', agent: 'Mozilla/5.0' });
    expect(parseWebLine(lines[2])!.time!.toISOString()).toBe('2023-10-10T19:01:10.000Z');
    expect(parseWebLine(lines[2])!.bytes).toBe(0);
    expect(parseWebLine('nope')).toBeNull();
  });
  it('summarises requests, errors and robots', () => {
    const r = analyseWebLog(lines.join('\n'), { stripQuery: true, top: 5 });
    expect(r.parsed).toBe(3);
    expect(r.skipped).toBe(1);
    expect(r.text).toContain('Requests: 3   Unique visitors (IPs): 2   Data sent: 2.4 KB');
    expect(r.text).toContain('Robots / scripts (by user agent): 1 (33.3%)');
    expect(r.text).toMatch(/200 \(ok\)/);
    expect(r.text).toMatch(/404 \/about/);
    expect(r.text).toContain('/index.html');
    expect(r.text).not.toContain('/index.html?x=1');
    expect(() => analyseWebLog('hello\nworld', { stripQuery: true, top: 5 })).toThrow(/Apache or Nginx/);
  });
});
describe('application log analysis', () => {
  it('counts levels and groups repeated messages', () => {
    const log = ['2026-03-01 10:00:01 INFO Started', '2026-03-01 10:00:02 ERROR Timeout after 30 s on host 10.0.0.5', '2026-03-01 10:05:02 ERROR Timeout after 45 s on host 10.0.0.9', '2026-03-01 11:00:00 WARNING Disk at 91%', 'plain line'].join('\n');
    const r = analyseAppLog(log, 5);
    expect(r.lines).toBe(5);
    expect(r.text).toContain('With a log level: 4');
    expect(r.text).toMatch(/\s2\s+ERROR/);
    expect(r.text).toMatch(/\s2\s+Timeout after <n> s on host <ip>/);
    expect(r.text).toContain('2026-03-01 10:00');
    expect(messageShape('user 42 id 3f2a1b4c-1111-2222-3333-444455556666 at 0xff')).toBe('user <n> id <id> at <hex>');
  });
});

describe('simulation and resampling', () => {
  it('the generator is repeatable and uniform-ish', () => {
    const a = rng(42), b = rng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    const r = rng(1);
    const xs = Array.from({ length: 20000 }, () => r());
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    expect(xs.reduce((s, x) => s + x, 0) / xs.length).toBeCloseTo(0.5, 1);
  });
  it('bootstraps a confidence interval around the estimate', () => {
    const data = [12, 15, 14, 10, 18, 20, 11, 16, 13, 17];
    const r = bootstrap(data, 'mean', 4000, 0.95, 7);
    expect(r.estimate).toBeCloseTo(14.6, 10);
    expect(r.low).toBeLessThan(14.6);
    expect(r.high).toBeGreaterThan(14.6);
    expect(r.low).toBeGreaterThan(12);
    expect(r.high).toBeLessThan(17);
    expect(bootstrap(data, 'mean', 4000, 0.95, 7)).toEqual(r);
    expect(bootstrap(data, 'median', 500, 0.9, 1).estimate).toBe(14.5);
    expect(() => bootstrap([1], 'mean', 10, 0.95, 1)).toThrow(/at least 2/);
  });
  it('estimates pi', () => {
    const r = monteCarloPi(400000, 3);
    expect(r.estimate).toBeGreaterThan(3.12);
    expect(r.estimate).toBeLessThan(3.16);
    expect(monteCarloPi(1000, 3)).toEqual(monteCarloPi(1000, 3));
  });
  it('dice totals follow the exact distribution', () => {
    const d = diceDistribution(2, 6, 60000, 5);
    expect(d.find((x) => x.total === 7)!.exact).toBeCloseTo(6 / 36, 12);
    expect(d.reduce((s, x) => s + x.exact, 0)).toBeCloseTo(1, 12);
    expect(d.find((x) => x.total === 7)!.share).toBeCloseTo(6 / 36, 1);
    expect(d).toHaveLength(11);
  });
  it('samples without or with replacement, repeatably', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    const s = sampleRows(items, 3, 9, false);
    expect(new Set(s).size).toBe(3);
    expect(sampleRows(items, 3, 9, false)).toEqual(s);
    expect(sampleRows(items, 12, 9, true)).toHaveLength(12);
    expect(() => sampleRows(items, 6, 9, false)).toThrow(/only 5/);
    expect(() => sampleRows([], 1, 1, false)).toThrow(/Paste the list/);
  });
});
