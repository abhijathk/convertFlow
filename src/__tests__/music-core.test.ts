import { describe, it, expect } from 'vitest';
import * as M from '../lib/toolkit/music-core';

const sine = (f: number, sr = 44100, n = 4096, harm = false) => Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((2 * Math.PI * f * i) / sr) + (harm ? 0.3 * Math.sin((4 * Math.PI * f * i) / sr) + 0.2 * Math.sin((6 * Math.PI * f * i) / sr) : 0));
describe('pitch', () => {
  it('names notes and cents', () => {
    expect(M.noteOf(440)).toMatchObject({ name: 'A', octave: 4, cents: 0, midi: 69 });
    expect(M.noteOf(261.63)).toMatchObject({ name: 'C', octave: 4, cents: 0 });
    expect(M.noteOf(446).cents).toBe(23);
    expect(M.noteOf(432, 432).name).toBe('A');
    expect(M.noteName(61, true)).toBe('D♭4');
  });
  it('YIN finds sine and harmonic-rich tones within 0.5%', () => {
    for (const f of [82.41, 110, 196, 440, 1046.5]) { const r = M.yin(sine(f), 44100)!; expect(Math.abs(r.freq - f) / f).toBeLessThan(0.005); }
    for (const f of [98, 329.63]) { const r = M.yin(sine(f, 48000, 4096, true), 48000)!; expect(Math.abs(r.freq - f) / f).toBeLessThan(0.005); }
  });
  it('YIN returns null for silence and noise', () => {
    expect(M.yin(new Float32Array(4096), 44100)).toBeNull();
    let s = 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
    expect(M.yin(Float32Array.from({ length: 4096 }, rnd), 44100)).toBeNull();
  });
});
describe('tempo', () => {
  it('tap tempo ignores an outlier', () => {
    const t = [0, 500, 1000, 1500, 2600, 3100, 3600]; const r = M.bpmFromTaps(t)!;
    expect(r.bpm).toBeCloseTo(120, 5); expect(r.stable).toBe(true);
  });
  it('delay times', () => { expect(Object.fromEntries(M.delayTimes(120))['1/8 dotted']).toBe(375); });
});
describe('drums', () => {
  it('presets and swing', () => {
    const p = M.presetPattern('Four on the floor'); expect(p[0].filter(Boolean).length).toBe(4);
    expect(M.patternToText(p).split('\n')[0]).toBe('Kick       x...x...x...x...');
    const t = M.stepTimes(120, 4, 0.5); expect(t[0]).toBe(0); expect(t[1]).toBeCloseTo(0.125 + 0.03125, 6); expect(t[2]).toBeCloseTo(0.25, 6);
  });
});
