<script lang="ts">
  import { onMount } from 'svelte';
  import * as C from '../../../lib/toolkit/color-core';
  import * as K from '../../../lib/toolkit/color-pick-core';
  // Colour picker: pick from an image (click or move), from anywhere on screen (where the browser supports it), or by hand.
  let canvas = $state<HTMLCanvasElement>(), mag = $state<HTMLCanvasElement>(), cur = $state<K.Rgb>({ r: 37, g: 99, b: 235 }), hover = $state<K.Rgb | null>(null), radius = $state(0), hasImg = $state(false), palette = $state<K.Swatch[]>([]), saved = $state<K.Rgb[]>([]), k = $state(6), msg = $state(''), drag = $state(false);
  let img: ImageData | undefined, W = 0, H = 0, mt: ReturnType<typeof setTimeout> | undefined;
  const KEY = 'cf-colours-v1', eyedrop = typeof window !== 'undefined' && 'EyeDropper' in window;
  const say = (t: string) => { msg = t; clearTimeout(mt); mt = setTimeout(() => (msg = ''), 2500); };
  onMount(() => { try { saved = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { /* none saved */ } });
  $effect(() => { try { localStorage.setItem(KEY, JSON.stringify(saved.slice(0, 40))); } catch { /* ignore */ } });
  const v = $derived(hover ?? cur);
  const rgba = $derived({ ...v, a: 1 }), hexs = $derived(K.hex(v)), hsl = $derived(C.rgbToHsl(rgba)), hsv = $derived(C.rgbToHsv(rgba)), cmyk = $derived(C.rgbToCmyk(rgba)), lab = $derived(C.rgbToLab(rgba));
  const onW = $derived(C.contrast(rgba, { r: 255, g: 255, b: 255, a: 1 })), onB = $derived(C.contrast(rgba, { r: 0, g: 0, b: 0, a: 1 }));
  const rows = $derived<[string, string][]>([['HEX', hexs], ['RGB', `rgb(${v.r}, ${v.g}, ${v.b})`], ['HSL', `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`], ['HSV', `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`], ['CMYK', `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`], ['Lab', `lab(${lab.l}, ${lab.a}, ${lab.b})`]]);
  const wcag = (r: number) => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large' : 'fail');
  async function copy(t: string) { try { await navigator.clipboard.writeText(t); say(`Copied ${t}`); } catch { say('Copy is blocked in this browser.'); } }
  function load(f: File | Blob | undefined) {
    if (!f || !('type' in f) || !f.type.startsWith('image/')) return say('Choose an image file.');
    const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const s = Math.min(1, 2400 / Math.max(i.width, i.height)); W = Math.round(i.width * s); H = Math.round(i.height * s); canvas!.width = W; canvas!.height = H; const x = canvas!.getContext('2d', { willReadFrequently: true })!; x.drawImage(i, 0, 0, W, H); img = x.getImageData(0, 0, W, H); hasImg = true; try { palette = K.medianCut(img.data, k); } catch { palette = []; } URL.revokeObjectURL(u); }; i.onerror = () => say('That image could not be read.'); i.src = u;
  }
  function at(e: PointerEvent) { const r = canvas!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const; }
  function move(e: PointerEvent) { if (!img) return; const [x, y] = at(e); hover = K.samplePixel(img.data, W, H, x, y, radius); if (drag) cur = hover; const m = mag?.getContext('2d'); if (m) { m.imageSmoothingEnabled = false; m.clearRect(0, 0, 90, 90); m.drawImage(canvas!, x - 5, y - 5, 11, 11, 0, 0, 90, 90); m.strokeStyle = '#fff'; m.lineWidth = 2; m.strokeRect(40, 40, 10, 10); m.strokeStyle = '#000'; m.lineWidth = 1; m.strokeRect(39, 39, 12, 12); } }
  function down(e: PointerEvent) { if (!img) return; try { (e.target as Element).setPointerCapture?.(e.pointerId); } catch { /* capture is optional */ } drag = true; const [x, y] = at(e); cur = K.samplePixel(img.data, W, H, x, y, radius); }
  async function screenPick() { try { const r = await new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper().open(), n = parseInt(r.sRGBHex.slice(1), 16); cur = { r: n >> 16, g: (n >> 8) & 255, b: n & 255 }; hover = null; } catch { /* cancelled */ } }
  function manual(e: Event) { const n = parseInt((e.target as HTMLInputElement).value.slice(1), 16); cur = { r: n >> 16, g: (n >> 8) & 255, b: n & 255 }; }
  function save() { if (!saved.some((c) => K.hex(c) === hexs)) saved = [{ ...cur }, ...saved].slice(0, 40); say(`Saved ${hexs}`); }
  function extract() { if (img) { try { palette = K.medianCut(img.data, k); } catch { palette = []; } } }
  function exp(kind: 'css' | 'json' | 'text') { try { void copy(K.paletteExport(saved.length ? saved : palette, kind)); } catch (e) { say((e as Error).message); } }
  function onPaste(e: ClipboardEvent) { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); load(f); } }
