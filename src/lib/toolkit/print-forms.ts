// Forms, charts and maths printables: attendance and grade sheets, reward and habit charts, planners, rubrics, graphic
// organisers, hundreds and times-table charts, number lines, clock faces, coordinate planes, fraction strips and ten frames.
import { ToolError } from './define';
import { pageSize, rng, type Page, type Prim } from './print-core';
import { ellipsize, fitLine, fitText, textWidth } from './print-text';

const txt = (x: number, y: number, s: string, size: number, o: Partial<Extract<Prim, { t: 'text' }>> = {}): Prim => ({ t: 'text', x, y, s, size, ...o });
const line = (x1: number, y1: number, x2: number, y2: number, w = 0.3, c = '#000', dash?: number[]): Prim => ({ t: 'line', x1, y1, x2, y2, w, c, dash });
const rect = (x: number, y: number, w: number, h: number, o: { stroke?: string; fill?: string; sw?: number } = {}): Prim => ({ t: 'rect', x, y, w, h, ...o });
const circle = (cx: number, cy: number, r: number, o: { stroke?: string; fill?: string; sw?: number } = {}): Prim => ({ t: 'circle', cx, cy, r, ...o });
const titleBar = (W: number, title: string, sub: string | undefined, color: string, pr: Prim[]) => { pr.push(txt(12, 16, title, 8, { bold: true, c: color })); if (sub) pr.push(txt(12, 22.5, sub, 3.8, { c: '#555' })); pr.push(line(12, 25, W - 12, 25, 0.5, color)); return 31; };

