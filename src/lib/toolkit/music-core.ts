// Music maths: pitch detection (YIN), note naming, tempo from taps, intervals, and the drum-machine pattern model.
// Pure functions — unit-tested; the audio graph lives in MusicToolsView.svelte.

export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
/** MIDI note number (A4 = 69) → frequency. */
export const midiToFreq = (m: number, a4 = 440) => a4 * Math.pow(2, (m - 69) / 12);
/** Nearest note to a frequency, with the offset in cents. */
export function noteOf(f: number, a4 = 440): { midi: number; name: string; octave: number; cents: number; target: number } {
  const m = 69 + 12 * Math.log2(f / a4), midi = Math.round(m);
  return { midi, name: NOTE_NAMES[((midi % 12) + 12) % 12], octave: Math.floor(midi / 12) - 1, cents: Math.round((m - midi) * 100), target: midiToFreq(midi, a4) };
}
export const noteName = (midi: number, flats = false) => `${(flats ? FLAT_NAMES : NOTE_NAMES)[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

/**
 * YIN fundamental-frequency estimate (de Cheveigné & Kawahara, 2002). Returns null for silence or unpitched sound.
 * `threshold` ~0.1–0.15; frequency range limits the lag search.
 */
export function yin(buf: Float32Array, sampleRate: number, opts: { threshold?: number; minHz?: number; maxHz?: number; minRms?: number } = {}): { freq: number; clarity: number } | null {
  const th = opts.threshold ?? 0.12, minHz = opts.minHz ?? 30, maxHz = opts.maxHz ?? 4200;
  let rms = 0; for (const v of buf) rms += v * v; rms = Math.sqrt(rms / buf.length); if (rms < (opts.minRms ?? 0.008)) return null;
  const maxLag = Math.min(Math.floor(sampleRate / minHz), buf.length >> 1), minLag = Math.max(2, Math.floor(sampleRate / maxHz)), W = buf.length - maxLag;
  const d = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) { let s = 0; for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; } d[tau] = s; }
  // cumulative mean normalised difference
  const c = new Float32Array(maxLag + 1); c[0] = 1; let run = 0;
  for (let tau = 1; tau <= maxLag; tau++) { run += d[tau]; c[tau] = run ? (d[tau] * tau) / run : 1; }
  let tau = -1;
  for (let t = minLag; t <= maxLag; t++) if (c[t] < th) { while (t + 1 <= maxLag && c[t + 1] < c[t]) t++; tau = t; break; }
  if (tau < 0) { let best = 1, bt = -1; for (let t = minLag; t <= maxLag; t++) if (c[t] < best) { best = c[t]; bt = t; } if (best > 0.35) return null; tau = bt; }
  // parabolic interpolation for sub-sample accuracy
  const a = c[tau - 1] ?? c[tau], b = c[tau], g = c[tau + 1] ?? c[tau], den = a + g - 2 * b, shift = den ? (a - g) / (2 * den) : 0;
  return { freq: sampleRate / (tau + Math.max(-1, Math.min(1, shift))), clarity: Math.max(0, Math.min(1, 1 - b)) };
}

/** Tempo from tap times (ms). Uses the median interval of the most recent taps, ignoring outliers. */
export function bpmFromTaps(times: number[]): { bpm: number; stable: boolean } | null {
  if (times.length < 2) return null;
  const iv = times.slice(1).map((t, i) => t - times[i]).slice(-12), sorted = [...iv].sort((a, b) => a - b), med = sorted[sorted.length >> 1];
  const good = iv.filter(x => Math.abs(x - med) / med < 0.25), mean = good.reduce((s, x) => s + x, 0) / good.length;
  const sd = Math.sqrt(good.reduce((s, x) => s + (x - mean) ** 2, 0) / good.length);
  return { bpm: 60000 / mean, stable: good.length >= 3 && sd / mean < 0.06 };
}
export const msPerBeat = (bpm: number) => 60000 / bpm;
/** Delay times for effects at a tempo: note value → ms. */
export function delayTimes(bpm: number): [string, number][] { const q = 60000 / bpm; return [['1/1', q * 4], ['1/2', q * 2], ['1/4', q], ['1/8', q / 2], ['1/16', q / 4], ['1/32', q / 8], ['1/4 dotted', q * 1.5], ['1/8 dotted', q * 0.75], ['1/4 triplet', (q * 2) / 3], ['1/8 triplet', q / 3]]; }

// ── Ear training ──
export const INTERVALS: [number, string, string][] = [[1, 'm2', 'Minor 2nd'], [2, 'M2', 'Major 2nd'], [3, 'm3', 'Minor 3rd'], [4, 'M3', 'Major 3rd'], [5, 'P4', 'Perfect 4th'], [6, 'TT', 'Tritone'], [7, 'P5', 'Perfect 5th'], [8, 'm6', 'Minor 6th'], [9, 'M6', 'Major 6th'], [10, 'm7', 'Minor 7th'], [11, 'M7', 'Major 7th'], [12, 'P8', 'Octave']];
export const CHORDS: [string, number[]][] = [['Major', [0, 4, 7]], ['Minor', [0, 3, 7]], ['Diminished', [0, 3, 6]], ['Augmented', [0, 4, 8]], ['Sus2', [0, 2, 7]], ['Sus4', [0, 5, 7]], ['Dominant 7', [0, 4, 7, 10]], ['Major 7', [0, 4, 7, 11]], ['Minor 7', [0, 3, 7, 10]]];
export const SCALES: [string, number[]][] = [['Major', [0, 2, 4, 5, 7, 9, 11, 12]], ['Natural minor', [0, 2, 3, 5, 7, 8, 10, 12]], ['Harmonic minor', [0, 2, 3, 5, 7, 8, 11, 12]], ['Dorian', [0, 2, 3, 5, 7, 9, 10, 12]], ['Mixolydian', [0, 2, 4, 5, 7, 9, 10, 12]], ['Major pentatonic', [0, 2, 4, 7, 9, 12]], ['Minor pentatonic', [0, 3, 5, 7, 10, 12]], ['Blues', [0, 3, 5, 6, 7, 10, 12]]];

// ── Drum machine ──
export const DRUMS = ['Kick', 'Snare', 'Clap', 'Closed hat', 'Open hat', 'Low tom', 'High tom', 'Rim'] as const;
export type Pattern = boolean[][]; // [drum][step]
export const emptyPattern = (steps = 16): Pattern => DRUMS.map(() => Array(steps).fill(false));
export const PRESETS: Record<string, Partial<Record<(typeof DRUMS)[number], string>>> = {
  'Four on the floor': { Kick: 'x...x...x...x...', Clap: '....x.......x...', 'Closed hat': '..x...x...x...x.', 'Open hat': '......x.......x.' },
  'Boom bap': { Kick: 'x.......x.x.....', Snare: '....x.......x...', 'Closed hat': 'x.x.x.x.x.x.x.x.' },
  'Rock': { Kick: 'x.......x.......', Snare: '....x.......x...', 'Closed hat': 'x.x.x.x.x.x.x.x.' },
  'Trap': { Kick: 'x......x..x.....', Snare: '........x.......', 'Closed hat': 'x.x.x.xxx.x.x.xx', Rim: '...x.......x....' },
  'Reggaeton': { Kick: 'x...x...x...x...', Snare: '...x..x....x..x.', 'Closed hat': 'x.x.x.x.x.x.x.x.' },
  'Bossa nova': { Kick: 'x..x..x.x..x..x.', Rim: 'x..x...x..x..x..', 'Closed hat': 'xxxxxxxxxxxxxxxx' },
};
export function presetPattern(name: string, steps = 16): Pattern { const p = PRESETS[name] ?? {}; return DRUMS.map(d => Array.from({ length: steps }, (_, i) => (p[d] ?? '')[i % 16] === 'x')); }
/** Start time (s) of each step, with swing applied to off-beat sixteenths. */
export function stepTimes(bpm: number, steps: number, swing = 0): number[] { const s16 = 60 / bpm / 4; return Array.from({ length: steps }, (_, i) => i * s16 + (i % 2 ? swing * s16 * 0.5 : 0)); }
export const patternToText = (p: Pattern) => DRUMS.map((d, i) => `${d.padEnd(10)} ${p[i].map(x => (x ? 'x' : '.')).join('')}`).join('\n');
