// Builds yt-dlp / curl / ffmpeg commands for saving a video, reel or file. Nothing is fetched here: sites such as
// YouTube, Instagram and TikTok do not let a web page read their video files, so the command is run on your own computer.

export class LinkError extends Error {}
export type Site = 'youtube' | 'instagram' | 'tiktok';

const SITES: Record<Site, { hosts: RegExp; name: string }> = {
  youtube: { hosts: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i, name: 'YouTube' },
  instagram: { hosts: /(^|\.)(instagram\.com|instagr\.am)$/i, name: 'Instagram' },
  tiktok: { hosts: /(^|\.)(tiktok\.com)$/i, name: 'TikTok' },
};

export function parseUrl(input: string): URL {
  let t = input.trim().split(/\s+/)[0] ?? '';
  if (!t) throw new LinkError('Paste a link first.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = `https://${t}`;
  try {
    const u = new URL(t);
    // a real address has a dot in its host name ("not a link" would otherwise become https://not/)
    if (!/^https?:$/.test(u.protocol) || !/\.|^localhost$|^\[/.test(u.hostname)) throw new Error();
    return u;
  } catch { throw new LinkError('That does not look like a web link. Paste the full address, for example https://…'); }
}

export function siteOf(u: URL): Site | null {
  for (const [k, v] of Object.entries(SITES)) if (v.hosts.test(u.hostname)) return k as Site;
  return null;
}

/** The clip's id and kind, or a LinkError when the link is for another site or is not a single video. */
export function identify(input: string, site: Site): { url: URL; id: string; kind: string; playlist?: string } {
  const url = parseUrl(input), found = siteOf(url);
  if (found !== site) throw new LinkError(`This tool is for ${SITES[site].name} links${found ? ` — that is a ${SITES[found].name} link, so use the ${SITES[found].name} tool` : ''}.`);
  const p = url.pathname.split('/').filter(Boolean);
  if (site === 'youtube') {
    const list = url.searchParams.get('list') ?? undefined;
    if (url.hostname.endsWith('youtu.be') && p[0]) return { url, id: p[0], kind: 'video', playlist: list };
    const v = url.searchParams.get('v');
    if (v) return { url, id: v, kind: 'video', playlist: list };
    if (['shorts', 'live', 'embed'].includes(p[0]) && p[1]) return { url, id: p[1], kind: p[0] === 'shorts' ? 'Short' : 'video', playlist: list };
    if (p[0] === 'playlist' && list) return { url, id: list, kind: 'playlist', playlist: list };
    throw new LinkError('No video found in that YouTube link. Use a link like https://www.youtube.com/watch?v=… or https://youtu.be/…');
  }
  if (site === 'instagram') {
    const i = p.findIndex(x => ['reel', 'reels', 'p', 'tv'].includes(x));
    if (i >= 0 && p[i + 1]) return { url, id: p[i + 1], kind: p[i] === 'p' ? 'post' : p[i] === 'tv' ? 'IGTV video' : 'reel' };
    if (p[0] === 'stories' && p[2]) return { url, id: p[2], kind: 'story' };
    throw new LinkError('No reel or post found in that link. Use a link like https://www.instagram.com/reel/…');
  }
  const vid = p.indexOf('video');
  if (vid >= 0 && p[vid + 1]) return { url, id: p[vid + 1], kind: 'video' };
  if (/^(vm|vt)\./i.test(url.hostname) && p[0]) return { url, id: p[0], kind: 'video (short link)' };
  if (p[0] === 't' && p[1]) return { url, id: p[1], kind: 'video (short link)' };
  throw new LinkError('No TikTok video found in that link. Use a link like https://www.tiktok.com/@name/video/…');
}

/** Quote for bash/zsh and PowerShell. */
export const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const dq = (s: string) => `"${s.replace(/"/g, '\\"')}"`;

export type Format = 'mp4' | 'webm' | 'mkv' | 'mov' | 'gif' | 'mp3' | 'm4a' | 'aac' | 'opus' | 'ogg' | 'flac' | 'wav' | 'thumb';
export type FormatGroup = 'video' | 'audio' | 'image';
/** Every format the Downloader offers, in the order shown. The helper accepts the same list (see FORMATS there). */
export const FORMATS: { id: Format; group: FormatGroup; label: string; hint: string; lossless?: boolean }[] = [
  { id: 'mp4', group: 'video', label: 'MP4', hint: 'Plays everywhere' },
  { id: 'webm', group: 'video', label: 'WebM', hint: 'Smaller, for the web' },
  { id: 'mkv', group: 'video', label: 'MKV', hint: 'Keeps every track' },
  { id: 'mov', group: 'video', label: 'MOV', hint: 'For Apple apps' },
  { id: 'gif', group: 'video', label: 'GIF', hint: 'Short silent loop' },
  { id: 'mp3', group: 'audio', label: 'MP3', hint: 'Plays everywhere' },
  { id: 'm4a', group: 'audio', label: 'M4A', hint: 'Apple, good quality' },
  { id: 'aac', group: 'audio', label: 'AAC', hint: 'Small and clear' },
  { id: 'opus', group: 'audio', label: 'Opus', hint: 'Smallest for speech' },
  { id: 'ogg', group: 'audio', label: 'OGG', hint: 'Open format' },
  { id: 'flac', group: 'audio', label: 'FLAC', hint: 'Lossless', lossless: true },
  { id: 'wav', group: 'audio', label: 'WAV', hint: 'Lossless, large', lossless: true },
  { id: 'thumb', group: 'image', label: 'Thumbnail', hint: 'Cover picture (JPG)' },
];
export const formatInfo = (f: Format) => FORMATS.find(x => x.id === f)!;
/** Formats that carry a picture track (subtitles, chapters and re-encoding apply to these). */
export const isVideo = (f: Format) => f === 'mp4' || f === 'webm' || f === 'mkv' || f === 'mov';
export const isAudio = (f: Format) => formatInfo(f)?.group === 'audio';

export interface DlOptions {
  format: Format;
  /** Height cap in pixels ('best' = no cap) for video; kbps for audio. */
  quality: string;
  playlist?: boolean;
  /** Which playlist entries, e.g. "1-5,8". */
  items?: string;
  subtitles?: boolean;
  /** Subtitle languages, e.g. "en.*,es". */
  subLangs?: string;
  /** Save subtitles as a separate .srt file instead of embedding them. */
  subsFile?: boolean;
  thumbnail?: boolean;
  metadata?: boolean;
  chapters?: boolean;
  /** Re-encode to H.264/AAC so it plays in QuickTime, iPhone and most TVs. */
  recode?: boolean;
  /** Use the login of a browser (private or age-restricted posts). */
  cookies?: boolean;
  browser?: string;
  start?: string;
  end?: string;
  name?: string;
  /** Speed limit such as 500K or 2M. */
  rate?: string;
  /** Four connections at once. */
  fast?: boolean;
  /** Record a live stream from its beginning. */
  live?: boolean;
  /** Remember what was downloaded and skip it next time. */
  archive?: boolean;
  /** One folder per uploader. */
  folders?: boolean;
}

export function formatSelector(o: Pick<DlOptions, 'format' | 'quality'>): string[] {
  const h = /^\d+$/.test(o.quality) ? o.quality : '';
  if (o.format === 'thumb') return ['--skip-download', '--write-thumbnail', '--convert-thumbnails', 'jpg'];
  if (o.format === 'mp3') return ['-x', '--audio-format', 'mp3', '--audio-quality', /^\d+$/.test(o.quality) ? `${o.quality}K` : '0'];
  if (isAudio(o.format)) {
    // ffmpeg names Ogg Vorbis "vorbis"; lossless formats have no bitrate to choose
    const a = ['-x', '--audio-format', o.format === 'ogg' ? 'vorbis' : o.format];
    if (!formatInfo(o.format).lossless && /^\d+$/.test(o.quality)) a.push('--audio-quality', `${o.quality}K`);
    return a;
  }
  const cap = h ? `[height<=${h}]` : '', mp4 = dq(`bv*${cap}[ext=mp4]+ba[ext=m4a]/b${cap}[ext=mp4]/bv*${cap}+ba/b${cap}/b`);
  if (o.format === 'webm') return ['-f', dq(`bv*${cap}[ext=webm]+ba[ext=webm]/b${cap}[ext=webm]/b${cap}/b`), '--merge-output-format', 'webm'];
  if (o.format === 'mkv') return ['-f', dq(`bv*${cap}+ba/b${cap}/b`), '--merge-output-format', 'mkv'];
  // MOV takes the MP4-friendly streams and only changes the container, so nothing is re-encoded
  if (o.format === 'mov') return ['-f', mp4, '--merge-output-format', 'mp4', '--remux-video', 'mov'];
  if (o.format === 'gif') return ['-f', dq(`bv*${cap}[ext=mp4]/bv*${cap}/b${cap}/b`), '--recode-video', 'gif'];
  return ['-f', mp4, '--merge-output-format', 'mp4'];
}

export const BROWSERS = ['chrome', 'firefox', 'safari', 'edge', 'brave', 'chromium', 'opera', 'vivaldi'] as const;

/** The arguments between `yt-dlp` and the output template. The helper builds the same list (see its build_args). */
export function ytdlpArgs(o: DlOptions): string[] {
  const a = [...formatSelector(o)], video = isVideo(o.format);
  a.push(o.playlist ? '--yes-playlist' : '--no-playlist');
  if (o.playlist && o.items?.trim()) a.push('--playlist-items', o.items.replace(/\s+/g, ''));
  if (o.subtitles && video) a.push('--write-subs', '--write-auto-subs', '--sub-langs', dq(o.subLangs?.trim() || 'en.*'), ...(o.subsFile ? ['--convert-subs', 'srt'] : ['--embed-subs']));
  if (o.thumbnail && o.format !== 'thumb') a.push('--embed-thumbnail');
  if (o.metadata) a.push('--embed-metadata');
  if (o.chapters && video) a.push('--embed-chapters');
  if (o.recode && video) a.push('--recode-video', 'mp4');
  const browser = o.browser || (o.cookies ? 'chrome' : '');
  if (browser) a.push('--cookies-from-browser', browser);
  const s = (o.start ?? '').trim(), e = (o.end ?? '').trim();
  if (s || e) a.push('--download-sections', dq(`*${s || '0'}-${e || 'inf'}`));
  if (o.rate?.trim()) a.push('--limit-rate', o.rate.trim());
  if (o.fast) a.push('-N', '4');
  if (o.live) a.push('--live-from-start');
  return a;
}

export function ytdlp(url: string, o: DlOptions): string {
  const a = ['yt-dlp', ...ytdlpArgs(o)];
  if (o.archive) a.push('--download-archive', 'downloaded.txt');
  a.push('-o', dq(`${o.folders ? '%(uploader)s/' : ''}${(o.name ?? '').trim().replace(/["\\/]/g, '') || '%(title)s'} [%(id)s].%(ext)s`), q(url));
  return a.join(' ');
}

export const INSTALL = [
  'Install once (needs yt-dlp and ffmpeg):',
  '  macOS     brew install yt-dlp ffmpeg',
  '  Windows   winget install yt-dlp ffmpeg',
  '  Linux     pipx install yt-dlp   (and install ffmpeg from your package manager)',
  'Update when a site changes:  yt-dlp -U',
].join('\n');

export const RIGHTS = 'Only save videos you made, have permission to use, or that are licensed for download. Sites’ terms and copyright still apply.';

export type Tool = 'yt-dlp' | 'curl' | 'wget' | 'aria2c' | 'ffmpeg' | 'gallery-dl';
export function direct(url: string, tool: Tool, file: string): string {
  const out = file.trim().replace(/["'\\/]/g, '');
  switch (tool) {
    case 'curl': return `curl -L --fail ${out ? `-o ${q(out)}` : '-O'} ${q(url)}`;
    case 'wget': return `wget ${out ? `-O ${q(out)} ` : ''}${q(url)}`;
    case 'aria2c': return `aria2c -x 8 -s 8 ${out ? `-o ${q(out)} ` : ''}${q(url)}`;
    case 'ffmpeg': return `ffmpeg -i ${q(url)} -c copy ${q(out || 'video.mp4')}`;
    case 'gallery-dl': return `gallery-dl ${q(url)}`;
    default: return `yt-dlp ${q(url)}`;
  }
}

/** Suggests the right program for a link. */
export function advise(u: URL): { tool: Tool; why: string } {
  const path = u.pathname.toLowerCase(), site = siteOf(u);
  if (/\.(m3u8|mpd)$/.test(path)) return { tool: 'ffmpeg', why: 'a streaming playlist (HLS or DASH), which ffmpeg or yt-dlp can join into one file' };
  if (/\.(mp4|webm|mkv|mov|mp3|m4a|wav|flac|zip|rar|7z|pdf|iso|dmg|exe|png|jpe?g|gif|webp|svg|txt|csv|json|epub|docx?|xlsx?|pptx?)$/.test(path)) return { tool: 'curl', why: 'a direct link to a file' };
  if (site) return { tool: 'yt-dlp', why: `a ${SITES[site].name} page` };
  if (/(imgur|flickr|pinterest|deviantart|artstation|reddit\.com\/r\/[^/]+\/comments|twitter|x\.com|tumblr)/i.test(u.hostname + u.pathname)) return { tool: 'gallery-dl', why: 'an image or gallery site' };
  return { tool: 'yt-dlp', why: 'a web page that may hold a video (yt-dlp supports over a thousand sites)' };
}

// ---- what this particular video offers ------------------------------------------------------------------------------
// `yt-dlp -J <link>` prints the clip's details as JSON, and `yt-dlp -F <link>` as a table. Pasting either here lets the
// quality choices follow the real video instead of a fixed list.
export interface VideoRung { height: number; fps: number; label: string; size?: number; ext: string; codec?: string }
export interface VideoInfo { title: string; uploader?: string; duration?: number; rungs: VideoRung[]; audioKbps: number[]; audioSize?: number; hasAudio: boolean; source: 'json' | 'table' }

const UNIT: Record<string, number> = { KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, KB: 1000, MB: 1e6, GB: 1e9 };
const rungLabel = (h: number, fps: number) => `${h >= 2160 ? '4K' : h >= 1440 ? '1440p' : `${h}p`}${fps > 30 ? String(Math.round(fps)) : ''}`;

function build(title: string, uploader: string | undefined, duration: number | undefined, vids: { height: number; fps: number; size?: number; ext: string; codec?: string }[], auds: { abr: number; size?: number }[], source: VideoInfo['source']): VideoInfo {
  const by = new Map<number, { height: number; fps: number; size?: number; ext: string; codec?: string }>();
  for (const v of vids) { const cur = by.get(v.height); if (!cur || v.fps > cur.fps || (v.fps === cur.fps && (v.size ?? 0) > (cur.size ?? 0))) by.set(v.height, v); }
  const rungs = [...by.values()].sort((a, b) => b.height - a.height).map(v => ({ ...v, label: rungLabel(v.height, v.fps) }));
  const kbps = [...new Set(auds.filter(a => a.abr > 0).map(a => Math.round(a.abr)))].sort((a, b) => b - a);
  const best = auds.slice().sort((a, b) => b.abr - a.abr)[0];
  return { title, uploader, duration, rungs, audioKbps: kbps, audioSize: best?.size, hasAudio: auds.length > 0, source };
}

export function parseInfo(text: string): VideoInfo {
  const t = text.trim(); if (!t) throw new LinkError('Paste the result first.');
  const brace = t.indexOf('{');
  if (brace >= 0) {
    let j: { title?: string; uploader?: string; channel?: string; duration?: number; formats?: Record<string, unknown>[]; entries?: unknown[] };
    try { j = JSON.parse(t.slice(brace)); } catch { throw new LinkError('That text is not complete. Copy everything the command printed, from the first { to the last }.'); }
    if (j.entries && !j.formats) throw new LinkError('That link is a playlist. Paste a single video’s link, or add --no-playlist to the check command.');
    const fm = j.formats ?? []; if (!fm.length) throw new LinkError('No formats were listed for this video.');
    const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : undefined);
    const vids = fm.filter(f => f.vcodec && f.vcodec !== 'none' && num(f.height)).map(f => ({ height: num(f.height)!, fps: num(f.fps) ?? 30, size: num(f.filesize) ?? num(f.filesize_approx), ext: String(f.ext ?? 'mp4'), codec: String(f.vcodec ?? '').split('.')[0] }));
    const auds = fm.filter(f => (!f.vcodec || f.vcodec === 'none') && f.acodec && f.acodec !== 'none').map(f => ({ abr: num(f.abr) ?? num(f.tbr) ?? 0, size: num(f.filesize) ?? num(f.filesize_approx) }));
    // a file that holds video and sound together counts as having sound
    const muxed = fm.some(f => f.vcodec && f.vcodec !== 'none' && f.acodec && f.acodec !== 'none');
    if (!vids.length && !auds.length) throw new LinkError('No video or audio formats were found in that result.');
    const info = build(String(j.title ?? 'This video'), j.uploader ?? j.channel, num(j.duration), vids, auds, 'json'); if (muxed && !info.hasAudio) info.hasAudio = true; return info;
  }
  const vids: { height: number; fps: number; size?: number; ext: string; codec?: string }[] = [], auds: { abr: number; size?: number }[] = [];
  for (const line of t.split('\n')) {
    const m = /^(\S+)\s+(\S+)\s+(\d+x\d+|audio only)\b(.*)$/.exec(line.trim()); if (!m) continue;
    const rest = m[4], sz = /([\d.]+)\s*(KiB|MiB|GiB|KB|MB|GB)/.exec(rest), size = sz ? Math.round(parseFloat(sz[1]) * UNIT[sz[2]]) : undefined;
    if (m[3] === 'audio only') { const abr = /(\d+)k\b/.exec(rest); auds.push({ abr: abr ? Number(abr[1]) : 0, size }); continue; }
    if (/audio only/.test(rest) && !/video only|avc|vp0?9|av01|hev/.test(rest)) continue;
    const fps = /\b(\d{2,3})\s+\|/.exec(rest)?.[1] ?? /^\s+(\d{2,3})\b/.exec(rest)?.[1];
    vids.push({ height: Number(m[3].split('x')[1]), fps: fps ? Number(fps) : 30, size, ext: m[2], codec: /avc1|vp0?9|av01|hev/.exec(rest)?.[0] });
  }
  if (!vids.length && !auds.length) throw new LinkError('Could not read that. Paste the output of the check command (yt-dlp -J).');
  return build('This video', undefined, undefined, vids, auds, 'table');
}

export const checkCommand = (url: string) => `yt-dlp -J --no-playlist ${q(url)}`;
export const fmtBytes = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${Math.round(n / 1024 ** 2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const fmtDuration = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(x).padStart(2, '0')}`; };
/** MP3 bitrates worth offering: none above what the video's own audio has. */
export const mp3Rates = (srcKbps: number) => [320, 256, 192, 128, 96].filter(r => !srcKbps || r <= srcKbps + 8);

const SITE_LABELS: [RegExp, string][] = [[/facebook\.com|fb\.watch/i, 'Facebook'], [/(^|\.)(x|twitter)\.com$/i, 'X (Twitter)'], [/vimeo\.com/i, 'Vimeo'], [/reddit\.com|redd\.it/i, 'Reddit'], [/twitch\.tv/i, 'Twitch'], [/soundcloud\.com/i, 'SoundCloud'],
  [/dailymotion\.com/i, 'Dailymotion'], [/bilibili\.com/i, 'Bilibili'], [/pinterest\./i, 'Pinterest'], [/linkedin\.com/i, 'LinkedIn'], [/tumblr\.com/i, 'Tumblr'], [/bandcamp\.com/i, 'Bandcamp'], [/youtube|youtu\.be/i, 'YouTube'], [/instagram/i, 'Instagram'], [/tiktok/i, 'TikTok']];
/** A friendly site name for a link, or the host when it is not one we know. */
export const siteLabel = (u: URL) => SITE_LABELS.find(([re]) => re.test(u.hostname))?.[1] ?? u.hostname.replace(/^www\./, '');

/** A script that runs every command in turn: .sh for macOS and Linux, .bat for Windows. */
export function scriptFor(kind: 'sh' | 'bat', commands: string[]): string {
  if (kind === 'sh') return ['#!/usr/bin/env bash', '# Made by convertFlow. Run with:  bash this-file.sh   (files are saved in this folder)', 'cd "$(dirname "$0")" || exit 1', ...commands, 'echo', 'echo "All done."', ''].join('\n');
  return ['@echo off', 'REM Made by convertFlow. Double-click to run. Files are saved in this folder.', 'cd /d "%~dp0"', ...commands.map(c => c.replace(/'([^']*)'/g, '"$1"').replace(/\\"/g, '""').replace(/%\(/g, '%%(').replace(/\)s/g, ')s')), 'echo.', 'echo All done.', 'pause', ''].join('\r\n');
}
