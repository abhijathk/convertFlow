import { describe, it, expect } from 'vitest';
import { identify, ytdlp, formatSelector, advise, parseUrl, LinkError, direct } from '../lib/toolkit/download-cmd';
import { youtubeDownloader, instagramDownloader, tiktokDownloader, downloadAnything } from '../lib/toolkit/defs/downloaders';

const base = { format: 'mp4', quality: '1080' } as const;
describe('download links', () => {
  it('finds YouTube ids in every link shape', () => {
    for (const u of ['https://www.youtube.com/watch?v=abc123', 'https://youtu.be/abc123?t=4', 'https://youtube.com/shorts/abc123', 'youtube.com/embed/abc123']) expect(identify(u, 'youtube').id).toBe('abc123');
  });
  it('finds Instagram and TikTok clips', () => {
    expect(identify('https://www.instagram.com/reel/C0Abc/?igsh=1', 'instagram')).toMatchObject({ id: 'C0Abc', kind: 'reel' });
    expect(identify('https://www.tiktok.com/@a/video/123', 'tiktok').id).toBe('123');
    expect(identify('https://vm.tiktok.com/ZMabc/', 'tiktok').kind).toContain('short');
  });
  it('rejects the wrong site and junk', () => {
    expect(() => identify('https://www.tiktok.com/@a/video/1', 'youtube')).toThrow(/TikTok tool/);
    expect(() => identify('https://www.youtube.com/', 'youtube')).toThrow(LinkError);
    expect(() => parseUrl('   ')).toThrow(/Paste/);
  });
});
describe('commands', () => {
  it('caps the height and merges to mp4', () => {
    const c = ytdlp('https://youtu.be/x', base);
    expect(c).toContain('height<=1080'); expect(c).toContain('--merge-output-format mp4'); expect(c).toContain("'https://youtu.be/x'"); expect(c).toContain('--no-playlist');
  });
  it('makes mp3 with a bitrate and no height', () => {
    expect(() => parseUrl('not a link')).toThrow(LinkError);
    expect(parseUrl('vimeo.com/76979871').hostname).toBe('vimeo.com');
    expect(formatSelector({ format: 'mp3', quality: '192' })).toEqual(['-x', '--audio-format', 'mp3', '--audio-quality', '192K']);
    expect(formatSelector({ format: 'mp3', quality: 'best' }).slice(-1)).toEqual(['0']);
    expect(formatSelector({ format: 'ogg', quality: '160' })).toEqual(['-x', '--audio-format', 'vorbis', '--audio-quality', '160K']);
    expect(formatSelector({ format: 'flac', quality: '320' })).toEqual(['-x', '--audio-format', 'flac']); // lossless: no bitrate
    expect(formatSelector({ format: 'mov', quality: '720' })).toContain('--remux-video');
    expect(formatSelector({ format: 'gif', quality: 'best' }).slice(-2)).toEqual(['--recode-video', 'gif']);
  });
  it('adds trim sections, cookies and quotes single quotes safely', () => {
    const c = ytdlp("https://a.b/it's", { ...base, start: '1:00', end: '2:00', cookies: true });
    expect(c).toContain('--download-sections "*1:00-2:00"'); expect(c).toContain('--cookies-from-browser chrome'); expect(c).toContain("'https://a.b/it'\\''s'");
  });
  it('advises the right program', () => {
    expect(advise(parseUrl('https://x.com/a/file.zip')).tool).toBe('curl');
    expect(advise(parseUrl('https://x.com/a/master.m3u8')).tool).toBe('ffmpeg');
    expect(advise(parseUrl('https://www.youtube.com/watch?v=1')).tool).toBe('yt-dlp');
    expect(direct('https://x.com/f.pdf', 'curl', 'my.pdf')).toBe("curl -L --fail -o 'my.pdf' 'https://x.com/f.pdf'");
  });
});
describe('tools', () => {
  const o = (t: { options?: { key: string; default: unknown }[] }, over = {}) => ({ ...Object.fromEntries((t.options ?? []).map(x => [x.key, x.default])), ...over }) as never;
  it('youtube tool outputs a command with the chosen quality', async () => {
    const r = await youtubeDownloader.run('https://youtu.be/abc', o(youtubeDownloader, { quality: '720' }));
    expect(typeof r === 'object' && r.text).toContain('height<=720');
  });
  it('instagram and tiktok tools validate their site', async () => {
    await expect(Promise.resolve().then(() => instagramDownloader.run('https://youtu.be/abc', o(instagramDownloader)))).rejects.toThrow();
    const r = await tiktokDownloader.run('https://www.tiktok.com/@a/video/9', o(tiktokDownloader, { format: 'mp3' }));
    expect(typeof r === 'object' && r.text).toContain('--audio-format mp3');
  });
  it('download anything builds commands without a browser fetch when told not to', async () => {
    const r = await downloadAnything.run('https://x.com/a/file.zip\nhttps://x.com/s.m3u8', o(downloadAnything, { browser: false }));
    const t = typeof r === 'object' ? r.text : r; expect(t).toContain('curl -L'); expect(t).toContain('ffmpeg -i');
  });
});

