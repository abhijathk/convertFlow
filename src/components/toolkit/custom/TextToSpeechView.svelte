<script lang="ts">
  import { onDestroy } from 'svelte';
  // Read aloud with the browser's own voices (instant, many languages), or save an audio file with the
  // Kokoro-82M voice model running on this device (English, downloads ~90 MB once).
  const KOKORO = ['af_heart', 'af_bella', 'af_nicole', 'af_sarah', 'af_sky', 'af_nova', 'af_river', 'am_michael', 'am_adam', 'am_eric', 'am_liam', 'am_onyx', 'bf_emma', 'bf_isabella', 'bf_alice', 'bf_lily', 'bm_george', 'bm_lewis', 'bm_daniel', 'bm_fable'];
  const kName = (v: string) => `${v.slice(3)[0].toUpperCase()}${v.slice(4)} — ${v[0] === 'a' ? 'US' : 'UK'} ${v[1] === 'f' ? 'female' : 'male'}`;
  let text = $state('Hello! This text is being read aloud right inside your browser. Nothing is uploaded, and you can save the speech as an audio file.');
  let voices = $state<SpeechSynthesisVoice[]>([]), voiceURI = $state(''), rate = $state(1), pitch = $state(1), speaking = $state(false), paused = $state(false), at = $state(-1);
  let kVoice = $state('af_heart'), kSpeed = $state(1), status = $state(''), busy = $state(false), audioUrl = $state(''), progress = $state(0);
  const ok = typeof window !== 'undefined' && 'speechSynthesis' in window;
  function loadVoices() { if (!ok) return; voices = speechSynthesis.getVoices().sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name)); if (!voiceURI && voices.length) voiceURI = (voices.find(v => v.default && v.lang.startsWith(navigator.language.slice(0, 2))) ?? voices.find(v => v.lang.startsWith('en')) ?? voices[0]).voiceURI; }
  if (ok) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  function speak() {
    if (!ok || !text.trim()) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); const v = voices.find(x => x.voiceURI === voiceURI); if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = rate; u.pitch = pitch; u.onboundary = e => { at = e.charIndex; }; u.onend = () => { speaking = false; paused = false; at = -1; }; u.onerror = () => { speaking = false; at = -1; };
    speaking = true; paused = false; speechSynthesis.speak(u);
  }
  function pause() { if (!ok) return; if (paused) { speechSynthesis.resume(); paused = false; } else { speechSynthesis.pause(); paused = true; } }
  function stop() { if (ok) speechSynthesis.cancel(); speaking = false; paused = false; at = -1; }
  const word = $derived.by(() => { if (at < 0) return null; const m = text.slice(at).match(/^\S+/); return m ? [at, at + m[0].length] as [number, number] : null; });
  function wav(samples: Float32Array, rateHz: number): Blob { const n = samples.length, b = new ArrayBuffer(44 + n * 2), d = new DataView(b), w = (o: number, s: string) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rateHz, true); d.setUint32(28, rateHz * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true); return new Blob([b], { type: 'audio/wav' }); }
  async function makeFile() {
    if (!text.trim() || busy) return; busy = true; status = 'Loading the voice model (about 90 MB the first time)…'; progress = 0;
    const { progressListeners } = await import('../../../lib/toolkit/progress'); const onP = (p: number, label: string) => { status = `${label}…`; progress = Math.round(p * 100); }; progressListeners.add(onP);
    try {
      const { ai } = await import('../../../lib/toolkit/ai-client');
      const r = await ai<{ audio: Float32Array; sampling_rate: number }>({ task: 'tts', model: 'onnx-community/Kokoro-82M-v1.0-ONNX', text, opts: { voice: kVoice, speed: kSpeed } });
      if (audioUrl) URL.revokeObjectURL(audioUrl); audioUrl = URL.createObjectURL(wav(r.audio, r.sampling_rate)); status = `Ready — ${(r.audio.length / r.sampling_rate).toFixed(1)} s of audio.`;
    } catch (e) { status = `Could not create the audio: ${(e as Error).message}`; } finally { busy = false; progressListeners.delete(onP); }
  }
  onDestroy(() => { stop(); if (audioUrl) URL.revokeObjectURL(audioUrl); });
