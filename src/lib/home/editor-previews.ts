// The two editor previews are screenshots. Repaint only the UI around the
// sample content, always starting from the original pixels on a theme change.
export function themeEditorPreviews() {
  const root = document.documentElement;
  const previews = document.querySelectorAll<HTMLImageElement>('img[data-editor-preview]');
  const canvases = new Map<HTMLImageElement, HTMLCanvasElement>();

  function paint(img: HTMLImageElement) {
    if (!img.naturalWidth || !img.classList.contains(root.dataset.theme || 'dark')) return;
    const css = getComputedStyle(root);
    const hex = css.getPropertyValue('--accent').trim();
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    const accent = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const dark = img.classList.contains('dark');
    const photo = img.dataset.editorPreview === 'photo';
    const canvas = canvases.get(img) ?? document.createElement('canvas');
    const w = canvas.width = img.naturalWidth;
    const h = canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, w, h);
    const data = pixels.data;
    // Coordinates refer to the 1040 × 500 previews, independent of card size.
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (photo ? (x >= 144 && x < 591 && y >= 146 && y < 448) ||
                    (x >= 800 && y >= 122 && y < 180)
                  : (x >= 127 && x < 921 && y >= 242)) continue;
        const i = (y * w + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const gray = (r + 2 * g + b) / 4;
        // Warm highlights include antialiased edges on icons and text.
        const highlight = Math.min(1, Math.max(0, (r - b - 16) / 82));
        const tint = dark ? .045 : .025;
        for (let c = 0; c < 3; c++) {
          const base = dark ? Math.max(0, gray - 4) : Math.min(255, gray + 3);
          const neutral = base + (accent[c] - base) * tint
            - (!dark && gray < 160 ? 12 : 0);
          data[i + c] = neutral + (accent[c] - neutral) * highlight;
        }
      }
    }
    ctx.putImageData(pixels, 0, 0);
    if (!canvases.has(img)) {
      canvas.className = img.className;
      img.after(canvas);
      img.style.display = 'none';
      canvases.set(img, canvas);
    }
  }

  previews.forEach(img => {
    img.addEventListener('load', () => paint(img));
    paint(img);
  });
  const observer = new MutationObserver(() => previews.forEach(paint));
  observer.observe(root, { attributeFilter: ['data-theme', 'data-accent', 'data-a11y-contrast'] });
}
