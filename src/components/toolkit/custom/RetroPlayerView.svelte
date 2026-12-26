<script lang="ts">
  // A classic-style desktop audio player in the page: stacked main, equalizer and playlist windows, an LCD with a
  // spectrum analyser, and swappable skins. The artwork is drawn here with CSS and SVG; files stay on your device.
  import { onDestroy, onMount } from 'svelte';
  import { retitleSkin, readSkin, releaseSkin, skinUrlOk, volumeFrame, balanceFrame, thumbX, glyph, clockDigits, type ClassicSkin } from '../../../lib/toolkit/retro-skin';
  import { EQ_BANDS, EQ_LABELS, EQ_PRESETS, SKINS, binsToBars, cleanBalance, cleanGains, cleanVolume, clampDb, fallCaps, fmtTime, isAudioFile, moveItem, nextIndex, prevIndex, skinByName, titleOf } from '../../../lib/toolkit/retro-player-core';

  interface Track { id: number; name: string; title: string; url: string; dur: number; file: Blob }
  const KEY = 'cf-retro-player-v2';
  const BARS = 19;
  let tracks = $state<Track[]>([]);
  let current = $state(-1);
  let status = $state<'stopped' | 'playing' | 'paused'>('stopped');
  let time = $state(0), duration = $state(0);
  let volume = $state(0.8), balance = $state(0), preamp = $state(0), eqOn = $state(true);
  let gains = $state<number[]>(EQ_PRESETS.Flat.slice());
  let skinName = $state(SKINS[0].name);
  let builtin = $state(false);
  let minimized = $state(false), closed = $state(false), eqShade = $state(false), plShade = $state(false), eqAuto = $state(false);
  let eqMemory = $state<Record<string, number[]>>({});
  let listMenu = $state(false), about = $state(false), restored = false;
  let shuffle = $state(false), repeat = $state<'off' | 'all' | 'one'>('off');
  let showEq = $state(true), showPl = $state(true), scale = $state<number>(1.75), remaining = $state(false);
  let viz = $state<'bars' | 'scope' | 'off'>('bars');
  let skinMenu = $state(false), presetMenu = $state(false), shade = $state(false);
  let seeking = $state(false), seekValue = $state(0), message = $state('');
  let selected = $state(-1), dragFrom = -1, nextId = 1;
  const sizes = new Map<number, number>();

  let audio: HTMLAudioElement;
  let canvas = $state<HTMLCanvasElement>();
  let ctx: AudioContext | undefined, analyser: AnalyserNode | undefined, panner: StereoPannerNode | undefined, pre: GainNode | undefined;
  let filters: BiquadFilterNode[] = [];
  let raf = 0, caps: number[] = Array(BARS).fill(0), marquee = $state(0), marqueeTimer: ReturnType<typeof setInterval> | undefined;
  let fileInput: HTMLInputElement, folderInput: HTMLInputElement;

  const skin = $derived(skinByName(skinName));
  const cssVars = $derived(Object.entries(skin.vars).map(([k, v]) => `${k}:${v}`).join(';'));
  const track = $derived(tracks[current]);
  const title = $derived(track ? `${current + 1}. ${track.title}${track.dur ? ` (${fmtTime(track.dur)})` : ''}` : 'RETRO PLAYER — add some music');
  const shown = $derived(seeking ? seekValue : time);
  const clock = $derived(remaining && duration ? Math.max(0, duration - shown) : shown);
  const digits = $derived(fmtTime(clock).replace(':', '').padStart(4, '0').split(''));
  const total = $derived(tracks.reduce((s, t) => s + (t.dur || 0), 0));
  const kbps = $derived(track && duration ? Math.round(((sizes.get(track.id) ?? 0) * 8) / duration / 1000) : 0);
    const SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
  const SEGS: Record<string, [number, number, number, number]> = { a: [1.6, 0, 6.8, 1.8], b: [8.2, 1.2, 1.8, 7.2], c: [8.2, 9.6, 1.8, 7.2], d: [1.6, 16.2, 6.8, 1.8], e: [0, 9.6, 1.8, 7.2], f: [0, 1.2, 1.8, 7.2], g: [1.6, 8.1, 6.8, 1.8] };

  // ── Saved settings ──
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      skinName = skinByName(s.skin).name; builtin = !!s.builtin; volume = cleanVolume(s.volume); balance = cleanBalance(s.balance); eqOn = s.eqOn !== false; preamp = clampDb(s.preamp); gains = cleanGains(s.gains);
      shuffle = !!s.shuffle; repeat = ['off', 'all', 'one'].includes(s.repeat) ? s.repeat : 'off'; showEq = s.showEq !== false; showPl = s.showPl !== false; scale = [1, 1.5, 1.75, 2, 3].includes(s.scale) ? s.scale : 1.75;
      viz = ['bars', 'scope', 'off'].includes(s.viz) ? s.viz : 'bars';
      if (Array.isArray(s.order) && s.order.length === 3 && ['main', 'eq', 'pl'].every((k) => s.order.includes(k))) order = s.order;
      remaining = !!s.remaining; eqAuto = !!s.eqAuto;
      if (s.eqMemory && typeof s.eqMemory === 'object') eqMemory = Object.fromEntries(Object.entries(s.eqMemory).slice(0, 200).map(([k, v]) => [k, cleanGains(v)]));
    } catch { /* first visit */ }
    loaded = true;
  }
  let loaded = false;
  function save() {
    if (!loaded) return; // never save the defaults over what was saved
    try { localStorage.setItem(KEY, JSON.stringify({ order, remaining, eqAuto, eqMemory, builtin, skin: skinName, volume, balance, eqOn, preamp, gains, shuffle, repeat, showEq, showPl, scale, viz })); } catch { /* private mode */ }
  }
  $effect(() => { void [order.join(), remaining, eqAuto, JSON.stringify(eqMemory), builtin, skinName, volume, balance, eqOn, preamp, gains.join(), shuffle, repeat, showEq, showPl, scale, viz]; save(); });

  // ── Audio graph (built on the first play, because browsers need a click first) ──
  function graph() {
    if (ctx) return;
    ctx = new AudioContext();
    const src = ctx.createMediaElementSource(audio);
    filters = EQ_BANDS.map((f, i) => { const b = ctx!.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; return b; });
    pre = ctx.createGain(); panner = ctx.createStereoPanner(); analyser = ctx.createAnalyser(); analyser.fftSize = 512; analyser.smoothingTimeConstant = 0.7;
    let node: AudioNode = src;
    for (const f of filters) { node.connect(f); node = f; }
    node.connect(pre); pre.connect(panner); panner.connect(analyser); analyser.connect(ctx.destination);
    applyEq();
  }
  function applyEq() {
    filters.forEach((f, i) => (f.gain.value = eqOn ? gains[i] : 0));
    if (pre) pre.gain.value = eqOn ? Math.pow(10, preamp / 20) : 1;
  }
  $effect(() => { void [eqOn, preamp, gains.join()]; applyEq(); });
  $effect(() => { const g = gains.join(); if (eqAuto && track && restored) eqMemory[track.name] = gains.slice(); void g; });
  function recallEq() { if (eqAuto && track && eqMemory[track.name]) gains = eqMemory[track.name].slice(); }
  $effect(() => { if (audio) audio.volume = volume; });
  $effect(() => { if (panner) panner.pan.value = balance; });

  // ── Playlist ──
  async function add(files: FileList | File[], autoplay = true) {
    const audioFiles = Array.from(files).filter(isAudioFile);
    if (!audioFiles.length) return void (message = 'No audio files found. Try MP3, WAV, OGG, M4A or FLAC.');
    message = '';
    const first = tracks.length;
    for (const f of audioFiles) {
      const t: Track = { id: nextId++, name: f.name, title: titleOf(f.name), url: URL.createObjectURL(f), dur: 0, file: f };
      sizes.set(t.id, f.size);
      tracks.push(t);
      const probe = new Audio();
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => { t.dur = Number.isFinite(probe.duration) ? probe.duration : 0; probe.src = ''; };
      probe.src = t.url;
    }
    if (current < 0 && autoplay) play(first);
    queueSave();
  }
  function remove(i: number) {
    const t = tracks[i];
    if (!t) return;
    URL.revokeObjectURL(t.url);
    sizes.delete(t.id);
    const wasCurrent = i === current;
    tracks.splice(i, 1);
    if (wasCurrent) { stop(); current = -1; }
    else if (i < current) current--;
    selected = -1;
    queueSave(!tracks.length);
  }
  function clear() { stop(); tracks.forEach((t) => URL.revokeObjectURL(t.url)); tracks = []; current = -1; selected = -1; sizes.clear(); queueSave(true); }
  function reverse() { const cur = track?.id; tracks = tracks.slice().reverse(); current = tracks.findIndex((t) => t.id === cur); queueSave(); }
  function randomize() { const cur = track?.id; const a = tracks.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } tracks = a; current = tracks.findIndex((t) => t.id === cur); queueSave(); }
  function scrollList(dy: number) { root?.querySelector('.cpl .list')?.scrollBy({ top: dy, behavior: 'smooth' }); }
  function showAbout() { about = !about; }
  function sort() { const cur = track?.id; tracks = tracks.slice().sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true })); current = tracks.findIndex((t) => t.id === cur); queueSave(); }
  function onDrop(e: DragEvent) { e.preventDefault(); if (e.dataTransfer?.files.length) void add(e.dataTransfer.files); }

  // ── Transport ──
  function play(i = current >= 0 ? current : 0) {
    if (!tracks.length) return fileInput.click();
    graph();
    void ctx?.resume();
    if (i !== current || status === 'stopped') { current = Math.max(0, Math.min(tracks.length - 1, i)); audio.src = tracks[current].url; time = 0; }
    audio.play().then(() => (status = 'playing')).catch(() => (message = 'This file could not be played.'));
    recallEq(); startViz(); marquee = 0;
  }
  function pause() { if (status === 'playing') { audio.pause(); status = 'paused'; } else if (status === 'paused') play(); }
  function stop() { audio?.pause(); if (audio) audio.currentTime = 0; time = 0; status = 'stopped'; }
  function step(delta: 1 | -1, forced = true) {
    const i = delta > 0 ? nextIndex(current, tracks.length, { shuffle, repeat }, Math.random, forced) : prevIndex(current, tracks.length);
    if (i < 0) return stop();
    play(i); if (i === current) audio.currentTime = 0;
  }
  function ended() { const i = nextIndex(current, tracks.length, { shuffle, repeat }); if (i < 0) stop(); else { if (i === current) audio.currentTime = 0; play(i); } }
  function seekCommit() { if (duration) audio.currentTime = seekValue; time = seekValue; seeking = false; }
  const cycleRepeat = () => (repeat = repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off');
  const eject = () => fileInput.click();

  // ── Display ──
  function startViz() { if (!raf) raf = requestAnimationFrame(draw); }
  function draw() {
    raf = 0;
    const c = canvas, ctx2 = c?.getContext('2d');
    if (c && ctx2) {
      const W = c.width, H = c.height;
      ctx2.clearRect(0, 0, W, H);
      if (viz !== 'off' && analyser && status === 'playing') {
        if (viz === 'bars') {
          const bins = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(bins);
          const bars = binsToBars(bins.subarray(0, 180), BARS); caps = fallCaps(caps, bars);
          const g = classic ? visGrad(ctx2, H) : (() => { const q = ctx2.createLinearGradient(0, H, 0, 0); q.addColorStop(0, skin.vars['--rp-viz1']); q.addColorStop(0.6, skin.vars['--rp-viz2']); q.addColorStop(1, skin.vars['--rp-viz3']); return q; })();
          const bw = W / BARS;
          bars.forEach((v, i) => { ctx2.fillStyle = g; ctx2.fillRect(i * bw, H - v * H, bw - 1, v * H); ctx2.fillStyle = skin.vars['--rp-text']; ctx2.fillRect(i * bw, H - caps[i] * H - 1, bw - 1, 1); });
        } else {
          const wave = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(wave);
          ctx2.strokeStyle = skin.vars['--rp-lcd-fg']; ctx2.lineWidth = 1; ctx2.beginPath();
          for (let x = 0; x < W; x++) { const v = wave[Math.floor((x / W) * wave.length)] / 255; x ? ctx2.lineTo(x, v * H) : ctx2.moveTo(x, v * H); }
          ctx2.stroke();
        }
      } else caps = caps.map((v) => Math.max(0, v - 0.05));
    }
    if (status === 'playing' || caps.some((v) => v > 0)) raf = requestAnimationFrame(draw);
  }


  // ── Remember the playlist (the audio files themselves, kept in this browser) ──
  const PL_LIMIT = 150_000_000;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  async function savePlaylist(cleared = false) {
    if (!tracks.length && !cleared) return;
    try {
      const db = await idb(); const tx = db.transaction(STORE, 'readwrite');
      const bytes = tracks.reduce((n, t) => n + t.file.size, 0);
      if (bytes > PL_LIMIT) { tx.objectStore(STORE).delete('playlist'); message = 'The playlist is too large to remember (150 MB limit); it will be empty next time.'; return; }
      if (!tracks.length) tx.objectStore(STORE).delete('playlist');
      else tx.objectStore(STORE).put(tracks.map((t) => ({ name: t.name, file: t.file })), 'playlist');
    } catch { /* storage unavailable */ }
  }
  /** Save soon after a real change. An empty list is only written when the user actually cleared it. */
  function queueSave(cleared = false) { if (!restored) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => void savePlaylist(cleared), 400); }
  async function restorePlaylist() {
    try {
      const db = await idb();
      const saved = await new Promise<{ name: string; file: Blob }[] | undefined>((res) => { const q = db.transaction(STORE).objectStore(STORE).get('playlist'); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); });
      if (Array.isArray(saved)) await add(saved.map((x) => new File([x.file], String(x.name))), false);
    } catch { /* nothing saved */ }
    restored = true;
  }

  // ── Window stack: drag a title bar up or down to reorder ──
  type WinId = 'main' | 'eq' | 'pl';
  let order = $state<WinId[]>(['main', 'eq', 'pl']);
  let dragWin = $state<WinId | null>(null), dragDy = $state(0);
  let dragStart = 0;
  function startStack(e: PointerEvent, id: WinId) {
    if (e.button !== 0 || (e.target as Element).closest('button, input, canvas')) return;
    dragWin = id; dragStart = e.clientY; dragDy = 0;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function moveStack(e: PointerEvent) {
    if (!dragWin) return;
    dragDy = (e.clientY - dragStart) / scale;
    const i = order.indexOf(dragWin), j = dragDy > 0 ? i + 1 : i - 1;
    const el = root?.querySelector<HTMLElement>(`[data-slot="${order[j]}"]`);
    if (!el) return;
    const h = el.getBoundingClientRect().height / scale;
    if (Math.abs(dragDy) > h / 2) { order = moveItem(order, i, j); dragStart += (j > i ? h : -h) * scale; dragDy = (e.clientY - dragStart) / scale; }
  }
  function endStack() { dragWin = null; dragDy = 0; }
  let root = $state<HTMLElement>();

  // ── Classic (.wsz) skins ──
  let classic = $state<ClassicSkin | null>(null);
  let skinInput: HTMLInputElement, urlText = $state(''), loadingSkin = $state(false);
  const DB = 'cf-retro-player', STORE = 'skin';
  const idb = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function remember(v: { name: string; buf: ArrayBuffer } | null) {
    try { const db = await idb(); const tx = db.transaction(STORE, 'readwrite'); v ? tx.objectStore(STORE).put(v, 'current') : tx.objectStore(STORE).delete('current'); } catch { /* storage unavailable */ }
  }
  async function recall() {
    try { const db = await idb(); const v = await new Promise<{ name: string; buf: ArrayBuffer } | undefined>((res) => { const q = db.transaction(STORE).objectStore(STORE).get('current'); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); if (v) await applySkin(v.buf, v.name, false); } catch { /* none saved */ }
  }
  async function applySkin(buf: ArrayBuffer, name: string, keep = true) {
    try {
      const next = await readSkin(buf, name);
      await retitleSkin(next);
      releaseSkin(classic); classic = next; builtin = false; message = '';
      if (keep) void remember({ name, buf });
    } catch (e) { message = e instanceof Error ? e.message : 'That skin could not be read.'; }
  }
  async function loadSkinFile(f: File) { loadingSkin = true; await applySkin(await f.arrayBuffer(), f.name); loadingSkin = false; skinMenu = false; }
  async function loadSkinUrl() {
    const u = urlText.trim();
    if (!skinUrlOk(u)) return void (message = 'Paste an https:// link to a .wsz skin file.');
    loadingSkin = true;
    try {
      const r = await fetch(u); if (!r.ok) throw new Error(String(r.status));
      await applySkin(await r.arrayBuffer(), decodeURIComponent(u.split('/').pop()?.split('?')[0] ?? 'Skin'));
      skinMenu = false;
    } catch { message = 'That site does not let pages load skins directly. Download the .wsz file and use “Load skin file”.'; }
    loadingSkin = false;
  }
  function useBuiltIn(name: string) { skinName = name; builtin = true; releaseSkin(classic); classic = null; void remember(null); skinMenu = false; }
  /** The classic skin that ships with the app: used until you choose something else. */
  async function loadDefault(keep = false) {
    try {
      const r = await fetch('/skins/base-2.91.wsz'); if (!r.ok) throw new Error(String(r.status));
      await applySkin(await r.arrayBuffer(), 'Classic (default)', keep);
      if (keep) void remember(null);
    } catch { /* the built-in skins still work without it */ }
    skinMenu = false;
  }
  async function startup() { if (builtin) return; await recall(); if (!classic) await loadDefault(); }
  const sprite = (sheet: string, x: number, y: number) => `background-image:url(${classic?.urls[sheet] ?? ''});background-position:-${x}px -${y}px`;
  const textCells = (t: string, n: number) => Array.from(t.toUpperCase().padEnd(n).slice(0, n), (c) => glyph(c));
  const clock4 = $derived(clockDigits(clock));
  /** The coloured bar behind an equalizer slider: 28 frames on eqmain.bmp, 14 per row. */
  const eqFill = (db: number) => { const f = Math.max(0, Math.min(27, Math.round(((db + 12) / 24) * 27))); return sprite('eqmain', 13 + (f % 14) * 15, 164 + Math.floor(f / 14) * 65); };
  const PLH = 174;
  const plRows = $derived(Math.ceil((PLH - 58) / 29));
  const visGrad = (c: CanvasRenderingContext2D, H: number) => { const g = c.createLinearGradient(0, H, 0, 0); const v = classic!.vis; [17, 14, 11, 8, 5, 2].forEach((k, i, a) => g.addColorStop(i / (a.length - 1), v[k])); return g; };
  const plColors = $derived(classic ? `--pl-n:${classic.playlist.normal};--pl-c:${classic.playlist.current};--pl-bg:${classic.playlist.normalBg};--pl-sel:${classic.playlist.selectedBg};--pl-font:${classic.playlist.font}` : '');
  
  // ── Keys and lifecycle ──
  function key(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest('input:not([type=range]),select,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const acts: Record<string, () => void> = { z: () => step(-1), x: () => play(), c: pause, v: stop, b: () => step(1), ' ': () => (status === 'stopped' ? play() : pause()), arrowleft: () => audio && (audio.currentTime = Math.max(0, audio.currentTime - 5)), arrowright: () => audio && (audio.currentTime = Math.min(duration, audio.currentTime + 5)), arrowup: () => (volume = Math.min(1, volume + 0.05)), arrowdown: () => (volume = Math.max(0, volume - 0.05)) };
    if (acts[k]) { e.preventDefault(); acts[k](); }
  }
  onMount(() => { load(); void startup(); void restorePlaylist(); marqueeTimer = setInterval(() => (marquee += 1), 220); });
  onDestroy(() => { releaseSkin(classic); cancelAnimationFrame(raf); clearInterval(marqueeTimer); audio?.pause(); tracks.forEach((t) => URL.revokeObjectURL(t.url)); void ctx?.close(); });
  const scroll = $derived(title.length > 28 ? (title + '   ***   ').repeat(2).slice(marquee % (title.length + 9)).slice(0, 28) : title);
  const preset = (name: string) => { gains = EQ_PRESETS[name].slice(); presetMenu = false; };
</script>

<svelte:window onkeydown={key} />
<div class="rp" bind:this={root} style="{cssVars};{plColors};zoom:{scale}" role="application" aria-label="Retro audio player" ondragover={(e) => e.preventDefault()} ondrop={onDrop}>
  <audio bind:this={audio} ontimeupdate={() => !seeking && (time = audio.currentTime)} onloadedmetadata={() => { duration = Number.isFinite(audio.duration) ? audio.duration : 0; seekValue = 0; }} onended={ended}></audio>
  <input bind:this={fileInput} type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus" multiple hidden onchange={(e) => { if (e.currentTarget.files) void add(e.currentTarget.files); e.currentTarget.value = ''; }} />
  <input bind:this={folderInput} type="file" webkitdirectory hidden onchange={(e) => { if (e.currentTarget.files) void add(e.currentTarget.files); e.currentTarget.value = ''; }} />
  <input bind:this={skinInput} type="file" accept=".wsz,.zip,application/zip" hidden onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void loadSkinFile(f); e.currentTarget.value = ''; }} />

  {#snippet skinMenuList()}
    <ul class="menu" role="menu" aria-label="Skins">
      <li class="hd">Size</li>
      <li class="sizes">{#each [1, 1.5, 1.75, 2, 3] as z (z)}<button class="tog" aria-pressed={scale === z} onclick={() => (scale = z)}>{z}×</button>{/each}</li>
      <li class="hd">Built-in skins</li>
      {#each SKINS as s (s.name)}
        <li><button role="menuitemradio" aria-checked={!classic && skinName === s.name} onclick={() => useBuiltIn(s.name)}><i style="background:linear-gradient(135deg,{s.vars['--rp-frame']} 50%,{s.vars['--rp-lcd-fg']} 50%)"></i>{s.name}</button></li>
      {/each}
      <li class="hd">Classic .wsz skins</li>
      {#if classic}<li><button role="menuitemradio" aria-checked="true" onclick={() => (skinMenu = false)}><i class="wsz"></i>{classic.name}</button></li>{/if}
      <li><button role="menuitemradio" aria-checked={!!classic && classic.name === 'Classic (default)'} onclick={() => loadDefault(true)}>Classic (default)</button></li>
      <li><button role="menuitem" disabled={loadingSkin} onclick={() => skinInput.click()}>Load skin file…</button></li>
      <li class="url"><input type="url" placeholder="https://…/skin.wsz" aria-label="Skin address" bind:value={urlText} onkeydown={(e) => e.key === 'Enter' && loadSkinUrl()} /><button class="tog" onclick={loadSkinUrl} disabled={loadingSkin}>GO</button></li>
      <li><a role="menuitem" href="https://skins.webamp.org/" target="_blank" rel="noopener noreferrer">Browse skins.webamp.org ↗</a></li>
    </ul>
  {/snippet}

  {#snippet mainWin()}
    {#if classic}
      <section class="win cmain" aria-label="Player" style="background-image:url({classic.urls.main});{shade || minimized ? 'height:14px;overflow:hidden' : ''}">
        <div class="ctitle" style={sprite('titlebar', 27, 0)} onpointerdown={(e) => startStack(e, 'main')} onpointermove={moveStack} onpointerup={endStack} onpointercancel={endStack} role="presentation"></div>
        <button class="c" style="left:6px;top:3px;width:9px;height:9px;{sprite('titlebar', 0, 0)}" aria-label="Skins" aria-expanded={skinMenu} onclick={() => (skinMenu = !skinMenu)}></button>
        <button class="c" style="left:244px;top:3px;width:9px;height:9px;{sprite('titlebar', 9, 0)}" aria-label="Minimize: show only the title bar" aria-pressed={minimized} onclick={() => (minimized = !minimized)}></button>
        <button class="c" style="left:254px;top:3px;width:9px;height:9px" aria-label="Shade: compact view" aria-pressed={shade} onclick={() => (shade = !shade)}></button>
        <button class="c" style="left:264px;top:3px;width:9px;height:9px;{sprite('titlebar', 18, 0)}" aria-label="Close player" onclick={() => { stop(); closed = true; }}></button>
        {#if skinMenu}{@render skinMenuList()}{/if}
        {#if !shade && !minimized}
          <button class="c" style="left:253px;top:91px;width:20px;height:20px" aria-label="About this player" aria-expanded={about} onclick={showAbout}></button>
          {#if about}<div class="c about" role="dialog" aria-label="About"><b>Retro Player</b><span>Z previous · X play · C pause · V stop · B next</span><span>Space play/pause · ←/→ seek · ↑/↓ volume</span><span>Click the clock to switch elapsed/remaining. Click the analyser to change it. Drag title bars to reorder the windows.</span><button class="tog" onclick={showAbout}>OK</button></div>{/if}
          <div class="c noevt" style="left:26px;top:28px;width:9px;height:9px;{sprite('playpaus', status === 'playing' ? 0 : status === 'paused' ? 9 : 18, 0)}"></div>
          {#if remaining}<div class="c noevt minus" style="left:36px;top:32px"></div>{/if}
          {#each clock4 as d, i (i)}<button class="c dig" aria-label="Time, click to switch elapsed and remaining" style="left:{[48, 60, 78, 90][i]}px;top:26px;width:9px;height:13px;{sprite('numbers', d * 9, 0)}" onclick={() => (remaining = !remaining)}></button>{/each}
          <button class="c" style="left:24px;top:43px;width:76px;height:16px" aria-label="Visualisation: click to change" onclick={() => (viz = viz === 'bars' ? 'scope' : viz === 'scope' ? 'off' : 'bars')}><canvas bind:this={canvas} width="76" height="16"></canvas></button>
          <div class="c noevt txt" style="left:111px;top:24px;width:154px;height:6px">{#each textCells(scroll, 31) as g, i (i)}<i style="left:{i * 5}px;{sprite('text', g[0] * 5, g[1] * 6)}"></i>{/each}</div>
          <div class="c noevt txt" style="left:111px;top:43px;width:15px;height:6px">{#each textCells(kbps ? String(kbps) : '', 3) as g, i (i)}<i style="left:{i * 5}px;{sprite('text', g[0] * 5, g[1] * 6)}"></i>{/each}</div>
          <div class="c noevt txt" style="left:156px;top:43px;width:10px;height:6px">{#each textCells(ctx ? String(Math.round(ctx.sampleRate / 1000)) : '', 2) as g, i (i)}<i style="left:{i * 5}px;{sprite('text', g[0] * 5, g[1] * 6)}"></i>{/each}</div>
          <div class="c noevt" style="left:212px;top:41px;width:27px;height:12px;{sprite('monoster', 29, 12)}"></div>
          <div class="c noevt" style="left:239px;top:41px;width:29px;height:12px;{sprite('monoster', 0, status === 'stopped' ? 12 : 0)}"></div>
          <div class="c slider" style="left:107px;top:57px;width:68px;height:13px;{sprite('volume', 0, volumeFrame(volume) * 15)}"><i style="left:{thumbX(volume, 68, 14)}px;top:1px;width:14px;height:11px;{sprite('volume', 15, 422)}"></i><input type="range" min="0" max="1" step="0.01" bind:value={volume} aria-label="Volume" /></div>
          <div class="c slider" style="left:177px;top:57px;width:38px;height:13px;{sprite('balance', 9, balanceFrame(balance) * 15)}"><i style="left:{thumbX((balance + 1) / 2, 38, 14)}px;top:1px;width:14px;height:11px;{sprite('balance', 15, 422)}"></i><input type="range" min="-1" max="1" step="0.05" bind:value={balance} aria-label="Balance" ondblclick={() => (balance = 0)} /></div>
          <button class="c tgl" style="left:219px;top:58px;width:23px;height:12px;{sprite('shufrep', 0, showEq ? 73 : 61)}" aria-pressed={showEq} aria-label="Equalizer" onclick={() => (showEq = !showEq)}></button>
          <button class="c tgl" style="left:242px;top:58px;width:23px;height:12px;{sprite('shufrep', 23, showPl ? 73 : 61)}" aria-pressed={showPl} aria-label="Playlist" onclick={() => (showPl = !showPl)}></button>
          <div class="c slider" style="left:16px;top:72px;width:248px;height:10px;{sprite('posbar', 0, 0)}">{#if duration}<i style="left:{thumbX(shown / duration, 248, 29)}px;top:0;width:29px;height:10px;{sprite('posbar', seeking ? 278 : 248, 0)}"></i>{/if}<input type="range" min="0" max={duration || 1} step="0.1" value={shown} disabled={!duration} aria-label="Seek" oninput={(e) => { seeking = true; seekValue = Number(e.currentTarget.value); }} onchange={seekCommit} /></div>
          {#each [[16, 0, 'Previous', () => step(-1)], [39, 23, 'Play', () => play()], [62, 46, 'Pause', pause], [85, 69, 'Stop', stop], [108, 92, 'Next', () => step(1)]] as [x, sx, name, fn] (name)}
            <button class="c cb" style="left:{x}px;top:88px;width:23px;height:18px;--sx:{sx};{sprite('cbuttons', sx as number, 0)}" aria-label={name as string} onclick={fn as () => void}></button>
          {/each}
          <button class="c cb" style="left:136px;top:89px;width:22px;height:16px;--sx:114;--py:16;{sprite('cbuttons', 114, 0)}" aria-label="Open files" onclick={eject}></button>
          <button class="c tgl" style="left:164px;top:89px;width:47px;height:15px;{sprite('shufrep', 28, shuffle ? 30 : 0)}" aria-pressed={shuffle} aria-label="Shuffle" onclick={() => (shuffle = !shuffle)}></button>
          <button class="c tgl" style="left:210px;top:89px;width:28px;height:15px;{sprite('shufrep', 0, repeat !== 'off' ? 30 : 0)}" aria-pressed={repeat !== 'off'} aria-label="Repeat: {repeat}" title="Repeat: {repeat}" onclick={cycleRepeat}></button>
        {/if}
      </section>
    {:else}
      <section class="win main" aria-label="Player">
        <header class="bar" onpointerdown={(e) => startStack(e, 'main')} onpointermove={moveStack} onpointerup={endStack} onpointercancel={endStack}><span class="grip"></span><b>RETRO PLAYER</b><span class="grip"></span>
          <button class="tb" title="Skins" aria-label="Choose a skin" aria-expanded={skinMenu} onclick={() => (skinMenu = !skinMenu)}>S</button>
          <button class="tb" title="Window shade" aria-label="Toggle compact view" aria-pressed={shade} onclick={() => (shade = !shade)}>–</button>
        </header>
        {#if skinMenu}{@render skinMenuList()}{/if}
        {#if shade || minimized}
          <div class="shade"><span class="lcdtxt">{fmtTime(clock)}</span><span class="marq">{scroll}</span></div>
        {:else}
          <div class="body">
            <div class="lcd left">
              <button class="clock" aria-label="Time display, click to switch between elapsed and remaining" onclick={() => (remaining = !remaining)}>
                <span class="sign">{remaining ? '-' : ''}</span>
                {#each digits as d, i (i)}
                  {#if i === 2}<span class="colon"><i></i><i></i></span>{/if}
                  <svg viewBox="0 0 10 18" class="dg" aria-hidden="true">{#each Object.entries(SEGS) as [n, r] (n)}<rect x={r[0]} y={r[1]} width={r[2]} height={r[3]} rx="0.7" class:on={SEG[d].includes(n)} />{/each}</svg>
                {/each}
              </button>
              <button class="viz" aria-label="Visualisation: click to change" onclick={() => (viz = viz === 'bars' ? 'scope' : viz === 'scope' ? 'off' : 'bars')}><canvas bind:this={canvas} width="76" height="16"></canvas></button>
              <div class="state" aria-hidden="true"><span class:on={status === 'playing'}>▶</span><span class:on={status === 'paused'}>❚❚</span><span class:on={status === 'stopped'}>■</span></div>
            </div>
            <div class="lcd right">
              <div class="marq" role="status" aria-live="off">{scroll}</div>
              <div class="info"><span>{kbps || '---'}<small>kbps</small></span><span>{ctx ? Math.round(ctx.sampleRate / 1000) : '--'}<small>khz</small></span><span class="on">{status === 'stopped' ? '' : 'stereo'}</span></div>
              <div class="sliders">
                <input class="vol" type="range" min="0" max="1" step="0.01" bind:value={volume} aria-label="Volume" />
                <input class="bal" type="range" min="-1" max="1" step="0.05" bind:value={balance} aria-label="Balance" ondblclick={() => (balance = 0)} />
                <button class="tog" aria-pressed={showEq} onclick={() => (showEq = !showEq)}>EQ</button>
                <button class="tog" aria-pressed={showPl} onclick={() => (showPl = !showPl)}>PL</button>
              </div>
            </div>
          </div>
          <input class="seek" type="range" min="0" max={duration || 1} step="0.1" value={shown} disabled={!duration} aria-label="Seek" oninput={(e) => { seeking = true; seekValue = Number(e.currentTarget.value); }} onchange={seekCommit} />
          <div class="deck">
            <button class="t" aria-label="Previous" title="Previous (Z)" onclick={() => step(-1)}><svg viewBox="0 0 12 10"><path d="M1 0h2v10H1zM11 0v10L4 5z" /></svg></button>
            <button class="t" aria-label="Play" title="Play (X)" onclick={() => play()}><svg viewBox="0 0 12 10"><path d="M2 0l9 5-9 5z" /></svg></button>
            <button class="t" aria-label="Pause" title="Pause (C)" onclick={pause}><svg viewBox="0 0 12 10"><path d="M2 0h3v10H2zM7 0h3v10H7z" /></svg></button>
            <button class="t" aria-label="Stop" title="Stop (V)" onclick={stop}><svg viewBox="0 0 12 10"><path d="M2 1h8v8H2z" /></svg></button>
            <button class="t" aria-label="Next" title="Next (B)" onclick={() => step(1)}><svg viewBox="0 0 12 10"><path d="M9 0h2v10H9zM1 0l7 5-7 5z" /></svg></button>
            <button class="t" aria-label="Open files" title="Open files" onclick={eject}><svg viewBox="0 0 12 10"><path d="M6 0l6 6H0zM0 8h12v2H0z" /></svg></button>
            <span class="gap"></span>
            <button class="tog wide" aria-pressed={shuffle} onclick={() => (shuffle = !shuffle)}>SHUFFLE</button>
            <button class="tog" aria-pressed={repeat !== 'off'} title="Repeat: off, all, one" onclick={cycleRepeat}>{repeat === 'one' ? '↻1' : '↻'}</button>
          </div>
        {/if}
      </section>
    {/if}
  {/snippet}

  {#snippet eqWin()}
    {#if classic?.urls.eqmain}
      <section class="win ceq" aria-label="Equalizer" style="background-image:url({classic.urls.eqmain});{eqShade ? 'height:14px;overflow:hidden' : ''}">
        <button class="c" style="left:254px;top:3px;width:9px;height:9px" aria-label="Shade the equalizer" aria-pressed={eqShade} onclick={() => (eqShade = !eqShade)}></button>
        <button class="c" style="left:264px;top:3px;width:9px;height:9px" aria-label="Close the equalizer" onclick={() => (showEq = false)}></button>
        <div class="ctitle" style={sprite('eqmain', 0, 134)} onpointerdown={(e) => startStack(e, 'eq')} onpointermove={moveStack} onpointerup={endStack} onpointercancel={endStack} role="presentation"></div>
        <button class="c" style="left:14px;top:18px;width:26px;height:12px;{sprite('eqmain', eqOn ? 69 : 10, 119)}" aria-pressed={eqOn} aria-label="Equalizer on" onclick={() => (eqOn = !eqOn)}></button>
        <button class="c" style="left:39px;top:18px;width:32px;height:12px;{sprite('eqmain', eqAuto ? 94 : 35, 119)}" aria-pressed={eqAuto} aria-label="Auto" onclick={() => (eqAuto = !eqAuto)}></button>
        <svg class="c noevt" style="left:86px;top:17px" width="113" height="19" viewBox="0 0 113 19" aria-hidden="true"><polyline fill="none" stroke="#e8d84a" stroke-width="1" points={[preamp, ...gains].slice(1).map((g, i) => `${Math.round((i / 9) * 112)},${Math.round(9 - (g / 12) * 8)}`).join(' ')} /></svg>
        <button class="c" style="left:217px;top:18px;width:44px;height:12px;{sprite('eqmain', 224, 164)}" aria-label="Presets" aria-expanded={presetMenu} onclick={() => (presetMenu = !presetMenu)}></button>
        {#if presetMenu}<ul class="menu" role="menu" style="top:32px;left:150px;right:auto">{#each Object.keys(EQ_PRESETS) as p (p)}<li><button role="menuitem" onclick={() => preset(p)}>{p}</button></li>{/each}</ul>{/if}
        {#each [{ x: 21, v: preamp, label: 'Preamp', set: (n: number) => (preamp = n) }, ...EQ_BANDS.map((_, i) => ({ x: 78 + i * 18, v: gains[i], label: EQ_LABELS[i] + ' Hz', set: (n: number) => (gains[i] = n) }))] as b (b.label)}
          <div class="c vsl" style="left:{b.x}px;top:38px;width:14px;height:63px;{eqFill(b.v)}"><i style="left:1px;top:{Math.round((1 - (b.v + 12) / 24) * 52)}px;width:11px;height:11px;{sprite('eqmain', 0, 164)}"></i>
            <input type="range" min="-12" max="12" step="0.5" value={b.v} oninput={(e) => b.set(clampDb(e.currentTarget.value))} aria-label="{b.label} gain" ondblclick={() => b.set(0)} /></div>
        {/each}
      </section>
    {:else}
      <section class="win eq" aria-label="Equalizer">
        <header class="bar" onpointerdown={(e) => startStack(e, 'eq')} onpointermove={moveStack} onpointerup={endStack} onpointercancel={endStack}><span class="grip"></span><b>EQUALIZER</b><span class="grip"></span></header>
        <div class="eqbody">
          <div class="eqctl">
            <button class="tog" aria-pressed={eqOn} onclick={() => (eqOn = !eqOn)}>ON</button>
            <div class="presets"><button class="tog wide" aria-haspopup="menu" aria-expanded={presetMenu} onclick={() => (presetMenu = !presetMenu)}>PRESETS</button>
              {#if presetMenu}<ul class="menu up" role="menu">{#each Object.keys(EQ_PRESETS) as p (p)}<li><button role="menuitem" onclick={() => preset(p)}>{p}</button></li>{/each}</ul>{/if}</div>
          </div>
          <div class="bands">
            <label class="band pre"><input type="range" min="-12" max="12" step="0.5" bind:value={preamp} aria-label="Preamp" ondblclick={() => (preamp = 0)} /><span>PRE</span></label>
            <span class="rule" aria-hidden="true"></span>
            {#each EQ_BANDS as _, i (i)}
              <label class="band"><input type="range" min="-12" max="12" step="0.5" value={gains[i]} oninput={(e) => (gains[i] = clampDb(e.currentTarget.value))} aria-label="{EQ_LABELS[i]} Hz gain" ondblclick={() => (gains[i] = 0)} /><span>{EQ_LABELS[i]}</span></label>
            {/each}
          </div>
        </div>
      </section>
    {/if}
  {/snippet}

  {#snippet plWin()}
    {#if classic?.urls.pledit}
      <section class="win cpl" aria-label="Playlist" style="height:{plShade ? 20 : PLH}px">
        <button class="c" style="left:254px;top:5px;width:9px;height:9px;z-index:2" aria-label="Shade the playlist" aria-pressed={plShade} onclick={() => (plShade = !plShade)}></button>
        <button class="c" style="left:264px;top:5px;width:9px;height:9px;z-index:2" aria-label="Close the playlist" onclick={() => (showPl = false)}></button>
        <div class="ctop" onpointerdown={(e) => startStack(e, 'pl')} onpointermove={moveStack} onpointerup={endStack} onpointercancel={endStack} role="presentation">
          <i style="left:0;width:25px;height:20px;{sprite('pledit', 0, 0)}"></i>
          {#each Array(9) as _, k (k)}<i style="left:{25 + k * 25}px;width:25px;height:20px;{sprite('pledit', 127, 0)}"></i>{/each}
          <i style="left:87px;width:100px;height:20px;{sprite('pledit', 26, 0)}"></i>
          <i style="right:0;width:25px;height:20px;{sprite('pledit', 153, 0)}"></i>
        </div>
        {#each Array(plRows) as _, k (k)}
          <i class="c noevt" style="left:0;top:{20 + k * 29}px;width:12px;height:29px;{sprite('pledit', 0, 42)}"></i>
          <i class="c noevt" style="right:0;top:{20 + k * 29}px;width:20px;height:29px;{sprite('pledit', 31, 42)}"></i>
        {/each}
        <ol class="list" style="left:12px;right:20px;top:20px;bottom:38px">
          {#each tracks as t, i (t.id)}
            <li class:cur={i === current} class:sel={i === selected} draggable="true" ondragstart={() => (dragFrom = i)} ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.stopPropagation(); e.preventDefault(); tracks = moveItem(tracks, dragFrom, i); if (current === dragFrom) current = i; queueSave(); }}>
              <button onclick={() => (selected = i)} ondblclick={() => play(i)} aria-label="Track {i + 1}: {t.title}"><span class="n">{i + 1}.</span><span class="ti">{t.title}</span><span class="d">{t.dur ? fmtTime(t.dur) : ''}</span></button>
            </li>
          {:else}
            <li class="empty">Drop audio files here, or press ADD.</li>
          {/each}
        </ol>
        <div class="c noevt" style="left:0;bottom:0;width:125px;height:38px;{sprite('pledit', 0, 72)}"></div>
        <div class="c noevt" style="right:0;bottom:0;width:150px;height:38px;{sprite('pledit', 126, 72)}"></div>
        {#each [['Add files', 11, () => fileInput.click()], ['Remove selected', 40, () => selected >= 0 && remove(selected)], ['Sort', 69, sort], ['Clear', 98, clear]] as [name, x, fn] (name)}
          <button class="c" style="left:{x}px;bottom:8px;width:25px;height:18px" aria-label={name as string} title={name as string} onclick={fn as () => void}></button>
        {/each}
        {#each [['Previous', () => step(-1)], ['Play', () => play()], ['Pause', pause], ['Stop', stop], ['Next', () => step(1)], ['Open files', eject]] as [name, fn], i (name)}
          <button class="c" style="left:{133 + i * 8}px;bottom:6px;width:8px;height:9px" aria-label={name as string} title={name as string} onclick={fn as () => void}></button>
        {/each}
        <button class="c" style="left:227px;bottom:8px;width:25px;height:22px" aria-label="List options" aria-expanded={listMenu} onclick={() => (listMenu = !listMenu)}></button>
        {#if listMenu}<ul class="menu up" role="menu" style="left:150px;bottom:34px;top:auto;right:auto"><li><button role="menuitem" onclick={() => { sort(); listMenu = false; }}>Sort by title</button></li><li><button role="menuitem" onclick={() => { reverse(); listMenu = false; }}>Reverse list</button></li><li><button role="menuitem" onclick={() => { randomize(); listMenu = false; }}>Randomize list</button></li><li><button role="menuitem" onclick={() => { clear(); listMenu = false; }}>Clear list</button></li></ul>{/if}
        <button class="c" style="left:256px;bottom:42px;width:12px;height:8px" aria-label="Scroll up" onclick={() => scrollList(-52)}></button>
        <button class="c" style="left:256px;bottom:33px;width:12px;height:8px" aria-label="Scroll down" onclick={() => scrollList(52)}></button>
        <div class="c noevt txt" style="left:{275 - 150 + 15}px;bottom:21px;width:90px;height:6px">{#each textCells(`${fmtTime(shown)}/${fmtTime(total)}`, 18) as g, i (i)}<i style="left:{i * 5}px;{sprite('text', g[0] * 5, g[1] * 6)}"></i>{/each}</div>
      </section>
    {:else}
    <section class="win pl" class:classic aria-label="Playlist">
      <header class="bar" onpointerdown={(e) => startStack(e, 'pl')} onpointermove={moveStack} onpointerup={endStack} onpointercancel={endStack}><span class="grip"></span><b>PLAYLIST</b><span class="grip"></span></header>
      <ol class="list">
        {#each tracks as t, i (t.id)}
          <li class:cur={i === current} class:sel={i === selected} draggable="true" ondragstart={() => (dragFrom = i)} ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.stopPropagation(); e.preventDefault(); tracks = moveItem(tracks, dragFrom, i); if (current === dragFrom) current = i; queueSave(); }}>
            <button onclick={() => (selected = i)} ondblclick={() => play(i)} aria-label="Track {i + 1}: {t.title}"><span class="n">{i + 1}.</span><span class="ti">{t.title}</span><span class="d">{t.dur ? fmtTime(t.dur) : ''}</span></button>
          </li>
        {:else}
          <li class="empty">Drop audio files here, or use +FILE.</li>
        {/each}
      </ol>
      <footer class="plbar">
        <button class="tog" onclick={() => fileInput.click()}>+FILE</button>
        <button class="tog" onclick={() => folderInput.click()}>+DIR</button>
        <button class="tog" disabled={selected < 0} onclick={() => remove(selected)}>–</button>
        <button class="tog" disabled={tracks.length < 2} onclick={sort}>SORT</button>
        <button class="tog" disabled={!tracks.length} onclick={clear}>CLEAR</button>
        <span class="tot">{tracks.length} · {fmtTime(total)}</span>
      </footer>
    </section>
    {/if}
  {/snippet}

  {#if closed}<button class="reopen" onclick={() => (closed = false)}>▶ Open Retro Player</button>{:else}{#each order as id (id)}
    {#if (id === 'main') || (id === 'eq' && showEq && !shade && !minimized) || (id === 'pl' && showPl && !shade && !minimized)}
      <div class="slot" class:lifted={dragWin === id} data-slot={id} style={dragWin === id ? `transform:translateY(${dragDy}px)` : ''}>
        {#if id === 'main'}{@render mainWin()}{:else if id === 'eq'}{@render eqWin()}{:else}{@render plWin()}{/if}
      </div>
    {/if}
  {/each}
  {/if}
  <p class="hint">Drag a window's title bar up or down to reorder the stack. {classic ? 'Skin: ' + classic.name + '.' : ''}</p>
  {#if message}<p class="msg" role="status">{message}</p>{/if}
</div>

<style>
  /* The app styles every button; the player draws its own, so start from nothing (low specificity, then ours wins). */
  :where(.rp) button { all: unset; box-sizing: border-box; cursor: pointer; }
  :where(.rp) a { color: inherit; }
  .rp { --w: 275px; width: var(--w); display: flex; flex-direction: column; gap: 0; user-select: none; font: 10px/1.2 'Arial Narrow', Arial, sans-serif; color: var(--rp-text); }
  .win { position: relative; background: linear-gradient(180deg, var(--rp-frame), var(--rp-frame2)); border: 1px solid var(--rp-dark); box-shadow: inset 1px 1px 0 var(--rp-light), inset -1px -1px 0 var(--rp-dark); }
  .bar { display: flex; align-items: center; gap: 4px; height: 14px; padding: 0 3px; background: linear-gradient(180deg, var(--rp-light), var(--rp-frame) 55%, var(--rp-frame2)); border-bottom: 1px solid var(--rp-dark); }
  .bar b { font-size: 9px; letter-spacing: 0.18em; color: var(--rp-text); text-shadow: 0 1px 0 var(--rp-dark); }
  .grip { flex: 1; height: 6px; background: repeating-linear-gradient(180deg, var(--rp-light) 0 1px, var(--rp-dark) 1px 2px); opacity: 0.55; }
  .bar .grip:first-child { max-width: 28px; }
  .tb { width: 15px; height: 10px; padding: 0; font: 700 7px/1 Arial, sans-serif; color: var(--rp-text); background: linear-gradient(180deg, var(--rp-btn1), var(--rp-btn2)); border: 1px solid var(--rp-dark); border-radius: 1px; cursor: pointer; }
  .tb[aria-pressed='true'] { color: var(--rp-accent); }
  .body { display: grid; grid-template-columns: 99px 1fr; gap: 4px; padding: 5px 6px 3px; }
  .lcd { background: var(--rp-lcd); border: 1px solid var(--rp-dark); box-shadow: inset 0 0 0 1px #0006, 0 1px 0 var(--rp-light); color: var(--rp-lcd-fg); }
  .left { display: flex; flex-direction: column; align-items: center; padding: 4px 3px 3px; gap: 3px; height: 53px; box-sizing: border-box; position: relative; }
  .clock { display: flex; align-items: center; gap: 1px; background: none; border: 0; padding: 0; cursor: pointer; height: 20px; }
  .sign { width: 5px; font-size: 12px; text-align: right; color: var(--rp-lcd-fg); }
  .dg { width: 10px; height: 18px; } .dg rect { fill: var(--rp-lcd-dim); } .dg rect.on { fill: var(--rp-lcd-fg); filter: drop-shadow(0 0 1.5px var(--rp-lcd-fg)); }
  .colon { display: flex; flex-direction: column; gap: 6px; margin: 0 1px; } .colon i { width: 2px; height: 2px; background: var(--rp-lcd-fg); }
  .viz { background: none; border: 0; padding: 0; cursor: pointer; } .viz canvas { width: 76px; height: 16px; display: block; }
  .state { position: absolute; left: 3px; top: 2px; display: flex; flex-direction: column; font-size: 6px; gap: 1px; } .state span { color: var(--rp-lcd-dim); } .state .on { color: var(--rp-lcd-fg); }
  .right { padding: 3px 4px; display: flex; flex-direction: column; gap: 3px; height: 53px; box-sizing: border-box; min-width: 0; }
  .marq { font: 9px/12px ui-monospace, 'Courier New', monospace; white-space: pre; overflow: hidden; text-overflow: clip; background: #0005; padding: 0 2px; letter-spacing: 0.02em; }
  .info { display: flex; gap: 8px; font: 8px ui-monospace, monospace; } .info small { font-size: 6px; margin-left: 1px; color: var(--rp-lcd-dim); } .info .on { margin-left: auto; }
  .sliders { display: flex; align-items: center; gap: 4px; margin-top: auto; }
  .seek { display: block; width: calc(100% - 12px); margin: 0 6px 3px; }
  .deck { display: flex; align-items: center; gap: 2px; padding: 0 6px 6px; }
  .t { width: 23px; height: 18px; padding: 0; display: grid; place-items: center; background: linear-gradient(180deg, var(--rp-btn1), var(--rp-btn2)); border: 1px solid var(--rp-dark); border-radius: 2px; box-shadow: inset 1px 1px 0 var(--rp-light); cursor: pointer; }
  .t svg { width: 11px; height: 9px; fill: var(--rp-text); } .t:active { box-shadow: inset 1px 1px 2px var(--rp-dark); transform: translateY(0.5px); } .t:hover svg { fill: var(--rp-accent); }
  .gap { flex: 1; }
  .tog { height: 12px; padding: 0 5px; font: 700 7px/1 Arial, sans-serif; letter-spacing: 0.05em; color: var(--rp-text); background: linear-gradient(180deg, var(--rp-btn1), var(--rp-btn2)); border: 1px solid var(--rp-dark); border-radius: 2px; box-shadow: inset 1px 1px 0 var(--rp-light); cursor: pointer; }
  .tog.wide { padding: 0 8px; } .tog[aria-pressed='true'] { color: var(--rp-lcd-fg); box-shadow: inset 0 0 4px var(--rp-lcd-fg); } .tog:disabled { opacity: 0.45; cursor: default; }
  button:focus-visible, input:focus-visible { outline: 1px solid var(--rp-accent); outline-offset: 1px; }
  .shade { display: flex; gap: 8px; align-items: center; padding: 3px 6px; background: var(--rp-lcd); color: var(--rp-lcd-fg); margin: 3px; border: 1px solid var(--rp-dark); } .shade .lcdtxt { font: 700 12px ui-monospace, monospace; }

  input[type='range'] { -webkit-appearance: none; appearance: none; background: transparent; margin: 0; height: 10px; cursor: pointer; }
  input[type='range']::-webkit-slider-runnable-track { height: 5px; background: linear-gradient(180deg, var(--rp-dark), var(--rp-lcd)); border: 1px solid var(--rp-dark); border-radius: var(--r-s, 3px); box-shadow: 0 1px 0 var(--rp-light); }
  input[type='range']::-moz-range-track { height: 5px; background: linear-gradient(180deg, var(--rp-dark), var(--rp-lcd)); border: 1px solid var(--rp-dark); border-radius: var(--r-s, 3px); }
  input[type='range']::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 9px; margin-top: -3px; border-radius: 2px; border: 1px solid var(--rp-dark); background: linear-gradient(180deg, var(--rp-light), var(--rp-btn2)); box-shadow: inset 1px 1px 0 #fff4; }
  input[type='range']::-moz-range-thumb { width: 10px; height: 8px; border-radius: 2px; border: 1px solid var(--rp-dark); background: linear-gradient(180deg, var(--rp-light), var(--rp-btn2)); }
  input:disabled { opacity: 0.5; cursor: default; }
  .vol { width: 56px; } .bal { width: 32px; }

  .eqbody { display: flex; gap: 6px; padding: 6px; } .eqctl { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
  .bands { display: flex; align-items: flex-end; gap: 3px; flex: 1; justify-content: space-between; background: var(--rp-lcd); border: 1px solid var(--rp-dark); padding: 5px 5px 2px; }
  .band { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 7px; color: var(--rp-lcd-fg); }
  .band input[type='range'] { writing-mode: vertical-lr; direction: rtl; width: 10px; height: 50px; }
  .band input[type='range']::-webkit-slider-runnable-track { width: 5px; height: auto; }
  .band input[type='range']::-webkit-slider-thumb { width: 10px; height: 8px; margin-top: 0; margin-left: -3px; }
  .rule { width: 1px; align-self: stretch; background: var(--rp-lcd-dim); }

  .pl .list { list-style: none; margin: 4px 6px 0; padding: 0; height: 112px; overflow-y: auto; background: var(--rp-lcd); border: 1px solid var(--rp-dark); font: 9px/1.5 Arial, sans-serif; scrollbar-width: thin; }
  .pl .list li button { display: flex; width: 100%; gap: 4px; padding: 0 3px; text-align: left; background: none; border: 0; color: var(--rp-lcd-fg); font: inherit; cursor: pointer; }
  .pl .list li.sel button { background: color-mix(in srgb, var(--rp-lcd-fg) 22%, transparent); } .pl .list li.cur button { color: var(--rp-text); font-weight: 700; }
  .pl .ti { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .pl .n, .pl .d { flex: none; }
  .list .empty { color: var(--rp-lcd-dim); padding: 6px; }
  .plbar { display: flex; gap: 2px; align-items: center; padding: 4px 6px 5px; } .tot { margin-left: auto; font: 8px ui-monospace, monospace; }

  .menu { position: absolute; z-index: 5; top: 16px; right: 3px; list-style: none; margin: 0; padding: 2px; min-width: 100px; background: var(--rp-frame2); border: 1px solid var(--rp-dark); box-shadow: 0 6px 14px #0008; }
  .menu.up { top: auto; bottom: 14px; left: 0; right: auto; max-height: 160px; overflow: auto; }
  .menu button { display: flex; align-items: center; gap: 6px; width: 100%; background: none; border: 0; padding: 3px 6px; color: var(--rp-text); font: 10px Arial, sans-serif; text-align: left; cursor: pointer; }
  .menu button:hover, .menu button[aria-checked='true'] { background: color-mix(in srgb, var(--rp-accent) 22%, transparent); }
  .menu i { width: 10px; height: 10px; border: 1px solid var(--rp-dark); } .presets { position: relative; }
  .msg { margin: 6px 0 0; font: 8px/1.3 system-ui, sans-serif; color: var(--rp-accent); }

  .slot { position: relative; } .slot.lifted { z-index: 10; filter: drop-shadow(0 8px 12px #000a); } .slot.lifted :global(.bar), .slot.lifted :global(.ctitle) { cursor: grabbing; }
  .bar, .ctitle { cursor: grab; touch-action: none; }
  .hint { margin: 6px 0 0; font: 8px/1.3 system-ui, sans-serif; color: var(--muted, #8a94a3); max-width: 275px; }
  .menu .hd { font: 700 8px Arial, sans-serif; letter-spacing: 0.1em; text-transform: uppercase; color: var(--rp-lcd-fg); padding: 4px 6px 1px; opacity: 0.8; }
  .menu li.url { display: flex; gap: 3px; padding: 2px; } .menu li.url input { flex: 1; min-width: 0; font: 10px Arial, sans-serif; background: var(--rp-lcd); color: var(--rp-lcd-fg); border: 1px solid var(--rp-dark); padding: 2px 4px; }
  .menu a { display: block; padding: 3px 6px; color: var(--rp-text); font: 10px Arial, sans-serif; text-decoration: none; } .menu a:hover { background: color-mix(in srgb, var(--rp-accent) 22%, transparent); }
  .menu i.wsz { background: repeating-linear-gradient(45deg, #888 0 2px, #444 2px 4px); }
  .menu { width: 170px; } .menu li.sizes { display: flex; gap: 3px; padding: 2px 4px 4px; } .menu li.sizes .tog { flex: 1; height: 16px; font-size: 9px; text-align: center; display: grid; place-items: center; }

  /* Classic skins: everything is a sprite placed at the skin's own coordinates */
  .cmain, .ceq { width: 275px; height: 116px; background-repeat: no-repeat; background-color: #000; image-rendering: pixelated; border: 0; box-shadow: none; padding: 0; }
  .cmain *, .ceq * { image-rendering: pixelated; }
  .ctitle { position: absolute; left: 0; top: 0; width: 275px; height: 14px; background-repeat: no-repeat; }
  .c { position: absolute; padding: 0; margin: 0; border: 0; background-color: transparent; background-repeat: no-repeat; cursor: pointer; display: block; }
  .c.noevt { pointer-events: none; } .c.minus { width: 5px; height: 1px; background: #00e000; }
  .c.dig, .c canvas { cursor: pointer; } .c canvas { width: 76px; height: 16px; display: block; }
  .c.txt i { position: absolute; top: 0; width: 5px; height: 6px; background-repeat: no-repeat; }
  .c.cb:active { background-position: calc(var(--sx) * -1px) calc(var(--py, 18) * -1px); }
  .c.slider, .c.vsl { cursor: pointer; } .c.slider > i, .c.vsl > i { position: absolute; background-repeat: no-repeat; pointer-events: none; }
  .c.slider input, .c.vsl input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .c.vsl input { writing-mode: vertical-lr; direction: rtl; }
  .c.slider input:focus-visible, .c.vsl input:focus-visible { opacity: 0.25; }
  .ceq .menu { z-index: 8; } .cmain .menu { top: 14px; left: 0; right: auto; z-index: 8; }
  .cpl { position: relative; width: 275px; background: #000; image-rendering: pixelated; border: 0; box-shadow: none; padding: 0; overflow: hidden; }
  .ctop { position: absolute; left: 0; top: 0; width: 275px; height: 20px; overflow: hidden; } .ctop i { position: absolute; top: 0; background-repeat: no-repeat; }
  .cpl .list { position: absolute; margin: 0; height: auto; background: var(--pl-bg); border: 0; font: 9px/1.45 var(--pl-font), Arial, sans-serif; }
  .cpl .list li button { color: var(--pl-n); } .cpl .list li.cur button { color: var(--pl-c); } .cpl .list li.sel button { background: var(--pl-sel); }
  .cpl .list .empty { color: var(--pl-n); opacity: 0.6; }
  .pl.classic { background: var(--pl-bg); } .pl.classic .list { background: var(--pl-bg); font-family: var(--pl-font), Arial, sans-serif; }
  .pl.classic .list li button { color: var(--pl-n); } .pl.classic .list li.cur button { color: var(--pl-c); } .pl.classic .list li.sel button { background: var(--pl-sel); }
  .rp { --w: 275px; }
  .reopen { padding: 6px 12px; font: 600 11px system-ui, sans-serif; color: var(--rp-text); background: var(--rp-frame2); border: 1px solid var(--rp-dark); border-radius: var(--r-s, 4px); }
  .c.about { left: 20px; top: 20px; width: 235px; height: auto; padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; background: #101018f2; color: #cfe; border: 1px solid #556; font: 9px/1.3 Arial, sans-serif; z-index: 9; cursor: default; }
  .c.about b { font-size: 11px; color: #7dff7d; } .c.about .tog { align-self: flex-end; }
</style>
