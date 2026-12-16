// Geometry for a floating, draggable, resizable window that stays inside the viewport and remembers where it was.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Viewport {
  w: number;
  h: number;
}
export const MIN = { w: 420, h: 340 };
/** How much of the title bar must stay on screen so the window can always be grabbed again. */
const GRAB = 96;

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Fit a rectangle to the viewport: no smaller than the minimum, no larger than the screen, title bar reachable. */
export function clampRect(r: Rect, vp: Viewport, min = MIN): Rect {
  const w = Math.round(Math.min(Math.max(r.w, Math.min(min.w, vp.w)), vp.w));
  const h = Math.round(Math.min(Math.max(r.h, Math.min(min.h, vp.h)), vp.h));
  const x = Math.round(Math.min(Math.max(r.x, GRAB - w), vp.w - GRAB));
  const y = Math.round(Math.min(Math.max(r.y, 0), vp.h - 40));
  return { x, y, w, h };
}
/** Where a new window opens: to the right, just under the top bar, sized to the screen. */
export function defaultRect(vp: Viewport, top = 52): Rect {
  const w = Math.min(640, vp.w - 24);
  const h = Math.min(640, vp.h - top - 16);
  return clampRect({ x: vp.w - w - 16, y: top, w, h }, vp);
}
export function moveBy(r: Rect, dx: number, dy: number, vp: Viewport): Rect {
  return clampRect({ ...r, x: r.x + dx, y: r.y + dy }, vp);
}
export function resizeBy(r: Rect, dw: number, dh: number, vp: Viewport): Rect {
  const next = clampRect({ ...r, w: r.w + dw, h: r.h + dh }, vp);
  // Growing must not push the window off the right or bottom edge.
  return clampRect({ ...next, x: Math.min(next.x, vp.w - next.w), y: Math.min(next.y, vp.h - next.h) }, vp);
}
/** Read a saved rectangle, ignoring anything that is not a rectangle. */
export function parseRect(raw: string | null, vp: Viewport): Rect | null {
  try {
    const v = JSON.parse(raw ?? 'null');
    if (!v || typeof v !== 'object') return null;
    const r = { x: num(v.x, NaN), y: num(v.y, NaN), w: num(v.w, NaN), h: num(v.h, NaN) };
    return Object.values(r).some(Number.isNaN) ? null : clampRect(r, vp);
  } catch {
    return null;
  }
}
/** The rectangle for "maximised": the whole viewport less a small margin. */
export const maximisedRect = (vp: Viewport, margin = 12): Rect => clampRect({ x: margin, y: margin, w: vp.w - margin * 2, h: vp.h - margin * 2 }, vp);
export const isSmallScreen = (vp: Viewport) => vp.w <= 600;
