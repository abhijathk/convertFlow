import { describe as d, expect, it } from 'vitest';
import { GROUPS, describe, loadEmoji, search, withTone } from '../lib/toolkit/emoji-core';

d('emoji', async () => {
  const all = await loadEmoji();
  it('loads the whole set, grouped', () => { expect(all.length).toBeGreaterThan(1700); expect(new Set(all.map((e) => e.group))).toEqual(new Set(GROUPS.map((_, i) => i))); expect(all.every((e) => e.char && e.name)).toBe(true); });
  it('ranks exact and partial matches', () => {
    expect(search(all, 'pizza')[0].char).toBe('🍕'); expect(search(all, 'grinning face')[0].name).toBe('grinning face');
    expect(search(all, 'heart').slice(0, 8).some((e) => e.char === '❤️')).toBe(true);
    expect(search(all, 'zzzznotanemoji')).toEqual([]); expect(search(all, 'cat face').every((e) => /cat|face/i.test(e.name + e.tags.join()))).toBe(true);
    expect(search(all, 'happy cat').length).toBeGreaterThan(5); // no emoji has both words, so it falls back to either
    expect(search(all, 'happy cat').some((e) => /cat/.test(e.name))).toBe(true);
    expect(search(all, ':)')[0]?.char).toBe('🙂');
  });
  it('filters by group and limits', () => { const f = search(all, '', { group: 8, limit: 10 }); expect(f).toHaveLength(10); expect(f.every((e) => e.group === 8)).toBe(true); expect(search(all, 'flag', { group: 3 })).toEqual([]); });
  it('applies skin tones', () => {
    const wave = search(all, 'waving hand')[0]; expect(wave.skins.length).toBe(5);
    expect(withTone(wave, 0)).toBe(wave.char); expect(withTone(wave, 3)).toBe('👋🏽'); expect(withTone(search(all, 'pizza')[0], 4)).toBe('🍕');
    const handshake = search(all, 'handshake')[0]; expect(withTone(handshake, 2)).toContain('🏼');
  });
  it('describes pasted emoji', () => {
    const [a, b] = describe(all, 'Hi 👋🏽 and 🍕 🍕');
    expect(a).toMatchObject({ name: expect.stringContaining('waving hand'), codepoints: ['U+1F44B', 'U+1F3FD'], html: '&#x1F44B;&#x1F3FD;', css: '\\1F44B\\1F3FD', js: '\\u{1F44B}\\u{1F3FD}' });
    expect(b).toMatchObject({ name: 'pizza', utf8: '4 bytes', group: 'Food & drink' });
    expect(describe(all, '❤')[0].name).toContain('heart');
    expect(() => describe(all, 'no emoji here')).toThrow(/Paste an emoji/);
  });
});
