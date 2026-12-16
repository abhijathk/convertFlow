import { describe, expect, it } from 'vitest';
import { EQ_BANDS, EQ_PRESETS, SKINS, binsToBars, cleanBalance, cleanGains, cleanVolume, clampDb, fallCaps, fmtTime, isAudioFile, moveItem, nextIndex, prevIndex, skinByName, titleOf } from '../lib/toolkit/retro-player-core';

describe('skins', () => {
  it('every skin defines the same colours, all valid', () => {
    const keys = Object.keys(SKINS[0].vars).sort();
    expect(SKINS.length).toBeGreaterThanOrEqual(6);
    for (const s of SKINS) {
      expect(Object.keys(s.vars).sort(), s.name).toEqual(keys);
      for (const v of Object.values(s.vars)) expect(v, s.name).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(new Set(SKINS.map((s) => s.name)).size).toBe(SKINS.length);
  });
  it('falls back to the first skin', () => {
    expect(skinByName('Amber').name).toBe('Amber');
    expect(skinByName('nope').name).toBe(SKINS[0].name);
    expect(skinByName(undefined).name).toBe(SKINS[0].name);
  });
});

describe('equalizer', () => {
  it('has ten bands and presets of the right size within range', () => {
    expect(EQ_BANDS).toHaveLength(10);
    for (const [name, g] of Object.entries(EQ_PRESETS)) {
      expect(g, name).toHaveLength(10);
      for (const v of g) expect(Math.abs(v), name).toBeLessThanOrEqual(12);
    }
  });
  it('clamps and rounds gains, and repairs bad saved data', () => {
    expect(clampDb(99)).toBe(12);
    expect(clampDb(-99)).toBe(-12);
    expect(clampDb(3.3)).toBe(3.5);
    expect(clampDb('x')).toBe(0);
    expect(cleanGains('nope')).toEqual(EQ_PRESETS.Flat);
    expect(cleanGains([1, 2, 'x', 40])).toEqual([1, 2, 0, 12, 0, 0, 0, 0, 0, 0]);
  });
});

describe('time and titles', () => {
  it('formats minutes and seconds, including over an hour and bad input', () => {
    expect(fmtTime(0)).toBe('00:00');
    expect(fmtTime(65.9)).toBe('01:05');
    expect(fmtTime(3725)).toBe('62:05');
    expect(fmtTime(NaN)).toBe('00:00');
    expect(fmtTime(-5)).toBe('00:00');
  });
  it('makes titles from file names and recognises audio', () => {
    expect(titleOf('My_Song_final.mp3')).toBe('My Song final');
    expect(titleOf('.mp3')).toBe('Untitled');
    expect(isAudioFile({ name: 'a.FLAC', type: '' })).toBe(true);
    expect(isAudioFile({ name: 'a.bin', type: 'audio/ogg' })).toBe(true);
    expect(isAudioFile({ name: 'a.txt', type: 'text/plain' })).toBe(false);
  });
});

describe('playlist order', () => {
  const off = { shuffle: false, repeat: 'off' as const };
  it('plays in order and stops at the end unless repeating', () => {
    expect(nextIndex(0, 3, off)).toBe(1);
    expect(nextIndex(2, 3, off)).toBe(-1);
    expect(nextIndex(2, 3, { ...off, repeat: 'all' })).toBe(0);
    expect(nextIndex(1, 3, { ...off, repeat: 'one' })).toBe(1);
    expect(nextIndex(2, 3, { ...off, repeat: 'one' }, Math.random, true)).toBe(0);
    expect(nextIndex(0, 0, off)).toBe(-1);
  });
  it('shuffles to a different track', () => {
    const m = { shuffle: true, repeat: 'all' as const };
    for (let i = 0; i < 20; i++) expect(nextIndex(1, 4, m, () => i / 20)).not.toBe(1);
    expect(nextIndex(0, 1, { shuffle: true, repeat: 'off' })).toBe(-1);
    expect(nextIndex(0, 1, { shuffle: true, repeat: 'all' })).toBe(0);
  });
  it('goes back and wraps', () => {
    expect(prevIndex(2, 3)).toBe(1);
    expect(prevIndex(0, 3)).toBe(2);
    expect(prevIndex(0, 0)).toBe(-1);
  });
  it('moves items without changing the original', () => {
    const l = ['a', 'b', 'c', 'd'];
    expect(moveItem(l, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(l, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(l, 1, 9)).toBe(l);
    expect(l).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('spectrum and levels', () => {
  it('collapses bins into bars between 0 and 1, favouring the low end', () => {
    const bins = Uint8Array.from({ length: 128 }, (_, i) => (i < 8 ? 255 : 0));
    const bars = binsToBars(bins, 19);
    expect(bars).toHaveLength(19);
    for (const b of bars) expect(b).toBeGreaterThanOrEqual(0), expect(b).toBeLessThanOrEqual(1);
    expect(bars[0]).toBeGreaterThan(bars[18]);
    expect(binsToBars([], 5)).toEqual([0, 0, 0, 0, 0]);
    expect(binsToBars(new Uint8Array(64).fill(255), 8).every((b) => b === 1)).toBe(true);
  });
  it('caps hold above the bars then fall', () => {
    expect(fallCaps([0.9, 0.1], [0.5, 0.4], 0.05)).toEqual([0.85, 0.4]);
  });
  it('cleans volume and balance', () => {
    expect(cleanVolume(2)).toBe(1);
    expect(cleanVolume('x')).toBe(0.8);
    expect(cleanBalance(-3)).toBe(-1);
    expect(cleanBalance(undefined)).toBe(0);
  });
});
