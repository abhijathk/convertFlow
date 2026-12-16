// Teacher Hub data model and calculations: classes, rosters, a weighted gradebook, attendance, progress reports and CSV.
// Pure and unit-tested; the interface in TeacherHubView.svelte only stores and displays this.
import { ToolError } from './define';
import { pageSize, type Page, type Prim } from './print-core';
import { DEFAULT_SCALE, classStats, letter, type Q } from './print-teach';
import { ellipsize, textWidth } from './print-text';

export type Mark = 'P' | 'A' | 'L' | 'E';
export type Score = number | 'x' | null; // x = excused
export interface Student { id: string; name: string; sid: string }
export interface Category { id: string; name: string; weight: number; drop: number }
export interface Assignment { id: string; name: string; cat: string; max: number; date: string }
export interface QuizData { id: string; title: string; questions: Q[]; versions: number; shuffleQ: boolean; shuffleOpts: boolean; points: number }
export interface RubricData { id: string; name: string; levels: string[]; rows: { criterion: string; weight: number; cells: string[] }[] }
export interface ClassData {
  id: string; name: string; students: Student[]; categories: Category[]; assignments: Assignment[];
  scores: Record<string, Record<string, Score>>; attendance: Record<string, Record<string, Mark>>;
  scale: [string, number][]; emptyAsZero: boolean; quizzes: QuizData[]; rubrics: RubricData[]; notes: Record<string, string>;
  seating: Seating; plans: Plan[]; tasks: Task[]; log: LogEntry[]; apart?: [string, string][];
}
export interface Seating { rows: number; cols: number; desks: (string | null)[] }
export interface Plan { id: string; date: string; title: string; text: string; done: boolean }
export interface Task { id: string; text: string; due: string; done: boolean }
export type LogKind = 'note' | 'praise' | 'concern' | 'contact';
export interface LogEntry { id: string; sid: string; date: string; kind: LogKind; text: string }
export interface Settings { school: string; teacher: string; sidebarCollapsed: boolean }
export interface Store { v: 1; active: string; classes: ClassData[]; settings: Settings; lastBackup: string }

let counter = 0;
export const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
export const todayISO = () => new Date().toISOString().slice(0, 10);
export function newClass(name: string): ClassData {
  const cat = (n: string, w: number): Category => ({ id: uid(), name: n, weight: w, drop: 0 });
  return { id: uid(), name: name.trim() || 'My class', students: [], categories: [cat('Homework', 20), cat('Quizzes', 20), cat('Tests', 40), cat('Projects', 20)], assignments: [], scores: {}, attendance: {}, scale: DEFAULT_SCALE.map(([g, t]) => [g, t] as [string, number]), emptyAsZero: false, quizzes: [], rubrics: [], notes: {}, seating: { rows: 5, cols: 6, desks: [] }, plans: [], tasks: [], log: [] };
}
export const newStore = (): Store => { const c = newClass('My class'); return { v: 1, active: c.id, classes: [c], settings: { school: '', teacher: '', sidebarCollapsed: false }, lastBackup: '' }; };
/** Reads a saved store, repairing anything missing so an older save never breaks the page. */
export function loadStore(raw: string | null): Store {
  if (!raw) return newStore();
  try {
    const s = JSON.parse(raw) as Store; if (!s || !Array.isArray(s.classes) || !s.classes.length) return newStore();
    s.classes = s.classes.map((c) => ({ ...newClass(c.name), ...c, scale: c.scale?.length ? c.scale : DEFAULT_SCALE.map(([g, t]) => [g, t] as [string, number]) }));
    if (!s.classes.some((c) => c.id === s.active)) s.active = s.classes[0].id;
    return { v: 1, active: s.active, classes: s.classes, settings: Object.assign({ school: '', teacher: '', sidebarCollapsed: false }, s.settings), lastBackup: s.lastBackup ?? '' };
  } catch { return newStore(); }
}

