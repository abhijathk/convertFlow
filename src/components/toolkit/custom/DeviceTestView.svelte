<script lang="ts">
  import { onDestroy } from 'svelte';
  // Hardware checks that run in the browser: camera, microphone, speakers, screen (dead pixels, refresh rate),
  // mouse (buttons, wheel, polling rate, clicks per second), gamepads and reaction time.
  const TABS = [['cam', 'Webcam'], ['mic', 'Microphone'], ['spk', 'Speakers'], ['screen', 'Screen'], ['mouse', 'Mouse & CPS'], ['pad', 'Gamepad'], ['react', 'Reaction time']] as const;
  type Tab = (typeof TABS)[number][0];
  let tab = $state<Tab>('cam');
  let stopFns: (() => void)[] = [];
  const stopAll = () => { stopFns.forEach(f => f()); stopFns = []; };
  function go(t: Tab) { stopAll(); camOn = false; micOn = false; tab = t; if (t === 'pad') startPad(); if (t === 'screen') measureHz(); }

  // ── Webcam ──
  let video = $state<HTMLVideoElement>(), cams = $state<MediaDeviceInfo[]>([]), camId = $state(''), camOn = $state(false), camInfo = $state(''), mirror = $state(true), camErr = $state('');
  async function startCam() {
    camErr = ''; stopAll();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: camId ? { deviceId: { exact: camId }, width: { ideal: 3840 }, height: { ideal: 2160 } } : { width: { ideal: 3840 }, height: { ideal: 2160 } } });
      stopFns.push(() => s.getTracks().forEach(t => t.stop())); video!.srcObject = s; await video!.play(); camOn = true;
      cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const st = s.getVideoTracks()[0].getSettings(); camId = st.deviceId ?? camId;
      camInfo = `${st.width} × ${st.height} at ${st.frameRate ? Math.round(st.frameRate) : '?'} fps · ${s.getVideoTracks()[0].label || 'camera'}`;
    } catch (e) { camErr = permMsg(e, 'camera'); }
  }
  function snap() { if (!video) return; const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; const x = c.getContext('2d')!; if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(video, 0, 0); c.toBlob(b => b && dl(b, 'webcam-snapshot.png')); }

  // ── Microphone ──
  let mics = $state<MediaDeviceInfo[]>([]), micId = $state(''), micOn = $state(false), level = $state(0), peak = $state(0), micInfo = $state(''), micErr = $state(''), wave = $state<HTMLCanvasElement>(), recUrl = $state(''), recording = $state(false), echo = $state(true);
  let micStream: MediaStream | null = null;
  async function startMic() {
    micErr = ''; stopAll();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: micId ? { exact: micId } : undefined, echoCancellation: echo, noiseSuppression: echo, autoGainControl: echo } }); micStream = s;
      mics = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
      const ctx = new AudioContext(), src = ctx.createMediaStreamSource(s), an = ctx.createAnalyser(); an.fftSize = 2048; src.connect(an);
      const st = s.getAudioTracks()[0].getSettings(); micId = st.deviceId ?? micId;
      micInfo = `${s.getAudioTracks()[0].label || 'microphone'} · ${st.sampleRate ?? ctx.sampleRate} Hz · ${st.channelCount ?? 1} channel${(st.channelCount ?? 1) > 1 ? 's' : ''}`;
      const buf = new Float32Array(an.fftSize); let raf = 0; peak = 0; micOn = true;
      const draw = () => {
        an.getFloatTimeDomainData(buf); let sum = 0, pk = 0; for (const v of buf) { sum += v * v; pk = Math.max(pk, Math.abs(v)); }
        level = Math.min(1, Math.sqrt(sum / buf.length) * 4); peak = Math.max(peak * 0.995, pk);
        const c = wave, x = c?.getContext('2d'); if (c && x) { x.clearRect(0, 0, c.width, c.height); x.strokeStyle = getComputedStyle(c).color; x.lineWidth = 2; x.beginPath(); for (let i = 0; i < buf.length; i += 4) { const px = (i / buf.length) * c.width, py = (0.5 - buf[i] / 2) * c.height; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
        raf = requestAnimationFrame(draw);
      };
      draw(); stopFns.push(() => { cancelAnimationFrame(raf); s.getTracks().forEach(t => t.stop()); void ctx.close(); micStream = null; micOn = false; level = 0; });
    } catch (e) { micErr = permMsg(e, 'microphone'); }
  }
  function record5() {
    if (!micStream || recording) return; const r = new MediaRecorder(micStream), parts: Blob[] = []; recording = true;
    r.ondataavailable = e => parts.push(e.data); r.onstop = () => { if (recUrl) URL.revokeObjectURL(recUrl); recUrl = URL.createObjectURL(new Blob(parts, { type: r.mimeType })); recording = false; };
    r.start(); setTimeout(() => r.state !== 'inactive' && r.stop(), 5000);
  }

  // ── Speakers ──
  let freq = $state(440), vol = $state(0.3), playing = $state(''), sweepAt = $state(0);
  let actx: AudioContext | null = null, osc: OscillatorNode | null = null;
  function tone(pan: number, label: string, sweep = false) {
    stopTone(); actx ??= new AudioContext(); const o = actx.createOscillator(), g = actx.createGain(), p = actx.createStereoPanner(); p.pan.value = pan; g.gain.value = vol;
    o.frequency.value = sweep ? 20 : freq; o.connect(g).connect(p).connect(actx.destination); o.start(); osc = o; playing = label;
    if (sweep) { const t = actx.currentTime; o.frequency.setValueAtTime(20, t); o.frequency.exponentialRampToValueAtTime(20000, t + 15); const t0 = performance.now(); const iv = setInterval(() => { sweepAt = Math.round(20 * Math.pow(1000, Math.min(1, (performance.now() - t0) / 15000))); }, 100); setTimeout(() => { clearInterval(iv); if (osc === o) stopTone(); }, 15000); stopFns.push(() => clearInterval(iv)); }
    else setTimeout(() => { if (osc === o) stopTone(); }, 2500);
  }
  function stopTone() { try { osc?.stop(); } catch { /* already stopped */ } osc = null; playing = ''; sweepAt = 0; }

  // ── Screen ──
  const COLORS = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000', '#00ffff', '#ff00ff', '#ffff00', '#808080'];
  let full = $state(false), ci = $state(0), hz = $state(0), measuring = $state(false), fsEl = $state<HTMLDivElement>();
  const screenInfo = $derived.by(() => typeof window === 'undefined' ? [] : [['Screen', `${screen.width} × ${screen.height} CSS px`], ['Physical pixels (approx.)', `${Math.round(screen.width * devicePixelRatio)} × ${Math.round(screen.height * devicePixelRatio)}`], ['Pixel ratio', String(devicePixelRatio)], ['Colour depth', `${screen.colorDepth}-bit`], ['HDR', matchMedia('(dynamic-range: high)').matches ? 'Yes' : 'No'], ['Wide colour (P3)', matchMedia('(color-gamut: p3)').matches ? 'Yes' : 'No'], ['Touch points', String(navigator.maxTouchPoints)]]);
  function measureHz() {
    measuring = true; const t: number[] = []; let last = 0;
    const f = (now: number) => { if (last) t.push(now - last); last = now; if (t.length < 120) requestAnimationFrame(f); else { t.sort((a, b) => a - b); const med = t[t.length >> 1]; const raw = 1000 / med; hz = [24, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 170, 180, 200, 240, 360, 480].reduce((b, x) => (Math.abs(x - raw) < Math.abs(b - raw) ? x : b), 60); if (Math.abs(hz - raw) > 4) hz = Math.round(raw); measuring = false; } };
    requestAnimationFrame(f);
  }
  async function startPixels() { ci = 0; full = true; await Promise.resolve(); try { await fsEl?.requestFullscreen(); } catch { /* overlay still covers the page */ } }
  function exitPixels() { full = false; if (document.fullscreenElement) void document.exitFullscreen(); }
  function pixKey(e: KeyboardEvent) { if (!full) return; if (e.key === 'Escape') exitPixels(); else if (['ArrowRight', ' ', 'Enter'].includes(e.key)) ci = (ci + 1) % COLORS.length; else if (e.key === 'ArrowLeft') ci = (ci + COLORS.length - 1) % COLORS.length; }

  // ── Mouse ──
  const BTN = ['Left', 'Middle', 'Right', 'Back', 'Forward'];
  let down = $state<boolean[]>([false, false, false, false, false]), hits = $state<number[]>([0, 0, 0, 0, 0]), dbl = $state(0), wheelUp = $state(0), wheelDown = $state(0), pollHz = $state(0);
  let moves: number[] = [];
  function pmove(e: PointerEvent) { const n = (e.getCoalescedEvents?.().length || 1), now = performance.now(); for (let i = 0; i < n; i++) moves.push(now); moves = moves.filter(t => now - t < 500); pollHz = Math.round(moves.length * 2); }
  let cpsDur = $state(5), cpsClicks = $state(0), cpsLeft = $state(0), cpsResult = $state(''), cpsBest = $state(0), cpsTimer = 0;
  function cpsClick() {
    if (cpsLeft === 0 && cpsResult && cpsClicks) { cpsClicks = 0; cpsResult = ''; }
    if (!cpsLeft && !cpsResult) { cpsClicks = 0; cpsLeft = cpsDur; const t0 = performance.now(); cpsTimer = window.setInterval(() => { const left = cpsDur - (performance.now() - t0) / 1000; cpsLeft = Math.max(0, Math.ceil(left * 10) / 10); if (left <= 0) { clearInterval(cpsTimer); cpsLeft = 0; const cps = cpsClicks / cpsDur; cpsBest = Math.max(cpsBest, cps); cpsResult = `${cpsClicks} clicks in ${cpsDur} s = ${cps.toFixed(2)} clicks per second`; } }, 50); stopFns.push(() => clearInterval(cpsTimer)); }
    if (cpsLeft > 0) cpsClicks++;
  }

  // ── Gamepad ──
  let pads = $state<{ id: string; index: number; buttons: number[]; axes: number[]; mapping: string; rumble: boolean }[]>([]);
  function startPad() {
    let raf = 0;
    const poll = () => { pads = [...(navigator.getGamepads?.() ?? [])].filter((g): g is Gamepad => !!g).map(g => ({ id: g.id, index: g.index, mapping: g.mapping || 'non-standard', buttons: g.buttons.map(b => b.value), axes: [...g.axes], rumble: !!(g as Gamepad & { vibrationActuator?: unknown }).vibrationActuator })); raf = requestAnimationFrame(poll); };
    poll(); stopFns.push(() => cancelAnimationFrame(raf));
  }
  function rumble(i: number) { const g = navigator.getGamepads()[i] as (Gamepad & { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } }) | null; void g?.vibrationActuator?.playEffect('dual-rumble', { duration: 600, strongMagnitude: 1, weakMagnitude: 0.6 }); }
  const PADNAMES = ['A / Cross', 'B / Circle', 'X / Square', 'Y / Triangle', 'LB / L1', 'RB / R1', 'LT / L2', 'RT / R2', 'Back / Share', 'Start / Options', 'L-stick', 'R-stick', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];

  // ── Reaction time ──
  let rState = $state<'idle' | 'wait' | 'go' | 'early' | 'done'>('idle'), rTimes = $state<number[]>([]), rLast = $state(0), rT0 = 0, rTimer = 0;
  function react() {
    if (rState === 'wait') { clearTimeout(rTimer); rState = 'early'; return; }
    if (rState === 'go') { rLast = Math.round(performance.now() - rT0); rTimes = [...rTimes, rLast].slice(-5); rState = 'done'; return; }
    rState = 'wait'; rTimer = window.setTimeout(() => { rState = 'go'; rT0 = performance.now(); }, 1500 + Math.random() * 2500); stopFns.push(() => clearTimeout(rTimer));
  }
  const rAvg = $derived(rTimes.length ? Math.round(rTimes.reduce((a, b) => a + b, 0) / rTimes.length) : 0);

  function permMsg(e: unknown, what: string) { const n = (e as DOMException).name; return n === 'NotAllowedError' ? `Access to the ${what} was blocked. Allow it in your browser’s site settings and try again.` : n === 'NotFoundError' ? `No ${what} was found.` : n === 'NotReadableError' ? `The ${what} is in use by another app.` : `Could not start the ${what}: ${(e as Error).message}`; }
  function dl(b: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  onDestroy(() => { stopAll(); stopTone(); void actx?.close(); if (recUrl) URL.revokeObjectURL(recUrl); });
</script>

<svelte:window onkeydown={pixKey} />
<div class="dev">
  <div class="tabs" role="tablist">{#each TABS as [k, l] (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => go(k)}>{l}</button>{/each}</div>

  {#if tab === 'cam'}
    <div class="row"><button class="primary" onclick={startCam}>{camOn ? 'Restart camera' : 'Start camera'}</button>
      {#if cams.length > 1}<select bind:value={camId} onchange={startCam}>{#each cams as c (c.deviceId)}<option value={c.deviceId}>{c.label || 'Camera'}</option>{/each}</select>{/if}
      <label><input type="checkbox" bind:checked={mirror} /> Mirror</label>{#if camOn}<button onclick={snap}>Save snapshot</button>{/if}</div>
    {#if camErr}<p class="err">{camErr}</p>{/if}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={video} playsinline muted class:mirror class:hidden={!camOn}></video>
    {#if camOn}<p class="info">{camInfo}</p>{:else}<p class="hint">Your browser will ask for permission. The video stays on this device.</p>{/if}
  {:else if tab === 'mic'}
    <div class="row"><button class="primary" onclick={startMic}>{micOn ? 'Restart microphone' : 'Start microphone'}</button>
      {#if mics.length > 1}<select bind:value={micId} onchange={startMic}>{#each mics as m (m.deviceId)}<option value={m.deviceId}>{m.label || 'Microphone'}</option>{/each}</select>{/if}
      <label><input type="checkbox" bind:checked={echo} onchange={() => micOn && startMic()} /> Noise and echo cancellation</label>
      {#if micOn}<button onclick={record5} disabled={recording}>{recording ? 'Recording 5 s…' : 'Record 5 s and play back'}</button>{/if}</div>
    {#if micErr}<p class="err">{micErr}</p>{/if}
    {#if micOn}
      <div class="meter" aria-label="Input level"><div style:width="{level * 100}%" class:hot={level > 0.85}></div><i style:left="{Math.min(1, peak) * 100}%"></i></div>
      <canvas bind:this={wave} width="800" height="140" class="wave"></canvas>
      <p class="info">{micInfo} · {level > 0.02 ? 'sound detected' : 'silence — speak or tap the mic'}</p>
    {:else}<p class="hint">Speak and watch the level meter move. Recordings stay on this device.</p>{/if}
    {#if recUrl}<audio controls src={recUrl}></audio>{/if}
  {:else if tab === 'spk'}
    <div class="row"><button onclick={() => tone(-1, 'left')} class:primary={playing === 'left'}>◀ Left</button><button onclick={() => tone(0, 'both')} class:primary={playing === 'both'}>Both</button><button onclick={() => tone(1, 'right')} class:primary={playing === 'right'}>Right ▶</button><button onclick={() => tone(0, 'sweep', true)} class:primary={playing === 'sweep'}>Frequency sweep 20 Hz – 20 kHz</button>{#if playing}<button onclick={stopTone}>Stop</button>{/if}</div>
    <div class="row"><label>Tone <input type="range" min="50" max="2000" step="10" bind:value={freq} /> <b>{freq} Hz</b></label><label>Volume <input type="range" min="0.02" max="1" step="0.02" bind:value={vol} /> <b>{Math.round(vol * 100)}%</b></label></div>
    {#if playing === 'sweep'}<p class="info">Now playing {sweepAt.toLocaleString()} Hz — note where you stop hearing it. Most adults hear up to 14–17 kHz.</p>{/if}
    <p class="hint">Start with the volume low. Left and right should come only from that side; if they are swapped, check your headphones or the system balance setting.</p>
  {:else if tab === 'screen'}
    <div class="row"><button class="primary" onclick={startPixels}>Dead pixel test (full screen)</button><button onclick={measureHz} disabled={measuring}>{measuring ? 'Measuring…' : 'Measure refresh rate again'}</button></div>
    <table class="kv"><tbody><tr><th>Refresh rate</th><td>{hz ? `${hz} Hz` : '…'}</td></tr>{#each screenInfo as [k, v] (k)}<tr><th>{k}</th><td>{v}</td></tr>{/each}</tbody></table>
    <p class="hint">The dead-pixel test fills the screen with solid colours. Click or press → for the next colour, Esc to leave. A dot that stays black on white is dead; one that stays lit on black is stuck. The refresh rate is measured from the browser’s frame timing, so close other heavy tabs first.</p>
  {:else if tab === 'mouse'}
    <div class="pad" role="application" aria-label="Mouse test area" onpointerdown={e => { down[e.button] = true; hits[e.button]++; }} onpointerup={e => (down[e.button] = false)} onpointermove={pmove} ondblclick={() => dbl++} oncontextmenu={e => e.preventDefault()} onauxclick={e => e.preventDefault()} onwheel={e => { e.preventDefault(); if (e.deltaY < 0) wheelUp++; else if (e.deltaY > 0) wheelDown++; }}>
      <div class="btns">{#each BTN as b, i (b)}<span class:on={down[i]}>{b}<small>{hits[i]}</small></span>{/each}</div>
      <p>Click every button, scroll and move here · double-clicks {dbl} · wheel ↑ {wheelUp} ↓ {wheelDown} · polling ≈ {pollHz} Hz</p>
    </div>
    <div class="row"><label>Click test <select bind:value={cpsDur} disabled={cpsLeft > 0}>{#each [1, 5, 10, 30, 60] as d (d)}<option value={d}>{d} s</option>{/each}</select></label>{#if cpsBest}<span class="info">Best {cpsBest.toFixed(2)} CPS</span>{/if}</div>
    <button class="cps" onclick={cpsClick}>{cpsLeft > 0 ? `${cpsClicks} clicks · ${cpsLeft.toFixed(1)} s` : cpsResult || 'Click here as fast as you can to start'}</button>
    <p class="hint">Polling rate is estimated from pointer events while you move the mouse quickly; Chromium browsers report it most accurately. A button that registers two hits for one press may need cleaning or replacing.</p>
  {:else if tab === 'pad'}
    {#if !pads.length}<p class="info">Connect a controller and press any button — browsers only reveal gamepads after a button press.</p>{/if}
    {#each pads as p (p.index)}
      <div class="padcard">
        <div class="row"><b>{p.id}</b><span class="info">mapping: {p.mapping}</span>{#if p.rumble}<button onclick={() => rumble(p.index)}>Test vibration</button>{/if}</div>
        <div class="gbtns">{#each p.buttons as v, i (i)}<span class:on={v > 0.05} style:--v={v}>{p.mapping === 'standard' ? (PADNAMES[i] ?? `B${i}`) : `Button ${i}`}{#if v > 0.05 && v < 0.99} {Math.round(v * 100)}%{/if}</span>{/each}</div>
        <div class="sticks">{#each Array.from({ length: Math.ceil(p.axes.length / 2) }, (_, k) => k) as k (k)}<div class="stick"><i style:left="{50 + (p.axes[k * 2] ?? 0) * 45}%" style:top="{50 + (p.axes[k * 2 + 1] ?? 0) * 45}%"></i><small>{(p.axes[k * 2] ?? 0).toFixed(2)}, {(p.axes[k * 2 + 1] ?? 0).toFixed(2)}</small></div>{/each}</div>
      </div>
    {/each}
    <p class="hint">A stick that reads more than about 0.1 when you are not touching it has drift.</p>
  {:else}
    <button class="react {rState}" onclick={react}>
      {#if rState === 'idle'}Click to start. When the box turns green, click as fast as you can.
      {:else if rState === 'wait'}Wait for green…
      {:else if rState === 'go'}Click!
      {:else if rState === 'early'}Too soon! Click to try again.
      {:else}{rLast} ms — click to go again{/if}
    </button>
    {#if rTimes.length}<p class="info">Last {rTimes.length}: {rTimes.join(', ')} ms · average <b>{rAvg} ms</b>{rTimes.length >= 5 ? ` · ${rAvg < 200 ? 'excellent' : rAvg < 250 ? 'above average' : rAvg < 300 ? 'average' : 'below average'}` : ''}</p>{/if}
    <p class="hint">Typical human visual reaction time is 200–300 ms. Your result includes your display and mouse latency.</p>
  {/if}
</div>
{#if full}<div class="fs" bind:this={fsEl} style:background={COLORS[ci]} role="button" tabindex="0" onclick={() => (ci = (ci + 1) % COLORS.length)} onkeydown={pixKey}><span>{ci + 1} / {COLORS.length} · click or → for next · Esc to exit</span><button onclick={e => { e.stopPropagation(); exitPixels(); }}>Exit</button></div>{/if}

<style>
  .dev { display: flex; flex-direction: column; gap: 12px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; }
  .tabs button { border-color: transparent; } .tabs button.on { border-color: var(--accent); color: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; font-size: 13px; color: var(--ink-dim); } .row label { display: flex; align-items: center; gap: 6px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .5; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 4px 6px; max-width: 260px; }
  .err { color: var(--danger, #e5484d); font-size: 13px; margin: 0; } .info { font-size: 13px; color: var(--ink); margin: 0; } .hint { font-size: 12px; color: var(--muted); margin: 0; }
  video { width: 100%; max-height: 60vh; background: #000; border-radius: var(--r-m, 6px); } video.mirror { transform: scaleX(-1); } .hidden { display: none; }
  .meter { position: relative; height: 14px; border: 1px solid var(--border); border-radius: var(--r-s, 4px); overflow: hidden; } .meter div { height: 100%; background: var(--accent); transition: width .05s; } .meter div.hot { background: var(--danger, #e5484d); } .meter i { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--ink); }
  .wave { width: 100%; height: 120px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); color: var(--accent); } audio { width: 100%; }
  .kv { border-collapse: collapse; font-size: 13px; } .kv th { text-align: left; color: var(--muted); font-weight: 500; padding: 4px 18px 4px 0; } .kv td { color: var(--ink); }
  .pad { border: 1px dashed var(--border); border-radius: var(--r-m, 8px); padding: 28px 16px; text-align: center; user-select: none; touch-action: none; } .pad p { font-size: 12px; color: var(--muted); margin: 12px 0 0; }
  .btns, .gbtns { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; } .btns span, .gbtns span { border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 6px 10px; font-size: 12px; color: var(--ink-dim); display: inline-flex; gap: 6px; align-items: center; }
  .btns span.on, .gbtns span.on { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); } small { opacity: .7; }
  .cps { min-height: 120px; font-size: 16px; }
  .padcard { border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 12px; display: flex; flex-direction: column; gap: 10px; } .gbtns { justify-content: flex-start; }
  .sticks { display: flex; gap: 16px; flex-wrap: wrap; } .stick { position: relative; width: 110px; height: 110px; border: 1px solid var(--border); border-radius: 50%; } .stick i { position: absolute; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; background: var(--accent); } .stick small { position: absolute; bottom: -18px; left: 0; right: 0; text-align: center; font-size: 11px; color: var(--muted); }
  .react { min-height: 200px; font-size: 18px; } .react.wait { background: #b4232c; color: #fff; border-color: #b4232c; } .react.go { background: #1f9d55; color: #fff; border-color: #1f9d55; } .react.early { border-color: var(--danger, #e5484d); }
  .fs { position: fixed; inset: 0; z-index: 9999; cursor: pointer; display: flex; align-items: flex-end; justify-content: space-between; padding: 12px; } .fs span { font-size: 11px; color: #888; mix-blend-mode: difference; opacity: .6; } .fs button { opacity: .5; color: #888; border-color: #888; }
</style>
