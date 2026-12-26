<!-- A calculator's full result in a section app: everything the web app's results panel shows
     (headline, every table with all its columns, the breakdown donut, the chart, the schedule with its
     tabs, notes, the About text and the copy and download actions), laid out for a phone. -->
<script lang="ts">
  import type { ToolOutput } from '../../lib/toolkit/types';
  import { saveFile } from '../../lib/save-file';
  import { formatMoney, currencySymbol } from '../../lib/toolkit/countries';
  import { proValue, type ProSettings } from '../../lib/pro/format';
  import { checkedText } from '../../lib/pro/sources';
  import { publicPart } from '../../lib/app-settings';
  let { out, about, name, calcLayout = false, copy, pro, proInfo, tidy = (v: string) => v, secret = false }: {
    out: ToolOutput; about?: { title: string; text: string[] }; name: string; calcLayout?: boolean; copy: (t: string) => void;
    /** Professional mode settings, given only while the mode is on. */
    pro?: ProSettings;
    proInfo?: { source: string; inputs: [string, string][]; scenarios?: boolean; advice?: boolean };
    /** How the app writes a value (its own Settings: money to the dollar, molar mass decimals, hex style). */
    tidy?: (v: string, label?: string) => string;
    /** The result is a secret (a password, key or code): show it as dots until tapped. */
    secret?: boolean;
  } = $props();
  // Hidden secrets: each password, code or private key shows as dots until tapped, and hides again on a new result
  let revealed = $state<Record<string, boolean>>({});
  $effect(() => { void out; revealed = {}; });
  const secretItems = $derived.by(() => {
    if (!secret || !out.text?.trim()) return [];
    const t = out.text.replace(/\r/g, '').trim();
    return (/\n\s*\n/.test(t) ? t.split(/\n\s*\n/) : t.split('\n')).map(x => x.trim()).filter(Boolean);
  });
  const mask = (t: string) => { const first = t.split('\n')[0]; return t.includes('\n') ? (first.startsWith('-----') ? first + '\n' : '') + '•'.repeat(16) : '•'.repeat(Math.min(16, Math.max(8, t.length))); };
  const secretKey = (k: string) => secret && /secret|password|passphrase|private/i.test(k);
  const flip = (k: string) => (revealed = { ...revealed, [k]: !revealed[k] });
  // Professional mode reshapes numbers (significant figures, scientific notation); off, values show as the tool gives them
  const pv = (v: string, label?: string) => tidy(pro ? proValue(v, pro) : v, label);
  const workingText = $derived.by(() => {
    if (!pro) return '';
    const w = calc?.working, lines = [name, calc?.headline ? `${calc.headline.label}: ${pv(calc.headline.value, calc.headline.label)}` : ''];
    // a result without a calculator layout (stats, or text such as a cipher's output) is copied as shown
    if (!calc) { if (showStats) lines.push(...(out.stats ?? []).map(([k, v]) => `${k}: ${pv(v)}`)); if (out.text?.trim() && (textToo || !showStats)) lines.push('', out.text.trim()); }
    if (w?.formula) lines.push('', w.formula); if (w?.steps?.length) lines.push(...w.steps.map((x, i) => `${i + 1}. ${x}`));
    if (!w && proInfo?.inputs.length) lines.push('', 'Inputs used', ...proInfo.inputs.map(([k, v]) => `${k}: ${v}`));
    if (pro.sources && proInfo?.source) lines.push('', `Source: ${proInfo.source} (checked ${checkedText()})`);
    return lines.filter((x, i) => x !== '' || i > 0).join('\n').replace(/\n{3,}/g, '\n\n');
  });
  // side-by-side scenarios: keep one result as A, then change the values and compare
  type Snap = { head?: string; rows: [string, string][] };
  const snap = (): Snap => ({ head: calc?.headline ? pv(calc.headline.value, calc.headline.label) : undefined, rows: (calc?.tables?.[0]?.rows ?? []).filter(r => r.cells.length > 1).slice(0, 8).map(r => [r.cells[0], pv(r.cells[1])] as [string, string]).concat(!calc ? (out.stats ?? []).slice(0, 8).map(([k, v]) => [k, pv(v)] as [string, string]) : []) });
  let kept = $state<Snap | null>(null);
  $effect(() => { void name; kept = null; });
  const now = $derived(pro && proInfo?.scenarios && kept ? snap() : null);

  const PAL = ['#4f8ef7', '#7fb83a', '#e0556b', '#2bb5c9', '#e0a63b', '#9b7be0'];
  const calc = $derived(out.calc);
  // a table with more than three columns reads better as one block per row on a phone
  const wide = (t: { head?: string[]; rows: { cells: string[] }[] }) => Math.max(t.head?.length ?? 0, ...t.rows.map(r => r.cells.length)) > 3;
  const cols = (t: { head?: string[]; rows: { cells: string[] }[] }) => Math.max(t.head?.length ?? 0, ...t.rows.map(r => r.cells.length));
  const showStats = $derived(!!out.stats?.length && (!calc || !calcLayout));
  // When the summary rows don't already say what the text says (generated passwords, hashes, keys), the text shows too.
  const textToo = $derived.by(() => {
    if (calc || !showStats || !out.text?.trim()) return false;
    const said = (out.stats ?? []).flatMap(([k, v]) => [String(k).trim(), String(v).trim()]).filter(x => x.length > 1);
    return out.text.split('\n').some(l => l.trim() && !said.some(x => l.includes(x)));
  });
  // Columns (two or more spaces between values) keep their alignment and scroll sideways; codes, keys and hex use a fixed-width font
  const textCols = $derived(!!out.text && out.text.split('\n').some(l => /\S {2,}\S/.test(l.trim())));
  // Column text with the same number of columns on every line reads as a table
  const textRows = $derived.by(() => {
    if (!textCols || !out.text) return null;
    let r = out.text.split('\n').filter(l => l.trim()).map(l => l.trim().split(/ {2,}/));
    // a label padded on some lines ("Month  1" beside "Month 10") counts as one column
    const n = Math.min(...r.map(x => x.length)), most = Math.max(...r.map(x => x.length));
    if (most - n <= 1) r = r.map(x => (x.length > n ? [x.slice(0, x.length - n + 1).join(' '), ...x.slice(x.length - n + 1)] : x));
    return r.length > 1 && n > 1 && r.every(x => x.length === n) ? r : null;
  });
  const textCode = $derived(!!out.text && (textCols || /-----BEGIN|^[0-9A-Fa-f:\s]{16,}$|\S{28,}/m.test(out.text)));

  // donut
  const total = $derived((calc?.donut?.slices ?? []).reduce((s, x) => s + Math.max(0, x.value), 0));
  const arcs = $derived.by(() => {
    let a = -Math.PI / 2;
    return (calc?.donut?.slices ?? []).map((s, i) => {
      const f = total ? Math.max(0, s.value) / total : 0, a0 = a, a1 = a + f * Math.PI * 2; a = a1;
      const R = 54, r = 32, big = a1 - a0 > Math.PI ? 1 : 0, p = (rad: number, ang: number) => `${(60 + rad * Math.cos(ang)).toFixed(2)} ${(60 + rad * Math.sin(ang)).toFixed(2)}`;
      return { d: f >= 0.9999 ? `M60 ${60 - R}A${R} ${R} 0 1 1 59.9 ${60 - R}L59.9 ${60 - r}A${r} ${r} 0 1 0 60 ${60 - r}Z` : f <= 0 ? '' : `M${p(R, a0)}A${R} ${R} 0 ${big} 1 ${p(R, a1)}L${p(r, a1)}A${r} ${r} 0 ${big} 0 ${p(r, a0)}Z`, color: PAL[i % PAL.length], pct: f * 100, label: s.label, value: s.value };
    });
  });

  // line chart, drawn at about its shown size so the labels stay readable; tap or drag to read values
  const short = (v: number, money: boolean) => { const a = Math.abs(v); const s = a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K' : a.toFixed(a < 10 && a % 1 ? 1 : 0); return (v < 0 ? '-' : '') + (money ? currencySymbol() : '') + s.replace(/\.0(?=[KMB]?$)/, ''); };
  // money in the chart follows the country picked for the calculator (₹, €, A$…), like the rest of the result
  const full = (v: number, money: boolean) => (money ? formatMoney(v) : v.toLocaleString(undefined, { maximumFractionDigits: 4 }));
  const niceMax = (v: number) => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
  const chart = $derived.by(() => {
    const l = calc?.line; if (!l?.series.length) return null;
    const xs = l.series.flatMap(s => s.points.map(p => p[0])), ys = l.series.flatMap(s => s.points.map(p => p[1]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = niceMax(Math.max(...ys)), y0 = Math.min(0, Math.min(...ys)), W = 300, H = 210, L = 52, B = 28, T = 10, R = 8;
    const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), Y = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
    return { W, H, L, B, T, R, X, Y, x0, x1, yt: [0, 1, 2, 3, 4].map(i => y0 + ((y1 - y0) * i) / 4), xt: [0, 1, 2, 3, 4].map(i => x0 + ((x1 - x0) * i) / 4), paths: l.series.map((s, i) => ({ name: s.name, color: PAL[i % PAL.length], points: s.points, d: s.points.map((p, k) => `${k ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('') })) };
  });
  let readX = $state<number | null>(null);
  $effect(() => { void calc; readX = null; });
  function read(e: PointerEvent) {
    const c = chart; if (!c) return; const svg = e.currentTarget as SVGSVGElement; const r = svg.getBoundingClientRect(); if (!r.width) return;
    const ux = ((e.clientX - r.left) / r.width) * c.W, v = c.x0 + ((ux - c.L) / (c.W - c.L - c.R)) * (c.x1 - c.x0);
    const pts = c.paths[0].points; let best = pts[0]?.[0] ?? null, d = Infinity;
    for (const p of pts) { const dd = Math.abs(p[0] - v); if (dd < d) { d = dd; best = p[0]; } }
    readX = best;
  }
  const at = (pts: [number, number][], x: number) => pts.find(p => p[0] === x)?.[1];

  // schedule
  let tab = $state(0);
  $effect(() => { void calc?.schedule; tab = 0; });
  const cur = $derived(calc?.schedule ? calc.schedule.tabs[Math.min(tab, calc.schedule.tabs.length - 1)] : null);

  // A plain-text result ("Label: value" lines, padded columns, short headings, sentences) laid out as rows with the
  // label on the left and the value on the right, instead of one block of text that wraps unevenly on a phone.
  type Line = { k: 'kv'; label: string; value: string } | { k: 'text'; text: string };
  type Block = { head?: string; lines: Line[] };
  const blocks = $derived.by((): Block[] => {
    if (calc || showStats || !out.text) return [];
    return out.text.replace(/\r/g, '').split(/\n\s*\n/).map(g => g.split('\n').filter(l => l.trim())).filter(g => g.length).map(g => {
      const b: Block = { lines: [] };
      // a short first line is a heading, unless the group is a list of single values (PINs, codes, hashes)
      const values = g.every(l => !/\s/.test(l.trim()));
      if (g.length > 1 && !values && /\p{L}/u.test(g[0]) && g[0].length <= 40 && !/[:.]\s|[:.]$|\s{3,}/.test(g[0]) && !/^\s/.test(g[0])) b.head = g.shift()!.trim();
      for (const l of g) {
        const m = /^(\S[^:]{0,38}?):\s+(\S.*)$/.exec(l) ?? /^(\S.{0,38}?\S)\s{3,}(\S.*)$/.exec(l);
        if (m && m[2].length <= 48 && !/^\s/.test(l)) b.lines.push({ k: 'kv', label: m[1].trim(), value: m[2].trim() });
        else if (/^\s/.test(l) && b.lines.length && b.lines[b.lines.length - 1].k === 'text') (b.lines[b.lines.length - 1] as { text: string }).text += '\n' + l.trim();
        else b.lines.push({ k: 'text', text: l.trim() });
      }
      return b;
    });
  });

  // reagent sequences ("1. O₃  2. Me₂S") read better one step to a line
  const steps = (v: string): string[] | null => (/(^|\s)1\.\s.*\s2\.\s/.test(v) ? v.split(/\s+(?=\d+\.\s)/) : null);

  const intro = $derived(about?.text?.[0] ?? '');
  const slug = $derived(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'result');
</script>

{#if intro}<p class="intro">{intro}</p>{/if}

{#if calc?.headline}
  <div class="card headline"><small>{calc.headline.label}</small><strong>{pv(calc.headline.value, calc.headline.label)}</strong>
    {#if pro?.sources && proInfo?.source}<span class="src">{proInfo.source} · checked {checkedText()}</span>{/if}
  </div>
{/if}

{#if calc?.tables?.length}
  {#each calc.tables as t, ti}
    {#if t.title}<h4 class="sec">{t.title}</h4>{/if}
    <div class="card">
      {#if wide(t)}
        <!-- one block per row, each value under its column name -->
        {#each t.rows as r, i}
          {#if i}<div class="divider"></div>{/if}
          <div class="blockrow" class:strong={r.strong}>
            <b>{r.cells[0]}</b>
            {#each r.cells.slice(1) as c, k}<div class="kv"><small>{t.head?.[k + 1] ?? `Value ${k + 1}`}</small><span class:steps={!!steps(c)}>{@render val(c, t.head?.[k + 1])}</span></div>{/each}
          </div>
        {/each}
      {:else if cols(t) === 3}
        <table class="t3">
          {#if t.head}<thead><tr>{#each t.head as h}<th>{h}</th>{/each}</tr></thead>{/if}
          <tbody>{#each t.rows as r}<tr class:strong={r.strong}>{#each r.cells as c, i}{#if i === 0}<th scope="row">{c}</th>{:else}<td class:steps={!!steps(c)}>{@render val(c, t.head?.[i])}</td>{/if}{/each}</tr>{/each}</tbody>
        </table>
      {:else}
        {#if t.head}<div class="row thead"><small>{t.head[0]}</small>{#if t.head[1]}<small>{t.head[1]}</small>{/if}</div><div class="divider"></div>{/if}
        {#each t.rows as r, i}
          {#if i}<div class="divider"></div>{/if}
          <div class="row" class:strong={r.strong}><small>{r.cells[0]}</small>{#if r.cells.length > 1}<span class:steps={!!steps(r.cells[1])}>{@render val(r.cells[1], r.cells[0])}</span>{/if}</div>
        {/each}
      {/if}
    </div>
    {#if ti === 0 && calc.donut && total > 0}{@render donut()}{/if}
  {/each}
{/if}
{#snippet eye(shown: boolean)}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />{#if shown}<path d="M3 3l18 18" />{:else}<circle cx="12" cy="12" r="3" />{/if}</svg>{/snippet}
{#if secretItems.length}<div class="card textout" data-text-result data-secret>
  {#each secretItems as t, i}{#if i}<div class="divider"></div>{/if}
    {#if publicPart(t)}<pre class="code">{t}</pre>
    {:else}<button class="secret" aria-pressed={!!revealed['t' + i]} aria-label={revealed['t' + i] ? 'Hide this secret' : 'Show this secret'} onclick={() => flip('t' + i)}><pre class="code">{revealed['t' + i] ? t : mask(t)}</pre>{@render eye(!!revealed['t' + i])}</button>{/if}
  {/each}
  <small class="secnote">Tap to show. Tap again to hide.</small>
</div>
{:else if textToo && textRows}<div class="card textout" data-text-result><table class="ttab"><tbody>{#each textRows as r}<tr>{#each r as c, i}<td class:num={i > 0 && /^[-+−$€£¥₹]?[\d.,]/.test(c)}>{c}</td>{/each}</tr>{/each}</tbody></table></div>
{:else if textToo}<div class="card textout" data-text-result><pre class:code={textCode} class:cols={textCols} data-table-scroll={textCols ? '' : undefined}>{out.text}</pre></div>{/if}
{#if showStats}
  <div class="card">
    {#each out.stats ?? [] as [k, v], i}{#if i}<div class="divider"></div>{/if}{#if secretKey(k)}<button class="row secret" aria-label={revealed['s' + i] ? `Hide ${k}` : `Show ${k}`} onclick={() => flip('s' + i)}><small>{k}</small><span>{revealed['s' + i] ? pv(v, k) : '•'.repeat(12)}</span>{@render eye(!!revealed['s' + i])}</button>{:else}<div class="row"><small>{k}</small><span>{pv(v, k)}</span></div>{/if}{/each}
  </div>
{:else if !calc && out.text && !secretItems.length}
  {#each blocks as b}
    {#if b.head}<h4 class="sec">{b.head}</h4>{/if}
    <div class="card">
      {#each b.lines as l, i}
        {#if i}<div class="divider"></div>{/if}
        {#if l.k === 'kv'}<div class="row"><small>{l.label}</small><span>{pv(l.value, l.label)}</span></div>{:else}<p class="ptext">{l.text}</p>{/if}
      {/each}
    </div>
  {/each}
{/if}
{#if !calc?.tables?.length && calc?.donut && total > 0}{@render donut()}{/if}

{#snippet val(v: string, label?: string)}{#each steps(v) ?? [pv(v, label)] as x, i}{#if i}<br />{/if}{x}{/each}{/snippet}

{#if pro && (calc || showStats || out.text?.trim())}
  {#if !calc?.headline && pro.sources && proInfo?.source}<p class="srcline">{proInfo.source} · checked {checkedText()}</p>{/if}
  <div class="card working" data-pro="working">
    <div class="whead"><b>How this was worked out</b>
      <button class="cpy" aria-label="Copy the result and how it was worked out" onclick={() => copy(workingText)}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></svg></button></div>
    {#if calc?.working}
      {#if calc.working.formula}<code>{calc.working.formula}</code>{/if}
      <ol>{#each calc.working.steps as st}<li>{st}</li>{/each}</ol>
    {:else}
      <small class="wsub">Inputs used</small>
      <ul class="inputs">{#each proInfo?.inputs ?? [] as [k, v]}<li><span>{k}</span><b>{v}</b></li>{/each}</ul>
      {#if calc?.headline}<small class="wsub">Result</small><p class="wres">{calc.headline.label}: <b>{pv(calc.headline.value, calc.headline.label)}</b></p>{/if}
    {/if}
  </div>
  {#if proInfo?.scenarios}
    <div class="card scen" data-pro="scenarios">
      <div class="whead"><b>Compare scenarios</b>{#if kept}<button class="link" onclick={() => (kept = null)}>Clear</button>{/if}</div>
      {#if !kept}
        <small>Keep this result as scenario A, then change the values to compare it side by side.</small>
        <button class="act keep" onclick={() => (kept = snap())}>Keep as scenario A</button>
      {:else if now}
        <table class="cmp"><thead><tr><th></th><th>A</th><th>Now</th></tr></thead><tbody>
          {#if kept.head !== undefined}<tr class="strong"><th scope="row">{calc?.headline?.label ?? 'Result'}</th><td>{kept.head}</td><td>{now.head}</td></tr>{/if}
          {#each kept.rows as [k, v], i}<tr><th scope="row">{k}</th><td>{v}</td><td>{now.rows.find(r => r[0] === k)?.[1] ?? '—'}</td></tr>{/each}
        </tbody></table>
        <button class="act keep" onclick={() => (kept = snap())}>Keep the new result as A</button>
      {/if}
    </div>
  {/if}
  {#if proInfo?.advice}<p class="note advice" data-pro="advice">General information only, not financial advice. Rules change and your situation matters, so check with a licensed adviser or the tax office before you decide.</p>{/if}
{/if}

{#snippet donut()}
  {#if calc?.donut?.title}<h4 class="sec">{calc.donut.title}</h4>{/if}
  <div class="card donut">
    <svg viewBox="0 0 120 120" role="img" aria-label={calc?.donut?.title ?? 'Breakdown'}>{#each arcs as a}{#if a.d}<path d={a.d} fill={a.color} />{/if}{/each}</svg>
    <ul>{#each arcs as a}<li><i style="background:{a.color}"></i><span>{a.label}</span><b>{a.pct.toFixed(a.pct < 10 ? 1 : 0)}%</b></li>{/each}</ul>
  </div>
{/snippet}

{#if chart}
  <h4 class="sec">{calc?.line?.title ?? 'Chart'}</h4>
  <div class="card chart">
    <svg viewBox="0 0 {chart.W} {chart.H}" role="img" aria-label={calc?.line?.title ?? 'Chart'} onpointerdown={read} onpointermove={e => e.buttons && read(e)}>
      {#each chart.yt as y}<line x1={chart.L} x2={chart.W - chart.R} y1={chart.Y(y)} y2={chart.Y(y)} class="grid" /><text x={chart.L - 6} y={chart.Y(y) + 4} text-anchor="end">{short(y, !!calc?.line?.money)}</text>{/each}
      {#each chart.xt as x, i}<text x={chart.X(x)} y={chart.H - 8} text-anchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}>{+x.toFixed(1)}</text>{/each}
      {#each chart.paths as p}<path d={p.d} fill="none" stroke={p.color} stroke-width="2.4" stroke-linejoin="round" />{/each}
      {#if readX !== null}<line x1={chart.X(readX)} x2={chart.X(readX)} y1={chart.T} y2={chart.H - chart.B} class="cursor" />{#each chart.paths as p}{@const v = at(p.points, readX)}{#if v !== undefined}<circle cx={chart.X(readX)} cy={chart.Y(v)} r="4" fill={p.color} />{/if}{/each}{/if}
    </svg>
    <ul class="legend">{#each chart.paths as p}<li><i style="background:{p.color}"></i>{p.name}</li>{/each}{#if calc?.line?.xLabel}<li class="x">{calc.line.xLabel}</li>{/if}</ul>
    {#if readX !== null}
      <div class="readout"><small>{calc?.line?.xLabel ?? 'x'} {+readX.toFixed(2)}</small>{#each chart.paths as p}{@const v = at(p.points, readX)}{#if v !== undefined}<div class="row"><span class="ser"><i style="background:{p.color}"></i>{p.name}</span><span>{full(v, !!calc?.line?.money)}</span></div>{/if}{/each}</div>
    {:else}<small class="hint">Tap the chart to read its values.</small>{/if}
  </div>
{/if}

{#if calc?.schedule && cur}
  <h4 class="sec">{calc.schedule.title}</h4>
  <div class="card sched">
    {#if calc.schedule.tabs.length > 1}<div class="tabs" role="tablist">{#each calc.schedule.tabs as t, i}<button role="tab" aria-selected={tab === i} class:on={tab === i} onclick={() => (tab = i)}>{t.label}</button>{/each}</div>{/if}
    <div class="tbl" data-table-scroll><table><thead><tr>{#each cur.head as h}<th>{h}</th>{/each}</tr></thead><tbody>{#each cur.rows as r}<tr>{#each r as c}<td>{c}</td>{/each}</tr>{/each}</tbody></table></div>
    <small class="hint">{cur.rows.length} rows. Scroll the table sideways and down to see all of it.</small>
  </div>
{/if}

{#each calc?.notes ?? [] as n}<p class="note">{n}</p>{/each}

{#if calc && out.text}
  <div class="acts">
    <button class="act" onclick={() => copy(out.text)}>Copy results</button>
    <button class="act" onclick={() => void saveFile(`${slug}.txt`, new Blob([out.text], { type: 'text/plain;charset=utf-8' }))}>Save or share as text</button>
  </div>
{:else if !calc && out.text && (showStats || out.html)}
  <div class="acts"><button class="act" onclick={() => copy(out.text)}>Copy result</button></div>
{/if}

{#if about && about.text.length > 1}
  <div class="card about"><h4>About the {about.title.toLowerCase()}</h4>{#each about.text.slice(1) as p}<p>{p}</p>{/each}</div>
{/if}

<style>
  .card { background: var(--card); padding: 16px; border-radius: 23px; box-shadow: var(--shadow); margin-bottom: 12px; min-width: 0; }
  .divider { height: 1px; background: var(--line); margin: 10px 0; }
  small { color: var(--muted); font-size: calc(12px * var(--ts, 1)); line-height: 1.45; }
  .intro { margin: 14px 2px 2px; color: var(--muted); font-size: calc(13px * var(--ts, 1)); line-height: 1.5; }
  .sec { margin: 18px 4px 9px; font-size: calc(13px * var(--ts, 1)); font-weight: 650; color: var(--muted); letter-spacing: .02em; }
  .headline { background: var(--tint, var(--card)); margin-top: 16px; }
  .headline strong { display: block; font-size: calc(26px * var(--ts, 1)); font-weight: 700; letter-spacing: -.6px; margin-top: 2px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .row { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; }
  .row small { flex: 1; min-width: 0; font-size: calc(13px * var(--ts, 1)); }
  .row span { text-align: right; font-weight: 600; font-size: calc(14px * var(--ts, 1)); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; max-width: 62%; }
  .row.strong small, .blockrow.strong b { color: var(--ink); font-weight: 700; }
  .row.strong { background: color-mix(in srgb, var(--accent) 10%, transparent); margin: -4px -8px; padding: 4px 8px; border-radius: 10px; }
  .row.thead small { letter-spacing: 0; font-weight: 650; font-size: calc(12px * var(--ts, 1)); }
  .blockrow b { display: block; font-size: calc(14px * var(--ts, 1)); margin-bottom: 4px; overflow-wrap: anywhere; }
  .kv { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; padding: 2px 0; }
  .kv small { flex: none; max-width: 45%; }
  .kv span { text-align: right; font-size: calc(13px * var(--ts, 1)); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; min-width: 0; }
  table { width: 100%; border-collapse: collapse; font-size: calc(13px * var(--ts, 1)); font-variant-numeric: tabular-nums; }
  /* money and numbers never split across lines; only the row names wrap */
  .t3 th, .t3 td { padding: 7px 4px; border-bottom: 1px solid var(--line); text-align: right; }
  /* lines break only between words, so "$2,022.62" or "MONTHLY" never split, while a long heading such as
     "Molar solubility (mol/L)" can still take two lines */
  .t3 td { padding-left: 10px; }
  .t3 tbody th { overflow-wrap: break-word; hyphens: auto; }
  .t3 thead th { font-size: calc(12px * var(--ts, 1)); letter-spacing: 0; color: var(--muted); font-weight: 650; }
  .t3 tbody th { text-align: left; font-weight: 500; color: var(--muted); }
  .t3 tr.strong th, .t3 tr.strong td { font-weight: 700; color: var(--ink); background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .t3 thead th:first-child { text-align: left; }
  .donut { display: flex; gap: 16px; align-items: center; }
  .donut svg { width: 116px; height: 116px; flex: none; }
  ul { list-style: none; margin: 0; padding: 0; }
  .donut ul { display: flex; flex-direction: column; gap: 7px; min-width: 0; flex: 1; font-size: calc(13px * var(--ts, 1)); }
  .donut li { display: flex; align-items: center; gap: 8px; } .donut li span { flex: 1; min-width: 0; overflow-wrap: anywhere; } .donut li b { font-variant-numeric: tabular-nums; }
  i { width: 11px; height: 11px; border-radius: 3px; flex: none; display: inline-block; }
  .chart svg { width: 100%; height: auto; display: block; touch-action: pan-y; }
  .chart text { fill: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
  .chart .grid { stroke: var(--line); stroke-width: 1; } .chart .cursor { stroke: var(--ink); stroke-width: 1; stroke-dasharray: 3 3; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 8px; font-size: calc(13px * var(--ts, 1)); color: var(--ink); }
  .legend li { display: flex; align-items: center; gap: 7px; } .legend .x { margin-left: auto; color: var(--muted); }
  .readout { margin-top: 10px; display: grid; gap: 4px; background: var(--tint, var(--bg)); padding: 10px 12px; border-radius: 14px; }
  .ser { display: flex; align-items: center; gap: 7px; font-weight: 500 !important; text-align: left !important; max-width: none !important; }
  .hint { display: block; margin-top: 8px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .tabs button { min-height: 40px; padding: 0 14px; border-radius: 20px; background: var(--bg); color: var(--muted); font-size: calc(13px * var(--ts, 1)); font-weight: 600; }
  .tabs button.on { background: var(--tint, var(--bg)); color: var(--ink); }
  .tbl { max-height: 420px; overflow: auto; border: 1px solid var(--line); border-radius: 12px; }
  .tbl table { width: max-content; min-width: 100%; }
  .tbl th { position: sticky; top: 0; background: var(--card); font-size: calc(12px * var(--ts, 1)); letter-spacing: 0; color: var(--muted); padding: 8px 10px; text-align: right; z-index: 1; }
  .tbl td { padding: 7px 10px; text-align: right; border-top: 1px solid var(--line); white-space: nowrap; }
  .tbl th:first-child, .tbl td:first-child { text-align: left; position: sticky; left: 0; background: var(--card); }
  .tbl th:first-child { z-index: 2; }
  .note { margin: 12px 4px; color: var(--muted); font-size: calc(12px * var(--ts, 1)); line-height: 1.5; text-align: center; }
  .steps { text-align: left !important; }
  .secret { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 0; text-align: left; color: var(--ink); background: none; border: 0; }
  .secret pre { flex: 1; min-width: 0; }
  .secret svg { flex: none; color: var(--muted); }
  .row.secret span { flex: none; }
  .secnote { display: block; margin-top: 8px; color: var(--muted); font-size: calc(12px * var(--ts, 1)); }
  .ptext { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: calc(14px * var(--ts, 1)); line-height: 1.5; }
  .acts { display: flex; gap: 10px; margin: 6px 0 12px; }
  .act { flex: 1; min-height: 46px; border-radius: 23px; background: var(--card); color: var(--ink); font-weight: 600; font-size: calc(13px * var(--ts, 1)); box-shadow: var(--shadow); padding: 0 12px; }
  .about h4 { margin: 0 0 8px; font-size: calc(15px * var(--ts, 1)); }
  .about p { margin: 0 0 10px; color: var(--muted); font-size: calc(13px * var(--ts, 1)); line-height: 1.6; } .about p:last-child { margin: 0; }
  /* Professional mode */
  .headline .src, .srcline { display: block; margin-top: 6px; font-size: calc(11.5px * var(--ts, 1)); opacity: .85; }
  .srcline { margin: 0 4px 10px; color: var(--muted); }
  .whead { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
  .cpy { flex: none; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--key-accent, var(--accent)); background: var(--tint); border: 0; }
  .cpy svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
  .working code { display: block; background: var(--bg); border-radius: 12px; padding: 10px 12px; font-size: calc(13px * var(--ts, 1)); margin-bottom: 8px; overflow-wrap: anywhere; white-space: pre-wrap; }
  .working ol { margin: 0; padding-left: 20px; color: var(--muted); font-size: calc(13px * var(--ts, 1)); line-height: 1.6; }
  .wsub { display: block; margin: 6px 0 4px; color: var(--muted); }
  .inputs { list-style: none; margin: 0; padding: 0; font-size: calc(13px * var(--ts, 1)); }
  .inputs li { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; } .inputs li span { color: var(--muted); } .inputs li b { text-align: right; overflow-wrap: anywhere; }
  .wres { margin: 0; font-size: calc(13px * var(--ts, 1)); }
  .scen small { display: block; color: var(--muted); } .scen .keep { width: 100%; margin-top: 10px; }
  .cmp { width: 100%; border-collapse: collapse; font-size: calc(13px * var(--ts, 1)); } .cmp th, .cmp td { padding: 6px 4px; text-align: right; font-variant-numeric: tabular-nums; }
  .cmp th[scope=row] { text-align: left; font-weight: 500; color: var(--muted); overflow-wrap: break-word; } .cmp thead th { font-size: calc(11px * var(--ts, 1)); color: var(--muted); }
  .cmp tr.strong td { font-weight: 700; }
  .scen .link { background: none; border: 0; color: var(--key-accent, var(--accent)); font-weight: 600; font-size: calc(13px * var(--ts, 1)); }
  .advice { font-size: calc(12px * var(--ts, 1)); }
  .textout pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: inherit; font-size: calc(14px * var(--ts, 1)); line-height: 1.5; color: var(--ink); user-select: text; }
  .textout pre.code { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: calc(13px * var(--ts, 1)); }
  .ttab { width: 100%; border-collapse: collapse; font-size: calc(13px * var(--ts, 1)); font-variant-numeric: tabular-nums; }
  .ttab td { padding: 6px 4px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; } .ttab td:first-child { white-space: nowrap; padding-right: 10px; } .ttab tr:last-child td { border-bottom: 0; } .ttab td.num { text-align: right; white-space: nowrap; }
  .textout pre.cols { white-space: pre; overflow-wrap: normal; overflow-x: auto; }
</style>
