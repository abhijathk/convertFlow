import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { DEFAULT_PLAYLIST, balanceFrame, clockDigits, glyph, isSheetFile, parsePleditTxt, parseViscolor, readSkin, sheetName, skinUrlOk, thumbX, volumeFrame } from '../lib/toolkit/retro-skin';

describe('skin text files', () => {
  it('reads playlist colours and keeps defaults for bad lines', () => {
    const p = parsePleditTxt('[Text]\r\nNormal=#00FF00\r\nCurrent=FFFFFF\r\nNormalBG=#000000\r\nSelectedBG=#0000C6\r\nFont=Arial Narrow');
    expect(p).toMatchObject({ normal: '#00ff00', current: '#ffffff', selectedBg: '#0000c6', font: 'Arial Narrow' });
    expect(parsePleditTxt('Normal=red;background:url(x)\nFont=<b>x')).toMatchObject({ normal: DEFAULT_PLAYLIST.normal, font: 'bx' });
    expect(parsePleditTxt('')).toEqual(DEFAULT_PLAYLIST);
  });
  it('reads 24 spectrum colours, filling gaps', () => {
    const v = parseViscolor('0,0,0 // background\n24,24,24\n239,49,16 // top\n300,1,1');
    expect(v).toHaveLength(24);
    expect(v[2]).toBe('rgb(239, 49, 16)');
    expect(v[3]).toBe('rgb(255, 1, 1)');
    expect(parseViscolor(null)).toHaveLength(24);
  });
});

describe('sheets and positions', () => {
  it('recognises sheets by name, ignoring folders, case and extension', () => {
    expect(sheetName('Skin/Main.BMP')).toBe('main');
    expect(isSheetFile('x/CBUTTONS.bmp')).toBe(true);
    expect(isSheetFile('NUMS_EX.png')).toBe(true);
    expect(isSheetFile('readme.txt')).toBe(false);
    expect(isSheetFile('cursor.cur')).toBe(false);
    expect(isSheetFile('whatever.bmp')).toBe(false);
  });
  it('maps volume, balance and thumbs onto the sheets', () => {
    expect(volumeFrame(0)).toBe(0);
    expect(volumeFrame(1)).toBe(27);
    expect(volumeFrame(9)).toBe(27);
    expect(balanceFrame(-1)).toBe(27);
    expect(balanceFrame(0)).toBe(0);
    expect(thumbX(0, 68, 14)).toBe(0);
    expect(thumbX(1, 68, 14)).toBe(54);
    expect(thumbX(5, 248, 29)).toBe(219);
  });
  it('finds characters on the font sheet', () => {
    expect(glyph('A')).toEqual([0, 0]);
    expect(glyph('z')).toEqual([25, 0]);
    expect(glyph('0')).toEqual([0, 1]);
    expect(glyph(':')).toEqual([12, 1]);
    expect(glyph('?')).toEqual([3, 2]);
    expect(glyph('♥')).toEqual([29, 0]);
    expect(glyph(' ')).toEqual([29, 0]);
  });
  it('splits time into clock digits', () => {
    expect(clockDigits(0)).toEqual([0, 0, 0, 0]);
    expect(clockDigits(65)).toEqual([0, 1, 0, 5]);
    expect(clockDigits(754)).toEqual([1, 2, 3, 4]);
    expect(clockDigits(999999)).toEqual([9, 9, 3, 9]);
    expect(clockDigits(NaN)).toEqual([0, 0, 0, 0]);
  });
  it('accepts only https skin addresses', () => {
    expect(skinUrlOk('https://cdn.example.com/a.wsz')).toBe(true);
    expect(skinUrlOk('http://a.com/a.wsz')).toBe(false);
    expect(skinUrlOk('javascript:alert(1)')).toBe(false);
    expect(skinUrlOk('nope')).toBe(false);
  });
});

describe('reading a skin file', () => {
  const zipOf = async (files: Record<string, string>) => {
    const z = new JSZip();
    for (const [n, c] of Object.entries(files)) z.file(n, c);
    return z.generateAsync({ type: 'arraybuffer' });
  };
  it('finds sheets in any case and folder, plus colours', async () => {
    const buf = await zipOf({ 'Winamp/MAIN.BMP': 'x', 'Winamp/Cbuttons.bmp': 'y', 'Winamp/PLEDIT.TXT': 'Normal=#112233', 'Winamp/readme.txt': 'hi', 'Winamp/VISCOLOR.TXT': '1,2,3' });
    const s = await readSkin(buf, 'Cool Skin.wsz');
    expect(s.name).toBe('Cool Skin');
    expect(Object.keys(s.urls).sort()).toEqual(['cbuttons', 'main']);
    expect(s.playlist.normal).toBe('#112233');
    expect(s.vis[0]).toBe('rgb(1, 2, 3)');
  });
  it('refuses things that are not skins', async () => {
    await expect(readSkin(new TextEncoder().encode('not a zip').buffer as ArrayBuffer, 'x.wsz')).rejects.toThrow(/not a skin/);
    await expect(readSkin(await zipOf({ 'cbuttons.bmp': 'x' }), 'x.wsz')).rejects.toThrow(/main\.bmp/);
  });
});
