// Minimal TAR reader/writer (ustar + PAX path extension; reads GNU long names) and gzip helpers.
export interface TarEntry { name: string; data: Uint8Array; mtime?: number; mode?: number }
const enc = new TextEncoder(), dec = new TextDecoder();
const pad = (n: number) => (512 - (n % 512)) % 512;
const octal = (v: number, len: number) => v.toString(8).padStart(len - 1, '0') + '\0';
function field(buf: Uint8Array, off: number, len: number, s: string) { const b = enc.encode(s); buf.set(b.subarray(0, len), off); }
function header(name: string, size: number, mtime: number, mode: number, type: string, prefix = ''): Uint8Array {
  const h = new Uint8Array(512); field(h, 0, 100, name); field(h, 100, 8, octal(mode, 8)); field(h, 108, 8, octal(0, 8)); field(h, 116, 8, octal(0, 8)); field(h, 124, 12, octal(size, 12)); field(h, 136, 12, octal(mtime, 12));
  h.fill(0x20, 148, 156); field(h, 156, 1, type); field(h, 257, 6, 'ustar\0'); field(h, 263, 2, '00'); field(h, 345, 155, prefix);
  let sum = 0; for (const b of h) sum += b; field(h, 148, 8, sum.toString(8).padStart(6, '0') + '\0 '); return h;
}
const paxRecord = (k: string, v: string) => { const body = ` ${k}=${v}\n`; let len = enc.encode(body).length + 1; for (;;) { const s = `${len}${body}`, l = enc.encode(s).length; if (l === len) return enc.encode(s); len = l; } };
/** Split a path into ustar prefix/name when it fits, else return null (needs a PAX header). */
function splitPath(p: string): { prefix: string; name: string } | null {
  if (enc.encode(p).length <= 100) return { prefix: '', name: p };
  const parts = p.split('/'); for (let i = 1; i < parts.length; i++) { const prefix = parts.slice(0, i).join('/'), name = parts.slice(i).join('/'); if (enc.encode(prefix).length <= 155 && enc.encode(name).length <= 100) return { prefix, name }; } return null;
}
export function buildTar(entries: TarEntry[]): Uint8Array {
  const chunks: Uint8Array[] = []; let total = 0; const push = (u: Uint8Array) => { chunks.push(u); total += u.length; };
  for (const e of entries) {
    const path = e.name.replace(/^\/+/, ''), mtime = Math.floor((e.mtime ?? Date.now()) / 1000), mode = e.mode ?? 0o644, sp = splitPath(path);
    if (!sp || /[^\x00-\x7f]/.test(path)) { const rec = paxRecord('path', path); push(header('PaxHeader/' + path.slice(-80).replace(/[^\x20-\x7e]/g, '_'), rec.length, mtime, 0o644, 'x')); push(rec); push(new Uint8Array(pad(rec.length))); }
    const s = sp && !/[^\x00-\x7f]/.test(path) ? sp : { prefix: '', name: path.slice(-99).replace(/[^\x20-\x7e]/g, '_') };
    push(header(s.name, e.data.length, mtime, mode, '0', s.prefix)); push(e.data); push(new Uint8Array(pad(e.data.length)));
  }
  push(new Uint8Array(1024)); const out = new Uint8Array(total); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}
export interface TarItem { name: string; data: Uint8Array; type: string; mtime: number; mode: number }
const str = (b: Uint8Array, off: number, len: number) => { let e = off; while (e < off + len && b[e] !== 0) e++; return dec.decode(b.subarray(off, e)); };
export function parseTar(bytes: Uint8Array): { items: TarItem[]; skipped: number } {
  const items: TarItem[] = []; let off = 0, skipped = 0, longName = '', pax: Record<string, string> = {};
  while (off + 512 <= bytes.length) {
    const h = bytes.subarray(off, off + 512); if (h.every(b => b === 0)) break;
    const stored = parseInt(str(h, 148, 8).trim() || '0', 8); let sum = 0; for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 0x20 : h[i];
    if (stored !== sum) throw new Error('This is not a valid TAR file (header checksum mismatch).');
    const size = h[124] & 0x80 ? Number(new DataView(h.buffer, h.byteOffset + 124, 12).getBigUint64(4)) : parseInt(str(h, 124, 12).trim() || '0', 8), type = String.fromCharCode(h[156] || 48), prefix = str(h, 345, 155);
    let name = (prefix && str(h, 257, 5) === 'ustar' ? prefix + '/' : '') + str(h, 0, 100); const mtime = parseInt(str(h, 136, 12).trim() || '0', 8), mode = parseInt(str(h, 100, 8).trim() || '0', 8);
    off += 512; const data = bytes.subarray(off, off + size); if (off + size > bytes.length) throw new Error('The TAR file is truncated.'); off += size + pad(size);
    if (type === 'L') { longName = dec.decode(data).replace(/\0+$/, ''); continue; }
    if (type === 'x' || type === 'g') { if (type === 'x') { pax = {}; let p = 0; const t = dec.decode(data); const raw = data; while (p < raw.length) { const sp = raw.indexOf(0x20, p), len = parseInt(dec.decode(raw.subarray(p, sp)), 10); if (!(len > 0) || sp < 0) break; const rec = dec.decode(raw.subarray(sp + 1, p + len - 1)), eq = rec.indexOf('='); if (eq > 0) pax[rec.slice(0, eq)] = rec.slice(eq + 1); p += len; } void t; } continue; }
    if (longName) { name = longName; longName = ''; } if (pax.path) { name = pax.path; pax = {}; }
    if (type === '0' || type === '\0' || type === '7') items.push({ name, data: data.slice(), type: '0', mtime, mode }); else if (type !== '5') skipped++;
  }
  return { items, skipped };
}
// Caps (de)compressed output so a small crafted stream (a "decompression bomb") cannot exhaust the tab's memory.
export const MAX_STREAM = 1024 * 1024 * 1024;
async function pipe(data: Uint8Array, t: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const src = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(data); c.close(); } }), reader = src.pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>).getReader(), parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; if (n > MAX_STREAM) { void reader.cancel().catch(() => {}); throw new Error('The decompressed data exceeds 1 GiB.'); } }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
export const gzip = (data: Uint8Array) => pipe(data, new CompressionStream('gzip'));
export const gunzip = (data: Uint8Array) => pipe(data, new DecompressionStream('gzip'));
export const streamCompress = (data: Uint8Array, fmt: 'gzip' | 'deflate' | 'deflate-raw') => pipe(data, new CompressionStream(fmt));
export const streamDecompress = (data: Uint8Array, fmt: 'gzip' | 'deflate' | 'deflate-raw') => pipe(data, new DecompressionStream(fmt));
export const isGzip = (b: Uint8Array) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;
