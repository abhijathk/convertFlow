// 3D & making maths: mesh statistics (volume, area, watertightness), G-code parsing, heightmap → STL
// (lithophanes and reliefs), binary/ASCII STL writing and 3D-print costing. Pure functions — unit-tested.

// ══ Mesh statistics ════════════════════════════════════════════════════════
/** Stats for a triangle soup (positions: x,y,z per vertex, 3 vertices per triangle; optional index). */
export function meshStats(pos: ArrayLike<number>, index?: ArrayLike<number> | null) {
  const n = index ? index.length / 3 : pos.length / 9, V = (i: number) => (index ? index[i] : i);
  let vol = 0, area = 0, minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const edges = new Map<string, number>(), key = (i: number) => `${pos[i * 3].toFixed(5)},${pos[i * 3 + 1].toFixed(5)},${pos[i * 3 + 2].toFixed(5)}`;
  for (let t = 0; t < n; t++) {
    const a = V(t * 3), b = V(t * 3 + 1), c = V(t * 3 + 2);
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2], bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2], cx = pos[c * 3], cy = pos[c * 3 + 1], cz = pos[c * 3 + 2];
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    for (const [x, y, z] of [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
    if (n <= 400000) { const ka = key(a), kb = key(b), kc = key(c); for (const [p, q] of [[ka, kb], [kb, kc], [kc, ka]]) { const e = p < q ? `${p}|${q}` : `${q}|${p}`; edges.set(e, (edges.get(e) ?? 0) + 1); } }
  }
  let open = 0, nonManifold = 0; for (const c of edges.values()) { if (c === 1) open++; else if (c > 2) nonManifold++; }
  return { triangles: n, volume: Math.abs(vol), area, size: [maxX - minX, maxY - minY, maxZ - minZ] as [number, number, number], min: [minX, minY, minZ] as [number, number, number], openEdges: open, nonManifold, watertight: n <= 400000 ? open === 0 && nonManifold === 0 : null, inverted: vol < 0 };
}

// ══ STL writing ════════════════════════════════════════════════════════════
export function stlBinary(pos: ArrayLike<number>, name = 'convertFlow'): Uint8Array {
  const n = pos.length / 9, buf = new ArrayBuffer(84 + n * 50), d = new DataView(buf), head = `binary STL from ${name}`.slice(0, 79);
  for (let i = 0; i < head.length; i++) d.setUint8(i, head.charCodeAt(i) & 0x7f);
  d.setUint32(80, n, true); let o = 84;
  for (let t = 0; t < n; t++) {
    const p = t * 9, ux = pos[p + 3] - pos[p], uy = pos[p + 4] - pos[p + 1], uz = pos[p + 5] - pos[p + 2], vx = pos[p + 6] - pos[p], vy = pos[p + 7] - pos[p + 1], vz = pos[p + 8] - pos[p + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    d.setFloat32(o, nx, true); d.setFloat32(o + 4, ny, true); d.setFloat32(o + 8, nz, true); o += 12;
    for (let k = 0; k < 9; k++) { d.setFloat32(o, pos[p + k], true); o += 4; }
    d.setUint16(o, 0, true); o += 2;
  }
  return new Uint8Array(buf);
}
/** Parse binary or ASCII STL into a flat position array. */
export function parseStl(b: Uint8Array): Float32Array {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length >= 84) { const n = d.getUint32(80, true); if (84 + n * 50 === b.length) { const out = new Float32Array(n * 9); for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) out[t * 9 + k] = d.getFloat32(84 + t * 50 + 12 + k * 4, true); return out; } }
  const txt = new TextDecoder().decode(b), v = [...txt.matchAll(/vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g)].flatMap(m => [+m[1], +m[2], +m[3]]);
  if (!v.length || v.length % 9) throw new Error('This is not a valid STL file.');
  return Float32Array.from(v);
}

// ══ Heightmap → STL (lithophane / relief) ══════════════════════════════════
export interface HeightOpts { widthMm: number; minMm: number; maxMm: number; invert: boolean; base: number; border: number; mirror?: boolean }
/**
 * Build a closed solid from a grey image (0–255, w×h): top surface follows the heights, flat bottom at z=0,
 * side walls all round. For a lithophane `invert` makes dark pixels thick. Optional raised border frame.
 */
