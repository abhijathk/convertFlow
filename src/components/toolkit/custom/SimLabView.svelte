<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import type { ToolDef } from '../../../lib/toolkit/types';
  import { defaults, isNum, isSel, isText, type Param, type Plot, type SimDef, type Theme, type Values } from '../../../lib/physics/types';
  import { makeCam, readTheme } from '../../../lib/physics/gfx';
  import { loadFamily } from '../../../lib/physics/registry';
  let { def }: { def: ToolDef } = $props();

  let sims = $state<SimDef[]>([]), cur = $state<SimDef>(), values = $state<Values>({}), running = $state(true), speed = $state(1), loading = $state(true), err = $state(''), readouts = $state<[string, string][]>([]), simTime = $state(0), query = $state(''), showFormulas = $state(true);
  let S: any, t = 0, raf = 0, last = 0, dirty = true, lastSample = 0, lastRead = 0, theme: Theme | undefined, cv = $state<HTMLCanvasElement>(), box = $state<HTMLDivElement>(), cssW = 0, cssH = 0, dpr = 1, ro: ResizeObserver | undefined, dragging = false;
  interface Rec { x: number[]; ys: number[][]; xy: number[] }
  let recs: Rec[] = [], plotEls: (HTMLCanvasElement | undefined)[] = $state([]);
  const SKEY = `physlab:${def.id}`;

  const groups = $derived.by(() => { const out: { name: string; items: SimDef[] }[] = []; for (const s of sims) { if (query.trim() && !`${s.title} ${s.group} ${s.blurb} ${(s.keywords ?? []).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase())) continue; let g = out.find(x => x.name === s.group); if (!g) out.push((g = { name: s.group, items: [] })); g.items.push(s); } return out; });

  function resetSim(keepValues = true) { if (!cur) return; if (!keepValues) values = defaults(cur.params); try { S = cur.init($state.snapshot(values)); err = ''; } catch (e) { err = (e as Error).message; S = undefined; } t = 0; simTime = 0; lastSample = 0; recs = (cur.plots ?? []).map(p => ({ x: [], ys: (p.series ?? []).map(() => []), xy: [] })); dirty = true; refreshReadouts(); }
  async function select(s: SimDef) { cur = s; try { sessionStorage.setItem(SKEY, s.id); } catch { /* ignore */ } values = defaults(s.params); running = true; speed = s.speed ?? 1; await tick(); sizeCanvas(); resetSim(true); }
  onMount(() => {
    const observer = new MutationObserver(() => {
      if (cv) { theme = readTheme(cv); dirty = true; }
    });
    observer.observe(document.documentElement, { attributeFilter: ['data-accent', 'data-theme', 'data-a11y-contrast'] });
    return () => observer.disconnect();
  });
  onMount(async () => {
    try { sims = await loadFamily(def.id); } catch (e) { err = (e as Error).message; loading = false; return; }
    loading = false; let id = ''; try { id = sessionStorage.getItem(SKEY) ?? ''; } catch { /* ignore */ } const hash = location.hash.match(/sim=([\w-]+)/)?.[1]; await select(sims.find(s => s.id === (hash || id)) ?? sims[0]);
    ro = new ResizeObserver(() => { sizeCanvas(); dirty = true; }); if (box) ro.observe(box); raf = requestAnimationFrame(frame);
  });
  onDestroy(() => { cancelAnimationFrame(raf); ro?.disconnect(); });

  function sizeCanvas() { if (!cv || !box || !cur) return; theme = readTheme(cv); dpr = Math.min(2, window.devicePixelRatio || 1); cssW = Math.max(200, box.clientWidth); const aspect = cur.world?.aspect ?? 16 / 10; cssH = Math.round(cssW / aspect); cv.style.height = cssH + 'px'; cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); }
  const camOf = () => makeCam(cssW, cssH, cur?.world?.width ?? 10, cur?.world?.cx ?? 0, cur?.world?.cy ?? 0);
  const snap = () => $state.snapshot(values) as Values;

  function frame(ts: number) {
    raf = requestAnimationFrame(frame); const real = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts; if (!cur || !cv || S === undefined) return; const p = snap();
    const animated = !!cur.step || cur.animate; let advance = false;
    if (running && animated) {
      advance = true; let remain = real * speed; const h = cur.dt ?? 1 / 600; let n = 0;
      if (cur.step) { try { while (remain > 1e-9 && n < 4000) { const d = Math.min(h, remain); cur.step(S, d, p, t); t += d; remain -= d; n++; } } catch (e) { err = (e as Error).message; running = false; } } else t += remain;
      const iv = cur.sample ?? 1 / 60; if (t - lastSample >= iv) { lastSample = t; record(p); }
    }
    if (advance || dirty) { draw(p); dirty = false; drawPlots(); }
    if (ts - lastRead > 120) { lastRead = ts; simTime = t; refreshReadouts(p); }
  }
  function record(p: Values) {
    const plots = cur?.plots ?? []; plots.forEach((pl, i) => { const r = recs[i]; if (!r || pl.data) return; if (pl.kind === 'xy') { r.xy.push(pl.x!.get(S, t, p), pl.y!.get(S, t, p)); const max = (pl.trail ?? 3000) * 2; if (r.xy.length > max) r.xy.splice(0, r.xy.length - max); } else { r.x.push(t); (pl.series ?? []).forEach((s, k) => r.ys[k].push(s.get(S, t, p))); const w = (pl.window ?? 12); while (r.x.length > 1 && t - r.x[0] > w * 4) { r.x.shift(); r.ys.forEach(y => y.shift()); } } });
  }
  function refreshReadouts(p: Values = snap()) { if (cur?.readouts && S !== undefined) { try { readouts = cur.readouts(S, p, t); } catch { readouts = []; } } else readouts = []; }
  function draw(p: Values) {
    const c = cv!.getContext('2d'); if (!c || !theme || !cur) return; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = theme.bg; c.fillRect(0, 0, cssW, cssH); c.save();
    try { cur.draw({ c, cam: camOf(), t, w: cssW, h: cssH, theme, dpr }, S, p); } catch (e) { err = (e as Error).message; running = false; } c.restore();
  }
  // ── plots ──
  function nice(a: number, b: number, n = 5): number[] { const span = b - a || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw) ?? mag, out: number[] = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toPrecision(10)); return out; }
  const PAL = (th: Theme) => [th.accent, th.a2, th.a3, th.a4, '#ff9f4a', '#7ad7f0'];
  function drawPlot(pl: Plot, r: Rec, el: HTMLCanvasElement) {
    if (!theme) return; const w = el.clientWidth, h = 170, d = dpr; if (el.width !== Math.round(w * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); } const c = el.getContext('2d')!; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    const ink = getComputedStyle(el).color || '#ddd', L = 46, R = 10, T = 8, B = 26, pal = PAL(theme);
    let xs: number[] = [], ys: number[][] = [], xmin = 0, xmax = 1; const series = pl.series ?? [];
    if (pl.kind === 'xy') { const n = r.xy.length / 2; xs = []; const a: number[] = [], b: number[] = []; for (let i = 0; i < n; i++) { a.push(r.xy[2 * i]); b.push(r.xy[2 * i + 1]); } xs = a; ys = [b]; } else { const win = pl.window ?? 12, hi = r.x.length ? r.x[r.x.length - 1] : 0; xmax = Math.max(hi, win); xmin = xmax - win; const k0 = r.x.findIndex(v => v >= xmin); const i0 = k0 < 0 ? r.x.length : k0; xs = r.x.slice(i0); ys = r.ys.map(y => y.slice(i0)); }
    let lo = Infinity, hi2 = -Infinity; for (const y of ys) for (const v of y) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi2 = Math.max(hi2, v); }
    if (pl.yRange) { lo = pl.yRange[0]; hi2 = pl.yRange[1]; }
    if (pl.kind === 'xy') { xmin = Infinity; xmax = -Infinity; for (const v of xs) if (Number.isFinite(v)) { xmin = Math.min(xmin, v); xmax = Math.max(xmax, v); } }
    if (!Number.isFinite(lo)) { lo = -1; hi2 = 1; } if (!Number.isFinite(xmin)) { xmin = -1; xmax = 1; } if (pl.xRange) { xmin = pl.xRange[0]; xmax = pl.xRange[1]; } if (hi2 - lo < 1e-12) { lo -= 1; hi2 += 1; } if (xmax - xmin < 1e-12) { xmin -= 1; xmax += 1; } if (!pl.yRange) { const pad = (hi2 - lo) * 0.08; lo -= pad; hi2 += pad; } if (pl.kind === 'xy' && !pl.xRange) { const px = (xmax - xmin) * 0.08; xmin -= px; xmax += px; }
    const X = (v: number) => L + ((v - xmin) / (xmax - xmin)) * (w - L - R), Y = (v: number) => T + (1 - (v - lo) / (hi2 - lo)) * (h - T - B);
    c.font = '10px system-ui, sans-serif'; c.fillStyle = ink; c.strokeStyle = 'rgba(150,160,180,0.22)'; c.lineWidth = 1; c.textAlign = 'right'; c.textBaseline = 'middle';
    for (const v of nice(lo, hi2, 4)) { c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w - R, Y(v)); c.stroke(); c.fillText(String(+v.toPrecision(3)), L - 5, Y(v)); } c.textAlign = 'center'; c.textBaseline = 'top';
    for (const v of nice(xmin, xmax, 6)) { c.beginPath(); c.moveTo(X(v), T); c.lineTo(X(v), h - B); c.stroke(); c.fillText(String(+v.toPrecision(3)), X(v), h - B + 4); }
    c.strokeStyle = 'rgba(150,160,180,0.5)'; c.strokeRect(L, T, w - L - R, h - T - B);
    if (pl.kind === 'xy' && pl.points) { c.fillStyle = pal[0]; ys[0].forEach((v, i) => { c.fillRect(X(xs[i]) - 1, Y(v) - 1, 2.2, 2.2); }); } else if (pl.kind === 'xy') { c.beginPath(); ys[0].forEach((v, i) => (i ? c.lineTo(X(xs[i]), Y(v)) : c.moveTo(X(xs[i]), Y(v)))); c.strokeStyle = pal[0]; c.lineWidth = 1.3; c.stroke(); if (xs.length) { c.beginPath(); c.arc(X(xs[xs.length - 1]), Y(ys[0][ys[0].length - 1]), 3.5, 0, 7); c.fillStyle = pal[1]; c.fill(); } }
    else { ys.forEach((y, k) => { c.beginPath(); let started = false; y.forEach((v, i) => { if (!Number.isFinite(v)) { started = false; return; } started ? c.lineTo(X(xs[i]), Y(v)) : c.moveTo(X(xs[i]), Y(v)); started = true; }); c.strokeStyle = series[k].color ?? pal[k % pal.length]; c.lineWidth = 1.6; c.stroke(); }); }
    c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(pl.xLabel ?? (pl.kind === 'xy' ? '' : 'time (s)'), (L + w - R) / 2, h - 3);
    if (pl.yLabel) { c.save(); c.translate(10, (T + h - B) / 2); c.rotate(-Math.PI / 2); c.fillText(pl.yLabel, 0, 0); c.restore(); }
  }
  function drawPlots() { const p = snap(); (cur?.plots ?? []).forEach((pl, i) => { const el = plotEls[i], r = recs[i]; if (el && r) { if (pl.data && S !== undefined) { try { r.xy = pl.data(S, p, t); } catch { r.xy = []; } } drawPlot(pl, r, el); } }); }
  // ── interaction ──
  function ptr(e: PointerEvent, kind: 'down' | 'move' | 'up') { if (!cur?.pointer || !cv || S === undefined) return; const rc = cv.getBoundingClientRect(), cam = camOf(), x = cam.wx(e.clientX - rc.left), y = cam.wy(e.clientY - rc.top); if (kind === 'down') { dragging = true; cv.setPointerCapture(e.pointerId); } else if (kind === 'move' && !dragging) return; if (kind === 'up') dragging = false; cur.pointer(S, snap(), x, y, kind); dirty = true; }
  function setVal(k: string, v: number | string | boolean, resets?: boolean) { values[k] = v; if (resets) resetSim(true); else { try { cur?.onParams?.(S, snap()); } catch { /* ignore */ } } dirty = true; }
  function preset(i: number) { const pr = cur?.presets?.[i]; if (!pr || !cur) return; values = { ...defaults(cur.params), ...pr.values }; resetSim(true); }
  function toggle() { running = !running; if (running) last = 0; }
  function stepOnce() { if (!cur?.step || S === undefined) return; const p = snap(); const h = cur.dt ?? 1 / 600, n = Math.max(1, Math.round(1 / 60 / h)); for (let i = 0; i < n; i++) { cur.step(S, h, p, t); t += h; } record(p); dirty = true; }
  function key(e: KeyboardEvent) { if ((e.target as HTMLElement).closest('input,textarea,select,button')) return; if (e.key === ' ') { e.preventDefault(); toggle(); } else if (e.key === 'r' || e.key === 'R') resetSim(true); else if (e.key === 'ArrowRight' && !running) stepOnce(); }
  function savePng() { cv?.toBlob(b => { if (b) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${cur?.id ?? 'simulation'}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } }); }
  function saveCsv() { if (!cur?.plots) return; const rows: string[] = []; cur.plots.forEach((pl, i) => { const r = recs[i]; if (!r) return; rows.push(`# ${pl.title}`); if (pl.kind === 'xy') { rows.push('x,y'); for (let k = 0; k < r.xy.length; k += 2) rows.push(`${r.xy[k]},${r.xy[k + 1]}`); } else { rows.push(['t', ...(pl.series ?? []).map(s => s.name)].join(',')); r.x.forEach((tt, k) => rows.push([tt, ...r.ys.map(y => y[k])].join(','))); } rows.push(''); }); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' })); a.download = `${cur.id}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  async function full() { try { await box?.requestFullscreen?.(); } catch { /* not allowed */ } }
  const fmtVal = (p: Param, v: unknown) => (isNum(p) ? `${+Number(v).toPrecision(4)}${p.unit ? ' ' + p.unit : ''}` : String(v));
  const toSlider = (p: Param, v: number) => (isNum(p) && p.log ? (Math.log(v) - Math.log(p.min)) / (Math.log(p.max) - Math.log(p.min)) : isNum(p) ? v : 0);
  const fromSlider = (p: Param, s: number) => (isNum(p) && p.log ? Math.exp(Math.log(p.min) + s * (Math.log(p.max) - Math.log(p.min))) : s);
</script>
<svelte:window onkeydown={key} />
<div class="sl">
  {#if loading}<p class="dim">Loading simulations…</p>{/if}
  {#if err && !cur}<div class="error" role="alert">{err}</div>{/if}
  {#if sims.length}
    <nav class="picker" aria-label="Simulations">
      {#if sims.length > 8}<input type="search" placeholder="Search {sims.length} simulations" bind:value={query} aria-label="Search simulations" />{/if}
      {#each groups as g (g.name)}<div class="grp"><span class="gl">{g.name}</span><div class="btns">{#each g.items as s (s.id)}<button class:on={cur?.id === s.id} onclick={() => select(s)}>{s.title}</button>{/each}</div></div>{/each}
      {#if !groups.length}<span class="dim">No simulation matches “{query}”.</span>{/if}
    </nav>
  {/if}
  {#if cur}
    <header><h3>{cur.title}</h3><p>{cur.blurb}</p></header>
    {#if err}<div class="error" role="alert">{err} <button onclick={() => { err = ''; resetSim(true); running = true; }}>Reset</button></div>{/if}
    <div class="main">
      <div class="stage" bind:this={box}>
        <canvas bind:this={cv} onpointerdown={e => ptr(e, 'down')} onpointermove={e => ptr(e, 'move')} onpointerup={e => ptr(e, 'up')} onpointercancel={e => ptr(e, 'up')} class:grab={!!cur.pointer} aria-label="{cur.title} simulation"></canvas>
        <div class="bar">
          <button class="primary" onclick={toggle} disabled={!cur.step && !cur.animate}>{running ? 'Pause' : 'Play'}</button><button onclick={stepOnce} disabled={running || !cur.step} title="Advance one frame (→)">Step</button><button onclick={() => resetSim(true)}>Reset</button>
          {#if cur.step || cur.animate}<label class="spd">Speed <input type="range" min="0.05" max="4" step="0.05" bind:value={speed} /> <b>{speed.toFixed(2)}×</b></label>{/if}
          <span class="grow"></span><span class="dim">t = {simTime.toFixed(2)} s</span><button onclick={savePng} title="Save the picture">PNG</button>{#if cur.plots?.length}<button onclick={saveCsv} title="Download the plotted data">CSV</button>{/if}<button onclick={full} aria-label="Full screen">⤢</button>
        </div>
      </div>
      <aside class="side">
        {#if cur.presets?.length}<label class="fld">Presets<select onchange={e => { preset(+e.currentTarget.value); e.currentTarget.selectedIndex = 0; }}><option>Choose a preset…</option>{#each cur.presets as pr, i}<option value={i}>{pr.name}</option>{/each}</select></label>{/if}
        {#each cur.params.filter(q => !q.when || Object.entries(q.when).every(([k, vs]) => vs.includes(String(values[k])))) as p (p.key)}
          {#if isNum(p)}
            <label class="fld" title={p.hint}><span class="pl">{p.label}<b>{fmtVal(p, values[p.key])}</b></span><input type="range" min={p.log ? 0 : p.min} max={p.log ? 1 : p.max} step={p.log ? 0.001 : p.step ?? (p.max - p.min) / 200} value={toSlider(p, Number(values[p.key]))} oninput={e => setVal(p.key, p.log ? fromSlider(p, +e.currentTarget.value) : +e.currentTarget.value, p.resets)} /></label>
          {:else if isText(p)}
            <label class="fld" title={p.hint}>{p.label}<textarea rows={p.rows ?? 6} spellcheck="false" value={String(values[p.key])} onchange={e => setVal(p.key, e.currentTarget.value, p.resets ?? true)}></textarea></label>
          {:else if isSel(p)}
            <label class="fld" title={p.hint}>{p.label}<select value={String(values[p.key])} onchange={e => setVal(p.key, e.currentTarget.value, p.resets ?? true)}>{#each p.options as [v, l]}<option value={v}>{l}</option>{/each}</select></label>
          {:else}
            <label class="chk" title={p.hint}><input type="checkbox" checked={!!values[p.key]} onchange={e => setVal(p.key, e.currentTarget.checked, p.resets)} /> {p.label}</label>
          {/if}
        {/each}
        {#if readouts.length}<dl class="ro">{#each readouts as [k, v]}<dt>{k}</dt><dd>{v}</dd>{/each}</dl>{/if}
      </aside>
    </div>
    {#if cur.plots?.length}<div class="plots">{#each cur.plots as pl, i}<figure><figcaption>{pl.title}</figcaption><canvas bind:this={plotEls[i]} aria-label={pl.title}></canvas>{#if (pl.series?.length ?? 0) > 1}<div class="leg">{#each pl.series ?? [] as s, k}<span><i style="background:{s.color ?? ['#e5a336', '#4f9dff', '#46c28e', '#d96fd0', '#ff9f4a', '#7ad7f0'][k % 6]}"></i>{s.name}</span>{/each}</div>{/if}</figure>{/each}</div>{/if}
    <section class="about">
      <h4>How it works</h4>{#each cur.theory as para}<p>{para}</p>{/each}
      {#if cur.formulas?.length}<h4>Key equations</h4><div class="eq">{#each cur.formulas as f}<code>{f}</code>{/each}</div>{/if}
      {#if cur.model || cur.fidelity}<h4>Model &amp; accuracy</h4><p><b>{cur.fidelity === 'illustrative' ? 'Illustrative picture' : cur.fidelity === 'exact' ? 'Closed-form / exact results' : 'Numerical simulation'}.</b> {cur.model ?? ''}</p>{/if}
      {#if cur.explore?.length}<h4>Things to try</h4><ul>{#each cur.explore as x}<li>{x}</li>{/each}</ul>{/if}
      <p class="dim">Space plays or pauses · R resets · → steps one frame while paused. Everything runs on your device.</p>
    </section>
  {/if}
</div>
<style>
  .sl { display: flex; flex-direction: column; gap: 12px; min-width: 0; } .dim { color: var(--muted); font-size: 12px; margin: 0; }
  .picker { display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); max-height: 260px; overflow: auto; } .picker input { background: var(--bg, var(--surface)); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; }
  .grp { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; } .gl { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); min-width: 140px; } .btns { display: flex; flex-wrap: wrap; gap: 5px; flex: 1; }
  .picker button { background: none; border: 1px solid transparent; border-radius: var(--r-s, 4px); color: var(--ink-dim); font: inherit; font-size: 12.5px; padding: 3px 9px; cursor: pointer; } .picker button:hover { border-color: var(--border); color: var(--ink); } .picker button.on { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
  header h3 { margin: 0; font-size: 18px; } header p { margin: 3px 0 0; color: var(--ink-dim); font-size: 13px; }
  .main { display: grid; grid-template-columns: minmax(0, 1fr) 270px; gap: 14px; align-items: start; } .stage { min-width: 0; background: #0f1319; border-radius: var(--r-m, 8px); overflow: hidden; border: 1px solid var(--border); } .stage:fullscreen { display: flex; flex-direction: column; justify-content: center; }
  canvas { display: block; width: 100%; touch-action: none; } canvas.grab { cursor: grab; }
  .bar { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; padding: 8px 10px; background: var(--surface); border-top: 1px solid var(--border); } .grow { flex: 1; } .spd { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); } .spd input { width: 100px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 12.5px; padding: 5px 11px; cursor: pointer; } button:disabled { opacity: .4; cursor: default; } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; min-width: 64px; }
  .side { display: flex; flex-direction: column; gap: 10px; min-width: 0; } .fld { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); } .pl { display: flex; justify-content: space-between; gap: 8px; } .pl b { color: var(--ink); font-weight: 500; font-variant-numeric: tabular-nums; } .fld input[type='range'] { width: 100%; accent-color: var(--accent); } .fld textarea { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: 12px/1.45 var(--font-family-mono, ui-monospace, monospace); padding: 6px 8px; resize: vertical; } .fld select { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 5px 7px; }
  .chk { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink-dim); } .ro { margin: 4px 0 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 5px 12px; font-size: 12px; padding: 8px 10px; line-height: 1.35; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); } .ro dt { color: var(--muted); } .ro dd { margin: 0; text-align: right; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; color: var(--ink); }
  .plots { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 12px; } figure { margin: 0; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); padding: 8px 10px; color: var(--ink-dim); min-width: 0; } figcaption { font-size: 12px; font-weight: 600; color: var(--ink); margin-bottom: 4px; } figure canvas { height: 170px; } .leg { display: flex; gap: 12px; flex-wrap: wrap; font-size: 11px; margin-top: 4px; } .leg i { display: inline-block; width: 10px; height: 3px; margin-right: 4px; vertical-align: middle; }
  .about { border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 12px 16px; background: var(--surface); } .about h4 { margin: 10px 0 4px; font-size: 13px; } .about h4:first-child { margin-top: 0; } .about p { margin: 4px 0; font-size: 13.5px; line-height: 1.55; color: var(--ink-dim); } .about ul { margin: 4px 0; padding-left: 20px; font-size: 13px; color: var(--ink-dim); } .eq { display: flex; flex-direction: column; gap: 4px; } .eq code { font: 13px/1.5 var(--font-family-mono, ui-monospace, monospace); background: var(--bg, transparent); padding: 3px 8px; border-radius: var(--r-s, 4px); color: var(--ink); overflow-wrap: anywhere; }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 10px; font-size: 13px; }
  @media (max-width: 860px) { .main { grid-template-columns: 1fr; } .gl { min-width: 100%; } }
</style>