// ── Roster ──
export function parseRoster(text: string, lastFirst: boolean): { name: string; sid: string }[] {
  const out: { name: string; sid: string }[] = [], seen = new Set<string>();
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line) continue;
    const f = line.split(/\t|,/).map((x) => x.trim()).filter(Boolean); let name = f[0] ?? '', sid = '';
    const isId = (s: string) => /^[\w-]{1,14}$/.test(s) && /\d/.test(s);
    if (f.length === 2) { if (isId(f[1])) sid = f[1]; else name = lastFirst ? `${f[1]} ${f[0]}` : `${f[0]} ${f[1]}`; }
    else if (f.length >= 3) { name = lastFirst ? `${f[1]} ${f[0]}` : `${f[0]} ${f[1]}`; sid = isId(f[2]) ? f[2] : ''; }
    name = name.replace(/\s+/g, ' ').trim(); const k = name.toLowerCase();
    if (!name || seen.has(k)) continue; seen.add(k); out.push({ name, sid });
  }
  return out;
}
export function addStudents(c: ClassData, list: { name: string; sid: string }[]): number {
  const have = new Set(c.students.map((s) => s.name.toLowerCase())); let n = 0;
  for (const s of list) if (!have.has(s.name.toLowerCase())) { c.students.push({ id: uid(), name: s.name, sid: s.sid }); have.add(s.name.toLowerCase()); n++; }
  return n;
}
export function removeStudent(c: ClassData, id: string) {
  c.students = c.students.filter((s) => s.id !== id);
  Object.values(c.scores).forEach((m) => delete m[id]); Object.values(c.attendance).forEach((m) => delete m[id]); delete c.notes[id];
  c.seating.desks = c.seating.desks.map((d) => (d === id ? null : d)); c.log = c.log.filter((l) => l.sid !== id);
}
export const sortByName = (s: Student[]) => [...s].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

