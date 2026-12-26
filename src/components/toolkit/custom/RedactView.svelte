<script lang="ts">
  import * as R from '../../../lib/toolkit/redact-core';
  // Image redaction: draw boxes over anything private and black it out, pixelate it or blur it. The exported file has the
  // pixels replaced (not just covered) and carries no camera or location data.
  let view = $state<HTMLCanvasElement>(), hasImg = $state(false), name = $state('image'), regions = $state<R.Region[]>([]), mode = $state<R.Mode>('black'), strength = $state(0), msg = $state(''), outlines = $state(true), drawing = $state<R.Rect | null>(null), size = $state<[number, number]>([0, 0]), fmt = $state<'png' | 'jpeg'>('png'), busy = $state(false);
  let orig: ImageData | undefined, work: HTMLCanvasElement | undefined, mt: ReturnType<typeof setTimeout> | undefined;
  const say = (t: string) => { msg = t; clearTimeout(mt); mt = setTimeout(() => (msg = ''), 5000); };
  const defStrength = (m: R.Mode) => (m === 'pixelate' ? Math.max(8, Math.round(Math.max(size[0], size[1]) / 70)) : m === 'blur' ? Math.max(6, Math.round(Math.max(size[0], size[1]) / 120)) : 0);
  function load(f: File | undefined) {
    if (!f || !f.type.startsWith('image/')) return say('Choose an image file (JPEG, PNG, WebP…).');
    const u = URL.createObjectURL(f), i = new Image();
    i.onload = () => { const s = Math.min(1, 4096 / Math.max(i.width, i.height)), w = Math.round(i.width * s), h = Math.round(i.height * s); work = document.createElement('canvas'); work.width = w; work.height = h; const x = work.getContext('2d', { willReadFrequently: true })!; x.drawImage(i, 0, 0, w, h); orig = x.getImageData(0, 0, w, h); size = [w, h]; regions = []; name = f.name.replace(/\.[^.]+$/, ''); hasImg = true; strength = defStrength(mode); URL.revokeObjectURL(u); render(); if (s < 1) say(`Large image scaled down to ${w} × ${h} so it stays fast.`); };
    i.onerror = () => say('That image could not be read.'); i.src = u;
  }
  function render() {
    if (!orig || !work || !view) return; const [w, h] = size, d = new ImageData(new Uint8ClampedArray(orig.data), w, h); R.applyRegions(d.data, w, h, regions); work.getContext('2d')!.putImageData(d, 0, 0);
    view.width = w; view.height = h; const x = view.getContext('2d')!; x.drawImage(work, 0, 0);
    if (outlines) { x.lineWidth = Math.max(2, w / 400); x.setLineDash([x.lineWidth * 4, x.lineWidth * 3]); x.strokeStyle = '#ff2d55'; for (const r of regions) x.strokeRect(r.x, r.y, r.w, r.h); if (drawing) { x.strokeStyle = '#ffd60a'; x.strokeRect(drawing.x, drawing.y, drawing.w, drawing.h); } }
  }
  $effect(() => { void regions.length; void outlines; void drawing; void hasImg; render(); });
  $effect(() => { void regions.map((r) => `${r.mode}${r.strength}${r.x}${r.y}${r.w}${r.h}`).join(); render(); });
  function pt(e: PointerEvent) { const b = view!.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * size[0], ((e.clientY - b.top) / b.height) * size[1]] as const; }
  let start: readonly [number, number] | null = null;
  function down(e: PointerEvent) { if (!hasImg) return; try { (e.target as Element).setPointerCapture?.(e.pointerId); } catch { /* capture is optional */ } start = pt(e); drawing = { x: start[0], y: start[1], w: 0, h: 0 }; }
  function move(e: PointerEvent) { if (!start) return; const [x, y] = pt(e); drawing = { x: Math.min(start[0], x), y: Math.min(start[1], y), w: Math.abs(x - start[0]), h: Math.abs(y - start[1]) }; }
  function up() { if (!start || !drawing) { start = null; return; } const c = R.clampRect(drawing, size[0], size[1]); start = null; drawing = null; if (c && c.w >= 4 && c.h >= 4) regions.push({ ...c, mode, strength: strength || defStrength(mode) }); }
  function setMode(m: R.Mode) { mode = m; strength = defStrength(m); }
  async function save() { if (!work) return; busy = true; render(); const c = document.createElement('canvas'); c.width = size[0]; c.height = size[1]; const x = c.getContext('2d')!; if (fmt === 'jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(work, 0, 0); c.toBlob((b) => { busy = false; if (!b) return say('Could not create the file.'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${name}-redacted.${fmt === 'png' ? 'png' : 'jpg'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); say(`Saved. ${regions.length} area${regions.length === 1 ? '' : 's'} redacted; camera and location data removed.`); }, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.92); }
  function onPaste(e: ClipboardEvent) { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); load(f); } }
