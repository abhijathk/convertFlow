import { describe, it, expect, vi } from 'vitest';
vi.setConfig({ testTimeout: 60000 });
import { runTool } from '../lib/toolkit/registry';
import { resolveTool } from './legacy-ids';
import { FANCY } from '../lib/toolkit/text-core';
import { mockRows } from '../lib/toolkit/defs/data';
import { countTokens, claudeNewTokenizer, MODEL_PRICING } from '../lib/utilities/tools/cost-calculator';
const run = async (id: string, input: string, opts: Record<string, string | number | boolean> = {}) => { const { def, opts: o } = resolveTool(id, opts); return runTool(def, input, o); };
const stat = (r: { stats?: [string, string][] }, k: string) => Object.fromEntries(r.stats ?? [])[k];

describe('accuracy audit fixes', () => {
  it('compound interest: end-of-month deposits match the annuity formula; start-of-month is one period more', async () => {
    const fv = (due: boolean) => 10000 * 1.005 ** 120 + 200 * ((1.005 ** 120 - 1) / 0.005) * (due ? 1.005 : 1);
    const money = (x: number) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    expect(stat(await run('compound-interest', '', { p: 10000, r: 6, y: 10, n: '12', d: 200, when: 'end' }), 'Final balance')).toBe(money(fv(false)));
    expect(stat(await run('compound-interest', '', { p: 10000, r: 6, y: 10, n: '12', d: 200, when: 'start' }), 'Final balance')).toBe(money(fv(true)));
    expect(stat(await run('compound-interest', '', { p: 1000, r: 12, y: 1, n: '12', d: 0, when: 'end' }), 'Effective annual rate')).toBe('12.683%');
  });
  it('user-agent engines', async () => {
    expect(stat(await run('user-agent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'), 'Engine')).toBe('WebKit 605.1.15');
    expect(stat(await run('user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'), 'Engine')).toBe('Blink (Chromium 126.0.0.0)');
    expect(stat(await run('user-agent', 'Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0'), 'Engine')).toBe('Gecko 127.0');
  });
  it('GET/HEAD requests never get a body', async () => {
    const t = (await run('http-request-code', '{"a":1}', { mode: 'build', 'build.method': 'GET', 'build.to': 'fetch', 'build.url': 'https://x.dev', 'build.headers': '' })).text;
    expect(t).not.toContain('body:'); expect((await run('http-request-code', '{"a":1}', { mode: 'build', 'build.method': 'POST', 'build.to': 'fetch', 'build.url': 'https://x.dev', 'build.headers': '' })).text).toContain('body:');
  });
  it('mock people are consistent', () => { const [h, ...rows] = mockRows(20, 'name, email'); expect(h).toEqual(['name', 'email']); for (const [n, e] of rows) expect(e.startsWith(n.toLowerCase().replace(' ', '.'))).toBe(true); });
  it('text fixes: numbers, upside-down capitals, hashtags with acronyms', async () => {
    expect((await run('text-extractor', 'Call +1 (555) 010-9999, pay 1,250.50 or -7', { mode: 'numbers' })).text.split('\n')).toEqual(['1', '555', '010', '9999', '1,250.50', '-7']);
    expect(FANCY.upsideDown('Hi AB')).toBe('ꓭ∀ ᴉH');
    expect((await run('hashtag-formatter', 'build in public\nAI tools', { style: 'pascal', sep: 'space', unique: true, max: 30 })).text).toBe('#BuildInPublic #AITools');
  });
  it('passphrases use the EFF large list', async () => {
    const r = await run('password-generator', '', { mode: 'passphrase', 'passphrase.words': 6, 'passphrase.sep': '-', 'passphrase.cap': false, 'passphrase.num': false, 'passphrase.n': 3, words: 6, sep: '-', cap: false, num: false, n: 3 });
    expect(stat(r, 'Entropy')).toBe('78 bits'); for (const l of r.text.split('\n')) expect(l.split('-')).toHaveLength(6);
  });
  it('GPT tokenizers give the known counts', async () => {
    const { tokenize } = await import('../lib/multi-tokenizer');
    expect((await tokenize('hello world', 'o200k_base')).count).toBe(2); expect((await tokenize('hello world', 'cl100k_base')).ids).toEqual([15339, 1917]);
    expect((await tokenize('hello world', 'cl100k_base')).tokens).toEqual(['hello', ' world']);
  });
  it('cost calculator counts tokens with real tokenizers', async () => {
    expect(claudeNewTokenizer('Claude Opus 5.5')).toBe(true); expect(claudeNewTokenizer('Claude Opus 4.7')).toBe(true); expect(claudeNewTokenizer('Claude Sonnet 4.6')).toBe(false); expect(claudeNewTokenizer('Claude Haiku 4.5')).toBe(false); expect(claudeNewTokenizer('Claude Fable 5.2')).toBe(true);
    const gpt = MODEL_PRICING.find(m => m.provider === 'OpenAI')!, c = await countTokens(gpt, 'hello world', '');
    expect(c).toEqual({ input: 2, output: 0, method: 'exact (o200k_base)' });
    const old = MODEL_PRICING.find(m => m.name === 'Claude Sonnet 4.6')!, nu = MODEL_PRICING.find(m => m.name === 'Claude Sonnet 5.5')!, txt = 'The quick brown fox jumps over the lazy dog. '.repeat(20);
    const a = await countTokens(old, txt, ''), b = await countTokens(nu, txt, ''); expect(b.input).toBe(Math.round(a.input * 1.3));
  });
});