export function heightmapMesh(gray: Uint8Array | Uint8ClampedArray, w: number, h: number, o: HeightOpts): Float32Array {
  const bw = o.border > 0 ? Math.max(1, Math.round((o.border / o.widthMm) * w)) : 0, W = w + bw * 2, H = h + bw * 2, step = o.widthMm / (w + bw * 2 - 1);
  const z = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ix = x - bw, iy = y - bw; if (ix < 0 || iy < 0 || ix >= w || iy >= h) { z[y * W + x] = o.maxMm + o.base; continue; }
    const g = gray[iy * w + (o.mirror ? w - 1 - ix : ix)] / 255, t = o.invert ? 1 - g : g;
    z[y * W + x] = o.base + o.minMm + t * (o.maxMm - o.minMm);
  }
  const tris: number[] = [], X = (x: number) => x * step, Y = (y: number) => (H - 1 - y) * step; // image top = +Y
  const quad = (a: number[], b: number[], c: number[], d: number[]) => tris.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const p = (xx: number, yy: number) => [X(xx), Y(yy), z[yy * W + xx]];
    quad(p(x, y + 1), p(x + 1, y + 1), p(x + 1, y), p(x, y)); // top, normal +Z
  }
  const xs = X(W - 1), ys = Y(0);
  // bottom: a fan through every perimeter vertex so its edges meet the side walls exactly (no T-junctions)
  const ring: [number, number][] = [];
  for (let x = 0; x < W - 1; x++) ring.push([X(x), 0]);
  for (let y = H - 1; y > 0; y--) ring.push([xs, Y(y)]);
  for (let x = W - 1; x > 0; x--) ring.push([X(x), ys]);
  for (let y = 0; y < H - 1; y++) ring.push([0, Y(y)]);
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; tris.push(xs / 2, ys / 2, 0, q[0], q[1], 0, p[0], p[1], 0); }
  for (let x = 0; x < W - 1; x++) { // front (y = H-1 → Y=0) and back (y = 0 → Y=ys)
    quad([X(x), 0, 0], [X(x + 1), 0, 0], [X(x + 1), 0, z[(H - 1) * W + x + 1]], [X(x), 0, z[(H - 1) * W + x]]);
    quad([X(x + 1), ys, 0], [X(x), ys, 0], [X(x), ys, z[x]], [X(x + 1), ys, z[x + 1]]);
  }
  for (let y = 0; y < H - 1; y++) { // left (x=0) and right
    quad([0, Y(y), 0], [0, Y(y + 1), 0], [0, Y(y + 1), z[(y + 1) * W]], [0, Y(y), z[y * W]]);
    quad([xs, Y(y + 1), 0], [xs, Y(y), 0], [xs, Y(y), z[y * W + W - 1]], [xs, Y(y + 1), z[(y + 1) * W + W - 1]]);
  }
  return Float32Array.from(tris);
}

