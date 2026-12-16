// Logic for the Retro Player: skins, equalizer presets, playlist order, time formatting and spectrum bars.
// Pure functions only, so they can be tested; the player view does the audio and drawing.

export interface Skin {
  name: string;
  /** CSS custom properties for the player (all colours). */
  vars: Record<string, string>;
}
const skin = (name: string, o: { frame: string; frame2: string; light: string; dark: string; lcd: string; lcdFg: string; lcdDim: string; text: string; accent: string; btn1: string; btn2: string; viz: [string, string, string] }): Skin => ({
  name,
  vars: {
    '--rp-frame': o.frame, '--rp-frame2': o.frame2, '--rp-light': o.light, '--rp-dark': o.dark, '--rp-lcd': o.lcd, '--rp-lcd-fg': o.lcdFg, '--rp-lcd-dim': o.lcdDim,
    '--rp-text': o.text, '--rp-accent': o.accent, '--rp-btn1': o.btn1, '--rp-btn2': o.btn2, '--rp-viz1': o.viz[0], '--rp-viz2': o.viz[1], '--rp-viz3': o.viz[2],
  },
});
export const SKINS: Skin[] = [
  skin('Classic', { frame: '#4a4d5a', frame2: '#2c2e38', light: '#7d8194', dark: '#14151b', lcd: '#050805', lcdFg: '#37e846', lcdDim: '#0f3b14', text: '#c9d2e0', accent: '#37e846', btn1: '#6b6f82', btn2: '#34364a', viz: ['#37e846', '#d8e030', '#f04830'] }),
  skin('Amber', { frame: '#5a4630', frame2: '#33261a', light: '#9a7c58', dark: '#150e08', lcd: '#0a0500', lcdFg: '#ffb52e', lcdDim: '#4a2e05', text: '#f0d9b0', accent: '#ffb52e', btn1: '#8a6c48', btn2: '#45331f', viz: ['#ffb52e', '#ff8a1e', '#ff4a1e'] }),
  skin('Ice', { frame: '#3f5d78', frame2: '#233a50', light: '#86aac8', dark: '#0d1a26', lcd: '#03090f', lcdFg: '#5fd8ff', lcdDim: '#0f3c52', text: '#d6ecfa', accent: '#5fd8ff', btn1: '#6a8fae', btn2: '#2e4a64', viz: ['#5fd8ff', '#9fe8ff', '#ffffff'] }),
  skin('Rose', { frame: '#6e3c58', frame2: '#40223a', light: '#b07a98', dark: '#1c0d18', lcd: '#0a0307', lcdFg: '#ff7ab8', lcdDim: '#4d1634', text: '#fbd9ea', accent: '#ff7ab8', btn1: '#9a5a7c', btn2: '#52284a', viz: ['#ff7ab8', '#ffb07a', '#fff07a'] }),
  skin('Terminal', { frame: '#1f2a1f', frame2: '#0f160f', light: '#4a6a4a', dark: '#050805', lcd: '#000000', lcdFg: '#7dff7d', lcdDim: '#0f330f', text: '#9ae89a', accent: '#7dff7d', btn1: '#2f452f', btn2: '#152015', viz: ['#2dbd2d', '#7dff7d', '#d8ffd8'] }),
  skin('Violet', { frame: '#50407a', frame2: '#2c2248', light: '#8f7fc0', dark: '#120d24', lcd: '#07040f', lcdFg: '#c28bff', lcdDim: '#33195a', text: '#e5d9ff', accent: '#c28bff', btn1: '#7a68b0', btn2: '#3a2d68', viz: ['#c28bff', '#ff8bd9', '#8bd2ff'] }),
  skin('Chrome', { frame: '#b9bdc7', frame2: '#8b909e', light: '#f2f4f8', dark: '#4a4e5a', lcd: '#1c2230', lcdFg: '#e6f0ff', lcdDim: '#3a4660', text: '#1d2230', accent: '#2f6bff', btn1: '#e3e6ee', btn2: '#a4a9b8', viz: ['#5fc8ff', '#2f6bff', '#a04bff'] }),
];
export const DEFAULT_SKIN = SKINS[0].name;
export const skinByName = (name: unknown): Skin => SKINS.find((s) => s.name === name) ?? SKINS[0];