// ── Generic table ──
export interface TableSpec { title: string; subtitle?: string; head: string[]; rows: number | string[][]; widths?: number[]; rowH?: number; checkbox?: boolean; firstColFill?: boolean }
export function tablePages(t: TableSpec, o: { paper: string; landscape: boolean; color: string }): Page[] {
  const [W, H] = pageSize(o.paper, o.landscape), pages: Page[] = [], mx = 12, n = t.head.length;
  if (!n) throw new ToolError('A table needs at least one column.');
  const rel = t.widths ?? Array(n).fill(1), sum = rel.reduce((a, b) => a + b, 0), cw = rel.map((r) => ((W - 2 * mx) * r) / sum), rh = t.rowH ?? 9, hh = Math.max(8, rh * 0.9);
  const rows = typeof t.rows === 'number' ? Array.from({ length: t.rows }, () => Array(n).fill('')) : t.rows;
  let pg: Page | null = null, y = 0;
  const open = () => { pg = { w: W, h: H, prims: [] }; pages.push(pg); y = titleBar(W, t.title, t.subtitle, o.color, pg.prims); let x = mx; pg.prims.push(rect(mx, y, W - 2 * mx, hh, { fill: o.color })); t.head.forEach((h, i) => { pg!.prims.push(txt(x + cw[i] / 2, y + hh / 2 + 1.3, ellipsize(h, cw[i] - 2, 3.4, true), 3.4, { anchor: 'middle', bold: true, c: '#fff' })); x += cw[i]; }); y += hh; };
  if (!rows.length) throw new ToolError('Add at least one row.');
  rows.forEach((r) => {
    if (!pg || y + rh > H - 12) open();
    let x = mx;
    r.forEach((c, i) => { pg!.prims.push(rect(x, y, cw[i], rh, { stroke: '#888', sw: 0.2, fill: i === 0 && t.firstColFill ? '#f3f4f6' : undefined })); if (t.checkbox && i === 0 && !c) pg!.prims.push(rect(x + cw[i] / 2 - 2, y + rh / 2 - 2, 4, 4, { stroke: '#444', sw: 0.3 })); else if (c) { const sz = Math.min(3.6, rh * 0.42); pg!.prims.push(txt(x + 1.5, y + rh / 2 + sz * 0.35, ellipsize(c, cw[i] - 3, sz), sz)); } x += cw[i]; });
    y += rh;
  });
  return pages;
}
const DAYS5 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], DAYS7 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (names: string[], n: number) => (names.length ? names : Array(n).fill(''));
export type FormKind = 'attendance' | 'gradebook' | 'chores' | 'habits' | 'todo' | 'meals' | 'reading' | 'homework' | 'signin' | 'budget' | 'rubric' | 'schedule' | 'weekly';
export function formSpec(kind: FormKind, names: string[], p: { weeks?: number; cols?: number; title?: string } = {}): TableSpec {
  const n = (k: number) => Math.max(names.length, k);
  switch (kind) {
    case 'attendance': { const weeks = p.weeks ?? 4; if (!(weeks >= 1 && weeks <= 8)) throw new ToolError('Use 1–8 weeks.'); const rows = pad(names, 28).map((nm) => [nm, ...Array(weeks * 5).fill('')]); return { title: p.title || 'Attendance register', subtitle: 'Mark P present, A absent, L late, E excused', head: ['Name', ...Array.from({ length: weeks }, (_, w) => DAYS5.map((d) => (w === 0 ? d : `${d}`))).flat()], rows, widths: [4, ...Array(weeks * 5).fill(1)], rowH: 7.5, firstColFill: true }; }
    case 'gradebook': { const k = p.cols ?? 10; if (!(k >= 1 && k <= 20)) throw new ToolError('Use 1–20 assignment columns.'); return { title: p.title || 'Gradebook', subtitle: 'Class: ________   Term: ________', head: ['Name', ...Array.from({ length: k }, (_, i) => `#${i + 1}`), 'Total', 'Avg'], rows: pad(names, 28).map((nm) => [nm, ...Array(k + 2).fill('')]), widths: [4, ...Array(k).fill(1), 1.3, 1.3], rowH: 7.5, firstColFill: true }; }
    case 'chores': return { title: p.title || 'Chore chart', subtitle: 'Tick when done', head: ['Chore', ...DAYS7], rows: pad(names, 8).map((c) => [c, ...Array(7).fill('')]), widths: [4, ...Array(7).fill(1)], rowH: 12, firstColFill: true };
    case 'habits': { const rows = pad(names, 10).map((h) => [h, ...Array(31).fill('')]); return { title: p.title || 'Habit tracker', subtitle: 'Month: ________', head: ['Habit', ...Array.from({ length: 31 }, (_, i) => String(i + 1))], rows, widths: [5, ...Array(31).fill(1)], rowH: 9, firstColFill: true }; }
    case 'todo': return { title: p.title || 'To-do list', head: ['Done', 'Task', 'Due', 'Priority'], rows: Array.from({ length: n(22) }, (_, i) => ['', names[i] ?? '', '', '']), widths: [1, 8, 2, 2], rowH: 9, checkbox: true };
    case 'meals': return { title: p.title || 'Weekly meal planner', head: ['Day', 'Breakfast', 'Lunch', 'Dinner', 'Snacks'], rows: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => [d, '', '', '', '']), widths: [1.4, 2, 2, 2, 2], rowH: 24, firstColFill: true };
    case 'reading': return { title: p.title || 'Reading log', subtitle: 'Name: ________________', head: ['Date', 'Book / pages', 'Minutes', 'Notes', 'Initials'], rows: 22, widths: [1.2, 4, 1.2, 4, 1.2], rowH: 10 };
    case 'homework': return { title: p.title || 'Homework planner', subtitle: 'Week of: ________', head: ['Subject', ...DAYS5], rows: pad(names, 7).map((s) => [s, ...Array(5).fill('')]), widths: [2, ...Array(5).fill(2)], rowH: 22, firstColFill: true };
    case 'signin': return { title: p.title || 'Sign-in sheet', subtitle: 'Event: ______________   Date: __________', head: ['Name', 'Organisation', 'Time in', 'Time out', 'Signature'], rows: Array.from({ length: n(24) }, (_, i) => [names[i] ?? '', '', '', '', '']), widths: [3, 3, 1.3, 1.3, 3], rowH: 9.5 };
    case 'budget': return { title: p.title || 'Budget planner', subtitle: 'Month: ________', head: ['Category', 'Planned', 'Actual', 'Difference'], rows: pad(names, 18).map((c) => [c, '', '', '']), widths: [4, 2, 2, 2], rowH: 9.5, firstColFill: true };
    case 'rubric': return { title: p.title || 'Scoring rubric', subtitle: 'Student: ________________   Task: ________________', head: ['Criteria', 'Excellent (4)', 'Good (3)', 'Fair (2)', 'Needs work (1)', 'Score'], rows: pad(names, 5).map((c) => [c, '', '', '', '', '']), widths: [2.2, 3, 3, 3, 3, 1], rowH: 28, firstColFill: true };
    case 'schedule': return { title: p.title || 'Daily schedule', subtitle: 'Date: ________', head: ['Time', 'Plan', 'Notes'], rows: Array.from({ length: 17 }, (_, i) => [`${String(6 + i).padStart(2, '0')}:00`, '', '']), widths: [1, 5, 3], rowH: 12.5, firstColFill: true };
    case 'weekly': return { title: p.title || 'Weekly planner', subtitle: 'Week of: ________', head: ['Day', 'Plan', 'Notes'], rows: DAYS7.map((d) => [d, '', '']), widths: [1, 5, 3], rowH: 28, firstColFill: true };
  }
}