</script>
<svelte:window onpaste={onPaste} />
<div class="rd">
  <div class="row"><label class="file">Open an image<input type="file" accept="image/*" onchange={(e) => load((e.target as HTMLInputElement).files?.[0])} /></label>
    <span class="seg" role="group" aria-label="Redaction style"><button class:on={mode === 'black'} onclick={() => setMode('black')}>Black box</button><button class:on={mode === 'pixelate'} onclick={() => setMode('pixelate')}>Pixelate</button><button class:on={mode === 'blur'} onclick={() => setMode('blur')}>Blur</button></span>
    {#if mode !== 'black'}<label>{mode === 'pixelate' ? 'Block size' : 'Blur radius'} <input type="range" min="2" max={mode === 'pixelate' ? 80 : 60} bind:value={strength} /> {strength}px</label>{/if}
    <label><input type="checkbox" bind:checked={outlines} /> Show outlines</label>{#if msg}<span class="ok">{msg}</span>{/if}</div>
  <div class="stage" role="presentation" ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.preventDefault(); load(e.dataTransfer?.files?.[0]); }}>
    <canvas bind:this={view} class:hide={!hasImg} onpointerdown={down} onpointermove={move} onpointerup={up} aria-label="Image: drag to draw a box over what you want to hide"></canvas>
    {#if !hasImg}<div class="empty">Drop an image here, paste one, or press Open an image.<br /><span class="hint">Then drag over anything you want to hide: faces, names, numbers, addresses.</span></div>{/if}
  </div>
  {#if hasImg}
    <div class="row"><b>{regions.length} area{regions.length === 1 ? '' : 's'}</b><button onclick={() => regions.pop()} disabled={!regions.length}>Undo last</button><button onclick={() => (regions = [])} disabled={!regions.length}>Clear all</button><span class="sp"></span>
      <label>Save as <select bind:value={fmt}><option value="png">PNG (lossless)</option><option value="jpeg">JPEG (smaller)</option></select></label><button class="primary" onclick={save} disabled={busy}>Download redacted image</button></div>
    {#if regions.length}<div class="chips">{#each regions as r, i}<span class="chip">{i + 1}. {r.mode} {Math.round(r.w)} × {Math.round(r.h)} <button class="x" aria-label={`Remove area ${i + 1}`} onclick={() => regions.splice(i, 1)}>×</button></span>{/each}</div>{/if}
    <p class="hint">Black box is the safest: it replaces the pixels completely. Pixelate and blur on small text can sometimes be reversed with software, so use a large block or a black box for passwords, card numbers and ID numbers. Everything happens in your browser; nothing is uploaded.</p>
  {/if}
</div>
<style>
  .rd { display: flex; flex-direction: column; gap: 12px; font-size: 13px; color: var(--ink); } .row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; } .sp { flex: 1; }
  .stage { border: 1px solid var(--border); background: repeating-conic-gradient(var(--surface) 0 25%, var(--bg) 0 50%) 0 0 / 16px 16px; border-radius: var(--r-m, 8px); min-height: 240px; display: flex; align-items: center; justify-content: center; overflow: hidden; } canvas { max-width: 100%; max-height: 70vh; width: auto; height: auto; cursor: crosshair; touch-action: none; } .hide { display: none; } .empty { text-align: center; color: var(--muted); padding: 40px; line-height: 1.8; background: var(--bg); border-radius: var(--r-m, 8px); }
  .seg { display: inline-flex; } .seg button { border-radius: 0; margin-left: -1px; } .seg button:first-child { border-radius: 4px 0 0 4px; margin-left: 0; } .seg button:last-child { border-radius: 0 4px 4px 0; } .seg button.on { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .45; cursor: default; } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } .x { padding: 1px 7px; color: var(--muted); }
  input, select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 5px 8px; } .file { border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 6px 12px; cursor: pointer; } .file input { display: none; } .hint { color: var(--muted); font-size: 12px; margin: 0; } .ok { color: var(--accent); font-size: 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; } .chip { border: 1px solid var(--border); border-radius: 12px; padding: 2px 4px 2px 10px; background: var(--surface); }
</style>
