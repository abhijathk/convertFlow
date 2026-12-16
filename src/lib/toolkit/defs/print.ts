// Print & Classroom: printable paper, calendars and planners, puzzle makers (maze, word search, bingo) and the
// interactive classroom helpers. Pages come from print-core.ts and are written as vector PDFs.
import { consumer as c, sel, num, txt, chk, col, ToolError } from '../define';
import type { ToolDef, ToolOutput, ToolOption } from '../types';
import { combine, member } from '../combine';
import * as P from '../print-core';

const CAT = 'print' as const;
const paperOpts = (land = false): ToolOption[] => [sel('paper', 'Paper', Object.entries(P.PAPERS).map(([k, v]) => [k, v[2]] as [string, string]), 'a4'), sel('orient', 'Orientation', [['portrait', 'Portrait'], ['landscape', 'Landscape']], land ? 'landscape' : 'portrait')];
const when = (key: string, is: string | string[], opts: ToolOption[]): ToolOption[] => opts.map(o => ({ ...o, showIf: { key, is } }));
async function out(pages: P.Page[], name: string, note = ''): Promise<ToolOutput> {
  if (!pages.length) throw new ToolError('Nothing to print.');
  const { pagesToPdf } = await import('../print-pdf'), pdf = await pagesToPdf(pages, name);
  const preview = pages.slice(0, 2).map(p => `<div style="max-width:520px;margin:0 auto 12px;box-shadow:0 1px 6px rgba(0,0,0,.25)">${P.pageToSvg(p, 520).replace(/width="520"/, 'width="100%" style="display:block;height:auto"')}</div>`).join('');
  return { text: `${name}.pdf — ${pages.length} page${pages.length > 1 ? 's' : ''}${note ? `\n${note}` : ''}`, html: preview, files: [{ name: `${name}.pdf`, blob: new Blob([pdf as BlobPart], { type: 'application/pdf' }) }, ...(pages.length === 1 ? [{ name: `${name}.svg`, blob: new Blob([P.pageToSvg(pages[0])], { type: 'image/svg+xml' }) }] : [])], stats: [['Pages', String(pages.length)], ['Page size', `${Math.round(pages[0].w)} × ${Math.round(pages[0].h)} mm`]] };
}
const L = (o: Record<string, unknown>) => o.orient === 'landscape';
const seedOf = (o: Record<string, unknown>) => (Number(o.seed) || Math.floor(Math.random() * 1e9));

// ── Paper ────────────────────────────────────────────────────────────────
const graph = c(CAT, { id: 'x', name: 'Graph', description: '', input: 'none',
  options: [sel('kind', 'Grid', [['square', 'Square grid'], ['dot', 'Dot grid'], ['iso', 'Isometric'], ['hex', 'Hexagonal'], ['polar', 'Polar (circles)']], 'square'), num('spacing', 'Spacing (mm)', 5, 1, 50, 0.5), ...when('kind', ['square', 'dot', 'polar'], [num('major', 'Bold line every', 5, 0, 20)]), col('color', 'Line colour', '#9ab8d8'), num('margin', 'Margin (mm)', 10, 0, 40), txt('title', 'Header text (optional)', ''), num('pages', 'Pages', 1, 1, 50), ...paperOpts()],
  run: (_s, o) => graphRun(o) });
async function graphRun(o: Record<string, unknown>): Promise<ToolOutput> { return out(Array.from({ length: Number(o.pages) }, () => P.paperPage({ paper: String(o.paper), landscape: L(o), kind: o.kind as P.PaperKind, spacing: Number(o.spacing), major: Number(o.major ?? 0), color: String(o.color), margin: Number(o.margin), title: String(o.title || '') || undefined })), `${o.kind}-paper`); }
const lined = c(CAT, { id: 'x', name: 'Lined', description: '', input: 'none',
  options: [sel('kind', 'Style', [['lined', 'Lined with margin'], ['cornell', 'Cornell notes'], ['staff', 'Music staff paper']], 'lined'), ...when('kind', ['lined', 'cornell'], [sel('rule', 'Line spacing', [['6.35', 'Narrow (6.35 mm)'], ['7.1', 'College ruled (7.1 mm)'], ['8.7', 'Wide ruled (8.7 mm)'], ['10', '10 mm'], ['12', 'Primary (12 mm)']], '7.1')]), ...when('kind', 'staff', [sel('staff', 'Staff height', [['7', 'Small (7 mm)'], ['8', 'Standard (8 mm)'], ['10', 'Large (10 mm)'], ['14', 'Beginner (14 mm)']], '8')]), col('color', 'Line colour', '#9ab8d8'), num('margin', 'Margin (mm)', 12, 0, 40), txt('title', 'Header text (optional)', ''), num('pages', 'Pages', 1, 1, 50), ...paperOpts()],
  run: (_s, o) => linedRun(o) });
