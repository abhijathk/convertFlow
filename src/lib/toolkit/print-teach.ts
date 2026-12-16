// Teacher tools: quiz papers with shuffled versions, bubble answer sheets, a response scorer with item analysis,
// class statistics and grade curves, and weighted rubrics.
import { ToolError } from './define';
import { pageSize, rng, shuffle, type Page, type Prim } from './print-core';
import { wrap } from './print-text';
import type { TableSpec } from './print-forms';

// ── Quiz ──
export type Q = { kind: 'mc'; q: string; options: string[]; answer: number } | { kind: 'tf'; q: string; answer: boolean } | { kind: 'sa'; q: string; answer: string };
export function parseQuiz(text: string): Q[] {
  const out = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l, i) => {
    const m = /^(MC|TF|SA)\s*:\s*(.*)$/i.exec(l), body = m ? m[2] : l, f = body.split('|').map((x) => x.trim()), kind = m ? m[1].toUpperCase() : f.length >= 3 ? 'MC' : f.length === 2 && /^(true|false|t|f)$/i.test(f[1]) ? 'TF' : 'SA';
    if (!f[0]) throw new ToolError(`Line ${i + 1}: the question is empty.`);
    if (kind === 'MC') { if (f.length < 3) throw new ToolError(`Line ${i + 1}: a multiple-choice question needs the question, the correct answer and at least one wrong answer, separated by |.`); if (f.length > 6) throw new ToolError(`Line ${i + 1}: use at most 5 choices.`); return { kind: 'mc' as const, q: f[0], options: f.slice(1), answer: 0 }; }
    if (kind === 'TF') { if (!/^(true|false|t|f)$/i.test(f[1] ?? '')) throw new ToolError(`Line ${i + 1}: a true/false question ends with | true or | false.`); return { kind: 'tf' as const, q: f[0], answer: /^t/i.test(f[1]) }; }
    return { kind: 'sa' as const, q: f[0], answer: f.slice(1).join(' | ') };
  });
  if (!out.length) throw new ToolError('Add at least one question.');
  return out;
}
export function makeVersion(qs: Q[], seed: number, shuffleQuestions: boolean, shuffleOptions: boolean): Q[] {
  const r = rng(seed || 1), order = shuffleQuestions ? shuffle(qs.map((_, i) => i), r) : qs.map((_, i) => i);
  return order.map((i) => { const q = qs[i]; if (q.kind !== 'mc' || !shuffleOptions) return q; const idx = shuffle(q.options.map((_, k) => k), r); return { ...q, options: idx.map((k) => q.options[k]), answer: idx.indexOf(q.answer) }; });
}
export interface QuizOpts { paper: string; title: string; color: string; versions: number; seed: number; shuffleQ: boolean; shuffleOpts: boolean; key: boolean; points: number; size: number }
export function quizPages(qs: Q[], o: QuizOpts): { pages: Page[]; versions: Q[][] } {
  if (!(o.versions >= 1 && o.versions <= 6)) throw new ToolError('Make 1–6 versions.');
  const [W, H] = pageSize(o.paper, false), mx = 18, pages: Page[] = [], versions = Array.from({ length: o.versions }, (_, v) => (v === 0 && !o.shuffleQ && !o.shuffleOpts ? qs : makeVersion(qs, o.seed + v * 101, o.shuffleQ || v > 0, o.shuffleOpts || v > 0)));
  const total = qs.length * o.points;
  versions.forEach((vq, v) => {
    const label = o.versions > 1 ? ` (Version ${'ABCDEF'[v]})` : '';
    let pr: Prim[] = [], y = 0; const open = (first: boolean) => { pr = []; pages.push({ w: W, h: H, prims: pr }); pr.push({ t: 'text', x: mx, y: 15, s: `${o.title}${label}`, size: 8, bold: true, c: o.color }, { t: 'line', x1: mx, y1: 19, x2: W - mx, y2: 19, w: 0.5, c: o.color }); y = 28; if (first) { pr.push({ t: 'text', x: mx, y: 27, s: `Name: ______________________________   Date: ____________   Score: ____ / ${total}`, size: 4 }); y = 39; } };
    open(true);
    vq.forEach((q, i) => {
      const body = wrap(`${i + 1}. ${q.q}${o.points !== 1 ? `  [${o.points}]` : ''}`, o.size, W - 2 * mx), optLines = q.kind === 'mc' ? q.options.map((t, k) => wrap(`${'ABCDE'[k]})  ${t}`, o.size, W - 2 * mx - 10)) : [], need = (body.length + optLines.reduce((a, l) => a + l.length, 0)) * o.size * 1.45 + (q.kind === 'sa' ? 20 : q.kind === 'tf' ? 8 : 3);
      if (y + need > H - 14) open(false);
      body.forEach((l, k) => { pr.push({ t: 'text', x: mx, y, s: l, size: o.size, bold: k === 0 && false }); y += o.size * 1.45; });
      if (q.kind === 'mc') optLines.forEach((ls) => ls.forEach((l, k) => { pr.push({ t: 'text', x: mx + 8 + (k ? 6 : 0), y, s: l, size: o.size }); y += o.size * 1.45; }));
      else if (q.kind === 'tf') { pr.push({ t: 'text', x: mx + 8, y, s: 'True        False', size: o.size }, { t: 'circle', cx: mx + 5, cy: y - 1.3, r: 1.8, stroke: '#000', sw: 0.3 }, { t: 'circle', cx: mx + 5 + 8 + o.size * 3.2, cy: y - 1.3, r: 1.8, stroke: '#000', sw: 0.3 }); y += 8; }
      else { for (let k = 0; k < 2; k++) { pr.push({ t: 'line', x1: mx + 6, y1: y + 6 + k * 8, x2: W - mx, y2: y + 6 + k * 8, w: 0.25, c: '#777' }); } y += 20; }
      y += 3;
    });
    if (o.key) {
      const lines = vq.map((q, i) => `${i + 1}.  ${q.kind === 'mc' ? 'ABCDE'[q.answer] + ')  ' + q.options[q.answer] : q.kind === 'tf' ? (q.answer ? 'True' : 'False') : q.answer || '(open answer)'}`);
      let ky = 0; let kp: Prim[] = []; const kopen = () => { kp = [{ t: 'text', x: mx, y: 15, s: `${o.title}${label}: answer key`, size: 8, bold: true, c: o.color }, { t: 'line', x1: mx, y1: 19, x2: W - mx, y2: 19, w: 0.5, c: o.color }]; pages.push({ w: W, h: H, prims: kp }); ky = 28; };
      kopen(); lines.forEach((l) => { const ws = wrap(l, 4.4, W - 2 * mx); if (ky + ws.length * 6 > H - 12) kopen(); ws.forEach((w, k) => { kp.push({ t: 'text', x: mx + (k ? 6 : 0), y: ky, s: w, size: 4.4 }); ky += 5.6; }); ky += 1; });
    }
  });
  return { pages, versions };
}

