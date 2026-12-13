// Web-font container conversion: TTF/OTF (sfnt) ⇄ WOFF (zlib, done here) and ⇄ WOFF2 (Brotli + transforms, via the
// wawoff2 wasm build, loaded on demand). Also reads the font's names and metrics for an @font-face snippet.

export type FontKind = 'ttf' | 'otf' | 'woff' | 'woff2' | 'ttc';
export function sniffFont(b: Uint8Array): FontKind | null {
  const t = String.fromCharCode(b[0], b[1], b[2], b[3]);
  if (t === 'wOFF') return 'woff'; if (t === 'wOF2') return 'woff2'; if (t === 'OTTO') return 'otf'; if (t === 'ttcf') return 'ttc';
  if ((b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0) || t === 'true') return 'ttf';
  return null;
}
interface Table { tag: string; checksum: number; data: Uint8Array }
const tagOf = (d: DataView, o: number) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
const pad4 = (n: number) => (n + 3) & ~3;

export function readSfnt(b: Uint8Array): { flavor: number; tables: Table[] } {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), n = d.getUint16(4), tables: Table[] = [];
  for (let i = 0; i < n; i++) { const o = 12 + i * 16, off = d.getUint32(o + 8), len = d.getUint32(o + 12); if (off + len > b.length) throw new Error('The font file is truncated.'); tables.push({ tag: tagOf(d, o), checksum: d.getUint32(o + 4), data: b.subarray(off, off + len) }); }
  return { flavor: d.getUint32(0), tables };
}
export function writeSfnt(flavor: number, tables: Table[]): Uint8Array {
  const sorted = [...tables].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0)), n = sorted.length;
  const size = 12 + 16 * n + sorted.reduce((s, t) => s + pad4(t.data.length), 0), out = new Uint8Array(size), d = new DataView(out.buffer);
  let es = 0; while (1 << (es + 1) <= n) es++; const sr = (1 << es) * 16;
  d.setUint32(0, flavor); d.setUint16(4, n); d.setUint16(6, sr); d.setUint16(8, es); d.setUint16(10, n * 16 - sr);
  let off = 12 + 16 * n;
  sorted.forEach((t, i) => { const o = 12 + i * 16; for (let k = 0; k < 4; k++) d.setUint8(o + k, t.tag.charCodeAt(k)); d.setUint32(o + 4, t.checksum); d.setUint32(o + 8, off); d.setUint32(o + 12, t.data.length); out.set(t.data, off); off += pad4(t.data.length); });
  return out;
}
async function through(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const rs = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(data); c.close(); } }).pipeThrough(stream as unknown as TransformStream<Uint8Array, Uint8Array>);
  const parts: Uint8Array[] = []; const r = rs.getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); }
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
/** sfnt → WOFF 1.0 (each table zlib-compressed when that makes it smaller). */
export async function sfntToWoff(b: Uint8Array): Promise<Uint8Array> {
  const { flavor, tables } = readSfnt(b), sorted = [...tables].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0)), n = sorted.length;
  const comp = await Promise.all(sorted.map(async t => { const z = await through(t.data, new CompressionStream('deflate')); return z.length < t.data.length ? z : t.data; }));
  const size = 44 + 20 * n + comp.reduce((s, c) => s + pad4(c.length), 0), out = new Uint8Array(size), d = new DataView(out.buffer);
  const sfntSize = 12 + 16 * n + sorted.reduce((s, t) => s + pad4(t.data.length), 0);
  [0x77, 0x4f, 0x46, 0x46].forEach((c, i) => d.setUint8(i, c)); d.setUint32(4, flavor); d.setUint32(8, size); d.setUint16(12, n); d.setUint32(16, sfntSize); d.setUint16(20, 1);
  let off = 44 + 20 * n;
  sorted.forEach((t, i) => { const o = 44 + i * 20; for (let k = 0; k < 4; k++) d.setUint8(o + k, t.tag.charCodeAt(k)); d.setUint32(o + 4, off); d.setUint32(o + 8, comp[i].length); d.setUint32(o + 12, t.data.length); d.setUint32(o + 16, t.checksum); out.set(comp[i], off); off += pad4(comp[i].length); });
  return out;
}
/** WOFF 1.0 → sfnt. */
export async function woffToSfnt(b: Uint8Array): Promise<Uint8Array> {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), n = d.getUint16(12), tables: Table[] = [];
  for (let i = 0; i < n; i++) {
    const o = 44 + i * 20, off = d.getUint32(o + 4), cl = d.getUint32(o + 8), ol = d.getUint32(o + 12), raw = b.subarray(off, off + cl);
    const data = cl < ol ? await through(raw, new DecompressionStream('deflate')) : raw; if (data.length !== ol) throw new Error(`Table ${tagOf(d, o)} did not decompress to the expected size.`);
    tables.push({ tag: tagOf(d, o), checksum: d.getUint32(o + 16), data });
  }
  return writeSfnt(d.getUint32(4), tables);
}

