export type Point = [number, number];
export type Stroke = { tool: string; color: string; width: number; points: Point[] };
export const tools = ['Pen', 'Pencil', 'Highlighter', 'Eraser', 'Line', 'Arrow', 'Rectangle', 'Ellipse'];
export function paint(ctx: CanvasRenderingContext2D, s: Stroke) {
  const [x, y] = s.points[0],
    [u, v] = s.points.at(-1)!;
  ctx.save();
  ctx.lineWidth = s.width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = s.color;
  ctx.globalAlpha = s.tool === 'Highlighter' ? 0.35 : s.tool === 'Pencil' ? 0.65 : 1;
  if (s.tool === 'Eraser') ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  if (s.points.length === 1) {
    ctx.fillStyle = s.color;
    ctx.arc(x, y, s.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (s.tool === 'Rectangle') ctx.rect(x, y, u - x, v - y);
  else if (s.tool === 'Ellipse')
    ctx.ellipse((x + u) / 2, (y + v) / 2, Math.abs(u - x) / 2, Math.abs(v - y) / 2, 0, 0, Math.PI * 2);
  else {
    ctx.moveTo(x, y);
    for (const point of s.points) ctx.lineTo(...point);
    if (s.tool === 'Arrow') {
      const angle = Math.atan2(v - y, u - x);
      for (const a of [angle - 0.5, angle + 0.5]) {
        ctx.moveTo(u, v);
        ctx.lineTo(u - Math.cos(a) * (14 + 2 * s.width), v - Math.sin(a) * (14 + 2 * s.width));
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

export function extend(s: Stroke, p: Point) {
  const last = s.points.at(-1)!;
  if (last[0] === p[0] && last[1] === p[1]) return;
  if (['Line', 'Arrow', 'Ellipse', 'Rectangle'].includes(s.tool)) s.points.length = 1;
  s.points.push(p);
}
export function validStroke(s: Stroke) {
  return (
    tools.includes(s?.tool) &&
    Number.isFinite(s.width) &&
    s.width > 0 &&
    s.width <= 80 &&
    typeof s.color === 'string' &&
    /^#[a-f0-9]{6}$/i.test(s.color) &&
    Array.isArray(s.points) &&
    s.points.length > 0 &&
    s.points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
  );
}

// Fit the sampled path, including the spaces between samples. Only snap confident matches.
export function recognizeShape(stroke: Stroke): Stroke {
  const points = stroke.points;
  if (!['Pen', 'Pencil'].includes(stroke.tool) || points.length < 3) return stroke;
  const [x, y] = points[0],
    [u, v] = points.at(-1)!;
  let left = x,
    right = x,
    top = y,
    bottom = y,
    length = 0;
  points.forEach(([a, b], i) => {
    left = Math.min(left, a);
    right = Math.max(right, a);
    top = Math.min(top, b);
    bottom = Math.max(bottom, b);
    if (i) length += Math.hypot(a - points[i - 1][0], b - points[i - 1][1]);
  });
  const distance = Math.hypot(u - x, v - y);
  if (
    distance >= 18 &&
    length < distance * 1.1 &&
    points.every(([a, b]) => Math.abs((a - x) * (v - y) - (b - y) * (u - x)) / distance < Math.max(3, distance * 0.035))
  )
    return { ...stroke, tool: 'Line', points: [points[0], points.at(-1)!] };
  const w = right - left,
    h = bottom - top;
  if (Math.min(w, h) < 14 || distance > Math.min(w, h) * 0.32 || length > 2.35 * (w + h) || length < 1.32 * (w + h))
    return stroke;
  let square = 0,
    oval = 0,
    total = 0;
  const sides = new Set<number>();
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [c, d] = points[i];
    const weight = Math.hypot(c - a, d - b);
    for (let j = 0; j < 8; j++) {
      const t = (j + 0.5) / 8;
      const dx = (2 * (a + (c - a) * t - left)) / w - 1,
        dy = (2 * (b + (d - b) * t - top)) / h - 1;
      sides.add(Math.floor(((Math.atan2(dy, dx) + Math.PI) * 4) / Math.PI) % 8);
      square += weight * (1 - Math.max(Math.abs(dx), Math.abs(dy))) ** 2;
      oval += weight * (1 - Math.hypot(dx, dy)) ** 2;
      total += weight;
    }
  }
  if (sides.size < 8 || Math.min(square, oval) / total > 0.009) return stroke;
  return {
    ...stroke,
    tool: square < oval ? 'Rectangle' : 'Ellipse',
    points: [
      [left, top],
      [right, bottom],
    ],
  };
}
