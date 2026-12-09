import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { buildTar, parseTar, gzip, gunzip, isGzip } from '../lib/toolkit/tar-core';

const u = (s: string) => new TextEncoder().encode(s);
describe('tar', () => {
  const entries = [{ name: 'a.txt', data: u('hello') }, { name: 'dir/b.bin', data: new Uint8Array(1500).map((_, i) => i % 251) }, { name: 'empty', data: new Uint8Array(0) }, { name: 'ünï/文件.txt', data: u('unicode') }, { name: 'x'.repeat(120) + '/' + 'y'.repeat(90) + '/deep-file-with-a-long-name.txt', data: u('long') }];
  it('round-trips names, sizes and bytes', () => {
    const { items, skipped } = parseTar(buildTar(entries)); expect(skipped).toBe(0); expect(items.map(i => i.name)).toEqual(entries.map(e => e.name)); items.forEach((it, k) => expect([...it.data]).toEqual([...entries[k].data]));
  });
  it('is readable by the system tar command', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tar-')), f = join(dir, 't.tar'); writeFileSync(f, buildTar(entries));
    const list = execFileSync('tar', ['-tf', f]).toString().trim().split('\n'); expect(list).toContain('a.txt'); expect(list).toContain('dir/b.bin'); expect(list.some(n => n.endsWith('deep-file-with-a-long-name.txt'))).toBe(true);
    execFileSync('tar', ['-xf', f, '-C', dir, 'a.txt']); expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('hello');
  });
  it('reads archives made by the system tar (incl. gzip)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tar-')); writeFileSync(join(dir, 'one.txt'), 'first'); writeFileSync(join(dir, 'two.txt'), 'second'); execFileSync('tar', ['-czf', join(dir, 's.tgz'), '-C', dir, 'one.txt', 'two.txt'], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
    const raw = new Uint8Array(readFileSync(join(dir, 's.tgz'))); expect(isGzip(raw)).toBe(true); const { items } = parseTar(await gunzip(raw)); expect(items.map(i => i.name).sort()).toEqual(['one.txt', 'two.txt']); expect(new TextDecoder().decode(items.find(i => i.name === 'two.txt')!.data)).toBe('second');
  });
  it('gzip round trip and corruption errors', async () => { const d = u('abc'.repeat(1000)); const z = await gzip(d); expect(z.length).toBeLessThan(200); expect([...(await gunzip(z))]).toEqual([...d]); expect(() => parseTar(new Uint8Array(512).fill(7))).toThrow(/valid TAR/); const t = buildTar([entries[1]]); expect(() => parseTar(t.subarray(0, 700))).toThrow(/truncated/); });
});
