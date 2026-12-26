<script lang="ts">
  import { saveFile } from '../../../lib/save-file';
  import { parseData, fit, bestFit, linearStats, FIT_NAMES, type FitKind, type Fit, type Pt } from '../../../lib/toolkit/fit-core';
  let { def }: { def: unknown } = $props();
  void def;
  const EX: [string, string][] = [['Beer–Lambert calibration', '# concentration (mM), absorbance\n0 0.002\n0.1 0.121\n0.2 0.238\n0.3 0.366\n0.4 0.479\n0.5 0.602'], ['First-order decay (ln plot)', '# time (s), concentration (M)\n0 1.00\n10 0.61\n20 0.37\n30 0.22\n40 0.135\n50 0.082'], ['Vapour pressure vs T', '# T (K), P (kPa)\n300 3.5\n320 10.6\n340 27.2\n360 62\n373 101.3'], ['Titration curve', '# mL base, pH\n0 1.0\n10 1.4\n20 2.0\n24 2.9\n24.9 4.0\n25 7.0\n25.1 10.0\n26 11.0\n30 12.0']];
  let text = $state(EX[0][1]), kind = $state<FitKind | 'none' | 'best'>('linear'), title = $state(''), xl = $state('x'), yl = $state('y'), logx = $state(false), logy = $state(false), lines = $state(false), grid = $state(true), xin = $state(''), yin = $state('');
  const parsed = $derived.by((): { pts: Pt[]; err: string } => { try { return { pts: parseData(text), err: '' }; } catch (e) { return { pts: [], err: (e as Error).message }; } });
  const res = $derived.by((): { fit?: Fit; err: string } => { if (kind === 'none' || parsed.pts.length < 2) return { err: '' }; try { return { fit: kind === 'best' ? bestFit(parsed.pts) : fit(parsed.pts, kind), err: '' }; } catch (e) { return { err: (e as Error).message }; } });
  const stats = $derived.by(() => { try { return parsed.pts.length > 2 ? linearStats(parsed.pts) : undefined; } catch { return undefined; } });
  // On a phone the drawing is laid out at nearly its shown size, so its labels stay readable.
  const phone = typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches;
  const W = phone ? 300 : 640, H = phone ? 280 : 400, M = phone ? { l: 52, r: 10, t: 32, b: 48 } : { l: 62, r: 18, t: 34, b: 52 };
  const FS = phone ? { tick: 13, axis: 14, title: 16, eq: 13 } : { tick: 11, axis: 12, title: 15, eq: 11 };
  const tx = (v: number, on: boolean) => (on ? Math.log10(Math.max(v, 1e-300)) : v);
  const box = $derived.by(() => { const p = parsed.pts.filter(q => (!logx || q.x > 0) && (!logy || q.y > 0)); if (!p.length) return { x0: 0, x1: 1, y0: 0, y1: 1 }; const xs = p.map(q => tx(q.x, logx)), ys = p.map(q => tx(q.y, logy)); let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); if (x0 === x1) { x0 -= 1; x1 += 1; } if (y0 === y1) { y0 -= 1; y1 += 1; } const px = (x1 - x0) * 0.05, py = (y1 - y0) * 0.08; return { x0: x0 - px, x1: x1 + px, y0: y0 - py, y1: y1 + py }; });
  const X = (v: number) => M.l + ((tx(v, logx) - box.x0) / (box.x1 - box.x0)) * (W - M.l - M.r), Y = (v: number) => H - M.b - ((tx(v, logy) - box.y0) / (box.y1 - box.y0)) * (H - M.t - M.b);
  function ticks(a: number, b: number, log: boolean): { v: number; label: string }[] { if (log) { const out = []; for (let e = Math.ceil(a); e <= Math.floor(b); e++) out.push({ v: e, label: (10 ** e).toPrecision(1).replace(/\.0+(e|$)/, '$1') }); return out; } const span = b - a, raw = span / 6, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw) ?? mag, out = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-12; v += step) out.push({ v: +v.toPrecision(12), label: String(+v.toPrecision(6)) }); return out; }
  const xt = $derived(ticks(box.x0, box.x1, logx)), yt = $derived(ticks(box.y0, box.y1, logy));
  const px = (t: number) => M.l + ((t - box.x0) / (box.x1 - box.x0)) * (W - M.l - M.r), py = (t: number) => H - M.b - ((t - box.y0) / (box.y1 - box.y0)) * (H - M.t - M.b);
  const curve = $derived.by(() => { const f = res.fit; if (!f) return ''; const pts: string[] = []; for (let i = 0; i <= 200; i++) { const t = box.x0 + ((box.x1 - box.x0) * i) / 200, x = logx ? 10 ** t : t, y = f.f(x); if (!Number.isFinite(y) || (logy && y <= 0)) continue; const yy = Y(y); if (yy < -2000 || yy > 3000) continue; pts.push(`${pts.length ? 'L' : 'M'}${px(t).toFixed(1)},${yy.toFixed(1)}`); } return pts.join(''); });
  const path = $derived(parsed.pts.filter(q => (!logx || q.x > 0) && (!logy || q.y > 0)).sort((a, b) => a.x - b.x).map((q, i) => `${i ? 'L' : 'M'}${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(''));
  const predY = $derived(res.fit && xin.trim() !== '' && Number.isFinite(+xin) ? res.fit.f(+xin) : NaN), predX = $derived(stats && yin.trim() !== '' && Number.isFinite(+yin) ? stats.xAt(+yin) : NaN);
  const g = (v: number) => (Number.isFinite(v) ? String(+v.toPrecision(5)) : '—');
  let svg = $state<SVGSVGElement>();
  function exportSvg() { if (!svg) return ''; return new XMLSerializer().serializeToString(svg); }
  function download(kind: 'svg' | 'png') { const s = exportSvg(); if (!s) return; if (kind === 'svg') { void saveFile('plot.svg', new Blob([s], { type: 'image/svg+xml' })); return; } const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => { if (b) void saveFile('plot.png', b); }); }; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); }
  async function loadFile(e: Event) { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) text = await f.text(); }
  async function copy(t: string) { try { await navigator.clipboard.writeText(t); } catch { /* clipboard unavailable */ } }
</script>
<div class="ps">
  <div class="ctl">
    <label class="wide">Data (x y per line, comma, space or tab)<textarea bind:value={text} rows="9" spellcheck="false"></textarea></label>
    <div class="side">
      <label>Example <select onchange={e => { text = EX[+e.currentTarget.value][1]; e.currentTarget.selectedIndex = 0; }}><option>Load an example…</option>{#each EX as [n], i}<option value={i}>{n}</option>{/each}</select></label>
      <label>Open a CSV / text file <input type="file" accept=".csv,.txt,.tsv,text/plain" onchange={loadFile} /></label>
      <label>Curve fit <select bind:value={kind}><option value="none">None</option><option value="best">Best fit (automatic)</option>{#each Object.entries(FIT_NAMES) as [k, n]}<option value={k}>{n}</option>{/each}</select></label>
      <label>Title <input bind:value={title} /></label><div class="two"><label>x label <input bind:value={xl} /></label><label>y label <input bind:value={yl} /></label></div>
      <div class="chks"><label class="chk"><input type="checkbox" bind:checked={logx} /> log x</label><label class="chk"><input type="checkbox" bind:checked={logy} /> log y</label><label class="chk"><input type="checkbox" bind:checked={lines} /> join points</label><label class="chk"><input type="checkbox" bind:checked={grid} /> grid</label></div>
    </div>
  </div>
  {#if parsed.err}<div class="error" role="alert">{parsed.err}</div>{/if}{#if res.err}<div class="error" role="alert">{res.err}</div>{/if}
  <svg bind:this={svg} viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Plot of {yl} against {xl}" font-family="sans-serif">
    <rect width={W} height={H} fill="#fff" />
    {#if title}<text x={W / 2} y="20" text-anchor="middle" font-size={FS.title} font-weight="600" fill="#111">{title}</text>{/if}
    {#each xt as t}{#if grid}<line x1={px(t.v)} x2={px(t.v)} y1={M.t} y2={H - M.b} stroke="#e6e8ec" />{/if}<line x1={px(t.v)} x2={px(t.v)} y1={H - M.b} y2={H - M.b + 5} stroke="#444" /><text x={px(t.v)} y={H - M.b + 18} text-anchor="middle" font-size={FS.tick} fill="#333">{t.label}</text>{/each}
    {#each yt as t}{#if grid}<line y1={py(t.v)} y2={py(t.v)} x1={M.l} x2={W - M.r} stroke="#e6e8ec" />{/if}<line y1={py(t.v)} y2={py(t.v)} x1={M.l - 5} x2={M.l} stroke="#444" /><text x={M.l - 8} y={py(t.v) + 4} text-anchor="end" font-size={FS.tick} fill="#333">{t.label}</text>{/each}
    <rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} fill="none" stroke="#444" />
    {#if lines && path}<path d={path} fill="none" stroke="#9aa3b2" stroke-width="1.2" />{/if}
    {#if curve}<path d={curve} fill="none" stroke="#e5484d" stroke-width="2" />{/if}
    {#each parsed.pts as q}{#if (!logx || q.x > 0) && (!logy || q.y > 0)}<circle cx={X(q.x)} cy={Y(q.y)} r="4" fill="#2f6fed" stroke="#fff" stroke-width="1"><title>({q.x}, {q.y})</title></circle>{/if}{/each}
    <text x={(M.l + W - M.r) / 2} y={H - 10} text-anchor="middle" font-size={FS.axis} fill="#111">{xl}</text><text transform="translate(16 {(M.t + H - M.b) / 2}) rotate(-90)" text-anchor="middle" font-size={FS.axis} fill="#111">{yl}</text>
    {#if res.fit}
      <!-- the equation and R² sit on two lines inside the plot; a long equation is squeezed to fit rather than cut off -->
      {@const room = W - M.l - M.r - 16}
      {@const fits = (t: string) => t.length * FS.eq * 0.56 <= room}
      {@const r2 = `R² = ${g(res.fit.r2)}`}
      <!-- rising data fills the top right, so the label goes top left; falling data gets it top right -->
      {@const pts = [...parsed.pts].sort((a, b) => a.x - b.x)}
      {@const rising = pts.length > 1 && pts[pts.length - 1].y > pts[0].y}
      {@const ex = rising ? M.l + 8 : W - M.r - 8}
      {@const anchor = rising ? 'start' : 'end'}
      <text x={ex} y={M.t + 16} text-anchor={anchor} font-size={FS.eq} fill="#e5484d" textLength={fits(res.fit.eq) ? undefined : room} lengthAdjust="spacingAndGlyphs">{res.fit.eq}</text>
      <text x={ex} y={M.t + 18 + FS.eq} text-anchor={anchor} font-size={FS.eq} fill="#e5484d">{r2}</text>
    {/if}
  </svg>
  <div class="row"><button onclick={() => download('png')}>Download PNG</button><button onclick={() => download('svg')}>Download SVG</button><button onclick={() => copy(res.fit?.eq ?? '')} disabled={!res.fit}>Copy equation</button><span class="dim">{parsed.pts.length} points</span></div>
  {#if res.fit}
    <div class="tbl"><div><b>{kind === 'best' ? `Best fit: ${FIT_NAMES[res.fit.kind]}` : FIT_NAMES[res.fit.kind]}</b></div><div>{res.fit.eq}</div><div>R² = {g(res.fit.r2)} · RMSE = {g(res.fit.rmse)}</div>{#if res.fit.note}<div class="dim">{res.fit.note}</div>{/if}
      <div class="pred"><label>Predict y at x = <input bind:value={xin} placeholder="x" /></label>{#if xin.trim() !== ''}<b>y = {g(predY)}</b>{/if}</div></div>
  {/if}
  {#if stats}
    <div class="tbl"><div><b>Linear calibration statistics</b></div><div>Slope = {g(stats.slope)} ± {g(stats.seSlope)} · Intercept = {g(stats.intercept)} ± {g(stats.seIntercept)} · R² = {g(stats.r2)}</div>
      <div class="pred"><label>Unknown: x for a measured y = <input bind:value={yin} placeholder="y" /></label>{#if yin.trim() !== ''}<b>x = {g(predX)}</b>{/if}</div></div>
  {/if}
</div>
<style>
  .ps { display: flex; flex-direction: column; gap: 12px; min-width: 0; } .ctl { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 14px; } .side { display: flex; flex-direction: column; gap: 8px; }
  label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); } .chk { flex-direction: row; align-items: center; gap: 5px; color: var(--ink-dim); font-size: 13px; } .chks { display: flex; flex-wrap: wrap; gap: 4px 14px; } .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  textarea, input:not([type='checkbox']):not([type='file']), select { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: 13px/1.5 var(--font-family-mono, ui-monospace, monospace); padding: 6px 8px; width: 100%; box-sizing: border-box; } select { font-family: inherit; }
  svg { width: 100%; max-width: 760px; height: auto; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: #fff; } .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; } .dim { color: var(--muted); font-size: 12px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:disabled { opacity: .4; }
  .tbl { border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; } .pred { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; } .pred label { flex-direction: row; align-items: center; gap: 6px; } .pred input { width: 110px; }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 10px; font-size: 13px; }
  @media (max-width: 760px) { .ctl { grid-template-columns: minmax(0, 1fr); } } /* minmax(0, …): a long option name never widens the column past the screen */
  /* Dark theme: drawings keep their white "paper" (and export that way) but show inverted, light lines on a dark panel, with hues turned back so element and series colours stay recognisable. */
  :global(:root:not([data-theme="light"])) svg { filter: invert(.9) hue-rotate(180deg); border-color: transparent; }
</style>
