<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { ToolDef } from '../../../lib/toolkit/types';
  let { def }: { def: ToolDef } = $props();
  void def;
  type Kind = 'audio' | 'webcam' | 'screen' | 'photo';
  const KINDS: [Kind, string][] = [['audio', 'Voice'], ['webcam', 'Webcam video'], ['screen', 'Screen'], ['photo', 'Photo']];
  let kind = $state<Kind>('audio'), phase = $state<'idle' | 'live' | 'rec' | 'paused'>('idle'), secs = $state(0), err = $state(''), level = $state(0);
  let url = $state(''), isVideo = $state(false), mime = $state(''), size = $state(0), photoUrl = $state(''), photoFmt = $state<'png' | 'jpeg'>('png'), mirror = $state(true), withMic = $state(true), withSystem = $state(true), quality = $state<'low' | 'med' | 'high'>('med');
  let videoEl = $state<HTMLVideoElement>(), rec: MediaRecorder | undefined, stream: MediaStream | undefined, extra: MediaStream[] = [], chunks: Blob[] = [], iv: ReturnType<typeof setInterval> | undefined, ctx: AudioContext | undefined, raf = 0;
  const ext = () => (mime.includes('mp4') ? (isVideo ? 'mp4' : 'm4a') : mime.includes('ogg') ? 'ogg' : 'webm');
  const t = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const BITS = { low: 800_000, med: 2_500_000, high: 6_000_000 };
  const pickMime = (video: boolean) => ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].filter(m => (video ? m.startsWith('video') : m.startsWith('audio'))).find(m => MediaRecorder.isTypeSupported(m)) ?? '';
  function clear() { if (url) URL.revokeObjectURL(url); url = ''; if (photoUrl) URL.revokeObjectURL(photoUrl); photoUrl = ''; size = 0; }
  function release() { stream?.getTracks().forEach(t => t.stop()); extra.forEach(s => s.getTracks().forEach(t => t.stop())); stream = undefined; extra = []; cancelAnimationFrame(raf); void ctx?.close().catch(() => {}); ctx = undefined; level = 0; if (videoEl) videoEl.srcObject = null; }
  function fail(e: unknown) {
    const n = (e as DOMException)?.name; release(); phase = 'idle';
    err = n === 'NotAllowedError' ? (kind === 'screen' ? 'Screen sharing was cancelled or blocked. Click Start and choose a screen or window.' : 'Permission was denied. Allow access in the address bar, then try again.') : n === 'NotFoundError' || n === 'OverconstrainedError' ? `No ${kind === 'audio' ? 'microphone' : 'camera'} was found.` : n === 'NotReadableError' ? 'The device is in use by another app.' : ((e as Error)?.message || 'Could not start.');
  }
  async function open(): Promise<boolean> {
    err = ''; clear();
    if (!navigator.mediaDevices || !('MediaRecorder' in window)) { err = 'This browser cannot record (it needs HTTPS and the MediaRecorder API).'; return false; }
    try {
      if (kind === 'audio') stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      else if (kind === 'webcam' || kind === 'photo') stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: kind === 'webcam' && withMic });
      else {
        if (!navigator.mediaDevices.getDisplayMedia) { err = 'Screen recording is not available in this browser (try desktop Chrome, Edge or Firefox).'; return false; }
        const disp = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: withSystem });
        const tracks = [...disp.getVideoTracks()]; let audioTracks = disp.getAudioTracks();
        if (withMic) { try { const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } }); extra.push(mic); const c = new AudioContext(), dest = c.createMediaStreamDestination(); ctx = c; c.createMediaStreamSource(mic).connect(dest); if (audioTracks.length) c.createMediaStreamSource(new MediaStream(audioTracks)).connect(dest); audioTracks = dest.stream.getAudioTracks(); } catch { /* record without the microphone */ } }
        stream = new MediaStream([...tracks, ...audioTracks]); extra.push(disp);
        disp.getVideoTracks()[0].addEventListener('ended', () => { if (phase === 'rec' || phase === 'paused') stop(); else { release(); phase = 'idle'; } });
      }
    } catch (e) { fail(e); return false; }
    if (kind !== 'audio' && videoEl) { videoEl.srcObject = stream!; videoEl.muted = true; await videoEl.play().catch(() => {}); }
    if (stream!.getAudioTracks().length && kind !== 'photo') { try { ctx ??= new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(new MediaStream(stream!.getAudioTracks())).connect(an); const buf = new Uint8Array(an.fftSize); const loop = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); level = m / 128; raf = requestAnimationFrame(loop); }; loop(); } catch { /* meter is optional */ } }
    phase = 'live'; return true;
  }
  async function start() {
    if (phase === 'idle' && !(await open())) return;
    if (kind === 'photo') return;
    const video = kind !== 'audio'; mime = pickMime(video); chunks = []; isVideo = video;
    try { rec = new MediaRecorder(stream!, { ...(mime ? { mimeType: mime } : {}), ...(video ? { videoBitsPerSecond: BITS[quality] } : {}) }); } catch (e) { fail(e); return; }
    mime = rec.mimeType || mime; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => { const b = new Blob(chunks, { type: mime }); size = b.size; url = URL.createObjectURL(b); release(); phase = 'idle'; };
    rec.start(250); secs = 0; phase = 'rec'; clearInterval(iv); iv = setInterval(() => { if (phase === 'rec') secs++; }, 1000);
  }
  function pause() { if (phase === 'rec') { rec?.pause(); phase = 'paused'; } else if (phase === 'paused') { rec?.resume(); phase = 'rec'; } }
  function stop() { clearInterval(iv); if (rec && rec.state !== 'inactive') rec.stop(); else { release(); phase = 'idle'; } }
  function cancel() { clearInterval(iv); if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } release(); phase = 'idle'; chunks = []; }
  async function snap() {
    if (!videoEl || !videoEl.videoWidth) { err = 'The camera is still starting — try again in a moment.'; return; }
    const c = document.createElement('canvas'); c.width = videoEl.videoWidth; c.height = videoEl.videoHeight; const x = c.getContext('2d')!; if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(videoEl, 0, 0);
    const b: Blob = await new Promise(r => c.toBlob(b => r(b!), `image/${photoFmt}`, 0.92)); if (photoUrl) URL.revokeObjectURL(photoUrl); photoUrl = URL.createObjectURL(b); size = b.size;
  }
  function pickKind(k: Kind) { if (phase === 'rec' || phase === 'paused') return; release(); phase = 'idle'; kind = k; err = ''; clear(); }
  onDestroy(() => { clearInterval(iv); release(); clear(); });
