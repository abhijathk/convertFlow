<script lang="ts">
  import type { CalcResult } from '../../lib/toolkit/types';
  let { calc, part = 'main', pv = (v: string) => v }: { calc: CalcResult; part?: 'main' | 'below'; /** Professional mode's number shape */ pv?: (v: string) => string } = $props();
  const PAL = ['#4f8ef7', '#7fb83a', '#e0556b', '#2bb5c9', '#e0a63b', '#9b7be0'];
  let tab = $state(0);
  const cur = $derived(calc.schedule ? calc.schedule.tabs[Math.min(tab, calc.schedule.tabs.length - 1)] : null);
  const total = $derived((calc.donut?.slices ?? []).reduce((s, x) => s + Math.max(0, x.value), 0));
  const arcs = $derived.by(() => { let a = -Math.PI / 2; return (calc.donut?.slices ?? []).map((s, i) => { const f = total ? Math.max(0, s.value) / total : 0, a0 = a, a1 = a + f * Math.PI * 2; a = a1; const R = 54, r = 32, big = a1 - a0 > Math.PI ? 1 : 0, p = (rad: number, ang: number) => `${(60 + rad * Math.cos(ang)).toFixed(2)} ${(60 + rad * Math.sin(ang)).toFixed(2)}`; return { d: f >= 0.9999 ? `M60 ${60 - R}A${R} ${R} 0 1 1 59.9 ${60 - R}L59.9 ${60 - r}A${r} ${r} 0 1 0 60 ${60 - r}Z` : f <= 0 ? '' : `M${p(R, a0)}A${R} ${R} 0 ${big} 1 ${p(R, a1)}L${p(r, a1)}A${r} ${r} 0 ${big} 0 ${p(r, a0)}Z`, color: PAL[i % PAL.length], pct: f * 100, label: s.label }; }); });
  const short = (v: number, money: boolean) => { const a = Math.abs(v); const s = a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K' : a.toFixed(a < 10 && a % 1 ? 1 : 0); return (money ? '$' : '') + (v < 0 ? '-' : '') + s.replace('.0', ''); };
  const niceMax = (v: number) => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
  const chart = $derived.by(() => {
    const l = calc.line; if (!l?.series.length) return null; const xs = l.series.flatMap(s => s.points.map(p => p[0])), ys = l.series.flatMap(s => s.points.map(p => p[1])), x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = niceMax(Math.max(...ys)), y0 = Math.min(0, Math.min(...ys)), W = 360, H = 200, L = 52, B = 26, T = 8, Rr = 10;
    const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - Rr), Y = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
    return { W, H, L, B, X, Y, y0, y1, x0, x1, yt: [0, 1, 2, 3, 4].map(i => y0 + ((y1 - y0) * i) / 4), xt: [0, 1, 2, 3, 4].map(i => x0 + ((x1 - x0) * i) / 4), paths: l.series.map((s, i) => ({ name: s.name, color: PAL[i % PAL.length], d: s.points.map((p, k) => `${k ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('') })) };
  });
</script>

{#if part === 'main'}
<div class="cr">
  {#if calc.headline}<div class="head"><span>{calc.headline.label}</span><strong>{pv(calc.headline.value)}</strong></div>{/if}
  {#each calc.tables ?? [] as t}
    {#if t.title}<h3>{t.title}</h3>{/if}
    {@const texty = t.rows.some(r => r.cells.some(c => c.length > 26))}
    <div class="scroll"><table class="sum" class:texty>
      {#if t.head}<thead><tr>{#each t.head as h, i}<th class:l={i === 0 || texty}>{h}</th>{/each}</tr></thead>{/if}
      <tbody>{#each t.rows as r}<tr class:strong={r.strong}>{#each r.cells as c, i}{#if i === 0}<th scope="row" class="l">{c}</th>{:else}<td>{pv(c)}</td>{/if}{/each}</tr>{/each}</tbody>
    </table></div>
  {/each}
  {#if calc.donut && total > 0}
    <div class="donut"><svg viewBox="0 0 120 120" role="img" aria-label={calc.donut.title ?? 'Breakdown'}>{#each arcs as a}{#if a.d}<path d={a.d} fill={a.color} />{/if}{/each}</svg>
      <ul>{#each arcs as a}<li><i style="background:{a.color}"></i>{a.label} <small>{a.pct.toFixed(a.pct < 10 ? 1 : 0)}%</small></li>{/each}</ul></div>
  {/if}
  {#if calc.notes?.length}<div class="notes">{#each calc.notes as n}<p>{n}</p>{/each}</div>{/if}
</div>
{:else if calc.schedule || chart}
  <div class="below">
    {#if calc.schedule}
      <div class="sched">
        <h3>{calc.schedule.title}</h3>
        {#if calc.schedule.tabs.length > 1}<div class="tabs" role="tablist">{#each calc.schedule.tabs as t, i}<button role="tab" aria-selected={tab === i} class:on={tab === i} onclick={() => (tab = i)}>{t.label}</button>{/each}</div>{/if}
        {#if cur}<div class="tbl"><table><thead><tr>{#each cur.head as h}<th>{h}</th>{/each}</tr></thead><tbody>{#each cur.rows as r}<tr>{#each r as c}<td>{c}</td>{/each}</tr>{/each}</tbody></table></div>{/if}
      </div>
    {/if}
    {#if chart}
      <div class="chart">
        {#if calc.line?.title}<h3>{calc.line.title}</h3>{/if}
        <svg viewBox="0 0 {chart.W} {chart.H}" role="img" aria-label={calc.line?.title ?? 'Chart'}>
          {#each chart.yt as y}<line x1={chart.L} x2={chart.W - 10} y1={chart.Y(y)} y2={chart.Y(y)} class="grid" /><text x={chart.L - 6} y={chart.Y(y) + 3} text-anchor="end">{short(y, !!calc.line?.money)}</text>{/each}
          {#each chart.xt as x}<text x={chart.X(x)} y={chart.H - 8} text-anchor="middle">{+x.toFixed(1)}</text>{/each}
          {#each chart.paths as p}<path d={p.d} fill="none" stroke={p.color} stroke-width="2" stroke-linejoin="round" />{/each}
        </svg>
        <ul class="legend">{#each chart.paths as p}<li><i style="background:{p.color}"></i>{p.name}</li>{/each}{#if calc.line?.xLabel}<li class="x">{calc.line.xLabel}</li>{/if}</ul>
      </div>
    {/if}
  </div>
{/if}

<style>
  .cr { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; background: var(--accent); color: var(--accent-ink); padding: 10px 14px; border-radius: var(--r-s, 4px); } .head span { font-size: 14px; } .head strong { font-size: 24px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  h3 { margin: 6px 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); font-weight: 600; }
  .scroll { overflow-x: auto; max-width: 100%; } table.texty td, table.texty th { text-align: left; vertical-align: top; overflow-wrap: anywhere; } table.texty th.l { min-width: 90px; }
  table { border-collapse: collapse; width: 100%; font-size: 13px; font-variant-numeric: tabular-nums; }
  table.sum th, table.sum td { padding: 7px 10px; border-bottom: 1px solid var(--border); text-align: right; } table.sum th.l { text-align: left; font-weight: 400; color: var(--ink-dim); } table.sum td { color: var(--ink); white-space: nowrap; }
  table.sum thead th { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); } tr.strong th, tr.strong td { background: color-mix(in srgb, var(--accent) 10%, transparent); font-weight: 700; color: var(--ink); }
  .donut { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; padding: 6px 0; } .donut svg { width: 130px; height: 130px; flex: none; } .donut ul, .legend { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; font-size: 13px; color: var(--ink-dim); } .donut li, .legend li { display: flex; align-items: center; gap: 8px; } i { width: 11px; height: 11px; border-radius: 2px; flex: none; } small { color: var(--muted); }
  .notes p { margin: 0 0 6px; font-size: 12px; color: var(--muted); line-height: 1.5; }
  .below { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 20px 28px; align-items: start; margin-top: 8px; } .below:has(.sched):not(:has(.chart)), .below:has(.chart):not(:has(.sched)) { grid-template-columns: minmax(0, 1fr); }
  .tabs { display: flex; gap: 2px; margin: 6px 0; } .tabs button { background: none; border: 0; border-bottom: 2px solid transparent; color: var(--ink-dim); font: inherit; font-size: 13px; padding: 5px 12px; cursor: pointer; } .tabs button.on { color: var(--ink); border-bottom-color: var(--accent); font-weight: 600; }
  .tbl { max-height: 430px; overflow: auto; border: 1px solid var(--border); border-radius: var(--r-s, 4px); } .tbl th { position: sticky; top: 0; background: var(--surface); font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); padding: 7px 10px; text-align: right; } .tbl th:first-child, .tbl td:first-child { text-align: left; } .tbl td { padding: 6px 10px; text-align: right; border-top: 1px solid var(--border); white-space: nowrap; } .tbl tbody tr:nth-child(even) td { background: color-mix(in srgb, var(--ink) 3%, transparent); }
  .chart svg { width: 100%; height: auto; max-width: 480px; } .chart text { fill: var(--muted); font-size: 9px; } .chart .grid { stroke: var(--border); stroke-width: 1; } .legend { flex-direction: row; flex-wrap: wrap; gap: 6px 16px; margin-top: 4px; } .legend .x { margin-left: auto; color: var(--muted); }
  @media (max-width: 760px) { .below { grid-template-columns: minmax(0, 1fr); } table.sum th, table.sum td { padding: 7px 6px; font-size: 12px; } .head strong { font-size: 21px; } }
</style>
