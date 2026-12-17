// Printables: a tiny vector page model (millimetres, y down) shared by the SVG preview and the PDF writer, plus
// generators for graph/lined/handwriting/staff paper, calendars, timetables, mazes, word searches and bingo cards,
// and the classroom helpers (teams, seating, Secret Santa). Pure and seeded — unit-tested.

export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; c: string; dash?: number[] }
  | { t: 'rect'; x: number; y: number; w: number; h: number; sw?: number; stroke?: string; fill?: string }
  | { t: 'circle'; cx: number; cy: number; r: number; fill?: string; stroke?: string; sw?: number }
  | { t: 'text'; x: number; y: number; s: string; size: number; c?: string; bold?: boolean; anchor?: 'start' | 'middle' | 'end'; rot?: number }
  | { t: 'path'; d: string; w: number; c: string; fill?: string }
  /** A picture: `src` is a PNG or JPEG data URL, drawn stretched to the box (the caller keeps the aspect ratio). */
  | { t: 'image'; x: number; y: number; w: number; h: number; src: string };
export interface Page { w: number; h: number; prims: Prim[] }
export const PAPERS: Record<string, [number, number, string]> = { a4: [210, 297, 'A4'], letter: [215.9, 279.4, 'US Letter'], a5: [148, 210, 'A5'], legal: [215.9, 355.6, 'US Legal'], a3: [297, 420, 'A3'] };
export function pageSize(paper: string, landscape: boolean): [number, number] { const [w, h] = PAPERS[paper] ?? PAPERS.a4; return landscape ? [h, w] : [w, h]; }

export function rng(seed: number) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function shuffle<T>(a: T[], r: () => number): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

/** Clip the infinite line through (px,py) with direction (dx,dy) to a rectangle (Liang–Barsky). */
function clip(px: number, py: number, dx: number, dy: number, x0: number, y0: number, x1: number, y1: number): [number, number, number, number] | null {
  let t0 = -1e9, t1 = 1e9;
  for (const [p, q] of [[-dx, px - x0], [dx, x1 - px], [-dy, py - y0], [dy, y1 - py]] as const) { if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; } const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); }
  return t0 < t1 ? [px + t0 * dx, py + t0 * dy, px + t1 * dx, py + t1 * dy] : null;
}

