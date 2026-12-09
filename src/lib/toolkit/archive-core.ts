// Archive engine: 7-Zip (WASM) for 7z, ZIP, TAR, GZIP, BZIP2, XZ, WIM and extraction of RAR, CAB, ISO, ARJ, CPIO, DEB, RPM, DMG and many more;
// Brotli and Zstandard (WASM) and the browser's own streams for zlib / deflate.
import { ToolError } from './define';

export interface Entry { name: string; data: Uint8Array }
type Z = import('7z-wasm').SevenZipModule;
const MAX_TOTAL = 1.5 * 1024 * 1024 * 1024;

interface Job { z: Z; log: string[]; err: string[] }
async function engine(): Promise<Job> {
  const [{ default: SevenZip }, wasm] = await Promise.all([import('7z-wasm'), import('7z-wasm/7zz.wasm?url')]), log: string[] = [], err: string[] = [];
  const z = await SevenZip({ locateFile: (f: string) => (f.endsWith('.wasm') ? wasm.default : f), print: (l: string) => log.push(l), printErr: (l: string) => { log.push(l); err.push(l); } });
  return { z, log, err };
}
/** 7-Zip's WASM build reports failures on stderr rather than via an exit code, so look there (and catch aborts). */
function exec(j: Job, args: string[]): number {
  const before = j.err.length;
  try { j.z.callMain(args); } catch (e) { const st = (e as { status?: number }).status; if (typeof st === 'number' && st !== 0) return st; if (typeof st !== 'number') { j.err.push(`ERROR: ${(e as Error)?.message || 'aborted'}`); return 2; } }
  return j.err.slice(before).some(l => /ERROR|Cannot|Can not|E_FAIL|Unsupported|Wrong password|Unexpected end|Headers Error|CRC Failed|Data Error/i.test(l)) ? 2 : 0;
}
const mkdirp = (z: Z, dir: string) => { let cur = ''; for (const p of dir.split('/').filter(Boolean)) { cur += '/' + p; try { z.FS.mkdir(cur); } catch { /* exists */ } } };
function put(z: Z, path: string, data: Uint8Array) { mkdirp(z, path.slice(0, path.lastIndexOf('/'))); const s = z.FS.open(path, 'w+'); z.FS.write(s, data, 0, data.length); z.FS.close(s); }
function walk(z: Z, dir: string, base = dir): Entry[] {
  const out: Entry[] = []; for (const n of z.FS.readdir(dir)) { if (n === '.' || n === '..') continue; const p = `${dir}/${n}`, st = z.FS.stat(p); if (z.FS.isDir(st.mode)) out.push(...walk(z, p, base)); else out.push({ name: p.slice(base.length + 1), data: z.FS.readFile(p) }); }
  return out;
}
const clean = (n: string) => n.replace(/\\/g, '/').replace(/^\/+/, '').split('/').filter(p => p && p !== '.' && p !== '..').join('/');
const safe = (n: string) => n.replace(/[^\w.\- ()+,]/g, '_') || 'file';
function explain(j: Job, code: number): ToolError {
  const t = j.err.join('\n') + '\n' + j.log.join('\n');
  if (/wrong password|can not open encrypted|cannot open encrypted|data error in encrypted/i.test(t)) return new ToolError('This archive is password-protected. Enter the password and try again (or the password you entered is wrong).');
  if (/can not open the file as archive|is not supported archive|unsupported/i.test(t)) return new ToolError('This does not look like a supported archive, or it is damaged.');
  if (/unexpected end|headers error|crc failed|data error/i.test(t)) return new ToolError('The archive is damaged or incomplete (' + (t.match(/(Unexpected end[^\n]*|Headers Error[^\n]*|CRC Failed[^\n]*|Data Error[^\n]*)/i)?.[1] ?? 'data error') + ').');
  return new ToolError(`7-Zip could not finish (exit code ${code}). ${t.split('\n').filter(l => /error|can't|cannot|no such/i.test(l)).slice(-2).join(' ').slice(0, 200)}`);
}

export type CreateFormat = '7z' | 'zip' | 'tar' | 'tar.gz' | 'tar.bz2' | 'tar.xz' | 'wim' | 'gz' | 'bz2' | 'xz';
export const CREATE_EXT: Record<CreateFormat, string> = { '7z': '7z', zip: 'zip', tar: 'tar', 'tar.gz': 'tar.gz', 'tar.bz2': 'tar.bz2', 'tar.xz': 'tar.xz', wim: 'wim', gz: 'gz', bz2: 'bz2', xz: 'xz' };
const LEVEL = (l: string) => ({ store: 0, fast: 1, normal: 5, max: 7, ultra: 9 }[l] ?? 5);

