// A small ZIP reader for office/e-book containers (DOCX, ODT, EPUB…): stored and deflated entries, using the
// platform DecompressionStream. Archives with encryption or ZIP64 are rejected with a clear message.

export interface ZipEntry { name: string; method: number; size: number; packed: number; offset: number }
const MAX_ENTRY = 128 * 1024 * 1024;
const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

export function zipEntries(b: Uint8Array): ZipEntry[] {
  let eocd = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This is not a ZIP-based file (no central directory found).');
  const count = u16(b, eocd + 10); let p = u32(b, eocd + 16); if (p === 0xffffffff) throw new Error('ZIP64 archives are not supported here.');
  if (count > 20000) throw new Error("Too many ZIP entries.");
  const out: ZipEntry[] = [], dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (p + 46 > eocd || u32(b, p) !== 0x02014b50) throw new Error('The ZIP directory is damaged.');
    const flags = u16(b, p + 8), method = u16(b, p + 10), packed = u32(b, p + 20), size = u32(b, p + 24), nl = u16(b, p + 28), el = u16(b, p + 30), cl = u16(b, p + 32), offset = u32(b, p + 42);
    if (p + 46 + nl + el + cl > eocd || offset + 30 > eocd || packed === 0xffffffff || size === 0xffffffff)
      throw new Error('Invalid or unsupported ZIP entry.');
    if (flags & 1) throw new Error('This file is password-protected.');
    out.push({ name: dec.decode(b.subarray(p + 46, p + 46 + nl)), method, size, packed, offset }); p += 46 + nl + el + cl;
  }
  return out;
}
export async function zipRead(b: Uint8Array, e: ZipEntry): Promise<Uint8Array> {
  if (u32(b, e.offset) !== 0x04034b50) throw new Error(`Entry ${e.name} is damaged.`);
  const start = e.offset + 30 + u16(b, e.offset + 26) + u16(b, e.offset + 28), data = b.subarray(start, start + e.packed);
  if (e.size > MAX_ENTRY || e.packed > MAX_ENTRY) throw new Error('ZIP entry exceeds 128 MiB.');
  if (start + e.packed > b.length || (e.method === 0 && e.size !== e.packed))
    throw new Error('Invalid ZIP entry size.');
  if (e.method === 0) return data.slice();
  if (e.method !== 8) throw new Error(`Entry ${e.name} uses an unsupported compression method (${e.method}).`);
  const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(data.slice()); c.close(); } }).pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  const reader = stream.getReader();
  const output = new Uint8Array(e.size);
  let used = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (used + value.byteLength > output.length) {
        void reader.cancel().catch(() => {});
        throw new Error('ZIP entry exceeds its declared size.');
      }
      output.set(value, used);
      used += value.byteLength;
    }
    if (used !== e.size) throw new Error('Incomplete ZIP entry.');
    return output;
  } finally {
    reader.releaseLock();
  }
}
/** Open a ZIP container and read entries by name (case-sensitive, with a case-insensitive fallback). */
export async function openZip(bytes: Uint8Array) {
  const entries = zipEntries(bytes), byName = new Map(entries.map(e => [e.name, e]));
  const find = (name: string) => byName.get(name) ?? entries.find(e => e.name.toLowerCase() === name.toLowerCase());
  return {
    entries,
    has: (name: string) => !!find(name),
    bytes: async (name: string) => { const e = find(name); if (!e) throw new Error(`${name} is missing from the file.`); return zipRead(bytes, e); },
    text: async (name: string) => { const e = find(name); if (!e) throw new Error(`${name} is missing from the file.`); return new TextDecoder().decode(await zipRead(bytes, e)); },
  };
}