// ── Bubble sheet ──
export function bubblePages(o: { paper: string; questions: number; choices: number; title: string; color: string; idDigits: number }): Page {
  if (!(o.questions >= 5 && o.questions <= 100)) throw new ToolError('Use 5–100 questions.');
  if (!(o.choices >= 2 && o.choices <= 5)) throw new ToolError('Use 2–5 choices.');
  const [W, H] = pageSize(o.paper, false), pr: Prim[] = [], mx = 14, r = 2.6, pitch = 6.4;
  pr.push({ t: 'text', x: mx, y: 15, s: o.title, size: 8, bold: true, c: o.color }, { t: 'line', x1: mx, y1: 19, x2: W - mx, y2: 19, w: 0.5, c: o.color }, { t: 'text', x: mx, y: 28, s: 'Name: ______________________________   Class: ____________   Date: ____________', size: 4 });
  let top = 36;
  if (o.idDigits > 0) { pr.push({ t: 'text', x: mx, y: top, s: 'Student ID: fill in one bubble in each column', size: 3.6, bold: true }); for (let d = 0; d < o.idDigits; d++) { const x = mx + 4 + d * 9; pr.push({ t: 'rect', x: x - 3.5, y: top + 2, w: 7, h: 7, stroke: '#000', sw: 0.3 }); for (let n = 0; n < 10; n++) pr.push({ t: 'circle', cx: x, cy: top + 15 + n * 5.6, r: 2, stroke: '#000', sw: 0.25 }, { t: 'text', x, y: top + 15.9 + n * 5.6, s: String(n), size: 2.3, anchor: 'middle', c: '#666' }); } top += 15 + 10 * 5.6 + 4; }
  const perCol = Math.min(25, Math.floor((H - top - 14) / pitch)), cols = Math.ceil(o.questions / perCol), cw = (W - 2 * mx) / Math.max(cols, 1);
  for (let q = 0; q < o.questions; q++) { const c = Math.floor(q / perCol), row = q % perCol, y = top + row * pitch, x = mx + c * cw; pr.push({ t: 'text', x: x + 7, y: y + 1, s: String(q + 1), size: 3.4, anchor: 'end', bold: true }); for (let k = 0; k < o.choices; k++) pr.push({ t: 'circle', cx: x + 12 + k * 8, cy: y, r, stroke: '#000', sw: 0.3 }, { t: 'text', x: x + 12 + k * 8, y: y + 1, s: 'ABCDE'[k], size: 2.8, anchor: 'middle', c: '#777' }); }
  return { w: W, h: H, prims: pr };
}