</script>
<svelte:window onpaste={onPaste} onpointerup={() => (drag = false)} />
<div class="cp">
  <div class="row"><label class="file">Open an image<input type="file" accept="image/*" onchange={(e) => load((e.target as HTMLInputElement).files?.[0])} /></label>{#if eyedrop}<button onclick={screenPick}>Pick from the screen</button>{/if}<label>Colour <input type="color" value={hexs.toLowerCase()} oninput={manual} aria-label="Choose a colour by hand" /></label><label>Sample <select bind:value={radius}><option value={0}>1 pixel</option><option value={1}>3 × 3 average</option><option value={2}>5 × 5 average</option><option value={5}>11 × 11 average</option></select></label><span class="hint">You can also paste or drop an image.</span>{#if msg}<span class="ok">{msg}</span>{/if}</div>
  <div class="two">
    <div class="stage" role="presentation" ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.preventDefault(); load(e.dataTransfer?.files?.[0]); }}>
      <canvas bind:this={canvas} class:hide={!hasImg} onpointermove={move} onpointerdown={down} onpointerleave={() => (hover = null)} aria-label="Image to pick colours from"></canvas>
      {#if !hasImg}<div class="empty">Drop an image here, paste one, or press Open an image.<br /><span class="hint">Click to pick a colour. Hold and drag to keep sampling.</span></div>{/if}
      {#if hasImg}<canvas bind:this={mag} class="mag" width="90" height="90" aria-hidden="true"></canvas>{/if}
    </div>
    <div class="side">
      <div class="sw" style="background:{hexs}"><span style="color:{onW >= onB ? '#fff' : '#000'}">{K.nameColor(v)}</span></div>
      <table class="vals"><tbody>{#each rows as [n, t]}<tr><th>{n}</th><td><code>{t}</code></td><td><button class="mini" onclick={() => copy(t)} aria-label={`Copy ${n}`}>Copy</button></td></tr>{/each}</tbody></table>
      <div class="ct"><div style="background:{hexs};color:#fff">White text {onW.toFixed(2)}:1 · {wcag(onW)}</div><div style="background:{hexs};color:#000">Black text {onB.toFixed(2)}:1 · {wcag(onB)}</div></div>
      <div class="row"><button class="primary" onclick={save}>Save colour</button>{#if hover}<span class="hint">Showing the colour under the pointer</span>{/if}</div>
    </div>
  </div>
  {#if hasImg}<div class="panel"><div class="row"><b>Palette from this image</b><label>Colours <input class="n" type="number" min="2" max="16" bind:value={k} onchange={extract} /></label><button onclick={extract}>Extract</button></div><div class="pal">{#each palette as p}<button class="pc" style="background:{K.hex(p)}" title="{K.hex(p)} · {(p.share * 100).toFixed(0)}%" onclick={() => (cur = { r: p.r, g: p.g, b: p.b })}><span>{K.hex(p)}</span></button>{/each}</div></div>{/if}
  <div class="panel"><div class="row"><b>Saved colours ({saved.length})</b><button onclick={() => exp('css')}>Copy as CSS</button><button onclick={() => exp('json')}>Copy as JSON</button><button onclick={() => exp('text')}>Copy list</button>{#if saved.length}<button onclick={() => (saved = [])}>Clear</button>{/if}</div>
    {#if saved.length}<div class="pal">{#each saved as s}<button class="pc" style="background:{K.hex(s)}" title={K.hex(s)} onclick={() => (cur = { ...s })}><span>{K.hex(s)}</span></button>{/each}</div>{:else}<p class="hint">Press Save colour to keep colours here. They are stored on this device.</p>{/if}</div>
</div>
<style>
  .cp { display: flex; flex-direction: column; gap: 12px; font-size: 13px; color: var(--ink); } .row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; } .two { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(260px, 1fr); gap: 14px; } @media (max-width: 780px) { .two { grid-template-columns: 1fr; } }
  .stage { position: relative; border: 1px solid var(--border); background: var(--surface); border-radius: var(--r-m, 8px); min-height: 260px; display: flex; align-items: center; justify-content: center; overflow: hidden; } canvas:not(.mag) { max-width: 100%; height: auto; cursor: crosshair; touch-action: none; } .hide { display: none; } .empty { text-align: center; color: var(--muted); padding: 40px; line-height: 1.8; } .mag { position: absolute; right: 8px; bottom: 8px; width: 90px; height: 90px; border: 2px solid #fff; box-shadow: 0 0 0 1px #000; border-radius: var(--r-s, 4px); image-rendering: pixelated; pointer-events: none; }
  .side { display: flex; flex-direction: column; gap: 10px; } .sw { height: 90px; border-radius: var(--r-m, 8px); border: 1px solid var(--border); display: flex; align-items: flex-end; padding: 8px 10px; font-weight: 700; } .vals { width: 100%; border-collapse: collapse; } .vals th { text-align: left; color: var(--muted); font-weight: 500; width: 54px; padding: 3px 0; } .vals td { padding: 3px 4px; } code { font-family: var(--mono, ui-monospace, monospace); font-size: 12px; } .ct { display: grid; gap: 6px; } .ct div { border-radius: var(--r-s, 4px); padding: 6px 10px; font-size: 12px; border: 1px solid var(--border); }
  .panel { border: 1px solid var(--border); background: var(--surface); border-radius: var(--r-m, 8px); padding: 12px; display: flex; flex-direction: column; gap: 10px; } .pal { display: flex; flex-wrap: wrap; gap: 6px; } .pc { width: 76px; height: 54px; border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 0; display: flex; align-items: flex-end; cursor: pointer; } .pc span { font-size: 10px; background: rgba(0, 0, 0, .55); color: #fff; width: 100%; text-align: center; padding: 1px 0; border-radius: 0 0 3px 3px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } button:hover { border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } .mini { padding: 2px 8px; font-size: 11px; }
  input, select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 5px 8px; } input[type=color] { padding: 0; width: 34px; height: 28px; } .n { width: 60px; } .file { border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 6px 12px; cursor: pointer; } .file input { display: none; } .hint { color: var(--muted); font-size: 12px; } .ok { color: var(--accent); font-size: 12px; }
</style>
