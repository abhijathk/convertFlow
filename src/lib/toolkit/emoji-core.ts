// Emoji search and lookup from the Unicode CLDR names and keywords shipped in emojibase-data (loaded on first use).
import { ToolError } from './define';

export interface Emoji { char: string; name: string; hex: string; group: number; tags: string[]; skins: { char: string; name: string; tone: number }[]; emoticon?: string }
export const GROUPS = ['Smileys & emotion', 'People & body', 'Animals & nature', 'Food & drink', 'Travel & places', 'Activities', 'Objects', 'Symbols', 'Flags'];
export const TONES = ['Default', 'Light', 'Medium-light', 'Medium', 'Medium-dark', 'Dark'];
/** emojibase group numbers (0 smileys … 9 flags; 2 is the skin-tone component group, which is not offered). */
const GROUP_MAP: Record<number, number> = { 0: 0, 1: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8 };

interface Raw { group?: number; hexcode: string; label: string; tags?: string[]; unicode?: string; emoji?: string; emoticon?: string | string[]; skins?: { hexcode: string; label: string; unicode?: string; emoji?: string }[] }
export function normalise(raw: Raw[]): Emoji[] {
  const out: Emoji[] = [];
  for (const r of raw) {
    const char = r.unicode ?? r.emoji, g = r.group === undefined ? undefined : GROUP_MAP[r.group];
    if (!char || g === undefined) continue;
    out.push({ char, name: r.label, hex: r.hexcode, group: g, tags: r.tags ?? [], emoticon: Array.isArray(r.emoticon) ? r.emoticon[0] : r.emoticon, skins: (r.skins ?? []).map((s) => ({ char: (s.unicode ?? s.emoji)!, name: s.label, tone: toneOf(s.hexcode) })).filter((s) => s.char) });
  }
  return out;
}
const TONE_CODES = ['1F3FB', '1F3FC', '1F3FD', '1F3FE', '1F3FF'];
const toneOf = (hex: string) => { const i = TONE_CODES.findIndex((c) => hex.split('-').includes(c)); return i + 1; };

let loader: () => Promise<Emoji[]> = async () => normalise((await import('emojibase-data/en/compact.json')).default as unknown as Raw[]);
export const setEmojiLoader = (l: () => Promise<Emoji[]>) => { loader = l; cached = null; };
let cached: Promise<Emoji[]> | null = null;
export function loadEmoji(): Promise<Emoji[]> { cached ??= loader(); cached.catch(() => { cached = null; }); return cached; }

export function search(all: Emoji[], query: string, opts: { group?: number; limit?: number } = {}): Emoji[] {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const pool = opts.group === undefined || opts.group < 0 ? all : all.filter((e) => e.group === opts.group);
  if (!words.length) return pool.slice(0, opts.limit ?? 120);
  const strict: [number, number, Emoji][] = [], loose: [number, number, Emoji][] = [];
  pool.forEach((e, i) => {
    const name = e.name.toLowerCase(), nameWords = name.split(/[\s:,-]+/), tags = e.tags.map((t) => t.toLowerCase());
    let score = 0, hits = 0;
    for (const w of words) {
      const s = name === w ? 100 : nameWords.includes(w) ? 60 : tags.includes(w) ? 45 : name.startsWith(w) ? 40 : nameWords.some((x) => x.startsWith(w)) ? 30 : tags.some((t) => t.startsWith(w)) ? 22 : name.includes(w) ? 12 : tags.some((t) => t.includes(w)) ? 8 : e.emoticon === w ? 50 : 0;
      if (s) { score += s; hits++; }
    }
    if (!hits) return;
    const row: [number, number, Emoji] = [score + Math.max(0, 20 - nameWords.length * 4), i, e];
    (hits === words.length ? strict : loose).push(row);
  });
  // Emoji matching every word come first; when none do, show the ones matching some of them.
  const scored = strict.length ? strict : loose;
  return scored.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, opts.limit ?? 120).map((x) => x[2]);
}
export const withTone = (e: Emoji, tone: number): string => (tone > 0 ? e.skins.find((s) => s.tone === tone && !/-1F3F[B-F]-.*1F3F[B-F]/.test(s.char))?.char ?? e.skins.find((s) => s.tone === tone)?.char ?? e.char : e.char);

export interface Info { char: string; name: string; codepoints: string[]; html: string; css: string; js: string; utf8: string; length: number; group: string; tags: string[] }
/** Describes every emoji found in some pasted text (grapheme by grapheme). */
export function describe(all: Emoji[], text: string): Info[] {
  const byChar = new Map<string, Emoji>();
  for (const e of all) { byChar.set(e.char, e); for (const s of e.skins) byChar.set(s.char, { ...e, name: s.name }); }
  const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((x) => x.segment) : [...text];
  const out: Info[] = [], seen = new Set<string>();
  for (const g of seg) {
    const key = g.replace(/️/g, ''), hit = byChar.get(g) ?? [...byChar].find(([c]) => c.replace(/️/g, '') === key)?.[1];
    if (!hit || seen.has(g)) continue; seen.add(g);
    const cps = [...g].map((c) => c.codePointAt(0)!);
    out.push({ char: g, name: hit.name, codepoints: cps.map((c) => 'U+' + c.toString(16).toUpperCase().padStart(4, '0')), html: cps.map((c) => `&#x${c.toString(16).toUpperCase()};`).join(''), css: cps.map((c) => '\\' + c.toString(16).toUpperCase()).join(''), js: cps.map((c) => (c > 0xffff ? `\\u{${c.toString(16).toUpperCase()}}` : '\\u' + c.toString(16).toUpperCase().padStart(4, '0'))).join(''), utf8: String(new TextEncoder().encode(g).length) + ' bytes', length: g.length, group: GROUPS[hit.group], tags: hit.tags });
  }
  if (!out.length) throw new ToolError('Paste an emoji to look up.');
  return out;
}
