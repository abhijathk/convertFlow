<script lang="ts">
  import { onDestroy } from 'svelte';
  import * as M from '../../../lib/toolkit/music-core';
  // Tuner, tap tempo, drum machine, ear training and audio visualiser — all Web Audio, nothing uploaded.
  const TABS = [['tuner', 'Tuner'], ['tap', 'Tap tempo'], ['drums', 'Drum machine'], ['ear', 'Ear training'], ['viz', 'Visualiser']] as const;
  type Tab = (typeof TABS)[number][0];
  let { def }: { def?: { id: string } } = $props();
  let tab = $state<Tab>(def?.id === 'drum-machine' ? 'drums' : 'tuner');
  let ctx: AudioContext | null = null; const ac = () => (ctx ??= new AudioContext());
  let stops: (() => void)[] = []; const stopAll = () => { stops.forEach(f => f()); stops = []; };
  function go(t: Tab) { stopAll(); tunerOn = false; vizOn = false; stopDrums(); tab = t; }
  function permMsg(e: unknown) { return (e as DOMException).name === 'NotAllowedError' ? 'Microphone access was blocked. Allow it in your browser’s site settings.' : `Could not start the microphone: ${(e as Error).message}`; }

  // ── Tuner ──
  const INSTR: Record<string, number[]> = { Chromatic: [], 'Guitar (standard)': [40, 45, 50, 55, 59, 64], 'Guitar (drop D)': [38, 45, 50, 55, 59, 64], 'Bass (4-string)': [28, 33, 38, 43], 'Ukulele (GCEA)': [67, 60, 64, 69], Violin: [55, 62, 69, 76], Cello: [36, 43, 50, 57] };
  let instr = $state('Chromatic'), a4 = $state(440), tunerOn = $state(false), tErr = $state(''), note = $state<ReturnType<typeof M.noteOf> | null>(null), hz = $state(0);
  async function startTuner() {
    tErr = ''; stopAll();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const c = ac(); await c.resume(); const src = c.createMediaStreamSource(s), an = c.createAnalyser(); an.fftSize = 4096; src.connect(an);
      const buf = new Float32Array(an.fftSize), hist: number[] = []; let raf = 0, lastHeard = 0; tunerOn = true;
      const loop = () => {
        an.getFloatTimeDomainData(buf); const r = M.yin(buf, c.sampleRate, { minHz: 25, maxHz: 2000 });
        if (r && r.clarity > 0.8) { hist.push(r.freq); if (hist.length > 5) hist.shift(); const f = [...hist].sort((a, b) => a - b)[hist.length >> 1]; hz = f; note = M.noteOf(f, a4); lastHeard = performance.now(); }
        else if (performance.now() - lastHeard > 1500) { note = null; hist.length = 0; }
        raf = requestAnimationFrame(loop);
      };
      loop(); stops.push(() => { cancelAnimationFrame(raf); s.getTracks().forEach(t => t.stop()); src.disconnect(); tunerOn = false; note = null; });
    } catch (e) { tErr = permMsg(e); }
  }
  const strings = $derived(INSTR[instr]);
  const nearest = $derived(note && strings.length ? strings.reduce((b, m) => (Math.abs(m - (69 + 12 * Math.log2(hz / a4))) < Math.abs(b - (69 + 12 * Math.log2(hz / a4))) ? m : b), strings[0]) : null);
  const cents = $derived(note ? (nearest !== null ? Math.round(1200 * Math.log2(hz / M.midiToFreq(nearest, a4))) : note.cents) : 0);
  function refTone(midi: number) { const c = ac(), o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = M.midiToFreq(midi, a4); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.3, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.6); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 1.7); }

  // ── Tap tempo ──
  let taps = $state<number[]>([]);
  const tapRes = $derived(M.bpmFromTaps(taps));
  function tap() { const n = performance.now(); taps = n - (taps.at(-1) ?? 0) > 2500 ? [n] : [...taps, n].slice(-16); }
  function onKey(e: KeyboardEvent) { if (tab === 'tap' && (e.key === ' ' || e.key === 't') && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) { e.preventDefault(); tap(); } }

  // ── Drum machine ──
  let pattern = $state<M.Pattern>(M.presetPattern('Four on the floor')), bpm = $state(110), swing = $state(0), step = $state(-1), drumsOn = $state(false), preset = $state('Four on the floor'), vol = $state(0.8), mutes = $state<boolean[]>(M.DRUMS.map(() => false));
  let noise: AudioBuffer | null = null, timer = 0;
  function noiseBuf(c: BaseAudioContext) { if (noise && noise.sampleRate === c.sampleRate && c === ctx) return noise; const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; if (c === ctx) noise = b; return b; }
  function hit(c: BaseAudioContext, out: AudioNode, drum: number, t: number) {
    const env = (g: GainNode, peak: number, dec: number) => { g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dec); };
    const nz = (dec: number, type: BiquadFilterType, freq: number, peak: number, q = 1) => { const s = c.createBufferSource(); s.buffer = noiseBuf(c); const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); env(g, peak, dec); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dec + 0.05); };
    const tone = (type: OscillatorType, f0: number, f1: number, sweep: number, dec: number, peak: number) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + sweep); const g = c.createGain(); env(g, peak, dec); o.connect(g).connect(out); o.start(t); o.stop(t + dec + 0.05); };
    switch (drum) {
      case 0: tone('sine', 150, 42, 0.12, 0.45, 1); break;
      case 1: nz(0.18, 'highpass', 1200, 0.7); tone('triangle', 220, 160, 0.05, 0.1, 0.5); break;
      case 2: for (const d of [0, 0.012, 0.024]) { const s = c.createBufferSource(); s.buffer = noiseBuf(c); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 1.2; const g = c.createGain(); g.gain.setValueAtTime(0.8, t + d); g.gain.exponentialRampToValueAtTime(0.001, t + d + (d === 0.024 ? 0.2 : 0.012)); s.connect(f).connect(g).connect(out); s.start(t + d); s.stop(t + d + 0.25); } break;
      case 3: nz(0.05, 'highpass', 7500, 0.35); break;
      case 4: nz(0.32, 'highpass', 7000, 0.3); break;
      case 5: tone('sine', 130, 80, 0.2, 0.35, 0.8); break;
      case 6: tone('sine', 220, 140, 0.15, 0.3, 0.7); break;
      case 7: { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 820; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; const g = c.createGain(); env(g, 0.35, 0.035); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 0.06); break; }
    }
  }
  function playDrums() {
    const c = ac(); void c.resume(); const master = c.createGain(); master.gain.value = vol; master.connect(c.destination); drumsOn = true;
    let next = c.currentTime + 0.05, i = 0;
    const sched = () => {
      const s16 = 60 / bpm / 4;
      while (next < c.currentTime + 0.12) { const st = i % 16, at = next + (st % 2 ? swing * s16 * 0.5 : 0); pattern.forEach((row, d) => { if (row[st] && !mutes[d]) hit(c, master, d, at); }); const show = st; setTimeout(() => { if (drumsOn) step = show; }, Math.max(0, (at - c.currentTime) * 1000)); next += s16; i++; }
      master.gain.value = vol;
    };
    sched(); timer = window.setInterval(sched, 25); stops.push(() => { clearInterval(timer); master.disconnect(); });
  }
  function stopDrums() { clearInterval(timer); drumsOn = false; step = -1; }
  function toggleDrums() { if (drumsOn) { stopAll(); stopDrums(); } else playDrums(); }
  function loadPreset() { pattern = M.presetPattern(preset); }
  function wav(buf: AudioBuffer): Blob { const ch = buf.numberOfChannels, n = buf.length, b = new ArrayBuffer(44 + n * ch * 2), d = new DataView(b), w = (o: number, s: string) => [...s].forEach((x, i) => d.setUint8(o + i, x.charCodeAt(0))); w(0, 'RIFF'); d.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, ch, true); d.setUint32(24, buf.sampleRate, true); d.setUint32(28, buf.sampleRate * ch * 2, true); d.setUint16(32, ch * 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * ch * 2, true); const data = Array.from({ length: ch }, (_, k) => buf.getChannelData(k)); let o = 44; for (let i = 0; i < n; i++) for (let k = 0; k < ch; k++) { d.setInt16(o, Math.max(-1, Math.min(1, data[k][i])) * 0x7fff, true); o += 2; } return new Blob([b], { type: 'audio/wav' }); }
  let exporting = $state(false), bars = $state(4);
  async function exportWav() {
    exporting = true; const sr = 44100, len = (60 / bpm) * 4 * bars + 0.6, c = new OfflineAudioContext(1, Math.ceil(sr * len), sr), master = c.createGain(); master.gain.value = vol; master.connect(c.destination);
    const times = M.stepTimes(bpm, 16 * bars, swing); times.forEach((t, i) => pattern.forEach((row, d) => { if (row[i % 16] && !mutes[d]) hit(c, master, d, t + 0.01); }));
    const b = await c.startRendering(); const a = document.createElement('a'); a.href = URL.createObjectURL(wav(b)); a.download = `beat-${bpm}bpm.wav`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); exporting = false;
  }

  // ── Ear training ──
  const EAR = [['interval', 'Intervals'], ['chord', 'Chords'], ['note', 'Perfect pitch (name the note)']] as const;
  let earMode = $state<'interval' | 'chord' | 'note'>('interval'), dir = $state<'up' | 'down' | 'harm'>('up'), q = $state<{ root: number; answer: string; notes: number[] } | null>(null), picked = $state(''), score = $state({ right: 0, total: 0 }), streak = $state(0);
  let enabledIv = $state<number[]>([3, 4, 5, 7, 12]);
  const choices = $derived(earMode === 'interval' ? M.INTERVALS.filter(i => enabledIv.includes(i[0])).map(i => i[2]) : earMode === 'chord' ? M.CHORDS.map(c => c[0]) : M.NOTE_NAMES);
  function pianoNote(c: BaseAudioContext, midi: number, t: number, dur = 1.1) { const f = M.midiToFreq(midi); for (const [mult, amp, type] of [[1, 0.25, 'triangle'], [2, 0.08, 'sine'], [3, 0.04, 'sine']] as const) { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f * mult; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05); } }
  function playQ() { if (!q) return; const c = ac(); void c.resume(); const t = c.currentTime + 0.05; if (earMode === 'interval' && dir !== 'harm') q.notes.forEach((n, i) => pianoNote(c, n, t + i * 0.7)); else q.notes.forEach(n => pianoNote(c, n, t, 1.6)); }
  function newQ() {
    picked = ''; const root = 52 + Math.floor(Math.random() * 16);
    if (earMode === 'interval') { const iv = M.INTERVALS.filter(i => enabledIv.includes(i[0])); const [semi, , name] = iv[Math.floor(Math.random() * iv.length)] ?? M.INTERVALS[6]; q = { root, answer: name, notes: dir === 'down' ? [root + semi, root] : [root, root + semi] }; }
    else if (earMode === 'chord') { const [name, iv] = M.CHORDS[Math.floor(Math.random() * M.CHORDS.length)]; q = { root, answer: name, notes: iv.map(x => root + x) }; }
    else { const m = 57 + Math.floor(Math.random() * 12); q = { root: m, answer: M.NOTE_NAMES[m % 12], notes: [m] }; }
    playQ();
  }
  function answer(a: string) { if (!q || picked) return; picked = a; const ok = a === q.answer; score = { right: score.right + (ok ? 1 : 0), total: score.total + 1 }; streak = ok ? streak + 1 : 0; }

  // ── Visualiser ──
  let vizOn = $state(false), vizMode = $state<'bars' | 'wave' | 'spectrogram'>('bars'), vErr = $state(''), canvas = $state<HTMLCanvasElement>(), audioEl = $state<HTMLAudioElement>(), fileUrl = $state('');
  function runViz(an: AnalyserNode) {
    const f = new Uint8Array(an.frequencyBinCount), w = new Uint8Array(an.fftSize); let raf = 0; vizOn = true;
    const draw = () => {
      const c = canvas, x = c?.getContext('2d'); if (c && x) {
        const W = c.width, H = c.height, accent = getComputedStyle(c).color;
        if (vizMode === 'bars') { an.getByteFrequencyData(f); x.clearRect(0, 0, W, H); const n = 96; for (let i = 0; i < n; i++) { const lo = Math.floor(Math.pow(f.length, i / n)), hi = Math.max(lo + 1, Math.floor(Math.pow(f.length, (i + 1) / n))); let m = 0; for (let k = lo; k < hi && k < f.length; k++) m = Math.max(m, f[k]); const h = (m / 255) * H; x.fillStyle = accent; x.globalAlpha = 0.35 + (m / 255) * 0.65; x.fillRect((i * W) / n + 1, H - h, W / n - 2, h); } x.globalAlpha = 1; }
        else if (vizMode === 'wave') { an.getByteTimeDomainData(w); x.clearRect(0, 0, W, H); x.strokeStyle = accent; x.lineWidth = 2; x.beginPath(); for (let i = 0; i < w.length; i++) { const px = (i / w.length) * W, py = (w[i] / 255) * H; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
        else { an.getByteFrequencyData(f); x.drawImage(c, -2, 0); for (let y = 0; y < H; y++) { const bin = Math.floor(Math.pow(f.length, 1 - y / H)) - 1, v = f[Math.max(0, bin)] / 255; x.fillStyle = `hsl(${260 - v * 220} 90% ${v * 55}%)`; x.fillRect(W - 2, y, 2, 1); } }
      }
      raf = requestAnimationFrame(draw);
    };
    draw(); return () => { cancelAnimationFrame(raf); vizOn = false; };
  }
  async function vizMic() {
    vErr = ''; stopAll(); audioEl?.pause();
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }), c = ac(); await c.resume(); const src = c.createMediaStreamSource(s), an = c.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.75; src.connect(an); const off = runViz(an); stops.push(() => { off(); s.getTracks().forEach(t => t.stop()); src.disconnect(); }); } catch (e) { vErr = permMsg(e); }
  }
  let elSource: MediaElementAudioSourceNode | null = null;
  async function vizFile(file: File) {
    stopAll(); if (fileUrl) URL.revokeObjectURL(fileUrl); fileUrl = URL.createObjectURL(file); await Promise.resolve();
    const c = ac(); await c.resume(); elSource ??= c.createMediaElementSource(audioEl!); const an = c.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.75; elSource.connect(an); an.connect(c.destination);
    const off = runViz(an); stops.push(() => { off(); an.disconnect(); }); audioEl!.src = fileUrl; void audioEl!.play();
  }
  onDestroy(() => { stopAll(); stopDrums(); void ctx?.close(); if (fileUrl) URL.revokeObjectURL(fileUrl); });
