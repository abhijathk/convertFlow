// Subtitles: parse SRT / WebVTT, write SRT / VTT / plain text, shift and stretch timings, fix overlaps,
// and build cues from speech-recognition chunks. Pure functions — unit-tested.

export interface Cue { start: number; end: number; text: string } // seconds

const T = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;
export function parseTimestamp(s: string): number { const m = s.trim().match(T); if (!m) throw new Error(`Bad timestamp “${s}”.`); return (Number(m[1] ?? 0) * 3600) + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000; }
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export function fmtTimestamp(sec: number, sep: ',' | '.' = ','): string { const ms = Math.max(0, Math.round(sec * 1000)), h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000); return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms % 1000, 3)}`; }

/** Parse SRT or WebVTT (auto-detected). Styling tags are kept as text; VTT cue settings are dropped. */
export function parseSubtitles(src: string): Cue[] {
  const text = src.replace(/^﻿/, '').replace(/\r\n?/g, '\n'), blocks = text.split(/\n{2,}/), out: Cue[] = [];
  for (const b of blocks) {
    const lines = b.split('\n').filter(l => l.trim() !== ''); const ti = lines.findIndex(l => /-->/.test(l)); if (ti < 0) continue;
    const [a, z] = lines[ti].split('-->'); const start = parseTimestamp(a), end = parseTimestamp(z.trim().split(/\s+/)[0]);
    out.push({ start, end, text: lines.slice(ti + 1).join('\n') });
  }
  if (!out.length) throw new Error('No subtitle cues found. Paste SRT or WebVTT (lines like 00:00:01,000 --> 00:00:03,500).');
  return out;
}
export const toSrt = (c: Cue[]) => c.map((x, i) => `${i + 1}\n${fmtTimestamp(x.start)} --> ${fmtTimestamp(x.end)}\n${x.text}`).join('\n\n') + '\n';
export const toVtt = (c: Cue[]) => 'WEBVTT\n\n' + c.map(x => `${fmtTimestamp(x.start, '.')} --> ${fmtTimestamp(x.end, '.')}\n${x.text}`).join('\n\n') + '\n';
export const toPlain = (c: Cue[]) => c.map(x => x.text.replace(/<[^>]+>/g, '')).join('\n');
/** Shift every cue by `offset` seconds and optionally stretch (e.g. 25/23.976 for a frame-rate change). Cues that end before 0 are dropped. */
export function retime(c: Cue[], offset: number, factor = 1): Cue[] { return c.map(x => ({ ...x, start: x.start * factor + offset, end: x.end * factor + offset })).filter(x => x.end > 0).map(x => ({ ...x, start: Math.max(0, x.start) })); }
/** Sort by time, trim overlaps (leaving `gap` seconds), enforce a minimum duration. */
export function fixOverlaps(c: Cue[], gap = 0.05, minDur = 0.5): { cues: Cue[]; fixed: number } {
  const s = [...c].sort((a, b) => a.start - b.start).map(x => ({ ...x })); let fixed = 0;
  for (let i = 0; i < s.length; i++) { if (s[i].end - s[i].start < minDur) { s[i].end = s[i].start + minDur; fixed++; } const n = s[i + 1]; if (n && s[i].end > n.start - gap) { s[i].end = Math.max(s[i].start + 0.1, n.start - gap); fixed++; } }
  return { cues: s, fixed };
}
/** Group word- or segment-level speech recognition chunks into readable subtitle cues. */
export function chunksToCues(chunks: { text: string; timestamp: [number, number | null] }[], maxChars = 42, maxDur = 6): Cue[] {
  const out: Cue[] = []; let cur: Cue | null = null;
  for (const ch of chunks) {
    const t = ch.text.trim(); if (!t) continue; const [s, e0] = ch.timestamp, e = e0 ?? s + 1;
    if (cur && (cur.text.length + 1 + t.length > maxChars * 2 || e - cur.start > maxDur || /[.!?]$/.test(cur.text))) { out.push(cur); cur = null; }
    if (!cur) cur = { start: s, end: e, text: t }; else { cur.text += (/^[,.!?;:]/.test(t) ? '' : ' ') + t; cur.end = e; }
  }
  if (cur) out.push(cur);
  // wrap long cues onto two lines at a word boundary
  return out.map(c => { if (c.text.length <= maxChars) return c; const mid = c.text.lastIndexOf(' ', Math.ceil(c.text.length / 2) + 6); return mid > 0 ? { ...c, text: c.text.slice(0, mid) + '\n' + c.text.slice(mid + 1) } : c; });
}