export async function createArchive(files: Entry[], o: { format: CreateFormat; level: string; password?: string; encryptNames?: boolean }): Promise<Uint8Array> {
  const total = files.reduce((s, f) => s + f.data.length, 0); if (total > MAX_TOTAL) throw new ToolError('That is more than 1.5 GB — too much for in-browser compression.');
  const single = o.format === 'gz' || o.format === 'bz2' || o.format === 'xz'; if (single && files.length !== 1) throw new ToolError('This format compresses exactly one file. Choose one file, or use TAR (tar.gz / tar.bz2 / tar.xz) for several.');
  const j = await engine(), { z } = j, lvl = LEVEL(o.level); mkdirp(z, '/in'); mkdirp(z, '/out');
  const used = new Set<string>(); for (const f of files) { let n = clean(f.name) || 'file'; for (let i = 2; used.has(n); i++) n = n.replace(/(\.[^./]*)?$/, `-${i}$1`); used.add(n); put(z, '/in/' + n, f.data); }
  z.FS.chdir('/in'); const pw = o.password ? [`-p${o.password}`] : [];
  const code = (() => {
    switch (o.format) {
      case '7z': return exec(j, ['a', '-t7z', `-mx=${lvl}`, ...pw, ...(o.password && o.encryptNames ? ['-mhe=on'] : []), '/out/a.7z', '*']);
      case 'zip': return exec(j, ['a', '-tzip', `-mx=${lvl}`, ...(o.password ? [...pw, '-mem=AES256'] : []), '/out/a.zip', '*']);
      case 'tar': return exec(j, ['a', '-ttar', '/out/a.tar', '*']);
      case 'wim': return exec(j, ['a', '-twim', '/out/a.wim', '*']);
      case 'tar.gz': case 'tar.bz2': case 'tar.xz': { const c = exec(j, ['a', '-ttar', '/tmp.tar', '*']); if (c) return c; return exec(j, ['a', `-t${o.format === 'tar.gz' ? 'gzip' : o.format === 'tar.bz2' ? 'bzip2' : 'xz'}`, `-mx=${Math.max(1, lvl)}`, `/out/a.${o.format}`, '/tmp.tar']); }
      default: return exec(j, ['a', `-t${o.format === 'gz' ? 'gzip' : o.format === 'bz2' ? 'bzip2' : 'xz'}`, `-mx=${Math.max(1, lvl)}`, `/out/a.${o.format}`, [...used][0]]);
    }
  })();
  if (code) throw explain(j, code); const out = z.FS.readFile(`/out/a.${o.format}`); if (!out.length) throw new ToolError('The archive came out empty.'); return out;
}

export interface Extracted { files: Entry[]; notes: string[] }
export async function extractArchive(archive: Uint8Array, name: string, password = ''): Promise<Extracted> {
  const j = await engine(), { z } = j, notes: string[] = []; mkdirp(z, '/a'); mkdirp(z, '/out'); put(z, `/a/${safe(name)}`, archive);
  const pw = password ? [`-p${password}`] : ['-p'];
  const code = exec(j, ['x', '-y', '-o/out', `/a/${safe(name)}`, ...pw]); if (code && !walk(z, '/out').length) throw explain(j, code);
  if (code) notes.push('Some items could not be extracted (damaged or unsupported entries).');
  let files = walk(z, '/out');
  // .tar.gz / .tar.bz2 / .tar.xz: one layer yields a single .tar — open it too
  for (let depth = 0; depth < 2 && files.length === 1 && /\.(tar|cpio)$/i.test(files[0].name); depth++) { const inner = files[0]; const dir = `/o${depth}`; mkdirp(z, dir); put(z, `/t${depth}/${safe(inner.name)}`, inner.data); const c2 = exec(j, ['x', '-y', `-o${dir}`, `/t${depth}/${safe(inner.name)}`]); if (c2 && !walk(z, dir).length) break; files = walk(z, dir); }
  const total = files.reduce((s, f) => s + f.data.length, 0); if (total > MAX_TOTAL) throw new ToolError('The archive unpacks to more than 1.5 GB — too much for the browser.');
  return { files: files.map(f => ({ name: clean(f.name), data: f.data })).filter(f => f.name), notes };
}

export interface ListRow { path: string; size: number; packed: number; modified: string; method: string; encrypted: boolean; dir: boolean }
export async function listArchive(archive: Uint8Array, name: string, password = ''): Promise<{ rows: ListRow[]; type: string; physical: number }> {
  const j = await engine(), { z } = j; mkdirp(z, '/a'); put(z, `/a/${safe(name)}`, archive); const code = exec(j, ['l', '-slt', `/a/${safe(name)}`, password ? `-p${password}` : '-p']);
  const txt = j.log.join('\n'); if (code && !/Path = /.test(txt)) throw explain(j, code);
  const sep = txt.indexOf('----------'), head = sep >= 0 ? txt.slice(0, sep) : '', body = sep >= 0 ? txt.slice(sep + 10) : txt, rows: ListRow[] = [];
  for (const b of body.split(/\n\s*\n/)) { const kv: Record<string, string> = {}; for (const l of b.split('\n')) { const m = l.match(/^\s*([A-Za-z ]+?) = (.*)$/); if (m) kv[m[1].trim()] = m[2]; } if (kv.Path === undefined) continue; rows.push({ path: kv.Path, size: Number(kv.Size || 0), packed: Number(kv['Packed Size'] || 0), modified: kv.Modified ?? '', method: kv.Method ?? '', encrypted: kv.Encrypted === '+', dir: kv.Folder === '+' || /^D/.test(kv.Attributes ?? '') }); }
  return { rows: rows.filter(r => r.path), type: head.match(/Type = (.+)/)?.[1]?.trim() ?? '', physical: archive.length };
}
export async function testArchive(archive: Uint8Array, name: string, password = ''): Promise<{ ok: boolean; log: string }> {
  const j = await engine(), { z } = j; mkdirp(z, '/a'); put(z, `/a/${safe(name)}`, archive); const code = exec(j, ['t', `/a/${safe(name)}`, password ? `-p${password}` : '-p']); return { ok: code === 0 && j.log.some(l => /Everything is Ok/.test(l)), log: j.log.filter(l => /Everything is Ok|Files:|Size:|Error|Warning|Wrong|ERROR|Cannot/.test(l)).join('\n') };
}

