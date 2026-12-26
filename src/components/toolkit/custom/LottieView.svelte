<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  // Lottie / dotLottie player: open an animation, scrub frames, change speed and background, inspect it and export a frame.
  type Anim = { play(): void; pause(): void; goToAndStop(f: number, isFrame: boolean): void; setSpeed(s: number): void; setDirection(d: 1 | -1): void; destroy(): void; totalFrames: number; frameRate: number; currentFrame: number; isPaused: boolean; loop: boolean | number; addEventListener(e: string, f: () => void): void };
  type Json = { v?: string; fr: number; ip: number; op: number; w: number; h: number; nm?: string; layers?: { ty: number; nm?: string }[]; assets?: { id: string; p?: string; layers?: unknown[] }[]; markers?: { cm: string; tm: number; dr: number }[]; fonts?: { list?: unknown[] } };
  let host = $state<HTMLDivElement>(), anim: Anim | null = null, data = $state.raw<Json | null>(null), fileName = $state(''), error = $state('');
  let frame = $state(0), playing = $state(false), speed = $state(1), loop = $state(true), bg = $state('transparent'), reverse = $state(false), drag = $state(false);
  const LAYER: Record<number, string> = { 0: 'Precomp', 1: 'Solid', 2: 'Image', 3: 'Null', 4: 'Shape', 5: 'Text', 6: 'Audio', 13: 'Camera' };

  async function open(f: File) {
    error = ''; fileName = f.name;
    try {
      if (f.size > 64 * 1024 * 1024) throw new Error('Animation file exceeds 64 MiB.');
      const b = new Uint8Array(await f.arrayBuffer()); let json: Json;
      if (b[0] === 0x50 && b[1] === 0x4b) {
        const Z = await import('../../../lib/toolkit/zip-read'), es = Z.zipEntries(b), manifest = es.find(e => e.name === 'manifest.json');
        let pick = es.find(e => /^animations\/.+\.json$/.test(e.name));
        if (manifest) { const m = JSON.parse(new TextDecoder().decode(await Z.zipRead(b, manifest))); const id = m.animations?.[0]?.id; pick = es.find(e => e.name === `animations/${id}.json`) ?? pick; }
        if (!pick) throw new Error('No animation found inside this .lottie file.');
        json = JSON.parse(new TextDecoder().decode(await Z.zipRead(b, pick)));
        let remaining = 32 * 1024 * 1024;
        // inline images stored in the archive so the player can show them
        for (const a of json.assets ?? []) if (a.p && !a.p.startsWith('data:')) { const e = es.find(x => x.name === `images/${a.p}` || x.name.endsWith(`/${a.p}`)); if (e) { remaining -= e.size; if (remaining < 0) throw new Error('Embedded images exceed 32 MiB.'); const bytes = await Z.zipRead(b, e); let s = ''; for (const c of bytes) s += String.fromCharCode(c); (a as Record<string, unknown>).u = ''; a.p = `data:image/${/\.jpe?g$/i.test(e.name) ? 'jpeg' : /\.webp$/i.test(e.name) ? 'webp' : 'png'};base64,${btoa(s)}`; (a as Record<string, unknown>).e = 1; } }
      } else json = JSON.parse(new TextDecoder().decode(b));
      if (typeof json.fr !== 'number' || typeof json.op !== 'number' || !json.w) throw new Error('This JSON is not a Lottie animation (no frame rate, size or frames).');
      if (json.assets?.some(a => a.p && !/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(a.p)) || (json as Json & { fonts?: { list?: {fPath?: string}[] } }).fonts?.list?.some(f => f.fPath))
        throw new Error('Use embedded raster images and local fonts for offline playback.');
      data = json; await tick(); await load();
    } catch (e) { error = (e as Error).message; data = null; }
  }
  async function load() {
    anim?.destroy(); anim = null; if (!host || !data) return; host.innerHTML = '';
    const lottie = (await import('lottie-web/build/player/lottie_light')).default as unknown as { loadAnimation(o: object): Anim };
    anim = lottie.loadAnimation({ container: host, renderer: 'svg', loop, autoplay: true, animationData: structuredClone(data), rendererSettings: { preserveAspectRatio: 'xMidYMid meet' } });
    anim.setSpeed(speed); anim.setDirection(reverse ? -1 : 1); playing = true;
    anim.addEventListener('enterFrame', () => { frame = Math.round(anim!.currentFrame); });
    anim.addEventListener('complete', () => { playing = false; });
  }
  function toggle() { if (!anim) return; if (anim.isPaused) { anim.play(); playing = true; } else { anim.pause(); playing = false; } }
  function seek(f: number) { if (!anim) return; anim.goToAndStop(f, true); frame = f; playing = false; }
  $effect(() => { anim?.setSpeed(speed); });
  $effect(() => { anim?.setDirection(reverse ? -1 : 1); });
  $effect(() => { if (anim) anim.loop = loop; });

  const total = $derived(data ? Math.max(1, Math.round(data.op - data.ip)) : 0);
  const secs = $derived(data ? (data.op - data.ip) / data.fr : 0);
  const layerCounts = $derived.by(() => { const m = new Map<string, number>(); const walk = (ls?: { ty: number }[]) => ls?.forEach(l => m.set(LAYER[l.ty] ?? `Type ${l.ty}`, (m.get(LAYER[l.ty] ?? `Type ${l.ty}`) ?? 0) + 1)); walk(data?.layers); data?.assets?.forEach(a => walk(a.layers as { ty: number }[])); return [...m.entries()]; });
  const images = $derived(data?.assets?.filter(a => a.p).length ?? 0);

  function svgNow(): string { const s = host?.querySelector('svg'); if (!s) return ''; const c = s.cloneNode(true) as SVGSVGElement; c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', String(data!.w)); c.setAttribute('height', String(data!.h)); c.removeAttribute('style'); return new XMLSerializer().serializeToString(c); }
  function save(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  const stem = () => fileName.replace(/\.[^.]+$/, '') || 'animation';
  function exportSvg() { const s = svgNow(); if (s) save(new Blob([s], { type: 'image/svg+xml' }), `${stem()}-frame${frame}.svg`); }
  async function exportPng(scale = 2) {
    const s = svgNow(); if (!s) return; const img = new Image(); img.src = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })); await img.decode();
    const c = document.createElement('canvas'); c.width = data!.w * scale; c.height = data!.h * scale; const x = c.getContext('2d')!; if (bg !== 'transparent') { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); } x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
    c.toBlob(b => b && save(b, `${stem()}-frame${frame}.png`), 'image/png');
  }
  function exportJson() { if (data) save(new Blob([JSON.stringify(data)], { type: 'application/json' }), `${stem()}.json`); }
  async function sample() { await open(new File([JSON.stringify(SAMPLE)], 'bouncing-ball.json', { type: 'application/json' })); }
  const SAMPLE = { v: '5.7.4', fr: 30, ip: 0, op: 60, w: 200, h: 200, nm: 'Bouncing ball', layers: [{ ty: 4, nm: 'Ball', ip: 0, op: 60, st: 0, sr: 1, ks: { o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, s: { a: 0, k: [100, 100, 100] }, a: { a: 0, k: [0, 0, 0] }, p: { a: 1, k: [{ t: 0, s: [100, 40, 0], i: { x: [0.5], y: [0] }, o: { x: [0.5], y: [0] } }, { t: 30, s: [100, 160, 0], i: { x: [0.5], y: [1] }, o: { x: [0.5], y: [1] } }, { t: 60, s: [100, 40, 0] }] } }, shapes: [{ ty: 'gr', it: [{ ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [48, 48] } }, { ty: 'fl', c: { a: 0, k: [0.96, 0.62, 0.2, 1] }, o: { a: 0, k: 100 } }, { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } }] }] }] };
  onDestroy(() => anim?.destroy());