describe('dataset tools (audit)', () => {
  it('split sizes use largest remainder', async () => {
    const { splitSizes } = await import('../lib/utilities/tools/dataset-splitter');
    expect(splitSizes(9, [80, 10, 10])).toEqual([7, 1, 1]); expect(splitSizes(4, [50, 25, 25])).toEqual([2, 1, 1]); expect(splitSizes(10, [80, 10, 10])).toEqual([8, 1, 1]); expect(splitSizes(3, [100, 0, 0])).toEqual([3, 0, 0]);
  });
  it('identical examples across splits are reported as leakage', async () => {
    const m = (await import('../lib/utilities/tools/dataset-splitter')).default;
    const rows = Array.from({ length: 10 }, (_, i) => JSON.stringify({ q: i < 6 ? 'What is 2+2?' : `Question ${i}` })).join('\n');
    const r = await m.run({ input: rows, options: { trainPct: 60, valPct: 20, testPct: 20, seed: 's' } }) as { data: { leakage: { trainTestPairs: { ngram: string }[] } } };
    expect(r.data.leakage.trainTestPairs.some(p => p.ngram === '(identical example)')).toBe(true);
  });
  it('contamination check finds real benchmark items and ignores generic phrasing', async () => {
    const { readFileSync } = await import('node:fs'); const cc = await import('../lib/utilities/tools/contamination-check');
    cc.setIndex(new Uint8Array(readFileSync('public/data/benchmarks-13gram.bin')));
    const rows = [JSON.stringify({ messages: [{ role: 'user', content: "Janet’s ducks lay 16 eggs per day. She eats three for breakfast every morning and bakes muffins for her friends every day with four." }] }), JSON.stringify({ text: 'How many apples are left if she has five? What causes rain? Which of the following is true?' })];
    const r = await cc.checkRows(rows);
    expect(r.flaggedRows).toBe(1); expect(r.contaminatedRows[0]).toMatchObject({ line: 1, benchmark: 'GSM8K' });
    expect(r.indexRecords).toBeGreaterThan(200000);
  });
  it('token analyzer counts exactly and reports a nearest-rank p95', async () => {
    const m = (await import('../lib/utilities/tools/token-analyzer')).default;
    const r = await m.run({ input: Array.from({ length: 20 }, (_, i) => 'word '.repeat(i + 1).trim()).join('\n') }) as { data: { rows: { tokens: number }[]; summary: { p95: number; max: number }; tokenMethod: string } };
    expect(r.data.rows[0].tokens).toBe(1); expect(r.data.rows[19].tokens).toBe(20); expect(r.data.summary.p95).toBe(19); expect(r.data.tokenMethod).toMatch(/exact/);
  });
});

describe('design previews (audit)', () => {
  it('pattern and noise previews keep their data-URI backgrounds inside the style attribute', async () => {
    for (const [id, mode] of [['pattern-generator', 'svg'], ['noise-generator', 'css'], ['noise-generator', 'svg']] as const) {
      const { ALL_TOOLS, defaultOpts } = await import('../lib/toolkit/registry');
      const def = ALL_TOOLS.find(t => t.id === id && t.category === 'design')!;
      const r = await runTool(def, '', { ...defaultOpts(def), mode }); const html = (r as { html?: string }).html ?? '';
      const styles = [...html.matchAll(/style="([^"]*)"/g)].map(m => m[1]);
      expect(styles.some(s => s.includes('background-image') && s.includes('url(&quot;data:image/svg+xml')), `${id} ${mode}`).toBe(true);
    }
  });
});
