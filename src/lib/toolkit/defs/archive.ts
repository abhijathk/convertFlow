// TAR tool and the all-formats Compress & Extract tool.
import { sel, txt, chk, ToolError, readBytes } from '../define';
import type { ToolDef, ToolOutput } from '../types';
import { combine, member } from '../combine';
import { fileTool } from './security';
import { human } from '../files-core';
import { buildTar, parseTar, gzip, gunzip, isGzip } from '../tar-core';
import type { CreateFormat, StreamFormat } from '../archive-core';

const F = 'files' as const;
const ft = (run: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}) => fileTool('x', 'x', 'file', 'x', run, extra, F);
const eng = () => import('../archive-core');
const rel = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
const ratio = (a: number, b: number) => `${a ? Math.max(0, Math.round((1 - b / a) * 100)) : 0}%`;
const MAX_FILES = 3000;
const outFiles = (files: { name: string; data: Uint8Array }[]) => files.map(f => ({ name: f.name, blob: new Blob([f.data as BlobPart]) }));
const unpackedOut = (files: { name: string; data: Uint8Array }[], notes: string[] = []): ToolOutput => {
  if (!files.length) throw new ToolError('The archive is empty.'); if (files.length > MAX_FILES) throw new ToolError(`The archive holds ${files.length} files; this tool unpacks up to ${MAX_FILES}.`);
  return { text: files.map(f => `${f.name}  (${human(f.data.length)})`).join('\n') + (notes.length ? `\n\n${notes.join('\n')}` : ''), files: outFiles(files), stats: [['Files', String(files.length)], ['Unpacked', human(files.reduce((a, f) => a + f.data.length, 0))]] };
};
const table = (rows: { path: string; size: number; packed?: number; modified?: string; method?: string; encrypted?: boolean }[]) => rows.map(r => `${r.path}\n   ${human(r.size).padEnd(10)}${r.packed !== undefined ? ` packed ${human(r.packed).padEnd(10)}` : ''}${r.modified ? ` ${r.modified}` : ''}${r.method ? ` · ${r.method}` : ''}${r.encrypted ? ' · 🔒 encrypted' : ''}`).join('\n');

