<script lang="ts">
  import { appPrompt } from '../../../lib/app-dialog';
  import { onDestroy, tick, onMount } from 'svelte';
  import type { ToolDef } from '../../../lib/toolkit/types';
  import { applyOps, organize, replaceWithImages, type Op, type PagePlan } from '../../../lib/toolkit/pdf-edit';

  let { def,initial,onfile }: { def: ToolDef;initial?:File;onfile?:(f:File)=>void } = $props();
  onMount(()=>{if(initial)void open(initial)});
  type Tool = 'text' | 'whiteout' | 'rect' | 'highlight' | 'pen' | 'sign' | 'redact';
  const MODES: Record<string, { tools: Tool[]; kind: 'edit' | 'view' | 'organize' | 'present'; hint: string }> = {
    'pdf-viewer': { tools: [], kind: 'view', hint: 'Scroll to read. Use search to find text.' },
    'pdf-presentation': { tools: [], kind: 'present', hint: 'Arrow keys to move, F for full screen, Esc to leave.' },
    'pdf-organizer': { tools: [], kind: 'organize', hint: 'Rotate, delete, duplicate and drag pages into a new order, then export.' },
    'pdf-editor': { tools: ['text', 'whiteout', 'rect'], kind: 'edit', hint: 'Pick a tool, then click or drag on the page.' },
    'pdf-annotate': { tools: ['highlight', 'text', 'pen'], kind: 'edit', hint: 'Highlight, add notes or draw freehand.' },
    'pdf-sign': { tools: ['sign', 'text'], kind: 'edit', hint: 'Create a signature, then click where it should go.' },
    'pdf-redact': { tools: ['redact'], kind: 'edit', hint: 'Draw boxes over what must disappear. Export flattens redacted pages to images so the hidden text is truly gone.' },
    'pdf-studio': { tools: ['text', 'whiteout', 'rect', 'highlight', 'pen', 'sign', 'redact'], kind: 'edit', hint: 'All-in-one: edit, annotate, sign and redact.' },
  };
  let presenting = $state(false);
  const mode = $derived(presenting ? MODES['pdf-presentation'] : MODES[def.id] ?? MODES['pdf-viewer']);
  const LABEL: Record<Tool, string> = { text: 'Text', whiteout: 'Whiteout', rect: 'Box', highlight: 'Highlight', pen: 'Pen', sign: 'Sign', redact: 'Redact' };

  let file = $state<File | null>(null), bytes: Uint8Array | null = null, err = $state(''), busy = $state(false), zoom = $state(1.1);
  let pages = $state<{ w: number; h: number }[]>([]), ops = $state<(Op & { id: number })[]>([]), tool = $state<Tool>('text'), color = $state('#d32f2f'), size = $state(14), noteText = $state('Text'), sigPng = $state<Uint8Array | null>(null), sigUrl = $state(''), sigTyped = $state('');
  let plan = $state<(PagePlan & { id: number })[]>([]), search = $state(''), hits = $state<number[]>([]), cur = $state(0), uid = 1;
  let pdf: any = null, pdfjs: any = null; const canvases: HTMLCanvasElement[] = []; let renderTok = 0, io: IntersectionObserver | undefined;
  let drag = $state<{ page: number; x0: number; y0: number; x1: number; y1: number; pts: [number, number][] } | null>(null), dragPlan = $state(-1), pad: HTMLCanvasElement | undefined, padOpen = $state(false), drawing = false;

  async function lib() {
    if (pdfjs) return pdfjs;
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;
    return pdfjs;
  }
  async function open(f: File) {
    err = ''; busy = true; ops = []; hits = []; cur = 0;
    try {
      bytes = new Uint8Array(await f.arrayBuffer()); file = f; onfile?.(f); const L = await lib(); await pdf?.destroy?.();
      pdf = await L.getDocument({ data: bytes.slice(), isEncrypted: false, useSystemFonts: true, isEvalSupported: false }).promise.catch((e: Error) => { throw new Error(/password/i.test(e.message) ? 'This PDF is password-protected. Unlock it first with PDF Unlock.' : 'Could not read this PDF: ' + e.message.slice(0, 90)); });
      const ps = []; for (let i = 1; i <= pdf.numPages; i++) { const v = (await pdf.getPage(i)).getViewport({ scale: 1 }); ps.push({ w: v.width, h: v.height }); }
      pages = ps; plan = ps.map((_, i) => ({ src: i, rotate: 0, id: uid++ })); canvases.length = 0; await tick(); observe();
    } catch (e) { err = (e as Error).message; file = null; pages = []; } finally { busy = false; }
  }
  async function render(i: number) {
    const cv = canvases[i]; if (!cv || !pdf || cv.dataset.z === String(zoom)) return; cv.dataset.z = String(zoom);
    const page = await pdf.getPage(i + 1), dpr = Math.min(2, devicePixelRatio || 1), vp = page.getViewport({ scale: zoom * dpr });
    cv.width = vp.width; cv.height = vp.height; cv.style.width = pages[i].w * zoom + 'px'; cv.style.height = pages[i].h * zoom + 'px';
    await page.render({ canvasContext: cv.getContext('2d')!, viewport: vp }).promise.catch(() => {});
  }
  function observe() { io?.disconnect(); io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && render(+(e.target as HTMLElement).dataset.i!)), { rootMargin: '400px' }); document.querySelectorAll('.pgwrap').forEach(el => io!.observe(el)); }
  $effect(() => { zoom; canvases.forEach(c => c && delete c.dataset.z); if (pages.length && mode.kind !== 'organize') queueMicrotask(observe); });
  $effect(() => { if (mode.kind === 'organize' && pdf) pages.forEach((_, i) => renderThumb(i)); });
  async function renderThumb(i: number) { await tick(); const cv = document.getElementById('th' + i) as HTMLCanvasElement | null; if (!cv || cv.dataset.done) return; cv.dataset.done = '1'; const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 150 / pages[i].w }); cv.width = vp.width; cv.height = vp.height; await page.render({ canvasContext: cv.getContext('2d')!, viewport: vp }).promise.catch(() => {}); }

  // ── drawing on overlay ──
  const pt = (e: PointerEvent, i: number): [number, number] => { const r = (e.currentTarget as SVGElement).getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; };
  async function down(e: PointerEvent, i: number) {
    if (mode.kind !== 'edit') return; const [x, y] = pt(e, i);
    if (tool === 'text') { const t = await appPrompt('dialog.text', noteText); if (t) { noteText = t; ops.push({ id: uid++, page: i, type: 'text', x, y, text: t, size, color }); } return; }
    if (tool === 'sign') { if (sigPng) { const w = 150, h = (w * sigH) / sigW; ops.push({ id: uid++, page: i, type: 'image', x: x - w / 2, y: y - h / 2, w, h, png: sigPng }); } else if (sigTyped) ops.push({ id: uid++, page: i, type: 'text', x, y, text: sigTyped, size: 26, color: '#12306b', font: 'Script' }); else padOpen = true; return; }
    (e.currentTarget as SVGElement).setPointerCapture(e.pointerId); drag = { page: i, x0: x, y0: y, x1: x, y1: y, pts: [[x, y]] };
  }
  function move(e: PointerEvent, i: number) { if (!drag || drag.page !== i) return; const [x, y] = pt(e, i); drag.x1 = x; drag.y1 = y; if (tool === 'pen') drag.pts.push([x, y]); }
  function up() {
    if (!drag) return; const d = drag; drag = null; const x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
    if (tool === 'pen') { if (d.pts.length > 1) ops.push({ id: uid++, page: d.page, type: 'line', points: d.pts, color, width: 1.8 }); return; }
    if (w < 3 || h < 3) return;
    ops.push({ id: uid++, page: d.page, type: 'rect', x, y, w, h, color: tool === 'whiteout' ? '#ffffff' : tool === 'highlight' ? '#ffe600' : tool === 'redact' ? '#000000' : color, fill: tool !== 'rect', opacity: tool === 'highlight' ? 0.4 : 1, ...(tool === 'redact' ? { redact: true } : {}) } as Op & { id: number });
  }
  const isRedact = (o: Op) => (o as { redact?: boolean }).redact === true;
  let sigW = 300, sigH = 100;
  function padStart(e: PointerEvent) { drawing = true; const c = pad!, r = c.getBoundingClientRect(), x = c.getContext('2d')!; x.lineWidth = 3; x.lineCap = 'round'; x.strokeStyle = '#12306b'; x.beginPath(); x.moveTo(e.clientX - r.left, e.clientY - r.top); c.setPointerCapture(e.pointerId); }
  function padMove(e: PointerEvent) { if (!drawing) return; const c = pad!, r = c.getBoundingClientRect(), x = c.getContext('2d')!; x.lineTo(e.clientX - r.left, e.clientY - r.top); x.stroke(); }
  async function padSave() {
    const c = pad!; const blob: Blob = await new Promise(r => c.toBlob(b => r(b!), 'image/png')); sigPng = new Uint8Array(await blob.arrayBuffer()); sigW = c.width; sigH = c.height; if (sigUrl) URL.revokeObjectURL(sigUrl); sigUrl = URL.createObjectURL(blob); sigTyped = ''; padOpen = false; tool = 'sign';
  }

  // ── export ──
  function save(name: string, b: Uint8Array) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b as BlobPart], { type: 'application/pdf' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  const outName = (s: string) => (file?.name.replace(/\.pdf$/i, '') ?? 'document') + '-' + s + '.pdf';
  async function exportEdit() {
    if (!bytes) return; busy = true; err = '';
    try {
      const normal = ops.filter(o => !isRedact(o)) as Op[], reds = ops.filter(isRedact) as (Op & { type: 'rect' })[];
      let out = normal.length ? await applyOps(bytes, normal) : bytes;
      if (reds.length) {
        const L = await lib(), doc = await L.getDocument({ data: out.slice(), isEvalSupported: false }).promise, imgs = new Map<number, { png: Uint8Array }>();
        for (const pg of new Set(reds.map(r => r.page))) {
          const page = await doc.getPage(pg + 1), vp = page.getViewport({ scale: 2.5 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const x = c.getContext('2d')!;
          await page.render({ canvasContext: x, viewport: vp }).promise; x.fillStyle = '#000'; for (const r of reds.filter(r => r.page === pg)) x.fillRect(r.x * 2.5, r.y * 2.5, r.w * 2.5, r.h * 2.5);
          const b: Blob = await new Promise(res => c.toBlob(bb => res(bb!), 'image/png')); imgs.set(pg, { png: new Uint8Array(await b.arrayBuffer()) });
        }
        await doc.loadingTask.destroy(); out = await replaceWithImages(new Blob([out as BlobPart]), imgs);
      }
      save(outName(def.id.replace('pdf-', '')), out);
    } catch (e) { err = (e as Error).message; } finally { busy = false; }
  }
  async function exportOrganized() { if (!file) return; busy = true; err = ''; try { save(outName('organized'), await organize(file, plan)); } catch (e) { err = (e as Error).message; } finally { busy = false; } }

  // ── organizer ──
  const rot = (i: number, d: number) => (plan[i].rotate = (plan[i].rotate + d + 360) % 360);
  const del = (i: number) => plan.splice(i, 1);
  const dup = (i: number) => plan.splice(i + 1, 0, { ...plan[i], id: uid++ });
  const mv = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= plan.length) return; [plan[i], plan[j]] = [plan[j], plan[i]]; };
  function drop(to: number) { if (dragPlan < 0 || dragPlan === to) return; const [m] = plan.splice(dragPlan, 1); plan.splice(to, 0, m); dragPlan = -1; }

  // ── search ──
  async function doSearch() {
    hits = []; cur = 0; const q = search.trim().toLowerCase(); if (!q || !pdf) return;
    for (let i = 1; i <= pdf.numPages; i++) { const tc = await (await pdf.getPage(i)).getTextContent(); if (tc.items.map((x: { str: string }) => x.str).join(' ').toLowerCase().includes(q)) hits.push(i - 1); }
    if (hits.length) goto(hits[0]);
  }
  function goto(i: number) { document.querySelector(`.pgwrap[data-i="${i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

  // ── presentation ──
  let slide = $state(0), stage: HTMLDivElement | undefined, sc: HTMLCanvasElement | undefined;
  async function showSlide() { if (!pdf || !sc || !stage) return; const page = await pdf.getPage(slide + 1), w = stage.clientWidth || 900, h = stage.clientHeight || 560, v0 = page.getViewport({ scale: 1 }), s = Math.min(w / v0.width, h / v0.height) * Math.min(2, devicePixelRatio || 1), vp = page.getViewport({ scale: s }); sc.width = vp.width; sc.height = vp.height; sc.style.width = vp.width / Math.min(2, devicePixelRatio || 1) + 'px'; sc.style.height = vp.height / Math.min(2, devicePixelRatio || 1) + 'px'; await page.render({ canvasContext: sc.getContext('2d')!, viewport: vp }).promise.catch(() => {}); }
  $effect(() => { if (mode.kind === 'present' && pages.length) { slide; void tick().then(showSlide); } });
  function key(e: KeyboardEvent) { if (e.key === 'Escape' && presenting) { presenting = false; return; } if (mode.kind !== 'present' || !pages.length) return; if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); slide = Math.min(pages.length - 1, slide + 1); } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); slide = Math.max(0, slide - 1); } else if (e.key === 'f') void stage?.requestFullscreen?.(); else if (e.key === 'Home') slide = 0; else if (e.key === 'End') slide = pages.length - 1; }
  onDestroy(() => { io?.disconnect(); void pdf?.destroy?.(); if (sigUrl) URL.revokeObjectURL(sigUrl); });
</script>
<svelte:window onkeydown={key} />
<div class="st" data-presenting={presenting || undefined}>
  <div class="bar">
    <label class="open"><input type="file" accept=".pdf,application/pdf" hidden onchange={e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) open(f); (e.target as HTMLInputElement).value = ''; }} />{file ? 'Open another' : 'Open a PDF'}</label>
    {#if file}
      {#if mode.kind === 'edit'}
        <div class="tools" role="group" aria-label="Tools">{#each mode.tools as t}<button class:on={tool === t} onclick={() => { tool = t; if (t === 'sign' && !sigPng && !sigTyped) padOpen = true; }}>{LABEL[t]}</button>{/each}</div>
        {#if tool !== 'whiteout' && tool !== 'redact' && tool !== 'highlight' && tool !== 'sign'}<input type="color" bind:value={color} aria-label="Colour" />{/if}
        {#if tool === 'text'}<input type="number" min="6" max="72" bind:value={size} aria-label="Font size" class="num" />{/if}
        <button onclick={() => ops.pop()} disabled={!ops.length}>Undo</button>
      {/if}
      {#if def.id === 'pdf-viewer'}<button onclick={() => { presenting = !presenting; if (presenting) slide = Math.max(0, cur); }}>{presenting ? '✕ Exit presentation' : '▶ Present'}</button>{/if}
      {#if mode.kind === 'edit' || mode.kind === 'view'}<span class="z"><button onclick={() => (zoom = Math.max(0.5, +(zoom - 0.15).toFixed(2)))} aria-label="Zoom out">−</button>{Math.round(zoom * 100)}%<button onclick={() => (zoom = Math.min(3, +(zoom + 0.15).toFixed(2)))} aria-label="Zoom in">+</button></span>{/if}
      {#if mode.kind === 'view'}<input type="search" placeholder="Search text…" bind:value={search} onkeydown={e => e.key === 'Enter' && doSearch()} aria-label="Search" /><button onclick={doSearch}>Find</button>{#if search && hits.length}<span class="hits">{cur + 1}/{hits.length} <button onclick={() => { cur = (cur + 1) % hits.length; goto(hits[cur]); }}>Next</button></span>{:else if search && !busy}<span class="hits">{hits.length ? '' : 'No matches'}</span>{/if}{/if}
      {#if mode.kind === 'edit'}<button class="primary" onclick={exportEdit} disabled={busy || !ops.length}>{busy ? 'Working…' : `Download PDF${ops.length ? ` (${ops.length} change${ops.length > 1 ? 's' : ''})` : ''}`}</button>{/if}
      {#if mode.kind === 'organize'}<button class="primary" onclick={exportOrganized} disabled={busy}>{busy ? 'Working…' : `Download PDF (${plan.length} pages)`}</button><button onclick={() => (plan = pages.map((_, i) => ({ src: i, rotate: 0, id: uid++ })))}>Reset</button>{/if}
    {/if}
  </div>
  <p class="hint">{mode.hint}</p>
  {#if err}<div class="error" role="alert">{err}</div>{/if}
  {#if busy && !pages.length}<p class="hint">Opening…</p>{/if}

  {#if !file}
    <label class="drop" ondragover={e => e.preventDefault()} ondrop={e => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) open(f); }}><input type="file" accept=".pdf,application/pdf" hidden onchange={e => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) open(f); }} /><strong>Drop a PDF here, or click to choose</strong><span>Opened and edited on this device only</span></label>
  {:else if mode.kind === 'organize'}
    <ol class="grid">{#each plan as p, i (p.id)}<li draggable="true" ondragstart={() => (dragPlan = i)} ondragover={e => e.preventDefault()} ondrop={() => drop(i)} class:dragging={dragPlan === i}>
      <div class="th"><canvas id="th{p.src}" style="transform:rotate({p.rotate}deg)"></canvas></div><div class="cap">{i + 1} <small>(was {p.src + 1})</small></div>
      <div class="acts"><button onclick={() => mv(i, -1)} aria-label="Move earlier" disabled={i === 0}>‹</button><button onclick={() => rot(i, -90)} aria-label="Rotate left">↺</button><button onclick={() => rot(i, 90)} aria-label="Rotate right">↻</button><button onclick={() => dup(i)} aria-label="Duplicate">⧉</button><button onclick={() => del(i)} aria-label="Delete">✕</button><button onclick={() => mv(i, 1)} aria-label="Move later" disabled={i === plan.length - 1}>›</button></div></li>{/each}</ol>
  {:else if mode.kind === 'present'}
    <div class="stage" bind:this={stage}><canvas bind:this={sc}></canvas></div>
    <div class="nav"><button onclick={() => (slide = Math.max(0, slide - 1))} disabled={slide === 0}>‹ Prev</button><span>{slide + 1} / {pages.length}</span><button onclick={() => (slide = Math.min(pages.length - 1, slide + 1))} disabled={slide === pages.length - 1}>Next ›</button><button onclick={() => stage?.requestFullscreen?.()}>Full screen</button></div>
  {:else}
    <div class="pagesbox">{#each pages as p, i}<div class="pgwrap" data-i={i} style="width:{p.w * zoom}px;height:{p.h * zoom}px"><canvas bind:this={canvases[i]}></canvas>
      <svg class="ov" class:act={mode.kind === 'edit'} viewBox="0 0 {p.w} {p.h}" width={p.w * zoom} height={p.h * zoom} onpointerdown={e => down(e, i)} onpointermove={e => move(e, i)} onpointerup={up} role="presentation" style="cursor:{mode.kind === 'edit' ? (tool === 'text' || tool === 'sign' ? 'text' : 'crosshair') : 'default'}">
        {#each ops.filter(o => o.page === i) as o (o.id)}
          {#if o.type === 'rect'}<rect x={o.x} y={o.y} width={o.w} height={o.h} fill={o.fill === false ? 'none' : o.color} stroke={o.fill === false ? o.color : 'none'} stroke-width="1.5" opacity={isRedact(o) ? 0.85 : o.opacity ?? 1} />
          {:else if o.type === 'text'}<text x={o.x} y={o.y + o.size * 0.85} font-size={o.size} fill={o.color} font-family={o.font === 'Script' ? 'Georgia, serif' : 'Helvetica, Arial, sans-serif'} font-style={o.font === 'Script' ? 'italic' : 'normal'}>{o.text}</text>
          {:else if o.type === 'line'}<polyline points={o.points.map(q => q.join(',')).join(' ')} fill="none" stroke={o.color} stroke-width={o.width} stroke-linecap="round" stroke-linejoin="round" />
          {:else}<image href={sigUrl} x={o.x} y={o.y} width={o.w} height={o.h} />{/if}
        {/each}
        {#if drag && drag.page === i}{#if tool === 'pen'}<polyline points={drag.pts.map(q => q.join(',')).join(' ')} fill="none" stroke={color} stroke-width="1.8" />{:else}<rect x={Math.min(drag.x0, drag.x1)} y={Math.min(drag.y0, drag.y1)} width={Math.abs(drag.x1 - drag.x0)} height={Math.abs(drag.y1 - drag.y0)} fill={tool === 'rect' ? 'none' : tool === 'highlight' ? '#ffe600' : tool === 'redact' ? '#000' : '#fff'} fill-opacity={tool === 'highlight' ? 0.4 : 0.6} stroke={tool === 'rect' ? color : '#888'} stroke-dasharray="4 3" />{/if}{/if}
      </svg><span class="pn">{i + 1}</span></div>{/each}</div>
  {/if}

  {#if padOpen}
    <div class="modal" role="dialog" aria-modal="true" aria-label="Create signature"><div class="mbox">
      <h3>Your signature</h3><canvas bind:this={pad} width="300" height="100" onpointerdown={padStart} onpointermove={padMove} onpointerup={() => (drawing = false)} class="pad"></canvas>
      <div class="row"><button onclick={() => pad?.getContext('2d')?.clearRect(0, 0, 300, 100)}>Clear</button><button class="primary" onclick={padSave}>Use drawn signature</button></div>
      <label>…or type it<input type="text" bind:value={sigTyped} placeholder="Ada Lovelace" /></label>
      <div class="row"><button onclick={() => { if (sigTyped.trim()) { sigPng = null; padOpen = false; tool = 'sign'; } }} disabled={!sigTyped.trim()}>Use typed signature</button><button onclick={() => (padOpen = false)}>Cancel</button></div>
      <p class="hint">Not a legally certified e-signature — it is an image/text stamp on the page.</p></div></div>
  {/if}
</div>
<style>
  .st { display: flex; flex-direction: column; gap: 10px; } .bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; } .tools { display: flex; gap: 4px; }
  button, .open { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } button:hover:not(:disabled), .open:hover { border-color: var(--accent); } button:disabled { opacity: .45; cursor: default; } button.on { background: color-mix(in srgb, var(--accent) 18%, transparent); border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  input[type=search], input[type=text], .num { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; } .num { width: 60px; } input[type=color] { width: 34px; height: 30px; border: 1px solid var(--border); border-radius: var(--r-s, 4px); background: none; padding: 1px; }
  .z { display: inline-flex; gap: 6px; align-items: center; font-size: 12px; color: var(--ink-dim); } .hint { margin: 0; color: var(--muted); font-size: 12px; } .hits { font-size: 12px; color: var(--ink-dim); }
  .drop { display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 36px 16px; border: 1px dashed var(--border); border-radius: var(--r-m, 6px); background: var(--surface); cursor: pointer; text-align: center; } .drop:hover { border-color: var(--accent); } .drop span { color: var(--muted); font-size: 12px; }
  .pagesbox { display: flex; flex-direction: column; gap: 14px; align-items: flex-start; max-height: 70vh; overflow: auto; padding: 8px; background: color-mix(in srgb, var(--border) 40%, var(--bg)); border-radius: var(--r-m, 6px); width: 100%; box-sizing: border-box; }
  .pgwrap { position: relative; background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,.25); flex: none; } .pgwrap canvas { display: block; } .ov { position: absolute; inset: 0; touch-action: none; } .pn { position: absolute; right: 6px; bottom: 4px; font-size: 11px; color: #666; pointer-events: none; }
  .grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; } .grid li { border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 8px; background: var(--surface); display: flex; flex-direction: column; gap: 6px; align-items: center; cursor: grab; } .grid li.dragging { opacity: .4; } .th { height: 190px; display: flex; align-items: center; justify-content: center; overflow: hidden; width: 100%; } .th canvas { max-width: 100%; max-height: 100%; box-shadow: 0 1px 6px rgba(0,0,0,.3); background: #fff; transition: transform .15s; } .cap { font-size: 12px; color: var(--ink-dim); } .cap small { color: var(--muted); } .acts { display: flex; gap: 3px; flex-wrap: wrap; justify-content: center; } .acts button { padding: 2px 8px; }
  .stage { width: 100%; height: 60vh; min-height: 320px; background: #111; display: flex; align-items: center; justify-content: center; border-radius: var(--r-m, 6px); } .stage canvas { background: #fff; } .nav { display: flex; gap: 10px; align-items: center; font-size: 13px; color: var(--ink-dim); }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 12px; font-size: 13px; }
  .modal { position: fixed; inset: 0; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; z-index: 50; } .mbox { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 18px; display: flex; flex-direction: column; gap: 10px; width: min(360px, 92vw); } .mbox h3 { margin: 0; font-size: 15px; } .pad { width: 300px; height: 100px; border: 1px dashed var(--border); border-radius: var(--r-s, 4px); background: #fff; touch-action: none; cursor: crosshair; align-self: center; } .row { display: flex; gap: 8px; } label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
</style>
