import { ToolError, readBytes, fmt, num, sel, txt, chk } from '../define';
import type { ToolDef } from '../types';
import { fileTool } from './security';
import { detectType, isProbablyText, shannon, hexDump, human, extOf } from '../files-core';
import { digest } from '../crypto-core';
import { splitWords } from '../text-core';
import { combine, member } from '../combine';
import { dxfTool } from './dxf';
import { tarTool, archiveTool } from './archive';

const F = 'files' as const;
const ft = (id: string, name: string, icon: string, description: string, runFiles: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}) => fileTool(id, name, icon, description, runFiles, extra, F);
const path = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;

const zipExtract = ft('zip-tool', 'ZIP Extractor', 'file', 'Open a ZIP archive: see every file with its size, then download them one by one or all together.', async files => {
  const { default: JSZip } = await import('jszip'); let z;
  try { z = await JSZip.loadAsync(await readBytes(files[0])); } catch { throw new ToolError('That does not look like a valid ZIP file.'); }
  const entries = Object.values(z.files).filter(e => !e.dir);
  if (entries.length > 500) throw new ToolError(`Archive has ${entries.length} files; extract in smaller pieces (limit 500).`);
  const out = await Promise.all(entries.map(async e => ({ name: e.name.replace(/^\/+|\.\.\//g, ''), blob: new Blob([await e.async('uint8array') as BlobPart]) })));
  return { text: out.map(f => `${f.name}  (${human(f.blob.size)})`).join('\n'), files: out, stats: [['Files', String(out.length)], ['Unpacked', human(out.reduce((a, f) => a + f.blob.size, 0))]] };
}, { accept: '.zip' });

const zipCreate = ft('zip-create', 'ZIP Creator', 'file', 'Bundle files into one ZIP archive with adjustable compression.', async (files, o) => {
  const { default: JSZip } = await import('jszip'); const z = new JSZip(); const seen = new Set<string>();
  for (const f of files) { let n = path(f); for (let i = 2; seen.has(n); i++) n = n.replace(/(\.[^./]*)?$/, `-${i}$1`); seen.add(n); z.file(n, await readBytes(f)); }
  const blob = await z.generateAsync({ type: 'blob', compression: o.level === '0' ? 'STORE' : 'DEFLATE', compressionOptions: { level: Number(o.level) || 6 } });
  const total = files.reduce((a, f) => a + f.size, 0);
  return { text: `Created archive of ${files.length} file(s).`, files: [{ name: String(o.name) || 'archive.zip', blob }], stats: [['Original', human(total)], ['Archive', human(blob.size)], ['Saved', `${total ? Math.max(0, Math.round((1 - blob.size / total) * 100)) : 0}%`]] };
}, { multiple: true, options: [txt('name', 'Archive name', 'archive.zip'), sel('level', 'Compression', [['0', 'None (fastest)'], ['6', 'Normal'], ['9', 'Maximum']], '6')] });

const zipTool = combine({ id: 'zip-tool', name: 'ZIP Creator & Extractor', description: 'Bundle files into a ZIP archive with adjustable compression, or open a ZIP and download what is inside. For passwords, 7z and other formats use Compress & Extract.', icon: 'file', category: 'files', audience: 'consumer', keywords: ['zip', 'unzip', 'create zip', 'extract zip', 'zip extractor', 'zip creator', 'compress files'] }, [member('extract', 'Extract a ZIP', zipExtract), member('create', 'Create a ZIP', zipCreate)]);

const inspector = ft('file-inspector', 'File Inspector', 'file', 'Everything about a file: real type, size, encoding, line endings, entropy and checksums.', async files => {
  const f = files[0], b = await readBytes(f), sig = detectType(b), text = isProbablyText(b);
  const st: [string, string][] = [['Name', f.name], ['Size', `${human(b.length)} (${fmt(b.length, 0)} bytes)`], ['Declared type', f.type || '(none)'], ['Detected type', sig ? `${sig.name} — ${sig.mime}` : text ? 'Plain text' : 'Unknown binary'], ['Extension matches', sig && extOf(f.name) !== sig.ext && !(sig.ext === 'zip' && ['docx', 'xlsx', 'pptx', 'jar', 'apk', 'epub'].includes(extOf(f.name))) ? `No — looks like .${sig.ext}` : 'Yes / n.a.'], ['Entropy', `${shannon(b).toFixed(2)} / 8 bits per byte${shannon(b) > 7.5 ? ' (compressed or encrypted)' : ''}`], ['Last modified', new Date(f.lastModified).toISOString()]];
  let extra = '';
  if (text) { const t = new TextDecoder().decode(b); const crlf = (t.match(/\r\n/g) ?? []).length, lf = (t.match(/(?<!\r)\n/g) ?? []).length; st.push(['Encoding', b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 'UTF-8 with BOM' : b[0] === 0xff && b[1] === 0xfe ? 'UTF-16 LE' : /[\x80-\xff]/.test(t) || /[^\x00-\x7f]/.test(t) ? 'UTF-8 (non-ASCII)' : 'ASCII'], ['Line endings', crlf && lf ? 'Mixed' : crlf ? 'CRLF (Windows)' : lf ? 'LF (Unix)' : 'None'], ['Lines', fmt(t.split('\n').length, 0)], ['Words', fmt((t.match(/\S+/g) ?? []).length, 0)]); }
  for (const a of ['MD5', 'SHA-1', 'SHA-256']) extra += `${a.padEnd(8)} ${await digest(a, b)}\n`;
  return { text: extra.trim() + '\n\nFirst bytes\n' + hexDump(b, 0, 64), stats: st };
});
const typeDetect = ft('file-type-detector', 'File Type Detector', 'file', 'Identify what a file really is from its first bytes, not its name.', async files => {
  const rows: string[] = [];
  for (const f of files) { const b = (await readBytes(f.slice(0, 600))), s = detectType(b); rows.push(`${f.name.padEnd(36)} ${s ? `${s.name}  (.${s.ext}, ${s.mime})` : isProbablyText(b) ? 'Plain text' : 'Unknown binary'}`); }
  return { text: rows.join('\n'), stats: [['Files', String(files.length)]] };
}, { multiple: true });
const hexView = ft('hex-viewer', 'Hex Viewer', 'hash', 'Classic offset / hex / ASCII dump of any file.', async (files, o) => {
  const b = await readBytes(files[0]); const start = Math.max(0, Number(o.start)), len = Math.min(65536, Math.max(16, Number(o.len)));
  if (start >= b.length && b.length) throw new ToolError(`File is only ${b.length} bytes.`);
  return { text: hexDump(b, start, len, Number(o.width)) || '(empty file)', stats: [['Size', `${fmt(b.length, 0)} bytes`], ['Showing', `${start} – ${Math.min(b.length, start + len) - 1}`]] };
}, { options: [num('start', 'Start offset', 0, 0), num('len', 'Bytes to show', 512, 16, 65536), sel('width', 'Bytes per row', ['16', '8', '32'])] });
const compare = ft('file-compare', 'File Compare', 'diff', 'Check whether two files are identical and find the first difference.', async files => {
  const [a, b] = await Promise.all([readBytes(files[0]), readBytes(files[1])]); let at = -1;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) { at = i; break; }
  if (at < 0 && a.length !== b.length) at = Math.min(a.length, b.length);
  let diff = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) diff++; diff += Math.abs(a.length - b.length);
  const ha = await digest('SHA-256', a), hb = await digest('SHA-256', b);
  return { text: at < 0 ? '✓ The files are identical.' : `First difference at offset ${at} (0x${at.toString(16)}) — byte ${(at + 1).toLocaleString()} counting from 1\n\n${files[0].name}:\n${hexDump(a, Math.max(0, at - (at % 16)), 32)}\n\n${files[1].name}:\n${hexDump(b, Math.max(0, at - (at % 16)), 32)}`, stats: [['Identical', at < 0 ? 'Yes' : 'No'], ['Size A', human(a.length)], ['Size B', human(b.length)], ['Differing bytes', fmt(diff, 0)], ['SHA-256 A', ha.slice(0, 16) + '…'], ['SHA-256 B', hb.slice(0, 16) + '…']] };
}, { multiple: true, minFiles: 2 });
const dupFiles = ft('duplicate-files', 'Duplicate Files', 'dedupe', 'Find files with identical contents, even if their names differ.', async files => {
  const by = new Map<string, File[]>(); const bySize = new Map<number, File[]>();
  for (const f of files) bySize.set(f.size, [...(bySize.get(f.size) ?? []), f]);
  for (const g of bySize.values()) { if (g.length < 2) continue; for (const f of g) { const h = await digest('SHA-256', await readBytes(f)); by.set(h, [...(by.get(h) ?? []), f]); } }
  const groups = [...by.values()].filter(g => g.length > 1), wasted = groups.reduce((a, g) => a + g[0].size * (g.length - 1), 0);
  return { text: groups.length ? groups.map((g, i) => `Group ${i + 1} — ${human(g[0].size)} each\n${g.map(f => '  ' + path(f)).join('\n')}`).join('\n\n') : 'No duplicates found.', stats: [['Files scanned', String(files.length)], ['Duplicate groups', String(groups.length)], ['Space wasted', human(wasted)]] };
}, { multiple: true, directory: false });
const batchRename = ft('batch-rename', 'Batch Rename', 'swap', 'Rename many files with find/replace, prefix, suffix, case and numbering — download the renamed set.', async (files, o) => {
  const used = new Set<string>(), out: { name: string; blob: Blob }[] = [], map: string[] = [];
  files.forEach((f, i) => {
    const dot = f.name.lastIndexOf('.'), base = dot > 0 ? f.name.slice(0, dot) : f.name, ext = dot > 0 ? f.name.slice(dot) : '';
    let nb = String(o.find) ? (o.regex ? base.replace(new RegExp(String(o.find), 'g'), String(o.replace)) : base.split(String(o.find)).join(String(o.replace))) : base;
    if (o.case === 'lower') nb = nb.toLowerCase(); else if (o.case === 'upper') nb = nb.toUpperCase(); else if (o.case === 'kebab') nb = splitWords(nb).join('-').toLowerCase(); else if (o.case === 'snake') nb = splitWords(nb).join('_').toLowerCase();
    if (o.number) nb += `${o.sep}${String(Number(o.start) + i).padStart(Number(o.pad), '0')}`;
    let n = `${o.prefix}${nb}${o.suffix}${o.ext === 'lower' ? ext.toLowerCase() : ext}`; for (let k = 2; used.has(n); k++) n = n.replace(/(\.[^.]*)?$/, `-${k}$1`);
    used.add(n); out.push({ name: n, blob: f }); map.push(`${f.name}  →  ${n}`);
  });
  return { text: map.join('\n'), files: out, stats: [['Files', String(files.length)], ['Changed', String(map.filter(m => { const [a, b] = m.split('  →  '); return a !== b; }).length)]] };
}, { multiple: true, options: [txt('find', 'Find'), txt('replace', 'Replace with'), chk('regex', 'Find is a regular expression'), txt('prefix', 'Prefix'), txt('suffix', 'Suffix (before extension)'), sel('case', 'Name case', [['', 'Keep'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['kebab', 'kebab-case'], ['snake', 'snake_case']]), sel('ext', 'Extension', [['', 'Keep'], ['lower', 'lowercase']]), chk('number', 'Append a number'), txt('sep', 'Number separator', '_'), num('start', 'Start at', 1, 0), num('pad', 'Digits', 3, 1, 8)] });
const sizeAnalyzer = ft('file-size-analyzer', 'File Size Analyzer', 'chart', 'See where the space goes: totals by type and the biggest files.', async files => {
  const by = new Map<string, { n: number; s: number }>(); let total = 0;
  for (const f of files) { const e = extOf(f.name), v = by.get(e) ?? { n: 0, s: 0 }; v.n++; v.s += f.size; by.set(e, v); total += f.size; }
  const rows = [...by].sort((a, b) => b[1].s - a[1].s), big = [...files].sort((a, b) => b.size - a.size).slice(0, 10);
  return { text: `By type\n${rows.map(([e, v]) => `  .${e.padEnd(10)} ${String(v.n).padStart(5)} files  ${human(v.s).padStart(10)}  ${total ? ((v.s / total) * 100).toFixed(1) : 0}%`).join('\n')}\n\nLargest\n${big.map(f => `  ${human(f.size).padStart(10)}  ${path(f)}`).join('\n')}`, stats: [['Files', String(files.length)], ['Total', human(total)], ['Average', human(files.length ? Math.round(total / files.length) : 0)]] };
}, { multiple: true });
const folderInspect = ft('folder-inspector', 'Folder Inspector', 'file', 'Pick a folder to see its tree, file counts, total size and deepest paths. Nothing is uploaded.', async files => {
  const tree = new Map<string, number>(); let deepest = 0, total = 0;
  for (const f of files) { const p = path(f).split('/'); deepest = Math.max(deepest, p.length - 1); total += f.size; for (let i = 1; i < p.length; i++) { const d = p.slice(0, i).join('/'); tree.set(d, (tree.get(d) ?? 0) + f.size); } }
  const dirs = [...tree].sort((a, b) => a[0].localeCompare(b[0]));
  return { text: dirs.map(([d, s]) => `${'  '.repeat(d.split('/').length - 1)}${d.split('/').pop()}/  ${human(s)}`).join('\n') || '(no sub-folders)', stats: [['Files', String(files.length)], ['Folders', String(dirs.length)], ['Total size', human(total)], ['Max depth', String(deepest)], ['Hidden files', String(files.filter(f => f.name.startsWith('.')).length)]] };
}, { directory: true });

const F0 = { category: F, audience: 'consumer' } as const;
const inspect = combine({ id: 'file-inspector', name: 'File Inspector', description: 'What a file really is: type from its first bytes (not its name), size, encoding, line endings, entropy and checksums — or check many files at once.', icon: 'file', keywords: ['file type detector', 'magic bytes', 'mime', 'checksum'], ...F0 }, [member('inspect', 'Inspect one file', inspector), member('detect', 'Detect the type of many files', typeDetect)]);
const sizes = combine({ id: 'file-size-analyzer', name: 'File & Folder Size Analyzer', description: 'See where the space goes: totals by file type and the biggest files, or a whole folder’s tree.', icon: 'chart', keywords: ['folder inspector', 'disk usage', 'largest files'], ...F0 }, [member('files', 'Pick files — by type & largest', sizeAnalyzer), member('folder', 'Pick a folder — tree & totals', folderInspect)]);
export const fileTools: ToolDef[] = [zipTool, tarTool, archiveTool, inspect, hexView, compare, dupFiles, batchRename, sizes, dxfTool];