// ── TAR ──────────────────────────────────────────────────────────────────
const tarCreate = ft(async (files, o) => {
  if (files.length > MAX_FILES) throw new ToolError(`Please archive at most ${MAX_FILES} files at once.`); const used = new Set<string>(), entries = [];
  for (const f of files) { let n = rel(f); for (let i = 2; used.has(n); i++) n = n.replace(/(\.[^./]*)?$/, `-${i}$1`); used.add(n); entries.push({ name: n, data: await readBytes(f), mtime: f.lastModified }); }
  let bytes = buildTar(entries); const gz = o.format === 'tar.gz'; if (gz) bytes = await gzip(bytes);
  const total = files.reduce((a, f) => a + f.size, 0), name = String(o.name).trim() || (gz ? 'archive.tar.gz' : 'archive.tar');
  return { text: `Created ${name} from ${files.length} file(s).`, files: [{ name, blob: new Blob([bytes as BlobPart]) }], stats: [['Original', human(total)], ['Archive', human(bytes.length)], ['Saved', ratio(total, bytes.length)]] };
}, { multiple: true, options: [sel('format', 'Format', [['tar', '.tar (no compression)'], ['tar.gz', '.tar.gz (gzip)']], 'tar.gz'), txt('name', 'Archive name', 'archive.tar.gz')] });
const tarExtract = ft(async files => {
  let b = await readBytes(files[0]); if (isGzip(b)) b = await gunzip(b).catch(() => { throw new ToolError('The gzip layer is damaged.'); });
  let r; try { r = parseTar(b); } catch (e) { throw new ToolError((e as Error).message + ' For .tar.bz2, .tar.xz and other formats use “Compress & Extract (All Formats)”.'); }
  return unpackedOut(r.items.map(i => ({ name: i.name.replace(/^\/+|\.\.\//g, ''), data: i.data })), r.skipped ? [`${r.skipped} link/special entries were skipped.`] : []);
}, { accept: '.tar,.gz,.tgz' });
const tarList = ft(async files => {
  let b = await readBytes(files[0]); if (isGzip(b)) b = await gunzip(b); let r; try { r = parseTar(b); } catch (e) { throw new ToolError((e as Error).message); }
  return { text: table(r.items.map(i => ({ path: i.name, size: i.data.length, modified: i.mtime ? new Date(i.mtime * 1000).toISOString().slice(0, 16).replace('T', ' ') : '' }))), stats: [['Files', String(r.items.length)], ['Unpacked', human(r.items.reduce((a, i) => a + i.data.length, 0))]] };
}, { accept: '.tar,.gz,.tgz' });
export const tarTool: ToolDef = combine({ id: 'tar-tool', name: 'TAR Creator & Extractor', description: 'Create .tar or .tar.gz archives, extract them, or list what is inside. Works offline in your browser.', icon: 'file', category: F, audience: 'consumer', keywords: ['tar', 'tar.gz', 'tgz', 'untar', 'gzip', 'create tar', 'extract tar', 'unix archive'] }, [member('create', 'Create a TAR', tarCreate), member('extract', 'Extract a TAR', tarExtract), member('list', 'List contents', tarList)]);

// ── All formats ──────────────────────────────────────────────────────────
const FORMATS: [string, string][] = [['7z', '7z (best compression)'], ['zip', 'ZIP'], ['tar.gz', 'TAR + gzip (.tar.gz)'], ['tar.bz2', 'TAR + bzip2 (.tar.bz2)'], ['tar.xz', 'TAR + xz (.tar.xz)'], ['tar', 'TAR (no compression)'], ['wim', 'WIM'], ['gz', 'gzip, one file (.gz)'], ['bz2', 'bzip2, one file (.bz2)'], ['xz', 'xz, one file (.xz)']];
const LEVELS: [string, string][] = [['store', 'Store (no compression)'], ['fast', 'Fast'], ['normal', 'Normal'], ['max', 'Maximum'], ['ultra', 'Ultra (slowest)']];
const PW = txt('password', 'Password (optional)', '');
const aCreate = ft(async (files, o) => {
  const E = await eng(), fmt = String(o.format) as CreateFormat; if (files.length > MAX_FILES) throw new ToolError(`Please archive at most ${MAX_FILES} files at once.`);
  if (o.password && fmt !== '7z' && fmt !== 'zip') throw new ToolError('Passwords work with 7z and ZIP only. Choose one of those, or leave the password empty.');
  const entries = []; for (const f of files) entries.push({ name: rel(f), data: await readBytes(f) });
  const bytes = await E.createArchive(entries, { format: fmt, level: String(o.level), password: String(o.password || ''), encryptNames: !!o.encryptNames });
  const total = files.reduce((a, f) => a + f.size, 0), name = (String(o.name).trim() || 'archive').replace(/\.(7z|zip|tar|tar\.gz|tar\.bz2|tar\.xz|wim|gz|bz2|xz)$/i, '') + '.' + E.CREATE_EXT[fmt];
  return { text: `Created ${name} from ${files.length} file(s)${o.password ? ' (password-protected)' : ''}.`, files: [{ name, blob: new Blob([bytes as BlobPart]) }], stats: [['Original', human(total)], ['Archive', human(bytes.length)], ['Saved', ratio(total, bytes.length)]] };
}, { multiple: true, options: [sel('format', 'Format', FORMATS), sel('level', 'Compression', LEVELS, 'normal'), txt('name', 'Archive name', 'archive'), PW, chk('encryptNames', 'Also hide file names (7z only)')] });
const aExtract = ft(async (files, o) => {
  const E = await eng(), r = await E.extractArchive(await readBytes(files[0]), files[0].name, String(o.password || '')); return unpackedOut(r.files, r.notes);
}, { options: [PW] });
const aList = ft(async (files, o) => {
  const E = await eng(), r = await E.listArchive(await readBytes(files[0]), files[0].name, String(o.password || '')), items = r.rows.filter(x => !x.dir);
  return { text: `Format: ${r.type || 'unknown'}\n\n` + table(items.map(x => ({ path: x.path, size: x.size, packed: x.packed, modified: x.modified.slice(0, 16), method: x.method, encrypted: x.encrypted }))), stats: [['Format', r.type || '?'], ['Files', String(items.length)], ['Unpacked', human(items.reduce((a, x) => a + x.size, 0))], ['Archive', human(r.physical)]] };
}, { options: [PW] });
const aTest = ft(async (files, o) => {
  const E = await eng(), r = await E.testArchive(await readBytes(files[0]), files[0].name, String(o.password || '')); if (!r.ok) throw new ToolError('The archive failed the integrity test:\n' + (r.log || 'damaged or wrong password'));
  return { text: `✓ ${files[0].name} passed the integrity test.\n${r.log}`, stats: [['Result', 'OK']] };
}, { options: [PW] });
const STREAMS: [string, string][] = [['gzip', 'gzip (.gz)'], ['bzip2', 'bzip2 (.bz2)'], ['xz', 'xz (.xz)'], ['zstd', 'Zstandard (.zst)'], ['brotli', 'Brotli (.br)'], ['zlib', 'zlib / deflate (.zz)'], ['deflate-raw', 'raw deflate']];
const aCompress = ft(async (files, o) => {
  const E = await eng(), fmt = String(o.format) as StreamFormat, out: { name: string; blob: Blob }[] = []; let before = 0, after = 0;
  for (const f of files) { const d = await readBytes(f), c = await E.compressStream(d, fmt, String(o.level)); out.push({ name: `${f.name}.${E.STREAM_EXT[fmt]}`, blob: new Blob([c as BlobPart]) }); before += d.length; after += c.length; }
  return { text: out.map(f => `${f.name}  (${human(f.blob.size)})`).join('\n'), files: out, stats: [['Original', human(before)], ['Compressed', human(after)], ['Saved', ratio(before, after)]] };
}, { multiple: true, options: [sel('format', 'Compress with', STREAMS), sel('level', 'Compression', LEVELS, 'normal')] });
const aDecompress = ft(async (files, o) => {
  const E = await eng(), out: { name: string; blob: Blob }[] = []; const fmts: string[] = [];
  for (const f of files) { const r = await E.decompressStream(await readBytes(f), String(o.format) as StreamFormat | 'auto', f.name); fmts.push(r.format); out.push({ name: f.name.replace(/\.(gz|bz2|xz|zst|br|zz|deflate)$/i, '') || f.name + '.out', blob: new Blob([r.data as BlobPart]) }); }
  return { text: out.map((f, i) => `${f.name}  (${human(f.blob.size)}, was ${fmts[i]})`).join('\n'), files: out, stats: [['Files', String(out.length)], ['Unpacked', human(out.reduce((a, f) => a + f.blob.size, 0))]] };
}, { multiple: true, options: [sel('format', 'Format', [['auto', 'Detect automatically'], ...STREAMS])] });
export const archiveTool: ToolDef = combine({ id: 'archive-tool', name: 'Compress & Extract: All Formats', description: 'Create and open 7z, ZIP, TAR, tar.gz, tar.bz2, tar.xz, WIM; extract RAR, CAB, ISO, ARJ, CPIO, DEB, RPM, DMG and more; compress single files with gzip, bzip2, xz, Zstandard, Brotli or zlib; test or list any archive. Password support for 7z and ZIP.', icon: 'file', category: F, audience: 'consumer', keywords: ['7z', '7zip', 'rar', 'unrar', 'zip', 'tar', 'gz', 'gzip', 'bz2', 'bzip2', 'xz', 'zstd', 'zstandard', 'brotli', 'lzma', 'iso', 'cab', 'wim', 'extract', 'unzip', 'compress', 'decompress', 'archive', 'password protect zip'] }, [
  member('create', 'Create an archive', aCreate), member('extract', 'Extract any archive', aExtract), member('list', 'List contents', aList), member('test', 'Test integrity', aTest), member('compress', 'Compress single files', aCompress), member('decompress', 'Decompress single files', aDecompress)]);