import { parseInfo, mp3Rates, checkCommand } from '../lib/toolkit/download-cmd';
describe('what a video offers', () => {
  const json = JSON.stringify({ title: 'Demo', uploader: 'Me', duration: 125, formats: [
    { format_id: '18', vcodec: 'avc1', acodec: 'mp4a', height: 360, fps: 30, ext: 'mp4', filesize: 5e6 },
    { format_id: '137', vcodec: 'avc1.64', acodec: 'none', height: 1080, fps: 30, ext: 'mp4', filesize: 90e6 },
    { format_id: '299', vcodec: 'avc1.64', acodec: 'none', height: 1080, fps: 60, ext: 'mp4', filesize: 140e6 },
    { format_id: '136', vcodec: 'avc1.4d', acodec: 'none', height: 720, fps: 30, ext: 'mp4', filesize_approx: 40e6 },
    { format_id: '140', vcodec: 'none', acodec: 'mp4a', abr: 129.5, ext: 'm4a', filesize: 3e6 }] });
  it('lists only the qualities the video has, best first, keeping the higher frame rate', () => {
    const i = parseInfo(`some warning\n${json}`);
    expect(i.title).toBe('Demo'); expect(i.rungs.map(r => r.label)).toEqual(['1080p60', '720p', '360p']);
    expect(i.rungs[0].size).toBe(140e6); expect(i.audioKbps).toEqual([130]); expect(i.hasAudio).toBe(true);
  });
  it('reads the -F table too and rejects junk and playlists', () => {
    const t = `ID  EXT RESOLUTION FPS | FILESIZE   TBR PROTO | VCODEC\n140 m4a audio only      |  3.2MiB  130k https | audio only mp4a.40.2\n137 mp4 1920x1080   30 |  88.1MiB 2500k https | avc1.640028 video only\n136 mp4 1280x720    30 |  40.0MiB 1200k https | avc1.4d401f video only`;
    const i = parseInfo(t); expect(i.rungs.map(r => r.height)).toEqual([1080, 720]); expect(i.audioKbps).toEqual([130]);
    expect(() => parseInfo('hello')).toThrow(LinkError); expect(() => parseInfo('{"entries":[1]')).toThrow(); expect(() => parseInfo('{"entries":[{}]}')).toThrow(/playlist/);
  });
  it('offers MP3 rates up to the source and a check command', () => {
    expect(mp3Rates(130)).toEqual([128, 96]); expect(mp3Rates(0)).toEqual([320, 256, 192, 128, 96]); expect(checkCommand('https://a.b/c')).toBe("yt-dlp -J --no-playlist 'https://a.b/c'");
  });
});

import { execFileSync } from 'node:child_process';
import { ytdlpArgs } from '../lib/toolkit/download-cmd';
describe('the page and the helper build the same yt-dlp command', () => {
  const cases = [
    { format: 'mp4', quality: '1080' }, { format: 'mp4', quality: 'best', playlist: true, items: '1-3, 7' }, { format: 'webm', quality: '720', subtitles: true, subLangs: 'en.*,es', subsFile: true },
    { format: 'mp4', quality: '480', subtitles: true, thumbnail: true, metadata: true, chapters: true, recode: true }, { format: 'mp3', quality: '192', browser: 'firefox', start: '1:00', end: '2:30' },
    { format: 'm4a', quality: 'best', rate: '500K', fast: true, live: true }, { format: 'thumb', quality: 'best' },
    { format: 'mkv', quality: '1440', subtitles: true, chapters: true }, { format: 'mov', quality: '720', recode: true }, { format: 'gif', quality: '480', start: '0:05', end: '0:09' },
    { format: 'aac', quality: '128' }, { format: 'opus', quality: 'best' }, { format: 'ogg', quality: '160' }, { format: 'flac', quality: '320' }, { format: 'wav', quality: 'best', metadata: true }, { format: 'm4a', quality: '256' },
  ];
  // the desktop app's built-in downloader (src-tauri/src/downloader.rs) checks itself against this file in `cargo test`
  it('keeps the shared fixture for the desktop app in step', async () => {
    const fs = await import('node:fs'), file = 'src/__tests__/fixtures/ytdlp-args.json';
    const now = JSON.stringify(cases.map(c => ({ opts: c, args: ytdlpArgs(c as never).map(t => (t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t)) })), null, 1) + '\n';
    if (process.env.UPDATE_FIXTURES) fs.writeFileSync(file, now);
    expect(fs.readFileSync(file, 'utf8')).toBe(now);
  });
  it('matches for every option', () => {
    const py = JSON.parse(execFileSync('python3', ['src/__tests__/helper-parity.py'], { input: JSON.stringify(cases), cwd: process.cwd(), encoding: 'utf8' })) as string[][];
    cases.forEach((c, i) => {
      const ts = ytdlpArgs(c as never).map(t => (t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t));
      expect(ts).toEqual(py[i]);
    });
  });
});