// ── Gradebook ──
export function parseScoreInput(s: string): { ok: true; value: Score } | { ok: false; error: string } {
  const t = s.trim().toLowerCase();
  if (t === '') return { ok: true, value: null };
  if (t === 'x' || t === 'ex' || t === 'exc') return { ok: true, value: 'x' };
  const n = Number(t.replace(/%$/, ''));
  if (!Number.isFinite(n)) return { ok: false, error: 'Enter a number, or x for excused.' };
  if (n < 0) return { ok: false, error: 'A score cannot be negative.' };
  return { ok: true, value: Math.round(n * 1000) / 1000 };
}
export function setScore(c: ClassData, aid: string, sid: string, v: Score) { const m = (c.scores[aid] ??= {}); if (v === null) delete m[sid]; else m[sid] = v; }
export interface CatResult { cat: Category; pct: number | null; earned: number; max: number; counted: number; dropped: number }
export interface Grade { pct: number | null; letter: string; cats: CatResult[] }
export function studentGrade(c: ClassData, sid: string, today = todayISO()): Grade {
  const cats: CatResult[] = c.categories.map((cat) => {
    const items = c.assignments.filter((a) => a.cat === cat.id).map((a) => {
      const raw = c.scores[a.id]?.[sid] ?? null; if (raw === 'x') return null;
      const earned = typeof raw === 'number' ? raw : c.emptyAsZero && a.date && a.date <= today ? 0 : null;
      return earned === null ? null : { max: a.max, earned };
    }).filter((x): x is { max: number; earned: number } => x !== null);
    const kept = cat.drop > 0 && items.length > cat.drop ? [...items].sort((x, y) => x.earned / x.max - y.earned / y.max).slice(cat.drop) : items;
    const earned = kept.reduce((a, b) => a + b.earned, 0), max = kept.reduce((a, b) => a + b.max, 0);
    return { cat, pct: max > 0 ? (earned / max) * 100 : null, earned, max, counted: kept.length, dropped: items.length - kept.length };
  });
  const weighted = cats.filter((x) => x.pct !== null && x.cat.weight > 0);
  let pct: number | null = null;
  if (weighted.length) pct = weighted.reduce((a, x) => a + x.cat.weight * x.pct!, 0) / weighted.reduce((a, x) => a + x.cat.weight, 0);
  else if (!c.categories.some((k) => k.weight > 0)) { const e = cats.reduce((a, x) => a + x.earned, 0), m = cats.reduce((a, x) => a + x.max, 0); pct = m > 0 ? (e / m) * 100 : null; }
  return { pct, letter: pct === null ? '–' : letter(pct, c.scale), cats };
}
export function assignmentStats(c: ClassData, aid: string) {
  const a = c.assignments.find((x) => x.id === aid); if (!a) throw new ToolError('Assignment not found.');
  const vals: number[] = []; let missing = 0, excused = 0;
  for (const s of c.students) { const v = c.scores[aid]?.[s.id]; if (typeof v === 'number') vals.push(v); else if (v === 'x') excused++; else missing++; }
  if (!vals.length) return { n: 0, missing, excused, mean: null, median: null, min: null, max: null, meanPct: null, sd: null };
  const st = vals.length > 1 ? classStats(vals) : { mean: vals[0], median: vals[0], min: vals[0], max: vals[0], sdPop: 0 };
  return { n: vals.length, missing, excused, mean: st.mean, median: st.median, min: st.min, max: st.max, meanPct: (st.mean / a.max) * 100, sd: st.sdPop };
}
export function classOverview(c: ClassData) {
  const grades = c.students.map((s) => ({ s, g: studentGrade(c, s.id) })), graded = grades.filter((x) => x.g.pct !== null), pcts = graded.map((x) => x.g.pct!);
  const dist = Object.fromEntries(c.scale.map(([g]) => [g, 0])) as Record<string, number>; graded.forEach((x) => (dist[x.g.letter] = (dist[x.g.letter] ?? 0) + 1));
  return { count: c.students.length, graded: graded.length, mean: pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null, median: pcts.length ? classStats(pcts.length > 1 ? pcts : [pcts[0], pcts[0]]).median : null, dist, atRisk: graded.filter((x) => x.g.pct! < (c.scale[c.scale.length - 2]?.[1] ?? 60)).sort((a, b) => a.g.pct! - b.g.pct!).map((x) => x.s), top: [...graded].sort((a, b) => b.g.pct! - a.g.pct!).slice(0, 3).map((x) => x.s) };
}
export function missingWork(c: ClassData, sid: string, today = todayISO()) { return c.assignments.filter((a) => a.date && a.date <= today && c.scores[a.id]?.[sid] === undefined); }
export function applyCurve(c: ClassData, aid: string, fn: (v: number) => number) { const a = c.assignments.find((x) => x.id === aid); if (!a) return; const m = c.scores[aid] ?? {}; for (const k of Object.keys(m)) { const v = m[k]; if (typeof v === 'number') m[k] = Math.round(Math.min(a.max * 1.5, Math.max(0, fn(v))) * 100) / 100; } }
export function weightsWarning(c: ClassData): string | null { const t = c.categories.reduce((a, k) => a + k.weight, 0); return Math.abs(t - 100) > 1e-9 && t > 0 ? `Category weights add up to ${+t.toFixed(2)}%, not 100%. Grades are scaled to the weights that have work, so this is safe, but 100% is easier to read.` : null; }

