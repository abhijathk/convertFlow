import { describe, expect, it } from 'vitest';
import { MIN, clampRect, defaultRect, isSmallScreen, maximisedRect, moveBy, parseRect, resizeBy } from '../lib/floating-window';

const vp = { w: 1400, h: 900 };
describe('floating window geometry', () => {
  it('opens on the right under the top bar', () => {
    const r = defaultRect(vp);
    expect(r.y).toBe(52);
    expect(r.x + r.w).toBe(vp.w - 16);
    expect(r.w).toBe(884);
    expect(r.h).toBe(732);
  });
  it('fits itself to a small screen', () => {
    const r = defaultRect({ w: 500, h: 600 });
    expect(r.w).toBeLessThanOrEqual(500);
    expect(r.h).toBeLessThanOrEqual(600);
    expect(r.x).toBeGreaterThanOrEqual(0);
  });
  it('never gets smaller than the minimum or bigger than the screen', () => {
    expect(clampRect({ x: 0, y: 0, w: 10, h: 10 }, vp)).toMatchObject({ w: MIN.w, h: MIN.h });
    expect(clampRect({ x: 0, y: 0, w: 5000, h: 5000 }, vp)).toMatchObject({ w: 1400, h: 900 });
  });
  it('keeps the title bar reachable when dragged far off screen', () => {
    const r = clampRect({ x: 9999, y: 9999, w: 600, h: 500 }, vp);
    expect(r.x).toBeLessThan(vp.w);
    expect(r.x).toBeLessThanOrEqual(vp.w - 96);
    expect(r.y).toBeLessThan(vp.h);
    const left = clampRect({ x: -9999, y: -50, w: 600, h: 500 }, vp);
    expect(left.x + left.w).toBeGreaterThanOrEqual(96);
    expect(left.y).toBe(0);
  });
  it('moves and resizes within the screen', () => {
    const r = { x: 100, y: 100, w: 600, h: 500 };
    expect(moveBy(r, 20, -500, vp)).toMatchObject({ x: 120, y: 0 });
    const g = resizeBy({ x: 1000, y: 700, w: 380, h: 190 }, 300, 300, vp);
    expect(g.x + g.w).toBeLessThanOrEqual(vp.w);
    expect(g.y + g.h).toBeLessThanOrEqual(vp.h);
  });
  it('reads a saved rectangle and ignores junk', () => {
    expect(parseRect(JSON.stringify({ x: 10, y: 20, w: 600, h: 500 }), vp)).toEqual({ x: 10, y: 20, w: 600, h: 500 });
    expect(parseRect('not json', vp)).toBeNull();
    expect(parseRect(null, vp)).toBeNull();
    expect(parseRect(JSON.stringify({ x: 'a', y: 1, w: 1, h: 1 }), vp)).toBeNull();
    expect(parseRect(JSON.stringify([1, 2]), vp)).toBeNull();
    expect(parseRect(JSON.stringify({ x: 5000, y: 5000, w: 9000, h: 9000 }), vp)!.w).toBe(1400);
  });
  it('maximises to the screen less a margin, and recognises phones', () => {
    expect(maximisedRect(vp)).toEqual({ x: 12, y: 12, w: 1376, h: 876 });
    expect(isSmallScreen({ w: 390, h: 800 })).toBe(true);
    expect(isSmallScreen(vp)).toBe(false);
  });
});