// ══ Paper ══════════════════════════════════════════════════════════════════
export type PaperKind = 'square' | 'dot' | 'iso' | 'hex' | 'polar' | 'lined' | 'cornell' | 'staff' | 'handwriting';
export interface PaperOpts { paper: string; landscape: boolean; kind: PaperKind; spacing: number; major: number; color: string; margin: number; title?: string; trace?: string; lines?: number }
export function paperPage(o: PaperOpts): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = o.margin, P: Prim[] = [], c = o.color, s = Math.max(1, o.spacing), x0 = m, y0 = m + (o.title ? 8 : 0), x1 = W - m, y1 = H - m;
  const light = 0.15, heavy = 0.35;
  if (o.title) P.push({ t: 'text', x: m, y: m + 5, s: o.title, size: 4.5, bold: true, c: '#333333' });
  const lineH = (y: number, w = light, dash?: number[], cc = c) => P.push({ t: 'line', x1: x0, y1: y, x2: x1, y2: y, w, c: cc, dash });
  switch (o.kind) {
    case 'square': {
      const nx = Math.floor((x1 - x0) / s), ny = Math.floor((y1 - y0) / s), ox = x0 + ((x1 - x0) - nx * s) / 2, oy = y0 + ((y1 - y0) - ny * s) / 2;
      for (let i = 0; i <= nx; i++) P.push({ t: 'line', x1: ox + i * s, y1: oy, x2: ox + i * s, y2: oy + ny * s, w: o.major && i % o.major === 0 ? heavy : light, c });
      for (let j = 0; j <= ny; j++) P.push({ t: 'line', x1: ox, y1: oy + j * s, x2: ox + nx * s, y2: oy + j * s, w: o.major && j % o.major === 0 ? heavy : light, c });
      break;
    }
    case 'dot': { const nx = Math.floor((x1 - x0) / s), ny = Math.floor((y1 - y0) / s), ox = x0 + ((x1 - x0) - nx * s) / 2, oy = y0 + ((y1 - y0) - ny * s) / 2; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) P.push({ t: 'circle', cx: ox + i * s, cy: oy + j * s, r: o.major && i % o.major === 0 && j % o.major === 0 ? 0.45 : 0.3, fill: c }); break; }
    case 'iso': {
      const h = s * Math.sqrt(3) / 2; // vertical lines every h·2/√3… use triangle side s: verticals every h
      for (let x = x0; x <= x1 + 1e-6; x += h) P.push({ t: 'line', x1: x, y1: y0, x2: x, y2: y1, w: light, c });
      for (const dir of [1, -1]) { const dx = Math.cos(Math.PI / 6), dy = dir * Math.sin(Math.PI / 6), step = s; const span = (x1 - x0) + (y1 - y0) * 2; for (let k = -span; k <= span; k += step) { const seg = clip(x0, y0 + k, dx, dy, x0, y0, x1, y1); if (seg) P.push({ t: 'line', x1: seg[0], y1: seg[1], x2: seg[2], y2: seg[3], w: light, c }); } }
      break;
    }
    case 'hex': {
      const r = s, hw = Math.sqrt(3) * r, vh = 1.5 * r;
      for (let row = 0, cy = y0 + r; cy + r <= y1 + 1e-6; row++, cy += vh) for (let cx = x0 + hw / 2 + (row % 2 ? hw / 2 : 0); cx + hw / 2 <= x1 + 1e-6; cx += hw) {
        const pts = Array.from({ length: 6 }, (_, k) => [cx + r * Math.cos(Math.PI / 6 + (k * Math.PI) / 3), cy + r * Math.sin(Math.PI / 6 + (k * Math.PI) / 3)]);
        P.push({ t: 'path', d: `M${pts.map(p => p.map(v => v.toFixed(2)).join(' ')).join(' L')} Z`, w: light, c });
      }
      break;
    }
    case 'polar': {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.min(x1 - x0, y1 - y0) / 2;
      for (let r = s, i = 1; r <= R + 1e-6; r += s, i++) P.push({ t: 'circle', cx, cy, r, stroke: c, sw: o.major && i % o.major === 0 ? heavy : light });
      for (let a = 0; a < 360; a += 15) P.push({ t: 'line', x1: cx, y1: cy, x2: cx + R * Math.cos((a * Math.PI) / 180), y2: cy - R * Math.sin((a * Math.PI) / 180), w: a % 90 === 0 ? heavy : light, c });
      break;
    }
    case 'lined': { P.push({ t: 'line', x1: x0 + 20, y1: y0, x2: x0 + 20, y2: y1, w: 0.3, c: '#e06666' }); for (let y = y0 + s * 2; y <= y1 + 1e-6; y += s) lineH(y, 0.2); break; }
    case 'cornell': {
      const cue = (x1 - x0) * 0.3, sum = (y1 - y0) * 0.2, ly = y1 - sum;
      P.push({ t: 'line', x1: x0 + cue, y1: y0, x2: x0 + cue, y2: ly, w: heavy, c }, { t: 'line', x1: x0, y1: ly, x2: x1, y2: ly, w: heavy, c });
      for (let y = y0 + s; y < ly - 1; y += s) P.push({ t: 'line', x1: x0 + cue + 3, y1: y, x2: x1, y2: y, w: light, c });
      P.push({ t: 'text', x: x0 + 1, y: y0 + 4, s: 'Cues / questions', size: 3, c: '#888888' }, { t: 'text', x: x0 + cue + 4, y: y0 + 4, s: 'Notes', size: 3, c: '#888888' }, { t: 'text', x: x0 + 1, y: ly + 5, s: 'Summary', size: 3, c: '#888888' });
      break;
    }
    case 'staff': { const gap = s / 4, staffH = s, between = s * 1.6; for (let y = y0 + 4; y + staffH <= y1 + 1e-6; y += staffH + between) for (let k = 0; k < 5; k++) lineH(y + k * gap, 0.2, undefined, '#333333'); break; }
    case 'handwriting': {
      // one row = ascender, dashed midline, baseline, descender; s is the x-height
      const xh = s, row = xh * 4 + 2; let i = 0;
      for (let y = y0 + xh; y + xh * 2 <= y1 + 1e-6; y += row, i++) {
        lineH(y, 0.25, undefined, '#555555'); lineH(y + xh, 0.15, [1.2, 1.2], c); lineH(y + xh * 2, 0.3, undefined, '#555555'); lineH(y + xh * 3, 0.12, [0.4, 1], c);
        if (o.trace && (o.lines ?? 0) > i) P.push({ t: 'text', x: x0 + 1, y: y + xh * 2, s: o.trace, size: (xh * 2) / 0.718, c: '#c4c4c4' });
      }
      break;
    }
  }
  return { w: W, h: H, prims: P };
}