// ── Attendance ──
export const MARKS: Mark[] = ['P', 'A', 'L', 'E'];
export const nextMark = (m: Mark | undefined): Mark | undefined => (m === undefined ? 'P' : m === 'P' ? 'A' : m === 'A' ? 'L' : m === 'L' ? 'E' : undefined);
export function schoolDays(year: number, month: number): string[] {
  const out: string[] = [], n = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  for (let d = 1; d <= n; d++) { const dt = new Date(Date.UTC(year, month, d)), w = dt.getUTCDay(); if (w !== 0 && w !== 6) out.push(dt.toISOString().slice(0, 10)); }
  return out;
}
export function attendanceSummary(c: ClassData, sid: string, dates: string[]) {
  const n = { P: 0, A: 0, L: 0, E: 0 }; for (const d of dates) { const m = c.attendance[d]?.[sid]; if (m) n[m]++; }
  const marked = n.P + n.A + n.L; return { ...n, rate: marked ? ((n.P + n.L) / marked) * 100 : null, marked };
}
export const dayRate = (c: ClassData, date: string) => { const m = c.attendance[date]; if (!m) return null; const v = Object.values(m).filter((x) => x !== 'E'); return v.length ? (v.filter((x) => x !== 'A').length / v.length) * 100 : null; };
export function markAll(c: ClassData, date: string, mark: Mark | undefined) { if (!mark) { delete c.attendance[date]; return; } c.attendance[date] = Object.fromEntries(c.students.map((s) => [s.id, mark])); }

// ── CSV ──
const cell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const rosterCsv = (c: ClassData) => ['Name,ID', ...sortByName(c.students).map((s) => `${cell(s.name)},${cell(s.sid)}`)].join('\n');
export function gradebookCsv(c: ClassData): string {
  const head = ['Name', 'ID', ...c.assignments.map((a) => `${a.name} (/${a.max})`), 'Overall %', 'Grade'];
  const rows = sortByName(c.students).map((s) => { const g = studentGrade(c, s.id); return [s.name, s.sid, ...c.assignments.map((a) => { const v = c.scores[a.id]?.[s.id]; return v === undefined || v === null ? '' : v === 'x' ? 'excused' : v; }), g.pct === null ? '' : g.pct.toFixed(1), g.letter]; });
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\n');
}
export function attendanceCsv(c: ClassData, dates: string[]): string {
  const rows = sortByName(c.students).map((s) => { const a = attendanceSummary(c, s.id, dates); return [s.name, ...dates.map((d) => c.attendance[d]?.[s.id] ?? ''), a.P, a.A, a.L, a.E, a.rate === null ? '' : a.rate.toFixed(1)]; });
  return [['Name', ...dates, 'Present', 'Absent', 'Late', 'Excused', 'Attendance %'], ...rows].map((r) => r.map(cell).join(',')).join('\n');
}

// ── Quiz text round trip ──
export function quizToText(qs: Q[]): string { return qs.map((q) => (q.kind === 'mc' ? `MC: ${q.q} | ${q.options.join(' | ')}` : q.kind === 'tf' ? `TF: ${q.q} | ${q.answer ? 'true' : 'false'}` : `SA: ${q.q}${q.answer ? ` | ${q.answer}` : ''}`)).join('\n'); }