// ── Single-stream codecs ─────────────────────────────────────────────────
export type StreamFormat = 'gzip' | 'bzip2' | 'xz' | 'zlib' | 'deflate-raw' | 'brotli' | 'zstd';
export const STREAM_EXT: Record<StreamFormat, string> = { gzip: 'gz', bzip2: 'bz2', xz: 'xz', zlib: 'zz', 'deflate-raw': 'deflate', brotli: 'br', zstd: 'zst' };
let brotliP: Promise<Awaited<(typeof import('brotli-wasm'))['default']>> | null = null, zstdP: Promise<typeof import('@bokuweb/zstd-wasm')> | null = null;
const brotli = async () => (brotliP ??= import('brotli-wasm').then(m => m.default));
const zstd = async () => (zstdP ??= (async () => { const m = await import('@bokuweb/zstd-wasm'); await (m.init as (p?: string) => Promise<void>)('/wasm/zstd.wasm'); return m; })());
export async function compressStream(data: Uint8Array, f: StreamFormat, level: string): Promise<Uint8Array> {
  const lv = LEVEL(level);
  switch (f) {
    case 'brotli': return (await brotli()).compress(data, { quality: Math.min(11, Math.max(0, lv === 0 ? 0 : lv === 9 ? 11 : lv + 2)) });
    case 'zstd': return (await zstd()).compress(data, lv === 0 ? 1 : lv === 9 ? 19 : lv * 2 + 1);
    case 'zlib': return (await import('./tar-core')).streamCompress(data, 'deflate');
    case 'deflate-raw': return (await import('./tar-core')).streamCompress(data, 'deflate-raw');
    default: return createArchive([{ name: 'data', data }], { format: f === 'gzip' ? 'gz' : f === 'bzip2' ? 'bz2' : 'xz', level });
  }
}
export async function decompressStream(data: Uint8Array, f: StreamFormat | 'auto', name = 'data'): Promise<{ data: Uint8Array; format: string }> {
  const fmt = f === 'auto' ? sniffStream(data, name) : f; if (!fmt) throw new ToolError('Could not tell which compression this is. Choose the format yourself.');
  try {
    switch (fmt) {
      case 'brotli': return { data: (await brotli()).decompress(data), format: fmt };
      case 'zstd': return { data: (await zstd()).decompress(data), format: fmt };
      case 'zlib': return { data: await (await import('./tar-core')).streamDecompress(data, 'deflate'), format: fmt };
      case 'deflate-raw': return { data: await (await import('./tar-core')).streamDecompress(data, 'deflate-raw'), format: fmt };
      default: { const r = await extractArchive(data, `x.${STREAM_EXT[fmt]}`); if (r.files.length !== 1) throw new ToolError('That archive holds several files — use “Extract” instead.'); return { data: r.files[0].data, format: fmt }; }
    }
  } catch (e) { if (e instanceof ToolError) throw e; throw new ToolError(`Could not decompress as ${fmt}: the data is damaged or in another format.`); }
}
export function sniffStream(b: Uint8Array, name: string): StreamFormat | null {
  if (b[0] === 0x1f && b[1] === 0x8b) return 'gzip'; if (b[0] === 0x42 && b[1] === 0x5a && b[2] === 0x68) return 'bzip2'; if (b[0] === 0xfd && b[1] === 0x37 && b[2] === 0x7a && b[3] === 0x58) return 'xz'; if (b[0] === 0x28 && b[1] === 0xb5 && b[2] === 0x2f && b[3] === 0xfd) return 'zstd';
  if (b[0] === 0x78 && [0x01, 0x5e, 0x9c, 0xda].includes(b[1])) return 'zlib'; const e = name.toLowerCase().match(/\.(br|zst|deflate|zz)$/)?.[1]; return e === 'br' ? 'brotli' : e === 'zst' ? 'zstd' : e === 'deflate' ? 'deflate-raw' : e === 'zz' ? 'zlib' : null;
}