// ══ Calendars & timetables ═════════════════════════════════════════════════
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Weeks of a month as rows of day numbers (0 = blank), starting on `weekStart` (0 Sunday, 1 Monday). */
export function monthGrid(year: number, month: number, weekStart = 1): number[][] {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay(), days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate(), lead = (first - weekStart + 7) % 7, cells = [...Array(lead).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  return Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));
}
export function isoWeek(y: number, m: number, d: number): number { const t = new Date(Date.UTC(y, m, d)), day = t.getUTCDay() || 7; t.setUTCDate(d + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((+t - +y0) / 86400000 + 1) / 7); }
export function calendarMonthPage(o: { paper: string; landscape: boolean; year: number; month: number; weekStart: number; color: string; weeks?: boolean; holidays?: Record<string, string> }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = 12, P: Prim[] = [], g = monthGrid(o.year, o.month, o.weekStart), top = m + 16, cw = (W - 2 * m) / 7, head = 7, ch = (H - top - m - head) / g.length;
  P.push({ t: 'text', x: m, y: m + 9, s: MONTHS[o.month], size: 11, bold: true, c: o.color }, { t: 'text', x: W - m, y: m + 9, s: String(o.year), size: 11, c: '#555555', anchor: 'end' });
  for (let k = 0; k < 7; k++) P.push({ t: 'text', x: m + k * cw + cw / 2, y: top + 5, s: DOW[(k + o.weekStart) % 7], size: 3.2, bold: true, c: '#555555', anchor: 'middle' });
  g.forEach((row, r) => row.forEach((d, k) => {
    const x = m + k * cw, y = top + head + r * ch, wkend = [0, 6].includes((k + o.weekStart) % 7);
    P.push({ t: 'rect', x, y, w: cw, h: ch, sw: 0.25, stroke: '#999999', fill: d ? (wkend ? '#f4f4f4' : undefined) : '#fafafa' });
    if (d) { P.push({ t: 'text', x: x + 2, y: y + 5.5, s: String(d), size: 4.2, bold: true, c: wkend ? o.color : '#222222' }); const key = `${String(o.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; if (o.holidays?.[key]) P.push({ t: 'text', x: x + 2, y: y + ch - 2.5, s: o.holidays[key], size: 2.4, c: o.color }); }
    if (o.weeks && k === 0) { const day = row.find(Boolean) ?? 1; P.push({ t: 'text', x: x + cw - 1.5, y: y + 4.5, s: `W${isoWeek(o.year, o.month, day)}`, size: 2.3, c: '#999999', anchor: 'end' }); }
  }));
  return { w: W, h: H, prims: P };
}
export function calendarYearPage(o: { paper: string; landscape: boolean; year: number; weekStart: number; color: string }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = 12, P: Prim[] = [], cols = o.landscape ? 4 : 3, rows = 12 / cols, top = m + 16, bw = (W - 2 * m) / cols, bh = (H - top - m) / rows;
  P.push({ t: 'text', x: W / 2, y: m + 10, s: String(o.year), size: 12, bold: true, c: o.color, anchor: 'middle' });
  for (let mo = 0; mo < 12; mo++) {
    const bx = m + (mo % cols) * bw, by = top + Math.floor(mo / cols) * bh, cw = (bw - 6) / 7, g = monthGrid(o.year, mo, o.weekStart), rh = Math.min(cw * 0.9, (bh - 14) / 6);
    P.push({ t: 'text', x: bx + 3, y: by + 5, s: MONTHS[mo], size: 4, bold: true, c: o.color });
    for (let k = 0; k < 7; k++) P.push({ t: 'text', x: bx + 3 + k * cw + cw / 2, y: by + 10, s: DOW[(k + o.weekStart) % 7][0], size: 2.6, c: '#777777', anchor: 'middle' });
    g.forEach((row, r) => row.forEach((d, k) => { if (d) P.push({ t: 'text', x: bx + 3 + k * cw + cw / 2, y: by + 10 + (r + 1) * rh, s: String(d), size: 2.8, c: [0, 6].includes((k + o.weekStart) % 7) ? o.color : '#222222', anchor: 'middle' }); }));
  }
  return { w: W, h: H, prims: P };
}
export function timetablePage(o: { paper: string; landscape: boolean; title: string; days: string[]; periods: string[]; color: string }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = 12, P: Prim[] = [], top = m + 14, lw = 26, cw = (W - 2 * m - lw) / o.days.length, hh = 9, rh = (H - top - m - hh) / Math.max(1, o.periods.length);
  P.push({ t: 'text', x: m, y: m + 8, s: o.title, size: 8, bold: true, c: o.color });
  P.push({ t: 'rect', x: m, y: top, w: W - 2 * m, h: hh, fill: o.color });
  o.days.forEach((d, k) => P.push({ t: 'text', x: m + lw + k * cw + cw / 2, y: top + 6, s: d, size: 3.6, bold: true, c: '#ffffff', anchor: 'middle' }));
  o.periods.forEach((p, r) => { const y = top + hh + r * rh; P.push({ t: 'rect', x: m, y, w: lw, h: rh, sw: 0.25, stroke: '#999999', fill: '#f4f4f4' }, { t: 'text', x: m + 2, y: y + 5, s: p, size: 3, bold: true, c: '#333333' }); o.days.forEach((_, k) => P.push({ t: 'rect', x: m + lw + k * cw, y, w: cw, h: rh, sw: 0.25, stroke: '#999999' })); });
  return { w: W, h: H, prims: P };
}

// ══ Mazes ══════════════════════════════════════════════════════════════════
/** Perfect maze by recursive backtracking. walls[y][x] = [top, right, bottom, left]. */
export function makeMaze(w: number, h: number, seed: number): boolean[][][] {
  const r = rng(seed), walls = Array.from({ length: h }, () => Array.from({ length: w }, () => [true, true, true, true])), seen = Array.from({ length: h }, () => Array(w).fill(false)), st: [number, number][] = [[0, 0]]; seen[0][0] = true;
  const D: [number, number, number, number][] = [[0, -1, 0, 2], [1, 0, 1, 3], [0, 1, 2, 0], [-1, 0, 3, 1]];
  while (st.length) {
    const [x, y] = st[st.length - 1], opts = D.filter(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny][nx]; });
    if (!opts.length) { st.pop(); continue; }
    const [dx, dy, a, b] = opts[Math.floor(r() * opts.length)]; walls[y][x][a] = false; walls[y + dy][x + dx][b] = false; seen[y + dy][x + dx] = true; st.push([x + dx, y + dy]);
  }
  walls[0][0][3] = false; walls[h - 1][w - 1][1] = false; // entrance left, exit right
  return walls;
}
export function solveMaze(walls: boolean[][][]): [number, number][] {
  const h = walls.length, w = walls[0].length, prev = new Map<number, number>(), q = [0]; prev.set(0, -1);
  const D: [number, number, number][] = [[0, -1, 0], [1, 0, 1], [0, 1, 2], [-1, 0, 3]];
  while (q.length) { const id = q.shift()!, x = id % w, y = (id / w) | 0; if (x === w - 1 && y === h - 1) break; for (const [dx, dy, k] of D) { const nx = x + dx, ny = y + dy, nid = ny * w + nx; if (!walls[y][x][k] && nx >= 0 && ny >= 0 && nx < w && ny < h && !prev.has(nid)) { prev.set(nid, id); q.push(nid); } } }
  const path: [number, number][] = []; for (let id = h * w - 1; id !== -1 && id !== undefined; id = prev.get(id)!) path.unshift([id % w, (id / w) | 0]);
  return path;
}
export function mazePage(walls: boolean[][][], o: { paper: string; landscape: boolean; title: string; solution?: [number, number][]; color: string }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = 15, h = walls.length, w = walls[0].length, top = m + 12, cell = Math.min((W - 2 * m) / w, (H - top - m) / h), ox = (W - cell * w) / 2, oy = top, P: Prim[] = [], lw = Math.max(0.35, Math.min(0.9, cell * 0.12));
  P.push({ t: 'text', x: W / 2, y: m + 6, s: o.title, size: 6, bold: true, c: '#222222', anchor: 'middle' });
  // merge collinear wall segments into one path for a compact PDF
  let d = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = walls[y][x], X = ox + x * cell, Y = oy + y * cell; if (c[0]) d += `M${X.toFixed(2)} ${Y.toFixed(2)}H${(X + cell).toFixed(2)}`; if (c[3]) d += `M${X.toFixed(2)} ${Y.toFixed(2)}V${(Y + cell).toFixed(2)}`; if (y === h - 1 && c[2]) d += `M${X.toFixed(2)} ${(Y + cell).toFixed(2)}H${(X + cell).toFixed(2)}`; if (x === w - 1 && c[1]) d += `M${(X + cell).toFixed(2)} ${Y.toFixed(2)}V${(Y + cell).toFixed(2)}`; }
  P.push({ t: 'path', d, w: lw, c: '#111111' });
  P.push({ t: 'text', x: ox - 2, y: oy + cell * 0.7, s: 'Start', size: Math.min(3.5, cell * 0.8), c: o.color, anchor: 'end' }, { t: 'text', x: ox + w * cell + 2, y: oy + (h - 0.3) * cell, s: 'Finish', size: Math.min(3.5, cell * 0.8), c: o.color });
  if (o.solution) P.push({ t: 'path', d: o.solution.map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + (x + 0.5) * cell).toFixed(2)} ${(oy + (y + 0.5) * cell).toFixed(2)}`).join(''), w: Math.max(0.5, cell * 0.25), c: o.color });
  return { w: W, h: H, prims: P };
}

// ══ Word search ════════════════════════════════════════════════════════════
export type WsLevel = 'easy' | 'medium' | 'hard';
const DIRS: Record<WsLevel, [number, number][]> = { easy: [[1, 0], [0, 1]], medium: [[1, 0], [0, 1], [1, 1], [1, -1]], hard: [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]] };
export function wordSearch(words: string[], size: number, level: WsLevel, seed: number): { grid: string[][]; placed: { word: string; x: number; y: number; dx: number; dy: number }[]; skipped: string[] } {
  const r = rng(seed), grid: string[][] = Array.from({ length: size }, () => Array(size).fill('')), placed: { word: string; x: number; y: number; dx: number; dy: number }[] = [], skipped: string[] = [];
  const clean = [...new Set(words.map(w => w.toUpperCase().replace(/[^A-Z]/g, '')).filter(w => w.length >= 2))].sort((a, b) => b.length - a.length);
  for (const word of clean) {
    if (word.length > size) { skipped.push(word); continue; }
    let ok = false;
    for (let tries = 0; tries < 400 && !ok; tries++) {
      const [dx, dy] = DIRS[level][Math.floor(r() * DIRS[level].length)], x = Math.floor(r() * size), y = Math.floor(r() * size), ex = x + dx * (word.length - 1), ey = y + dy * (word.length - 1);
      if (ex < 0 || ey < 0 || ex >= size || ey >= size) continue;
      if ([...word].every((ch, i) => { const g = grid[y + dy * i][x + dx * i]; return !g || g === ch; })) { [...word].forEach((ch, i) => (grid[y + dy * i][x + dx * i] = ch)); placed.push({ word, x, y, dx, dy }); ok = true; }
    }
    if (!ok) skipped.push(word);
  }
  const fillFrom = placed.map(p => p.word).join('') || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const row of grid) for (let i = 0; i < size; i++) if (!row[i]) row[i] = r() < 0.5 ? fillFrom[Math.floor(r() * fillFrom.length)] : AZ[Math.floor(r() * 26)];
  return { grid, placed, skipped };
}
export function wordSearchPage(ws: ReturnType<typeof wordSearch>, o: { paper: string; landscape: boolean; title: string; key?: boolean; color: string }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = 15, n = ws.grid.length, listRows = Math.ceil(ws.placed.length / 3), cell = Math.min((W - 2 * m) / n, (H - m * 2 - 16 - listRows * 6.5 - 6) / n), ox = (W - cell * n) / 2, oy = m + 14, P: Prim[] = [];
  P.push({ t: 'text', x: W / 2, y: m + 6, s: o.title + (o.key ? ' — answers' : ''), size: 6, bold: true, c: '#222222', anchor: 'middle' });
  P.push({ t: 'rect', x: ox - 1, y: oy - 1, w: cell * n + 2, h: cell * n + 2, sw: 0.4, stroke: '#333333' });
  if (o.key) for (const p of ws.placed) P.push({ t: 'line', x1: ox + (p.x + 0.5) * cell, y1: oy + (p.y + 0.5) * cell, x2: ox + (p.x + p.dx * (p.word.length - 1) + 0.5) * cell, y2: oy + (p.y + p.dy * (p.word.length - 1) + 0.5) * cell, w: cell * 0.7, c: '#ffe08a' });
  ws.grid.forEach((row, y) => row.forEach((ch, x) => P.push({ t: 'text', x: ox + (x + 0.5) * cell, y: oy + (y + 0.5) * cell + cell * 0.22, s: ch, size: cell * 0.62, c: '#111111', anchor: 'middle' })));
  const sorted = ws.placed.map(p => p.word).sort(), colW = (W - 2 * m) / 3, ly = oy + cell * n + 10;
  sorted.forEach((w, i) => P.push({ t: 'text', x: m + (i % 3) * colW + 4, y: ly + Math.floor(i / 3) * 6.5, s: w, size: 3.8, c: '#222222' }));
  return { w: W, h: H, prims: P };
}