// ── Scoring and item analysis ──
export interface Student { name: string; answers: string }
export function parseResponses(text: string): { key: string; students: Student[] } {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 3) throw new ToolError('Enter the answer key on the first line, then one student per line (at least two students).');
  const key = lines[0].replace(/^key\s*[:=]?\s*/i, '').replace(/[\s,]/g, '').toUpperCase();
  if (!/^[A-E]+$/.test(key)) throw new ToolError('The first line is the answer key: letters A–E only, for example ABCDA.');
  const students = lines.slice(1).map((l, i) => { const m = /^(.*?)[:\t,]\s*([A-Za-z\s.\-,]+)$/.exec(l) ?? /^(.+?)\s+([A-Za-z.\-]{2,})$/.exec(l); if (!m) throw new ToolError(`Line ${i + 2}: write “Name: ABCDA”.`); const a = m[2].replace(/[\s,]/g, '').toUpperCase().replace(/[^A-E.\-]/g, ''); if (a.length !== key.length) throw new ToolError(`${m[1] || `Line ${i + 2}`}: ${a.length} answers but the key has ${key.length}.`); return { name: m[1].trim(), answers: a }; });
  return { key, students };
}
export interface ItemStat { q: number; p: number; disc: number; counts: Record<string, number>; flag: string }
export function analyse(key: string, students: Student[]) {
  const n = students.length, k = key.length, scores = students.map((s) => [...s.answers].filter((a, i) => a === key[i]).length), mean = scores.reduce((a, b) => a + b, 0) / n, varp = scores.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const order = scores.map((s, i) => i).sort((a, b) => scores[b] - scores[a]), grp = Math.max(1, Math.round(n * 0.27)), upper = order.slice(0, grp), lower = order.slice(-grp);
  const items: ItemStat[] = Array.from({ length: k }, (_, q) => {
    const correct = students.map((s) => s.answers[q] === key[q]), p = correct.filter(Boolean).length / n, u = upper.filter((i) => correct[i]).length / grp, l = lower.filter((i) => correct[i]).length / grp, counts: Record<string, number> = {};
    students.forEach((s) => { const a = s.answers[q]; counts[a] = (counts[a] ?? 0) + 1; });
    const disc = u - l, flag = p < 0.3 ? 'very hard' : p > 0.9 ? 'very easy' : disc < 0.1 ? 'poor discrimination' : disc < 0 ? 'negative: check the key' : '';
    return { q: q + 1, p, disc, counts, flag: disc < 0 ? 'negative: check the key' : flag };
  });
  const sumPQ = items.reduce((a, it) => a + it.p * (1 - it.p), 0), kr20 = k > 1 && varp > 0 ? (k / (k - 1)) * (1 - sumPQ / varp) : null;
  return { scores, mean, sd: Math.sqrt(varp), kr20, items, k, n };
}

