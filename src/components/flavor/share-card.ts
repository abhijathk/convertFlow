// Draws the "conversion card" that the share button sends: soft ring artwork, the From and To amounts with their units,
// the rate, and a tiny app logo and name. Colours are the app's own light and dark palettes.
export interface CardData {
  dark: boolean; title: string; amount: string; fromUnit: string; result: string; toUnit: string; formula: string; app: string; logo?: string;
}

const W = 1080, H = 1350;
const FONT = 'Inter, Roboto, system-ui, -apple-system, "Segoe UI", sans-serif';
const PAL = {
  light: { bg: '#f1f4f2', card: '#ffffff', ink: '#292d37', muted: '#68717c', blue: '#d9edf9', primary: '#292d37', on: '#ffffff', ringA: 0.38, ringB: 0.3, dot: 0.7 },
  dark: { bg: '#20242c', card: '#2b303a', ink: '#f4f5f7', muted: '#b1bac8', blue: '#263f50', primary: '#b3d4dd', on: '#20242c', ringA: 0.2, ringB: 0.22, dot: 0.55 },
};

function round(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
/** Largest font size (down to `min`) at which the text fits `max` pixels wide. */
function fit(c: CanvasRenderingContext2D, text: string, max: number, size: number, weight: number, min = 40) {
  let s = size; c.font = `${weight} ${s}px ${FONT}`;
  while (c.measureText(text).width > max && s > min) { s -= 2; c.font = `${weight} ${s}px ${FONT}`; }
}
function arc(c: CanvasRenderingContext2D, x: number, y: number, r: number, w: number, color: string, alpha: number, from = 0, to = Math.PI * 2) {
  c.save(); c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, r, from, to); c.stroke(); c.restore();
}
function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  c.save(); c.globalAlpha = alpha; c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.restore();
}
const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function makeCard(d: CardData): Promise<Blob> {
  const p = d.dark ? PAL.dark : PAL.light, canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;

  // background: flat colour with a few quiet rings and dots in the app's artwork colours
  c.fillStyle = p.bg; c.fillRect(0, 0, W, H);
  arc(c, 900, 150, 250, 54, '#a2d4ed', p.ringA);
  arc(c, 900, 150, 250, 54, '#55b3fa', p.ringB, -0.4, 1.7);
  arc(c, 120, 1230, 210, 44, '#a2d4ed', p.ringA);
  arc(c, 120, 1230, 210, 44, '#fb6257', p.ringB * 0.8, 2.6, 4.6);
  dot(c, 170, 170, 22, '#fb6257', p.dot); dot(c, 985, 1140, 16, '#edb95c', p.dot); dot(c, 70, 640, 12, '#55b3fa', p.dot);

  // card
  const cx = 80, cy = 235, cw = 920, ch = 940, pad = 64, inner = cw - pad * 2;
  c.save();
  if (!d.dark) { c.shadowColor = 'rgba(20,40,60,0.14)'; c.shadowBlur = 60; c.shadowOffsetY = 24; }
  c.fillStyle = p.card; round(c, cx, cy, cw, ch, 56); c.fill(); c.restore();

  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  fit(c, d.title, inner, 32, 600, 22); c.fillStyle = p.muted; c.fillText(d.title, cx + pad, cy + 100);

  // From
  c.font = `600 26px ${FONT}`; c.fillStyle = p.muted; c.fillText('FROM', cx + pad, cy + 190);
  fit(c, d.amount, inner - 110, 150, 650); c.fillStyle = p.ink; c.fillText(d.amount, cx + pad, cy + 330);
  fit(c, d.fromUnit, inner, 40, 550, 24); c.fillStyle = p.ink; c.fillText(d.fromUnit, cx + pad, cy + 396);

  // To
  const bx = cx + 36, by = cy + 470, bw = cw - 72, bh = 310;
  c.fillStyle = p.blue; round(c, bx, by, bw, bh, 44); c.fill();
  c.font = `600 26px ${FONT}`; c.fillStyle = p.muted; c.fillText('TO', cx + pad, by + 74);
  fit(c, d.result, inner - 70, 120, 650); c.fillStyle = p.ink; c.fillText(d.result, cx + pad, by + 206);
  fit(c, d.toUnit, inner, 40, 550, 24); c.fillStyle = p.ink; c.fillText(d.toUnit, cx + pad, by + 270);

  // swap badge between the two blocks
  const sx = cx + cw - pad - 40, sy = by;
  c.fillStyle = p.card; c.beginPath(); c.arc(sx, sy, 58, 0, Math.PI * 2); c.fill();
  c.fillStyle = p.primary; c.beginPath(); c.arc(sx, sy, 46, 0, Math.PI * 2); c.fill();
  c.save(); c.translate(sx - 13, sy - 13); c.scale(1.1, 1.1); c.strokeStyle = p.on; c.lineWidth = 2.4; c.lineCap = 'round'; c.lineJoin = 'round';
  c.stroke(new Path2D('M7 20V4L3 8m4-4 4 4m6-4v16l-4-4m4 4 4-4')); c.restore();

  // rate
  c.textAlign = 'center'; fit(c, d.formula, inner, 32, 500, 20); c.fillStyle = p.muted; c.fillText(d.formula, cx + cw / 2, cy + ch - 60);

  // footer: tiny logo and app name
  c.font = `650 34px ${FONT}`;
  const nameW = c.measureText(d.app).width, logo = 60, gap = 16, total = (d.logo ? logo + gap : 0) + nameW, fy = 1268;
  let x = (W - total) / 2;
  if (d.logo) {
    try {
      const img = await loadImage(d.logo);
      c.save(); round(c, x, fy - logo / 2, logo, logo, 16); c.clip(); c.drawImage(img, x, fy - logo / 2, logo, logo); c.restore(); x += logo + gap;
    } catch { /* name only */ }
  }
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = p.ink; c.font = `650 34px ${FONT}`; c.fillText(d.app, x, fy + 2);

  return new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('Could not draw the card'))), 'image/png'));
}
