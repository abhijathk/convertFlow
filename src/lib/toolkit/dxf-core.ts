// Minimal ASCII DXF reader → vector geometry → SVG path data. Handles the entities found in most 2D drawings:
// LINE, CIRCLE, ARC, ELLIPSE, LWPOLYLINE/POLYLINE (with bulges), SPLINE (control polygon), POINT, TEXT/MTEXT and INSERT blocks.
export interface Pt { x: number; y: number }
export type Shape =
  | { t: 'path'; d: Pt[][]; closed: boolean[]; bulges?: number[][]; layer: string; color: number }
  | { t: 'circle'; c: Pt; r: number; layer: string; color: number }
  | { t: 'arc'; c: Pt; r: number; a0: number; a1: number; layer: string; color: number }
  | { t: 'ellipse'; c: Pt; rx: number; ry: number; rot: number; a0: number; a1: number; layer: string; color: number }
  | { t: 'text'; p: Pt; h: number; rot: number; text: string; layer: string; color: number }
  | { t: 'point'; p: Pt; layer: string; color: number };
export interface Dxf { shapes: Shape[]; layers: Map<string, { color: number; count: number }>; bounds: { minX: number; minY: number; maxX: number; maxY: number } | null; counts: Record<string, number>; units?: number }

type Pair = [number, string];
function pairs(text: string): Pair[] { const l = text.replace(/\r\n?/g, '\n').split('\n'), out: Pair[] = []; for (let i = 0; i + 1 < l.length; i += 2) { const c = parseInt(l[i].trim(), 10); if (Number.isNaN(c)) continue; out.push([c, l[i + 1].trim()]); } return out; }
const num = (v: string) => parseFloat(v);
const ACI = ['#ffffff', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ffffff', '#808080', '#c0c0c0'];
export const aciColor = (n: number, dark = false): string => (n <= 0 || n > 255 ? (dark ? '#ffffff' : '#000000') : n === 7 ? (dark ? '#ffffff' : '#000000') : n < ACI.length ? ACI[n] : `hsl(${(n * 37) % 360},70%,${dark ? 62 : 38}%)`);

interface Ent { type: string; layer: string; color: number; g: Pair[] }
function readEntities(p: Pair[], i: number): { ents: Ent[]; next: number } {
  const ents: Ent[] = []; let cur: Ent | null = null;
  for (; i < p.length; i++) { const [c, v] = p[i]; if (c === 0) { if (v === 'ENDSEC' || v === 'ENDBLK') { if (cur) ents.push(cur); return { ents, next: i }; } if (cur) ents.push(cur); cur = { type: v, layer: '0', color: 256, g: [] }; } else if (cur) { if (c === 8) cur.layer = v; else if (c === 62) cur.color = parseInt(v, 10); cur.g.push([c, v]); } }
  if (cur) ents.push(cur); return { ents, next: i };
}
const rot = (pt: Pt, deg: number, s: Pt, o: Pt): Pt => { const a = (deg * Math.PI) / 180, x = pt.x * s.x, y = pt.y * s.y; return { x: o.x + x * Math.cos(a) - y * Math.sin(a), y: o.y + x * Math.sin(a) + y * Math.cos(a) }; };

export function parseDxf(text: string): Dxf {
  if (/^AutoCAD Binary DXF/.test(text.slice(0, 30))) throw new Error('This is a binary DXF. Save it as ASCII DXF from your CAD program and try again.');
  const p = pairs(text); if (p.length < 4) throw new Error('This does not look like a DXF file.');
  const layerColors = new Map<string, number>(), blocks = new Map<string, { base: Pt; ents: Ent[] }>(); let main: Ent[] = [], units: number | undefined;
  for (let i = 0; i < p.length; i++) {
    if (p[i][0] === 9 && p[i][1] === '$INSUNITS' && p[i + 1]) units = parseInt(p[i + 1][1], 10);
    if (p[i][0] === 2 && p[i][1] === 'LAYER' && p[i - 1]?.[0] === 0 && p[i - 1][1] === 'TABLE') { for (let j = i; j < p.length && !(p[j][0] === 0 && p[j][1] === 'ENDTAB'); j++) if (p[j][0] === 0 && p[j][1] === 'LAYER') { let name = '', col = 7; for (let k = j + 1; k < p.length && p[k][0] !== 0; k++) { if (p[k][0] === 2) name = p[k][1]; if (p[k][0] === 62) col = Math.abs(parseInt(p[k][1], 10)); } layerColors.set(name, col); } }
    if (p[i][0] === 0 && p[i][1] === 'SECTION' && p[i + 1]?.[1] === 'ENTITIES') main = readEntities(p, i + 2).ents;
    if (p[i][0] === 0 && p[i][1] === 'SECTION' && p[i + 1]?.[1] === 'BLOCKS') { let j = i + 2; while (j < p.length && !(p[j][0] === 0 && p[j][1] === 'ENDSEC')) { if (p[j][0] === 0 && p[j][1] === 'BLOCK') { let name = '', base = { x: 0, y: 0 }, k = j + 1; for (; k < p.length && p[k][0] !== 0; k++) { if (p[k][0] === 2) name = p[k][1]; if (p[k][0] === 10) base.x = num(p[k][1]); if (p[k][0] === 20) base.y = num(p[k][1]); } const r = readEntities(p, k); blocks.set(name, { base, ents: r.ents.filter(e => e.type !== 'ENDBLK') }); j = r.next + 1; } else j++; } }
  }
  if (!main.length && !blocks.size) throw new Error('No drawing entities were found in this DXF (it may use only 3D solids or an unsupported structure).');
  const shapes: Shape[] = [], counts: Record<string, number> = {};
  const colorOf = (e: Ent, inherit: number) => (e.color === 256 ? (inherit !== 256 && inherit > 0 ? inherit : layerColors.get(e.layer) ?? 7) : e.color === 0 ? inherit : Math.abs(e.color));
  const emit = (ents: Ent[], tf: (p: Pt) => Pt, scaleLen: number, dRot: number, inherit: number, depth: number) => {
    for (let ei = 0; ei < ents.length; ei++) {
      const e = ents[ei], one = (c: number, d = 0) => { const f = e.g.find(x => x[0] === c); return f ? num(f[1]) : d; }, col = colorOf(e, inherit), layer = e.layer;
      const pt = (cx: number, cy: number): Pt => tf({ x: one(cx), y: one(cy) }); counts[e.type] = (counts[e.type] ?? 0) + 1;
      switch (e.type) {
        case 'LINE': shapes.push({ t: 'path', d: [[pt(10, 20), pt(11, 21)]], closed: [false], layer, color: col }); break;
        case 'CIRCLE': shapes.push({ t: 'circle', c: pt(10, 20), r: one(40) * scaleLen, layer, color: col }); break;
        case 'ARC': shapes.push({ t: 'arc', c: pt(10, 20), r: one(40) * scaleLen, a0: one(50) + dRot, a1: one(51) + dRot, layer, color: col }); break;
        case 'ELLIPSE': { const mx = one(11), my = one(21), rx = Math.hypot(mx, my) * scaleLen, ratio = one(40, 1); shapes.push({ t: 'ellipse', c: pt(10, 20), rx, ry: rx * ratio, rot: (Math.atan2(my, mx) * 180) / Math.PI + dRot, a0: one(41, 0), a1: one(42, Math.PI * 2), layer, color: col }); break; }
        case 'LWPOLYLINE': { const xs = e.g.filter(x => x[0] === 10).map(x => num(x[1])), ys = e.g.filter(x => x[0] === 20).map(x => num(x[1])), pts = xs.map((x, k) => tf({ x, y: ys[k] ?? 0 })), closed = (one(70) & 1) === 1; if (pts.length > 1) { const bl: number[] = []; let idx = -1; for (const [c, val] of e.g) { if (c === 10) { idx++; bl[idx] = 0; } else if (c === 42 && idx >= 0) bl[idx] = num(val); } shapes.push({ t: 'path', d: [pts], closed: [closed], bulges: [bl], layer, color: col }); } break; }
        case 'POLYLINE': { const pts: Pt[] = [], bl: number[] = []; const closed = (one(70) & 1) === 1; let k = ei + 1; for (; k < ents.length && ents[k].type !== 'SEQEND'; k++) if (ents[k].type === 'VERTEX') { const g = ents[k].g, f = (c: number) => { const q = g.find(x => x[0] === c); return q ? num(q[1]) : 0; }; pts.push(tf({ x: f(10), y: f(20) })); bl.push(f(42)); } ei = k; if (pts.length > 1) shapes.push({ t: 'path', d: [pts], closed: [closed], bulges: [bl], layer, color: col }); break; }
        case 'SPLINE': { const xs = e.g.filter(x => x[0] === 10).map(x => num(x[1])), ys = e.g.filter(x => x[0] === 20).map(x => num(x[1])), fx = e.g.filter(x => x[0] === 11).map(x => num(x[1])), fy = e.g.filter(x => x[0] === 21).map(x => num(x[1])), src = fx.length >= 2 ? fx.map((x, k) => ({ x, y: fy[k] })) : xs.map((x, k) => ({ x, y: ys[k] })); if (src.length > 1) shapes.push({ t: 'path', d: [src.map(tf)], closed: [false], layer, color: col }); break; }
        case 'POINT': shapes.push({ t: 'point', p: pt(10, 20), layer, color: col }); break;
        case 'TEXT': case 'MTEXT': { const raw = e.g.filter(x => x[0] === 3 || x[0] === 1).map(x => x[1]).join(''), text = raw.replace(/\\P/g, '\n').replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}]/g, '').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[cC]/g, 'Ø').replace(/\\U\+([0-9A-F]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); if (text.trim()) shapes.push({ t: 'text', p: pt(10, 20), h: Math.max(one(40, 2.5), 0.01) * scaleLen, rot: one(50) + dRot, text, layer, color: col }); break; }
        case 'INSERT': { const b = blocks.get(e.g.find(x => x[0] === 2)?.[1] ?? ''); if (!b || depth > 8) break; const sx = one(41, 1), sy = one(42, one(41, 1)), a = one(50), o = { x: one(10), y: one(20) }, base = b.base; const cols = Math.max(1, one(70, 1)), rows = Math.max(1, one(71, 1)), dc = one(44), dr = one(45); for (let r = 0; r < Math.min(rows, 200); r++) for (let c = 0; c < Math.min(cols, 200); c++) emit(b.ents, q => tf(rot({ x: q.x - base.x, y: q.y - base.y }, a, { x: sx, y: sy }, { x: o.x + c * dc, y: o.y + r * dr })), scaleLen * Math.abs(sx), dRot + a, col, depth + 1); break; }
        default: counts[e.type]--; if (!counts[e.type]) delete counts[e.type];
      }
    }
  };
  emit(main, q => q, 1, 0, 256, 0);
  const layers = new Map<string, { color: number; count: number }>(); for (const s of shapes) { const l = layers.get(s.layer) ?? { color: s.color, count: 0 }; l.count++; layers.set(s.layer, l); }
  return { shapes, layers, bounds: boundsOf(shapes), counts, units };
}
const arcPts = (c: Pt, r: number, a0: number, a1: number): Pt[] => { let d = a1 - a0; while (d <= 0) d += 360; const n = Math.max(8, Math.ceil(d / 6)); return Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + (d * i) / n) * Math.PI) / 180; return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }; }); };
function boundsOf(shapes: Shape[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity; const add = (p: Pt) => { if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y; if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y; };
  for (const s of shapes) { if (s.t === 'path') s.d.forEach(pl => pl.forEach(add)); else if (s.t === 'circle') { add({ x: s.c.x - s.r, y: s.c.y - s.r }); add({ x: s.c.x + s.r, y: s.c.y + s.r }); } else if (s.t === 'arc') arcPts(s.c, s.r, s.a0, s.a1).forEach(add); else if (s.t === 'ellipse') { const m = Math.max(s.rx, s.ry); add({ x: s.c.x - m, y: s.c.y - m }); add({ x: s.c.x + m, y: s.c.y + m }); } else if (s.t === 'text') { add(s.p); add({ x: s.p.x + s.h * s.text.length * 0.6, y: s.p.y + s.h }); } else add(s.p); }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}
const f = (n: number) => +n.toFixed(3);
/** Bulge segment between two points as an SVG arc command (y already flipped, so the sweep flips too). */
function bulgeArc(a: Pt, b: Pt, bulge: number): string { const d = Math.hypot(b.x - a.x, b.y - a.y), r = (d * (1 + bulge * bulge)) / (4 * Math.abs(bulge)); return `A${f(r)} ${f(r)} 0 ${Math.abs(bulge) > 1 ? 1 : 0} ${bulge > 0 ? 0 : 1} ${f(b.x)} ${f(b.y)}`; }
export interface View { width: number; height: number; tf: (p: Pt) => Pt; scale: number }
export function makeView(b: NonNullable<Dxf['bounds']>, targetW: number, margin = 0.04): View { const w = Math.max(b.maxX - b.minX, 1e-6), h = Math.max(b.maxY - b.minY, 1e-6), pad = Math.max(w, h) * margin, scale = targetW / (w + pad * 2); return { width: (w + pad * 2) * scale, height: (h + pad * 2) * scale, scale, tf: p => ({ x: (p.x - b.minX + pad) * scale, y: (b.maxY - p.y + pad) * scale }) }; }
/** Path data (SVG syntax, y down) for a shape in view space; text is returned separately. */
export function shapePath(s: Shape, v: View): string {
  const T = v.tf;
  switch (s.t) {
    case 'path': return s.d.map((pl, i) => { const P = pl.map(T), bl = s.bulges?.[i] ?? []; let d = `M${f(P[0].x)} ${f(P[0].y)}`; for (let k = 1; k < P.length; k++) d += bl[k - 1] ? bulgeArc(P[k - 1], P[k], bl[k - 1]) : `L${f(P[k].x)} ${f(P[k].y)}`; if (s.closed[i]) d += bl[P.length - 1] ? bulgeArc(P[P.length - 1], P[0], bl[P.length - 1]) + 'Z' : 'Z'; return d; }).join('');
    case 'circle': { const c = T(s.c), r = s.r * v.scale; return `M${f(c.x - r)} ${f(c.y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`; }
    case 'arc': { const P = arcPts(s.c, s.r, s.a0, s.a1).map(T), r = s.r * v.scale, a = P[0], b = P[P.length - 1]; let d = s.a1 - s.a0; while (d <= 0) d += 360; return `M${f(a.x)} ${f(a.y)}A${f(r)} ${f(r)} 0 ${d > 180 ? 1 : 0} 0 ${f(b.x)} ${f(b.y)}`; }
    case 'ellipse': { let d = s.a1 - s.a0; while (d <= 0) d += Math.PI * 2; const n = Math.max(16, Math.ceil((d / (Math.PI * 2)) * 72)), cr = Math.cos((s.rot * Math.PI) / 180), sr = Math.sin((s.rot * Math.PI) / 180), pts = Array.from({ length: n + 1 }, (_, i) => { const t = s.a0 + (d * i) / n, x = s.rx * Math.cos(t), y = s.ry * Math.sin(t); return T({ x: s.c.x + x * cr - y * sr, y: s.c.y + x * sr + y * cr }); }); return pts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`).join(''); }
    case 'point': { const p = T(s.p); return `M${f(p.x - 2)} ${f(p.y)}h4M${f(p.x)} ${f(p.y - 2)}v4`; }
    default: return '';
  }
}
const esc = (s: string) => s.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));
export function toSvg(d: Dxf, o: { width?: number; dark?: boolean; mono?: boolean; hidden?: Set<string>; lineWidth?: number; bg?: string } = {}): string {
  if (!d.bounds) throw new Error('The drawing is empty.'); const v = makeView(d.bounds, o.width ?? 1200), lw = o.lineWidth ?? 1.2, out: string[] = [];
  const colorFor = (n: number) => (o.mono ? (o.dark ? '#fff' : '#000') : aciColor(n, o.dark));
  for (const s of d.shapes) { if (o.hidden?.has(s.layer)) continue; if (s.t === 'text') { const p = v.tf(s.p), h = s.h * v.scale; out.push(`<text x="${f(p.x)}" y="${f(p.y)}" font-size="${f(h)}" font-family="Helvetica,Arial,sans-serif" fill="${colorFor(s.color)}" transform="rotate(${f(-s.rot)} ${f(p.x)} ${f(p.y)})">${s.text.split('\n').map((l, i) => `<tspan x="${f(p.x)}" dy="${i ? f(h * 1.2) : 0}">${esc(l)}</tspan>`).join('')}</text>`); continue; } out.push(`<path d="${shapePath(s, v)}" fill="none" stroke="${colorFor(s.color)}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"/>`); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(v.width)} ${f(v.height)}" width="${f(v.width)}" height="${f(v.height)}">${o.bg ? `<rect width="100%" height="100%" fill="${o.bg}"/>` : ''}${out.join('')}</svg>`;
}
