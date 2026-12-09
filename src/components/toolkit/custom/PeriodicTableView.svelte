<script lang="ts">
  import { ELEMENTS, CATEGORIES, OXIDATION, type Element as El } from '../../../lib/toolkit/chem-data';
  let { def }: { def: unknown } = $props();
  void def;
  type Prop = 'category' | 'en' | 'mass' | 'mp' | 'bp' | 'density' | 'radius' | 'ie1';
  const PROPS: [Prop, string, string][] = [['category', 'Category', ''], ['en', 'Electronegativity', ''], ['mass', 'Atomic mass', 'u'], ['mp', 'Melting point', 'K'], ['bp', 'Boiling point', 'K'], ['density', 'Density', 'g/cm³'], ['radius', 'Atomic radius', 'pm'], ['ie1', 'First ionisation energy', 'eV']];
  const COL: Record<string, string> = { 'alkali metal': '#ef6b73', 'alkaline earth metal': '#f2a65a', 'transition metal': '#e8cf5a', 'post-transition metal': '#8fcf7a', metalloid: '#4fc3a1', nonmetal: '#5aa9e6', halogen: '#9b8cf0', 'noble gas': '#d17ad8', lanthanide: '#e58fb0', actinide: '#c98f8f' };
  let prop = $state<Prop>('category'), query = $state(''), sel = $state<El>(ELEMENTS[0]), cat = $state(''), temp = $state(298);
  const range = $derived.by(() => { if (prop === 'category') return [0, 1]; const v = ELEMENTS.map(e => (e as unknown as Record<string, number | undefined>)[prop]).filter((x): x is number => x !== undefined); return [Math.min(...v), Math.max(...v)]; });
  const norm = (v: number) => (range[1] === range[0] ? 0 : Math.log10(1 + Math.max(0, v - range[0])) / Math.log10(1 + range[1] - range[0]));
  function bg(e: El): string { if (prop === 'category') return COL[e.category]; const v = (e as unknown as Record<string, number | undefined>)[prop]; if (v === undefined) return 'var(--surface)'; const t = prop === 'en' || prop === 'ie1' || prop === 'radius' ? (v - range[0]) / (range[1] - range[0] || 1) : norm(v); return `hsl(${230 - 210 * t} 70% ${58 - 8 * t}%)`; }
  const match = (e: El) => { const q = query.trim().toLowerCase(); return (!q || e.name.toLowerCase().includes(q) || e.sym.toLowerCase() === q || String(e.z) === q) && (!cat || e.category === cat); };
  const cell = (e: El) => { if (e.group !== null) return { r: e.period, c: e.group }; return { r: e.z <= 71 ? 9 : 10, c: (e.z <= 71 ? e.z - 57 : e.z - 89) + 3 }; };
  const phase = (e: El) => (e.mp === undefined || e.bp === undefined ? 'unknown' : temp < e.mp ? 'solid' : temp < e.bp ? 'liquid' : 'gas');
  const fmt = (v: number | undefined, u = '') => (v === undefined ? '—' : `${v}${u ? ' ' + u : ''}`);
  const rows = $derived([['Atomic number', String(sel.z)], ['Atomic mass', `${sel.mass} u`], ['Category', sel.category], ['Group / period / block', `${sel.group ?? 'f-block'} / ${sel.period} / ${sel.block}`], ['Electron configuration', sel.shortConfig], ['Valence electrons', String(sel.valence)], ['Electronegativity (Pauling)', fmt(sel.en && sel.en > 0 ? sel.en : undefined)], ['Atomic radius', fmt(sel.radius, 'pm')], ['First ionisation energy', fmt(sel.ie1, 'eV')], ['Melting point', fmt(sel.mp, 'K') + (sel.mp ? ` (${(sel.mp - 273.15).toFixed(0)} °C)` : '')], ['Boiling point', fmt(sel.bp, 'K') + (sel.bp ? ` (${(sel.bp - 273.15).toFixed(0)} °C)` : '')], ['Density', fmt(sel.density, 'g/cm³')], ['Common oxidation states', (OXIDATION[sel.sym] ?? []).map(n => (n > 0 ? `+${n}` : String(n))).join(', ') || '—'], [`State at ${temp} K`, phase(sel)]]);
  function key(ev: KeyboardEvent) { if ((ev.target as HTMLElement).closest('input,select,textarea')) return; const d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0; if (d) { sel = ELEMENTS[Math.min(117, Math.max(0, sel.z - 1 + d))]; ev.preventDefault(); } }
