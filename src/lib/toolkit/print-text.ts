// Text measurement for the print tools: the standard Helvetica and Helvetica-Bold character widths (1000 units per em),
// the same metrics the PDF writer uses, so wrapped and fitted text lands where the preview shows it.
const REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const norm = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-');
/** Width of `s` in millimetres at `size` mm. */
export function textWidth(s: string, size: number, bold = false): number {
  const t = bold ? BOLD : REG; let w = 0;
  for (const ch of norm(s)) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? t[c - 32] : 556; }
  return (w / 1000) * size;
}
/** Greedy word wrap to `maxW` millimetres. Words longer than a line are split. */
export function wrap(s: string, size: number, maxW: number, bold = false): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (textWidth(w, size, bold) > maxW && w.length > 1) { let k = w.length - 1; while (k > 1 && textWidth(w.slice(0, k), size, bold) > maxW) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); }
      const next = line ? `${line} ${w}` : w;
      if (textWidth(next, size, bold) <= maxW) line = next; else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}
/** Largest size (up to `max`, down to `min`) at which `s` wrapped to `maxW` fits `maxH` millimetres with the given line spacing. */
export function fitText(s: string, maxW: number, maxH: number, max: number, min = 2.2, bold = false, spacing = 1.2): { size: number; lines: string[]; overflow: boolean } {
  for (let size = max; size >= min - 1e-9; size -= 0.1) { const lines = wrap(s, size, maxW, bold); if (lines.length * size * spacing <= maxH) return { size, lines, overflow: false }; }
  return { size: min, lines: wrap(s, min, maxW, bold), overflow: true };
}
/** Largest size at which a single line fits `maxW`. */
export function fitLine(s: string, maxW: number, max: number, min = 2, bold = false): number { const w1 = textWidth(s, 1, bold) || 1; return Math.max(min, Math.min(max, maxW / w1)); }
export function ellipsize(s: string, maxW: number, size: number, bold = false): string { if (textWidth(s, size, bold) <= maxW) return s; let t = s; while (t.length > 1 && textWidth(t + '…', size, bold) > maxW) t = t.slice(0, -1); return t + '…'; }