async function linedRun(o: Record<string, unknown>): Promise<ToolOutput> { return out(Array.from({ length: Number(o.pages) }, () => P.paperPage({ paper: String(o.paper), landscape: L(o), kind: o.kind as P.PaperKind, spacing: Number(o.kind === 'staff' ? o.staff : o.rule), major: 0, color: String(o.color), margin: Number(o.margin), title: String(o.title || '') || undefined })), `${o.kind}-paper`); }
const hand = c(CAT, { id: 'x', name: 'Handwriting', description: '', input: 'none',
  options: [txt('trace', 'Text to trace (leave empty for blank guide lines)', 'The quick brown fox jumps over the lazy dog'), num('rows', 'Rows of tracing', 4, 0, 40), sel('xh', 'Letter size', [['4', 'Small (4 mm x-height)'], ['6', 'Medium (6 mm)'], ['8', 'Large (8 mm)'], ['11', 'Early years (11 mm)']], '6'), col('color', 'Guide colour', '#9ab8d8'), txt('title', 'Header', 'Name: ____________________   Date: __________'), num('pages', 'Pages', 1, 1, 30), ...paperOpts()],
  run: (_s, o) => handRun(o) });
async function handRun(o: Record<string, unknown>): Promise<ToolOutput> { return out(Array.from({ length: Number(o.pages) }, () => P.paperPage({ paper: String(o.paper), landscape: L(o), kind: 'handwriting', spacing: Number(o.xh), major: 0, color: String(o.color), margin: 12, title: String(o.title || '') || undefined, trace: String(o.trace || '') || undefined, lines: Number(o.rows) })), 'handwriting-practice'); }
const cal = c(CAT, { id: 'x', name: 'Calendar', description: '', input: 'none',
  options: [sel('layout', 'Layout', [['month', 'One month per page'], ['all', 'Whole year, a page per month'], ['year', 'Year at a glance (one page)']], 'month'), num('year', 'Year', new Date().getFullYear(), 1900, 2200), ...when('layout', 'month', [sel('month', 'Month', P.MONTHS.map((m, i) => [String(i), m] as [string, string]), String(new Date().getMonth()))]), sel('start', 'Week starts', [['1', 'Monday'], ['0', 'Sunday']], '1'), ...when('layout', ['month', 'all'], [chk('weeks', 'Show ISO week numbers', false)]), col('color', 'Accent colour', '#c0392b'), ...paperOpts(true)],
  run: (_s, o) => calRun(o) });
async function calRun(o: Record<string, unknown>): Promise<ToolOutput> { const base = { paper: String(o.paper), landscape: L(o), year: Number(o.year), weekStart: Number(o.start), color: String(o.color), weeks: !!o.weeks }; return out(o.layout === 'year' ? [P.calendarYearPage(base)] : (o.layout === 'all' ? P.MONTHS.map((_, i) => i) : [Number(o.month)]).map(m => P.calendarMonthPage({ ...base, month: m })), o.layout === 'month' ? `calendar-${o.year}-${String(Number(o.month) + 1).padStart(2, '0')}` : `calendar-${o.year}`); }
const tt = c(CAT, { id: 'x', name: 'Timetable', description: '', input: 'none',
  options: [txt('title', 'Title', 'Weekly timetable'), sel('days', 'Days', [['5', 'Monday – Friday'], ['6', 'Monday – Saturday'], ['7', 'Monday – Sunday']], '5'), txt('periods', 'Rows (comma-separated: periods, times or lessons)', '8:30, 9:30, 10:30, Break, 11:00, 12:00, Lunch, 1:30, 2:30'), col('color', 'Header colour', '#2f6f9f'), ...paperOpts(true)],
  run: (_s, o) => ttRun(o) });