</script>

<svelte:window onkeydown={onKey} />
<div class="mus">
  <div class="tabs" role="tablist">{#each TABS as [k, l] (k)}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => go(k)}>{l}</button>{/each}</div>

  {#if tab === 'tuner'}
    <div class="row"><button class="primary" onclick={tunerOn ? stopAll : startTuner}>{tunerOn ? 'Stop' : 'Start tuner'}</button>
      <label>Instrument <select bind:value={instr}>{#each Object.keys(INSTR) as k (k)}<option>{k}</option>{/each}</select></label>
      <label>A4 = <input type="number" min="400" max="480" step="1" bind:value={a4} class="n" /> Hz</label></div>
    {#if tErr}<p class="err">{tErr}</p>{/if}
    <div class="tuner" class:ok={note && Math.abs(cents) <= 5}>
      <div class="big">{#if note}{nearest !== null ? M.noteName(nearest).replace(/\d+$/, '') : note.name}<sub>{nearest !== null ? M.noteName(nearest).match(/\d+$/)?.[0] : note.octave}</sub>{:else}—{/if}</div>
      <div class="gauge"><span class="mid"></span>{#if note}<span class="needle" style:left="{50 + Math.max(-50, Math.min(50, cents))}%"></span>{/if}</div>
      <div class="scale"><span>−50</span><span>flat</span><span>in tune</span><span>sharp</span><span>+50</span></div>
      <p class="info">{note ? `${hz.toFixed(1)} Hz · ${cents > 0 ? '+' : ''}${cents} cents` : tunerOn ? 'Play a single note…' : 'Uses your microphone; nothing is recorded.'}</p>
    </div>
    {#if strings.length}<div class="row">Reference tones: {#each strings as m (m)}<button class:primary={nearest === m && !!note} onclick={() => refTone(m)}>{M.noteName(m)}</button>{/each}</div>{/if}
  {:else if tab === 'tap'}
    <button class="tapbtn" onclick={tap}>{tapRes ? `${Math.round(tapRes.bpm)} BPM` : 'Tap here (or press Space) in time with the music'}<small>{tapRes ? `${tapRes.bpm.toFixed(1)} BPM · ${taps.length} taps${tapRes.stable ? ' · steady' : ' · keep tapping'}` : ''}</small></button>
    <div class="row"><button onclick={() => (taps = [])}>Reset</button><span class="hint">Stops counting after a 2.5 s pause, so you can start again by tapping.</span></div>
    {#if tapRes}<table class="kv"><thead><tr><th>Note</th><th>Delay</th><th>Hz</th></tr></thead><tbody>{#each M.delayTimes(tapRes.bpm) as [k, v] (k)}<tr><td>{k}</td><td>{v.toFixed(1)} ms</td><td>{(1000 / v).toFixed(2)}</td></tr>{/each}</tbody></table>{/if}
  {:else if tab === 'drums'}
    <div class="row"><button class="primary" onclick={toggleDrums}>{drumsOn ? 'Stop' : 'Play'}</button>
      <label>Tempo <input type="range" min="60" max="200" bind:value={bpm} /> <b>{bpm} BPM</b></label>
      <label>Swing <input type="range" min="0" max="0.6" step="0.05" bind:value={swing} /> <b>{Math.round(swing * 100)}%</b></label>
      <label>Volume <input type="range" min="0" max="1" step="0.05" bind:value={vol} /></label></div>
    <div class="grid" role="grid">
      {#each M.DRUMS as d, r (d)}
        <div class="gr" role="row"><button class="lbl" class:muted={mutes[r]} onclick={() => { const c = ac(); void c.resume(); hit(c, c.destination, r, c.currentTime); }} oncontextmenu={e => { e.preventDefault(); mutes[r] = !mutes[r]; }} title="Click to hear · right-click to mute">{d}</button>
          {#each pattern[r] as on, s (s)}<button role="gridcell" aria-label="{d} step {s + 1}" aria-pressed={on} class="cell" class:on class:beat={s % 4 === 0} class:now={step === s} onclick={() => (pattern[r][s] = !on)}></button>{/each}</div>
      {/each}
    </div>
    <div class="row"><label>Preset <select bind:value={preset} onchange={loadPreset}>{#each Object.keys(M.PRESETS) as p (p)}<option>{p}</option>{/each}</select></label>
      <button onclick={() => (pattern = M.emptyPattern())}>Clear</button>
      <label>Export <select bind:value={bars}>{#each [1, 2, 4, 8] as b (b)}<option value={b}>{b} bar{b > 1 ? 's' : ''}</option>{/each}</select></label><button onclick={exportWav} disabled={exporting}>{exporting ? 'Rendering…' : 'Download WAV'}</button>
      <button onclick={() => navigator.clipboard.writeText(M.patternToText(pattern))}>Copy pattern as text</button></div>
    <p class="hint">Click a drum name to hear it; right-click to mute that row. Sounds are synthesised in your browser, so the exported loop is yours to use.</p>
  {:else if tab === 'ear'}
    <div class="row"><label>Practise <select bind:value={earMode} onchange={() => (q = null)}>{#each EAR as [k, l] (k)}<option value={k}>{l}</option>{/each}</select></label>
      {#if earMode === 'interval'}<label>Direction <select bind:value={dir}><option value="up">Ascending</option><option value="down">Descending</option><option value="harm">Together (harmonic)</option></select></label>{/if}
      <button class="primary" onclick={newQ}>{q ? 'Next' : 'Start'}</button>{#if q}<button onclick={playQ}>Play again</button>{/if}
      <span class="info">Score {score.right}/{score.total}{score.total ? ` (${Math.round((score.right / score.total) * 100)}%)` : ''} · streak {streak}</span></div>
    {#if earMode === 'interval'}<div class="row chips">{#each M.INTERVALS as [s, short, name] (s)}<label title={name}><input type="checkbox" checked={enabledIv.includes(s)} onchange={e => (enabledIv = (e.currentTarget as HTMLInputElement).checked ? [...enabledIv, s] : enabledIv.length > 2 ? enabledIv.filter(x => x !== s) : enabledIv)} /> {short}</label>{/each}</div>{/if}
    {#if q}<div class="answers">{#each choices as c (c)}<button class:right={picked && c === q.answer} class:wrong={picked === c && c !== q.answer} onclick={() => answer(c)}>{c}</button>{/each}</div>
      {#if picked}<p class="info">{picked === q.answer ? 'Correct!' : `It was ${q.answer}.`} Notes: {q.notes.map(n => M.noteName(n)).join(' – ')}</p>{/if}{/if}
  {:else}
    <div class="row"><button class="primary" onclick={vizMic}>Use microphone</button>
      <label class="file">Play an audio file<input type="file" accept="audio/*" onchange={e => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) vizFile(f); }} /></label>
      <label>Style <select bind:value={vizMode}><option value="bars">Spectrum bars</option><option value="wave">Waveform</option><option value="spectrogram">Spectrogram</option></select></label>{#if vizOn}<button onclick={() => { stopAll(); audioEl?.pause(); }}>Stop</button>{/if}</div>
    {#if vErr}<p class="err">{vErr}</p>{/if}
    <canvas bind:this={canvas} width="960" height="320" class="viz"></canvas>
    <audio bind:this={audioEl} controls class:hidden={!fileUrl}></audio>
  {/if}
</div>

<style>
  .mus { display: flex; flex-direction: column; gap: 12px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; } .tabs button { border-color: transparent; } .tabs button.on { border-color: var(--accent); color: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; font-size: 13px; color: var(--ink-dim); } .row label { display: flex; align-items: center; gap: 6px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .5; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  select, .n { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 4px 6px; } .n { width: 64px; }
  .err { color: var(--danger, #e5484d); font-size: 13px; margin: 0; } .info { font-size: 13px; color: var(--ink); margin: 0; } .hint { font-size: 12px; color: var(--muted); margin: 0; }
  .tuner { border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 20px; text-align: center; display: flex; flex-direction: column; gap: 10px; } .tuner.ok { border-color: #1f9d55; }
  .big { font-size: 64px; font-weight: 700; color: var(--ink); line-height: 1; } .big sub { font-size: 22px; color: var(--muted); } .tuner.ok .big { color: #1f9d55; }
  .gauge { position: relative; height: 26px; border: 1px solid var(--border); border-radius: 13px; background: linear-gradient(90deg, color-mix(in srgb, var(--danger, #e5484d) 25%, transparent), transparent 40%, transparent 60%, color-mix(in srgb, var(--danger, #e5484d) 25%, transparent)); }
  .mid { position: absolute; left: 50%; top: 2px; bottom: 2px; width: 2px; background: var(--muted); } .needle { position: absolute; top: -4px; bottom: -4px; width: 4px; margin-left: -2px; border-radius: 2px; background: var(--accent); transition: left .08s; } .tuner.ok .needle { background: #1f9d55; }
  .scale { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
  .tapbtn { min-height: 160px; font-size: 28px; font-weight: 700; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; } .tapbtn small { font-size: 13px; font-weight: 400; color: var(--muted); }
  .kv { border-collapse: collapse; font-size: 13px; } .kv th, .kv td { text-align: left; padding: 3px 18px 3px 0; } .kv th { color: var(--muted); font-weight: 500; }
  .grid { display: flex; flex-direction: column; gap: 4px; overflow-x: auto; } .gr { display: flex; gap: 3px; align-items: center; }
  .lbl { width: 96px; flex: none; text-align: left; padding: 4px 8px; font-size: 12px; } .lbl.muted { opacity: .4; text-decoration: line-through; }
  .cell { width: 30px; height: 30px; flex: none; padding: 0; border-radius: var(--r-s, 4px); background: var(--surface); } .cell.beat { border-color: color-mix(in srgb, var(--ink) 30%, var(--border)); } .cell.on { background: var(--accent); border-color: var(--accent); } .cell.now { outline: 2px solid var(--ink); outline-offset: -2px; }
  .chips label { font-size: 12px; }
  .answers { display: flex; flex-wrap: wrap; gap: 6px; } .answers .right { background: #1f9d55; border-color: #1f9d55; color: #fff; } .answers .wrong { background: var(--danger, #e5484d); border-color: var(--danger, #e5484d); color: #fff; }
  .viz { width: 100%; height: 260px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--bg); color: var(--accent); } audio { width: 100%; } .hidden { display: none; }
  .file { border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 5px 12px; cursor: pointer; color: var(--ink); } .file input { display: none; }
</style>