</script>

<div class="lot">
  {#if !data}
    <label class="drop" class:on={drag} ondragover={e => { e.preventDefault(); drag = true; }} ondragleave={() => (drag = false)} ondrop={e => { e.preventDefault(); drag = false; const f = e.dataTransfer?.files[0]; if (f) open(f); }}>
      <input type="file" accept=".json,.lottie,application/json" hidden onchange={e => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) open(f); }} />
      <b>Open a Lottie animation</b><span>.json or .lottie (dotLottie) · local playback without script expressions or external assets</span>
    </label>
    <button class="link" onclick={sample}>or try a sample animation</button>
    {#if error}<p class="err">{error}</p>{/if}
  {:else}
    <div class="stage" style:background={bg === 'transparent' ? null : bg} class:checker={bg === 'transparent'}><div class="host" bind:this={host} style:aspect-ratio="{data.w} / {data.h}"></div></div>
    <div class="row">
      <button class="primary" onclick={toggle}>{playing ? 'Pause' : 'Play'}</button>
      <input class="scrub" type="range" min="0" max={total} value={frame} oninput={e => seek(+(e.currentTarget as HTMLInputElement).value)} aria-label="Frame" />
      <span class="mono">{frame} / {total}</span>
    </div>
    <div class="row">
      <label>Speed <select bind:value={speed}>{#each [0.25, 0.5, 1, 1.5, 2, 3] as s (s)}<option value={s}>{s}×</option>{/each}</select></label>
      <label><input type="checkbox" bind:checked={loop} /> Loop</label>
      <label><input type="checkbox" bind:checked={reverse} /> Reverse</label>
      <label>Background <select bind:value={bg}><option value="transparent">Transparent</option><option value="#ffffff">White</option><option value="#000000">Black</option><option value="#1e1e1e">Dark grey</option></select></label>
    </div>
    <div class="row">
      <button onclick={() => exportPng(1)}>Frame as PNG</button><button onclick={() => exportPng(2)}>PNG @2×</button><button onclick={exportSvg}>Frame as SVG</button><button onclick={exportJson}>Save JSON</button>
      <button onclick={() => { data = null; anim?.destroy(); anim = null; }}>Open another</button>
    </div>
    <table class="info"><tbody>
      <tr><th>Name</th><td>{data.nm || fileName}</td></tr>
      <tr><th>Size</th><td>{data.w} × {data.h} px</td></tr>
      <tr><th>Frame rate</th><td>{data.fr} fps</td></tr>
      <tr><th>Duration</th><td>{secs.toFixed(2)} s ({total} frames)</td></tr>
      <tr><th>Layers</th><td>{layerCounts.map(([k, v]) => `${v} ${k.toLowerCase()}`).join(', ') || '—'}</td></tr>
      <tr><th>Images</th><td>{images}</td></tr>
      {#if data.markers?.length}<tr><th>Markers</th><td>{#each data.markers as m (m.cm + m.tm)}<button class="chip" onclick={() => seek(Math.round(m.tm - data!.ip))}>{m.cm}</button>{/each}</td></tr>{/if}
      <tr><th>Bodymovin version</th><td>{data.v ?? '—'}</td></tr>
    </tbody></table>
  {/if}
</div>

<style>
  .lot { display: flex; flex-direction: column; gap: 12px; }
  .drop { display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 34px 16px; border: 1px dashed var(--border); border-radius: var(--r-m, 6px); background: var(--surface); cursor: pointer; color: var(--ink); text-align: center; }
  .drop.on { border-color: var(--accent); } .drop span { font-size: 12px; color: var(--muted); }
  .link { align-self: center; background: none; border: 0; color: var(--accent); cursor: pointer; font: inherit; font-size: 13px; }
  .err { color: var(--danger, #e5484d); font-size: 13px; margin: 0; }
  .stage { border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 12px; display: flex; justify-content: center; }
  .checker { background: repeating-conic-gradient(color-mix(in srgb, var(--ink) 8%, transparent) 0 25%, transparent 0 50%) 0 0 / 16px 16px; }
  .host { width: 100%; max-width: 520px; max-height: 60vh; }
  .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; font-size: 13px; color: var(--ink-dim); }
  .row label { display: flex; align-items: center; gap: 6px; }
  .scrub { flex: 1; min-width: 140px; } .mono { font-family: var(--mono, monospace); min-width: 80px; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 4px 6px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover { border-color: var(--accent); }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; min-width: 72px; }
  .chip { padding: 2px 8px; margin: 0 4px 4px 0; font-size: 12px; }
  .info { border-collapse: collapse; font-size: 13px; } .info th { text-align: left; color: var(--muted); font-weight: 500; padding: 4px 16px 4px 0; vertical-align: top; } .info td { color: var(--ink); padding: 4px 0; }
</style>
