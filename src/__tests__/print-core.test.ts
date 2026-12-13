import { describe, it, expect } from 'vitest';
import * as P from '../lib/toolkit/print-core';

describe('mazes', () => {
  it('perfect maze: every cell reachable, solution starts and ends at the corners', () => {
    const w = 25, h = 18, m = P.makeMaze(w, h, 42), path = P.solveMaze(m);
    expect(path[0]).toEqual([0, 0]); expect(path.at(-1)).toEqual([w - 1, h - 1]);
    // perfect maze ⇒ open passages = cells − 1 (a spanning tree)
    let open = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (x < w - 1 && !m[y][x][1]) open++; if (y < h - 1 && !m[y][x][2]) open++; }
    expect(open).toBe(w * h - 1);
    for (let i = 1; i < path.length; i++) expect(Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1])).toBe(1);
  });
  it('is deterministic for a seed', () => { expect(JSON.stringify(P.makeMaze(10, 10, 7))).toBe(JSON.stringify(P.makeMaze(10, 10, 7))); expect(JSON.stringify(P.makeMaze(10, 10, 7))).not.toBe(JSON.stringify(P.makeMaze(10, 10, 8))); });
});
describe('word search', () => {
  it('places words that can be read back from the grid', () => {
    const words = ['planet', 'star', 'comet', 'moon', 'orbit', 'galaxy', 'rocket', 'nebula'], r = P.wordSearch(words, 12, 'hard', 3);
    expect(r.placed.length + r.skipped.length).toBe(words.length); expect(r.placed.length).toBeGreaterThanOrEqual(7);
    for (const p of r.placed) expect([...p.word].map((_, i) => r.grid[p.y + p.dy * i][p.x + p.dx * i]).join('')).toBe(p.word);
    expect(r.grid.flat().every(ch => /^[A-Z]$/.test(ch))).toBe(true);
  });
  it('easy only goes right or down', () => { for (const p of P.wordSearch(['alpha', 'beta', 'gamma', 'delta'], 10, 'easy', 9).placed) expect([[1, 0], [0, 1]]).toContainEqual([p.dx, p.dy]); });
  it('skips words longer than the grid', () => { expect(P.wordSearch(['abcdefghijk', 'cat'], 8, 'easy', 1).skipped).toEqual(['ABCDEFGHIJK']); });
});
describe('bingo', () => {
  it('75-ball columns use the right ranges with a free centre', () => {
    const [card] = P.bingoCards(1, 5); expect(card[2][2]).toBe('FREE');
    for (let c = 0; c < 5; c++) for (let r = 0; r < 5; r++) { if (r === 2 && c === 2) continue; const n = Number(card[r][c]); expect(n).toBeGreaterThanOrEqual(c * 15 + 1); expect(n).toBeLessThanOrEqual(c * 15 + 15); }
    expect(new Set(card.flat()).size).toBe(25);
  });
  it('word cards use 24 distinct words', () => { const words = Array.from({ length: 30 }, (_, i) => `w${i}`), [card] = P.bingoCards(1, 2, words); expect(new Set(card.flat()).size).toBe(25); expect(card.flat().filter(x => x !== 'FREE').every(x => words.includes(x))).toBe(true); });
});
describe('classroom', () => {
  it('Secret Santa respects self and exclusions', () => {
    const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eli'], ex: [string, string][] = [['Ana', 'Ben'], ['Cat', 'Dev']];
    for (let seed = 1; seed < 30; seed++) { const r = P.secretSanta(names, ex, seed)!; expect(new Set(r.map(x => x[1])).size).toBe(5); for (const [g, rcv] of r) { expect(g).not.toBe(rcv); expect(ex.some(([a, b]) => (a === g && b === rcv) || (b === g && a === rcv))).toBe(false); } }
    expect(P.secretSanta(['A', 'B'], [['A', 'B']], 1)).toBeNull();
  });
  it('teams are balanced', () => { const t = P.makeTeams(Array.from({ length: 11 }, (_, i) => `p${i}`), 3, 4); expect(t.map(x => x.length).sort()).toEqual([3, 4, 4]); expect(P.makeTeams(Array.from({ length: 10 }, (_, i) => `p${i}`), 4, 1, 'size').length).toBe(3); });
  it('bracket seeding', () => { expect(P.bracketSeeds(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]); });
  it('names parse', () => { expect(P.parseNames('a, b\nc;; a')).toEqual(['a', 'b', 'c']); });
});
describe('calendar and pages', () => {
  it('month grid', () => {
    const g = P.monthGrid(2026, 1, 1); // Feb 2026 starts on Sunday
    expect(g[0]).toEqual([0, 0, 0, 0, 0, 0, 1]); expect(g.flat().filter(Boolean).length).toBe(28);
    expect(P.monthGrid(2024, 1, 0).flat().filter(Boolean).length).toBe(29);
    expect(P.isoWeek(2026, 0, 1)).toBe(1); expect(P.isoWeek(2027, 0, 1)).toBe(53);
  });
  it('renders pages to SVG', () => {
    for (const kind of ['square', 'dot', 'iso', 'hex', 'polar', 'lined', 'cornell', 'staff', 'handwriting'] as const) {
      const p = P.paperPage({ paper: 'a4', landscape: false, kind, spacing: 5, major: 5, color: '#999999', margin: 10, trace: 'abc', lines: 2 });
      expect(p.prims.length).toBeGreaterThan(5); const svg = P.pageToSvg(p); expect(svg).toContain('viewBox="0 0 210 297"'); expect(svg).not.toContain('NaN');
      for (const q of p.prims) if (q.t === 'line') { expect(q.x1).toBeGreaterThanOrEqual(-0.01); expect(q.x2).toBeLessThanOrEqual(210.01); }
    }
  });
});

