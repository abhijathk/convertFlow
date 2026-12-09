import { ToolError } from './define';

export interface Pcm { rate: number; ch: Float32Array[] }

export function decodeWav(buf: Uint8Array): Pcm {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), tag = (o: number) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
  if (buf.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new ToolError('Not a WAV file.');
  let fmt: { type: number; ch: number; rate: number; bits: number } | undefined, data: [number, number] | undefined;
  for (let o = 12; o + 8 <= buf.length;) { const id = tag(o), size = dv.getUint32(o + 4, true); if (id === 'fmt ') fmt = { type: dv.getUint16(o + 8, true), ch: dv.getUint16(o + 10, true), rate: dv.getUint32(o + 12, true), bits: dv.getUint16(o + 22, true) }; else if (id === 'data') { data = [o + 8, Math.min(size, buf.length - o - 8)]; break; } o += 8 + size + (size & 1); }
  if (!fmt || !data) throw new ToolError('WAV file is missing its fmt or data chunk.');
  if (fmt.type === 0xfffe) fmt.type = dv.getUint16(24 + 8 + 0, true) || 1;
  if (![1, 3].includes(fmt.type)) throw new ToolError(`Unsupported WAV encoding (${fmt.type}). Use PCM or float WAV.`);
  const bytes = fmt.bits / 8, frames = Math.floor(data[1] / (bytes * fmt.ch)), ch = Array.from({ length: fmt.ch }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < fmt.ch; c++) { const o = data[0] + (i * fmt.ch + c) * bytes; ch[c][i] = fmt.type === 3 ? (fmt.bits === 32 ? dv.getFloat32(o, true) : dv.getFloat64(o, true)) : fmt.bits === 8 ? (buf[o] - 128) / 128 : fmt.bits === 16 ? dv.getInt16(o, true) / 32768 : fmt.bits === 24 ? ((buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16)) << 8 >> 8) / 8388608 : dv.getInt32(o, true) / 2147483648; }
  return { rate: fmt.rate, ch };
}

export function encodeWav(p: Pcm, bits: 16 | 24 | 32 = 16): Uint8Array {
  const n = p.ch[0]?.length ?? 0, c = p.ch.length, bytes = bits / 8, size = n * c * bytes, out = new Uint8Array(44 + size), dv = new DataView(out.buffer);
  const w = (o: number, s: string) => [...s].forEach((ch, i) => (out[o + i] = ch.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + size, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, bits === 32 ? 3 : 1, true); dv.setUint16(22, c, true); dv.setUint32(24, p.rate, true); dv.setUint32(28, p.rate * c * bytes, true); dv.setUint16(32, c * bytes, true); dv.setUint16(34, bits, true); w(36, 'data'); dv.setUint32(40, size, true);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) { const x = Math.max(-1, Math.min(1, p.ch[k][i])), o = 44 + (i * c + k) * bytes; if (bits === 32) dv.setFloat32(o, p.ch[k][i], true); else if (bits === 16) dv.setInt16(o, Math.round(x < 0 ? x * 32768 : x * 32767), true); else { const v = Math.round(x < 0 ? x * 8388608 : x * 8388607); out[o] = v & 255; out[o + 1] = (v >> 8) & 255; out[o + 2] = (v >> 16) & 255; } }
  return out;
}

