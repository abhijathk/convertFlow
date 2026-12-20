import { describe, it, expect } from 'vitest';
import { browserJob, needsNoConversion } from '../lib/toolkit/browser-convert';

describe('in-browser conversion for the Downloader', () => {
  it('builds audio arguments with the chosen bitrate, and none for lossless formats', () => {
    expect(browserJob('mp3', '192')).toEqual({ args: ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k'], ext: 'mp3', mime: 'audio/mpeg' });
    expect(() => browserJob('opus', 'best')).toThrow(/cannot be made in the browser/);
    expect(browserJob('flac', '320').args).toEqual(['-vn', '-c:a', 'flac']);
    expect(browserJob('wav', 'best').ext).toBe('wav');
  });
  it('trims, caps the height and makes GIFs and thumbnails', () => {
    expect(browserJob('mp4', '720', '0:05', '0:20').args.slice(0, 6)).toEqual(['-ss', '5', '-to', '20', '-vf', "scale=-2:'min(720,ih)'"]);
    expect(browserJob('gif', 'best').args).toContain('-an');
    expect(browserJob('thumb', 'best')).toMatchObject({ ext: 'jpg', args: ['-ss', '1', '-frames:v', '1', '-q:v', '2'] });
    expect(() => browserJob('mp3', 'best', '0:30', '0:10')).toThrow(/after the start/);
  });
  it('skips conversion only when nothing would change', () => {
    expect(needsNoConversion('mp3', 'mp3', 'best')).toBe(true);
    expect(needsNoConversion('mp3', 'mp3', '128')).toBe(false);
    expect(needsNoConversion('wav', 'flac', 'best')).toBe(false);
    expect(needsNoConversion('flac', 'flac', '320', '', '')).toBe(true);
    expect(needsNoConversion('mp4', 'mp4', 'best', '1:00')).toBe(false);
  });
});
