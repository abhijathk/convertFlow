import { describe, it, expect } from 'vitest';
import * as S from '../lib/toolkit/subtitle-core';
import * as SC from '../lib/toolkit/scan-core';
import { getTool, defaultOpts, runTool } from '../lib/toolkit/registry';
import { TOOL_ABOUT } from '../lib/toolkit/about';

describe('subtitles', () => {
  const srt = '1\n00:00:01,000 --> 00:00:03,500\nHello there.\n\n2\n00:00:03,200 --> 00:00:06,000\nSecond <i>line</i>\nwrapped';
  it('parses SRT and VTT and writes both', () => {
    const c = S.parseSubtitles(srt); expect(c).toHaveLength(2); expect(c[1].text).toBe('Second <i>line</i>\nwrapped');
    const vtt = S.toVtt(c); expect(vtt.startsWith('WEBVTT\n\n00:00:01.000 --> 00:00:03.500')).toBe(true); expect(S.parseSubtitles(vtt)).toEqual(c);
    expect(S.toSrt(S.parseSubtitles('WEBVTT\n\n01:02.500 --> 01:04.000 align:start\nShort form'))).toBe('1\n00:01:02,500 --> 00:01:04,000\nShort form\n');
    expect(S.toPlain(c)).toBe('Hello there.\nSecond line\nwrapped'); expect(() => S.parseSubtitles('nothing here')).toThrow();
  });
  it('retimes and fixes overlaps', () => {
    const c = S.parseSubtitles(srt); expect(S.retime(c, 2)[0].start).toBe(3); expect(S.retime(c, -2)).toHaveLength(2); expect(S.retime(c, -2)[0].start).toBe(0); expect(S.retime(c, -4)).toHaveLength(1);
    const st = S.retime(c, 0, 25 / 23.976); expect(st[0].start).toBeCloseTo(1.0427, 3);
    const f = S.fixOverlaps(c); expect(f.fixed).toBe(1); expect(f.cues[0].end).toBeCloseTo(3.15, 6);
    expect(S.fmtTimestamp(3725.5)).toBe('01:02:05,500'); expect(S.parseTimestamp('1:02:05.5')).toBe(3725.5);
  });
  it('groups recognition chunks into readable cues', () => {
    const cues = S.chunksToCues([{ text: ' Hello', timestamp: [0, 0.5] }, { text: ' world.', timestamp: [0.5, 1] }, { text: ' Next sentence here', timestamp: [1.2, 2.5] }, { text: ' continues', timestamp: [2.5, 3] }]);
    expect(cues.map(c => c.text)).toEqual(['Hello world.', 'Next sentence here continues']); expect(cues[1].start).toBe(1.2);
  });
});

describe('document scanner geometry', () => {
  const W = 120, H = 100, page: SC.Pt[] = [[20, 15], [95, 22], [100, 85], [15, 80]];
  const inside = (x: number, y: number) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const [xi, yi] = page[i], [xj, yj] = page[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const img = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = inside(x, y) ? 235 : 40; img.set([v, v, v, 255], (y * W + x) * 4); }
  it('finds the page corners', () => {
    const q = SC.findDocument(SC.toGray(img), W, H)!; expect(q).not.toBeNull();
    q.forEach((p, i) => { expect(Math.abs(p[0] - page[i][0])).toBeLessThanOrEqual(2); expect(Math.abs(p[1] - page[i][1])).toBeLessThanOrEqual(2); });
    expect(SC.findDocument(new Uint8Array(W * H).fill(40), W, H)).toBeNull();
  });
  it('warps the page flat and enhances it', () => {
    const out = SC.warp(img, W, H, page, 60, 70); let white = 0, n = 0; for (let y = 2; y < 68; y++) for (let x = 2; x < 58; x++) { n++; if (out[(y * 60 + x) * 4] > 200) white++; } expect(white / n).toBeGreaterThan(0.99); // the interior is all page; edges blend with the background
    const bw = SC.enhance(out, 60, 70, 'bw'); const inner: number[] = []; for (let y = 4; y < 66; y++) for (let x = 4; x < 56; x++) inner.push(bw[(y * 60 + x) * 4]); expect(new Set(inner)).toEqual(new Set([255])); // blank paper stays white
    const h = SC.homography(page, [[0, 0], [59, 0], [59, 69], [0, 69]]); const map = (x: number, y: number) => { const d = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d]; };
    expect(map(0, 0)[0]).toBeCloseTo(20, 6); expect(map(59, 69)[1]).toBeCloseTo(85, 6);
    expect(SC.otsu(new Uint8Array([10, 10, 10, 200, 200, 200]))).toBeGreaterThanOrEqual(10);
  });
});

describe('new media tools are registered', () => {
  it('has tools, modes and about text', async () => {
    for (const id of ['video-merger', 'subtitle-tools', 'video-watermark', 'image-slideshow', 'speech-to-text', 'text-to-speech', 'ai-image-tools', 'audio-editor']) { expect(getTool(id), id).toBeTruthy(); expect(TOOL_ABOUT[id], id).toBeTruthy(); }
    expect(getTool('audio-editor')!.modes!.map(m => m.value)).toContain('encode');
    const st = getTool('subtitle-tools')!; const r = await runTool(st, '1\n00:00:01,000 --> 00:00:02,000\nHi', { ...defaultOpts(st), mode: 'convert', 'convert.to': 'vtt', 'convert.shift': 1.5 }); expect(r.text).toBe('WEBVTT\n\n00:00:02.500 --> 00:00:03.500\nHi\n');
  });
});
