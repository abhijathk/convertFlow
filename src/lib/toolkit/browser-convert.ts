// ffmpeg arguments for converting a downloaded media file in the browser (ffmpeg.wasm), for the Downloader's formats.
// Pure, so it can be unit-tested; the Downloader feeds the result to runFfmpeg.
import type { Format } from './download-cmd';
import { VIDEO_OUT, parseTime } from './video-args';

export interface BrowserJob { args: string[]; ext: string; mime: string }
/** Formats the in-browser engine cannot make: its libopus build crashes ("memory access out of bounds") on any input. */
export const BROWSER_UNSUPPORTED: Format[] = ['opus'];

const AUDIO: Partial<Record<Format, { ext: string; mime: string; codec: string[]; lossless?: boolean }>> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', codec: ['-c:a', 'libmp3lame'] },
  m4a: { ext: 'm4a', mime: 'audio/mp4', codec: ['-c:a', 'aac'] },
  aac: { ext: 'aac', mime: 'audio/aac', codec: ['-c:a', 'aac'] },
  ogg: { ext: 'ogg', mime: 'audio/ogg', codec: ['-c:a', 'libvorbis'] },
  flac: { ext: 'flac', mime: 'audio/flac', codec: ['-c:a', 'flac'], lossless: true },
  wav: { ext: 'wav', mime: 'audio/wav', codec: ['-c:a', 'pcm_s16le'], lossless: true },
};

/** Arguments after `-i <input>`: trim, then the format's codecs. Quality is a height for video or kbps for audio ('best' = default). */
export function browserJob(format: Format, quality: string, start = '', end = ''): BrowserJob {
  if (BROWSER_UNSUPPORTED.includes(format)) throw new Error(`${format.toUpperCase()} cannot be made in the browser. Pick another format, or use the helper.`);
  const out: string[] = [], s = start.trim(), e = end.trim();
  if (s) { const t = parseTime(s); if (Number.isNaN(t) || t < 0) throw new Error('Start time must look like 12.5, 1:30 or 0:01:30.'); out.push('-ss', String(t)); }
  if (e) { const t = parseTime(e); if (Number.isNaN(t) || t <= (s ? parseTime(s) : 0)) throw new Error('End time must be after the start time.'); out.push('-to', String(t)); }
  const a = AUDIO[format];
  if (a) {
    const rate = !a.lossless ? (/^\d+$/.test(quality) ? quality : format === 'opus' ? '128' : '192') : '';
    return { args: [...out, '-vn', ...a.codec, ...(rate ? ['-b:a', `${rate}k`] : [])], ext: a.ext, mime: a.mime };
  }
  const h = /^\d+$/.test(quality) ? Number(quality) : 0;
  if (format === 'gif') return { args: [...out, '-an', '-vf', `fps=12,scale=-2:'min(${h || 480},ih)':flags=lanczos`, '-loop', '0'], ext: 'gif', mime: 'image/gif' };
  if (format === 'thumb') return { args: [...(s ? out : ['-ss', '1']), '-frames:v', '1', '-q:v', '2'], ext: 'jpg', mime: 'image/jpeg' };
  const f = VIDEO_OUT[format];
  if (!f) throw new Error('That format cannot be made in the browser.');
  return { args: [...out, ...(h ? ['-vf', `scale=-2:'min(${h},ih)'`] : []), ...f.v, ...f.a], ext: f.ext, mime: f.mime };
}

/** True when the file can be saved as it is: same container, no trim and no size change. */
export function needsNoConversion(fileExt: string, format: Format, quality: string, start = '', end = ''): boolean {
  const same = fileExt.toLowerCase().replace(/^\./, '') === (format === 'thumb' ? '' : format);
  return same && !start.trim() && !end.trim() && (quality === 'best' || AUDIO[format] !== undefined && !!AUDIO[format]!.lossless);
}