async function ttRun(o: Record<string, unknown>): Promise<ToolOutput> { return out([P.timetablePage({ paper: String(o.paper), landscape: L(o), title: String(o.title), days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].slice(0, Number(o.days)), periods: String(o.periods).split(',').map(s => s.trim()).filter(Boolean), color: String(o.color) })], 'timetable'); }

export const printablePaper: ToolDef = combine({ id: 'printable-paper', name: 'Printable Paper, Calendars & Planners', icon: 'file', category: CAT, audience: 'consumer', modeLabel: 'Make',
  description: 'Print graph, dot, isometric, hex and polar grids, lined and Cornell notes, music staff paper, handwriting practice sheets, calendars for any month or year and weekly timetables — as vector PDF.',
  keywords: ['graph paper', 'dot grid', 'isometric paper', 'hex paper', 'lined paper', 'cornell notes', 'staff paper', 'music paper', 'handwriting worksheet', 'tracing worksheet', 'printable calendar', '2027 calendar', 'timetable template', 'weekly planner'] },
  [member('graph', 'Graph & dot paper', graph, 'Paper'), member('lined', 'Lined, Cornell & music paper', lined, 'Paper'), member('hand', 'Handwriting practice', hand, 'Paper'), member('cal', 'Calendar', cal, 'Planners'), member('tt', 'Timetable / weekly planner', tt, 'Planners')]);

// ── Puzzles ──────────────────────────────────────────────────────────────
const maze = c(CAT, { id: 'x', name: 'Maze', description: '', input: 'none',
  options: [sel('size', 'Difficulty', [['8', 'Very easy (8 × 8)'], ['12', 'Easy (12 × 12)'], ['20', 'Medium (20 × 20)'], ['30', 'Hard (30 × 30)'], ['45', 'Very hard (45 × 45)'], ['custom', 'Custom size']], '20'), ...when('size', 'custom', [num('w', 'Columns', 25, 3, 120), num('h', 'Rows', 25, 3, 160)]), num('count', 'Number of mazes', 1, 1, 50), chk('solution', 'Add answer pages', true), txt('title', 'Title', 'Find the way out!'), num('seed', 'Seed (0 = random; same seed, same maze)', 0, 0, 999999999), col('color', 'Accent colour', '#d9534f'), ...paperOpts()],
  run: (_s, o) => mazeRun(o) });
async function mazeRun(o: Record<string, unknown>): Promise<ToolOutput> {
  const seed = seedOf(o), w = o.size === 'custom' ? Number(o.w) : Number(o.size), h = o.size === 'custom' ? Number(o.h) : Math.round(Number(o.size) * (L(o) ? 0.72 : 1.35)), pages: P.Page[] = [], keys: P.Page[] = [];
  for (let i = 0; i < Number(o.count); i++) { const m = P.makeMaze(w, h, seed + i), base = { paper: String(o.paper), landscape: L(o), title: Number(o.count) > 1 ? `${o.title} (${i + 1})` : String(o.title), color: String(o.color) }; pages.push(P.mazePage(m, base)); if (o.solution) keys.push(P.mazePage(m, { ...base, title: `${base.title} — answer`, solution: P.solveMaze(m) })); }
  return out([...pages, ...keys], 'maze', `${w} × ${h} cells · seed ${seed}`);
}
const ws = c(CAT, { id: 'x', name: 'Word search', description: '', input: 'text', example: 'planet\nstar\ncomet\nmoon\norbit\ngalaxy\nrocket\nnebula\nasteroid\ngravity', placeholder: 'One word per line (or separated by commas)',
  options: [txt('title', 'Title', 'Word search'), num('size', 'Grid size', 15, 6, 30), sel('level', 'Difficulty', [['easy', 'Easy — across and down'], ['medium', 'Medium — plus diagonals'], ['hard', 'Hard — any direction, including backwards']], 'medium'), chk('key', 'Add an answer page', true), num('seed', 'Seed (0 = random)', 0, 0, 999999999), ...paperOpts()],
  run: (s, o) => wsRun(s, o) });
