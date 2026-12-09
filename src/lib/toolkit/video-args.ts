// ffmpeg argument builders and log parsing for the video tools (pure, so they can be unit-tested).
export type VO = Record<string, string | number | boolean>;
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
const n = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
export const parseTime = (s: string): number => { const t = String(s).trim(); if (!t) return 0; if (/^\d+(\.\d+)?$/.test(t)) return Number(t); const p = t.split(':').map(Number); if (p.some(x => !Number.isFinite(x)) || p.length > 3) return NaN; return p.reduce((a, b) => a * 60 + b, 0); };
export const fmtTime = (s: number): string => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s - h * 3600 - m * 60; return `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${sec.toFixed(1).padStart(4, '0')}`; };

/** atempo only accepts 0.5–2, so chain it for other speeds. */
export function atempoChain(speed: number): string[] { const out: string[] = []; let s = speed; while (s > 2) { out.push('atempo=2'); s /= 2; } while (s < 0.5) { out.push('atempo=0.5'); s /= 0.5; } out.push(`atempo=${+s.toFixed(4)}`); return out; }

export const VIDEO_OUT: Record<string, { ext: string; mime: string; v: string[]; a: string[]; audioOnly?: boolean }> = {
  mp4: { ext: 'mp4', mime: 'video/mp4', v: ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'], a: ['-c:a', 'aac', '-b:a', '128k'] },
  webm: { ext: 'webm', mime: 'video/webm', v: ['-c:v', 'libvpx', '-b:v', '1.5M', '-deadline', 'realtime', '-cpu-used', '5'], a: ['-c:a', 'libvorbis'] },
  mov: { ext: 'mov', mime: 'video/quicktime', v: ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'], a: ['-c:a', 'aac', '-b:a', '128k'] },
  mkv: { ext: 'mkv', mime: 'video/x-matroska', v: ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'], a: ['-c:a', 'aac', '-b:a', '128k'] },
  mp3: { ext: 'mp3', mime: 'audio/mpeg', v: [], a: ['-c:a', 'libmp3lame', '-q:a', '2'], audioOnly: true },
  m4a: { ext: 'm4a', mime: 'audio/mp4', v: [], a: ['-c:a', 'aac', '-b:a', '160k'], audioOnly: true },
  wav: { ext: 'wav', mime: 'audio/wav', v: [], a: ['-c:a', 'pcm_s16le'], audioOnly: true },
  ogg: { ext: 'ogg', mime: 'audio/ogg', v: [], a: ['-c:a', 'libvorbis', '-q:a', '5'], audioOnly: true },
};

export interface Job { args: string[]; out: string; mime: string; multi?: boolean }
const crf = (q: number) => ['-crf', String(Math.max(18, Math.min(40, Math.round(q))))];

export function buildJob(mode: string, o: VO, input: string, base: string): Job {
  const inp = ['-i', input];
  switch (mode) {
    case 'convert': {
      const f = VIDEO_OUT[String(o.format)]; if (!f) throw new Error('Choose an output format.');
      const args = [...inp]; if (f.audioOnly) args.push('-vn', ...f.a); else args.push(...f.v, ...(f.v.includes('libx264') ? crf(n(o.crf, 23)) : []), ...f.a);
      return { args, out: `${base}.${f.ext}`, mime: f.mime };
    }
    case 'compress': {
      const h = n(o.maxHeight, 720), vf = h > 0 ? ['-vf', `scale=-2:'min(${h},ih)'`] : [], f = VIDEO_OUT.mp4;
      return { args: [...inp, ...vf, '-c:v', 'libx264', '-preset', String(o.preset || 'veryfast'), ...crf(n(o.crf, 28)), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', `${n(o.audioKbps, 96)}k`], out: `${base}-small.mp4`, mime: f.mime };
    }
    case 'trim': {
      const s = parseTime(str(o.start)), e = str(o.end).trim() ? parseTime(str(o.end)) : NaN;
      if (Number.isNaN(s) || s < 0) throw new Error('Start time must look like 12.5, 1:30 or 0:01:30.'); if (str(o.end).trim() && (Number.isNaN(e) || e <= s)) throw new Error('End time must be after the start time.');
      const range = ['-ss', String(s), ...(str(o.end).trim() ? ['-t', String(+(e - s).toFixed(3))] : [])], ext = String(o.ext || 'mp4');
      const f = VIDEO_OUT[ext] ?? VIDEO_OUT.mp4;
      return o.copy ? { args: [...range, ...inp, '-c', 'copy', '-avoid_negative_ts', 'make_zero'], out: `${base}-trim.${ext}`, mime: f.mime } : { args: [...range, ...inp, ...f.v, ...crf(n(o.crf, 23)), ...f.a], out: `${base}-trim.${f.ext}`, mime: f.mime };
    }
    case 'transform': {
      const vf: string[] = [], af: string[] = [], speed = n(o.speed, 1);
      if (o.crop && o.crop !== 'none') { const r = String(o.crop).split(':').map(Number); vf.push(`crop='if(gte(iw/ih,${r[0]}/${r[1]}),ih*${r[0]}/${r[1]},iw)':'if(gte(iw/ih,${r[0]}/${r[1]}),ih,iw*${r[1]}/${r[0]})'`); }
      const w = n(o.width, 0); if (w > 0) vf.push(`scale=${Math.round(w / 2) * 2}:-2`);
      if (o.rotate === '90') vf.push('transpose=1'); else if (o.rotate === '270') vf.push('transpose=2'); else if (o.rotate === '180') vf.push('hflip,vflip');
      if (o.flip === 'h' || o.flip === 'both') vf.push('hflip'); if (o.flip === 'v' || o.flip === 'both') vf.push('vflip');
      if (speed !== 1) { if (speed < 0.25 || speed > 8) throw new Error('Speed must be between 0.25× and 8×.'); vf.push(`setpts=PTS/${speed}`); af.push(...atempoChain(speed)); }
      if (!vf.length) throw new Error('Choose at least one change: size, crop, rotation, flip or speed.');
      return { args: [...inp, '-vf', vf.join(','), ...(af.length && !o.mute ? ['-af', af.join(',')] : []), ...(o.mute ? ['-an'] : []), ...VIDEO_OUT.mp4.v, ...crf(n(o.crf, 23)), ...(o.mute ? [] : VIDEO_OUT.mp4.a)], out: `${base}-edited.mp4`, mime: 'video/mp4' };
    }
    case 'audio': {
      if (o.action === 'mute') { const ext = input.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? 'mp4', f = Object.values(VIDEO_OUT).find(x => x.ext === ext) ?? VIDEO_OUT.mp4; return { args: [...inp, '-an', '-c:v', 'copy'], out: `${base}-silent.${f.ext}`, mime: f.mime }; }
      const f = VIDEO_OUT[String(o.audioFormat)]; if (!f?.audioOnly) throw new Error('Choose an audio format.'); return { args: [...inp, '-vn', ...f.a], out: `${base}.${f.ext}`, mime: f.mime };
    }
    case 'gif': {
      const fps = n(o.fps, 12), w = n(o.width, 480), s = str(o.start).trim() ? parseTime(str(o.start)) : 0, len = n(o.length, 5);
      if (Number.isNaN(s) || s < 0) throw new Error('Start time must look like 12.5 or 1:30.'); if (len <= 0 || len > 60) throw new Error('GIF length must be between 1 and 60 seconds.');
      return { args: ['-ss', String(s), '-t', String(len), ...inp, '-vf', `fps=${fps},scale=${w}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=${n(o.colors, 128)}[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4`, '-loop', o.loop ? '0' : '-1'], out: `${base}.gif`, mime: 'image/gif' };
    }
    case 'frames': {
      const fmt = o.fmt === 'jpg' ? 'jpg' : 'png', max = Math.min(n(o.max, 60), 300);
      if (o.how === 'at') { const t = parseTime(str(o.at)); if (Number.isNaN(t) || t < 0) throw new Error('Time must look like 12.5 or 1:30.'); return { args: ['-ss', String(t), ...inp, '-frames:v', '1', ...(fmt === 'jpg' ? ['-q:v', '2'] : [])], out: `${base}-${String(t).replace('.', '_')}s.${fmt}`, mime: `image/${fmt === 'jpg' ? 'jpeg' : 'png'}` }; }
      const every = Math.max(0.04, n(o.every, 1)); return { args: [...inp, '-vf', `fps=1/${every}`, '-frames:v', String(max), ...(fmt === 'jpg' ? ['-q:v', '2'] : []), `${base}-%04d.${fmt}`], out: `${base}-%04d.${fmt}`, mime: `image/${fmt === 'jpg' ? 'jpeg' : 'png'}`, multi: true };
    }
    case 'sheet': {
      const cols = Math.max(1, Math.min(10, n(o.cols, 4))), rows = Math.max(1, Math.min(10, n(o.rows, 3))), tw = n(o.tile, 320), total = cols * rows;
      return { args: [...inp, '-vf', `fps=${total}/${Math.max(1, n(o.duration, 60))},scale=${tw}:-1,tile=${cols}x${rows}:padding=4:margin=4:color=black`, '-frames:v', '1', '-q:v', '2'], out: `${base}-sheet.jpg`, mime: 'image/jpeg' };
    }
    default: throw new Error('Unknown video operation.');
  }
}

export interface Probe { duration?: number; width?: number; height?: number; fps?: number; videoCodec?: string; audioCodec?: string; sampleRate?: number; channels?: string; bitrateKbps?: number; hasAudio: boolean; hasVideo: boolean; container?: string }
export function parseProbe(log: string): Probe {
  const p: Probe = { hasAudio: false, hasVideo: false };
  const d = log.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/); if (d) p.duration = +d[1] * 3600 + +d[2] * 60 + +d[3];
  const br = log.match(/bitrate:\s*(\d+)\s*kb\/s/); if (br) p.bitrateKbps = +br[1];
  const c = log.match(/Input #0,\s*([^,]+(?:,[^,]+)*?),\s*from/); if (c) p.container = c[1].split(',')[0];
  const v = log.match(/Stream #\d+:\d+[^:]*: Video: (\w+)[^\n]*?(\d{2,5})x(\d{2,5})/); if (v) { p.hasVideo = true; p.videoCodec = v[1]; p.width = +v[2]; p.height = +v[3]; const fps = log.match(/Video:[^\n]*?([\d.]+) fps/); if (fps) p.fps = +fps[1]; }
  const a = log.match(/Stream #\d+:\d+[^:]*: Audio: (\w+)[^\n]*?(\d+) Hz,\s*([\w. ]+?)(?:,|\n)/); if (a) { p.hasAudio = true; p.audioCodec = a[1]; p.sampleRate = +a[2]; p.channels = a[3]; }
  return p;
}
