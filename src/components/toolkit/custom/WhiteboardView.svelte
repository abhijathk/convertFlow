<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import rough from 'roughjs';
  import { getStroke } from 'perfect-freehand';
  // Infinite whiteboard: hand-drawn (rough) or clean shapes, freehand pen, arrows and text. Saved in this browser only.
  type Tool = 'select' | 'hand' | 'pen' | 'rect' | 'ellipse' | 'diamond' | 'line' | 'arrow' | 'text' | 'eraser';
  type El = { id: number; t: Exclude<Tool, 'select' | 'hand' | 'eraser'>; x1: number; y1: number; x2: number; y2: number; pts?: [number, number, number][]; text?: string; stroke: string; fill: string; w: number; rough: boolean; seed: number; size?: number };
  const TOOLS: [Tool, string, string][] = [['select', 'V', 'Select & move'], ['hand', 'H', 'Pan'], ['pen', 'P', 'Pen'], ['rect', 'R', 'Rectangle'], ['ellipse', 'O', 'Ellipse'], ['diamond', 'D', 'Diamond'], ['line', 'L', 'Line'], ['arrow', 'A', 'Arrow'], ['text', 'T', 'Text'], ['eraser', 'E', 'Eraser']];
  const ICON: Record<Tool, string> = { select: '↖', hand: '✋', pen: '✎', rect: '▭', ellipse: '◯', diamond: '◇', line: '╱', arrow: '→', text: 'T', eraser: '⌫' };
  const STROKES = ['#1e1e1e', '#e03131', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5'], FILLS = ['none', '#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99', '#eebefa', '#e9ecef'];
  const KEY = 'cf-whiteboard-v1';
  let els = $state<El[]>([]), tool = $state<Tool>('pen'), stroke = $state('#1e1e1e'), fill = $state('none'), w = $state(2), sketchy = $state(true), fontSize = $state(24);
  let view = $state({ x: 0, y: 0, z: 1 }), svgEl = $state<SVGSVGElement>(), sel = $state<number | null>(null), editing = $state<{ x: number; y: number; id?: number; value: string } | null>(null), bgGrid = $state(true), msg = $state('');
  let undo: string[] = [], redo: string[] = [], nextId = 1, drawing: El | null = null, moving: { id: number; sx: number; sy: number; orig: El } | null = null, panning: { sx: number; sy: number; vx: number; vy: number } | null = null, space = false;
  const gen = rough.generator();
  function snapshot() { undo.push(JSON.stringify(els)); if (undo.length > 100) undo.shift(); redo = []; persist(); }
  function doUndo() { const s = undo.pop(); if (s === undefined) return; redo.push(JSON.stringify(els)); els = JSON.parse(s); sel = null; persist(); }
  function doRedo() { const s = redo.pop(); if (s === undefined) return; undo.push(JSON.stringify(els)); els = JSON.parse(s); persist(); }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify({ els, view })); } catch { /* storage unavailable */ } }
  onMount(() => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (d?.els) { els = d.els; view = d.view ?? view; nextId = Math.max(0, ...els.map((e: El) => e.id)) + 1; } } catch { /* ignore */ } });

  const toWorld = (e: { clientX: number; clientY: number }) => { const r = svgEl!.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.z, (e.clientY - r.top - view.y) / view.z] as [number, number]; };
  const bbox = (e: El) => { if (e.t === 'pen' && e.pts) { const xs = e.pts.map(p => p[0]), ys = e.pts.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; } if (e.t === 'text') { const lines = (e.text ?? '').split('\n'), s = e.size ?? 24; return [e.x1, e.y1, e.x1 + Math.max(...lines.map(l => l.length)) * s * 0.55, e.y1 + lines.length * s * 1.25]; } return [Math.min(e.x1, e.x2), Math.min(e.y1, e.y2), Math.max(e.x1, e.x2), Math.max(e.y1, e.y2)]; };
  function hit(x: number, y: number): El | undefined { const pad = 6 / view.z; for (let i = els.length - 1; i >= 0; i--) { const e = els[i], [a, b, c, d] = bbox(e); if (x >= a - pad && x <= c + pad && y >= b - pad && y <= d + pad) { if (e.t === 'pen') { if (e.pts!.some(p => Math.hypot(p[0] - x, p[1] - y) < 8 / view.z + e.w)) return e; continue; } if ((e.t === 'line' || e.t === 'arrow')) { const dx = e.x2 - e.x1, dy = e.y2 - e.y1, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - e.x1) * dx + (y - e.y1) * dy) / L)); if (Math.hypot(e.x1 + t * dx - x, e.y1 + t * dy - y) < 8 / view.z) return e; continue; } return e; } } }

  function down(ev: PointerEvent) {
    if (editing) commitText();
    svgEl!.setPointerCapture(ev.pointerId); const [x, y] = toWorld(ev);
    if (tool === 'hand' || space || ev.button === 1) { panning = { sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y }; return; }
    if (tool === 'select') { const h = hit(x, y); sel = h?.id ?? null; if (h) { snapshot(); moving = { id: h.id, sx: x, sy: y, orig: JSON.parse(JSON.stringify(h)) }; } return; }
    if (tool === 'eraser') { const h = hit(x, y); if (h) { snapshot(); els = els.filter(e => e.id !== h.id); } return; }
    if (tool === 'text') { const h = hit(x, y); if (h?.t === 'text') { editing = { x: h.x1, y: h.y1, id: h.id, value: h.text ?? '' }; } else editing = { x, y, value: '' }; queueMicrotask(() => document.getElementById('wb-text')?.focus()); return; }
    snapshot(); drawing = { id: nextId++, t: tool, x1: x, y1: y, x2: x, y2: y, pts: tool === 'pen' ? [[x, y, ev.pressure || 0.5]] : undefined, stroke, fill, w, rough: sketchy, seed: Math.floor(Math.random() * 2 ** 31) }; els = [...els, drawing];
  }
  function move(ev: PointerEvent) {
    if (panning) { view = { ...view, x: panning.vx + ev.clientX - panning.sx, y: panning.vy + ev.clientY - panning.sy }; return; }
    const [x, y] = toWorld(ev);
    if (moving) { const dx = x - moving.sx, dy = y - moving.sy, o = moving.orig; els = els.map(e => e.id !== moving!.id ? e : { ...e, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy, pts: o.pts?.map(p => [p[0] + dx, p[1] + dy, p[2]] as [number, number, number]) }); return; }
    if (tool === 'eraser' && ev.buttons) { const h = hit(x, y); if (h) els = els.filter(e => e.id !== h.id); return; }
    if (!drawing) return; const d = drawing;
    if (d.t === 'pen') d.pts = [...d.pts!, [x, y, ev.pressure || 0.5]]; else if (ev.shiftKey && (d.t === 'rect' || d.t === 'ellipse' || d.t === 'diamond')) { const s = Math.max(Math.abs(x - d.x1), Math.abs(y - d.y1)); d.x2 = d.x1 + Math.sign(x - d.x1 || 1) * s; d.y2 = d.y1 + Math.sign(y - d.y1 || 1) * s; } else { d.x2 = x; d.y2 = y; }
    els = els.map(e => (e.id === d.id ? { ...d } : e));
  }
  function up() { if (drawing && drawing.t !== 'pen' && Math.hypot(drawing.x2 - drawing.x1, drawing.y2 - drawing.y1) < 3) { els = els.filter(e => e.id !== drawing!.id); undo.pop(); } drawing = null; moving = null; panning = null; persist(); }
  function wheel(ev: WheelEvent) {
    ev.preventDefault(); const r = svgEl!.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
    if (ev.ctrlKey || ev.metaKey) { const z = Math.min(5, Math.max(0.15, view.z * Math.exp(-ev.deltaY * 0.01))); view = { z, x: mx - ((mx - view.x) / view.z) * z, y: my - ((my - view.y) / view.z) * z }; }
    else view = { ...view, x: view.x - ev.deltaX, y: view.y - ev.deltaY };
  }
  function zoomBy(f: number) { const r = svgEl!.getBoundingClientRect(), mx = r.width / 2, my = r.height / 2, z = Math.min(5, Math.max(0.15, view.z * f)); view = { z, x: mx - ((mx - view.x) / view.z) * z, y: my - ((my - view.y) / view.z) * z }; }
  function commitText() {
    if (!editing) return; const v = editing.value.replace(/\s+$/, ''), ed = editing; editing = null;
    if (ed.id) { snapshot(); els = v ? els.map(e => (e.id === ed.id ? { ...e, text: v } : e)) : els.filter(e => e.id !== ed.id); }
    else if (v) { snapshot(); els = [...els, { id: nextId++, t: 'text', x1: ed.x, y1: ed.y, x2: ed.x, y2: ed.y, text: v, stroke, fill: 'none', w, rough: false, seed: 1, size: fontSize }]; }
    persist();
  }
  function key(ev: KeyboardEvent) {
    if (editing || ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement || ev.target instanceof HTMLSelectElement) return;
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); if (ev.shiftKey) doRedo(); else doUndo(); return; }
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); doRedo(); return; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel !== null) { snapshot(); els = els.filter(e => e.id !== sel); sel = null; return; }
    if (ev.key === ' ') { space = true; return; }
    const t = TOOLS.find(x => x[1].toLowerCase() === ev.key.toLowerCase()); if (t && !ev.metaKey && !ev.ctrlKey) tool = t[0];
  }
  // ── rendering ──
  type P = { d: string; stroke: string; fill: string; sw: number };
  function paths(e: El): P[] {
    const o = { seed: e.seed, stroke: e.stroke, strokeWidth: e.w, roughness: e.rough ? 1.2 : 0, bowing: e.rough ? 1 : 0, fill: e.fill === 'none' ? undefined : e.fill, fillStyle: e.rough ? 'hachure' : 'solid', hachureGap: 6 + e.w, disableMultiStroke: !e.rough };
    const x = Math.min(e.x1, e.x2), y = Math.min(e.y1, e.y2), W = Math.abs(e.x2 - e.x1), H = Math.abs(e.y2 - e.y1);
    let ds;
    if (e.t === 'rect') ds = [gen.rectangle(x, y, W, H, o)];
    else if (e.t === 'ellipse') ds = [gen.ellipse(x + W / 2, y + H / 2, W, H, o)];
    else if (e.t === 'diamond') ds = [gen.polygon([[x + W / 2, y], [x + W, y + H / 2], [x + W / 2, y + H], [x, y + H / 2]], o)];
    else if (e.t === 'line') ds = [gen.line(e.x1, e.y1, e.x2, e.y2, o)];
    else if (e.t === 'arrow') { const a = Math.atan2(e.y2 - e.y1, e.x2 - e.x1), l = Math.min(20, Math.hypot(e.x2 - e.x1, e.y2 - e.y1) * 0.4) + e.w * 2; ds = [gen.line(e.x1, e.y1, e.x2, e.y2, o), gen.linearPath([[e.x2 - l * Math.cos(a - 0.45), e.y2 - l * Math.sin(a - 0.45)], [e.x2, e.y2], [e.x2 - l * Math.cos(a + 0.45), e.y2 - l * Math.sin(a + 0.45)]], o)]; }
    else return [];
    return ds.flatMap(d => gen.toPaths(d).map(p => ({ d: p.d, stroke: p.stroke, fill: p.fill ?? 'none', sw: p.strokeWidth })));
  }
  function penPath(e: El): string { const s = getStroke(e.pts!, { size: e.w * 3 + 2, thinning: 0.55, smoothing: 0.5, streamline: 0.5, simulatePressure: e.pts!.every(p => p[2] === 0.5) }); if (!s.length) return ''; return s.reduce((acc, [x0, y0], i, arr) => { const [x1, y1] = arr[(i + 1) % arr.length]; acc.push(x0.toFixed(1), y0.toFixed(1), ((x0 + x1) / 2).toFixed(1), ((y0 + y1) / 2).toFixed(1)); return acc; }, ['M', ...s[0].map(v => v.toFixed(1)), 'Q']).join(' ') + ' Z'; }
  const cache = new Map<string, P[] | string>();
  function render(e: El): P[] | string { const k = JSON.stringify(e); let r = cache.get(k); if (!r) { r = e.t === 'pen' ? penPath(e) : paths(e); cache.set(k, r); if (cache.size > 4000) cache.clear(); } return r; }
  const selBox = $derived.by(() => { const e = els.find(x => x.id === sel); return e ? bbox(e) : null; });

  // ── export ──
  function exportSvg(): string {
    if (!els.length) return ''; const b = els.map(bbox), x0 = Math.min(...b.map(v => v[0])) - 30, y0 = Math.min(...b.map(v => v[1])) - 30, x1 = Math.max(...b.map(v => v[2])) + 30, y1 = Math.max(...b.map(v => v[3])) + 30;
    const body = els.map(e => { if (e.t === 'pen') return `<path d="${penPath(e)}" fill="${e.stroke}"/>`; if (e.t === 'text') return (e.text ?? '').split('\n').map((l, i) => `<text x="${e.x1}" y="${e.y1 + (e.size ?? 24) * (i + 1)}" font-family="Virgil, 'Comic Sans MS', 'Segoe Print', cursive" font-size="${e.size ?? 24}" fill="${e.stroke}">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join(''); return (paths(e)).map(p => `<path d="${p.d}" stroke="${p.stroke}" stroke-width="${p.sw}" fill="${p.fill}" stroke-linecap="round"/>`).join(''); }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" width="${Math.round(x1 - x0)}" height="${Math.round(y1 - y0)}"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="#ffffff"/>${body}</svg>`;
  }
  function dl(b: Blob, n: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  async function png() { const s = exportSvg(); if (!s) return; const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await img.decode(); const c = document.createElement('canvas'); c.width = img.width * 2; c.height = img.height * 2; c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => b && dl(b, 'whiteboard.png')); }
  function load(f: File) { void f.text().then(t => { try { const d = JSON.parse(t); if (!Array.isArray(d.elements)) throw 0; snapshot(); els = d.elements; nextId = Math.max(0, ...els.map(e => e.id)) + 1; persist(); } catch { msg = 'That is not a convertFlow whiteboard file.'; } }); }
  function clearAll() { if (!els.length) return; snapshot(); els = []; sel = null; persist(); }
  function restyle(p: Partial<El>) { if (p.stroke) stroke = p.stroke; if (p.fill) fill = p.fill; if (p.w) w = p.w; if (sel !== null) { snapshot(); els = els.map(e => (e.id === sel ? { ...e, ...p } : e)); } }
  const keyUp = (e: KeyboardEvent) => { if (e.key === ' ') space = false; };
  onDestroy(persist);
</script>

<svelte:window onkeydown={key} onkeyup={keyUp} />
<div class="wb">
  <div class="bar">
    <div class="grp">{#each TOOLS as [t, k, l] (t)}<button class="tool" class:on={tool === t} title="{l} ({k})" aria-label={l} onclick={() => { tool = t; sel = null; }}>{ICON[t]}</button>{/each}</div>
    <div class="grp">{#each STROKES as c (c)}<button class="sw" class:on={stroke === c} style:background={c} aria-label="Stroke {c}" onclick={() => restyle({ stroke: c })}></button>{/each}<input type="color" value={stroke} oninput={e => restyle({ stroke: (e.currentTarget as HTMLInputElement).value })} aria-label="Custom stroke" /></div>
    <div class="grp">{#each FILLS as c (c)}<button class="sw" class:on={fill === c} class:none={c === 'none'} style:background={c === 'none' ? 'transparent' : c} aria-label="Fill {c}" onclick={() => restyle({ fill: c })}></button>{/each}</div>
    <div class="grp"><select value={w} onchange={e => restyle({ w: Number((e.currentTarget as HTMLSelectElement).value) })} aria-label="Stroke width"><option value={1}>Thin</option><option value={2}>Medium</option><option value={4}>Bold</option><option value={7}>Heavy</option></select>
      <label><input type="checkbox" bind:checked={sketchy} /> Hand-drawn</label>{#if tool === 'text'}<select bind:value={fontSize} aria-label="Text size"><option value={16}>S</option><option value={24}>M</option><option value={36}>L</option><option value={56}>XL</option></select>{/if}</div>
    <div class="grp"><button onclick={doUndo} title="Undo (⌘Z)">↶</button><button onclick={doRedo} title="Redo (⇧⌘Z)">↷</button><button onclick={() => zoomBy(1 / 1.2)} title="Zoom out">−</button><span class="z">{Math.round(view.z * 100)}%</span><button onclick={() => zoomBy(1.2)} title="Zoom in">+</button><button onclick={() => (view = { x: 0, y: 0, z: 1 })} title="Reset view">⌂</button></div>
    <div class="grp"><button onclick={png}>PNG</button><button onclick={() => { const s = exportSvg(); if (s) dl(new Blob([s], { type: 'image/svg+xml' }), 'whiteboard.svg'); }}>SVG</button><button onclick={() => dl(new Blob([JSON.stringify({ app: 'convertFlow whiteboard', version: 1, elements: els })], { type: 'application/json' }), 'whiteboard.cfboard.json')}>Save</button><label class="file">Open<input type="file" accept=".json" onchange={e => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) load(f); }} /></label><button onclick={clearAll}>Clear</button><label><input type="checkbox" bind:checked={bgGrid} /> Grid</label></div>
  </div>
  <div class="canvas" class:grid={bgGrid} style:background-position="{view.x}px {view.y}px" style:background-size="{24 * view.z}px {24 * view.z}px">
    <svg bind:this={svgEl} class="t-{tool}" class:panning={space} role="application" aria-label="Whiteboard" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheel={wheel} ondblclick={e => { const [x, y] = toWorld(e); const h = hit(x, y); if (h?.t === 'text') { editing = { x: h.x1, y: h.y1, id: h.id, value: h.text ?? '' }; queueMicrotask(() => document.getElementById('wb-text')?.focus()); } }}>
      <g transform="translate({view.x} {view.y}) scale({view.z})">
        {#each els as e (e.id)}
          {#if e.t === 'pen'}<path d={render(e) as string} fill={e.stroke} />
          {:else if e.t === 'text'}{#if editing?.id !== e.id}{#each (e.text ?? '').split('\n') as l, i (i)}<text x={e.x1} y={e.y1 + (e.size ?? 24) * (i + 1)} font-size={e.size ?? 24} fill={e.stroke} class="hand">{l}</text>{/each}{/if}
          {:else}{#each render(e) as P[] as p, i (i)}<path d={p.d} stroke={p.stroke} stroke-width={p.sw} fill={p.fill} stroke-linecap="round" stroke-linejoin="round" />{/each}{/if}
        {/each}
        {#if selBox}<rect x={selBox[0] - 6} y={selBox[1] - 6} width={selBox[2] - selBox[0] + 12} height={selBox[3] - selBox[1] + 12} fill="none" stroke="#4dabf7" stroke-dasharray="6 4" stroke-width={1 / view.z} />{/if}
      </g>
    </svg>
    {#if editing}<textarea id="wb-text" class="edit hand" style:left="{editing.x * view.z + view.x}px" style:top="{editing.y * view.z + view.y}px" style:font-size="{fontSize * view.z}px" style:color={stroke} bind:value={editing.value} onblur={commitText} onkeydown={e => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); commitText(); } }} rows="1" placeholder="Type…"></textarea>{/if}
    {#if !els.length && !editing}<p class="empty">Pick a tool and start drawing. Hold Space or use ✋ to pan, ⌘/Ctrl + scroll to zoom, Shift for squares and circles.</p>{/if}
  </div>
  {#if msg}<p class="err">{msg}</p>{/if}
  <p class="hint">Your board is kept in this browser and never uploaded. Use Save to keep a copy you can open later or send to someone.</p>
</div>

<style>
  .wb { display: flex; flex-direction: column; gap: 8px; }
  .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } .grp { display: flex; gap: 3px; align-items: center; padding: 3px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); font-size: 12px; color: var(--ink-dim); } .grp label { display: flex; gap: 4px; align-items: center; padding: 0 4px; }
  button { background: none; border: 1px solid transparent; border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 4px 9px; cursor: pointer; } button:hover { border-color: var(--border); } .tool { width: 32px; padding: 4px 0; font-size: 15px; } .tool.on { background: var(--accent); color: var(--accent-ink); }
  .sw { width: 20px; height: 20px; padding: 0; border: 1px solid var(--border); border-radius: 50%; } .sw.on { outline: 2px solid var(--accent); outline-offset: 1px; } .sw.none { background: repeating-linear-gradient(45deg, transparent 0 4px, var(--border) 4px 5px) !important; }
  input[type=color] { width: 22px; height: 22px; border: 0; padding: 0; background: none; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 12px; padding: 3px 4px; } .z { min-width: 40px; text-align: center; }
  .file { cursor: pointer; padding: 4px 9px !important; } .file input { display: none; }
  .canvas { position: relative; height: 70vh; min-height: 420px; background-color: #fff; border: 1px solid var(--border); border-radius: var(--r-m, 8px); overflow: hidden; }
  .canvas.grid { background-image: radial-gradient(circle, #d0d4da 1px, transparent 1.2px); }
  svg { width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair; } svg.t-select { cursor: default; } svg.t-hand, svg.panning { cursor: grab; } svg.t-text { cursor: text; } svg.t-eraser { cursor: cell; }
  .hand { font-family: Virgil, 'Comic Sans MS', 'Segoe Print', 'Bradley Hand', cursive; }
  .edit { position: absolute; background: transparent; border: 1px dashed #4dabf7; outline: none; resize: none; min-width: 120px; line-height: 1.25; padding: 0; field-sizing: content; }
  .empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; text-align: center; padding: 20px; color: #8a8f98; font-size: 14px; pointer-events: none; margin: 0; }
  .hint { font-size: 12px; color: var(--muted); margin: 0; } .err { font-size: 13px; color: var(--danger, #e5484d); margin: 0; }
</style>
