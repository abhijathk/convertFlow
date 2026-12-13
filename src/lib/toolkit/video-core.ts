// ffmpeg.wasm runtime (single-threaded core, fetched from a CDN on first use, then cached by the browser).
import { ToolError } from './define';
import { buildJob, parseProbe, parseTime, type Job, type VO, type Probe } from './video-args';

export const CORE_VERSION = '0.12.10';
export const CORE_BASE = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VERSION}/dist/esm`;
export const MAX_INPUT = 500 * 1024 * 1024;

type FF = import('@ffmpeg/ffmpeg').FFmpeg;
let instance: Promise<FF> | null = null;
let logSink: ((l: string) => void) | null = null;
import { progressListeners, emitProgress as emit } from './progress';
export { progressListeners };

export function getFfmpeg(): Promise<FF> {
  if (instance) return instance;
  instance = (async () => {
    const [{ FFmpeg }, { toBlobURL }] = await Promise.all([import('@ffmpeg/ffmpeg'), import('@ffmpeg/util')]);
    const ff = new FFmpeg();
    ff.on('log', ({ message }) => logSink?.(message)); ff.on('progress', ({ progress }) => emit(Math.max(0, Math.min(1, progress)), 'Processing'));
    emit(0, 'Downloading the video engine (about 30 MB, once)');
    try { await ff.load({ coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, 'text/javascript'), wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm') }); }
    catch (e) { instance = null; throw new ToolError(`The video engine could not be loaded (${(e as Error).message.slice(0, 80)}). It is downloaded from ${new URL(CORE_BASE).host} the first time — check your connection and try again.`); }
    return ff;
  })();
  return instance;
}

const safeExt = (name: string) => (name.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? 'mp4').toLowerCase();
export const baseOf = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') || 'video';

export async function runJob(file: File, mode: string, o: VO): Promise<{ files: { name: string; blob: Blob }[]; job: Job }> {
  if (file.size > MAX_INPUT) throw new ToolError(`This file is ${(file.size / 1048576).toFixed(0)} MB. The in-browser engine handles up to ${MAX_INPUT / 1048576} MB — trim it first or use a smaller clip.`);
  const base = baseOf(file.name), inName = `input.${safeExt(file.name)}`;
  let job: Job; try { job = buildJob(mode, o, inName, base); } catch (e) { throw new ToolError((e as Error).message); }
  if (mode === 'trim' || mode === 'gif' || (mode === 'frames' && o.how === 'at')) {
    const start = parseTime(String((mode === 'frames' ? o.at : o.start) ?? '')), q = await quickProbe(file).catch(() => null);
    if (q && Number.isFinite(q.duration) && q.duration > 0 && start >= q.duration) throw new ToolError(`The start time (${start}s) is after the end of the video, which is ${q.duration.toFixed(1)} s long.`);
  }
  const ff = await getFfmpeg(), log: string[] = []; logSink = l => { log.push(l); if (log.length > 400) log.shift(); };
  const outName = job.multi ? job.out.replace(base, 'out') : `out.${job.out.split('.').pop()}`;
  try {
    emit(0, 'Reading the file'); await ff.writeFile(inName, new Uint8Array(await file.arrayBuffer()));
    const args = job.args.map(a => (a === job.out ? outName : a)); if (!job.multi) { /* output name is last */ } 
    const finalArgs = job.multi ? args : [...args, '-y', outName];
    const code = await ff.exec(finalArgs, 20 * 60 * 1000);
    if (code !== 0) { const hint = log.filter(l => /error|invalid|unknown|unsupported|not found|does not|No such/i.test(l)).slice(-2).join(' ').slice(0, 220); throw new ToolError(`ffmpeg could not process this file${hint ? `: ${hint}` : '.'} The format or codec may not be supported in the browser build.`); }
    const files: { name: string; blob: Blob }[] = [];
    if (job.multi) { const re = new RegExp('^out-\\d+\\.' + job.out.split('.').pop() + '$'), list = (await ff.listDir('/')).filter(d => !d.isDir && re.test(d.name)).sort((a, b) => a.name.localeCompare(b.name)); for (const d of list) { const data = (await ff.readFile(d.name)) as Uint8Array; files.push({ name: d.name.replace(/^out/, base), blob: new Blob([data as BlobPart], { type: job.mime }) }); await ff.deleteFile(d.name); } }
    else { const data = (await ff.readFile(outName)) as Uint8Array; if (data.length < (job.mime.startsWith('video/') || job.mime === 'image/gif' ? 1024 : 1)) throw new ToolError('The result has no frames — the start time is probably past the end of the video. Check the times against its length.'); files.push({ name: job.out, blob: new Blob([data as BlobPart], { type: job.mime }) }); await ff.deleteFile(outName); }
    if (!files.length) throw new ToolError('No output was produced — the video may be shorter than the selected range.');
    return { files, job };
  } finally { logSink = null; try { await ff.deleteFile(inName); } catch { /* ignore */ } emit(1, 'Done'); }
}

export async function probeWithFfmpeg(file: File): Promise<Probe> {
  if (file.size > MAX_INPUT) throw new ToolError(`File too large for detailed analysis (limit ${MAX_INPUT / 1048576} MB).`);
  const ff = await getFfmpeg(), lines: string[] = []; logSink = l => lines.push(l); const name = `probe.${safeExt(file.name)}`;
  try { await ff.writeFile(name, new Uint8Array(await file.arrayBuffer())); await ff.exec(['-hide_banner', '-i', name]).catch(() => 1); } finally { logSink = null; try { await ff.deleteFile(name); } catch { /* ignore */ } }
  return parseProbe(lines.join('\n'));
}

/** Quick metadata from the browser's own decoder (no download needed). */
export function quickProbe(file: File): Promise<{ duration: number; width: number; height: number; isAudio: boolean }> {
  return new Promise((res, rej) => {
    const isAudio = file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.name), el = document.createElement(isAudio ? 'audio' : 'video'), url = URL.createObjectURL(file);
    const done = () => URL.revokeObjectURL(url), t = setTimeout(() => { done(); rej(new ToolError('The browser could not read this file’s details. Try the detailed analysis.')); }, 15000);
    el.preload = 'metadata'; el.onloadedmetadata = () => { clearTimeout(t); const v = el as HTMLVideoElement; res({ duration: el.duration, width: v.videoWidth || 0, height: v.videoHeight || 0, isAudio }); done(); };
    el.onerror = () => { clearTimeout(t); done(); rej(new ToolError('The browser cannot play this file, so it cannot read it quickly. Try the detailed analysis.')); }; el.src = url;
  });
}

/**
 * Run ffmpeg with several input files (and optional extra files such as fonts or subtitle text). `args` refers to the
 * inputs by the names given; the output is read back from `outName`.
 */
export async function runFfmpeg(inputs: { name: string; data: Uint8Array }[], args: string[], outName: string, mime: string, opts: { timeoutMs?: number; minBytes?: number } = {}): Promise<Blob> {
  const total = inputs.reduce((s, x) => s + x.data.length, 0);
  if (total > MAX_INPUT) throw new ToolError(`These files add up to ${(total / 1048576).toFixed(0)} MB. The in-browser engine handles up to ${MAX_INPUT / 1048576} MB at a time.`);
  const ff = await getFfmpeg(), log: string[] = []; logSink = l => { log.push(l); if (log.length > 400) log.shift(); };
  const dirs = new Set(inputs.map(i => i.name.split('/').slice(0, -1).join('/')).filter(Boolean));
  try {
    for (const d of dirs) { try { await ff.createDir(d); } catch { /* exists */ } }
    emit(0, 'Reading the files'); for (const i of inputs) await ff.writeFile(i.name, i.data);
    const code = await ff.exec([...args, '-y', outName], opts.timeoutMs ?? 20 * 60 * 1000);
    if (code !== 0) { const hint = log.filter(l => /error|invalid|unknown|unsupported|not found|does not|No such|matches no streams/i.test(l)).slice(-2).join(' ').slice(0, 240); throw new ToolError(`ffmpeg could not process these files${hint ? `: ${hint}` : '.'}`); }
    const data = (await ff.readFile(outName)) as Uint8Array; if (data.length < (opts.minBytes ?? 1)) throw new ToolError('The result is empty — check the inputs and times.');
    return new Blob([data as BlobPart], { type: mime });
  } finally { logSink = null; for (const i of inputs) { try { await ff.deleteFile(i.name); } catch { /* ignore */ } } try { await ff.deleteFile(outName); } catch { /* ignore */ } emit(1, 'Done'); }
}
/** Duration (s) of an audio/video file via ffmpeg's own probe. */
export async function durationOf(file: File): Promise<number> { const q = await quickProbe(file).catch(() => null); if (q && Number.isFinite(q.duration) && q.duration > 0) return q.duration; const p = await probeWithFfmpeg(file); return p.duration ?? 0; }