// ══ G-code ═════════════════════════════════════════════════════════════════
export interface GMove { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; e: number; f: number; travel: boolean; layer: number; type: string }
export interface GResult { moves: GMove[]; layers: number[]; filamentMm: number; timeS: number; bounds: [number, number, number, number, number, number]; slicer: string; meta: Record<string, string> }
export function parseGcode(src: string): GResult {
  let x = 0, y = 0, z = 0, e = 0, f = 1800, absXYZ = true, absE = true, type = '', layer = -1, lastZ = NaN, filament = 0, time = 0;
  const moves: GMove[] = [], layers: number[] = [], meta: Record<string, string> = {}; let slicer = '';
  const B = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const raw of src.split('\n')) {
    const ci = raw.indexOf(';'), comment = ci >= 0 ? raw.slice(ci + 1).trim() : '', line = (ci >= 0 ? raw.slice(0, ci) : raw).trim().toUpperCase();
    if (comment) {
      const t = comment.match(/^TYPE:\s*(.+)$/i) ?? comment.match(/^feature\s+(.+)$/i); if (t) type = t[1].trim().toLowerCase();
      if (!slicer) { const s = comment.match(/generated (?:by|with) ([\w .-]+?)(?: \d|$)/i) ?? comment.match(/^(PrusaSlicer|SuperSlicer|OrcaSlicer|Cura_SteamEngine|Simplify3D|BambuStudio)/i); if (s) slicer = s[1].trim(); }
      const kv = comment.match(/^(filament used \[mm\]|filament used \[g\]|estimated printing time \(normal mode\)|filament_diameter|layer_height|nozzle_diameter|Filament used|TIME|PRINT\.TIME)\s*[:=]\s*(.+)$/i); if (kv) meta[kv[1].toLowerCase()] = kv[2].trim();
    }
    if (!line) continue;
    const cmd = line.match(/^([GM]\d+)/)?.[1]; if (!cmd) continue;
    const arg = (k: string) => { const m = line.match(new RegExp(`${k}(-?\\d*\\.?\\d+)`)); return m ? parseFloat(m[1]) : undefined; };
    if (cmd === 'G90') { absXYZ = true; absE = true; } else if (cmd === 'G91') { absXYZ = false; absE = false; } else if (cmd === 'M82') absE = true; else if (cmd === 'M83') absE = false;
    else if (cmd === 'G92') { const ne = arg('E'); if (ne !== undefined) e = ne; const nx = arg('X'), ny = arg('Y'), nz = arg('Z'); if (nx !== undefined) x = nx; if (ny !== undefined) y = ny; if (nz !== undefined) z = nz; }
    else if (cmd === 'G28') { x = 0; y = 0; z = 0; }
    else if (cmd === 'G0' || cmd === 'G1' || cmd === 'G00' || cmd === 'G01' || cmd === 'G2' || cmd === 'G3' || cmd === 'G02' || cmd === 'G03') {
      const nx = arg('X'), ny = arg('Y'), nz = arg('Z'), ne = arg('E'), nf = arg('F');
      if (nf !== undefined) f = nf;
      const tx = nx === undefined ? x : absXYZ ? nx : x + nx, ty = ny === undefined ? y : absXYZ ? ny : y + ny, tz = nz === undefined ? z : absXYZ ? nz : z + nz;
      const de = ne === undefined ? 0 : absE ? ne - e : ne; if (ne !== undefined) e = absE ? ne : e + ne;
      const dist = Math.hypot(tx - x, ty - y, tz - z), extruding = de > 0 && (tx !== x || ty !== y);
      if (dist > 0 || de !== 0) time += (dist > 0 ? dist : Math.abs(de)) / Math.max(1, f / 60);
      if (de > 0) filament += de;
      if (extruding) {
        if (tz !== lastZ) { layer++; layers.push(tz); lastZ = tz; }
        for (const [px, py, pz] of [[x, y, z], [tx, ty, tz]]) { B[0] = Math.min(B[0], px); B[1] = Math.min(B[1], py); B[2] = Math.min(B[2], pz); B[3] = Math.max(B[3], px); B[4] = Math.max(B[4], py); B[5] = Math.max(B[5], pz); }
      }
      if (dist > 0) moves.push({ x0: x, y0: y, z0: z, x1: tx, y1: ty, z1: tz, e: Math.max(0, de), f, travel: !extruding, layer: Math.max(0, layer), type: extruding ? type || 'extrude' : 'travel' });
      x = tx; y = ty; z = tz;
    }
  }
  return { moves, layers, filamentMm: filament, timeS: time, bounds: B as GResult['bounds'], slicer, meta };
}
/** Filament length (mm) → mass (g) for a diameter (mm) and density (g/cm³). */
export const filamentGrams = (mm: number, dia = 1.75, density = 1.24) => (Math.PI * (dia / 2) ** 2 * mm / 1000) * density;
export const DENSITY: Record<string, number> = { PLA: 1.24, PETG: 1.27, ABS: 1.04, ASA: 1.07, TPU: 1.21, 'Nylon (PA)': 1.14, PC: 1.2, 'Resin (standard)': 1.12 };

// ══ Print cost ═════════════════════════════════════════════════════════════
export interface CostIn { grams: number; spoolPrice: number; spoolGrams: number; hours: number; watts: number; kwhPrice: number; printerPrice: number; printerLifeHours: number; maintenancePerHour: number; failPct: number; labourHours: number; labourRate: number; markupPct: number }
export function printCost(i: CostIn) {
  const material = (i.grams / Math.max(1, i.spoolGrams)) * i.spoolPrice, energy = (i.watts / 1000) * i.hours * i.kwhPrice, wear = (i.printerLifeHours > 0 ? i.printerPrice / i.printerLifeHours : 0) * i.hours + i.maintenancePerHour * i.hours;
  const base = material + energy + wear, failure = base * (i.failPct / 100), labour = i.labourHours * i.labourRate, cost = base + failure + labour, price = cost * (1 + i.markupPct / 100);
  return { material, energy, wear, failure, labour, cost, price, profit: price - cost };
}