</script>

<div class="tts">
  <div class="read" aria-hidden="true">{#if word}{text.slice(0, word[0])}<mark>{text.slice(word[0], word[1])}</mark>{text.slice(word[1])}{:else}{text}{/if}</div>
  <textarea bind:value={text} rows="7" aria-label="Text to read aloud" maxlength="20000"></textarea>
  <p class="count">{text.length.toLocaleString()} characters · about {Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 150))} min</p>
  <section>
    <h3>Read aloud (browser voices)</h3>
    {#if !ok}<p class="hint">This browser does not support speech synthesis.</p>{:else}
    <div class="row">
      <label>Voice <select bind:value={voiceURI}>{#each voices as v (v.voiceURI)}<option value={v.voiceURI}>{v.name} ({v.lang}){v.localService ? '' : ' · online'}</option>{/each}</select></label>
      <label>Speed <input type="range" min="0.5" max="2" step="0.1" bind:value={rate} /> <b>{rate.toFixed(1)}×</b></label>
      <label>Pitch <input type="range" min="0.5" max="2" step="0.1" bind:value={pitch} /> <b>{pitch.toFixed(1)}</b></label>
    </div>
    <div class="row"><button class="primary" onclick={speak}>{speaking ? 'Restart' : 'Play'}</button><button onclick={pause} disabled={!speaking}>{paused ? 'Resume' : 'Pause'}</button><button onclick={stop} disabled={!speaking}>Stop</button></div>
    <p class="hint">Voices come from your operating system and browser, so the list differs between devices. Voices marked “online” are provided by the browser vendor’s servers.</p>{/if}
  </section>
  <section>
    <h3>Save as an audio file (AI voice, English)</h3>
    <div class="row">
      <label>Voice <select bind:value={kVoice}>{#each KOKORO as v (v)}<option value={v}>{kName(v)}</option>{/each}</select></label>
      <label>Speed <input type="range" min="0.6" max="1.6" step="0.1" bind:value={kSpeed} /> <b>{kSpeed.toFixed(1)}×</b></label>
      <button class="primary" onclick={makeFile} disabled={busy}>{busy ? 'Working…' : 'Create audio file'}</button>
    </div>
    {#if status}<p class="status">{status}{#if busy && progress} ({progress}%){/if}</p>{/if}
    {#if audioUrl}<audio controls src={audioUrl}></audio><a class="dl" href={audioUrl} download="speech.wav">Download speech.wav</a>{/if}
    <p class="hint">Uses the open Kokoro-82M model (Apache 2.0) on your device — the text never leaves your computer.</p>
  </section>
</div>

<style>
  .tts { display: flex; flex-direction: column; gap: 12px; }
  .read { white-space: pre-wrap; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); max-height: 9em; overflow: auto; color: var(--ink-dim); font-size: 15px; line-height: 1.6; }
  mark { background: color-mix(in srgb, var(--accent) 35%, transparent); color: var(--ink); border-radius: 2px; }
  textarea { width: 100%; box-sizing: border-box; background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 10px 12px; font: 14px/1.5 inherit; resize: vertical; }
  .count, .hint, .status { margin: 0; font-size: 12px; color: var(--muted); } .status { color: var(--ink); }
  section { border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
  h3 { margin: 0; font-size: 13px; font-weight: 600; color: var(--ink); }
  .row { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; font-size: 13px; color: var(--ink-dim); }
  .row label { display: flex; align-items: center; gap: 6px; } .row select { max-width: 280px; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 4px 6px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 6px 16px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .45; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  audio { width: 100%; } .dl { font-size: 13px; color: var(--accent); }
</style>