export interface FontInfo { family: string; style: string; full: string; postscript: string; version: string; weight: number; italic: boolean; glyphs: number; unitsPerEm: number; tables: string[]; license: string }
export function fontInfo(sfnt: Uint8Array): FontInfo {
  const { tables } = readSfnt(sfnt), get = (t: string) => tables.find(x => x.tag === t)?.data, names: Record<number, string> = {};
  const name = get('name');
  if (name) {
    const d = new DataView(name.buffer, name.byteOffset, name.byteLength), count = d.getUint16(2), so = d.getUint16(4), score: Record<number, number> = {};
    for (let i = 0; i < count; i++) {
      const o = 6 + i * 12, pid = d.getUint16(o), eid = d.getUint16(o + 2), lid = d.getUint16(o + 4), nid = d.getUint16(o + 6), len = d.getUint16(o + 8), off = so + d.getUint16(o + 10);
      if (off + len > name.length) continue;
      const s = pid === 3 || pid === 0 ? (pid === 3 && eid !== 1 && eid !== 10 ? 0 : 3) + (lid === 0x409 ? 2 : 0) : pid === 1 && eid === 0 ? 1 : 0; if (!s || (score[nid] ?? -1) >= s) continue;
      const bytes = name.subarray(off, off + len); names[nid] = pid === 1 ? String.fromCharCode(...bytes) : String.fromCharCode(...Array.from({ length: len >> 1 }, (_, k) => (bytes[k * 2] << 8) | bytes[k * 2 + 1])); score[nid] = s;
    }
  }
  const os2 = get('OS/2'), head = get('head'), maxp = get('maxp'), dv = (x?: Uint8Array) => (x ? new DataView(x.buffer, x.byteOffset, x.byteLength) : null);
  const weight = os2 && os2.length > 6 ? dv(os2)!.getUint16(4) : 400, macStyle = head && head.length > 46 ? dv(head)!.getUint16(44) : 0, fsSel = os2 && os2.length > 64 ? dv(os2)!.getUint16(62) : 0;
  return { family: names[16] ?? names[1] ?? 'Unknown', style: names[17] ?? names[2] ?? 'Regular', full: names[4] ?? '', postscript: names[6] ?? '', version: (names[5] ?? '').replace(/^Version\s*/i, ''), weight, italic: !!(fsSel & 1) || !!(macStyle & 2), glyphs: maxp && maxp.length >= 6 ? dv(maxp)!.getUint16(4) : 0, unitsPerEm: head && head.length > 20 ? dv(head)!.getUint16(18) : 0, tables: tables.map(t => t.tag), license: (names[13] ?? names[14] ?? '').slice(0, 300) };
}
export function fontFaceCss(i: FontInfo, files: { url: string; format: string }[]): string {
  return `@font-face {\n  font-family: '${i.family.replace(/'/g, "\\'")}';\n  src: ${files.map(f => `url('${f.url}') format('${f.format}')`).join(',\n       ')};\n  font-weight: ${i.weight};\n  font-style: ${i.italic ? 'italic' : 'normal'};\n  font-display: swap;\n}`;
}