// ══ Bingo ══════════════════════════════════════════════════════════════════
/** 75-ball cards (B 1–15, I 16–30, …) or cards from a word list; centre square free. */
export function bingoCards(count: number, seed: number, words?: string[], free = true): string[][][] {
  const r = rng(seed);
  return Array.from({ length: count }, () => {
    if (words && words.length) { const pick = shuffle(words, r).slice(0, free ? 24 : 25); const cells = [...pick]; if (free) cells.splice(12, 0, 'FREE'); return Array.from({ length: 5 }, (_, i) => cells.slice(i * 5, i * 5 + 5)); }
    const cols = Array.from({ length: 5 }, (_, c) => shuffle(Array.from({ length: 15 }, (_, i) => String(c * 15 + i + 1)), r).slice(0, 5));
    if (free) cols[2][2] = 'FREE';
    return Array.from({ length: 5 }, (_, row) => cols.map(col => col[row]));
  });
}
export function bingoPage(cards: string[][][], o: { paper: string; landscape: boolean; title: string; color: string; header: boolean }): Page {
  const [W, H] = pageSize(o.paper, o.landscape), m = 12, P: Prim[] = [], per = cards.length, cols = per > 1 && (o.landscape || per > 2) ? 2 : 1, rows = Math.ceil(per / cols), bw = (W - 2 * m) / cols, bh = (H - 2 * m) / rows;
  cards.forEach((card, i) => {
    const bx = m + (i % cols) * bw, by = m + Math.floor(i / cols) * bh, cell = Math.min((bw - 10) / 5, (bh - 22) / 5), ox = bx + (bw - cell * 5) / 2, oy = by + 14 + (o.header ? cell * 0.7 : 0) - (o.header ? 0 : 0);
    P.push({ t: 'text', x: bx + bw / 2, y: by + 8, s: o.title, size: Math.min(7, cell * 0.35), bold: true, c: o.color, anchor: 'middle' });
    if (o.header) 'BINGO'.split('').forEach((L, k) => { P.push({ t: 'rect', x: ox + k * cell, y: oy - cell * 0.7, w: cell, h: cell * 0.7, fill: o.color }); P.push({ t: 'text', x: ox + (k + 0.5) * cell, y: oy - cell * 0.18, s: L, size: cell * 0.42, bold: true, c: '#ffffff', anchor: 'middle' }); });
    card.forEach((row, y) => row.forEach((v, x) => {
      P.push({ t: 'rect', x: ox + x * cell, y: oy + y * cell, w: cell, h: cell, sw: 0.4, stroke: '#333333', fill: v === 'FREE' ? '#f2f2f2' : undefined });
      const long = v.length > 6, sz = /^\d+$/.test(v) ? cell * 0.4 : Math.min(cell * 0.22, (cell * 1.6) / Math.max(4, v.length));
      if (long && v.includes(' ')) { const words = v.split(' '), half = Math.ceil(words.length / 2); [words.slice(0, half).join(' '), words.slice(half).join(' ')].forEach((ln, k) => P.push({ t: 'text', x: ox + (x + 0.5) * cell, y: oy + (y + 0.5) * cell + (k ? sz * 0.9 : -sz * 0.15), s: ln, size: sz, c: '#111111', anchor: 'middle' })); }
      else P.push({ t: 'text', x: ox + (x + 0.5) * cell, y: oy + (y + 0.5) * cell + sz * 0.35, s: v, size: sz, bold: v === 'FREE', c: '#111111', anchor: 'middle' });
    }));
  });
  return { w: W, h: H, prims: P };
}

