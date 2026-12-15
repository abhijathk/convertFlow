// Page-level effects for Writer: watermark, line numbers, hyphenation and text direction.
// The pure parts (watermark image, line counting) are unit-tested; the DOM painting is small.

export interface PageFx {
  watermark: string;
  watermarkColor: string;
  watermarkLayout: 'Diagonal' | 'Horizontal';
  lineNumbers: boolean;
  hyphenate: boolean;
  rtl: boolean;
}
export const fxDefaults: PageFx = {
  watermark: '',
  watermarkColor: '#8a94a3',
  watermarkLayout: 'Diagonal',
  lineNumbers: false,
  hyphenate: false,
  rtl: false,
};

const escapeXml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);
const safeColor = (c: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : '#8a94a3');

/**
 * A CSS `url(...)` for one page's watermark (text centred, rotated for the diagonal layout), or `none`.
 * The image is one page tall so the editor can repeat it down the document.
 */
export function watermarkImage(text: string, color: string, layout: PageFx['watermarkLayout']): string {
  const t = text.trim().slice(0, 40);
  if (!t) return 'none';
  const size = Math.max(40, Math.min(150, Math.floor(1500 / Math.max(6, t.length) / (layout === 'Diagonal' ? 1.1 : 0.7))));
  const rotate = layout === 'Diagonal' ? ' transform="rotate(-45 400 560)"' : '';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1120" viewBox="0 0 800 1120">` +
    `<text x="400" y="560" text-anchor="middle" dominant-baseline="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${size}" fill="${safeColor(color)}" fill-opacity="0.22"${rotate}>${escapeXml(t)}</text></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

export interface Block {
  top: number;
  height: number;
  lineHeight: number;
}
/** One number per text line: blocks are measured, then numbered 1, 2, 3… down the page. */
export function numberLines(blocks: Block[]): { top: number; n: number }[] {
  const out: { top: number; n: number }[] = [];
  let n = 0;
  for (const b of blocks) {
    if (!(b.lineHeight > 0) || !(b.height > 0)) continue;
    const lines = Math.max(1, Math.round(b.height / b.lineHeight));
    for (let i = 0; i < lines; i++) out.push({ top: b.top + i * b.lineHeight, n: ++n });
  }
  return out;
}

/** Draw (or clear) the line-number gutter beside the page text. */
export function paintLineNumbers(article: HTMLElement, body: HTMLElement, on: boolean) {
  article.querySelector('.line-gutter')?.remove();
  if (!on) return;
  const gutter = document.createElement('div');
  gutter.className = 'line-gutter';
  gutter.setAttribute('aria-hidden', 'true');
  const base = article.getBoundingClientRect().top;
  const zoom = Number(article.style.zoom) || 1;
  const blocks: Block[] = [];
  for (const child of Array.from(body.querySelector('.ProseMirror')?.children ?? []) as HTMLElement[]) {
    if (!/^(P|H[1-6]|BLOCKQUOTE|PRE|LI|UL|OL)$/.test(child.tagName)) continue;
    const r = child.getBoundingClientRect();
    const lh = parseFloat(getComputedStyle(child).lineHeight);
    blocks.push({ top: (r.top - base) / zoom, height: r.height / zoom, lineHeight: Number.isFinite(lh) ? lh : 18 });
  }
  for (const { top, n } of numberLines(blocks)) {
    const s = document.createElement('span');
    s.textContent = String(n);
    s.style.top = top + 'px';
    gutter.append(s);
  }
  article.append(gutter);
}
