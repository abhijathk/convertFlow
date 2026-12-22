// Two-finger pinch zoom for canvases and drawings: feed it pointer events; it calls set() with the new zoom.
// Each handler returns true while two fingers are down, so callers can skip their one-finger drag.
export function pinchZoom(get: () => number, set: (z: number) => void, min = 0.3, max = 5) {
  const pts = new Map<number, [number, number]>();
  let start: { d: number; z: number } | null = null;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
  return {
    down(e: PointerEvent) { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) start = { d: dist(), z: get() }; return pts.size > 1; },
    move(e: PointerEvent) {
      if (!pts.has(e.pointerId)) return false;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (start && pts.size >= 2) { set(Math.min(max, Math.max(min, (start.z * dist()) / start.d))); return true; }
      return pts.size > 1;
    },
    up(e: PointerEvent) { pts.delete(e.pointerId); if (pts.size < 2) start = null; return pts.size > 0; },
  };
}
