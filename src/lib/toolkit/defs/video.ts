// Video tools powered by ffmpeg.wasm (loaded on first use). Everything runs on this device.
import { sel, num, txt, chk } from '../define';
import type { ToolDef, ToolOutput } from '../types';
import { combine, member } from '../combine';
import { fileTool } from './security';
import { human } from '../files-core';
import { fmtTime } from '../video-args';

const M = 'media' as const;
const ACCEPT = 'video/*,audio/*,.mkv,.avi,.mov,.mp4,.webm,.flv,.wmv,.3gp,.m4v,.ts,.mts,.mpg,.mpeg,.ogv';
const core = () => import('../video-core');
const vt = (label: string, mode: string, extra: Partial<ToolDef>) => fileTool('x', 'x', 'play', label, async (files, o) => {
  const V = await core(), f = files[0], t0 = performance.now(), { files: out, job } = await V.runJob(f, mode, o as never);
  return preview(out, f.size, (performance.now() - t0) / 1000, job.mime);
}, { accept: ACCEPT, ...extra }, M);
function preview(out: { name: string; blob: Blob }[], before: number, secs: number, mime: string): ToolOutput {
  const first = out[0], url = URL.createObjectURL(first.blob), total = out.reduce((s, f) => s + f.blob.size, 0);
  const html = mime.startsWith('video/') ? `<video controls playsinline style="max-width:100%;max-height:340px;border-radius:4px;background:#000" src="${url}"></video>` : mime.startsWith('image/') ? `<img alt="Result" style="max-width:100%;max-height:340px;border-radius:4px" src="${url}">` : undefined;
  return { text: out.map(f => `${f.name}   ${human(f.blob.size)}`).join('\n'), html, files: out, audio: mime.startsWith('audio/') ? first.blob : undefined, stats: [['Files', String(out.length)], ['Before', human(before)], ['After', human(total)], ['Took', `${secs.toFixed(1)} s`]] };
}
const CRF = (def: number) => num('crf', 'Quality (lower = better and bigger, 18–40)', def, 18, 40);

