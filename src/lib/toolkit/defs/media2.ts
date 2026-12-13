// Audio export (MP3/OGG/Opus/M4A/FLAC), merging videos, subtitles (convert, shift, burn-in, soft track), video
// watermarks, image slideshows, speech-to-text (Whisper) and AI image tools (background removal, upscaling,
// vectorising, document scanning). Heavy engines load only when a tool runs.
import { consumer, sel, num, txt, chk, col, ToolError, readBytes } from '../define';
import type { ToolDef, ToolOutput } from '../types';
import { combine, member } from '../combine';
import { fileTool } from './security';
import { human } from '../files-core';
import * as S from '../subtitle-core';
import * as SC from '../scan-core';
import { ai } from '../ai-client';

const M = 'media' as const, IMG = 'images' as const;
const VIDEO = 'video/*,.mkv,.avi,.mov,.mp4,.webm,.m4v,.3gp,.ts,.mts,.mpg,.mpeg,.ogv,.wmv,.flv';
const AUDIO = 'audio/*,.wav,.mp3,.m4a,.ogg,.flac,.aac,.opus,.webm,.wma,.aiff,.aif';
const IMAGES = 'image/*,.heic,.heif,.avif,.webp';
const core = () => import('../video-core');
const ext = (n: string) => (n.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? 'bin').toLowerCase();
const base = (n: string) => n.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') || 'file';
const bytes = async (f: Blob) => new Uint8Array(await f.arrayBuffer());
const isSub = (f: File) => /\.(srt|vtt)$/i.test(f.name), isImg = (f: File) => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i.test(f.name);
const mediaHtml = (b: Blob) => { const u = URL.createObjectURL(b); return b.type.startsWith('video/') ? `<video controls playsinline style="max-width:100%;max-height:340px;border-radius:4px;background:#000" src="${u}"></video>` : b.type.startsWith('audio/') ? `<audio controls style="width:100%" src="${u}"></audio>` : `<img alt="Result" style="max-width:100%;max-height:420px;border:1px solid rgba(128,128,128,.3);border-radius:4px;background:repeating-conic-gradient(#8883 0 25%,transparent 0 50%) 0/16px 16px" src="${u}">`; };
const result = (name: string, blob: Blob, before: number, t0: number, extra: Partial<ToolOutput> = {}): ToolOutput => ({ text: `${name}   ${human(blob.size)}`, html: mediaHtml(blob), files: [{ name, blob }], audio: blob.type.startsWith('audio/') ? blob : undefined, stats: [['Before', human(before)], ['After', human(blob.size)], ['Took', `${((performance.now() - t0) / 1000).toFixed(1)} s`]], ...extra });
async function fontFile(): Promise<{ name: string; data: Uint8Array }> { const r = await fetch('/fonts/NotoSans-Bold-subset.ttf'); if (!r.ok) throw new ToolError('The caption font could not be loaded.'); return { name: 'fonts/NotoSans-Bold.ttf', data: new Uint8Array(await r.arrayBuffer()) }; }
/** Escape text for a single-quoted drawtext value (no shell is involved, so one level of escaping). */
const ffEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, '’').replace(/:/g, '\\:').replace(/%/g, '\\%');

// ══ Audio export ═══════════════════════════════════════════════════════════
const ENC: Record<string, { ext: string; mime: string; args: (br: number) => string[]; label: string }> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', label: 'MP3', args: br => ['-c:a', 'libmp3lame', '-b:a', `${br}k`] },
  ogg: { ext: 'ogg', mime: 'audio/ogg', label: 'OGG Vorbis', args: br => ['-c:a', 'libvorbis', '-b:a', `${br}k`] },
  opus: { ext: 'opus', mime: 'audio/ogg', label: 'Opus', args: br => ['-c:a', 'libopus', '-b:a', `${Math.min(br, 256)}k`] },
  m4a: { ext: 'm4a', mime: 'audio/mp4', label: 'M4A (AAC)', args: br => ['-c:a', 'aac', '-b:a', `${br}k`] },
  flac: { ext: 'flac', mime: 'audio/flac', label: 'FLAC (lossless)', args: () => ['-c:a', 'flac'] },
  wav: { ext: 'wav', mime: 'audio/wav', label: 'WAV (16-bit)', args: () => ['-c:a', 'pcm_s16le'] },
};
export const audioEncode = fileTool('x', 'x', 'swap', 'x', async (files, o) => {
  const V = await core(), f = files[0], t0 = performance.now(), e = ENC[String(o.fmt)], inName = `in.${ext(f.name)}`, out = `out.${e.ext}`;
  const args = ['-i', inName, '-vn', '-map_metadata', '0', ...(o.rate !== 'keep' ? ['-ar', String(o.rate)] : []), ...(o.ch !== 'keep' ? ['-ac', String(o.ch)] : []), ...e.args(Number(o.br))];
  const blob = await V.runFfmpeg([{ name: inName, data: await bytes(f) }], args, out, e.mime);
  return result(`${base(f.name)}.${e.ext}`, blob, f.size, t0);
}, { accept: AUDIO + ',' + VIDEO, options: [sel('fmt', 'Save as', Object.entries(ENC).map(([k, v]) => [k, v.label] as [string, string]), 'mp3'), { ...sel('br', 'Bitrate', [['64', '64 kbps (voice)'], ['96', '96 kbps'], ['128', '128 kbps'], ['192', '192 kbps (recommended)'], ['256', '256 kbps'], ['320', '320 kbps (highest MP3)']], '192'), showIf: { key: 'fmt', is: ['mp3', 'ogg', 'opus', 'm4a'] } }, sel('rate', 'Sample rate', [['keep', 'Keep'], ['44100', '44.1 kHz'], ['48000', '48 kHz'], ['22050', '22.05 kHz'], ['16000', '16 kHz (speech)']], 'keep'), sel('ch', 'Channels', [['keep', 'Keep'], ['1', 'Mono'], ['2', 'Stereo']], 'keep')] }, M);