// ══ Classroom helpers ══════════════════════════════════════════════════════
export const parseNames = (s: string) => [...new Set(s.split(/[\n,;]+/).map(x => x.trim()).filter(Boolean))];
export function makeTeams(names: string[], n: number, seed: number, by: 'teams' | 'size' = 'teams'): string[][] {
  const sh = shuffle(names, rng(seed)), k = by === 'size' ? Math.max(1, Math.ceil(names.length / Math.max(1, n))) : Math.max(1, Math.min(n, names.length)), out: string[][] = Array.from({ length: k }, () => []);
  sh.forEach((x, i) => out[i % k].push(x)); return out;
}
/** Secret Santa: a derangement where nobody draws themselves or an excluded person (e.g. their partner). */
export function secretSanta(names: string[], exclusions: [string, string][], seed: number): [string, string][] | null {
  if (names.length < 2) return null; const r = rng(seed), bad = new Set(exclusions.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  for (let attempt = 0; attempt < 2000; attempt++) { const t = shuffle(names, r); if (names.every((n, i) => n !== t[i] && !bad.has(`${n}|${t[i]}`))) return names.map((n, i) => [n, t[i]]); }
  return null;
}
export function seating(names: string[], rows: number, cols: number, seed: number): (string | null)[][] { const sh = shuffle(names, rng(seed)); return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => sh[r * cols + c] ?? null)); }
/** Single-elimination bracket: pad to a power of two with byes, standard seeding (1 v n, 2 v n-1 …). */
export function bracketSeeds(n: number): number[] { let s = [1]; while (s.length < n) { const m = s.length * 2 + 1; s = s.flatMap(x => [x, m - x]); } return s; }

