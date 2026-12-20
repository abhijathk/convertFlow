// Video and file downloaders. Streaming sites do not let a web page read their video files, so the three site tools turn
// a link and a quality into a ready command for yt-dlp (run on your own computer); "Download anything" can also fetch a direct file in
// the browser when the host allows it. Nothing is uploaded.
import { sel, chk, txt, ToolError } from '../define';
import type { ToolDef, ToolOpts, ToolOutput } from '../types';
import { LinkError, identify, ytdlp, INSTALL, RIGHTS, parseUrl, advise, direct, siteOf, type DlOptions, type Site, type Tool } from '../download-cmd';
import { human } from '../files-core';

const M = 'downloader' as const;
const VIDEO_Q: [string, string][] = [['best', 'Best available'], ['2160', '4K (2160p)'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p'], ['240', '240p'], ['144', '144p']];
const AUDIO_Q: [string, string][] = [['best', 'Best (VBR)'], ['320', '320 kbps'], ['256', '256 kbps'], ['192', '192 kbps'], ['128', '128 kbps'], ['96', '96 kbps']];

const dlOpts = (o: ToolOpts): DlOptions => {
  const format = String(o.format) as DlOptions['format'], audio = format === 'mp3' || format === 'm4a';
  return { format, quality: String(audio ? o.audioQuality : o.quality), playlist: !!o.playlist, subtitles: !!o.subtitles, thumbnail: !!o.thumbnail, metadata: !!o.metadata, cookies: !!o.cookies, start: String(o.start ?? ''), end: String(o.end ?? ''), name: String(o.name ?? '') };
};
const wrap = (fn: () => ToolOutput): ToolOutput => { try { return fn(); } catch (e) { if (e instanceof LinkError) throw new ToolError(e.message); throw e; } };

function siteTool(site: Site, id: string, name: string, description: string, placeholder: string, formats: [string, string][], extra: ToolDef['options'] = [], notes: string[] = []): ToolDef {
  return {
    id, name, description, category: M, audience: 'consumer', icon: 'globe', input: 'text', inputLabel: `${name.split(' ')[0]} link`, placeholder, example: placeholder,
    keywords: [site, 'download', 'save', 'mp4', 'mp3', 'video', 'quality', 'yt-dlp', 'downloader', ...(site === 'youtube' ? ['youtu.be', 'shorts'] : site === 'instagram' ? ['reel', 'ig'] : ['tik tok', 'douyin'])],
    options: [
      sel('format', 'Save as', formats),
      { ...sel('quality', 'Video quality', VIDEO_Q, '1080'), showIf: { key: 'format', is: ['mp4', 'webm'] } },
      { ...sel('audioQuality', 'Audio quality', AUDIO_Q, '192'), showIf: { key: 'format', is: ['mp3', 'm4a'] } },
      ...(site === 'youtube' ? [chk('playlist', 'Download the whole playlist when the link has one'), chk('subtitles', 'Include English subtitles (video only)')] : []),
      chk('thumbnail', 'Embed the cover image'), chk('metadata', 'Embed title and details'),
      ...(site !== 'youtube' ? [chk('cookies', 'Use my browser login (private accounts and age-restricted posts)')] : []),
      txt('start', 'Start at (optional, e.g. 1:30)', ''), txt('end', 'End at (optional, e.g. 2:45)', ''), txt('name', 'File name (blank = the video’s title)', ''),
      ...extra,
    ],
    run: (input, o) => wrap(() => {
      const { url, id: clip, kind } = identify(input, site), opts = dlOpts(o), cmd = ytdlp(url.toString(), opts), audio = opts.format === 'mp3' || opts.format === 'm4a';
      const quality = audio ? (opts.quality === 'best' ? 'best' : `${opts.quality} kbps`) : opts.quality === 'best' ? 'best available' : `up to ${opts.quality}p`;
      return {
        text: [`Run this in Terminal (macOS, Linux) or PowerShell:`, '', cmd, '', INSTALL, '', ...notes, RIGHTS].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n'),
        stats: [['Site', site === 'youtube' ? 'YouTube' : site === 'instagram' ? 'Instagram' : 'TikTok'], ['Found', `${kind} ${clip}`], ['Saves as', `${opts.format.toUpperCase()} · ${quality}`]],
      };
    }),
  };
}

export const youtubeDownloader = siteTool('youtube', 'youtube-downloader', 'YouTube to MP4 / MP3 Downloader', 'Paste a YouTube link, pick MP4, WebM or MP3 and a quality from 144p to 4K, and get the yt-dlp command that saves it. Also works for Shorts and playlists.', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  [['mp4', 'MP4 video'], ['webm', 'WebM video'], ['mp3', 'MP3 audio'], ['m4a', 'M4A audio']], [], ['Tip: 4K and 1440p on YouTube are usually WebM (VP9/AV1); MP4 picks the best H.264 stream and merges it with the audio.', '']);
export const instagramDownloader = siteTool('instagram', 'instagram-reels-downloader', 'Instagram Reels Downloader', 'Paste an Instagram reel or post link, pick a quality, and get the yt-dlp command that saves the video as MP4 or just its audio as MP3.', 'https://www.instagram.com/reel/C0ABCDEFGHI/',
  [['mp4', 'MP4 video'], ['mp3', 'MP3 audio']], [], ['Instagram often asks for a login: tick “Use my browser login” and stay signed in to Instagram in Chrome. Private accounts only work if you follow them.', '']);
export const tiktokDownloader = siteTool('tiktok', 'tiktok-downloader', 'TikTok Video Downloader', 'Paste a TikTok video link (including vm.tiktok.com short links), choose a quality, and get the yt-dlp command that saves it as MP4 or MP3.', 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
  [['mp4', 'MP4 video'], ['mp3', 'MP3 audio']], [], ['TikTok changes often. If a download fails, run  yt-dlp -U  to update, then try again.', '']);

// ---- download anything ----------------------------------------------------------------------------------------------
const MAX_BROWSER = 400 * 1024 * 1024;
const nameFrom = (u: URL, type: string, disp: string | null, custom: string): string => {
  if (custom.trim()) return custom.trim().replace(/[\\/:*?"<>|]+/g, '-');
  const cd = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disp ?? '')?.[1];
  const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '');
  const ext = type.split(';')[0].split('/')[1]?.replace(/[^a-z0-9]/gi, '').slice(0, 5);
  return (cd ? decodeURIComponent(cd) : last || `download${ext ? `.${ext}` : ''}`).replace(/[\\/:*?"<>|]+/g, '-');
};

async function fetchFile(url: URL, custom: string): Promise<{ name: string; blob: Blob }> {
  const res = await fetch(url.toString(), { mode: 'cors', credentials: 'omit' });
  if (!res.ok) throw new ToolError(`The server answered ${res.status} ${res.statusText}.`);
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX_BROWSER) throw new ToolError(`That file is ${human(len)} — too large to hold in a browser tab. Use the command instead.`);
  const type = res.headers.get('content-type') ?? 'application/octet-stream', blob = await res.blob();
  if (blob.size > MAX_BROWSER) throw new ToolError(`That file is ${human(blob.size)} — too large for the browser. Use the command instead.`);
  return { name: nameFrom(url, type, res.headers.get('content-disposition'), custom), blob };
}

export const downloadAnything: ToolDef = {
  id: 'download-anything', name: 'Download Anything From a Link', category: M, audience: 'consumer', icon: 'globe', input: 'text',
  description: 'Paste any link to a file, video, stream or page. Direct files can be saved right here when the site allows it; for everything else you get the right command (yt-dlp, curl, wget, aria2, ffmpeg or gallery-dl).',
  inputLabel: 'Link (one per line)', placeholder: 'https://example.com/files/report.pdf', example: 'https://example.com/files/report.pdf\nhttps://example.com/stream/master.m3u8',
  keywords: ['download', 'url', 'link', 'save', 'fetch', 'wget', 'curl', 'yt-dlp', 'm3u8', 'hls', 'stream', 'file', 'video', 'image', 'gallery'],
  options: [
    chk('browser', 'Try saving direct files here first (only works when the site allows it)', true),
    sel('tool', 'Command for', [['auto', 'Choose for me'], ['yt-dlp', 'yt-dlp (videos from most sites)'], ['curl', 'curl (any file)'], ['wget', 'wget (any file)'], ['aria2c', 'aria2 (fast, 8 connections)'], ['ffmpeg', 'ffmpeg (stream playlists .m3u8)'], ['gallery-dl', 'gallery-dl (image galleries)']]),
    { ...sel('quality', 'Video quality (yt-dlp)', VIDEO_Q, 'best') },
    sel('audio', 'Save', [['video', 'Video'], ['mp3', 'Audio only (MP3)']]),
    txt('name', 'File name (optional, one link only)', ''),
  ],
  run: async (input, o): Promise<ToolOutput> => {
    const links = input.split(/\n/).map(s => s.trim()).filter(Boolean).slice(0, 20);
    if (!links.length) throw new ToolError('Paste at least one link.');
    const text: string[] = [], files: { name: string; blob: Blob }[] = [], stats: [string, string][] = [];
    let browserOk = 0;
    for (const raw of links) {
      let url: URL;
      try { url = parseUrl(raw); } catch (e) { throw new ToolError((e as Error).message + `  (${raw.slice(0, 60)})`); }
      const adv = advise(url), pick = (o.tool === 'auto' ? adv.tool : String(o.tool)) as Tool;
      const cmd = pick === 'yt-dlp' ? ytdlp(url.toString(), { format: o.audio === 'mp3' ? 'mp3' : 'mp4', quality: o.audio === 'mp3' ? 'best' : String(o.quality), name: String(o.name ?? '') })
        : direct(url.toString(), pick, links.length === 1 ? String(o.name ?? '') : '');
      text.push(`# ${url.hostname}${url.pathname.length > 1 ? url.pathname.slice(0, 40) : ''} — looks like ${adv.why}`, cmd, '');
      if (o.browser && adv.tool === 'curl' && !siteOf(url)) {
        try { files.push(await fetchFile(url, links.length === 1 ? String(o.name ?? '') : '')); browserOk++; text.push(`  Saved here: ${files[files.length - 1].name} (${human(files[files.length - 1].blob.size)})`, ''); }
        catch (e) { text.push(`  Could not save this one here (${e instanceof ToolError ? e.message : 'the site does not allow downloads from a web page'}). Run the command above instead.`, ''); }
      }
    }
    stats.push(['Links', String(links.length)], ['Saved here', String(browserOk)]);
    text.push(INSTALL.replace('Install once (needs yt-dlp and ffmpeg):', 'Install what you need:'), '', RIGHTS);
    return { text: text.join('\n'), files: files.length ? files : undefined, stats };
  },
};

/** The Downloader app (components/VideoTab.svelte): pick a link and a format, and the convertFlow app or helper saves it. */
export const downloaderApp: ToolDef = {
  id: 'downloader', name: 'Downloader', category: M, audience: 'consumer', icon: 'globe', input: 'none', custom: 'downloader', ownHeader: true, wide: true,
  description: 'Save video, audio or any file from a link: MP4, MKV, MOV or GIF video, MP3, FLAC, WAV and more audio, or the thumbnail.',
  keywords: ['download', 'downloader', 'youtube', 'tiktok', 'instagram', 'vimeo', 'soundcloud', 'video', 'audio', 'mp4', 'mp3', 'flac', 'wav', 'gif', 'yt-dlp', 'save', 'link', 'convert'],
  run: () => '',
};

export const downloaderTools: ToolDef[] = [downloaderApp, youtubeDownloader, instagramDownloader, tiktokDownloader, downloadAnything];