// ── Drawn forms ──
export function rewardChart(o: { paper: string; name: string; goal: string; stars: number; color: string }): Page {
  const [W, H] = pageSize(o.paper, false), pr: Prim[] = [], cols = 5, rows = Math.ceil(o.stars / cols);
  if (!(o.stars >= 5 && o.stars <= 50)) throw new ToolError('Use 5–50 stars.');
  const top = titleBar(W, 'Reward chart', undefined, o.color, pr), size = Math.min(26, (W - 40) / cols, (H - top - 70) / rows);
  pr.push(txt(12, top + 6, `Name: ${o.name || '____________________'}`, 5), txt(12, top + 15, `Goal: ${o.goal || '________________________________'}`, 5));
  const x0 = (W - cols * size) / 2, y0 = top + 28;
  for (let i = 0; i < o.stars; i++) { const cx = x0 + (i % cols) * size + size / 2, cy = y0 + Math.floor(i / cols) * size + size / 2; pr.push(circle(cx, cy, size * 0.4, { stroke: o.color, sw: 0.6 }), txt(cx, cy + 1.2, String(i + 1), 4, { anchor: 'middle', c: '#999' })); }
  pr.push(txt(W / 2, y0 + rows * size + 14, 'When every circle has a sticker: ________________________', 5, { anchor: 'middle' }));
  return { w: W, h: H, prims: pr };
}
export function vennPage(o: { paper: string; sets: 2 | 3; labels: string[]; color: string }): Page {
  const [W, H] = pageSize(o.paper, true), pr: Prim[] = [], top = titleBar(W, 'Venn diagram', undefined, o.color, pr), R = Math.min((H - top - 20) / (o.sets === 3 ? 3 : 2.1), 55), cy = top + (H - top) / 2 - 5, cx = W / 2;
  const centres: [number, number][] = o.sets === 2 ? [[cx - R * 0.55, cy], [cx + R * 0.55, cy]] : [[cx - R * 0.55, cy - R * 0.4], [cx + R * 0.55, cy - R * 0.4], [cx, cy + R * 0.55]];
  centres.forEach(([x, y], i) => { pr.push(circle(x, y, R, { stroke: o.color, sw: 0.7 })); const ang = o.sets === 2 ? (i ? 0 : Math.PI) : [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI / 2][i]; pr.push(txt(x + Math.cos(ang) * (R + 4), y + Math.sin(ang) * (R + 4) + (Math.sin(ang) > 0.5 ? 4 : 0), o.labels[i] || `Set ${i + 1}`, 4.5, { anchor: Math.cos(ang) < -0.3 ? 'end' : Math.cos(ang) > 0.3 ? 'start' : 'middle', bold: true })); });
  return { w: W, h: H, prims: pr };
}
export function mindMapPage(o: { paper: string; centre: string; branches: number; color: string }): Page {
  const [W, H] = pageSize(o.paper, true), pr: Prim[] = [], cx = W / 2, cy = H / 2 + 4, n = o.branches;
  if (!(n >= 3 && n <= 10)) throw new ToolError('Use 3–10 branches.');
  titleBar(W, 'Mind map', undefined, o.color, pr);
  for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n - Math.PI / 2, bx = cx + Math.cos(a) * 80, by = cy + Math.sin(a) * 58; pr.push(line(cx, cy, bx, by, 0.6, o.color), { t: 'rect', x: bx - 22, y: by - 8, w: 44, h: 16, stroke: o.color, sw: 0.5 }); for (const s of [-1, 1]) pr.push(line(bx + Math.cos(a) * 22, by + Math.sin(a) * 8, bx + Math.cos(a) * 40 + s * 4, by + Math.sin(a) * 28 + s * 8, 0.3, '#888')); }
  const ts = fitLine(o.centre || 'Topic', 38, 6, 3, true);
  pr.push(circle(cx, cy, 23, { stroke: o.color, sw: 1, fill: '#fff' }), txt(cx, cy + ts * 0.35, o.centre || 'Topic', ts, { anchor: 'middle', bold: true }));
  return { w: W, h: H, prims: pr };
}
export function storyboardPage(o: { paper: string; panels: number; color: string }): Page {
  const [W, H] = pageSize(o.paper, true), pr: Prim[] = [], top = titleBar(W, 'Storyboard', undefined, o.color, pr), cols = o.panels <= 4 ? 2 : o.panels <= 6 ? 3 : 4, rows = Math.ceil(o.panels / cols);
  if (!(o.panels >= 2 && o.panels <= 12)) throw new ToolError('Use 2–12 panels.');
  const gw = (W - 24 - (cols - 1) * 6) / cols, gh = (H - top - 10 - (rows - 1) * 6) / rows, ph = gh * 0.72;
  for (let i = 0; i < o.panels; i++) { const x = 12 + (i % cols) * (gw + 6), y = top + Math.floor(i / cols) * (gh + 6); pr.push(rect(x, y, gw, ph, { stroke: '#000', sw: 0.5 }), txt(x + 2, y + 5, String(i + 1), 4, { bold: true }), ...[0, 1, 2].map((k) => line(x, y + ph + 5 + k * ((gh - ph - 6) / 2.4), x + gw, y + ph + 5 + k * ((gh - ph - 6) / 2.4), 0.2, '#888'))); }
  return { w: W, h: H, prims: pr };
}
export function organiserPage(o: { paper: string; kind: 'kwl' | 'tchart' | 'frayer' | 'cause'; labels: string[]; color: string }): Page {
  const [W, H] = pageSize(o.paper, o.kind !== 'frayer'), pr: Prim[] = [], top = titleBar(W, { kwl: 'KWL chart', tchart: 'T-chart', frayer: 'Frayer model', cause: 'Cause and effect' }[o.kind], undefined, o.color, pr);
  if (o.kind === 'frayer') { const bw = (W - 30) / 2, bh = (H - top - 20) / 2, lb = ['Definition', 'Characteristics', 'Examples', 'Non-examples']; for (let i = 0; i < 4; i++) { const x = 12 + (i % 2) * (bw + 6), y = top + 4 + Math.floor(i / 2) * (bh + 6); pr.push(rect(x, y, bw, bh, { stroke: '#000', sw: 0.4 }), txt(x + 3, y + 6, o.labels[i] || lb[i], 4.4, { bold: true, c: o.color })); } pr.push(rect(W / 2 - 22, top + 4 + bh / 2 + 3 - 8, 44, 16 + 6, { stroke: o.color, sw: 0.8, fill: '#fff' }), txt(W / 2, top + 4 + bh + 3 + 1.5, o.labels[4] || 'Word', 5, { anchor: 'middle', bold: true })); return { w: W, h: H, prims: pr }; }
  const cols = o.kind === 'kwl' ? 3 : 2, names = o.kind === 'kwl' ? ['What I Know', 'What I Want to know', 'What I Learned'] : o.kind === 'tchart' ? ['Side A', 'Side B'] : ['Cause', 'Effect'], cw = (W - 24) / cols;
  for (let i = 0; i < cols; i++) { const x = 12 + i * cw; pr.push(rect(x, top, cw, H - top - 12, { stroke: '#000', sw: 0.4 }), rect(x, top, cw, 10, { fill: o.color }), txt(x + cw / 2, top + 6.8, ellipsize(o.labels[i] || names[i], cw - 4, 4.6, true), 4.6, { anchor: 'middle', bold: true, c: '#fff' })); if (o.kind === 'cause') pr.push(txt(x + cw - 3, top + 22, '→', 8, { anchor: 'end', c: '#999' })); }
  return { w: W, h: H, prims: pr };
}
export function lessonPlanPage(o: { paper: string; color: string }): Page {
  const [W, H] = pageSize(o.paper, false), pr: Prim[] = [], top = titleBar(W, 'Lesson plan', undefined, o.color, pr), secs: [string, number][] = [['Objective', 1], ['Materials', 1], ['Warm-up (5 min)', 1.3], ['Instruction (15 min)', 2.6], ['Guided practice (15 min)', 2.6], ['Independent practice', 2], ['Assessment', 1.6], ['Notes / homework', 1.3]], sum = secs.reduce((a, b) => a + b[1], 0), avail = H - top - 14;
  pr.push(txt(12, top + 4, 'Teacher: ____________   Class: ________   Date: ________   Subject: ____________', 3.8));
  let y = top + 8; secs.forEach(([l, w]) => { const h = (avail - 8) * (w / sum); pr.push(rect(12, y, W - 24, h, { stroke: '#000', sw: 0.35 }), rect(12, y, 38, h, { fill: '#f3f4f6', stroke: '#000', sw: 0.35 }), txt(14, y + 5.5, l, 3.5, { bold: true, c: o.color })); y += h; });
  return { w: W, h: H, prims: pr };
}