// ── Progress reports ──
export interface ReportOpts { paper: string; school: string; teacher: string; comment: string; showAssignments: boolean; showAttendance: boolean; showMissing: boolean; color: string; dates: string[] }
export function reportPages(c: ClassData, ids: string[], o: ReportOpts): Page[] {
  if (!ids.length) throw new ToolError('Choose at least one student.');
  const [W, H] = pageSize(o.paper, false), mx = 16, pages: Page[] = [];
  for (const id of ids) {
    const s = c.students.find((x) => x.id === id); if (!s) continue;
    const g = studentGrade(c, id), pr: Prim[] = [], T = (x: number, y: number, t: string, size: number, p: Partial<Extract<Prim, { t: 'text' }>> = {}) => pr.push({ t: 'text', x, y, s: t, size, ...p }), L = (x1: number, y1: number, x2: number, y2: number, w = 0.3, col = '#000') => pr.push({ t: 'line', x1, y1, x2, y2, w, c: col });
    let page: Page = { w: W, h: H, prims: pr }, cur = pr; pages.push(page); let y = 0;
    const head = (cont: boolean) => { T(mx, 17, o.school || c.name, 9, { bold: true, c: o.color }); T(mx, 24, cont ? `Progress report (continued): ${s.name}` : 'Progress report', 5, { c: '#444' }); L(mx, 27, W - mx, 27, 0.6, o.color); y = 36; };
    head(false);
    T(mx, y, s.name, 8, { bold: true }); T(mx, y + 6.5, `${c.name}${s.sid ? `   ID ${s.sid}` : ''}   ${todayISO()}`, 3.8, { c: '#555' });
    cur.push({ t: 'rect', x: W - mx - 42, y: y - 8, w: 42, h: 20, stroke: o.color, sw: 0.8 }); T(W - mx - 21, y + 4.5, g.pct === null ? '–' : `${g.pct.toFixed(1)}%`, 8, { anchor: 'middle', bold: true }); T(W - mx - 21, y + 9.5, g.pct === null ? 'no grades yet' : `Grade ${g.letter}`, 3.8, { anchor: 'middle', c: '#444' }); y += 20;
    T(mx, y, 'By category', 5, { bold: true, c: o.color }); y += 5; L(mx, y, W - mx, y); y += 5;
    for (const r of g.cats) { T(mx, y, `${r.cat.name}${r.cat.weight ? ` (${r.cat.weight}%)` : ''}`, 4); T(W - mx - 60, y, r.pct === null ? 'no work yet' : `${r.earned}/${r.max} points`, 4, { c: '#555' }); T(W - mx, y, r.pct === null ? '–' : `${r.pct.toFixed(1)}%`, 4, { anchor: 'end', bold: true }); y += 6; }
    y += 4;
    const open = () => { page = { w: W, h: H, prims: [] }; cur = page.prims; pages.push(page); const save = pr; void save; };
    const room = (n: number) => { if (y + n > H - 40) { open(); const prev = cur; prev.push({ t: 'text', x: mx, y: 17, s: o.school || c.name, size: 9, bold: true, c: o.color }, { t: 'text', x: mx, y: 24, s: `Progress report (continued): ${s.name}`, size: 5, c: '#444' }, { t: 'line', x1: mx, y1: 27, x2: W - mx, y2: 27, w: 0.6, c: o.color }); y = 36; } };
    const put = (x: number, yy: number, t: string, size: number, p: Partial<Extract<Prim, { t: 'text' }>> = {}) => cur.push({ t: 'text', x, y: yy, s: t, size, ...p });
    if (o.showAssignments && c.assignments.length) {
      room(14); put(mx, y, 'Assignments', 5, { bold: true, c: o.color }); y += 5; cur.push({ t: 'line', x1: mx, y1: y, x2: W - mx, y2: y, w: 0.3, c: '#000' }); y += 5;
      for (const a of [...c.assignments].sort((p, q) => (p.date || '').localeCompare(q.date || ''))) { room(6); const v = c.scores[a.id]?.[id], cat = c.categories.find((k) => k.id === a.cat)?.name ?? ''; put(mx, y, ellipsize(a.name, 80, 3.8), 3.8); put(mx + 84, y, cat, 3.4, { c: '#666' }); put(W - mx - 22, y, v === undefined ? 'missing' : v === 'x' ? 'excused' : `${v}/${a.max}`, 3.8, { anchor: 'end', c: v === undefined ? '#b91c1c' : '#000' }); put(W - mx, y, typeof v === 'number' ? `${((v / a.max) * 100).toFixed(0)}%` : '', 3.8, { anchor: 'end', bold: true }); y += 5.2; }
      y += 3;
    }
    if (o.showAttendance && o.dates.length) { const a = attendanceSummary(c, id, o.dates); room(24); put(mx, y, 'Attendance', 5, { bold: true, c: o.color }); y += 5; cur.push({ t: 'line', x1: mx, y1: y, x2: W - mx, y2: y, w: 0.3, c: '#000' }); y += 5; put(mx, y, `Present ${a.P}   Absent ${a.A}   Late ${a.L}   Excused ${a.E}`, 4); put(W - mx, y, a.rate === null ? '' : `${a.rate.toFixed(1)}% present`, 4, { anchor: 'end', bold: true }); y += 9; }
    if (o.showMissing) { const m = missingWork(c, id); if (m.length) { room(14 + m.length * 5); put(mx, y, 'Missing work', 5, { bold: true, c: '#b91c1c' }); y += 5.5; for (const a of m) { put(mx + 2, y, `• ${a.name}${a.date ? ` (due ${a.date})` : ''}`, 3.8); y += 5; } y += 3; } }
    room(30); const note = c.notes[id] ? `${c.notes[id]}${o.comment ? '\n' : ''}` : ''; void note;
    put(mx, H - 40, 'Teacher comment', 4.2, { bold: true, c: o.color }); const cm = (o.comment || '').trim(); if (cm) { const words = cm.split(/\s+/); let ln = '', yy = H - 34; for (const w of words) { if (textWidth(`${ln} ${w}`, 3.8) > W - 2 * mx) { put(mx, yy, ln, 3.8); yy += 5; ln = w; } else ln = ln ? `${ln} ${w}` : w; } if (ln) put(mx, yy, ln, 3.8); } else for (let k = 0; k < 2; k++) cur.push({ t: 'line', x1: mx, y1: H - 33 + k * 7, x2: W - mx, y2: H - 33 + k * 7, w: 0.2, c: '#9ca3af' });
    cur.push({ t: 'line', x1: mx, y1: H - 14, x2: mx + 60, y2: H - 14, w: 0.3, c: '#000' }, { t: 'text', x: mx, y: H - 10, s: o.teacher ? `${o.teacher}, teacher` : 'Teacher signature', size: 3.4, c: '#555' }, { t: 'line', x1: W - mx - 50, y1: H - 14, x2: W - mx, y2: H - 14, w: 0.3, c: '#000' }, { t: 'text', x: W - mx - 50, y: H - 10, s: 'Parent / guardian signature', size: 3.4, c: '#555' });
  }
  return pages;
}