export const duration = (p: Pcm) => (p.ch[0]?.length ?? 0) / p.rate;
export const peak = (p: Pcm) => p.ch.reduce((m, c) => { let x = 0; for (const v of c) x = Math.max(x, Math.abs(v)); return Math.max(m, x); }, 0);
export const rms = (p: Pcm) => { let s = 0, n = 0; for (const c of p.ch) for (const v of c) { s += v * v; n++; } return n ? Math.sqrt(s / n) : 0; };
export const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
export const map = (p: Pcm, f: (c: Float32Array) => Float32Array): Pcm => ({ rate: p.rate, ch: p.ch.map(f) });
export const gain = (p: Pcm, g: number) => map(p, c => c.map(v => v * g));
export const reverse = (p: Pcm) => map(p, c => Float32Array.from(c).reverse());
export const trim = (p: Pcm, from: number, to: number) => { const a = Math.max(0, Math.round(from * p.rate)), b = Math.min(p.ch[0].length, Math.round(to * p.rate)); if (b <= a) throw new ToolError('End time must be after start time (and inside the clip).'); return map(p, c => c.slice(a, b)); };
export const toMono = (p: Pcm): Pcm => { const n = p.ch[0].length, m = new Float32Array(n); for (const c of p.ch) for (let i = 0; i < n; i++) m[i] += c[i] / p.ch.length; return { rate: p.rate, ch: [m] }; };
export function normalize(p: Pcm, targetDb: number): Pcm { const pk = peak(p); if (pk === 0) throw new ToolError('The clip is silent — nothing to normalise.'); return gain(p, Math.pow(10, targetDb / 20) / pk); }
export function fade(p: Pcm, inS: number, outS: number, curve: 'linear' | 'exp' = 'linear'): Pcm {
  const sh = (t: number) => (curve === 'exp' ? t * t : t);
  return map(p, c => { const o = Float32Array.from(c), n = o.length, a = Math.min(n, Math.round(inS * p.rate)), b = Math.min(n, Math.round(outS * p.rate)); for (let i = 0; i < a; i++) o[i] *= sh(i / a); for (let i = 0; i < b; i++) o[n - 1 - i] *= sh(i / b); return o; });
}
/** Linear-interpolating resample to `factor` × length (changes speed AND pitch). */
export function resampleByFactor(p: Pcm, factor: number): Pcm {
  if (!(factor > 0.05 && factor < 20)) throw new ToolError('Factor must be between 0.05 and 20.');
  return map(p, c => { const n = Math.max(1, Math.round(c.length / factor)), o = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * factor, k = Math.floor(x), f = x - k; o[i] = c[k] * (1 - f) + (c[k + 1] ?? c[k]) * f; } return o; });
}
/** Overlap-add time-stretch (WSOLA-lite): change tempo without changing pitch. */
export function timeStretch(p: Pcm, rate: number): Pcm {
  if (!(rate > 0.25 && rate < 4)) throw new ToolError('Tempo must be between 0.25× and 4×.');
  const win = Math.round(p.rate * 0.04), hopOut = Math.round(win / 2), hopIn = Math.round(hopOut * rate), search = Math.round(win / 4);
  return map(p, c => {
    const outLen = Math.round(c.length / rate), out = new Float32Array(outLen + win), norm = new Float32Array(outLen + win), w = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win));
    let inPos = 0, prevTail = 0;
    for (let o = 0; o < outLen; o += hopOut) {
      let best = inPos; if (o > 0) { let bestScore = -Infinity; for (let d = -search; d <= search; d += 2) { const s = inPos + d; if (s < 0 || s + win > c.length) continue; let sc = 0; for (let i = 0; i < hopOut; i += 4) sc += c[s + i] * (c[prevTail + i] ?? 0); if (sc > bestScore) { bestScore = sc; best = s; } } }
      for (let i = 0; i < win && best + i < c.length; i++) { out[o + i] += c[best + i] * w[i]; norm[o + i] += w[i]; }
      prevTail = best + hopOut; inPos += hopIn; if (inPos >= c.length) break;
    }
    for (let i = 0; i < out.length; i++) if (norm[i] > 1e-3) out[i] /= norm[i];
    return out.slice(0, outLen);
  });
}
export const changePitch = (p: Pcm, semitones: number): Pcm => { const f = Math.pow(2, semitones / 12); return resampleByFactor(timeStretch(p, 1 / f), f); };
export function join(parts: Pcm[], gapS = 0): Pcm {
  const rate = parts[0].rate, nch = Math.max(...parts.map(p => p.ch.length)); if (parts.some(p => p.rate !== rate)) parts = parts.map(p => (p.rate === rate ? p : resampleByFactor({ ...p }, p.rate / rate)));
  const gap = Math.round(gapS * rate), len = parts.reduce((a, p) => a + p.ch[0].length, 0) + gap * (parts.length - 1), ch = Array.from({ length: nch }, () => new Float32Array(len)); let o = 0;
  for (const p of parts) { for (let k = 0; k < nch; k++) ch[k].set(p.ch[Math.min(k, p.ch.length - 1)], o); o += p.ch[0].length + gap; } return { rate, ch };
}
export function removeSilence(p: Pcm, thresholdDb: number, minS: number, keepS = 0.05): { pcm: Pcm; removed: number } {
  const th = Math.pow(10, thresholdDb / 20), n = p.ch[0].length, min = Math.round(minS * p.rate), keep = Math.round(keepS * p.rate), loud = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let m = 0; for (const c of p.ch) m = Math.max(m, Math.abs(c[i])); loud[i] = m > th ? 1 : 0; }
  const keepMask = new Uint8Array(n); let i = 0;
  while (i < n) { if (loud[i]) { keepMask[i] = 1; i++; continue; } let j = i; while (j < n && !loud[j]) j++; if (j - i < min) keepMask.fill(1, i, j); else { keepMask.fill(1, i, Math.min(j, i + keep)); keepMask.fill(1, Math.max(i, j - keep), j); } i = j; }
  const idx: number[] = []; for (let k = 0; k < n; k++) if (keepMask[k]) idx.push(k);
  return { pcm: map(p, c => Float32Array.from(idx, k => c[k])), removed: n - idx.length };
}
export function peaks(p: Pcm, buckets: number): number[] { const c = p.ch[0], step = Math.max(1, Math.floor(c.length / buckets)); return Array.from({ length: Math.min(buckets, Math.ceil(c.length / step)) }, (_, b) => { let m = 0; for (let i = b * step; i < Math.min(c.length, (b + 1) * step); i++) m = Math.max(m, Math.abs(c[i])); return m; }); }
export function waveformSvg(p: Pcm, w = 900, h = 160, color = '#7c9cff'): string {
  const pk = peaks(p, w), mid = h / 2, d = pk.map((v, i) => `M${i} ${(mid - v * mid).toFixed(1)}V${(mid + v * mid).toFixed(1)}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pk.length} ${h}" width="100%" height="${h}" preserveAspectRatio="none"><path d="${d}" stroke="${color}" stroke-width="1" fill="none"/><path d="M0 ${mid}H${pk.length}" stroke="rgba(128,128,128,.35)"/></svg>`;
}
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
export function spectrogramSvg(p: Pcm, size = 512, hop = 256, cols = 600): string {
  const c = p.ch[0], bins = size / 2, step = Math.max(hop, Math.floor((c.length - size) / cols)), frames: number[][] = []; const win = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  for (let s = 0; s + size <= c.length && frames.length < cols; s += step) { const re = Float64Array.from({ length: size }, (_, i) => c[s + i] * win[i]), im = new Float64Array(size); fft(re, im); frames.push(Array.from({ length: bins }, (_, k) => Math.log10(1e-6 + Math.hypot(re[k], im[k])))); }
  if (!frames.length) throw new ToolError('Clip is too short for a spectrogram.'); const all = frames.flat(), lo = Math.min(...all), hi = Math.max(...all), shown = Math.floor(bins * Math.min(1, 12000 / (p.rate / 2)));
  const rects = frames.map((f, x) => f.slice(0, shown).map((v, k) => { const t = (v - lo) / (hi - lo || 1); return t < 0.18 ? '' : `<rect x="${x}" y="${shown - k - 1}" width="1.05" height="1.05" fill="hsl(${260 - t * 260},90%,${15 + t * 50}%)"/>`; }).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frames.length} ${shown}" width="100%" preserveAspectRatio="none" style="background:#05060a;height:260px">${rects}</svg>`;
}

// ── Generators ───────────────────────────────────────────────────────────
export function tone(o: { type: 'sine' | 'square' | 'sawtooth' | 'triangle'; freq: number; secs: number; rate?: number; amp?: number; fadeMs?: number }): Pcm {
  const rate = o.rate ?? 44100, n = Math.round(o.secs * rate), x = new Float32Array(n), amp = o.amp ?? 0.5, f = Math.round(((o.fadeMs ?? 8) / 1000) * rate);
  for (let i = 0; i < n; i++) { const ph = (i * o.freq) / rate % 1; let v = o.type === 'sine' ? Math.sin(2 * Math.PI * ph) : o.type === 'square' ? (ph < 0.5 ? 1 : -1) : o.type === 'sawtooth' ? 2 * ph - 1 : 1 - 4 * Math.abs(ph - 0.5); const e = Math.min(1, i / f, (n - 1 - i) / f); x[i] = v * amp * e; }
  return { rate, ch: [x] };
}
export function noise(kind: 'white' | 'pink' | 'brown', secs: number, rate = 44100, amp = 0.4, seed = 1): Pcm {
  const n = Math.round(secs * rate), x = new Float32Array(n); let a = seed >>> 0; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 * 2 - 1; };
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n; i++) { const w = r(); if (kind === 'white') x[i] = w * amp; else if (kind === 'pink') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; x[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11 * amp; b6 = w * 0.115926; } else { last = (last + 0.02 * w) / 1.02; x[i] = last * 3.5 * amp; } }
  return { rate, ch: [x] };
}
export function binaural(base: number, beat: number, secs: number, rate = 44100): Pcm { return { rate, ch: [tone({ type: 'sine', freq: base, secs, rate, amp: 0.4, fadeMs: 500 }).ch[0], tone({ type: 'sine', freq: base + beat, secs, rate, amp: 0.4, fadeMs: 500 }).ch[0]] }; }
export function sweep(f0: number, f1: number, secs: number, rate = 44100, log = true): Pcm { const n = Math.round(secs * rate), x = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / n, f = log ? f0 * Math.pow(f1 / f0, t) : f0 + (f1 - f0) * t; ph += (2 * Math.PI * f) / rate; x[i] = Math.sin(ph) * 0.5 * Math.min(1, i / 400, (n - 1 - i) / 400); } return { rate, ch: [x] }; }
const DTMF_ROWS = [697, 770, 852, 941], DTMF_COLS = [1209, 1336, 1477, 1633], DTMF_KEYS = ['123A', '456B', '789C', '*0#D'];
export function dtmf(seq: string, toneMs = 120, gapMs = 60, rate = 44100): Pcm {
  const parts: Float32Array[] = []; const bad = [...seq.toUpperCase().replace(/\s/g, '')].find(k => !DTMF_KEYS.join('').includes(k)); if (bad) throw new ToolError(`"${bad}" is not a DTMF key. Use 0–9, * # A–D.`);
  for (const k of seq.toUpperCase().replace(/\s/g, '')) { const r = DTMF_KEYS.findIndex(row => row.includes(k)), c = DTMF_KEYS[r].indexOf(k), n = Math.round((toneMs / 1000) * rate), t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = (Math.sin((2 * Math.PI * DTMF_ROWS[r] * i) / rate) + Math.sin((2 * Math.PI * DTMF_COLS[c] * i) / rate)) * 0.25 * Math.min(1, i / 100, (n - 1 - i) / 100); parts.push(t, new Float32Array(Math.round((gapMs / 1000) * rate))); }
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return { rate, ch: [out] };
}

/** Decode any browser-supported audio file to PCM (WAV is decoded natively here). */
export async function decodeAudio(blob: Blob): Promise<Pcm> {
  const bytes = typeof blob.arrayBuffer === 'function' ? new Uint8Array(await blob.arrayBuffer()) : await new Promise<Uint8Array>((res, rej) => { const r = new FileReader(); r.onload = () => res(new Uint8Array(r.result as ArrayBuffer)); r.onerror = () => rej(r.error); r.readAsArrayBuffer(blob); });
  if (bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WAVE') return decodeWav(bytes);
  const Ctx = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new ToolError('This browser cannot decode that audio format. Try a WAV file.');
  const ctx = new Ctx(); try { const ab = await ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer); return { rate: ab.sampleRate, ch: Array.from({ length: ab.numberOfChannels }, (_, i) => ab.getChannelData(i).slice()) }; } catch { throw new ToolError('Could not decode that audio file — it may be damaged or an unsupported format.'); } finally { void ctx.close(); }
}