</script>

<div class="r">
  <div class="tabs" role="tablist" aria-label="What to record">{#each KINDS as [k, l]}<button role="tab" aria-selected={kind === k} class:on={kind === k} disabled={phase === 'rec' || phase === 'paused'} onclick={() => pickKind(k)}>{l}</button>{/each}</div>

  <div class="opts">
    {#if kind === 'webcam'}<label class="chk"><input type="checkbox" bind:checked={withMic} disabled={phase !== 'idle'} /> Record the microphone</label>{/if}
    {#if kind === 'screen'}<label class="chk"><input type="checkbox" bind:checked={withSystem} disabled={phase !== 'idle'} /> Tab / system audio (if offered)</label><label class="chk"><input type="checkbox" bind:checked={withMic} disabled={phase !== 'idle'} /> Microphone</label>{/if}
    {#if kind === 'webcam' || kind === 'screen'}<label class="fld">Quality<select bind:value={quality} disabled={phase !== 'idle'}><option value="low">Small file</option><option value="med">Balanced</option><option value="high">High</option></select></label>{/if}
    {#if kind === 'photo'}<label class="chk"><input type="checkbox" bind:checked={mirror} /> Mirror like a selfie</label><label class="fld">Format<select bind:value={photoFmt}><option value="png">PNG</option><option value="jpeg">JPEG</option></select></label>{/if}
  </div>

  {#if kind !== 'audio'}
    <div class="view" class:off={phase === 'idle'}><!-- svelte-ignore a11y_media_has_caption --><video bind:this={videoEl} playsinline muted class:mirror={mirror && kind !== 'screen' && (kind === 'photo' || kind === 'webcam')}></video>{#if phase === 'idle'}<span>The preview appears here</span>{/if}</div>
  {/if}
  {#if kind !== 'photo'}
    <div class="meter" aria-hidden="true"><div style="width:{Math.min(100, level * 140)}%"></div></div>
    <div class="time" role="timer" aria-live="off">{t(secs)}</div>
  {/if}

  <div class="row">
    {#if kind === 'photo'}
      {#if phase === 'idle'}<button class="primary" onclick={start}>Start camera</button>{:else}<button class="primary" onclick={snap}>Take photo</button><button onclick={() => { release(); phase = 'idle'; }}>Stop camera</button>{/if}
    {:else if phase === 'idle' || phase === 'live'}<button class="primary" onclick={start}>{url ? 'Record again' : 'Start recording'}</button>
    {:else}<button onclick={pause}>{phase === 'rec' ? 'Pause' : 'Resume'}</button><button class="primary" onclick={stop}>Stop &amp; save</button><button onclick={cancel}>Discard</button>{/if}
  </div>
  {#if phase === 'rec'}<p class="rec" role="status"><i></i> Recording…</p>{/if}
  {#if err}<div class="error" role="alert">{err}</div>{/if}

  {#if url}
    {#if isVideo}<video controls src={url} class="out"></video>{:else}<audio controls src={url} style="width:100%;max-width:460px"></audio>{/if}
    <div class="row"><a class="dl" href={url} download="{kind === 'audio' ? 'recording' : kind === 'screen' ? 'screen-recording' : 'webcam'}.{ext()}">Download .{ext()} ({(size / 1048576).toFixed(size > 1048576 ? 1 : 2)} MB)</a></div>
    <p class="note">Saved in your browser's native format. Use Video Tools or Audio Editor to convert it to MP4, MP3 or WAV.</p>
  {/if}
  {#if photoUrl}<img src={photoUrl} alt="Your photo" class="out" /><div class="row"><a class="dl" href={photoUrl} download="photo.{photoFmt === 'jpeg' ? 'jpg' : 'png'}">Download photo ({Math.round(size / 1024)} KB)</a></div>{/if}
  <p class="note">Everything stays on this device — nothing is uploaded.</p>
</div>

<style>
  .r { display: flex; flex-direction: column; gap: 12px; align-items: flex-start; min-width: 0; max-width: 100%; }
  .tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--border); width: 100%; overflow-x: auto; } .tabs button { border: 0; border-bottom: 2px solid transparent; border-radius: 0; padding: 8px 14px; color: var(--ink-dim); white-space: nowrap; } .tabs button.on { color: var(--ink); border-bottom-color: var(--accent); font-weight: 600; }
  .opts { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; } .fld, .chk { display: flex; font-size: 12px; color: var(--muted); } .fld { flex-direction: column; gap: 4px; } .chk { align-items: center; gap: 6px; color: var(--ink-dim); font-size: 13px; cursor: pointer; }
  select { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; }
  .view { position: relative; width: 100%; max-width: 640px; aspect-ratio: 16 / 9; background: #0b0b0f; border-radius: var(--r-m, 6px); overflow: hidden; display: grid; place-items: center; } .view video { width: 100%; height: 100%; object-fit: contain; } .view video.mirror { transform: scaleX(-1); } .view.off video { display: none; } .view span { color: #94a3b8; font-size: 13px; }
  .out { max-width: 100%; max-height: 360px; border-radius: var(--r-m, 6px); background: #000; }
  .meter { width: 100%; max-width: 320px; height: 6px; background: var(--border); border-radius: var(--r-s, 3px); overflow: hidden; } .meter div { height: 100%; background: var(--ok); transition: width 60ms linear; }
  .time { font: 600 40px/1 var(--font-family-mono, ui-monospace, monospace); font-variant-numeric: tabular-nums; color: var(--ink); }
  .row { display: flex; gap: 8px; flex-wrap: wrap; } button, .dl { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 8px 18px; cursor: pointer; text-decoration: none; min-height: 34px; } button:hover:not(:disabled), .dl:hover { border-color: var(--accent); } button:disabled { opacity: .5; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .rec { margin: 0; color: var(--err); font-size: 13px; display: flex; align-items: center; gap: 6px; } .rec i { width: 9px; height: 9px; border-radius: 50%; background: var(--err); animation: pulse 1.2s infinite; } @keyframes pulse { 50% { opacity: .25; } }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 12px; font-size: 13px; } .note { color: var(--muted); font-size: 12px; margin: 0; }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
</style>
