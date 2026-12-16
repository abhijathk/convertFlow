import { describe, expect, it } from 'vitest';
import { crossword, crosswordPages, cryptogram, cryptogramPages, fillBlank, fillBlankPages, matching, matchingPages, missingLetters, parseEntries, scramble, spellingPage, type Crossword } from '../lib/toolkit/print-words';
import { worksheetPages } from '../lib/toolkit/print-worksheets';

const WORDS = 'planet: A world that orbits a star\nstar: A glowing ball of gas\ncomet: An icy body with a tail\nmoon: Orbits a planet\norbit: The path around a star\ngalaxy: Billions of stars together\nrocket: Launches into space\nnebula: A cloud of gas and dust\ngravity: Pulls things together\nasteroid: A rocky space object';
/** Every maximal run of two or more letters must be exactly one placed word, and every placed word must be such a run. */
function check(cw: Crossword) {
  const runs: string[] = [];
  for (let y = 0; y < cw.h; y++) { let s = '', x0 = 0; for (let x = 0; x <= cw.w; x++) { const ch = x < cw.w ? cw.grid[y][x] : ''; if (ch) { if (!s) x0 = x; s += ch; } else { if (s.length > 1) runs.push(`${s}@${x0},${y},across`); s = ''; } } }
  for (let x = 0; x < cw.w; x++) { let s = '', y0 = 0; for (let y = 0; y <= cw.h; y++) { const ch = y < cw.h ? cw.grid[y][x] : ''; if (ch) { if (!s) y0 = y; s += ch; } else { if (s.length > 1) runs.push(`${s}@${x},${y0},down`); s = ''; } } }
  expect(runs.sort()).toEqual(cw.placed.map((p) => `${p.word}@${p.x},${p.y},${p.dir}`).sort());
}
describe('crossword', () => {
  it('builds a valid, connected puzzle', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const cw = crossword(parseEntries(WORDS, true), seed);
      check(cw);
      expect(cw.placed.length + cw.skipped.length).toBe(10);
      expect(cw.placed.length).toBeGreaterThanOrEqual(8);
      // every word is in the grid at its recorded place
      cw.placed.forEach((p) => { for (let i = 0; i < p.word.length; i++) expect(cw.grid[p.y + (p.dir === 'down' ? i : 0)][p.x + (p.dir === 'across' ? i : 0)]).toBe(p.word[i]); });
      // connected: flood fill from the first word reaches every letter
      const seen = new Set<string>(), stack: [number, number][] = [[cw.placed[0].x, cw.placed[0].y]];
      while (stack.length) { const [x, y] = stack.pop()!; if (seen.has(`${x},${y}`) || !cw.grid[y]?.[x]) continue; seen.add(`${x},${y}`); stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
      expect(seen.size).toBe(cw.grid.flat().filter(Boolean).length);
      const nums = cw.placed.map((p) => p.num); expect(Math.min(...nums)).toBe(1);
    }
  });
  it('is repeatable, numbers by reading order and handles bad input', () => {
    const a = crossword(parseEntries(WORDS, true), 3), b = crossword(parseEntries(WORDS, true), 3);
    expect(a.grid).toEqual(b.grid);
    const starts = [...a.numbers.entries()].map(([k, n]) => [...k.split(',').map(Number), n]).sort((p, q) => p[2] - q[2]);
    starts.forEach((s, i) => { if (i) expect(s[1] * 1000 + s[0]).toBeGreaterThan(starts[i - 1][1] * 1000 + starts[i - 1][0]); });
    expect(() => crossword(parseEntries('cat\nc4t'), 1)).toThrow(/cannot go in a crossword/);
    expect(() => crossword(parseEntries('cat'), 1)).toThrow(/at least two words/);
    expect(() => crossword(parseEntries('cat\nCat'), 1)).toThrow(/only appear once/);
    expect(() => parseEntries('cat', true)).toThrow(/add a clue/);
    expect(() => parseEntries(' ')).toThrow(/at least one word/);
    expect(crossword(parseEntries('ice cream: a dessert\ncone: holds it\nscoop'), 1).placed.some((p) => p.word === 'ICECREAM')).toBe(true);
    const lone = crossword(parseEntries('abc\nxyz'), 1);
    expect(lone.skipped).toHaveLength(1);
  });
  it('prints puzzle, clues and answer key', () => {
    const cw = crossword(parseEntries(WORDS, true), 2), pages = crosswordPages(cw, { paper: 'a4', title: 'Space', color: '#2563eb', key: true });
    expect(pages.length).toBeGreaterThanOrEqual(2);
    const clueLines = pages.slice(0, -1).flatMap((p) => p.prims.filter((x) => x.t === 'text' && /^\d+\. /.test(x.s)));
    expect(clueLines.length).toBe(cw.placed.length);
    const key = pages[pages.length - 1].prims.filter((x) => x.t === 'text' && /^[A-Z]$/.test(x.s));
    expect(key).toHaveLength(cw.grid.flat().filter(Boolean).length);
    expect(pages[0].prims.filter((x) => x.t === 'text' && /^[A-Z]$/.test(x.s))).toHaveLength(0);
  });
});
describe('scramble, missing letters, cryptogram', () => {
  it('scrambles with the same letters, never leaving the word unchanged', () => {
    const p = scramble(parseEntries(WORDS), 4, 'length');
    p.forEach((pr, i) => { const s = (pr.tokens[0] as { s: string }).s.replace(/\s+→$/, ''), w = parseEntries(WORDS)[i].word.toUpperCase(); expect([...s].sort().join('')).toBe([...w].sort().join('')); expect(s).not.toBe(w); });
    expect((p[0].tokens[2] as { s: string }).s).toContain('6 letters');
    expect((scramble(parseEntries(WORDS), 4, 'clue')[0].tokens[2] as { s: string }).s).toContain('orbits a star');
    expect(scramble(parseEntries(WORDS), 4, 'none')).toEqual(scramble(parseEntries(WORDS), 4, 'none'));
    expect(() => scramble(parseEntries('at'), 1, 'none')).toThrow(/too short/);
  });
  it('hides the chosen letters', () => {
    const v = missingLetters(parseEntries('elephant\nrhythm'), 'vowels', 1);
    expect((v[0].tokens[0] as { s: string }).s).toBe('_ l _ p h _ n t');
    expect((v[1].tokens[0] as { s: string }).s.includes('_')).toBe(true);
    expect((missingLetters(parseEntries('planet'), 'consonants', 1)[0].tokens[0] as { s: string }).s).toBe('p _ a _ e _');
    const r = missingLetters(parseEntries('mountain'), 'random', 2)[0];
    expect((r.tokens[0] as { s: string }).s.startsWith('m')).toBe(true);
    expect(r.answer).toBe('mountain');
  });
  it('cryptogram is a one-to-one cipher with no letter standing for itself', () => {
    const c = cryptogram('The quick brown fox jumps over the lazy dog.', 5);
    expect(c.plain).toBe('THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG.');
    Object.entries(c.map).forEach(([p, q]) => expect(p).not.toBe(q));
    expect(new Set(Object.values(c.map)).size).toBe(Object.keys(c.map).length);
    const inv = Object.fromEntries(Object.entries(c.map).map(([p, q]) => [q, p]));
    expect([...c.cipher].map((ch) => inv[ch] ?? ch).join('')).toBe(c.plain);
    expect(cryptogram('The quick brown fox jumps over the lazy dog.', 5)).toEqual(c);
    expect(() => cryptogram('aaa bbb', 1)).toThrow(/6 different letters/);
    const pages = cryptogramPages(c, { paper: 'a4', title: 'Puzzle', color: '#000', hints: 3, seed: 1, author: 'Anon' });
    expect(pages).toHaveLength(2);
    const filled = (p: typeof pages[0]) => p.prims.filter((x) => x.t === 'text' && x.size === 5 && /^[A-Z]$/.test(x.s) && x.c).length;
    expect(filled(pages[1])).toBe(c.plain.replace(/[^A-Z]/g, '').length);
    expect(filled(pages[0])).toBeGreaterThan(0);
    expect(filled(pages[0])).toBeLessThan(c.plain.replace(/[^A-Z]/g, '').length);
  });
});
describe('spelling, matching and fill in the blank', () => {
  it('spelling pages list every word', () => {
    const pages = spellingPage(Array.from({ length: 30 }, (_, i) => `word${i}`), { paper: 'a4', title: 'Spelling', color: '#000', trace: true });
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.flatMap((p) => p.prims.filter((x) => x.t === 'text' && x.bold && /^word/.test(x.s)))).toHaveLength(30);
    expect(() => spellingPage([], { paper: 'a4', title: 'x', color: '#000', trace: true })).toThrow(/Enter the spelling/);
  });
  it('matching key points each term at its definition', () => {
    const es = parseEntries('cat: purrs\ndog: barks\ncow: moos\nhen: clucks');
    const m = matching(es, 3);
    m.left.forEach((_, i) => expect(m.right[m.key[i]]).toBe(es[i].clue));
    expect([...m.right].sort()).toEqual(es.map((e) => e.clue).sort());
    const pages = matchingPages(m, { paper: 'a4', title: 'Match', color: '#000', key: true });
    expect(pages).toHaveLength(2);
    expect(pages[1].prims.filter((x) => x.t === 'text' && x.c === '#b91c1c').map((x) => (x as { s: string }).s)).toEqual(m.key.map((k) => 'ABCDEFGHIJKLMNO'[k]));
    expect(() => matching(parseEntries('cat\ndog\ncow'), 1)).toThrow(/needs a word and a match/);
    expect(() => matching(es.slice(0, 2), 1)).toThrow(/3–15/);
  });
  it('fill in the blank removes one word per sentence and gives a word bank', () => {
    const t = 'Photosynthesis happens in the chloroplast. Plants absorb carbon dioxide. Oxygen is released into the atmosphere.';
    const f = fillBlank(t, 1, 2);
    expect(f.answers).toEqual(['Photosynthesis', 'absorb', 'atmosphere'].map((x, i) => f.answers[i]));
    expect(f.sentences.filter((s) => s.includes('__________'))).toHaveLength(3);
    expect([...f.bank].sort()).toEqual([...f.answers].sort());
    f.sentences.forEach((s, i) => expect(s.replace('__________', f.answers[i])).toBe(t.match(/[^.!?]+[.!?]*/g)!.map((x) => x.trim())[i]));
    expect(fillBlank(t, 2, 1).answers).toHaveLength(2);
    expect(fillBlankPages(f, { paper: 'a4', title: 'Cloze', color: '#000', size: 5 })).toHaveLength(2);
    expect(() => fillBlank('', 1, 1)).toThrow(/Paste some text/);
    expect(() => fillBlank('It is. So it is.', 1, 1)).toThrow(/No suitable words/);
  });
  it('word problems share the worksheet layout', () => {
    const pages = worksheetPages(scramble(parseEntries(WORDS), 1, 'none'), { paper: 'a4', landscape: false, title: 'Scramble', cols: 2, size: 5.5, color: '#000', key: true });
    expect(pages).toHaveLength(2);
  });
});