import { getTool, defaultOpts, runTool } from '../lib/toolkit/registry';
describe('print tools end to end', () => {
  const pdfPages = async (b: Blob) => { const u = new Uint8Array(await b.arrayBuffer()); expect(new TextDecoder().decode(u.slice(0, 5))).toBe('%PDF-'); const { PDFDocument } = await import('pdf-lib'); return (await PDFDocument.load(u)).getPageCount(); };
  it('every paper mode makes a PDF', async () => {
    const t = getTool('printable-paper')!;
    for (const mode of ['graph', 'lined', 'hand', 'cal', 'tt']) { const r = await runTool(t, '', { ...defaultOpts(t), mode }); expect(r.files?.[0].name).toMatch(/\.pdf$/); expect(await pdfPages(r.files![0].blob)).toBeGreaterThanOrEqual(1); }
    const year = await runTool(t, '', { ...defaultOpts(t), mode: 'cal', 'cal.layout': 'all', 'cal.year': 2027 }); expect(await pdfPages(year.files![0].blob)).toBe(12);
  }, 30000);
  it('puzzles: maze with answers, word search, number and word bingo', async () => {
    const t = getTool('puzzle-maker')!, o = defaultOpts(t);
    const maze = await runTool(t, '', { ...o, mode: 'maze', 'maze.count': 2, 'maze.seed': 11 }); expect(await pdfPages(maze.files![0].blob)).toBe(4);
    const ws = await runTool(t, 'apple\nbanana\ncherry\ngrape', { ...o, mode: 'ws', 'ws.seed': 3 }); expect(ws.text).toContain('4 words placed'); expect(await pdfPages(ws.files![0].blob)).toBe(2);
    const b = await runTool(t, '', { ...o, mode: 'bingo', 'bingo.count': 6, 'bingo.per': '2' }); expect(await pdfPages(b.files![0].blob)).toBe(4);
    await expect(runTool(t, 'a\nb\nc', { ...o, mode: 'bingo' })).rejects.toThrow(/at least 24/);
  }, 30000);
});
