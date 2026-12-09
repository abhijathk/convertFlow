import { describe, it, expect } from 'vitest';
import { buildJob, parseTime, fmtTime, atempoChain, parseProbe } from '../lib/toolkit/video-args';

describe('video args', () => {
  it('parses times', () => { expect(parseTime('90')).toBe(90); expect(parseTime('1:30')).toBe(90); expect(parseTime('1:02:03.5')).toBe(3723.5); expect(parseTime('')).toBe(0); expect(parseTime('a:b')).toBeNaN(); expect(fmtTime(75.25)).toBe('1:15.3'); });
  it('chains atempo for extreme speeds', () => { expect(atempoChain(1.5)).toEqual(['atempo=1.5']); expect(atempoChain(4)).toEqual(['atempo=2', 'atempo=2']); expect(atempoChain(0.25)).toEqual(['atempo=0.5', 'atempo=0.5']); });
  it('convert / audio-only', () => {
    const j = buildJob('convert', { format: 'mp4', crf: 23 }, 'in.mov', 'clip'); expect(j.out).toBe('clip.mp4'); expect(j.args).toContain('libx264'); expect(j.args).toContain('23');
    const m = buildJob('convert', { format: 'mp3' }, 'in.mp4', 'clip'); expect(m.args).toContain('-vn'); expect(m.args).not.toContain('libx264'); expect(m.out).toBe('clip.mp3');
    expect(() => buildJob('convert', { format: 'nope' }, 'i', 'b')).toThrow();
  });
  it('compress clamps crf and caps height', () => { const j = buildJob('compress', { maxHeight: 480, crf: 99, audioKbps: 64 }, 'i.mp4', 'v'); expect(j.args.join(' ')).toContain("min(480,ih)"); expect(j.args).toContain('40'); expect(j.args).toContain('64k'); });
  it('trim validates and builds fast-seek args', () => {
    const j = buildJob('trim', { start: '0:10', end: '0:25', ext: 'mp4', copy: true }, 'i.mp4', 'v'); expect(j.args.slice(0, 4)).toEqual(['-ss', '10', '-t', '15']); expect(j.args).toContain('copy');
    expect(() => buildJob('trim', { start: '30', end: '10' }, 'i', 'b')).toThrow(/after the start/); expect(() => buildJob('trim', { start: 'x' }, 'i', 'b')).toThrow(/Start time/);
  });
  it('transform builds the filter graph', () => {
    const j = buildJob('transform', { width: 641, rotate: '90', flip: 'h', speed: 2, crop: '1:1' }, 'i.mp4', 'v'); const vf = j.args[j.args.indexOf('-vf') + 1]; expect(vf).toContain('crop='); expect(vf).toContain('scale=642:-2'); expect(vf).toContain('transpose=1'); expect(vf).toContain('hflip'); expect(vf).toContain('setpts=PTS/2'); expect(j.args).toContain('atempo=2');
    expect(() => buildJob('transform', { speed: 1, crop: 'none', rotate: '0', flip: 'none', width: 0 }, 'i', 'b')).toThrow(/at least one/); expect(() => buildJob('transform', { speed: 20 }, 'i', 'b')).toThrow(/Speed/);
    expect(buildJob('transform', { speed: 2, mute: true }, 'i', 'b').args).toContain('-an');
  });
  it('audio, gif, frames, sheet', () => {
    expect(buildJob('audio', { action: 'mute' }, 'i.webm', 'b').args).toEqual(['-i', 'i.webm', '-an', '-c:v', 'copy']); expect(buildJob('audio', { action: 'mute' }, 'i.webm', 'b').out).toBe('b-silent.webm'); expect(buildJob('audio', { action: 'extract', audioFormat: 'wav' }, 'i', 'b').out).toBe('b.wav');
    const g = buildJob('gif', { fps: 10, width: 320, start: '2', length: 3, loop: true, colors: 64 }, 'i', 'b'); expect(g.args.join(' ')).toContain('palettegen=max_colors=64'); expect(g.args.slice(0, 4)).toEqual(['-ss', '2', '-t', '3']); expect(() => buildJob('gif', { length: 120 }, 'i', 'b')).toThrow(/between 1 and 60/);
    const f = buildJob('frames', { how: 'every', every: 2, max: 10, fmt: 'png' }, 'i', 'b'); expect(f.multi).toBe(true); expect(f.args.join(' ')).toContain('fps=1/2'); expect(buildJob('frames', { how: 'at', at: '1:05', fmt: 'jpg' }, 'i', 'b').out).toBe('b-65s.jpg');
    expect(buildJob('sheet', { cols: 4, rows: 3, tile: 200, duration: 60 }, 'i', 'b').args.join(' ')).toContain('tile=4x3');
  });
  it('parses ffmpeg -i output', () => {
    const log = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'in.mp4':\n  Duration: 00:01:05.50, start: 0.000000, bitrate: 1200 kb/s\n  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1920x1080 [SAR 1:1 DAR 16:9], 1100 kb/s, 29.97 fps, 29.97 tbr\n  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 128 kb/s`;
    expect(parseProbe(log)).toMatchObject({ duration: 65.5, width: 1920, height: 1080, fps: 29.97, videoCodec: 'h264', audioCodec: 'aac', sampleRate: 48000, channels: 'stereo', bitrateKbps: 1200, hasAudio: true, hasVideo: true, container: 'mov' });
    expect(parseProbe('Duration: 00:00:03.00, bitrate: 10 kb/s\n Stream #0:0: Audio: mp3, 44100 Hz, mono, fltp')).toMatchObject({ hasVideo: false, hasAudio: true, channels: 'mono' });
  });
});