// ══ Rendering ══════════════════════════════════════════════════════════════
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function pageToSvg(p: Page, width?: number): string {
  const body = p.prims.map(q => {
    switch (q.t) {
      case 'line': return `<line x1="${q.x1.toFixed(2)}" y1="${q.y1.toFixed(2)}" x2="${q.x2.toFixed(2)}" y2="${q.y2.toFixed(2)}" stroke="${q.c}" stroke-width="${q.w}"${q.dash ? ` stroke-dasharray="${q.dash.join(' ')}"` : ''} stroke-linecap="round"/>`;
      case 'rect': return `<rect x="${q.x.toFixed(2)}" y="${q.y.toFixed(2)}" width="${q.w.toFixed(2)}" height="${q.h.toFixed(2)}" fill="${q.fill ?? 'none'}"${q.stroke ? ` stroke="${q.stroke}" stroke-width="${q.sw ?? 0.3}"` : ''}/>`;
      case 'circle': return `<circle cx="${q.cx.toFixed(2)}" cy="${q.cy.toFixed(2)}" r="${q.r}" fill="${q.fill ?? 'none'}"${q.stroke ? ` stroke="${q.stroke}" stroke-width="${q.sw ?? 0.3}"` : ''}/>`;
      case 'text': return `<text x="${q.x.toFixed(2)}" y="${q.y.toFixed(2)}" font-size="${q.size.toFixed(2)}" font-family="Helvetica, Arial, sans-serif"${q.bold ? ' font-weight="700"' : ''} fill="${q.c ?? '#000'}"${q.anchor && q.anchor !== 'start' ? ` text-anchor="${q.anchor}"` : ''}${q.rot ? ` transform="rotate(${q.rot} ${q.x.toFixed(2)} ${q.y.toFixed(2)})"` : ''}>${esc(q.s)}</text>`;
      case 'image': return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(q.src) ? `<image href="${q.src}" x="${q.x.toFixed(2)}" y="${q.y.toFixed(2)}" width="${q.w.toFixed(2)}" height="${q.h.toFixed(2)}" preserveAspectRatio="none"/>` : '';
      case 'path': return `<path d="${q.d}" fill="${q.fill ?? 'none'}" stroke="${q.c}" stroke-width="${q.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.w} ${p.h}"${width ? ` width="${width}"` : ` width="${p.w}mm" height="${p.h}mm"`}><rect width="${p.w}" height="${p.h}" fill="#fff"/>${body}</svg>`;
}