// ── Seating, groups and the random picker ──
export function seatingSize(rows: number, cols: number) { if (!(Number.isInteger(rows) && Number.isInteger(cols) && rows >= 1 && cols >= 1 && rows * cols <= 120)) throw new ToolError('Use a grid of up to 120 desks, for example 5 rows × 6 columns.'); return rows * cols; }
export function resizeSeating(c: ClassData, rows: number, cols: number) {
  const n = seatingSize(rows, cols), old = c.seating, grid: (string | null)[] = Array(n).fill(null);
  for (let r = 0; r < Math.min(rows, old.rows); r++) for (let k = 0; k < Math.min(cols, old.cols); k++) grid[r * cols + k] = old.desks[r * old.cols + k] ?? null;
  const placed = new Set(grid.filter(Boolean)), lost = old.desks.filter((d): d is string => !!d && !placed.has(d));
  for (const id of lost) { const i = grid.indexOf(null); if (i >= 0) grid[i] = id; }
  c.seating = { rows, cols, desks: grid };
}
/** Fills the desks with every student in random order (seeded). Students beyond the desk count are returned. */
export function arrangeSeating(c: ClassData, seed: number, keepApart: [string, string][] = []): { unseated: string[]; tries: number } {
  const n = seatingSize(c.seating.rows, c.seating.cols), ids = c.students.map((s) => s.id); let r = seed >>> 0 || 1;
  const rnd = () => { r = (r + 0x6d2b79f5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const adj = (a: number, b: number, cols: number) => Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) <= 1 && Math.abs((a % cols) - (b % cols)) <= 1;
  let best: (string | null)[] = [], bestBad = Infinity, tries = 0;
  for (; tries < 400; tries++) {
    const sh = [...ids]; for (let i = sh.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; }
    const desks: (string | null)[] = Array(n).fill(null); sh.slice(0, n).forEach((id, i) => (desks[i] = id));
    const bad = keepApart.filter(([a, b]) => { const i = desks.indexOf(a), j = desks.indexOf(b); return i >= 0 && j >= 0 && adj(i, j, c.seating.cols); }).length;
    if (bad < bestBad) { best = desks; bestBad = bad; } if (!bad) break;
  }
  c.seating.desks = best; return { unseated: ids.slice(n), tries: tries + 1 };
}
export function swapDesks(c: ClassData, a: number, b: number) { const d = c.seating.desks; if (a < 0 || b < 0 || a >= d.length || b >= d.length) return; [d[a], d[b]] = [d[b], d[a]]; }
export function seatingPages(c: ClassData, paper: string, title: string): Page[] {
  const [W, H] = pageSize(paper, true), { rows, cols, desks } = c.seating, pr: Prim[] = [], gw = (W - 24 - (cols - 1) * 3) / cols, gh = Math.min(26, (H - 50 - (rows - 1) * 3) / rows);
  pr.push({ t: 'text', x: 12, y: 15, s: title, size: 8, bold: true, c: '#2563eb' }, { t: 'line', x1: 12, y1: 19, x2: W - 12, y2: 19, w: 0.5, c: '#2563eb' }, { t: 'rect', x: W / 2 - 30, y: 22, w: 60, h: 7, fill: '#e5e7eb' }, { t: 'text', x: W / 2, y: 27, s: 'FRONT / BOARD', size: 3.4, anchor: 'middle', c: '#444' });
  desks.forEach((id, i) => { const r = Math.floor(i / cols), k = i % cols, x = 12 + k * (gw + 3), y = 34 + r * (gh + 3), st = c.students.find((s) => s.id === id); pr.push({ t: 'rect', x, y, w: gw, h: gh, stroke: st ? '#000' : '#bbb', sw: 0.35 }); if (st) pr.push({ t: 'text', x: x + gw / 2, y: y + gh / 2 + 1.3, s: ellipsize(st.name, gw - 3, 4), size: 4, anchor: 'middle' }); });
  return [{ w: W, h: H, prims: pr }];
}
/** Splits students into `n` groups: random, or balanced by overall grade so every group has strong and weaker students. */
export function makeGroups(c: ClassData, n: number, mode: 'random' | 'balanced' | 'size', seed: number): Student[][] {
  if (!c.students.length) throw new ToolError('Add students first.');
  const k = mode === 'size' ? Math.max(1, Math.ceil(c.students.length / Math.max(1, n))) : Math.max(1, Math.min(n, c.students.length)), out: Student[][] = Array.from({ length: k }, () => []);
  let r = seed >>> 0 || 1; const rnd = () => { r = (r + 0x6d2b79f5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sh = [...c.students]; for (let i = sh.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; }
  if (mode === 'balanced') {
    const g = (s: Student) => studentGrade(c, s.id).pct ?? -1, tot = (grp: Student[]) => grp.reduce((a, s) => a + g(s), 0);
    const spread = (gs: Student[][]) => { const t = gs.map(tot), m = t.reduce((a, b) => a + b, 0) / k; return t.reduce((a, b) => a + (b - m) ** 2, 0); };
    const descend = (gs: Student[][]) => { for (let pass = 0, better = true; better && pass < 60; pass++) { better = false; for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) for (let x = 0; x < gs[i].length; x++) for (let y = 0; y < gs[j].length; y++) { const before = spread(gs); [gs[i][x], gs[j][y]] = [gs[j][y], gs[i][x]]; if (spread(gs) < before - 1e-9) better = true; else [gs[i][x], gs[j][y]] = [gs[j][y], gs[i][x]]; } } };
    // start from a snake draft, then try several random starting points and keep the most even split
    const ranked = [...sh].sort((a, b) => g(b) - g(a)), snake: Student[][] = Array.from({ length: k }, () => []);
    ranked.forEach((s, i) => { const round = Math.floor(i / k), pos = i % k; snake[round % 2 ? k - 1 - pos : pos].push(s); });
    descend(snake); let best = snake;
    for (let t = 0; t < 40 && spread(best) > 1e-9; t++) { const mix = [...sh]; for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; } const gs: Student[][] = Array.from({ length: k }, () => []); mix.forEach((s, i) => gs[i % k].push(s)); descend(gs); if (spread(gs) < spread(best)) best = gs; }
    best.forEach((grp, i) => out[i].push(...grp));
  }
  else sh.forEach((s, i) => out[i % k].push(s));
  return out;
}
/** Picks a student at random, never repeating until everyone has had a turn. `used` is updated. */
export function pickStudent(c: ClassData, used: string[], seed: number): { pick: Student; used: string[] } | null {
  if (!c.students.length) return null;
  let pool = c.students.filter((s) => !used.includes(s.id)), u = used; if (!pool.length) { pool = c.students; u = []; }
  const i = Math.floor((((Math.imul(seed >>> 0 || 1, 2654435761) >>> 0) % 1000003) / 1000003) * pool.length), pick = pool[Math.min(i, pool.length - 1)];
  return { pick, used: [...u, pick.id] };
}

// ── Planner, tasks and student log ──
export const weekOf = (date: string): string[] => { const d = new Date(date + 'T00:00:00Z'), dow = (d.getUTCDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => new Date(d.getTime() + (i - dow) * 86400000).toISOString().slice(0, 10)); };
export const shiftDate = (date: string, days: number) => new Date(new Date(date + 'T00:00:00Z').getTime() + days * 86400000).toISOString().slice(0, 10);
export function addPlan(c: ClassData, date: string, title: string, text = ''): Plan { if (!title.trim()) throw new ToolError('Give the lesson a title.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ToolError('Choose a date.'); const p = { id: uid(), date, title: title.trim(), text, done: false }; c.plans.push(p); return p; }
export const plansFor = (c: ClassData, date: string) => c.plans.filter((p) => p.date === date);
export function sortedTasks(c: ClassData, today = todayISO()) { return [...c.tasks].sort((a, b) => Number(a.done) - Number(b.done) || (a.due || '9999').localeCompare(b.due || '9999')).map((t) => ({ ...t, overdue: !t.done && !!t.due && t.due < today, soon: !t.done && !!t.due && t.due >= today && t.due <= shiftDate(today, 2) })); }
export function addLog(c: ClassData, sid: string, kind: LogKind, text: string, date = todayISO()): LogEntry { if (!c.students.some((s) => s.id === sid)) throw new ToolError('Choose a student.'); if (!text.trim()) throw new ToolError('Write a note first.'); const e = { id: uid(), sid, date, kind, text: text.trim() }; c.log.unshift(e); return e; }
export const logFor = (c: ClassData, sid: string) => c.log.filter((l) => l.sid === sid).sort((a, b) => b.date.localeCompare(a.date));
export function logCsv(c: ClassData): string { const name = (id: string) => c.students.find((s) => s.id === id)?.name ?? ''; return [['Date', 'Student', 'Type', 'Note'], ...[...c.log].sort((a, b) => b.date.localeCompare(a.date)).map((l) => [l.date, name(l.sid), l.kind, l.text])].map((r) => r.map(cell).join(',')).join('\n'); }
/** Commands for the palette: a name, and which section or action they run. */
export const daysSince = (iso: string, today = todayISO()) => (iso ? Math.round((+new Date(today) - +new Date(iso)) / 86400000) : null);