// ── Maths printables ──
export function hundredsChart(o: { paper: string; from: 0 | 1; to: number; highlight: number; blank: boolean; color: string }): Page {
  const [W, H] = pageSize(o.paper, false), pr: Prim[] = [], top = titleBar(W, o.blank ? 'Blank hundreds chart' : 'Hundreds chart', o.highlight > 1 ? `Multiples of ${o.highlight} are shaded` : undefined, o.color, pr);
  if (!(o.to >= 10 && o.to <= 200)) throw new ToolError('Use a chart that ends between 10 and 200.');
  if (o.highlight < 0 || !Number.isInteger(o.highlight)) throw new ToolError('Shade multiples of a whole number, or 0 for none.');
  const nums = Array.from({ length: o.to - o.from + 1 }, (_, i) => o.from + i), rows = Math.ceil(nums.length / 10), s = Math.min((W - 24) / 10, (H - top - 14) / rows);
  nums.forEach((n, i) => { const x = 12 + (i % 10) * s, y = top + Math.floor(i / 10) * s, hl = o.highlight > 1 && n > 0 && n % o.highlight === 0; pr.push(rect(x, y, s, s, { stroke: '#555', sw: 0.3, fill: hl ? '#fde68a' : undefined })); if (!o.blank || hl) pr.push(txt(x + s / 2, y + s / 2 + s * 0.16, String(n), s * 0.42, { anchor: 'middle', bold: hl })); });
  return { w: W, h: H, prims: pr };
}
export function timesChart(o: { paper: string; max: number; filled: boolean; color: string }): Page {
  const [W, H] = pageSize(o.paper, false), pr: Prim[] = [], top = titleBar(W, 'Multiplication chart', o.filled ? undefined : 'Fill in the products', o.color, pr), n = o.max;
  if (!(n >= 5 && n <= 20)) throw new ToolError('Use a chart from 5 × 5 to 20 × 20.');
  const s = Math.min((W - 24) / (n + 1), (H - top - 14) / (n + 1));
  for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) { const x = 12 + c * s, y = top + r * s, head = r === 0 || c === 0; pr.push(rect(x, y, s, s, { stroke: '#666', sw: 0.2, fill: head ? o.color : r === c ? '#e0f2fe' : undefined })); const v = head ? (r === 0 && c === 0 ? '×' : String(r === 0 ? c : r)) : o.filled ? String(r * c) : ''; if (v) pr.push(txt(x + s / 2, y + s / 2 + s * 0.15, v, s * (v.length > 2 ? 0.34 : 0.42), { anchor: 'middle', bold: head, c: head ? '#fff' : '#000' })); }
  return { w: W, h: H, prims: pr };
}
export interface NumberLine { ticks: { v: number; x: number; label: string }[] }
/** Positions for a number line from `min` to `max` in steps of `step`, `width` mm long. */
export function numberLinePositions(min: number, max: number, step: number, width: number, blanksSeed = 0, blanks = 0): NumberLine {
  if (!(max > min) || !(step > 0)) throw new ToolError('The end must be larger than the start, and the step above zero.');
  const count = Math.round((max - min) / step); if (count > 100) throw new ToolError('That is more than 100 steps; use a bigger step.');
  const places = (v: number) => (String(+v.toFixed(10)).split('.')[1] ?? '').length, decimals = Math.max(places(step), places(min)), hide = new Set<number>();
  if (blanks > 0) { const r = rng(blanksSeed || 1), idx = Array.from({ length: count - 1 }, (_, i) => i + 1); while (hide.size < Math.min(blanks, idx.length)) hide.add(idx[Math.floor(r() * idx.length)]); }
  return { ticks: Array.from({ length: count + 1 }, (_, i) => { const v = +(min + i * step).toFixed(10); return { v, x: (i / count) * width, label: hide.has(i) ? '' : v.toFixed(Math.min(decimals, 6)) }; }) };
}
export function numberLinePage(o: { paper: string; min: number; max: number; step: number; lines: number; blanks: number; seed: number; color: string }): Page {
  const [W, H] = pageSize(o.paper, true), pr: Prim[] = [], top = titleBar(W, 'Number lines', undefined, o.color, pr), width = W - 50, gap = (H - top - 14) / o.lines;
  for (let i = 0; i < o.lines; i++) { const nl = numberLinePositions(o.min, o.max, o.step, width, o.seed + i, o.blanks), y = top + gap * i + gap / 2; pr.push(line(20, y, W - 20, y, 0.5), txt(20, y + 1.6, '◂', 5, { anchor: 'middle' }), txt(W - 20, y + 1.6, '▸', 5, { anchor: 'middle' })); nl.ticks.forEach((t) => { pr.push(line(25 + t.x, y - 3, 25 + t.x, y + 3, 0.4)); pr.push(t.label ? txt(25 + t.x, y + 9, t.label, 4, { anchor: 'middle' }) : rect(25 + t.x - 5, y + 4, 10, 6.5, { stroke: '#666', sw: 0.3 })); }); }
  return { w: W, h: H, prims: pr };
}
/** Hand angles in degrees clockwise from 12 o'clock. */
export const handAngles = (h: number, m: number) => ({ hour: ((h % 12) * 30 + m * 0.5) % 360, minute: m * 6 });
export function clockPrims(cx: number, cy: number, r: number, h: number | null, m: number | null, numbers = true): Prim[] {
  const pr: Prim[] = [circle(cx, cy, r, { stroke: '#000', sw: 0.7, fill: '#fff' })], pt = (deg: number, rr: number): [number, number] => [cx + rr * Math.sin((deg * Math.PI) / 180), cy - rr * Math.cos((deg * Math.PI) / 180)];
  for (let i = 0; i < 60; i++) { const a = i * 6, [x1, y1] = pt(a, r), [x2, y2] = pt(a, r - (i % 5 === 0 ? r * 0.1 : r * 0.05)); pr.push(line(x1, y1, x2, y2, i % 5 === 0 ? 0.5 : 0.2)); }
  if (numbers) for (let i = 1; i <= 12; i++) { const [x, y] = pt(i * 30, r * 0.74); pr.push(txt(x, y + r * 0.07, String(i), r * 0.2, { anchor: 'middle', bold: true })); }
  if (h !== null && m !== null) { const a = handAngles(h, m), [hx, hy] = pt(a.hour, r * 0.5), [mx, my] = pt(a.minute, r * 0.78); pr.push(line(cx, cy, hx, hy, 1.4), line(cx, cy, mx, my, 0.8)); }
  pr.push(circle(cx, cy, r * 0.04, { fill: '#000' }));
  return pr;
}
export function clockSheet(o: { paper: string; count: number; mode: 'blank' | 'read'; seed: number; step: 5 | 15 | 30 | 1; color: string; key?: boolean }): { page: Page; times: [number, number][] } {
  const [W, H] = pageSize(o.paper, false), pr: Prim[] = [], top = titleBar(W, o.key ? 'Clock answers' : o.mode === 'blank' ? 'Blank clock faces' : 'What time is it?', undefined, o.color, pr), cols = o.count <= 2 ? 1 : 2, rows = Math.ceil(o.count / cols);
  if (!(o.count >= 1 && o.count <= 12)) throw new ToolError('Use 1–12 clocks.');
  const cw = (W - 24) / cols, ch = (H - top - 10) / rows, r = Math.min(cw, ch - (o.mode === 'read' ? 14 : 4)) / 2 - 3, rg = rng(o.seed || 1), times: [number, number][] = [];
  for (let i = 0; i < o.count; i++) { const cx = 12 + (i % cols) * cw + cw / 2, cy = top + Math.floor(i / cols) * ch + ch / 2 - (o.mode === 'read' ? 5 : 0), h = 1 + Math.floor(rg() * 12), m = o.step === 1 ? Math.floor(rg() * 60) : Math.floor((rg() * 60) / o.step) * o.step; times.push([h, m]); pr.push(...clockPrims(cx, cy, r, o.mode === 'read' ? h : null, o.mode === 'read' ? m : null)); if (o.mode === 'read') pr.push(txt(cx, cy + r + 9, o.key ? `${h}:${String(m).padStart(2, '0')}` : '____ : ____', 5.5, { anchor: 'middle' }), txt(cx - cw / 2 + 4, cy - r + 2, `${i + 1}.`, 4, { bold: true })); }
  return { page: { w: W, h: H, prims: pr }, times };
}
export function coordinatePlane(o: { paper: string; range: number; quadrants: 1 | 4; labels: boolean; color: string }): Page {
  const [W, H] = pageSize(o.paper, false), pr: Prim[] = [], top = titleBar(W, 'Coordinate plane', undefined, o.color, pr), R = o.range;
  if (!(R >= 5 && R <= 20)) throw new ToolError('Use a range from 5 to 20.');
  const lo = o.quadrants === 4 ? -R : 0, span = R - lo, s = Math.min((W - 40) / span, (H - top - 30) / span), x0 = (W - span * s) / 2, y0 = top + 8, ox = x0 + -lo * s, oy = y0 + R * s;
  for (let i = 0; i <= span; i++) { const v = lo + i; pr.push(line(x0 + i * s, y0, x0 + i * s, y0 + span * s * (o.quadrants === 4 ? 1 : 1) - (o.quadrants === 1 ? 0 : 0), v === 0 ? 0.8 : 0.2, v === 0 ? '#000' : '#9ca3af')); }
  const yTop = o.quadrants === 4 ? -R : 0;
  void yTop;
  for (let i = 0; i <= span; i++) { const v = R - i; pr.push(line(x0, y0 + i * s, x0 + span * s, y0 + i * s, v === 0 ? 0.8 : 0.2, v === 0 ? '#000' : '#9ca3af')); }
  if (o.labels) for (let v = lo; v <= R; v++) { if (v === 0) continue; pr.push(txt(ox + v * s, oy + 4, String(v), 2.8, { anchor: 'middle', c: '#444' })); pr.push(txt(ox - 1.5, oy - v * s + 1, String(v), 2.8, { anchor: 'end', c: '#444' })); }
  pr.push(txt(x0 + span * s + 3, oy + 1, 'x', 4, { bold: true }), txt(ox + 2, y0 - 2, 'y', 4, { bold: true }));
  return { w: W, h: H, prims: pr };
}
export const FRACTION_ROWS = [1, 2, 3, 4, 5, 6, 8, 10, 12];
export function fractionStrips(o: { paper: string; rows: number[]; color: string; labels: boolean }): Page {
  const [W, H] = pageSize(o.paper, true), pr: Prim[] = [], top = titleBar(W, 'Fraction strips', undefined, o.color, pr), n = o.rows.length;
  if (!n || o.rows.some((d) => !Number.isInteger(d) || d < 1 || d > 24)) throw new ToolError('Use whole-number denominators from 1 to 24.');
  const w = W - 40, h = Math.min(18, (H - top - 14) / n);
  o.rows.forEach((d, i) => { const y = top + i * h; for (let k = 0; k < d; k++) { pr.push(rect(20 + (k * w) / d, y, w / d, h - 1.5, { stroke: '#000', sw: 0.35, fill: i % 2 ? '#dbeafe' : '#fef3c7' })); if (o.labels) pr.push(txt(20 + ((k + 0.5) * w) / d, y + h / 2 + 1, d === 1 ? '1' : `1/${d}`, Math.min(4.5, (w / d) * 0.28), { anchor: 'middle' })); } });
  return { w: W, h: H, prims: pr };
}
export function tenFrames(o: { paper: string; count: number; seed: number; fill: 'random' | 'blank'; color: string }): { page: Page; values: number[] } {
  const [W, H] = pageSize(o.paper, false), pr: Prim[] = [], top = titleBar(W, 'Ten frames', o.fill === 'blank' ? 'Draw counters, then write the number' : 'How many counters? How many empty?', o.color, pr), rg = rng(o.seed || 1), values: number[] = [];
  if (!(o.count >= 1 && o.count <= 12)) throw new ToolError('Use 1–12 frames.');
  const cw = Math.min(80, W - 30), ch = (H - top - 10) / o.count, s = Math.min(cw / 5, (ch - 8) / 2);
  for (let i = 0; i < o.count; i++) { const n = Math.floor(rg() * 11), x = (W - 5 * s) / 2, y = top + i * ch + 2; values.push(n); for (let k = 0; k < 10; k++) { const cx = x + (k % 5) * s, cy = y + Math.floor(k / 5) * s; pr.push(rect(cx, cy, s, s, { stroke: '#000', sw: 0.4 })); if (o.fill === 'random' && k < n) pr.push(circle(cx + s / 2, cy + s / 2, s * 0.36, { fill: o.color })); } pr.push(txt(x - 8, y + s + 1.6, `${i + 1}.`, 4.4, { bold: true }), txt(x + 5 * s + 6, y + s + 1.6, '= ____', 5)); }
  return { page: { w: W, h: H, prims: pr }, values };
}
void fitText; void textWidth;
