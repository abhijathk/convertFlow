<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ELEMENTS, CATEGORIES, type Element as El } from '../../../lib/toolkit/chem-data';
  let { def }: { def: unknown } = $props();
  void def;

  // Detailed, sourced data (PubChem: U.S. DOE Jefferson Lab & LANL, NIST, IUPAC CIAAW, IAEA AMDC) — loaded on demand.
  interface Iso { iso: string; mass?: string; abundance?: string }
  interface Nuc { iso: string; halfLife: string; decay?: string }
  interface Detail {
    weight?: string; config?: string; configShort?: string; ground?: string; oxCommon?: string; oxAll?: string; rEmp?: string; rCov?: string; rVdw?: string;
    enPauling?: string; enAllen?: string; ie1?: string; ea?: string; state?: string; appearance?: string; classification?: string; groupName?: string;
    density?: string; mp?: string; bp?: string; crust?: string; ocean?: string; year?: string; cpk?: string; nameOrigin?: string; history?: string;
    description?: string; uses?: string[]; sources?: string; natural?: Iso[]; longest?: Nuc[]; nuclideCount?: number;
  }
  let details = $state<Record<string, Detail> | null>(null), loadErr = $state('');
  onMount(() => { import('../../../lib/toolkit/elements-detail.json').then(m => (details = m.default as unknown as Record<string, Detail>)).catch(() => (loadErr = 'The detailed element data could not be loaded.')); });

  const COL: Record<string, string> = { 'alkali metal': '#f4848a', 'alkaline earth metal': '#f5b26f', 'transition metal': '#ecd56c', 'post-transition metal': '#9fd88b', metalloid: '#62cdb0', nonmetal: '#6fb6ee', halogen: '#a99cf4', 'noble gas': '#dc8ee2', lanthanide: '#eea0be', actinide: '#d6a2a2' };
  const STATE_COL: Record<string, string> = { solid: '#8ea4bf', liquid: '#5fb3ea', gas: '#f2b36b', unknown: '#7c8189' };
  type Mode = 'category' | 'block' | 'state' | 'en' | 'mass' | 'radius' | 'ie1' | 'ea' | 'mp' | 'bp' | 'density' | 'year';
  const MODES: [Mode, string, string][] = [['category', 'Category', ''], ['block', 'Block (s, p, d, f)', ''], ['state', 'State at a temperature', ''], ['en', 'Electronegativity (Pauling)', ''], ['mass', 'Atomic mass', 'u'], ['radius', 'Atomic radius', 'pm'], ['ie1', 'First ionisation energy', 'eV'], ['ea', 'Electron affinity', 'eV'], ['mp', 'Melting point', 'K'], ['bp', 'Boiling point', 'K'], ['density', 'Density', 'g/cm³'], ['year', 'Year discovered', '']];
  const BLOCK_COL: Record<string, string> = { s: '#f4848a', p: '#ecd56c', d: '#6fb6ee', f: '#9fd88b' };

  let mode = $state<Mode>('category'), query = $state(''), cat = $state(''), temp = $state(298), sel = $state<El>(ELEMENTS[25]), hover = $state<El | null>(null);
  let detailsEl = $state<HTMLElement>();

  const num = (s: string | undefined) => { const m = s?.match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : undefined; };
  // Numbers come from the sourced dataset once it has loaded (so the colours, inset and profile agree), else the built-in table.
  const NO_MP_AT_1ATM = new Set([2]); // helium only solidifies under pressure
  function prop(e: El, k: 'en' | 'ie1' | 'mp' | 'bp' | 'density'): number | undefined {
    const d = details?.[e.z]; if (!d) return e[k];
    if (k === 'mp' && NO_MP_AT_1ATM.has(e.z)) return undefined;
    const src = k === 'en' ? d.enPauling : d[k]; return src === undefined ? undefined : num(src);
  }
  function value(e: El, m: Mode): number | undefined {
    const d = details?.[e.z];
    switch (m) {
      case 'en': case 'ie1': case 'mp': case 'bp': case 'density': return prop(e, m);
      case 'mass': return e.mass; case 'radius': return e.radius;
      case 'ea': { const s = d?.ea?.match(/\(([-\d.]+) eV\)/)?.[1] ?? d?.ea?.match(/^([-\d.]+) eV/)?.[1]; return s !== undefined ? Number(s) : undefined; }
      case 'year': return d?.year ? (/ancient/i.test(d.year) ? undefined : num(d.year)) : undefined;
      default: return undefined;
    }
  }
  const range = $derived.by(() => { const v = ELEMENTS.map(e => value(e, mode)).filter((x): x is number => x !== undefined); return v.length ? [Math.min(...v), Math.max(...v)] : [0, 1]; });
  const LOG = new Set<Mode>(['mass', 'mp', 'bp', 'density']);
  function ramp(t: number) { // perceptual blue → teal → yellow → orange
    const stops = [[66, 103, 210], [45, 170, 170], [235, 200, 80], [232, 110, 60]], x = Math.max(0, Math.min(1, t)) * 3, i = Math.min(2, Math.floor(x)), f = x - i, a = stops[i], b = stops[i + 1];
    return `rgb(${a.map((c, k) => Math.round(c + (b[k] - c) * f)).join(',')})`;
  }
  function phase(e: El): 'solid' | 'liquid' | 'gas' | 'unknown' { const mp = prop(e, 'mp'), bp = prop(e, 'bp'); if (mp === undefined && bp !== undefined && temp >= bp) return 'gas'; if (mp === undefined) return NO_MP_AT_1ATM.has(e.z) ? 'liquid' : 'unknown'; if (temp < mp) return 'solid'; if (bp === undefined) return 'unknown'; return temp < bp ? 'liquid' : 'gas'; }
  function bg(e: El): string {
    if (mode === 'category') return COL[e.category];
    if (mode === 'block') return BLOCK_COL[e.block];
    if (mode === 'state') return STATE_COL[phase(e)];
    const v = value(e, mode); if (v === undefined) return 'var(--pt-empty)';
    const [lo, hi] = range; const t = LOG.has(mode) ? Math.log1p(v - lo) / Math.log1p(hi - lo || 1) : (v - lo) / (hi - lo || 1);
    return ramp(t);
  }
  const fmtV = (v: number | undefined) => (v === undefined ? '—' : Math.abs(v) >= 1000 ? Math.round(v).toString() : Number(v.toPrecision(3)).toString());
  const matches = (e: El) => { const q = query.trim().toLowerCase(); return (!q || e.name.toLowerCase().startsWith(q) || e.name.toLowerCase().includes(q) || e.sym.toLowerCase() === q || String(e.z) === q) && (!cat || e.category === cat); };
  const pos = (e: El) => (e.group !== null ? { r: e.period, c: e.group } : { r: e.z <= 71 ? 9 : 10, c: (e.z <= 71 ? e.z - 57 : e.z - 89) + 3 });
  const AT = new Map(ELEMENTS.map(e => { const p = pos(e); return [`${p.r},${p.c}`, e]; }));
  const shown = $derived(hover ?? sel);

  // Electron shells from the full configuration (e.g. "1s² 2s² 2p⁶ 3s¹" → [2, 8, 1]).
  const SUPD = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  function shells(e: El): number[] {
    const cfg = details?.[e.z]?.config ?? e.config, out: number[] = [];
    for (const m of cfg.matchAll(/(\d)([spdf])([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g)) { const n = +m[1], c = Number([...m[3]].map(ch => SUPD.indexOf(ch)).join('')); out[n - 1] = (out[n - 1] ?? 0) + c; }
    return Array.from(out, x => x ?? 0);
  }
  const selShells = $derived(shells(sel));
  const d = $derived(details?.[sel.z]);
  const ox = $derived((d?.oxCommon ?? '').split(/,\s*/).filter(Boolean));
  const abundance = (a?: string) => { const v = num(a?.replace(/\s/g, '')); return v === undefined ? 0 : v; };
  const predicted = (e: El) => e.z >= 104;
  // "IS=99.27 (10); α=100; SF=5.44e-5 (7)" → "α 100% · SF 5.4×10⁻⁵%" (natural abundance is shown in its own table).
  const SUPM: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const sci = (x: string) => x.replace(/^([\d.]+)e([-+]?\d+)$/i, (_, m, e) => `${Number(Number(m).toPrecision(2))}×10${String(Number(e)).replace(/./g, c => SUPM[c] ?? c)}`);
  function decay(raw?: string) {
    if (!raw) return '';
    return raw.split(';').map(t => t.trim().replace(/\s*\([^)]*\)$/, '')).filter(t => t && !t.startsWith('IS=')).map(t => { const m = t.match(/^(.+?)\s*([=<>~≈]+)\s*(.*)$/); if (!m) return t; const v = sci(m[3].trim()); return `${m[1]} ${m[2] === '=' ? '' : m[2]}${v}${/^[\d.×⁰-⁹⁻]+$/.test(v) || /×10/.test(v) ? '%' : ''}`; }).join(' · ').replace(/β-/g, 'β⁻').replace(/β\+/g, 'β⁺');
  }
  let more = $state<Record<string, boolean>>({});
  $effect(() => { void sel.z; more = {}; });

  async function pick(e: El, scroll = true) {
    sel = e; hover = null;
    if (!scroll) return; await tick();
    const r = detailsEl?.getBoundingClientRect(); if (r && r.top > innerHeight - 80) detailsEl?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  function key(ev: KeyboardEvent) {
    if ((ev.target as HTMLElement).closest('input,select,textarea')) return;
    const p = pos(sel); let n: El | undefined;
    if (ev.key === 'ArrowRight') n = ELEMENTS[Math.min(117, sel.z)]; else if (ev.key === 'ArrowLeft') n = ELEMENTS[Math.max(0, sel.z - 2)];
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { const dr = ev.key === 'ArrowDown' ? 1 : -1; for (let r = p.r + dr; r >= 1 && r <= 10; r += dr) { n = AT.get(`${r},${p.c}`); if (n) break; } }
    if (n) { ev.preventDefault(); sel = n; document.getElementById(`pt-el-${n.z}`)?.focus({ preventScroll: true }); }
  }
  const modeInfo = $derived(MODES.find(m => m[0] === mode)!);
</script>

<svelte:window onkeydown={key} />

<div class="ptv">
  <header class="head">
    <div><h2>Periodic Table of the Elements</h2><p>All 118 elements with sourced atomic, physical and isotope data. Click an element for its full profile below; use the arrow keys to move around.</p></div>
  </header>

  <div class="bar">
    <input type="search" placeholder="Search name, symbol or number…" bind:value={query} aria-label="Search elements" />
    <label>Colour by <select bind:value={mode}>{#each MODES as [k, n]}<option value={k}>{n}</option>{/each}</select></label>
    {#if mode === 'state'}<label class="temp">Temperature <input type="range" min="0" max="6000" step="1" bind:value={temp} aria-label="Temperature in kelvin" /> <b>{temp} K</b> <span>({(temp - 273.15).toFixed(0)} °C)</span><button type="button" onclick={() => (temp = 298)}>Room</button></label>{/if}
    {#if cat || query}<button type="button" class="clear" onclick={() => { cat = ''; query = ''; }}>Clear filter</button>{/if}
  </div>

  <div class="scroll">
    <div class="table" role="grid" aria-label="Periodic table">
      {#each Array.from({ length: 18 }, (_, i) => i + 1) as g}<span class="gh" style="grid-row:1;grid-column:{g + 1}">{g}</span>{/each}
      {#each [1, 2, 3, 4, 5, 6, 7] as p}<span class="ph" style="grid-row:{p + 1};grid-column:1">{p}</span>{/each}

      <!-- Inset key: the hovered / selected element -->
      <div class="inset" style="grid-row:2 / 5;grid-column:4 / 14" aria-hidden="true">
        <div class="ik" style="--c:{bg(shown)}">
          <small>{shown.z}</small><b>{shown.sym}</b><span>{shown.name}</span><i>{shown.mass}</i>
        </div>
        <div class="iinfo">
          <div class="iname">{shown.name} <em>{shown.category}</em></div>
          <div class="irow"><span>Configuration</span><b>{details?.[shown.z]?.configShort ?? shown.shortConfig}</b></div>
          <div class="irow"><span>Electronegativity</span><b>{prop(shown, 'en') ?? '—'}</b><span>Ionisation</span><b>{prop(shown, 'ie1') !== undefined ? `${fmtV(prop(shown, 'ie1'))} eV` : '—'}</b></div>
          <div class="irow"><span>Melting</span><b>{prop(shown, 'mp') !== undefined ? `${prop(shown, 'mp')} K` : '—'}</b><span>Boiling</span><b>{prop(shown, 'bp') !== undefined ? `${prop(shown, 'bp')} K` : '—'}</b></div>
          {#if mode !== 'category' && mode !== 'block' && mode !== 'state'}<div class="irow"><span>{modeInfo[1]}</span><b>{fmtV(value(shown, mode))} {modeInfo[2]}</b></div>{/if}
          {#if mode === 'state'}<div class="irow"><span>State at {temp} K</span><b>{phase(shown)}</b></div>{/if}
        </div>
      </div>

      {#each ELEMENTS as e (e.z)}{@const p = pos(e)}
        <button id="pt-el-{e.z}" class="el" class:sel={sel.z === e.z} class:dim={!matches(e)} class:pred={predicted(e)} role="gridcell" aria-selected={sel.z === e.z}
          style="grid-row:{p.r + 1};grid-column:{p.c + 1};--c:{bg(e)}"
          onclick={() => pick(e)} onmouseenter={() => (hover = e)} onmouseleave={() => (hover = null)} onfocus={() => (hover = null)}
          aria-label="{e.name}, {e.sym}, atomic number {e.z}">
          <small>{e.z}</small><b>{e.sym}</b><span class="nm">{e.name}</span><i>{mode === 'category' || mode === 'block' || mode === 'state' ? e.mass : fmtV(value(e, mode))}</i>
        </button>
      {/each}
      <span class="fref" style="grid-row:7;grid-column:4" title="Lanthanides 57–71">57–71</span>
      <span class="fref" style="grid-row:8;grid-column:4" title="Actinides 89–103">89–103</span>
      <span class="gap" style="grid-row:9;grid-column:1 / -1"></span>
      <span class="flbl" style="grid-row:10;grid-column:1 / 4">Lanthanides</span>
      <span class="flbl" style="grid-row:11;grid-column:1 / 4">Actinides</span>
    </div>
  </div>

  <div class="legend">
    {#if mode === 'category'}
      {#each CATEGORIES as c}<button type="button" class:on={cat === c} class:off={cat && cat !== c} onclick={() => (cat = cat === c ? '' : c)}><i style="background:{COL[c]}"></i>{c}</button>{/each}
      <span class="pl"><i class="hatch"></i>properties predicted (Z ≥ 104)</span>
    {:else if mode === 'block'}
      {#each ['s', 'p', 'd', 'f'] as b}<span><i style="background:{BLOCK_COL[b]}"></i>{b}-block</span>{/each}
    {:else if mode === 'state'}
      {#each Object.entries(STATE_COL) as [k, c]}<span><i style="background:{c}"></i>{k} at {temp} K</span>{/each}
    {:else}
      <span>{modeInfo[1]}</span><span class="rampv">{fmtV(range[0])}</span><i class="ramp"></i><span class="rampv">{fmtV(range[1])} {modeInfo[2]}</span>{#if LOG.has(mode)}<span class="note">log scale</span>{/if}<span class="pl"><i style="background:var(--pt-empty)"></i>no data</span>
    {/if}
  </div>

  <!-- Element profile -->
  <section class="detail" bind:this={detailsEl} aria-live="polite" aria-label="{sel.name} details">
    <div class="dhead">
      <div class="big" style="--c:{COL[sel.category]}"><small>{sel.z}</small><b>{sel.sym}</b><span>{sel.name}</span><i>{d?.weight ?? sel.mass}</i></div>
      <div class="dtitle">
        <h3>{sel.name} <span>{sel.sym}</span></h3>
        <p class="facts">
          <span>Atomic number <b>{sel.z}</b></span><span>Group <b>{sel.group ?? (sel.z <= 71 ? 'La series' : 'Ac series')}</b></span><span>Period <b>{sel.period}</b></span><span>Block <b>{sel.block}</b></span>
          {#if d?.year}<span>Discovered <b>{d.year}</b></span>{/if}
        </p>
        <p class="chips"><span class="chip" style="--c:{COL[sel.category]}">{sel.category}</span>{#if d?.classification}<span class="chip ghost">{d.classification}</span>{/if}{#if d?.state}<span class="chip ghost">{d.state} at 298 K</span>{/if}{#if predicted(sel)}<span class="chip warn">synthetic · properties largely predicted</span>{/if}</p>
        {#if d?.appearance}<p class="appear">{d.appearance}</p>{/if}
      </div>
      <div class="dnav"><button type="button" onclick={() => pick(ELEMENTS[Math.max(0, sel.z - 2)], false)} disabled={sel.z === 1}>← {sel.z > 1 ? ELEMENTS[sel.z - 2].sym : ''}</button><button type="button" onclick={() => pick(ELEMENTS[Math.min(117, sel.z)], false)} disabled={sel.z === 118}>{sel.z < 118 ? ELEMENTS[sel.z].sym : ''} →</button></div>
    </div>

    {#if loadErr}<p class="err">{loadErr}</p>{:else if !details}<p class="loading">Loading element data…</p>{:else}
    <div class="cards">
      <article class="card">
        <h4>Electron structure</h4>
        <div class="bohr">
          <svg viewBox="-110 -110 220 220" role="img" aria-label="Bohr model of {sel.name} with shells {selShells.join(', ')}">
            <circle r="13" class="nuc" /><text class="nt" y="4">{sel.sym}</text>
            {#each selShells as n, i}{@const R = 24 + i * (80 / Math.max(1, selShells.length))}
              <circle r={R} class="orb" />
              <g class="spin" style="animation-duration:{8 + i * 5}s">{#each Array.from({ length: n }) as _, k}<circle r="3.2" class="elc" cx={R * Math.cos((2 * Math.PI * k) / n)} cy={R * Math.sin((2 * Math.PI * k) / n)} />{/each}</g>
            {/each}
          </svg>
          <dl>
            <dt>Shells</dt><dd>{selShells.join(', ')}</dd>
            <dt>Configuration</dt><dd>{d?.configShort ?? sel.shortConfig}</dd>
            <dt>Full</dt><dd class="wrap">{d?.config ?? sel.config}</dd>
            {#if d?.ground}<dt>Ground state</dt><dd>{d.ground}</dd>{/if}
            <dt>Valence electrons</dt><dd>{sel.valence}</dd>
          </dl>
        </div>
      </article>

      <article class="card">
        <h4>Atomic properties</h4>
        <dl>
          <dt>Standard atomic weight</dt><dd>{d?.weight ?? sel.mass}</dd>
          <dt>Electronegativity</dt><dd>{d?.enPauling ? `${d.enPauling} (Pauling)` : '—'}{d?.enAllen ? ` · ${d.enAllen.replace(' (Allen Scale)', '')} (Allen)` : ''}</dd>
          <dt>First ionisation energy</dt><dd>{d?.ie1 ?? '—'}</dd>
          <dt>Electron affinity</dt><dd>{d?.ea ?? '—'}</dd>
          <dt>Atomic radius (empirical)</dt><dd>{d?.rEmp?.replace(' (Empirical)', '') ?? '—'}</dd>
          <dt>Covalent radius</dt><dd>{d?.rCov?.replace(' (Covalent)', '') ?? '—'}</dd>
          <dt>Van der Waals radius</dt><dd>{d?.rVdw ? `${d.rVdw} pm` : '—'}</dd>
        </dl>
        <div class="ox"><span>Oxidation states</span>{#each ox as o}<b>{o}</b>{:else}<em>none common</em>{/each}{#if d?.oxAll}<small>all reported: {d.oxAll}</small>{/if}</div>
      </article>

      <article class="card">
        <h4>Physical properties</h4>
        <dl>
          <dt>State (298 K)</dt><dd>{d?.state ?? '—'}</dd>
          <dt>Density</dt><dd>{d?.density ?? '—'}</dd>
          <dt>Melting point</dt><dd>{d?.mp ?? '—'}</dd>
          <dt>Boiling point</dt><dd>{d?.bp ?? '—'}</dd>
          <dt>Earth’s crust</dt><dd>{d?.crust ?? '—'}</dd>
          <dt>Seawater</dt><dd>{d?.ocean ?? '—'}</dd>
          {#if d?.cpk}<dt>CPK colour</dt><dd><i class="sw" style="background:#{d.cpk}"></i>#{d.cpk}</dd>{/if}
          {#if d?.groupName}<dt>Group (IUPAC)</dt><dd>{d.groupName.replace(/^- /, '')}</dd>{/if}
        </dl>
      </article>

      <article class="card iso">
        <h4>Isotopes</h4>
        {#if d?.natural?.length}
          <table><caption>Naturally occurring (IUPAC)</caption><thead><tr><th>Isotope</th><th>Mass (u)</th><th>Abundance</th></tr></thead>
            <tbody>{#each d.natural as n}<tr><td>{n.iso}</td><td>{n.mass || '—'}</td><td><span class="ab"><i style="width:{Math.min(100, abundance(n.abundance) * 100)}%"></i></span>{n.abundance || '—'}</td></tr>{/each}</tbody></table>
        {:else}<p class="none">No stable or naturally abundant isotopes — {sel.name} is radioactive{predicted(sel) ? ' and synthetic' : ''}.</p>{/if}
        {#if d?.longest?.length}
          <table><caption>Longest-lived nuclides (IAEA){d.nuclideCount ? ` · ${d.nuclideCount} known` : ''}</caption><thead><tr><th>Nuclide</th><th>Half-life</th><th>Decay</th></tr></thead>
            <tbody>{#each d.longest as n}<tr><td>{n.iso}</td><td>{n.halfLife}</td><td class="dec">{n.halfLife === 'stable' ? '—' : decay(n.decay) || '—'}</td></tr>{/each}</tbody></table>
        {/if}
      </article>

      <article class="card text" class:open={more.about}>
        <h4>About {sel.name}</h4>
        {#if d?.description}<p>{d.description}</p>{/if}
        {#if d?.nameOrigin}<h5>Name</h5><p>{d.nameOrigin}</p>{/if}
        {#if d?.history}<h5>Discovery</h5><p>{d.history}</p>{/if}
        <button type="button" class="more" onclick={() => (more = { ...more, about: !more.about })}>{more.about ? 'Show less' : 'Read more'}</button>
      </article>

      <article class="card text" class:open={more.uses}>
        <h4>Uses &amp; occurrence</h4>
        {#each d?.uses ?? [] as u}<p>{u}</p>{/each}
        {#if d?.sources}<h5>Where it is found</h5><p>{d.sources}</p>{/if}
        <button type="button" class="more" onclick={() => (more = { ...more, uses: !more.uses })}>{more.uses ? 'Show less' : 'Read more'}</button>
      </article>
    </div>
    <p class="src">Data: PubChem (U.S. National Library of Medicine), compiled from U.S. DOE Jefferson Lab and Los Alamos National Laboratory, NIST Physical Measurement Laboratory, IUPAC CIAAW and the IAEA Atomic Mass Data Center. Values for elements beyond Z = 103 are largely theoretical.</p>
    {/if}
  </section>
</div>

<style>
  .ptv { --pt-empty: color-mix(in srgb, var(--ink) 8%, var(--surface)); display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .head h2 { margin: 0; font-size: 20px; font-weight: 600; color: var(--ink); } .head p { margin: 4px 0 0; font-size: 13.5px; color: var(--ink-dim); }
  .bar { display: flex; gap: 10px 16px; flex-wrap: wrap; align-items: center; font-size: 12.5px; color: var(--muted); }
  .bar input[type='search'], .bar select { background: var(--surface); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 7px 10px; }
  .bar input[type='search'] { width: min(280px, 100%); } .bar label { display: inline-flex; align-items: center; gap: 8px; }
  .temp b { color: var(--ink); font-variant-numeric: tabular-nums; } .temp input { width: 200px; accent-color: var(--accent); }
  .bar button { background: none; border: 1px solid var(--border); border-radius: 4px; color: var(--ink-dim); font: inherit; font-size: 12px; padding: 5px 9px; cursor: pointer; } .bar button:hover { color: var(--ink); border-color: var(--accent); }

  .scroll { overflow-x: auto; padding-bottom: 4px; }
  .table { display: grid; grid-template-columns: 22px repeat(18, minmax(46px, 1fr)); grid-template-rows: 20px repeat(7, auto) 12px repeat(2, auto); gap: 3px; min-width: 900px; }
  .gh, .ph { font-size: 10.5px; color: var(--muted); display: grid; place-items: center; font-variant-numeric: tabular-nums; }
  .el { position: relative; aspect-ratio: 1 / 1.08; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0; padding: 2px; border: 1px solid color-mix(in srgb, #000 12%, transparent); border-radius: 5px; background: var(--c); color: #12161c; font: inherit; cursor: pointer; line-height: 1.1; min-width: 0; overflow: hidden; transition: transform .12s, box-shadow .12s, opacity .15s; }
  .el small { position: absolute; top: 3px; left: 5px; font-size: 9.5px; opacity: .75; font-variant-numeric: tabular-nums; }
  .el b { font-size: clamp(14px, 1.45vw, 21px); font-weight: 700; margin-top: 6px; } .el .nm { font-size: clamp(7px, .62vw, 9.5px); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: .85; }
  .el i { font-style: normal; font-size: clamp(7px, .6vw, 9px); opacity: .7; font-variant-numeric: tabular-nums; }
  .el:hover { transform: scale(1.12); z-index: 3; box-shadow: 0 6px 18px rgba(0,0,0,.35); }
  .el:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; z-index: 3; }
  .el.sel { box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--accent); z-index: 2; }
  .el.dim { opacity: .14; } .el.pred::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(135deg, transparent 0 5px, rgba(0,0,0,.09) 5px 7px); pointer-events: none; }
  .fref { display: grid; place-items: center; font-size: 10px; color: var(--muted); border: 1px dashed var(--border); border-radius: 5px; }
  .flbl { display: flex; align-items: center; justify-content: flex-end; padding-right: 8px; font-size: 11px; color: var(--muted); }
  .inset { display: grid; grid-template-columns: auto 1fr; gap: 14px; align-items: center; padding: 4px 8px; pointer-events: none; }
  .ik { width: 96px; aspect-ratio: 1 / 1.08; border-radius: 7px; background: var(--c); color: #12161c; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; box-shadow: 0 8px 24px rgba(0,0,0,.3); }
  .ik small { position: absolute; top: 5px; left: 8px; font-size: 12px; } .ik b { font-size: 36px; line-height: 1; } .ik span { font-size: 11px; font-weight: 600; } .ik i { font-style: normal; font-size: 10px; opacity: .75; }
  .iinfo { display: grid; gap: 4px; font-size: 11.5px; min-width: 0; }
  .iname { font-size: 15px; font-weight: 600; color: var(--ink); } .iname em { font-style: normal; font-weight: 400; font-size: 11px; color: var(--muted); margin-left: 6px; }
  .irow { display: flex; flex-wrap: wrap; gap: 2px 8px; } .irow span { color: var(--muted); } .irow b { color: var(--ink); font-weight: 500; margin-right: 10px; }

  .legend { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; font-size: 12px; color: var(--ink-dim); }
  .legend button, .legend span { display: inline-flex; gap: 6px; align-items: center; background: none; border: 0; color: inherit; font: inherit; padding: 3px 6px; border-radius: 4px; }
  .legend button { cursor: pointer; text-transform: capitalize; } .legend button:hover, .legend button.on { background: var(--surface); color: var(--ink); } .legend button.off { opacity: .45; }
  .legend i { width: 13px; height: 13px; border-radius: 3px; display: inline-block; } .hatch { background: repeating-linear-gradient(135deg, var(--ink-dim) 0 2px, transparent 2px 4px) !important; }
  .ramp { width: 160px !important; background: linear-gradient(90deg, rgb(66,103,210), rgb(45,170,170), rgb(235,200,80), rgb(232,110,60)); } .rampv { font-variant-numeric: tabular-nums; } .note, .pl { color: var(--muted); }

  .detail { border: 1px solid var(--border); border-radius: 10px; background: var(--surface); padding: 20px; scroll-margin-top: 12px; }
  .dhead { display: grid; grid-template-columns: auto 1fr auto; gap: 20px; align-items: start; padding-bottom: 18px; border-bottom: 1px solid var(--border); }
  .big { width: 132px; aspect-ratio: 1 / 1.08; border-radius: 10px; background: var(--c); color: #12161c; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; }
  .big small { position: absolute; top: 7px; left: 10px; font-size: 14px; font-weight: 600; } .big b { font-size: 50px; line-height: 1; } .big span { font-size: 13px; font-weight: 600; margin-top: 2px; } .big i { font-style: normal; font-size: 10.5px; opacity: .75; text-align: center; padding: 0 4px; }
  .dtitle h3 { margin: 0; font-size: 28px; font-weight: 600; color: var(--ink); letter-spacing: -0.01em; } .dtitle h3 span { color: var(--muted); font-weight: 400; font-size: 20px; }
  .facts { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 8px 0 0; font-size: 13px; color: var(--muted); } .facts b { color: var(--ink); font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 0; } .chip { font-size: 11.5px; padding: 3px 9px; border-radius: 999px; background: color-mix(in srgb, var(--c) 30%, var(--bg)); color: var(--ink); text-transform: capitalize; border: 1px solid color-mix(in srgb, var(--c) 50%, var(--border)); }
  .chip.ghost { background: none; border-color: var(--border); color: var(--ink-dim); text-transform: none; } .chip.warn { background: none; border-color: var(--warn); color: var(--warn); text-transform: none; }
  .appear { margin: 10px 0 0; font-size: 13.5px; color: var(--ink-dim); }
  .dnav { display: flex; gap: 6px; } .dnav button { background: var(--bg); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 12.5px; padding: 6px 12px; cursor: pointer; } .dnav button:hover:not(:disabled) { border-color: var(--accent); } .dnav button:disabled { opacity: .35; }

  .cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-top: 18px; }
  .card { border: 1px solid var(--border); border-radius: 8px; background: var(--bg); padding: 14px 16px; min-width: 0; }
  .card h4 { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: var(--ink); letter-spacing: .02em; text-transform: uppercase; }
  .card h5 { margin: 14px 0 6px; font-size: 12.5px; color: var(--ink); }
  dl { margin: 0; display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr); gap: 6px 14px; font-size: 12.5px; } dt { color: var(--muted); } dd { margin: 0; color: var(--ink); text-align: right; overflow-wrap: anywhere; } dd.wrap { font-size: 11.5px; }
  .bohr { display: grid; gap: 12px; justify-items: center; } .bohr svg { width: 190px; height: 190px; } .bohr dl { width: 100%; }
  .nuc { fill: var(--accent); } .nt { font-size: 10px; font-weight: 700; text-anchor: middle; fill: var(--accent-ink); } .orb { fill: none; stroke: var(--border); stroke-width: 1; } .elc { fill: var(--syntax-key); }
  .spin { animation: rot linear infinite; transform-origin: 0 0; } @keyframes rot { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spin { animation: none; } .el { transition: none; } .el:hover { transform: none; } }
  .ox { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--border); font-size: 12.5px; }
  .ox span { color: var(--muted); margin-right: 4px; } .ox b { padding: 2px 8px; border-radius: 4px; background: color-mix(in srgb, var(--accent) 18%, var(--surface)); color: var(--ink); font-weight: 600; } .ox em { color: var(--muted); } .ox small { flex-basis: 100%; color: var(--muted); font-size: 11.5px; }
  .sw { display: inline-block; width: 12px; height: 12px; border-radius: 3px; border: 1px solid var(--border); vertical-align: -1px; margin-right: 6px; }
  .iso { grid-column: span 1; } table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 12px; } caption { text-align: left; font-size: 11.5px; color: var(--muted); padding-bottom: 6px; }
  th { text-align: left; font-weight: 500; color: var(--muted); border-bottom: 1px solid var(--border); padding: 4px 6px; } td { padding: 5px 6px; border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); color: var(--ink); font-variant-numeric: tabular-nums; vertical-align: middle; }
  td.dec { color: var(--ink-dim); font-size: 11px; } td:nth-child(2) { white-space: nowrap; } .ab { display: inline-block; width: 50px; height: 6px; border-radius: 3px; background: var(--surface); margin-right: 8px; overflow: hidden; vertical-align: middle; } .ab i { display: block; height: 100%; background: var(--ok); }
  .none { font-size: 12.5px; color: var(--ink-dim); margin: 0 0 12px; }
  .text { grid-column: span 1; position: relative; max-height: 420px; overflow: hidden; padding-bottom: 44px; } .text.open { max-height: none; }
  .text:not(.open)::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 90px; background: linear-gradient(transparent, var(--bg) 70%); pointer-events: none; }
  .more { position: absolute; left: 16px; bottom: 12px; z-index: 1; background: var(--surface); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 12px; padding: 5px 10px; cursor: pointer; } .more:hover { border-color: var(--accent); } .text p { margin: 0 0 10px; font-size: 13px; line-height: 1.65; color: var(--ink-dim); }
  .cards .text:nth-last-child(2) { grid-column: span 1; }
  .src { margin: 16px 0 0; font-size: 11.5px; color: var(--muted); line-height: 1.6; } .loading, .err { font-size: 13px; color: var(--muted); } .err { color: var(--err); }
  @media (max-width: 1200px) { .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 760px) { .cards { grid-template-columns: 1fr; } .dhead { grid-template-columns: auto 1fr; } .dnav { grid-column: 1 / -1; } .big { width: 96px; } .big b { font-size: 36px; } .dtitle h3 { font-size: 22px; } }
</style>