const convert = vt('x', 'convert', { options: [sel('format', 'Convert to', [['mp4', 'MP4 (H.264 + AAC)'], ['webm', 'WebM (VP8 + Vorbis)'], ['mov', 'MOV'], ['mkv', 'MKV'], ['mp3', 'Audio only: MP3'], ['m4a', 'Audio only: M4A (AAC)'], ['wav', 'Audio only: WAV'], ['ogg', 'Audio only: OGG']]), CRF(23)] });
const compress = vt('x', 'compress', { options: [sel('maxHeight', 'Largest height', [['0', 'Keep original size'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p'], ['240', '240p']], '720'), CRF(28), sel('preset', 'Speed vs size', [['ultrafast', 'Fastest (larger file)'], ['veryfast', 'Fast'], ['medium', 'Slower (smaller file)']], 'veryfast'), num('audioKbps', 'Audio bitrate (kbps)', 96, 32, 320)] });
const trim = vt('x', 'trim', { options: [txt('start', 'Start (e.g. 12.5, 1:30)', '0'), txt('end', 'End (blank = to the end)', ''), sel('ext', 'Save as', [['mp4', 'MP4'], ['webm', 'WebM'], ['mov', 'MOV'], ['mkv', 'MKV']]), chk('copy', 'Fast cut without re-encoding (may start a moment early; keep the original format)'), CRF(23)] });
const transform = vt('x', 'transform', { options: [num('width', 'Resize to width (px, 0 = keep)', 0, 0, 7680), sel('crop', 'Crop to shape', [['none', 'No crop'], ['1:1', '1:1 square'], ['16:9', '16:9'], ['9:16', '9:16 vertical'], ['4:5', '4:5'], ['4:3', '4:3']]), sel('rotate', 'Rotate', [['0', 'None'], ['90', '90° clockwise'], ['180', '180°'], ['270', '90° counter-clockwise']]), sel('flip', 'Flip', [['none', 'None'], ['h', 'Horizontal'], ['v', 'Vertical'], ['both', 'Both']]), num('speed', 'Speed (×, 0.25–8)', 1, 0.25, 8, 0.05), chk('mute', 'Remove the sound'), CRF(23)] });
const audio = vt('x', 'audio', { options: [sel('action', 'Action', [['extract', 'Extract the audio track'], ['mute', 'Remove the audio (silent video)']]), { ...sel('audioFormat', 'Audio format', [['mp3', 'MP3'], ['m4a', 'M4A (AAC)'], ['wav', 'WAV'], ['ogg', 'OGG']]), showIf: { key: 'action', is: 'extract' } }] });
const gif = vt('x', 'gif', { options: [txt('start', 'Start at (e.g. 3.5, 0:12)', '0'), num('length', 'Length (seconds, up to 60)', 5, 1, 60), num('fps', 'Frames per second', 12, 1, 30), num('width', 'Width (px)', 480, 64, 1280), num('colors', 'Colours', 128, 16, 256), chk('loop', 'Loop forever', true)] });
const frames = vt('x', 'frames', { options: [sel('how', 'Capture', [['at', 'One frame at a time'], ['every', 'A frame every N seconds']]), { ...txt('at', 'Time (e.g. 12.5, 1:05)', '1'), showIf: { key: 'how', is: 'at' } }, { ...num('every', 'Every (seconds)', 1, 0.04, 3600, 0.5), showIf: { key: 'how', is: 'every' } }, { ...num('max', 'At most (frames)', 60, 1, 300), showIf: { key: 'how', is: 'every' } }, sel('fmt', 'Format', [['png', 'PNG'], ['jpg', 'JPEG']])] });
const sheet = vt('x', 'sheet', { options: [num('cols', 'Columns', 4, 1, 10), num('rows', 'Rows', 3, 1, 10), num('tile', 'Thumbnail width (px)', 320, 80, 800), num('duration', 'Video length in seconds (spreads thumbnails evenly)', 60, 1, 36000)] });
const inspect = fileTool('x', 'x', 'play', 'x', async (files, o) => {
  const V = await core(), rows: string[] = [];
  for (const f of files) {
    const q = await V.quickProbe(f).catch(() => null), base = `${f.name}\n  File size    ${human(f.size)}`;
    let extra = ''; if (q) extra += `\n  Duration     ${Number.isFinite(q.duration) ? `${fmtTime(q.duration)} (${q.duration.toFixed(2)} s)` : 'unknown (a live recording without a stored length)'}${q.isAudio ? '' : `\n  Dimensions   ${q.width} × ${q.height}${q.height ? `  (${(q.width / q.height).toFixed(3)})` : ''}`}\n  Avg bitrate  ${Number.isFinite(q.duration) && q.duration ? Math.round((f.size * 8) / q.duration / 1000).toLocaleString() : '?'} kbps`;
    if (o.detailed) { const p = await V.probeWithFfmpeg(f); extra += `${p.container ? `\n  Container    ${p.container}` : ''}${p.videoCodec ? `\n  Video        ${p.videoCodec}${p.fps ? ` · ${p.fps} fps` : ''}${p.width ? ` · ${p.width}×${p.height}` : ''}` : '\n  Video        none'}${p.audioCodec ? `\n  Audio        ${p.audioCodec} · ${p.sampleRate} Hz · ${p.channels}` : '\n  Audio        none'}`; }
    rows.push(base + (extra || '\n  (could not read details — try “Detailed analysis”)'));
  }
  return { text: rows.join('\n\n'), stats: [['Files', String(files.length)]] };
}, { accept: ACCEPT, multiple: true, options: [chk('detailed', 'Detailed analysis (codecs; loads the video engine)')] }, M);

export const videoTool: ToolDef = combine({ id: 'video-editor', name: 'Video Tools: Trim, Compress, Convert, GIF & More', description: 'Trim, compress, convert, resize, crop, rotate, speed up, mute, extract audio, make GIFs, grab frames and thumbnail sheets, and inspect videos. Runs on your device (the engine downloads once).', icon: 'play', category: M, audience: 'consumer', keywords: ['video trimmer', 'video compressor', 'video converter', 'video to gif', 'extract audio', 'mute video', 'video speed', 'video crop', 'video rotate', 'video resize', 'video frames', 'video thumbnails', 'mp4', 'webm', 'mov', 'video inspector', 'video info'], accept: ACCEPT }, [
  member('trim', 'Trim / cut', trim), member('compress', 'Compress', compress), member('convert', 'Convert format', convert), member('transform', 'Resize, crop, rotate & speed', transform), member('audio', 'Extract or remove audio', audio), member('gif', 'Video → GIF', gif), member('frames', 'Capture frames', frames), member('sheet', 'Thumbnail sheet', sheet), member('inspect', 'Inspect video info', inspect),
]);
