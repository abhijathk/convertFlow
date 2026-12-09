<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import type { ToolDef } from '../../../lib/toolkit/types';
  import { decodeImage, makeCanvas, ctx2d, toBlob, scaleCanvas } from '../../../lib/toolkit/canvas';
  import { adjustPixels, sharpen, NEUTRAL, isNeutral, pixelate, blurRegion, dragRect, type Adjust, type Rect } from '../../../lib/toolkit/image-ops';

  let { def }: { def: ToolDef } = $props();
  void def;
  type Tab = 'adjust' | 'crop' | 'resize' | 'text' | 'draw' | 'redact' | 'export';
  const TABS: [Tab, string][] = [['adjust', 'Adjust'], ['crop', 'Crop & rotate'], ['resize', 'Resize'], ['text', 'Text & meme'], ['draw', 'Draw'], ['redact', 'Redact'], ['export', 'Save']];

  let tab = $state<Tab>('adjust'), cv = $state<HTMLCanvasElement>(), ov = $state<HTMLCanvasElement>(), stage = $state<HTMLDivElement>();
  let loaded = $state(false), name = $state('image'), W = $state(0), H = $state(0), err = $state(''), busy = $state(false), stageW = $state(800), zoom = $state<'fit' | number>('fit'), version = $state(0);
  let history: ImageBitmap[] = [], future: ImageBitmap[] = [], original: ImageBitmap | null = null;
  let canUndo = $state(false), canRedo = $state(false);
  const HISTORY_MAX = 20;

  // ── load / history ──
  async function open(file: File | Blob, label = 'image') {
    err = ''; busy = true;
    try {
      const src = await decodeImage(file, { svgScale: 2, name: (file as File).name ?? label });
      try {
        loaded = true; await tick(); W = src.w; H = src.h; cv!.width = W; cv!.height = H; ov!.width = W; ov!.height = H;
        const c = ctx2d(cv!); c.clearRect(0, 0, W, H); src.draw(c, 0, 0, src.w, src.h, 0, 0, src.w, src.h);
      } finally { src.close(); }
      name = ((file as File).name ?? label).replace(/\.[^.]+$/, '') || 'image'; history.forEach(b => b.close()); future.forEach(b => b.close()); original?.close(); history = []; future = []; original = await createImageBitmap(cv!); sync(); resetTools(); zoom = 'fit'; fontSize = Math.max(28, Math.round(W / 14)); resizeW = W; resizeH = H; cropRect = null; version++;
    } catch (e) { err = (e as Error).message; if (!W) loaded = false; } finally { busy = false; }
  }
  const sync = () => { canUndo = history.length > 0; canRedo = future.length > 0; };
  async function snapshot() { history.push(await createImageBitmap(cv!)); if (history.length > HISTORY_MAX) history.shift()?.close(); future.forEach(b => b.close()); future = []; sync(); }
  function restore(b: ImageBitmap) { W = b.width; H = b.height; cv!.width = W; cv!.height = H; ov!.width = W; ov!.height = H; const c = ctx2d(cv!); c.clearRect(0, 0, W, H); c.drawImage(b, 0, 0); resizeW = W; resizeH = H; cropRect = null; clearOv(); version++; }
  async function undo() { const b = history.pop(); if (!b) return; future.push(await createImageBitmap(cv!)); restore(b); b.close(); sync(); void captureAdjustBase(); }
  async function redo() { const b = future.pop(); if (!b) return; history.push(await createImageBitmap(cv!)); restore(b); b.close(); sync(); void captureAdjustBase(); }
  async function reset() { if (!original) return; await snapshot(); restore(original); void captureAdjustBase(); }
  function clearOv() { if (ov) ctx2d(ov).clearRect(0, 0, ov.width, ov.height); }
  function resetTools() { adj = { ...NEUTRAL }; cropRect = null; clearOv(); }

  // ── adjust (live preview on a small copy; Apply runs at full size) ──
  let adj = $state<Adjust>({ ...NEUTRAL }), base: ImageData | null = null, baseScale = 1, previewTimer: ReturnType<typeof setTimeout> | undefined;
  async function captureAdjustBase() { await tick(); if (!cv || !W) return; baseScale = Math.min(1, 900 / Math.max(W, H)); const s = scaleCanvas(cv, Math.max(1, Math.round(W * baseScale)), Math.max(1, Math.round(H * baseScale))); base = ctx2d(s).getImageData(0, 0, s.width, s.height); previewAdjust(); }
  function previewAdjust() {
    if (!ov || !base) return; clearTimeout(previewTimer);
    previewTimer = setTimeout(() => { if (isNeutral(adj)) { clearOv(); return; } const d = new ImageData(Uint8ClampedArray.from(base!.data), base!.width, base!.height); adjustPixels(d.data, adj); if (adj.sharpen > 0) sharpen(d.data, d.width, d.height, adj.sharpen); const t = makeCanvas(d.width, d.height); ctx2d(t).putImageData(d, 0, 0); const c = ctx2d(ov!); c.clearRect(0, 0, ov!.width, ov!.height); c.drawImage(t as CanvasImageSource, 0, 0, ov!.width, ov!.height); }, 30);
  }
  $effect(() => { const a = { ...adj }; void a; if (tab === 'adjust') untrack(previewAdjust); });
  $effect(() => { const t = tab; void version; if (!loaded) return; untrack(() => { clearOv(); cropRect = null; if (t === 'adjust') void captureAdjustBase(); else if (t === 'crop') drawCrop(); }); });
  async function applyAdjust() {
    if (isNeutral(adj)) return; busy = true; await snapshot();
    const c = ctx2d(cv!), d = c.getImageData(0, 0, W, H); adjustPixels(d.data, adj); if (adj.sharpen > 0) sharpen(d.data, W, H, adj.sharpen); c.putImageData(d, 0, 0); adj = { ...NEUTRAL }; clearOv(); busy = false; await captureAdjustBase(); version++;
  }

  // ── transforms ──
  async function transform(kind: 'cw' | 'ccw' | 'flipH' | 'flipV' | 'r180') {
    await snapshot(); const src = await createImageBitmap(cv!), swap = kind === 'cw' || kind === 'ccw', nw = swap ? H : W, nh = swap ? W : H;
    cv!.width = nw; cv!.height = nh; ov!.width = nw; ov!.height = nh; const c = ctx2d(cv!); c.save(); c.translate(nw / 2, nh / 2);
    if (kind === 'cw') c.rotate(Math.PI / 2); else if (kind === 'ccw') c.rotate(-Math.PI / 2); else if (kind === 'r180') c.rotate(Math.PI); else if (kind === 'flipH') c.scale(-1, 1); else c.scale(1, -1);
    c.drawImage(src, -W / 2, -H / 2); c.restore(); src.close(); W = nw; H = nh; resizeW = W; resizeH = H; cropRect = null; await captureAdjustBase(); version++;
  }
  let straighten = $state(0), straightenBg = $state('#ffffff');
  async function applyStraighten() {
    if (!straighten) return; await snapshot(); const src = await createImageBitmap(cv!), c = ctx2d(cv!); c.save(); c.fillStyle = straightenBg; c.fillRect(0, 0, W, H); c.translate(W / 2, H / 2); c.rotate((straighten * Math.PI) / 180);
    const a = Math.abs((straighten * Math.PI) / 180), s = Math.cos(a) + Math.sin(a) * Math.max(W / H, H / W); c.scale(s, s); c.drawImage(src, -W / 2, -H / 2); c.restore(); src.close(); straighten = 0; await captureAdjustBase(); version++;
  }

  // ── crop ──
  let cropRect = $state<Rect | null>(null), aspect = $state('free'), dragStart: { x: number; y: number; move?: { dx: number; dy: number } } | null = null;
  const ASPECTS: Record<string, number | undefined> = { free: undefined, '1:1': 1, '4:3': 4 / 3, '3:2': 3 / 2, '16:9': 16 / 9, '9:16': 9 / 16, '3:4': 3 / 4, '2:3': 2 / 3 };
  function drawCrop() { if (!ov) return; const c = ctx2d(ov); c.clearRect(0, 0, W, H); if (!cropRect || cropRect.w < 1) return; const r = cropRect; c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.rect(0, 0, W, H); c.rect(r.x, r.y, r.w, r.h); c.fill('evenodd'); c.strokeStyle = '#fff'; c.lineWidth = Math.max(1.5, W / 700); c.strokeRect(r.x, r.y, r.w, r.h); c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = Math.max(1, W / 1200); for (const f of [1 / 3, 2 / 3]) { c.beginPath(); c.moveTo(r.x + r.w * f, r.y); c.lineTo(r.x + r.w * f, r.y + r.h); c.moveTo(r.x, r.y + r.h * f); c.lineTo(r.x + r.w, r.y + r.h * f); c.stroke(); } }
  $effect(() => { void aspect; if (tab === 'crop' && cropRect) untrack(() => { const r = cropRect!, a = ASPECTS[aspect]; if (a) { cropRect = dragRect(r.x, r.y, r.x + r.w, r.y + r.w / a, W, H, a); } drawCrop(); }); });
  async function applyCrop() {
    const r = cropRect; if (!r || r.w < 2 || r.h < 2) { err = 'Drag on the image to choose the area to keep.'; return; } err = ''; await snapshot();
    const x = Math.round(r.x), y = Math.round(r.y), w = Math.max(1, Math.round(r.w)), h = Math.max(1, Math.round(r.h)), src = await createImageBitmap(cv!, x, y, w, h);
    cv!.width = w; cv!.height = h; ov!.width = w; ov!.height = h; ctx2d(cv!).drawImage(src, 0, 0); src.close(); W = w; H = h; resizeW = w; resizeH = h; cropRect = null; await captureAdjustBase(); version++;
  }

  // ── resize ──
  let resizeW = $state(0), resizeH = $state(0), lock = $state(true);
  const ratio = () => W / H;
  const setRW = (v: number) => { resizeW = Math.max(1, Math.round(v)); if (lock) resizeH = Math.max(1, Math.round(resizeW / ratio())); };
  const setRH = (v: number) => { resizeH = Math.max(1, Math.round(v)); if (lock) resizeW = Math.max(1, Math.round(resizeH * ratio())); };
  async function applyResize() {
    if (!(resizeW > 0 && resizeH > 0)) return; if (resizeW * resizeH > 100e6) { err = 'That size is too large (over 100 megapixels).'; return; } err = ''; if (resizeW === W && resizeH === H) return; await snapshot();
    const s = scaleCanvas(cv!, resizeW, resizeH); cv!.width = resizeW; cv!.height = resizeH; ov!.width = resizeW; ov!.height = resizeH; ctx2d(cv!).drawImage(s as CanvasImageSource, 0, 0); W = resizeW; H = resizeH; fontSize = Math.max(28, Math.round(W / 14)); await captureAdjustBase(); version++;
  }

  // ── text & meme ──
  let text = $state('Your text'), font = $state('system-ui, Helvetica, Arial, sans-serif'), fontSize = $state(48), fColor = $state('#ffffff'), sColor = $state('#000000'), sWidth = $state(4), bold = $state(true), italic = $state(false), align = $state<'left' | 'center' | 'right'>('center'), topText = $state(''), bottomText = $state('');
  const FONTS: [string, string][] = [['system-ui, Helvetica, Arial, sans-serif', 'Sans'], ['Georgia, "Times New Roman", serif', 'Serif'], ['ui-monospace, Menlo, Consolas, monospace', 'Mono'], ['Impact, "Arial Black", Haettenschweiler, sans-serif', 'Impact (meme)'], ['"Comic Sans MS", "Marker Felt", cursive', 'Casual']];
  function drawText(c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, t: string, x: number, y: number, o: { size: number; upper?: boolean; maxW?: number; baseline?: 'top' | 'middle' | 'bottom' }) {
    let size = o.size; const lines = (o.upper ? t.toUpperCase() : t).split('\n'); const setFont = (s: number) => (c.font = `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${s}px ${font}`);
    setFont(size); if (o.maxW) { const widest = Math.max(...lines.map(l => c.measureText(l).width)); if (widest > o.maxW) { size *= o.maxW / widest; setFont(size); } }
    c.textAlign = align; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; const lh = size * 1.18, total = lines.length * lh; let top = o.baseline === 'bottom' ? y - total : o.baseline === 'middle' ? y - total / 2 : y;
    lines.forEach((l, i) => { const ly = top + i * lh + size * 0.85; if (sWidth > 0) { c.strokeStyle = sColor; c.lineWidth = Math.max(1, sWidth * (size / fontSize)); c.strokeText(l, x, ly); } c.fillStyle = fColor; c.fillText(l, x, ly); });
  }
  async function placeText(x: number, y: number) { if (!text.trim()) { err = 'Type some text first.'; return; } err = ''; await snapshot(); drawText(ctx2d(cv!), text, x, y - fontSize / 2, { size: fontSize }); version++; }
  async function memeText() {
    if (!topText.trim() && !bottomText.trim()) { err = 'Type a top and/or bottom line.'; return; } err = ''; await snapshot(); const c = ctx2d(cv!), size = Math.round(W / 9), pad = Math.round(W * 0.03), keepAlign = align, keepBold = bold; align = 'center'; bold = true;
    const prevFont = font; if (font.startsWith('system-ui')) font = FONTS[3][0];
    if (topText.trim()) drawText(c, topText, W / 2, pad, { size, upper: true, maxW: W * 0.94, baseline: 'top' }); if (bottomText.trim()) drawText(c, bottomText, W / 2, H - pad, { size, upper: true, maxW: W * 0.94, baseline: 'bottom' });
    font = prevFont; align = keepAlign; bold = keepBold; topText = ''; bottomText = ''; version++;
  }

  // ── draw ──
  type Shape = 'pen' | 'highlight' | 'line' | 'arrow' | 'rect' | 'ellipse';
  let shape = $state<Shape>('pen'), dColor = $state('#e53935'), dWidth = $state(6), fillShape = $state(false), points: [number, number][] = [], drawing = false;
  function renderShape(c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: Shape, pts: [number, number][]) {
    const [a, b] = [pts[0], pts[pts.length - 1]]; c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = dColor; c.fillStyle = dColor; c.lineWidth = s === 'highlight' ? dWidth * 3 : dWidth; if (s === 'highlight') c.globalAlpha = 0.35;
    c.beginPath(); if (s === 'pen' || s === 'highlight') { c.moveTo(a[0], a[1]); for (const p of pts.slice(1)) c.lineTo(p[0], p[1]); c.stroke(); }
    else if (s === 'line') { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    else if (s === 'arrow') { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = Math.max(14, dWidth * 3.2); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0] - hl * Math.cos(ang - 0.45), b[1] - hl * Math.sin(ang - 0.45)); c.lineTo(b[0] - hl * Math.cos(ang + 0.45), b[1] - hl * Math.sin(ang + 0.45)); c.closePath(); c.fill(); }
    else if (s === 'rect') { c.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); fillShape ? c.fill() : c.stroke(); }
    else { c.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, Math.PI * 2); fillShape ? c.fill() : c.stroke(); } c.restore();
  }

  // ── redact ──
  let redactMode = $state<'blur' | 'pixelate' | 'solid'>('pixelate'), redactStrength = $state(14), redactColor = $state('#000000');
  async function applyRedact(r: Rect) {
    if (r.w < 3 || r.h < 3) return; await snapshot(); const c = ctx2d(cv!);
    if (redactMode === 'solid') { c.fillStyle = redactColor; c.fillRect(r.x, r.y, r.w, r.h); } else { const d = c.getImageData(0, 0, W, H); if (redactMode === 'pixelate') pixelate(d.data, W, H, r.x, r.y, r.w, r.h, redactStrength); else blurRegion(d.data, W, H, r.x, r.y, r.w, r.h, redactStrength); c.putImageData(d, 0, 0); } version++;
  }

  // ── pointer handling on the overlay ──
  const toImg = (e: PointerEvent): [number, number] => { const r = ov!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  function down(e: PointerEvent) {
    if (!loaded || busy) return; const [x, y] = toImg(e); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (tab === 'text') { void placeText(x, y); return; }
    if (tab === 'crop') { const r = cropRect; if (r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h && r.w > 4) dragStart = { x, y, move: { dx: x - r.x, dy: y - r.y } }; else dragStart = { x, y }; return; }
    if (tab === 'draw') { drawing = true; points = [[x, y]]; return; }
    if (tab === 'redact') { dragStart = { x, y }; }
  }
  function move(e: PointerEvent) {
    const [x, y] = loaded ? toImg(e) : [0, 0];
    if (tab === 'crop' && dragStart) { if (dragStart.move && cropRect) cropRect = { ...cropRect, x: Math.min(W - cropRect.w, Math.max(0, x - dragStart.move.dx)), y: Math.min(H - cropRect.h, Math.max(0, y - dragStart.move.dy)) }; else cropRect = dragRect(dragStart.x, dragStart.y, x, y, W, H, ASPECTS[aspect]); drawCrop(); }
    else if (tab === 'draw' && drawing) { points.push([x, y]); clearOv(); renderShape(ctx2d(ov!), shape, points); }
    else if (tab === 'redact' && dragStart) { const r = dragRect(dragStart.x, dragStart.y, x, y, W, H); clearOv(); const c = ctx2d(ov!); c.fillStyle = 'rgba(229,57,53,.25)'; c.strokeStyle = '#e53935'; c.lineWidth = Math.max(2, W / 500); c.setLineDash([8, 6]); c.fillRect(r.x, r.y, r.w, r.h); c.strokeRect(r.x, r.y, r.w, r.h); c.setLineDash([]); }
  }
  async function up(e: PointerEvent) {
    const [x, y] = loaded ? toImg(e) : [0, 0];
    if (tab === 'crop') dragStart = null;
    else if (tab === 'draw' && drawing) { drawing = false; if (points.length) { clearOv(); await snapshot(); if (points.length === 1) points.push([points[0][0] + 0.1, points[0][1]]); renderShape(ctx2d(cv!), shape, points); version++; } points = []; }
    else if (tab === 'redact' && dragStart) { const r = dragRect(dragStart.x, dragStart.y, x, y, W, H); dragStart = null; clearOv(); await applyRedact(r); }
  }

  // ── export ──
  let fmt = $state<'png' | 'jpeg' | 'webp' | 'avif'>('png'), quality = $state(90), outScale = $state(100), flash = $state('');
  const sizeLabel = $derived(`${Math.max(1, Math.round((W * outScale) / 100))} × ${Math.max(1, Math.round((H * outScale) / 100))} px`);
  async function renderOut(): Promise<Blob> { const nw = Math.max(1, Math.round((W * outScale) / 100)), nh = Math.max(1, Math.round((H * outScale) / 100)); let src: HTMLCanvasElement | OffscreenCanvas = cv!; if (outScale !== 100) src = scaleCanvas(cv!, nw, nh); if (fmt === 'jpeg') { const f = makeCanvas(nw, nh), c = ctx2d(f); c.fillStyle = '#fff'; c.fillRect(0, 0, nw, nh); c.drawImage(src as CanvasImageSource, 0, 0); src = f; } return toBlob(src, `image/${fmt}`, fmt === 'png' ? undefined : quality / 100); }
  async function download() { busy = true; err = ''; try { const b = await renderOut(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${name}-edited.${fmt === 'jpeg' ? 'jpg' : fmt}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); flash = `Saved ${(b.size / 1024).toFixed(0)} KB`; setTimeout(() => (flash = ''), 2500); } catch (e) { err = (e as Error).message; } finally { busy = false; } }
  async function copyImage() { try { const old = fmt; fmt = 'png'; const b = await renderOut(); fmt = old; await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); flash = 'Copied to clipboard'; } catch { err = 'Your browser blocked copying images. Use Save instead.'; } setTimeout(() => (flash = ''), 2500); }

  // ── misc ──
  function key(e: KeyboardEvent) { if (!loaded || (e.target as HTMLElement).closest('input, textarea, select')) return; const m = e.metaKey || e.ctrlKey; if (m && e.key.toLowerCase() === 'z') { e.preventDefault(); void (e.shiftKey ? redo() : undo()); } else if (m && e.key.toLowerCase() === 'y') { e.preventDefault(); void redo(); } }
  function paste(e: ClipboardEvent) { const f = [...(e.clipboardData?.files ?? [])].find(x => x.type.startsWith('image/')); if (f && !(e.target as HTMLElement).closest('input, textarea')) { e.preventDefault(); void open(f, 'pasted-image'); } }
  const displayW = $derived(!W ? 0 : zoom === 'fit' ? Math.min(W, Math.max(120, stageW - 4)) : Math.round(W * zoom));
  onDestroy(() => { history.forEach(b => b.close()); future.forEach(b => b.close()); original?.close(); clearTimeout(previewTimer); });
