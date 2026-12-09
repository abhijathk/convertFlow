<script lang="ts">
  import { onDestroy } from 'svelte';
  let phase = $state<'idle' | 'rec' | 'paused'>('idle'), secs = $state(0), url = $state(''), err = $state(''), mime = $state(''), size = $state(0), level = $state(0);
  let rec: MediaRecorder | undefined, stream: MediaStream | undefined, chunks: Blob[] = [], iv: ReturnType<typeof setInterval> | undefined, ctx: AudioContext | undefined, raf = 0;
  const ext = () => (mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm');
  async function start() {
    err = ''; if (url) { URL.revokeObjectURL(url); url = ''; }
    if (!navigator.mediaDevices?.getUserMedia) { err = 'This browser cannot record audio (needs HTTPS and microphone support).'; return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { err = (e as DOMException).name === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in the address bar and try again.' : 'No microphone found.'; return; }
    chunks = []; rec = new MediaRecorder(stream); mime = rec.mimeType; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => { const b = new Blob(chunks, { type: mime }); size = b.size; url = URL.createObjectURL(b); stream?.getTracks().forEach(t => t.stop()); cancelAnimationFrame(raf); void ctx?.close(); level = 0; };
    ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an); const buf = new Uint8Array(an.fftSize);
    const loop = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); level = m / 128; raf = requestAnimationFrame(loop); }; loop();
    rec.start(250); secs = 0; phase = 'rec'; iv = setInterval(() => { if (phase === 'rec') secs++; }, 1000);
  }
  function pause() { if (phase === 'rec') { rec?.pause(); phase = 'paused'; } else { rec?.resume(); phase = 'rec'; } }
  function stop() { rec?.stop(); clearInterval(iv); phase = 'idle'; }
  onDestroy(() => { clearInterval(iv); cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); if (url) URL.revokeObjectURL(url); });
  const t = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
</script>
<div class="r">
  <div class="meter" aria-hidden="true"><div style="width:{Math.min(100, level * 140)}%"></div></div>
  <div class="time" role="timer">{t(secs)}</div>
  <div class="row">
    {#if phase === 'idle'}<button class="primary" onclick={start}>{url ? 'Record again' : 'Start recording'}</button>{:else}<button onclick={pause}>{phase === 'rec' ? 'Pause' : 'Resume'}</button><button class="primary" onclick={stop}>Stop</button>{/if}
  </div>
  {#if err}<div class="error" role="alert">{err}</div>{/if}
  {#if url}<audio controls src={url} style="width:100%;max-width:460px"></audio><div class="row"><a class="dl" href={url} download="recording.{ext()}">Download .{ext()} ({(size / 1024).toFixed(0)} KB)</a></div>{/if}
  <p class="note">Recorded in your browser's native format. To get WAV, open the file in Audio Converter.</p>
</div>
<style>
  .r { display: flex; flex-direction: column; gap: 12px; align-items: flex-start; } .time { font: 600 44px/1 var(--font-family-mono, ui-monospace, monospace); font-variant-numeric: tabular-nums; color: var(--ink); } .meter { width: 100%; max-width: 460px; height: 8px; background: var(--border); border-radius: 4px; overflow: hidden; } .meter div { height: 100%; background: var(--accent); transition: width .08s; }
  .row { display: flex; gap: 8px; } button, .dl { background: none; border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 8px 18px; cursor: pointer; text-decoration: none; } button:hover, .dl:hover { border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: 4px; padding: 8px 12px; font-size: 13px; } .note { margin: 0; color: var(--muted); font-size: 12px; }
</style>