// ══ Merge videos ═══════════════════════════════════════════════════════════
const SIZES: Record<string, [number, number]> = { '1080p': [1920, 1080], '720p': [1280, 720], '1080v': [1080, 1920], '1080sq': [1080, 1080], '480p': [854, 480] };
export const mergeVideos = fileTool('video-merger', 'Merge Videos', 'play', 'Join several video clips into one, in the order chosen — clips of different sizes are fitted to one frame size with letterboxing. Runs in your browser.', async (files, o) => {
  if (files.length < 2) throw new ToolError('Choose at least two video clips.'); if (files.length > 20) throw new ToolError('Please merge at most 20 clips at a time.');
  const V = await core(), t0 = performance.now(), [W, H] = SIZES[String(o.size)], n = files.length, ins = await Promise.all(files.map(async (f, i) => ({ name: `in${i}.${ext(f.name)}`, data: await bytes(f) })));
  const fit = (i: number) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p[v${i}]`;
  const tryRun = async (withAudio: boolean) => {
    const filters = files.map((_, i) => fit(i) + (withAudio ? `;[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}]` : '')).join(';') + ';' + files.map((_, i) => `[v${i}]${withAudio ? `[a${i}]` : ''}`).join('') + `concat=n=${n}:v=1:a=${withAudio ? 1 : 0}[v]${withAudio ? '[a]' : ''}`;
    const args = [...ins.flatMap(x => ['-i', x.name]), '-filter_complex', filters, '-map', '[v]', ...(withAudio ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '160k'] : []), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(o.crf), '-movflags', '+faststart'];
    return V.runFfmpeg(ins, args, 'out.mp4', 'video/mp4', { minBytes: 1024 });
  };
  let blob: Blob, note = '';
  if (o.audio) { try { blob = await tryRun(true); } catch { blob = await tryRun(false); note = 'At least one clip has no sound, so the result is silent. Add a silent track to that clip or untick “Keep sound”.'; } } else blob = await tryRun(false);
  return result('merged.mp4', blob, files.reduce((s, f) => s + f.size, 0), t0, { text: `Merged ${n} clips → merged.mp4 (${W}×${H})   ${human(blob.size)}${note ? `\n${note}` : ''}` });
}, { accept: VIDEO, multiple: true, minFiles: 2, keywords: ['merge videos', 'join videos', 'combine videos', 'concatenate video', 'video joiner'], options: [sel('size', 'Output size', [['1080p', '1920 × 1080 (16:9)'], ['720p', '1280 × 720 (16:9)'], ['1080v', '1080 × 1920 (vertical)'], ['1080sq', '1080 × 1080 (square)'], ['480p', '854 × 480']], '720p'), chk('audio', 'Keep sound', true), num('crf', 'Quality (lower = better, 18–35)', 23, 18, 35)] }, M);

// ══ Subtitles ══════════════════════════════════════════════════════════════
const FPS: [string, string, number][] = [['none', 'No frame-rate change', 1], ['23.976-25', '23.976 → 25 fps (PAL speed-up)', 23.976 / 25], ['25-23.976', '25 → 23.976 fps', 25 / 23.976], ['24-25', '24 → 25 fps', 24 / 25], ['25-24', '25 → 24 fps', 25 / 24], ['29.97-25', '29.97 → 25 fps', 29.97 / 25], ['25-29.97', '25 → 29.97 fps', 25 / 29.97]];
const subConvert = consumer(M, { id: 'x', name: 'x', icon: 'lorem', description: 'x', live: true, filename: 'subtitles.srt', inputLabel: 'SRT or WebVTT subtitles', example: '1\n00:00:01,000 --> 00:00:03,500\nHello there.\n\n2\n00:00:03,200 --> 00:00:06,000\nThis cue overlaps the first one.', options: [sel('to', 'Convert to', [['srt', 'SRT'], ['vtt', 'WebVTT'], ['txt', 'Plain text (transcript)']], 'vtt'), num('shift', 'Shift all times by (seconds, + later / − earlier)', 0, -36000, 36000, 0.1), sel('fps', 'Frame-rate change', FPS.map(([k, l]) => [k, l] as [string, string]), 'none'), chk('fix', 'Fix overlapping and too-short cues', true)],
  run: (s, o) => { if (!s.trim()) return ''; let cues: S.Cue[]; try { cues = S.parseSubtitles(s); } catch (e) { throw new ToolError((e as Error).message); } cues = S.retime(cues, Number(o.shift), FPS.find(f => f[0] === o.fps)![2]); let fixed = 0; if (o.fix) ({ cues, fixed } = S.fixOverlaps(cues)); const text = o.to === 'srt' ? S.toSrt(cues) : o.to === 'vtt' ? S.toVtt(cues) : S.toPlain(cues); return { text, stats: [['Cues', String(cues.length)], ['Length', S.fmtTimestamp(cues.length ? cues[cues.length - 1].end : 0)], ['Fixed', String(fixed)]] }; } });

const pickParts = (files: File[]) => { const sub = files.find(isSub), vid = files.find(f => !isSub(f) && !isImg(f)); if (!vid || !sub) throw new ToolError('Choose a video and a subtitle file (.srt or .vtt) together.'); return { vid, sub }; };
const subBurn = fileTool('x', 'x', 'play', 'x', async (files, o) => {
  const { vid, sub } = pickParts(files), V = await core(), t0 = performance.now(), cues = S.parseSubtitles(new TextDecoder().decode(await bytes(sub))), font = await fontFile();
  const style = `FontName=Noto Sans,FontSize=${Number(o.size)},PrimaryColour=&H00${String(o.color).slice(5, 7)}${String(o.color).slice(3, 5)}${String(o.color).slice(1, 3)}&,OutlineColour=&H00000000&,BorderStyle=${o.box ? 3 : 1},Outline=${o.box ? 6 : 2},Shadow=0,MarginV=${Number(o.margin)},Alignment=${o.pos === 'top' ? 8 : 2}`;
  const args = ['-i', `in.${ext(vid.name)}`, '-vf', `subtitles=subs.srt:fontsdir=/fonts:force_style='${style}'`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'copy', '-movflags', '+faststart'];
  const blob = await V.runFfmpeg([{ name: `in.${ext(vid.name)}`, data: await bytes(vid) }, { name: 'subs.srt', data: new TextEncoder().encode(S.toSrt(cues)) }, font], args, 'out.mp4', 'video/mp4', { minBytes: 1024 });
  return result(`${base(vid.name)}-subtitled.mp4`, blob, vid.size, t0, { text: `Burned ${cues.length} subtitles into ${base(vid.name)}-subtitled.mp4   ${human(blob.size)}` });
}, { accept: VIDEO + ',.srt,.vtt', multiple: true, minFiles: 2, options: [num('size', 'Font size', 22, 8, 72), col('color', 'Text colour', '#ffffff'), chk('box', 'Dark box behind the text', false), sel('pos', 'Position', [['bottom', 'Bottom'], ['top', 'Top']], 'bottom'), num('margin', 'Distance from the edge', 24, 0, 300)] }, M);
const subSoft = fileTool('x', 'x', 'play', 'x', async (files, o) => {
  const { vid, sub } = pickParts(files), V = await core(), t0 = performance.now(), cues = S.parseSubtitles(new TextDecoder().decode(await bytes(sub))), mkv = o.container === 'mkv';
  const args = ['-i', `in.${ext(vid.name)}`, '-i', 'subs.srt', '-map', '0', '-map', '1:0', '-c', 'copy', '-c:s', mkv ? 'srt' : 'mov_text', '-metadata:s:s:0', `language=${String(o.lang).slice(0, 3)}`, '-disposition:s:0', 'default'];
  const blob = await V.runFfmpeg([{ name: `in.${ext(vid.name)}`, data: await bytes(vid) }, { name: 'subs.srt', data: new TextEncoder().encode(S.toSrt(cues)) }], args, mkv ? 'out.mkv' : 'out.mp4', mkv ? 'video/x-matroska' : 'video/mp4', { minBytes: 1024 });
  return result(`${base(vid.name)}-cc.${mkv ? 'mkv' : 'mp4'}`, blob, vid.size, t0, { text: `Added a subtitle track (${cues.length} cues) — viewers can turn it on or off. The video was not re-encoded.` });
}, { accept: VIDEO + ',.srt,.vtt', multiple: true, minFiles: 2, options: [sel('container', 'Container', [['mp4', 'MP4 (works in most players)'], ['mkv', 'MKV']], 'mp4'), txt('lang', 'Language code (ISO 639-2, e.g. eng, spa, hin)', 'eng')] }, M);
export const subtitleTools = combine({ id: 'subtitle-tools', name: 'Subtitles: Convert, Sync, Burn In & Add Track', description: 'Convert subtitles between SRT, WebVTT and plain text, shift or stretch their timing, fix overlaps, burn them permanently into a video, or add them as a switchable subtitle track.', icon: 'lorem', category: M, audience: 'consumer', modeLabel: 'Task', keywords: ['srt to vtt', 'vtt to srt', 'subtitle converter', 'subtitle sync', 'shift subtitles', 'subtitle delay', 'burn subtitles', 'hardcode subtitles', 'add subtitles to video', 'closed captions', 'soft subtitles'] }, [member('convert', 'Convert & sync (SRT ⇄ VTT)', subConvert), member('burn', 'Burn into a video', subBurn), member('soft', 'Add as a subtitle track', subSoft)]);

// ══ Watermark ══════════════════════════════════════════════════════════════
const POS: Record<string, [string, string]> = { br: ['W-w-M', 'H-h-M'], bl: ['M', 'H-h-M'], tr: ['W-w-M', 'M'], tl: ['M', 'M'], c: ['(W-w)/2', '(H-h)/2'] };
export const watermarkVideo = fileTool('video-watermark', 'Video Watermark (Text or Logo)', 'play', 'Stamp text or a logo image on a video — choose the corner, size and opacity. Runs in your browser.', async (files, o) => {
  const vid = files.find(f => !isImg(f)), logo = files.find(isImg); if (!vid) throw new ToolError('Choose a video (and, for a logo watermark, an image too).');
  const V = await core(), t0 = performance.now(), inName = `in.${ext(vid.name)}`, m = Number(o.margin), [px, py] = POS[String(o.pos)], ins: { name: string; data: Uint8Array }[] = [{ name: inName, data: await bytes(vid) }];
  let args: string[];
  if (o.kind === 'image') {
    if (!logo) throw new ToolError('Add the logo image along with the video.');
    const L = await import('../canvas'), src = await L.decodeImage(logo, { name: logo.name }); let png: Uint8Array; try { png = await L.pngBytes(L.render(src, { w: src.w, h: src.h, sx: 0, sy: 0, sw: src.w, sh: src.h })); } finally { src.close(); }
    ins.push({ name: 'logo.png', data: png });
    args = ['-i', inName, '-i', 'logo.png', '-filter_complex', `[1:v]format=rgba,colorchannelmixer=aa=${Number(o.opacity) / 100}[lg];[lg][0:v]scale2ref=w=main_w*${Number(o.scale) / 100}:h=ow/mdar[lg2][base];[base][lg2]overlay=x=${px.replace(/M/g, String(m)).replace(/W/g, 'main_w').replace(/H/g, 'main_h').replace(/\bw\b/g, 'overlay_w').replace(/\bh\b/g, 'overlay_h')}:y=${py.replace(/M/g, String(m)).replace(/W/g, 'main_w').replace(/H/g, 'main_h').replace(/\bw\b/g, 'overlay_w').replace(/\bh\b/g, 'overlay_h')}`];
  } else {
    const font = await fontFile(); ins.push(font);
    const x = px.replace(/M/g, String(m)).replace(/\bw\b/g, 'tw').replace(/\bW\b/g, 'w'), y = py.replace(/M/g, String(m)).replace(/\bh\b/g, 'th').replace(/\bH\b/g, 'h');
    args = ['-i', inName, '-vf', `drawtext=fontfile=/fonts/NotoSans-Bold.ttf:text='${ffEsc(String(o.text))}':fontcolor=${String(o.color)}@${Number(o.opacity) / 100}:fontsize=h*${Number(o.size) / 1000}:borderw=2:bordercolor=black@${Number(o.opacity) / 250}:x=${x}:y=${y}`];
  }
  const blob = await V.runFfmpeg(ins, [...args, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'copy', '-movflags', '+faststart'], 'out.mp4', 'video/mp4', { minBytes: 1024 });
  return result(`${base(vid.name)}-watermarked.mp4`, blob, vid.size, t0);
}, { accept: VIDEO + ',' + IMAGES, multiple: true, keywords: ['watermark video', 'add logo to video', 'video text overlay', 'brand video', 'copyright video'], options: [sel('kind', 'Watermark', [['text', 'Text'], ['image', 'Logo image (add it with the video)']], 'text'), { ...txt('text', 'Text', '© My Channel'), showIf: { key: 'kind', is: 'text' } }, { ...num('size', 'Text size (‰ of height)', 45, 10, 200), showIf: { key: 'kind', is: 'text' } }, { ...col('color', 'Text colour', '#ffffff'), showIf: { key: 'kind', is: 'text' } }, { ...num('scale', 'Logo width (% of video width)', 15, 2, 80), showIf: { key: 'kind', is: 'image' } }, sel('pos', 'Position', [['br', 'Bottom right'], ['bl', 'Bottom left'], ['tr', 'Top right'], ['tl', 'Top left'], ['c', 'Centre']], 'br'), num('margin', 'Margin (px)', 24, 0, 500), num('opacity', 'Opacity (%)', 70, 5, 100)] }, M);

// ══ Slideshow ══════════════════════════════════════════════════════════════
export const slideshow = fileTool('image-slideshow', 'Slideshow Video from Photos', 'play', 'Turn photos into an MP4 slideshow with a set time per photo, optional crossfades and background music — for social media, presentations or memories.', async (files, o) => {
  const imgs = files.filter(isImg), music = files.find(f => !isImg(f)); if (imgs.length < 1) throw new ToolError('Choose some photos (and optionally one audio file for music).'); if (imgs.length > 150) throw new ToolError('Please use at most 150 photos.');
  const V = await core(), L = await import('../canvas'), t0 = performance.now(), [W, H] = SIZES[String(o.size)], d = Number(o.dur), fade = o.fade ? Math.min(Number(o.fadeDur), d / 2) : 0, bg = String(o.bg);
  const ins: { name: string; data: Uint8Array }[] = [];
  for (const [i, f] of imgs.entries()) { const src = await L.decodeImage(f, { name: f.name }); try { const cv = L.makeCanvas(W, H), x = L.ctx2d(cv); x.fillStyle = bg; x.fillRect(0, 0, W, H); const s = o.fit === 'fill' ? Math.max(W / src.w, H / src.h) : Math.min(W / src.w, H / src.h), w = src.w * s, h = src.h * s; src.draw(x, 0, 0, src.w, src.h, (W - w) / 2, (H - h) / 2, w, h); ins.push({ name: `img${String(i).padStart(3, '0')}.jpg`, data: await bytes(await L.toBlob(cv, 'image/jpeg', 0.92)) }); } finally { src.close(); } }
  const n = ins.length, total = n * d - (n - 1) * fade; const args: string[] = [];
  ins.forEach(x => args.push('-loop', '1', '-t', String(d), '-framerate', '30', '-i', x.name));
  let chain = ins.map((_, i) => `[${i}:v]settb=AVTB,fps=30,format=yuv420p[s${i}]`).join(';'), last = 's0';
  if (n > 1) { if (fade > 0) for (let i = 1; i < n; i++) { const out = i === n - 1 ? 'v' : `x${i}`; chain += `;[${last}][s${i}]xfade=transition=fade:duration=${fade}:offset=${(i * (d - fade)).toFixed(3)}[${out}]`; last = out; } else { chain += ';' + ins.map((_, i) => `[s${i}]`).join('') + `concat=n=${n}:v=1:a=0[v]`; last = 'v'; } } else { chain += ';[s0]null[v]'; last = 'v'; }
  if (music) { ins.push({ name: `music.${ext(music.name)}`, data: await bytes(music) }); args.push('-i', `music.${ext(music.name)}`); }
  args.push('-filter_complex', chain, '-map', `[${last}]`, ...(music ? ['-map', `${n}:a`, '-c:a', 'aac', '-b:a', '160k', '-af', `afade=t=out:st=${Math.max(0, total - 2)}:d=2`, '-t', String(total)] : []), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-r', '30', '-movflags', '+faststart');
  const blob = await V.runFfmpeg(ins, args, 'out.mp4', 'video/mp4', { minBytes: 1024 });
  return result('slideshow.mp4', blob, files.reduce((s, f) => s + f.size, 0), t0, { text: `${n} photos → slideshow.mp4 (${W}×${H}, ${total.toFixed(1)} s)   ${human(blob.size)}` });
}, { accept: IMAGES + ',' + AUDIO, multiple: true, keywords: ['slideshow maker', 'photos to video', 'images to video', 'photo slideshow', 'video from pictures', 'crossfade'], options: [sel('size', 'Video size', [['1080p', '1920 × 1080 (16:9)'], ['720p', '1280 × 720'], ['1080v', '1080 × 1920 (Stories, Reels)'], ['1080sq', '1080 × 1080 (square)']], '1080p'), num('dur', 'Seconds per photo', 3, 0.5, 30, 0.5), chk('fade', 'Crossfade between photos', true), { ...num('fadeDur', 'Crossfade length (s)', 0.7, 0.1, 5, 0.1), showIf: { key: 'fade', is: 'true' } }, sel('fit', 'Fit', [['contain', 'Whole photo (bars if needed)'], ['fill', 'Fill the frame (crop)']], 'contain'), col('bg', 'Bar colour', '#000000')] }, M);

// ══ Speech to text (Whisper) ═══════════════════════════════════════════════
async function decode16k(f: File): Promise<Float32Array> {
  const buf = await f.arrayBuffer(); const Ctx = (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
  let audio: AudioBuffer;
  try { const ac = new Ctx(); audio = await ac.decodeAudioData(buf.slice(0)); await ac.close(); }
  catch { const V = await core(); const wav = await V.runFfmpeg([{ name: `in.${ext(f.name)}`, data: new Uint8Array(buf) }], ['-i', `in.${ext(f.name)}`, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le'], 'out.wav', 'audio/wav'); const ac = new Ctx(); audio = await ac.decodeAudioData(await wav.arrayBuffer()); await ac.close(); }
  const off = new OfflineAudioContext(1, Math.ceil(audio.duration * 16000), 16000), src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start(); return (await off.startRendering()).getChannelData(0);
}
const WLANG: [string, string][] = [['auto', 'Detect automatically'], ['english', 'English'], ['spanish', 'Spanish'], ['french', 'French'], ['german', 'German'], ['italian', 'Italian'], ['portuguese', 'Portuguese'], ['dutch', 'Dutch'], ['russian', 'Russian'], ['ukrainian', 'Ukrainian'], ['polish', 'Polish'], ['turkish', 'Turkish'], ['arabic', 'Arabic'], ['hindi', 'Hindi'], ['bengali', 'Bengali'], ['tamil', 'Tamil'], ['urdu', 'Urdu'], ['chinese', 'Chinese'], ['japanese', 'Japanese'], ['korean', 'Korean'], ['vietnamese', 'Vietnamese'], ['indonesian', 'Indonesian'], ['thai', 'Thai'], ['swedish', 'Swedish'], ['greek', 'Greek'], ['hebrew', 'Hebrew']];
export const speechToText = fileTool('speech-to-text', 'Speech to Text & Subtitles (Whisper)', 'play', 'Transcribe audio or video in 25+ languages with OpenAI’s Whisper model running on your device, and save a transcript or SRT/VTT subtitles. Can also translate speech into English.', async (files, o) => {
  const f = files[0]; if (f.size > 300 * 1048576) throw new ToolError('Please use a file under 300 MB.');
  const t0 = performance.now(), audio = await decode16k(f), secs = audio.length / 16000, mins = secs / 60;
  const r = await ai<{ text: string; chunks?: { text: string; timestamp: [number, number | null] }[] }>({ task: 'asr', model: String(o.model), audio, opts: { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5, ...(o.lang !== 'auto' ? { language: String(o.lang) } : {}), task: o.task } }, [audio.buffer]);
  const cues = S.chunksToCues(r.chunks ?? [{ text: r.text, timestamp: [0, secs] }]), name = base(f.name);
  const out = [{ name: `${name}.txt`, blob: new Blob([r.text.trim()], { type: 'text/plain' }) }, { name: `${name}.srt`, blob: new Blob([S.toSrt(cues)], { type: 'application/x-subrip' }) }, { name: `${name}.vtt`, blob: new Blob([S.toVtt(cues)], { type: 'text/vtt' }) }];
  return { text: o.view === 'srt' ? S.toSrt(cues) : r.text.trim(), files: out, stats: [['Audio length', `${mins.toFixed(1)} min`], ['Words', String(r.text.split(/\s+/).filter(Boolean).length)], ['Subtitle cues', String(cues.length)], ['Took', `${((performance.now() - t0) / 1000).toFixed(0)} s`]] };
}, { accept: AUDIO + ',' + VIDEO, keywords: ['speech to text', 'transcribe audio', 'transcription', 'whisper', 'audio to text', 'video to text', 'auto subtitles', 'generate srt', 'captions', 'voice to text', 'translate audio'], options: [sel('model', 'Model', [['onnx-community/whisper-base', 'Whisper Base — more accurate (~205 MB download, once)'], ['Xenova/whisper-tiny', 'Whisper Tiny — fastest (~120 MB download, once)']], 'onnx-community/whisper-base'), sel('lang', 'Spoken language', WLANG, 'auto'), sel('task', 'Task', [['transcribe', 'Transcribe in the spoken language'], ['translate', 'Translate to English']], 'transcribe'), sel('view', 'Show', [['text', 'Transcript'], ['srt', 'Subtitles (SRT)']], 'text')] }, M);

// ══ AI & smart image tools ═════════════════════════════════════════════════
async function toPngBlob(f: File, maxSide = 0): Promise<{ blob: Blob; w: number; h: number }> {
  const L = await import('../canvas'), src = await L.decodeImage(f, { name: f.name });
  try { const s = maxSide && Math.max(src.w, src.h) > maxSide ? maxSide / Math.max(src.w, src.h) : 1, w = Math.round(src.w * s), h = Math.round(src.h * s); return { blob: await L.toBlob(L.render(src, { w, h, sx: 0, sy: 0, sw: src.w, sh: src.h }), 'image/png'), w, h }; } finally { src.close(); }
}
const aiBg = fileTool('x', 'x', 'image', 'x', async (files, o) => {
  const f = files[0], t0 = performance.now(), { blob: png } = await toPngBlob(f, 2048);
  let blob = await ai<Blob>({ task: 'bg', model: String(o.model), image: png });
  if (o.bg === 'color') { const L = await import('../canvas'), src = await L.decodeImage(blob), cv = L.makeCanvas(src.w, src.h), x = L.ctx2d(cv); x.fillStyle = String(o.color); x.fillRect(0, 0, src.w, src.h); src.draw(x, 0, 0, src.w, src.h, 0, 0, src.w, src.h); src.close(); blob = await L.toBlob(cv, 'image/png'); }
  return result(`${base(f.name)}-no-bg.png`, blob, f.size, t0);
}, { accept: IMAGES, options: [sel('model', 'AI model', [['onnx-community/BiRefNet_lite-ONNX', 'Any subject — BiRefNet (best, ~45 MB download)'], ['Xenova/modnet', 'People & portraits — MODNet (fast, ~25 MB)']], 'onnx-community/BiRefNet_lite-ONNX'), sel('bg', 'Background', [['clear', 'Transparent'], ['color', 'Solid colour']], 'clear'), { ...col('color', 'Background colour', '#ffffff'), showIf: { key: 'bg', is: 'color' } }] }, IMG);
const aiUpscale = fileTool('x', 'x', 'image', 'x', async (files, o) => {
  const f = files[0], t0 = performance.now(), { blob: png, w, h } = await toPngBlob(f), gpu = !!(navigator as Navigator & { gpu?: unknown }).gpu, maxIn = o.model.toString().includes('x4') ? (gpu ? 512 : 256) : (gpu ? 768 : 384);
  if (Math.max(w, h) > maxIn) throw new ToolError(`On this device the upscaler takes images up to ${maxIn} px on the longest side (this one is ${Math.max(w, h)} px). Crop or shrink it first.${gpu ? '' : ' Your browser has no WebGPU, so it runs on the CPU and is slow.'}`);
  const blob = await ai<Blob>({ task: 'upscale', model: String(o.model), image: png });
  return result(`${base(f.name)}-upscaled.png`, blob, f.size, t0, { stats: [['Input', `${w} × ${h}`], ['Scale', o.model.toString().includes('x4') ? '4×' : '2×'], ['Took', `${((performance.now() - t0) / 1000).toFixed(0)} s`]] });
}, { accept: IMAGES, options: [sel('model', 'Upscaler', [['Xenova/swin2SR-classical-sr-x2-64', '2× — clean images & graphics (Swin2SR; fast with WebGPU, slow on CPU)'], ['Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr', '4× — real-world photos (Swin2SR, slower)']], 'Xenova/swin2SR-classical-sr-x2-64')] }, IMG);
const vectorize = fileTool('x', 'x', 'image', 'x', async (files, o) => {
  const f = files[0], L = await import('../canvas'), src = await L.decodeImage(f, { name: f.name }), maxS = Number(o.max), s = Math.min(1, maxS / Math.max(src.w, src.h)), w = Math.round(src.w * s), h = Math.round(src.h * s);
  let data: ImageData; try { data = L.ctx2d(L.render(src, { w, h, sx: 0, sy: 0, sw: src.w, sh: src.h })).getImageData(0, 0, w, h); } finally { src.close(); }
  const IT = (await import('imagetracerjs')).default as { imagedataToSVG: (d: ImageData, o: object) => string };
  const presets: Record<string, object> = { logo: { numberofcolors: Number(o.colors), pathomit: 8, ltres: 1, qtres: 1, colorquantcycles: 3, blurradius: 0 }, art: { numberofcolors: Number(o.colors), pathomit: 4, ltres: 0.5, qtres: 0.5, blurradius: 1, blurdelta: 20 }, bw: { numberofcolors: 2, colorsampling: 0, pathomit: 8, ltres: 1, qtres: 1 } };
  const svg = IT.imagedataToSVG(data, { ...presets[String(o.style)], scale: 1, roundcoords: 1, viewbox: true, strokewidth: 0 });
  const blob = new Blob([svg], { type: 'image/svg+xml' }), paths = (svg.match(/<path/g) ?? []).length;
  return { text: `${paths} shapes · ${human(blob.size)}`, html: mediaHtml(blob), files: [{ name: `${base(f.name)}.svg`, blob }], stats: [['Shapes', String(paths)], ['Colours', String(o.style === 'bw' ? 2 : o.colors)], ['Size', human(blob.size)]] };
}, { accept: IMAGES, options: [sel('style', 'Image type', [['logo', 'Logo, icon or flat graphic'], ['art', 'Illustration or photo (more detail)'], ['bw', 'Black & white (line art, signatures)']], 'logo'), { ...num('colors', 'Colours', 8, 2, 64), showIf: { key: 'style', is: ['logo', 'art'] } }, num('max', 'Work at up to (px)', 800, 100, 2000)] }, IMG);
const docScan = fileTool('x', 'x', 'image', 'x', async (files, o) => {
  const L = await import('../canvas'), out: { name: string; blob: Blob }[] = [], pdfImgs: { bytes: Uint8Array; w: number; h: number }[] = []; const notes: string[] = [];
  for (const f of files) {
    const src = await L.decodeImage(f, { name: f.name }); let full: ImageData, small: ImageData, k: number;
    try { const cv = L.render(src, { w: src.w, h: src.h, sx: 0, sy: 0, sw: src.w, sh: src.h }); full = L.ctx2d(cv).getImageData(0, 0, src.w, src.h); k = Math.min(1, 400 / Math.max(src.w, src.h)); const sm = L.scaleCanvas(cv, Math.round(src.w * k), Math.round(src.h * k)); small = L.ctx2d(sm).getImageData(0, 0, sm.width, sm.height); } finally { src.close(); }
    let quad: SC.Pt[] | null = null;
    if (o.corners === 'manual') { const v = String(o.quad).split(/[\s,;]+/).map(Number); if (v.length !== 8 || v.some(x => !Number.isFinite(x))) throw new ToolError('Enter 8 numbers: the x,y of the top-left, top-right, bottom-right and bottom-left corners as % of the photo.'); quad = [0, 2, 4, 6].map(i => [(v[i] / 100) * full.width, (v[i + 1] / 100) * full.height] as SC.Pt); }
    else { const q = SC.findDocument(SC.toGray(small.data), small.width, small.height); if (q) quad = q.map(([x, y]) => [x / k, y / k] as SC.Pt); else notes.push(`${f.name}: no page outline found — the whole photo was used (try a darker background, or enter the corners).`); }
    if (!quad) quad = [[0, 0], [full.width - 1, 0], [full.width - 1, full.height - 1], [0, full.height - 1]];
    const dst = (a: SC.Pt, b: SC.Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]), qw = Math.max(dst(quad[0], quad[1]), dst(quad[3], quad[2])), qh = Math.max(dst(quad[0], quad[3]), dst(quad[1], quad[2]));
    let W = Math.round(qw), H = Math.round(qh); if (o.paper !== 'auto') { const r = o.paper === 'a4' ? 297 / 210 : 11 / 8.5; if (H >= W) H = Math.round(W * r); else W = Math.round(H * r); }
    const sc = Math.min(1, 2480 / Math.max(W, H)); W = Math.round(W * sc); H = Math.round(H * sc);
    const flat = SC.enhance(SC.warp(full.data, full.width, full.height, quad, W, H), W, H, String(o.look) as 'bw');
    const cv = L.makeCanvas(W, H); L.ctx2d(cv).putImageData(new ImageData(flat as Uint8ClampedArray<ArrayBuffer>, W, H), 0, 0);
    const jpg = await L.toBlob(cv, 'image/jpeg', 0.9); out.push({ name: `${base(f.name)}-scan.jpg`, blob: jpg }); pdfImgs.push({ bytes: await bytes(jpg), w: W, h: H });
  }
  if (o.pdf) { const { PDFDocument } = await import('pdf-lib'), doc = await PDFDocument.create(); for (const p of pdfImgs) { const img = await doc.embedJpg(p.bytes), pw = 595.28, ph = (pw * p.h) / p.w; doc.addPage([pw, ph]).drawImage(img, { x: 0, y: 0, width: pw, height: ph }); } out.push({ name: 'scan.pdf', blob: new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' }) }); }
  return { text: `${files.length} page(s) scanned.${notes.length ? '\n' + notes.join('\n') : ''}`, html: mediaHtml(out[0].blob), files: out, stats: [['Pages', String(files.length)]] };
}, { accept: IMAGES, multiple: true, options: [sel('corners', 'Find the page', [['auto', 'Automatically'], ['manual', 'I will enter the corners']], 'auto'), { ...txt('quad', 'Corners as % (TLx,TLy, TRx,TRy, BRx,BRy, BLx,BLy)', '10,8, 90,10, 92,92, 8,90'), showIf: { key: 'corners', is: 'manual' } }, sel('look', 'Look', [['bw', 'Black & white document'], ['gray', 'Greyscale'], ['color', 'Colour (enhanced)']], 'bw'), sel('paper', 'Page shape', [['auto', 'As photographed'], ['a4', 'A4'], ['letter', 'US Letter']], 'a4'), chk('pdf', 'Also save all pages as one PDF', true)] }, IMG);
export const aiImageTools = combine({ id: 'ai-image-tools', name: 'AI Background Remover, Upscaler, Vectoriser & Document Scanner', description: 'Remove any background with an AI model, enlarge photos 2× or 4× with AI super-resolution, trace an image into a scalable SVG, or turn a phone photo of a page into a flat, clean scan and PDF — all on your device.', icon: 'image', category: IMG, audience: 'consumer', modeLabel: 'Tool', accept: IMAGES, keywords: ['ai background remover', 'remove background', 'transparent background', 'upscale image', 'ai upscaler', 'super resolution', 'enlarge photo', 'image to svg', 'vectorize', 'trace bitmap', 'png to svg', 'document scanner', 'scan to pdf', 'camscanner', 'perspective correction'] }, [member('bg', 'AI background remover', aiBg), member('upscale', 'AI upscaler (2× / 4×)', aiUpscale), member('vector', 'Image → SVG vectoriser', vectorize), member('scan', 'Document scanner', docScan)]);

export const mediaTools2: ToolDef[] = [mergeVideos, subtitleTools, watermarkVideo, slideshow, speechToText];
export { readBytes };