</script>

<svelte:window onkeydown={key} onpaste={paste} />

<div class="ed">
  {#if !loaded}
    <label class="drop" ondragover={e => e.preventDefault()} ondrop={e => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) void open(f); }}>
      <input type="file" hidden accept="image/*,.svg" onchange={e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void open(f); (e.target as HTMLInputElement).value = ''; }} />
      <strong>Drop an image here, click to choose, or paste one</strong><span>PNG, JPEG, WebP, AVIF, GIF, BMP, SVG · edited on this device only</span>
    </label>
    {#if err}<div class="error" role="alert">{err}</div>{/if}
  {/if}

  <!-- the canvases stay mounted so the tools can draw as soon as a file is decoded -->
  <div class="workspace" class:hide={!loaded}>
    <div class="bar">
      <label class="btn">Open another<input type="file" hidden accept="image/*,.svg" onchange={e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void open(f); (e.target as HTMLInputElement).value = ''; }} /></label>
      <button onclick={undo} disabled={!canUndo || busy} title="Undo (Ctrl/⌘ Z)">↶ Undo</button><button onclick={redo} disabled={!canRedo || busy} title="Redo (Ctrl/⌘ Shift Z)">↷ Redo</button><button onclick={reset} disabled={busy || !canUndo}>Revert all</button>
      <span class="sp"></span><span class="dim">{W} × {H}</span>
      <span class="zoom" role="group" aria-label="Zoom"><button class:on={zoom === 'fit'} onclick={() => (zoom = 'fit')}>Fit</button><button class:on={zoom === 1} onclick={() => (zoom = 1)}>100%</button><button onclick={() => (zoom = Math.max(0.1, +((zoom === 'fit' ? Math.min(1, stageW / (W || 1)) : zoom) - 0.25).toFixed(2)))} aria-label="Zoom out">−</button><button onclick={() => (zoom = Math.min(4, +((zoom === 'fit' ? Math.min(1, stageW / (W || 1)) : zoom) + 0.25).toFixed(2)))} aria-label="Zoom in">+</button></span>
    </div>
    <div class="stage" bind:this={stage} bind:clientWidth={stageW}>
      <div class="frame" style="width:{displayW}px">
        <canvas bind:this={cv} class="main"></canvas>
        <canvas bind:this={ov} class="over" class:cross={tab !== 'adjust'} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}></canvas>
      </div>
    </div>
    {#if err}<div class="error" role="alert">{err}</div>{/if}

    <div class="tabs" role="tablist" aria-label="Editing tools">{#each TABS as [k, l]}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => { tab = k; err = ''; }}>{l}</button>{/each}</div>
    <div class="panel">
      {#if tab === 'adjust'}
        <div class="sliders">
          {#each [['brightness', 'Brightness', -100, 100], ['contrast', 'Contrast', -100, 100], ['saturation', 'Saturation', -100, 100], ['hue', 'Hue', -180, 180], ['sharpen', 'Sharpen', 0, 100]] as [k, l, lo, hi]}
            <label>{l}<span class="val">{(adj as unknown as Record<string, number>)[k as string]}</span><input type="range" min={lo as number} max={hi as number} bind:value={(adj as unknown as Record<string, number>)[k as string]} /></label>
          {/each}
        </div>
        <div class="row"><label class="chk"><input type="checkbox" bind:checked={adj.grayscale} /> Black & white</label><label class="chk"><input type="checkbox" bind:checked={adj.sepia} /> Sepia</label><label class="chk"><input type="checkbox" bind:checked={adj.invert} /> Invert</label></div>
        <div class="row"><button class="primary" onclick={applyAdjust} disabled={busy || isNeutral(adj)}>Apply</button><button onclick={() => (adj = { ...NEUTRAL })} disabled={isNeutral(adj)}>Reset sliders</button><span class="dim">Live preview — Apply keeps it.</span></div>
      {:else if tab === 'crop'}
        <div class="row"><label class="fld">Shape<select bind:value={aspect}>{#each Object.keys(ASPECTS) as k}<option value={k}>{k === 'free' ? 'Free' : k}</option>{/each}</select></label>
          {#if cropRect}<span class="dim">{Math.round(cropRect.w)} × {Math.round(cropRect.h)} at {Math.round(cropRect.x)}, {Math.round(cropRect.y)}</span>{:else}<span class="dim">Drag on the image to choose the area to keep; drag inside to move it.</span>{/if}</div>
        <div class="row"><button class="primary" onclick={applyCrop} disabled={busy || !cropRect}>Crop</button><button onclick={() => { cropRect = null; drawCrop(); }} disabled={!cropRect}>Clear selection</button><span class="sep"></span>
          <button onclick={() => transform('ccw')}>↺ Rotate left</button><button onclick={() => transform('cw')}>↻ Rotate right</button><button onclick={() => transform('r180')}>180°</button><button onclick={() => transform('flipH')}>⇋ Flip horizontal</button><button onclick={() => transform('flipV')}>⇅ Flip vertical</button></div>
        <div class="row"><label class="fld grow">Straighten <span class="val">{straighten}°</span><input type="range" min="-20" max="20" step="0.5" bind:value={straighten} /></label><label class="fld">Fill<input type="color" bind:value={straightenBg} aria-label="Fill colour" /></label><button onclick={applyStraighten} disabled={busy || !straighten}>Apply</button></div>
      {:else if tab === 'resize'}
        <div class="row"><label class="fld">Width<input type="number" min="1" max="16384" value={resizeW} oninput={e => setRW(+(e.target as HTMLInputElement).value)} /></label><label class="fld">Height<input type="number" min="1" max="16384" value={resizeH} oninput={e => setRH(+(e.target as HTMLInputElement).value)} /></label><label class="chk"><input type="checkbox" bind:checked={lock} /> Keep proportions</label></div>
        <div class="row">{#each [25, 50, 75, 150, 200] as p}<button onclick={() => { setRW((W * p) / 100); if (!lock) setRH((H * p) / 100); }}>{p}%</button>{/each}<button class="primary" onclick={applyResize} disabled={busy}>Resize</button><span class="dim">Currently {W} × {H}</span></div>
      {:else if tab === 'text'}
        <div class="row"><label class="fld grow">Text<textarea rows="2" bind:value={text} placeholder="Click the image to place this text"></textarea></label></div>
        <div class="row"><label class="fld">Font<select bind:value={font}>{#each FONTS as [v, l]}<option value={v}>{l}</option>{/each}</select></label><label class="fld">Size (px)<input type="number" min="6" max="2000" bind:value={fontSize} /></label><label class="fld">Colour<input type="color" bind:value={fColor} aria-label="Text colour" /></label><label class="fld">Outline<input type="color" bind:value={sColor} aria-label="Outline colour" /></label><label class="fld">Outline width<input type="number" min="0" max="60" bind:value={sWidth} /></label>
          <label class="chk"><input type="checkbox" bind:checked={bold} /> Bold</label><label class="chk"><input type="checkbox" bind:checked={italic} /> Italic</label><label class="fld">Align<select bind:value={align}><option>left</option><option>center</option><option>right</option></select></label></div>
        <div class="row"><span class="dim">Click the image to place the text.</span></div>
        <div class="row meme"><label class="fld grow">Meme · top line<input type="text" bind:value={topText} placeholder="TOP TEXT" /></label><label class="fld grow">Bottom line<input type="text" bind:value={bottomText} placeholder="BOTTOM TEXT" /></label><button class="primary" onclick={memeText} disabled={busy}>Add meme text</button></div>
      {:else if tab === 'draw'}
        <div class="row"><div class="seg" role="group" aria-label="Shape">{#each [['pen', 'Pen'], ['highlight', 'Highlighter'], ['line', 'Line'], ['arrow', 'Arrow'], ['rect', 'Rectangle'], ['ellipse', 'Ellipse']] as [k, l]}<button class:on={shape === k} onclick={() => (shape = k as Shape)}>{l}</button>{/each}</div></div>
        <div class="row"><label class="fld">Colour<input type="color" bind:value={dColor} aria-label="Colour" /></label><label class="fld grow">Thickness <span class="val">{dWidth}px</span><input type="range" min="1" max="60" bind:value={dWidth} /></label>{#if shape === 'rect' || shape === 'ellipse'}<label class="chk"><input type="checkbox" bind:checked={fillShape} /> Filled</label>{/if}</div>
        <div class="row"><span class="dim">Drag on the image. Use Undo to remove the last stroke.</span></div>
      {:else if tab === 'redact'}
        <div class="row"><div class="seg" role="group" aria-label="Redaction style">{#each [['pixelate', 'Pixelate'], ['blur', 'Blur'], ['solid', 'Solid box']] as [k, l]}<button class:on={redactMode === k} onclick={() => (redactMode = k as 'blur')}>{l}</button>{/each}</div>
          {#if redactMode === 'solid'}<label class="fld">Colour<input type="color" bind:value={redactColor} aria-label="Box colour" /></label>{:else}<label class="fld grow">Strength <span class="val">{redactStrength}</span><input type="range" min="2" max="60" bind:value={redactStrength} /></label>{/if}</div>
        <div class="row"><span class="dim">Drag over faces, plates or text to hide them. Solid boxes cannot be reversed; blur and pixelate hide detail but a solid box is safest for secrets.</span></div>
      {:else}
        <div class="row"><label class="fld">Format<select bind:value={fmt}><option value="png">PNG</option><option value="jpeg">JPEG</option><option value="webp">WebP</option><option value="avif">AVIF</option></select></label>{#if fmt !== 'png'}<label class="fld grow">Quality <span class="val">{quality}</span><input type="range" min="10" max="100" bind:value={quality} /></label>{/if}<label class="fld grow">Scale <span class="val">{outScale}% · {sizeLabel}</span><input type="range" min="10" max="200" step="5" bind:value={outScale} /></label></div>
        <div class="row"><button class="primary" onclick={download} disabled={busy}>{busy ? 'Working…' : 'Download'}</button><button onclick={copyImage} disabled={busy}>Copy to clipboard</button>{#if flash}<span class="ok" role="status">{flash}</span>{/if}</div>
      {/if}
    </div>
  </div>
</div>

<style>
  .ed { display: flex; flex-direction: column; gap: 10px; min-width: 0; } .hide { display: none !important; }
  .drop { display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 44px 16px; border: 1px dashed var(--border); border-radius: 8px; background: var(--surface); cursor: pointer; text-align: center; color: var(--ink); } .drop:hover, .drop:focus-within { border-color: var(--accent); } .drop span { color: var(--muted); font-size: 12px; }
  .workspace { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .bar, .row, .zoom, .seg { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; } .sp { flex: 1; } .dim { color: var(--muted); font-size: 12px; }
  button, .btn { background: none; border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; min-height: 32px; } button:hover:not(:disabled), .btn:hover { border-color: var(--accent); } button:disabled { opacity: .45; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } button.on { background: color-mix(in srgb, var(--accent) 16%, transparent); border-color: var(--accent); }
  .stage { overflow: auto; max-height: 62vh; min-height: 200px; padding: 10px; border: 1px solid var(--border); border-radius: 6px; background: repeating-conic-gradient(color-mix(in srgb, var(--border) 55%, var(--bg)) 0 25%, var(--bg) 0 50%) 0 / 20px 20px; display: flex; }
  .frame { position: relative; margin: auto; flex: none; box-shadow: 0 2px 14px rgba(0, 0, 0, .35); } canvas.main, canvas.over { display: block; width: 100%; height: auto; } canvas.over { position: absolute; inset: 0; touch-action: none; } canvas.over.cross { cursor: crosshair; }
  .tabs { display: flex; gap: 2px; overflow-x: auto; border-bottom: 1px solid var(--border); scrollbar-width: thin; } .tabs button { border: 0; border-bottom: 2px solid transparent; border-radius: 0; white-space: nowrap; padding: 8px 14px; color: var(--ink-dim); } .tabs button.on { color: var(--ink); border-bottom-color: var(--accent); background: none; font-weight: 600; }
  .panel { display: flex; flex-direction: column; gap: 12px; padding: 4px 0 8px; } .sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px 22px; }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); } label.grow { flex: 1 1 200px; } .fld { min-width: 0; } .val { color: var(--ink-dim); font-variant-numeric: tabular-nums; margin-left: 6px; }
  .chk { flex-direction: row; align-items: center; gap: 6px; color: var(--ink-dim); font-size: 13px; cursor: pointer; } input[type=range] { width: 100%; accent-color: var(--accent); }
  input[type=text], input[type=number], select, textarea { background: var(--surface); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; box-sizing: border-box; max-width: 100%; } input[type=number] { width: 96px; } textarea { width: 100%; resize: vertical; }
  input[type=color] { width: 38px; height: 32px; padding: 2px; border: 1px solid var(--border); border-radius: 4px; background: var(--surface); cursor: pointer; } .sep { width: 1px; align-self: stretch; background: var(--border); margin: 0 4px; } .ok { color: var(--ok); font-size: 13px; } .meme { align-items: flex-end; }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: 4px; padding: 8px 12px; font-size: 13px; }
  input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  @media (max-width: 600px) { .stage { max-height: 50vh; } .panel .row { gap: 6px; } }
</style>