</script>
<svelte:window onkeydown={key} />
<div class="pt">
  <div class="bar">
    <input type="search" placeholder="Search name, symbol or number" bind:value={query} aria-label="Search elements" />
    <label>Colour by <select bind:value={prop}>{#each PROPS as [k, n]}<option value={k}>{n}</option>{/each}</select></label>
    <label>Group <select bind:value={cat}><option value="">All categories</option>{#each CATEGORIES as c}<option value={c}>{c}</option>{/each}</select></label>
    <label>Temperature <input type="range" min="0" max="6000" step="10" bind:value={temp} /> <b>{temp} K</b></label>
  </div>
  <div class="wrap">
    <div class="grid" role="grid" aria-label="Periodic table">
      {#each ELEMENTS as e (e.z)}{@const p = cell(e)}
        <button class="el" class:sel={sel.z === e.z} class:dim={!match(e)} style="grid-row:{p.r};grid-column:{p.c};background:{bg(e)}" onclick={() => (sel = e)} title="{e.name} ({e.z})" aria-label="{e.name}, atomic number {e.z}"><small>{e.z}</small><b>{e.sym}</b>{#if prop !== 'category'}<i>{fmt((e as unknown as Record<string, number | undefined>)[prop])}</i>{/if}</button>
      {/each}
      <span class="lbl" style="grid-row:9;grid-column:1/3">Lanthanides</span><span class="lbl" style="grid-row:10;grid-column:1/3">Actinides</span>
    </div>
    <aside class="card" aria-live="polite">
      <div class="big" style="background:{COL[sel.category]}"><small>{sel.z}</small><b>{sel.sym}</b><span>{sel.name}</span></div>
      <dl>{#each rows as [k, v]}<dt>{k}</dt><dd>{v}</dd>{/each}</dl>
      <div class="nav"><button onclick={() => (sel = ELEMENTS[Math.max(0, sel.z - 2)])} disabled={sel.z === 1}>← Previous</button><button onclick={() => (sel = ELEMENTS[Math.min(117, sel.z)])} disabled={sel.z === 118}>Next →</button></div>
    </aside>
  </div>
  {#if prop === 'category'}<div class="legend">{#each CATEGORIES as c}<button class:on={cat === c} onclick={() => (cat = cat === c ? '' : c)}><i style="background:{COL[c]}"></i>{c}</button>{/each}</div>{:else}<div class="legend"><span>{PROPS.find(p => p[0] === prop)?.[1]}: low</span><i class="ramp"></i><span>high ({range[0]} – {range[1]})</span></div>{/if}
</div>
<style>
  .pt { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .bar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; font-size: 12px; color: var(--muted); }
  .bar input[type='search'], .bar select { background: var(--surface); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; }
  .wrap { display: grid; grid-template-columns: minmax(0, 1fr) 270px; gap: 14px; align-items: start; }
  .grid { display: grid; grid-template-columns: repeat(18, minmax(0, 1fr)); gap: 2px; overflow-x: auto; min-width: 0; }
  .el { aspect-ratio: 1; min-width: 34px; border: 1px solid transparent; border-radius: 4px; color: #101418; font: inherit; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 0; cursor: pointer; line-height: 1.1; }
  .el small { font-size: 8px; opacity: .75; } .el b { font-size: 14px; } .el i { font-size: 8px; font-style: normal; } .el.sel { outline: 2px solid var(--accent); outline-offset: 1px; z-index: 1; } .el.dim { opacity: .18; }
  .lbl { min-width: 0; overflow: hidden; white-space: nowrap; font-size: 10px; color: var(--muted); align-self: center; text-align: right; padding-right: 4px; }
  .card { border: 1px solid var(--border); border-radius: 6px; background: var(--surface); overflow: hidden; }
  .big { display: flex; flex-direction: column; align-items: center; padding: 12px; color: #101418; } .big b { font-size: 40px; line-height: 1; } .big span { font-weight: 600; }
  dl { margin: 0; padding: 8px 12px; display: grid; grid-template-columns: auto 1fr; gap: 3px 10px; font-size: 12px; } dt { color: var(--muted); } dd { margin: 0; text-align: right; color: var(--ink); overflow-wrap: anywhere; }
  .nav { display: flex; gap: 6px; padding: 0 12px 12px; } .nav button { flex: 1; background: none; border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 12px; padding: 5px; cursor: pointer; } .nav button:disabled { opacity: .4; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 10px; font-size: 12px; color: var(--muted); align-items: center; }
  .legend button { background: none; border: 0; color: inherit; font: inherit; display: inline-flex; gap: 5px; align-items: center; cursor: pointer; padding: 2px 4px; border-radius: 3px; } .legend button.on { background: var(--surface); color: var(--ink); }
  .legend i { width: 12px; height: 12px; border-radius: 3px; display: inline-block; } .ramp { width: 120px !important; background: linear-gradient(90deg, hsl(230 70% 58%), hsl(20 70% 50%)); }
  @media (max-width: 900px) { .wrap { grid-template-columns: 1fr; } }
  @media (max-width: 640px) { .el { min-width: 0; aspect-ratio: auto; height: 30px; width: 100%; padding: 0; overflow: hidden; } .el b { font-size: 9px; } .el small { font-size: 6px; } .el i { display: none; } .grid { gap: 1px; } }
</style>