// ── Equalizer ──
export const EQ_BANDS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000] as const;
export const EQ_LABELS = ['60', '170', '310', '600', '1K', '3K', '6K', '12K', '14K', '16K'] as const;
export const EQ_RANGE = 12;
export const clampDb = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(-EQ_RANGE, Math.min(EQ_RANGE, Math.round(n * 2) / 2)) : 0;
};
export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Rock: [5, 4, 3, 1, -1, -1, 2, 4, 5, 5],
  Pop: [-1, 2, 4, 5, 3, 0, -1, -1, -1, -1],
  Jazz: [3, 2, 1, 2, -2, -2, 0, 1, 3, 4],
  Classical: [4, 3, 2, 2, -1, -1, 0, 2, 3, 4],
  Dance: [6, 5, 2, 0, 0, -3, -4, -4, 0, 0],
  'Bass boost': [8, 7, 5, 2, 0, 0, 0, 0, 0, 0],
  'Treble boost': [0, 0, 0, 0, 0, 1, 3, 6, 8, 9],
  Vocal: [-2, -3, -3, 1, 4, 4, 3, 1, 0, -1],
};
export const cleanGains = (raw: unknown): number[] => (Array.isArray(raw) ? Array.from({ length: EQ_BANDS.length }, (_, i) => clampDb(raw[i])) : EQ_PRESETS.Flat.slice());

// ── Time and titles ──
export function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`.replace(/^(\d{3,}):/, '$1:');
}
/** A track title from a file name: no extension, underscores as spaces. */
export const titleOf = (name: string) => name.replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled';
export const isAudioFile = (f: { name: string; type: string }) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|weba|webm)$/i.test(f.name);

// ── Playlist order ──
export interface Mode {
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
}
/** The next track, or -1 when the list has ended. `random` is injectable for tests. */
export function nextIndex(i: number, len: number, m: Mode, random: () => number = Math.random, forced = false): number {
  if (len <= 0) return -1;
  if (m.repeat === 'one' && !forced) return i;
  if (m.shuffle) return len === 1 ? (m.repeat === 'off' && !forced ? -1 : 0) : (i + 1 + Math.floor(random() * (len - 1))) % len;
  if (i + 1 < len) return i + 1;
  return m.repeat === 'all' || forced ? 0 : -1;
}
export function prevIndex(i: number, len: number): number {
  return len <= 0 ? -1 : i <= 0 ? len - 1 : i - 1;
}
/** Move one item in a list (for dragging in the playlist); out-of-range moves leave it unchanged. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const out = list.slice();
  out.splice(to, 0, out.splice(from, 1)[0]);
  return out;
}

// ── Spectrum ──
/** Collapse FFT bins (0–255) into `n` bars spaced like hearing: more detail in the low end. */
export function binsToBars(bins: ArrayLike<number>, n: number): number[] {
  const out: number[] = [];
  const len = bins.length;
  if (!len || n < 1) return Array(Math.max(n, 0)).fill(0);
  for (let b = 0; b < n; b++) {
    const lo = Math.floor(Math.pow(len, b / n)) - 1;
    const hi = Math.max(lo + 1, Math.floor(Math.pow(len, (b + 1) / n)) - 1);
    let sum = 0;
    for (let k = Math.max(0, lo); k < Math.min(len, hi); k++) sum += bins[k];
    out.push(Math.min(1, sum / Math.max(1, Math.min(len, hi) - Math.max(0, lo)) / 255));
  }
  return out;
}
/** Peak caps that hold, then fall. Returns new cap heights (0–1). */
export function fallCaps(caps: number[], bars: number[], fall = 0.02): number[] {
  return bars.map((v, i) => Math.max(v, (caps[i] ?? 0) - fall));
}
export const cleanVolume = (v: unknown, fallback = 0.8) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : fallback);
export const cleanBalance = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(-1, Math.min(1, Number(v))) : 0);
