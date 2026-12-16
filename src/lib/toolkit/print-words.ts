// Word worksheets: crossword, scramble, cryptogram, missing letters, spelling practice, matching and fill-in-the-blank.
import { ToolError } from './define';
import { pageSize, rng, shuffle, type Page, type Prim } from './print-core';
import { fitLine, textWidth, wrap } from './print-text';
import type { Prob } from './print-worksheets';

export interface Entry { word: string; clue: string }
export function parseEntries(text: string, needClue = false): Entry[] {
  const out = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const k = l.search(/\s*[:|\t]\s*/), word = (k > 0 ? l.slice(0, k) : l).trim(), clue = k > 0 ? l.slice(k).replace(/^\s*[:|\t]\s*/, '').trim() : '';
    if (needClue && !clue) throw new ToolError(`Line ${i + 1}: add a clue after the word, like “planet: A world that orbits a star”.`);
    return { word, clue };
  });
  if (!out.length) throw new ToolError('Enter at least one word, one per line.');
  return out;
}
const letters = (w: string) => w.toUpperCase().replace(/[\s'’-]/g, '');

// ── Crossword ──
export interface Placed { word: string; clue: string; x: number; y: number; dir: 'across' | 'down'; num: number }
export interface Crossword { grid: string[][]; placed: Placed[]; skipped: string[]; w: number; h: number; numbers: Map<string, number> }
export function crossword(entries: Entry[], seed: number): Crossword {
  const es = entries.map((e) => ({ ...e, word: letters(e.word) }));
  for (const e of es) { if (!/^[A-Z]{2,}$/.test(e.word)) throw new ToolError(`“${e.word || '(empty)'}” cannot go in a crossword: use words of two or more letters, A–Z only.`); }
  if (es.length < 2) throw new ToolError('A crossword needs at least two words.');
  if (new Set(es.map((e) => e.word)).size !== es.length) throw new ToolError('Each word can only appear once.');
  const r = rng(seed || 1), order = shuffle(es, r).sort((a, b) => b.word.length - a.word.length);
  const cell = new Map<string, string>(), dirs = new Map<string, Set<string>>(), K = (x: number, y: number) => `${x},${y}`;
  const placed: Placed[] = [];
  const fits = (w: string, x: number, y: number, dir: 'across' | 'down'): number => {
    const dx = dir === 'across' ? 1 : 0, dy = 1 - dx; let cross = 0;
    if (cell.has(K(x - dx, y - dy)) || cell.has(K(x + dx * w.length, y + dy * w.length))) return -1;
    for (let i = 0; i < w.length; i++) {
      const px = x + dx * i, py = y + dy * i, ex = cell.get(K(px, py));
      if (ex !== undefined) { if (ex !== w[i] || dirs.get(K(px, py))!.has(dir)) return -1; cross++; }
      else if (cell.has(K(px + dy, py + dx)) || cell.has(K(px - dy, py - dx))) return -1;
    }
    return cross;
  };
  const put = (e: Entry, x: number, y: number, dir: 'across' | 'down') => { const dx = dir === 'across' ? 1 : 0, dy = 1 - dx; for (let i = 0; i < e.word.length; i++) { const k = K(x + dx * i, y + dy * i); cell.set(k, e.word[i]); (dirs.get(k) ?? dirs.set(k, new Set()).get(k)!).add(dir); } placed.push({ word: e.word, clue: e.clue, x, y, dir, num: 0 }); };
  const bbox = () => { const xs = [...cell.keys()].map((k) => +k.split(',')[0]), ys = [...cell.keys()].map((k) => +k.split(',')[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  put(order[0], 0, 0, 'across');
  let rest = order.slice(1), progress = true;
  while (rest.length && progress) {
    progress = false; const next: typeof rest = [];
    for (const e of rest) {
      let best: { x: number; y: number; dir: 'across' | 'down'; score: number } | null = null;
      for (const p of placed) for (let i = 0; i < p.word.length; i++) for (let j = 0; j < e.word.length; j++) {
        if (p.word[i] !== e.word[j]) continue;
        const dir = p.dir === 'across' ? 'down' : 'across', x = p.dir === 'across' ? p.x + i : p.x - j, y = p.dir === 'across' ? p.y - j : p.y + i, c = fits(e.word, x, y, dir);
        if (c < 1) continue;
        const [a, b, cx, cy] = bbox(), nx = Math.min(a, x), ny = Math.min(b, y), mx = Math.max(cx, x + (dir === 'across' ? e.word.length - 1 : 0)), my = Math.max(cy, y + (dir === 'down' ? e.word.length - 1 : 0)), area = (mx - nx + 1) * (my - ny + 1), score = c * 100 - area - Math.abs(mx - nx - (my - ny)) * 2 + r();
        if (!best || score > best.score) best = { x, y, dir, score };
      }
      if (best) { put(e, best.x, best.y, best.dir); progress = true; } else next.push(e);
    }
    rest = next;
  }
  const [x0, y0, x1, y1] = bbox(), w = x1 - x0 + 1, h = y1 - y0 + 1, grid = Array.from({ length: h }, () => Array<string>(w).fill(''));
  for (const [k, v] of cell) { const [x, y] = k.split(',').map(Number); grid[y - y0][x - x0] = v; }
  placed.forEach((p) => { p.x -= x0; p.y -= y0; });
  const numbers = new Map<string, number>(); let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const starts = placed.some((p) => p.x === x && p.y === y); if (starts) numbers.set(`${x},${y}`, ++n); }
  placed.forEach((p) => (p.num = numbers.get(`${p.x},${p.y}`)!));
  return { grid, placed, skipped: rest.map((e) => e.word), w, h, numbers };
}
export function crosswordPages(cw: Crossword, o: { paper: string; title: string; color: string; key: boolean }): Page[] {
  const [W, H] = pageSize(o.paper, false), mx = 14, build = (key: boolean) => {
    const pr: Prim[] = [{ t: 'text', x: mx, y: 15, s: key ? `${o.title}: answers` : o.title, size: 8, bold: true, c: o.color }, { t: 'line', x1: mx, y1: 19, x2: W - mx, y2: 19, w: 0.5, c: o.color }];
    const s = Math.min(11, (W - 2 * mx) / cw.w, (H * 0.5) / cw.h), gx = (W - cw.w * s) / 2, gy = 26;
    for (let y = 0; y < cw.h; y++) for (let x = 0; x < cw.w; x++) { const ch = cw.grid[y][x]; if (!ch) continue; pr.push({ t: 'rect', x: gx + x * s, y: gy + y * s, w: s, h: s, stroke: '#000', sw: 0.35, fill: '#fff' }); const n = cw.numbers.get(`${x},${y}`); if (n) pr.push({ t: 'text', x: gx + x * s + 0.5, y: gy + y * s + s * 0.3, s: String(n), size: s * 0.3 }); if (key) pr.push({ t: 'text', x: gx + x * s + s / 2, y: gy + y * s + s * 0.78, s: ch, size: s * 0.6, anchor: 'middle', bold: true }); }
    return { pr, bottom: gy + cw.h * s + 10 };
  };
  const clues = (dir: 'across' | 'down') => cw.placed.filter((p) => p.dir === dir).sort((a, b) => a.num - b.num);
  const pages: Page[] = []; const first = build(false); let pr = first.pr, y = first.bottom, page: Page = { w: W, h: H, prims: pr }; pages.push(page);
  const colW = (W - 2 * mx - 8) / 2, size = 3.7, lh = size * 1.3;
  for (const dir of ['across', 'down'] as const) {
    const list = clues(dir);
    // the two lists sit side by side on the first page
    const x = mx + (dir === 'across' ? 0 : colW + 8); let yy = y; page.prims.push({ t: 'text', x, y: yy, s: dir === 'across' ? 'Across' : 'Down', size: 5, bold: true, c: o.color }); yy += 6;
    for (const p of list) { const lines = wrap(`${p.num}. ${p.clue || '(no clue)'} (${p.word.length})`, size, colW); if (yy + lines.length * lh > H - 10) { page = { w: W, h: H, prims: [] }; pages.push(page); yy = 20; } lines.forEach((l, i) => page.prims.push({ t: 'text', x: x + (i ? 4 : 0), y: yy + i * lh, s: l, size })); yy += lines.length * lh + 1; }
  }
  if (o.key) pages.push({ w: W, h: H, prims: build(true).pr });
  return pages;
}

// ── Scramble, missing letters, cryptogram ──
export function scramble(entries: Entry[], seed: number, hint: 'none' | 'length' | 'clue'): Prob[] {
  const r = rng(seed || 1);
  return entries.map((e) => { const w = letters(e.word); if (w.length < 3) throw new ToolError(`“${e.word}” is too short to scramble (3 letters or more).`); let s = w; for (let t = 0; t < 50 && (s === w || new Set(w).size === 1); t++) { s = shuffle([...w], r).join(''); if (new Set(w).size === 1) break; } const h = hint === 'length' ? `  (${w.length} letters)` : hint === 'clue' && e.clue ? `  (${e.clue})` : ''; return { tokens: [{ k: 't', s: `${s}  →` }, { k: 'blank', w: 36 }, { k: 't', s: h }], answer: w.toLowerCase() === e.word.toLowerCase() ? e.word : e.word }; });
}
export function missingLetters(entries: Entry[], mode: 'vowels' | 'consonants' | 'random', seed: number): Prob[] {
  const r = rng(seed || 1);
  return entries.map((e) => { const w = e.word; let n = 0; const s = [...w].map((ch, i) => { const v = /[aeiou]/i.test(ch), l = /[a-z]/i.test(ch); const hide = l && (mode === 'vowels' ? v : mode === 'consonants' ? !v && i > 0 : r() < 0.4 && i > 0); if (hide) n++; return hide ? '_' : ch; }).join(' '); if (!n && /[a-z]/i.test(w)) { const k = [...w].findIndex((c, i) => i > 0 && /[a-z]/i.test(c)); if (k > 0) return { tokens: [{ k: 't', s: [...w].map((c, i) => (i === k ? '_' : c)).join(' ') }], answer: w }; } return { tokens: [{ k: 't', s }], answer: w }; });
}
export interface Crypto { cipher: string; plain: string; map: Record<string, string> }
export function cryptogram(text: string, seed: number): Crypto {
  const plain = text.replace(/\s+/g, ' ').trim().toUpperCase(), used = [...new Set([...plain].filter((c) => /[A-Z]/.test(c)))];
  if (used.length < 6) throw new ToolError('Use a sentence with at least 6 different letters.');
  const r = rng(seed || 1), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  let tgt: string[] = []; for (let t = 0; t < 1000; t++) { tgt = shuffle(A, r).slice(0, used.length); if (used.every((c, i) => c !== tgt[i])) break; }
  if (used.some((c, i) => c === tgt[i])) throw new ToolError('Could not make a cipher; try another seed.');
  const map = Object.fromEntries(used.map((c, i) => [c, tgt[i]]));
  return { plain, cipher: [...plain].map((c) => map[c] ?? c).join(''), map };
}
export function cryptogramPages(c: Crypto, o: { paper: string; title: string; color: string; hints: number; seed: number; author: string }): Page[] {
  const [W, H] = pageSize(o.paper, false), mx = 14, cell = 7, words = c.cipher.split(' '), plainWords = c.plain.split(' '), build = (key: boolean) => {
    const pr: Prim[] = [{ t: 'text', x: mx, y: 15, s: key ? `${o.title}: solution` : o.title, size: 8, bold: true, c: o.color }, { t: 'line', x1: mx, y1: 19, x2: W - mx, y2: 19, w: 0.5, c: o.color }];
    const inv: Record<string, string> = Object.fromEntries(Object.entries(c.map).map(([p, q]) => [q, p])), shown = new Set(shuffle(Object.keys(c.map), rng(o.seed + 7)).slice(0, o.hints));
    let x = mx, y = 36; const per = Math.floor((W - 2 * mx) / cell);
    words.forEach((w, wi) => { const wl = w.length * cell + cell * 0.7; if (x + wl > W - mx && x > mx) { x = mx; y += 22; } [...w].forEach((ch, i) => { const cx = x + i * cell; if (/[A-Z]/.test(ch)) { pr.push({ t: 'text', x: cx + cell / 2, y: y + 5, s: ch, size: 5.2, anchor: 'middle', bold: true }, { t: 'line', x1: cx + 0.6, y1: y + 14, x2: cx + cell - 0.6, y2: y + 14, w: 0.3, c: '#000' }); const p = inv[ch]; if (key || shown.has(p)) pr.push({ t: 'text', x: cx + cell / 2, y: y + 12, s: plainWords[wi][i], size: 5, anchor: 'middle', c: key ? '#b91c1c' : '#2563eb' }); } else pr.push({ t: 'text', x: cx + cell / 2, y: y + 12, s: ch, size: 5.2, anchor: 'middle' }); }); x += wl; });
    void per; if (o.author) pr.push({ t: 'text', x: W - mx, y: y + 30, s: `— ${o.author}`, size: 4.5, anchor: 'end', c: '#444' });
    return pr;
  };
  return [{ w: W, h: H, prims: build(false) }, { w: W, h: H, prims: build(true) }];
}

// ── Spelling, matching, fill in the blank ──
export function spellingPage(words: string[], o: { paper: string; title: string; color: string; trace: boolean }): Page[] {
  const [W, H] = pageSize(o.paper, false), mx = 14, rowH = 17, per = Math.floor((H - 40) / rowH), pages: Page[] = [];
  if (!words.length) throw new ToolError('Enter the spelling words.');
  for (let s = 0; s < words.length; s += per) {
    const pr: Prim[] = [{ t: 'text', x: mx, y: 15, s: o.title, size: 8, bold: true, c: o.color }, { t: 'text', x: mx, y: 24, s: 'Name: ______________________   Date: ____________', size: 4 }, { t: 'line', x1: mx, y1: 27, x2: W - mx, y2: 27, w: 0.5, c: o.color }, ...['Word', 'Trace', 'Write it', 'Write it again'].map((h, i) => ({ t: 'text' as const, x: [mx, mx + 38, mx + 80, mx + 132][i], y: 33, s: h, size: 3.4, bold: true, c: '#555' }))];
    words.slice(s, s + per).forEach((w, i) => { const y = 42 + i * rowH; pr.push({ t: 'text', x: mx, y, s: w, size: fitLine(w, 34, 7, 3.5, true), bold: true }); if (o.trace) pr.push({ t: 'text', x: mx + 38, y, s: w, size: fitLine(w, 38, 7, 3.5), c: '#c7c7c7' }); for (const bx of [mx + 80, mx + 132]) pr.push({ t: 'line', x1: bx, y1: y + 1, x2: bx + 48, y2: y + 1, w: 0.3, c: '#000' }, { t: 'line', x1: bx, y1: y - 4, x2: bx + 48, y2: y - 4, w: 0.15, c: '#9ca3af', dash: [1, 1] }, { t: 'line', x1: bx, y1: y - 8.5, x2: bx + 48, y2: y - 8.5, w: 0.15, c: '#9ca3af' }); });
    pages.push({ w: W, h: H, prims: pr });
  }
  return pages;
}
export function matching(entries: Entry[], seed: number): { left: string[]; right: string[]; key: number[] } {
  if (entries.some((e) => !e.clue)) throw new ToolError('Each line needs a word and a match, like “cat: a small pet that purrs”.');
  if (entries.length < 3 || entries.length > 15) throw new ToolError('Use 3–15 pairs.');
  const order = shuffle(entries.map((_, i) => i), rng(seed || 1)), key = entries.map((_, i) => order.indexOf(i));
  return { left: entries.map((e) => e.word), right: order.map((i) => entries[i].clue), key };
}
export function matchingPages(m: ReturnType<typeof matching>, o: { paper: string; title: string; color: string; key: boolean }): Page[] {
  const [W, H] = pageSize(o.paper, false), mx = 14, build = (key: boolean) => {
    const pr: Prim[] = [{ t: 'text', x: mx, y: 15, s: key ? `${o.title}: answers` : o.title, size: 8, bold: true, c: o.color }, { t: 'text', x: mx, y: 24, s: 'Draw a line to match each pair, or write the letter.', size: 4, c: '#444' }, { t: 'line', x1: mx, y1: 27, x2: W - mx, y2: 27, w: 0.5, c: o.color }];
    const n = m.left.length, rowH = Math.min(22, (H - 45) / n), lw = 62, rx = W - mx - 100;
    m.left.forEach((l, i) => { const y = 38 + i * rowH; pr.push({ t: 'text', x: mx, y, s: `${i + 1}. ${l}`, size: 5 }, { t: 'text', x: mx + lw + 6, y, s: '____', size: 4, c: '#888' }); });
    m.right.forEach((r, i) => { const lines = wrap(r, 4, 92), y = 38 + i * rowH; pr.push({ t: 'text', x: rx - 7, y, s: 'ABCDEFGHIJKLMNO'[i], size: 5, bold: true }); lines.slice(0, 2).forEach((ln, k) => pr.push({ t: 'text', x: rx, y: y + k * 4.6 - (lines.length > 1 ? 2 : 0), s: ln, size: 4 })); });
    if (key) m.left.forEach((_, i) => pr.push({ t: 'text', x: mx + lw + 6, y: 38 + i * Math.min(22, (H - 45) / m.left.length) - 0.5, s: 'ABCDEFGHIJKLMNO'[m.key[i]], size: 5, bold: true, c: '#b91c1c' }));
    return pr;
  };
  return [{ w: W, h: H, prims: build(false) }, ...(o.key ? [{ w: W, h: H, prims: build(true) }] : [])];
}
const STOP = new Set('the a an and or of to in on at is are was were be been it its this that for with as by from which who have has had not but they their there than then'.split(' '));
export function fillBlank(text: string, every: number, seed: number): { sentences: string[]; bank: string[]; answers: string[] } {
  const ss = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
  if (!ss.length) throw new ToolError('Paste some text to turn into a worksheet.');
  const answers: string[] = [], out = ss.map((s, i) => { if (i % every) return s; const ws = s.split(' '), cand = ws.map((w, k) => [w.replace(/[^\p{L}\p{N}'-]/gu, ''), k] as [string, number]).filter(([w, k]) => w.length >= 4 && !STOP.has(w.toLowerCase()) && !(k === 0 && false)); if (!cand.length) return s; const [w, k] = cand.reduce((a, b) => (b[0].length > a[0].length ? b : a)); answers.push(w); ws[k] = ws[k].replace(w, '__________'); return ws.join(' '); });
  if (!answers.length) throw new ToolError('No suitable words to blank out. Use a longer text.');
  return { sentences: out, bank: shuffle(answers, rng(seed || 1)), answers };
}
export function fillBlankPages(f: ReturnType<typeof fillBlank>, o: { paper: string; title: string; color: string; size: number }): Page[] {
  const [W, H] = pageSize(o.paper, false), mx = 16, pages: Page[] = [], lh = o.size * 1.9; let pr: Prim[] = [], y = 0;
  const open = (first: boolean) => { pr = []; pages.push({ w: W, h: H, prims: pr }); pr.push({ t: 'text', x: mx, y: 15, s: first ? o.title : `${o.title} (continued)`, size: 8, bold: true, c: o.color }, { t: 'line', x1: mx, y1: 19, x2: W - mx, y2: 19, w: 0.5, c: o.color }); y = 28; if (first) { pr.push({ t: 'text', x: mx, y: 26, s: 'Name: ______________________   Date: ____________', size: 4 }); y = 38; const bw = wrap(`Word bank:  ${f.bank.join('   •   ')}`, o.size * 0.9, W - 2 * mx - 6); pr.push({ t: 'rect', x: mx - 2, y: y - 5, w: W - 2 * mx + 4, h: bw.length * o.size * 1.3 + 4, stroke: o.color, sw: 0.4 }); bw.forEach((l, i) => pr.push({ t: 'text', x: mx + 1, y: y + i * o.size * 1.3, s: l, size: o.size * 0.9, bold: i === 0 })); y += bw.length * o.size * 1.3 + 9; } };
  open(true);
  const text = f.sentences.join(' '), lines = wrap(text, o.size, W - 2 * mx);
  for (const l of lines) { if (y > H - 15) open(false); pr.push({ t: 'text', x: mx, y, s: l, size: o.size }); y += lh; }
  pages.push({ w: W, h: H, prims: [{ t: 'text', x: mx, y: 15, s: `${o.title}: answers`, size: 8, bold: true, c: o.color }, ...f.answers.map((a, i) => ({ t: 'text' as const, x: mx, y: 28 + i * 7, s: `${i + 1}. ${a}`, size: 4.5 }))] });
  return pages;
}
void textWidth;