async function wsRun(s: string, o: Record<string, unknown>): Promise<ToolOutput> {
  const words = s.split(/[\n,;]+/).map(x => x.trim()).filter(Boolean); if (words.length < 2) throw new ToolError('Enter at least two words.');
  const seed = seedOf(o), r = P.wordSearch(words, Number(o.size), o.level as P.WsLevel, seed), base = { paper: String(o.paper), landscape: L(o), title: String(o.title), color: '#d9534f' };
  return out([P.wordSearchPage(r, base), ...(o.key ? [P.wordSearchPage(r, { ...base, key: true })] : [])], 'word-search', `${r.placed.length} words placed${r.skipped.length ? ` · could not fit: ${r.skipped.join(', ')} (try a bigger grid)` : ''} · seed ${seed}`);
}
const bingo = c(CAT, { id: 'x', name: 'Bingo', description: '', input: 'text', placeholder: 'Leave empty for 75-ball number bingo, or list at least 24 words or phrases, one per line',
  options: [txt('title', 'Title', 'BINGO'), num('count', 'Cards', 8, 1, 200), sel('per', 'Cards per page', [['1', '1'], ['2', '2'], ['4', '4']], '2'), chk('free', 'Free centre square', true), chk('header', 'B-I-N-G-O header', true), chk('caller', 'Add a caller sheet', true), num('seed', 'Seed (0 = random)', 0, 0, 999999999), col('color', 'Colour', '#2f6f9f'), ...paperOpts()],
  run: (s, o) => bingoRun(s, o) });
async function bingoRun(s: string, o: Record<string, unknown>): Promise<ToolOutput> {
  const words = s.split(/\n+/).map(x => x.trim()).filter(Boolean), need = o.free ? 24 : 25;
  if (words.length && words.length < need) throw new ToolError(`Word bingo needs at least ${need} words (you have ${words.length}).`);
  const seed = seedOf(o), cards = P.bingoCards(Number(o.count), seed, words.length ? words : undefined, !!o.free), per = Number(o.per), pages: P.Page[] = [];
  for (let i = 0; i < cards.length; i += per) pages.push(P.bingoPage(cards.slice(i, i + per), { paper: String(o.paper), landscape: L(o), title: String(o.title), color: String(o.color), header: !!o.header }));
  if (o.caller) { const items = words.length ? [...words].sort() : Array.from({ length: 75 }, (_, i) => `${'BINGO'[Math.floor(i / 15)]} ${i + 1}`); const [W, H] = P.pageSize(String(o.paper), L(o)), colsN = words.length ? 3 : 5, perCol = Math.ceil(items.length / colsN), cw = (W - 24) / colsN, lh = Math.min(7, (H - 40) / perCol); pages.push({ w: W, h: H, prims: [{ t: 'text', x: 12, y: 18, s: `${o.title} — caller sheet (tick each one as it is called)`, size: 5, bold: true, c: '#222222' }, ...items.map((it, i) => ({ t: 'text' as const, x: 12 + Math.floor(i / perCol) * cw, y: 30 + (i % perCol) * lh, s: `[  ] ${it}`, size: Math.min(3.8, lh * 0.6), c: '#222222' }))] }); }
  return out(pages, 'bingo-cards', `${cards.length} unique cards · seed ${seed}`);
}
const puzzleBase: ToolDef = combine({ id: 'puzzle-maker', name: 'Puzzle Maker: Mazes, Word Search & Bingo Cards', icon: 'dice', category: CAT, audience: 'consumer', modeLabel: 'Puzzle',
  description: 'Generate printable mazes of any difficulty, word searches from your own word list and unique bingo cards (numbers or words), each with answer pages or a caller sheet.',
  keywords: ['maze generator', 'word search maker', 'word find', 'bingo card generator', 'printable bingo', 'classroom puzzles', 'worksheet generator'] },
  [member('maze', 'Maze', maze), member('ws', 'Word search', ws), member('bingo', 'Bingo cards', bingo)]);
export const puzzleMaker = puzzleBase;

import { printTools2 } from './print2';
export const printTools: ToolDef[] = [printablePaper, puzzleMaker, ...printTools2];