// ── Class statistics and curves ──
export function parseScores(text: string): number[] {
  const v = text.split(/[\s,;]+/).filter(Boolean).map(Number);
  if (v.length < 2 || v.some((x) => !Number.isFinite(x))) throw new ToolError('Enter at least two scores, separated by spaces, commas or new lines.');
  return v;
}
export const quantile = (sorted: number[], p: number) => { const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };
export function classStats(v: number[]) {
  const s = [...v].sort((a, b) => a - b), n = v.length, mean = v.reduce((a, b) => a + b, 0) / n, ss = v.reduce((a, b) => a + (b - mean) ** 2, 0), cnt = new Map<number, number>(); v.forEach((x) => cnt.set(x, (cnt.get(x) ?? 0) + 1));
  const top = Math.max(...cnt.values());
  return { n, mean, median: quantile(s, 0.5), modes: top > 1 ? [...cnt].filter(([, c]) => c === top).map(([x]) => x).sort((a, b) => a - b) : [], sdPop: Math.sqrt(ss / n), sdSample: Math.sqrt(ss / (n - 1)), min: s[0], max: s[n - 1], q1: quantile(s, 0.25), q3: quantile(s, 0.75) };
}
export type CurveMethod = 'add' | 'toMean' | 'toTop' | 'sqrt' | 'zscore' | 'rescale';
export function curve(v: number[], method: CurveMethod, a: number, b: number, cap: number): number[] {
  const st = classStats(v), out = v.map((x) => {
    switch (method) {
      case 'add': return x + a;
      case 'toMean': return x + (a - st.mean);
      case 'toTop': if (!(st.max > 0)) throw new ToolError('The top score must be above zero.'); return (x * a) / st.max;
      case 'sqrt': return 10 * Math.sqrt(Math.max(0, x));
      case 'zscore': if (!(st.sdPop > 0)) throw new ToolError('All scores are the same, so there is no spread to rescale.'); return a + ((x - st.mean) / st.sdPop) * b;
      case 'rescale': if (st.max === st.min) throw new ToolError('All scores are the same.'); return a + ((x - st.min) / (st.max - st.min)) * (b - a);
    }
  });
  return cap > 0 ? out.map((x) => Math.min(cap, x)) : out;
}
export const DEFAULT_SCALE: [string, number][] = [['A', 90], ['B', 80], ['C', 70], ['D', 60], ['F', 0]];
export const letter = (x: number, scale = DEFAULT_SCALE) => (scale.find(([, t]) => x + 1e-9 >= t) ?? scale[scale.length - 1])[0];
export function parseScale(text: string): [string, number][] {
  const s = text.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^([A-Za-z][+-]?)\s*[:=]?\s*(\d+(?:\.\d+)?)$/.exec(x); if (!m) throw new ToolError(`“${x}” is not a grade boundary. Use A:90, B:80 …`); return [m[1], +m[2]] as [string, number]; }).sort((a, b) => b[1] - a[1]);
  if (s.length < 2) throw new ToolError('Give at least two grade boundaries.');
  return s;
}
export function histogram(v: number[], width: number): [number, number, number][] {
  if (!(width > 0)) throw new ToolError('Bin width must be above zero.');
  const lo = Math.floor(Math.min(...v) / width) * width, n = Math.floor((Math.max(...v) - lo) / width + 1e-9) + 1, counts = Array<number>(n).fill(0);
  v.forEach((x) => { counts[Math.min(n - 1, Math.floor((x - lo) / width + 1e-9))]++; });
  return counts.map((c, i) => [+(lo + i * width).toFixed(10), +(lo + (i + 1) * width).toFixed(10), c]);
}

// ── Rubric ──
export interface Rubric { levels: string[]; rows: { criterion: string; weight: number; cells: string[] }[] }
export function parseRubric(text: string, levels: string[]): Rubric {
  if (levels.length < 2 || levels.length > 6) throw new ToolError('Use 2–6 performance levels.');
  const rows = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => { const f = l.split('|').map((x) => x.trim()), w = f[1] === undefined || f[1] === '' ? 1 : Number(f[1]); if (!f[0] || !Number.isFinite(w) || w <= 0) throw new ToolError(`Line ${i + 1}: use “criterion | weight | description of each level…”, with a weight above zero.`); return { criterion: f[0], weight: w, cells: levels.map((_, k) => f[2 + k] ?? '') }; });
  if (!rows.length) throw new ToolError('Add at least one criterion.');
  return { levels, rows };
}
export function rubricSpec(r: Rubric, title: string): TableSpec {
  const top = r.levels.length;
  return { title: title || 'Scoring rubric', subtitle: 'Student: ________________   Task: ________________   Total: ____ / ' + r.rows.reduce((a, x) => a + x.weight * top, 0), head: ['Criterion (weight)', ...r.levels.map((l, i) => `${l} (${top - i})`), 'Score'], rows: r.rows.map((x) => [`${x.criterion} ×${x.weight}`, ...x.cells, '']), widths: [2.4, ...r.levels.map(() => 3), 1], rowH: 26, firstColFill: true };
}
export function rubricScore(r: Rubric, picks: number[]): { points: number; max: number; percent: number } {
  if (picks.length !== r.rows.length) throw new ToolError(`Enter one level per criterion (${r.rows.length}).`);
  const top = r.levels.length; let pts = 0, max = 0;
  picks.forEach((p, i) => { if (!Number.isInteger(p) || p < 1 || p > top) throw new ToolError(`Level for criterion ${i + 1} must be 1 to ${top} (${top} is best).`); pts += p * r.rows[i].weight; max += top * r.rows[i].weight; });
  return { points: pts, max, percent: (pts / max) * 100 };
}
