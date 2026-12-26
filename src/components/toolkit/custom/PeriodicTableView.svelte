<script lang="ts">
  import { pro } from '../../../lib/pro/state.svelte';
  import { plusMinus, abundancePct } from '../../../lib/pro/format';
  import CAS from '../../../lib/pro/cas.json';
  import { hazardOf, hazardHead, hazardSource, statement, casCheck } from '../../../lib/pro/ghs';
  import { onMount, tick } from 'svelte';
  import { ELEMENTS, CATEGORIES, type Element as El } from '../../../lib/toolkit/chem-data';
  import { groups, modes as MODES, massNumber, particles, kelvin, temperature, position as pos, phaseAt, quantity, searchElement, sublimation, type Mode, type Unit } from '../../../lib/toolkit/periodic';
  import PeriodicPractice from './PeriodicPractice.svelte';
  import { getPref } from '../../../lib/app-prefs';
  import ElementModel from './ElementModel.svelte';
  import ElementReference from './ElementReference.svelte';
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
  const BLOCK_COL: Record<string, string> = { s: '#f4848a', p: '#ecd56c', d: '#6fb6ee', f: '#9fd88b' };

  let mode = $state<Mode>('category'), query = $state(''), cat = $state(''), temp = $state(298), sel = $state<El>(ELEMENTS[25]), hover = $state<El | null>(null);
  let detailsEl = $state<HTMLElement>();

  const num = quantity;
  // Numbers come from the sourced dataset once it has loaded (so the colours, inset and profile agree), else the built-in table.
  const NO_MP_AT_1ATM = new Set([2]); // helium only solidifies under pressure
  function prop(e: El, k: 'en' | 'ie1' | 'mp' | 'bp' | 'density'): number | undefined {
    if ((k==='mp'||k==='bp') && sublimation[e.z]) return undefined;
    const d = details?.[e.z];
    if (!d) return k==='density' ? undefined : e[k];
    if (k === 'mp' && NO_MP_AT_1ATM.has(e.z)) return undefined;
    const src = k === 'en' ? d.enPauling : d[k]; return src === undefined ? undefined : num(src);
  }
  function value(e: El, m: Mode): number | undefined {
    const d = details?.[e.z];
    switch (m) {
      case 'en': case 'ie1': case 'mp': case 'bp': case 'density': return prop(e, m);
      case 'crust': case 'ocean': case 'rCov': case 'rVdw': case 'enAllen': return num(d?.[m]);
      case 'shells': return shells(e).length;
      case 'nuclideCount': return d?.nuclideCount;
      case 'mass': return e.mass; case 'radius': return e.radius;
      case 'ea': { const s = d?.ea?.match(/\(([-\d.]+) eV\)/)?.[1] ?? d?.ea?.match(/^([-\d.]+) eV/)?.[1]; return s !== undefined ? Number(s) : undefined; }
      case 'year': return d?.year ? (/ancient/i.test(d.year) ? undefined : num(d.year)) : undefined;
      default: return undefined;
    }
  }
  const range = $derived.by(() => { const v = ELEMENTS.map(e => value(e, mode)).filter((x): x is number => x !== undefined); return v.length ? [Math.min(...v), Math.max(...v)] : [0, 1]; });
  const LOG = new Set<Mode>(['mass', 'mp', 'bp', 'density', 'crust','ocean']);
  function ramp(t: number) { // perceptual blue → teal → yellow → orange
    const stops = [[120, 151, 235], [45, 170, 170], [235, 200, 80], [232, 110, 60]], x = Math.max(0, Math.min(1, t)) * 3, i = Math.min(2, Math.floor(x)), f = x - i, a = stops[i], b = stops[i + 1];
    return `rgb(${a.map((c, k) => Math.round(c + (b[k] - c) * f)).join(',')})`;
  }
  function phase(e: El) { return phaseAt(e.z,temp,prop(e,'mp'),prop(e,'bp')); }
  function bg(e: El): string {
    if (mode === 'category') return COL[e.category];
    if (mode === 'block') return BLOCK_COL[e.block];
    if (mode === 'state') return STATE_COL[phase(e)];
    const v = value(e, mode); if (v === undefined) return 'var(--pt-empty)';
    const [lo, hi] = range; const t = LOG.has(mode) ? Math.log1p(v - lo) / Math.log1p(hi - lo || 1) : (v - lo) / (hi - lo || 1);
    return ramp(t);
  }
  const fmtV = (v: number | undefined) => (v === undefined ? '—' : Number(v.toPrecision(5)).toString());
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
    if (panel==='Timeline'||panel==='Saved') panel=null;
    if (!scroll) return; await tick();
    const r = detailsEl?.getBoundingClientRect(); if (r && r.top > innerHeight - 220) detailsEl?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  // Phone layout: symbol-only cells you can pinch (or tap − / +) to zoom, from the whole table to large tiles.
  let phone = $state(false), cell = $state(44), scroller = $state<HTMLElement>(), justPinched = false;
  const CELL_MAX = 72;
  // A phone turned sideways is still a phone (wide but short), so it keeps the zoomable phone table.
  onMount(() => { const mq = matchMedia('(max-width: 600px), (max-height: 500px) and (pointer: coarse)'); const on = () => (phone = mq.matches); on(); mq.addEventListener?.('change', on); return () => mq.removeEventListener?.('change', on); })
  // Landscape shows the whole table across the width: turning the phone (or the Rotate button) fits all 18 groups.
  let landscape = $state(false), forced = $state(false);
  const bridge = () => (window as unknown as { AndroidBars?: { setOrientation?: (m: string) => void } }).AndroidBars;
  const canRotate = () => !!bridge()?.setOrientation || typeof (screen.orientation as ScreenOrientation & { lock?: unknown })?.lock === 'function';
  onMount(() => {
    const mq = matchMedia('(orientation: landscape)');
    const on = async () => { landscape = mq.matches; if (!phone) return; await tick(); await new Promise(r => requestAnimationFrame(r)); cell = Math.max(12, Math.min(CELL_MAX, fitCell())); if (scroller) scroller.scrollLeft = 0; };
    landscape = mq.matches; if (landscape) void on(); mq.addEventListener?.('change', on);
    return () => { mq.removeEventListener?.('change', on); if (forced) setLandscape(false); };
  });
  async function setLandscape(on: boolean) {
    forced = on;
    const b = bridge(); if (b?.setOrientation) { b.setOrientation(on ? 'landscape' : 'auto'); return; }
    try { if (on) { await document.documentElement.requestFullscreen?.(); await (screen.orientation as ScreenOrientation & { lock: (o: string) => Promise<void> }).lock('landscape'); } else { (screen.orientation as ScreenOrientation & { unlock?: () => void }).unlock?.(); if (document.fullscreenElement) await document.exitFullscreen(); } }
    catch { forced = false; }
  };
  const fitCell = () => Math.max(12, Math.floor(((scroller?.clientWidth || 320) - 26 - 17 * 2) / 18));
  async function zoomTo(n: number, cx = (scroller?.clientWidth ?? 0) / 2) {
    const old = cell, next = Math.round(Math.min(CELL_MAX, Math.max(fitCell(), n)));
    if (next === old) return;
    const left = scroller?.scrollLeft ?? 0; cell = next; await tick();
    if (scroller) scroller.scrollLeft = (left + cx) * ((next + 2) / (old + 2)) - cx;
  }
  const touches = new Map<number, { x: number; y: number }>(); let pinch: { d: number; cell: number } | null = null;
  const spread = () => { const [a, b] = [...touches.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: (a.x + b.x) / 2 }; };
  function pdown(ev: PointerEvent) { if (!phone || ev.pointerType !== 'touch') return; touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (touches.size === 2) { pinch = { d: spread().d, cell }; justPinched = true; } }
  function pmove(ev: PointerEvent) {
    if (!touches.has(ev.pointerId)) return; touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && touches.size === 2) { ev.preventDefault(); const { d, mid } = spread(); void zoomTo(pinch.cell * d / pinch.d, mid - (scroller?.getBoundingClientRect().left ?? 0)); }
  }
  function pup(ev: PointerEvent) { touches.delete(ev.pointerId); if (touches.size < 2) pinch = null; if (!touches.size && justPinched) setTimeout(() => (justPinched = false), 250); }
  const inUnit = (k: number | undefined) => k === undefined ? '—' : `${+temperature(k, unit).toFixed(unit === 'K' ? 2 : 1)} ${unit}`;
  async function showDetails() { await tick(); detailsEl?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
  function key(ev: KeyboardEvent) {
    if (!(ev.target instanceof HTMLElement) || !ev.target.matches('.ptv .el')) return;
    const p = pos(sel); let n: El | undefined;
    if (ev.key === 'ArrowRight') n = ELEMENTS[Math.min(117, sel.z)]; else if (ev.key === 'ArrowLeft') n = ELEMENTS[Math.max(0, sel.z - 2)];
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { const dr = ev.key === 'ArrowDown' ? 1 : -1; for (let r = p.r + dr; r >= 1 && r <= 10; r += dr) { n = AT.get(`${r},${p.c}`); if (n) break; } }
    if (n) { ev.preventDefault(); sel = n; document.getElementById(`pt-el-${n.z}`)?.focus({ preventScroll: true }); }
  }
  const modeInfo = $derived(MODES.find(m => m[0] === mode)!);
  type Panel = 'Filters' | 'Compare' | 'Trends' | 'Timeline' | 'Practice' | 'Export' | 'Saved';
  const panels: Panel[] = ['Filters','Compare','Trends','Timeline','Practice','Export','Saved'];
  let panel = $state<Panel | null>(null);
  let section = $state('');
  // Professional mode: atomic weights with their IUPAC uncertainty or interval, CAS numbers and the natural isotopes
  const wt = (w: string | undefined, fallback: number | string) => { if (!w) return String(fallback); if (!pro.on) return w; if (/^\[\d+\]$/.test(w.trim())) return `${w} (mass number; no standard atomic weight)`; const t = plusMinus(w); return /^\[/.test(w.trim()) ? `${t} (IUPAC interval)` : t; };
  // IUPAC gives isotope abundances as fractions; Professional mode shows them as percentages with their uncertainty
  const pctOf = abundancePct;
  // The summary card's mass: the value, and (in Professional mode) what kind of number it is, on its own line
  function massParts(w: string | undefined, fallback: number | string): { v: string; note: string } {
    if (!w) return { v: String(fallback), note: '' }; if (!pro.on) return { v: w, note: '' };
    if (/^\[\d+\]$/.test(w.trim())) return { v: w.trim(), note: 'Mass number of the longest-lived isotope; no standard atomic weight' };
    return /^\[/.test(w.trim()) ? { v: plusMinus(w), note: 'IUPAC interval' } : { v: plusMinus(w), note: '' };
  }
  const tileMass = (m: number | string) => { const n = Number(m); return Number.isFinite(n) ? (Number.isInteger(n) ? `[${n}]` : String(Math.round(n * 1000) / 1000)) : String(m); };
  const casOf = (z: number) => (CAS.elements as Record<string, string>)[String(z)] ?? '—';
  const profile = ['Properties','3D atom & orbitals','Isotopes & ions','Photos & lab links','History & uses'];
  let saved = $state<number[]>([]), savingError = $state(false);
  const savedKey='dataprep:periodic-bookmarks';
  onMount(()=>{
    try {
      const ids=JSON.parse(localStorage.getItem(savedKey) || '[]');
      if(Array.isArray(ids)) saved=ELEMENTS.filter(e=>ids.includes(e.z)).map(e=>e.z);
    } catch { savingError=true; }
  });
  function bookmark(z:number){
    saved=saved.includes(z)?saved.filter(n=>n!==z):[...saved,z];
    try {localStorage.setItem(savedKey,JSON.stringify(saved));savingError=false} catch {savingError=true}
  }
  let compare=$state<number[]>([]), property=$state<Mode>('mass'), filterState=$state(''), savedOnly=$state(false);
  let low=$state<number | undefined>(), high=$state<number | undefined>(), period=$state(0), group=$state(0);
  let unit=$state<Unit>(getPref<Unit>('tempUnit', 'K'));
  const reading=$derived(Number(temperature(temp,unit).toFixed(2)));
  const filtered=$derived(Boolean(query||cat||period||group||filterState||savedOnly||low!=null||high!=null));
  function clearFilters(){ query='';cat='';period=0;group=0;filterState='';savedOnly=false;low=high=undefined; }
  function matches(e:El) {
    if(!searchElement(e,query)||cat&&e.category!==cat||period&&e.period!==period||group&&e.group!==group||
       savedOnly&&!saved.includes(e.z)||filterState&&phase(e)!==filterState)return false;
    if(low==null&&high==null)return true;
    const v=value(e,property);
    return v!=null&&(low==null||v>=low)&&(high==null||v<=high);
  }
  const pool=$derived(ELEMENTS.filter(matches));
  const numbers=MODES.slice(3);
  const compared=$derived(compare.map(z=>ELEMENTS[z-1]));
  function addCompare(z:number){if(compare.length<5&&!compare.includes(z))compare=[...compare,z]}
  function openPanel(name:Panel){
    panel=panel===name?null:name;
    if(panel==='Compare'&&!compare.length)addCompare(sel.z);
    if(panel==='Trends'&&numbers.some(m=>m[0]===mode))trend=mode;
    hover=null;
  }
  function choose(e:El) {
    if (justPinched) return;
    if(panel==='Compare'){sel=e;addCompare(e.z);return}
    // on a phone the selected element shows above the table, so stay where the person is
    if (phone) { void pick(e, false); return; }
    void pick(e);
  }
  function matchSearch() {
    const q=query.trim().toLowerCase();
    const e=pool.find(e=>e.sym.toLowerCase()===q||e.name.toLowerCase()===q||String(e.z)===q)??pool[0];
    if(e&&q){choose(e); if (phone) void tick().then(() => document.getElementById(`pt-el-${e.z}`)?.scrollIntoView({ block: 'nearest', inline: 'center' }));}
  }
  let trend=$state<Mode>('en'), series=$state<'period'|'group'|'matches'>('period'), seriesNo=$state(3);
  const trendInfo=$derived(MODES.find(m=>m[0]===trend)!);
  const points=$derived((series==='matches'?pool:ELEMENTS.filter(e=>e[series]===seriesNo))
    .map(e=>({e,v:value(e,trend)})));
  const values=$derived(points.flatMap(p=>p.v==null?[]:[p.v]));
  const floor=$derived(Math.min(0,...values)), ceiling=$derived(Math.max(0,...values));
  const scale=$derived(ceiling-floor||1);
  const timeline=$derived([...new Set(pool.map(e=>details?.[e.z].year).filter((year):year is string=>!!year))]
    .sort((a,b)=>(a==='Ancient'?0:Number(a))-(b==='Ancient'?0:Number(b))));
  const isotopes=$derived([...new Set([...(d?.natural??[]),...(d?.longest??[])].map(n=>n.iso))]);
  let isotope=$state(''),charge=$state(0);
  $effect(()=>{isotope=isotopes[0]??'';charge=0});
  const counts=$derived(particles(sel.z,massNumber(isotope),charge));
  const natural=$derived(d?.natural?.find(n=>n.iso===isotope));
  const nuclide=$derived(d?.longest?.find(n=>n.iso===isotope));
  let blank=$state(false),busy=$state(false),exportError=$state('');
  function estimated(e:El,k:Mode) {
    const item=details?.[e.z];
    const field=k==='en'?'enPauling':k;
    return e.z>=104 || !!(item && /predicted|estimated|theoretical/i.test(String(item[field as keyof Detail])));
  }
  const caption=(e:El,m:Mode)=>{
    if(m==='category'||m==='block')return String(e.mass);
    if(m==='state')return phase(e);
    const v=value(e,m);
    return (v!=null&&estimated(e,m)?'~':'')+fmtV(v);
  };
  const labelFor=(m:typeof MODES[number])=>m[1]+(m[2]?' ('+m[2]+')':'');
  async function output(format:'CSV'|'PNG'|'PDF'|'Print', selection=false){
    busy=true;exportError='';
    try {
      const {csv,sheet}=await import('../../../lib/toolkit/periodic-export');
      if(format==='CSV'){
        const list=selection?compared:pool;
        csv([['Atomic number','Symbol','Name','Category','Period','Group','Block','State at '+temp+' K (1 atm)',...numbers.map(labelFor),'Predicted or estimated fields'],
          ...list.map(e=>[e.z,e.sym,e.name,e.category,e.period,e.group??'',e.block,phase(e),...numbers.map(([k])=>value(e,k)??''),
            numbers.filter(([k])=>value(e,k)!=null&&estimated(e,k)).map(m=>m[1]).join(', ')])],selection?'element-comparison':'elements');
      }else{
        await sheet(format,blank,mode==='state'?'State at '+reading+' '+unit+' · 1 atm':labelFor(modeInfo),matches,bg,e=>caption(e,mode));
      }
    } catch {exportError='Export failed. Try a different format.'}finally{busy=false}
  }
</script>

<svelte:window onkeydown={key} />

<div class="ptv" class:phone style={phone ? `--cell:${cell}px` : undefined}>
  <header class="head">
    <div><h2>Periodic Table of the Elements</h2><p>Select one of 118 elements to see its profile. Use the arrow keys to move between cells.</p></div>
  </header>

  {#snippet propertyOptions()}
    {#each groups.slice(1) as [title,items]}
      <optgroup label={title}>{#each items as m}<option value={m[0]}>{labelFor(m)}</option>{/each}</optgroup>
    {/each}
  {/snippet}
  <div class="bar">
    <input type="search" placeholder="Name, symbol or atomic number" bind:value={query} aria-label="Search elements" onkeydown={e=>{if(e.key==='Enter')matchSearch()}} />
    <label>Colour by <select bind:value={mode}>{#each groups as [title,items]}<optgroup label={title}>{#each items as m}<option value={m[0]}>{m[1]}</option>{/each}</optgroup>{/each}</select></label>
    {#if filtered}
      <span aria-live="polite">{pool.length} of 118</span>
      <button class="clear" onclick={clearFilters}>Clear filters</button>
    {/if}
  </div>
  {#if mode==='state'||filterState}
    <div class="pt-controls state">
      <label>Temperature <input type="range" min="0" max="6000" step="1" bind:value={temp} aria-label="Temperature in kelvin"/></label>
      <input aria-label="Temperature value" type="number" value={reading} min={temperature(0,unit)} max={temperature(6000,unit)} step="any"
        onchange={e=>{if(e.currentTarget.value!=='')temp=Number(Math.min(6000,Math.max(0,kelvin(+e.currentTarget.value,unit))).toFixed(4));e.currentTarget.value=String(temperature(temp,unit).toFixed(2))}}/>
      <select aria-label="Temperature unit" bind:value={unit}><option>K</option><option>°C</option><option>°F</option></select>
      <button onclick={()=>temp=298.15}>Room temperature</button>
      <small>Approximate state at 1 atm. Carbon and arsenic sublime. Helium stays liquid below its boiling point.</small>
    </div>
  {/if}
  <div class="pt-controls actions">
    {#each panels as name}<button aria-expanded={panel===name} class:active={panel===name} onclick={()=>openPanel(name)}>{name}{name==='Saved'&&saved.length?' ('+saved.length+')':''}</button>{/each}
  </div>
  {#if panel}
    <div class="drawer">
      <div class="pt-controls heading"><strong>{panel}</strong><button aria-label="Close {panel}" onclick={()=>panel=null}>Close ×</button></div>
      {#if panel==='Filters'}
        <div class="pt-controls filters">
          <label>Category<select bind:value={cat}><option value="">Any category</option>{#each CATEGORIES as c}<option>{c}</option>{/each}</select></label>
          <label>Period<select bind:value={period}><option value={0}>All</option>{#each [1,2,3,4,5,6,7] as n}<option value={n}>{n}</option>{/each}</select></label>
          <label>Group<select bind:value={group}><option value={0}>All</option>{#each Array.from({length:18},(_,i)=>i+1) as n}<option value={n}>{n}</option>{/each}</select></label>
          <label>State<select bind:value={filterState}><option value="">Any state</option>{#each Object.keys(STATE_COL) as s}<option>{s}</option>{/each}</select></label>
          <label>Property<select bind:value={property} onchange={()=>{low=high=undefined}}>{@render propertyOptions()}</select></label>
          <label>Minimum<input type="number" step="any" placeholder="Any" bind:value={low}/></label>
          <label>Maximum<input type="number" step="any" placeholder="Any" bind:value={high}/></label>
          <label><input type="checkbox" bind:checked={savedOnly}/> Saved only</label>
        </div>
        {#if low!=null&&high!=null&&low>high}<p class="err">Minimum exceeds maximum.</p>{/if}
      {:else if panel==='Saved'}
        <div class="pt-controls">
          <button onclick={()=>bookmark(sel.z)}>{saved.includes(sel.z)?'Remove':'Save'} {sel.name}</button>
          {#each saved as z}<button onclick={()=>pick(ELEMENTS[z-1])}>{ELEMENTS[z-1].name}</button>{/each}
        </div>
        <p>Bookmarks are stored on this device.</p>
      {:else if panel==='Compare'}
        <div class="pt-controls">
          <select aria-label="Add comparison element" disabled={compare.length>=5} onchange={e=>{addCompare(+e.currentTarget.value);e.currentTarget.selectedIndex=0}}>
            <option value="" disabled selected>Add element…</option>{#each ELEMENTS as e}<option disabled={compare.includes(e.z)} value={e.z}>{e.z} · {e.name}</option>{/each}
          </select>
          <span>{compare.length} / 5 · Choose elements from the table or list.</span>
          <button disabled={!compare.length||busy} onclick={()=>output('CSV',true)}>Save CSV</button>
          <button onclick={()=>compare=[]}>Clear</button>
        </div>
        {#if compared.length}
          <div class="scroll matrix">
            <table><thead><tr><th>Property</th>{#each compared as e}<th><button aria-label="Remove {e.name}" onclick={()=>compare=compare.filter(z=>z!==e.z)}>{e.name} ×</button></th>{/each}</tr></thead>
              <tbody>
                <tr><th>Atomic number</th>{#each compared as e}<td>{e.z}</td>{/each}</tr>
                <tr><th>Category</th>{#each compared as e}<td>{e.category}</td>{/each}</tr>
                <tr><th>State · {reading} {unit}</th>{#each compared as e}<td>{phase(e)}</td>{/each}</tr>
                <tr><th>Configuration</th>{#each compared as e}<td>{details?.[e.z]?.configShort??e.shortConfig}</td>{/each}</tr>
                {#each numbers as m}<tr><th>{labelFor(m)}</th>{#each compared as e}<td>{caption(e,m[0])}</td>{/each}</tr>{/each}
              </tbody>
            </table>
          </div>
          <small>~ Estimated or predicted · — No comparable value</small>
        {/if}
      {:else if panel==='Trends'}
        <div class="pt-controls">
          <select aria-label="Trend property" bind:value={trend}>{@render propertyOptions()}</select>
          <select aria-label="Trend series" bind:value={series} onchange={()=>seriesNo=1}><option value="period">Period</option><option value="group">Group</option><option value="matches">Filtered elements</option></select>
          {#if series!=='matches'}<select aria-label="Series number" bind:value={seriesNo}>{#each Array.from({length:series==='period'?7:18},(_,i)=>i+1) as n}<option value={n}>{n}</option>{/each}</select>{/if}
        </div>
        {#if values.length}
          <div class="chart" aria-label={labelFor(trendInfo)}>
            {#each points as point}
              {@const {e,v}=point}
              <button title={e.name+' · '+labelFor(trendInfo)} onclick={()=>pick(e,false)} class:active={sel.z===e.z}>
                <span>{caption(e,trend)}</span>
                <i style:--zero={(100*-floor/scale)+'%'}>
                  {#if v!=null}<b style:bottom={100*(Math.min(0,v)-floor)/scale+'%'} style:height={100*Math.abs(v)/scale+'%'}></b>{/if}
                </i>
                <strong>{e.sym}</strong>
              </button>
            {/each}
          </div>
          <small>{labelFor(trendInfo)} · Select a bar to inspect the element. ~ Estimated · — Unavailable</small>
        {:else}<p>No values available for this selection.</p>{/if}
      {:else if panel==='Timeline'}
        <p>Discovery records for the current selection. Choose an element to open its profile.</p>
        <div class="timeline">
          {#each timeline as year}
            <div class="pt-controls"><strong>{year}</strong>
              {#each pool.filter(e=>details?.[e.z].year===year) as e}<button onclick={()=>{section='History & uses';pick(e)}}>{e.name}</button>{/each}
            </div>
          {:else}<p>No dated elements in this selection.</p>{/each}
        </div>
      {:else if panel==='Practice'}
        {#key pool.map(e=>e.z).join(',')}<PeriodicPractice {pool}/>{/key}
      {:else if panel==='Export'}
        <div class="pt-controls">
          <label><input type="checkbox" bind:checked={blank}/> Blank worksheet</label>
          {#each ['PDF','PNG','Print'] as format}<button disabled={busy||(!pool.length&&!blank)} onclick={()=>output(format as 'PDF'|'PNG'|'Print')}>{format}</button>{/each}
          <button disabled={busy||!pool.length||blank} onclick={()=>output('CSV')}>CSV · {pool.length} rows</button>
        </div>
        <p>{blank?'Print or download an empty table for practice.':'PDF and PNG use the current colour view. Filtered-out elements are left blank. CSV includes the numeric properties.'}</p>
      {/if}
      {#if exportError}<p class="err">{exportError}</p>{/if}
    </div>
  {/if}
  {#if panel!=='Practice'}
  {#if phone}
    {@const mp = massParts(d?.weight, sel.mass)}
    {@const cfg = details?.[sel.z]?.configShort ?? sel.shortConfig}
    <div class="zoombar" role="group" aria-label="Zoom the table">
      <span>Pinch to zoom</span>
      <button aria-label="Zoom out" onclick={() => zoomTo(cell - 10)} disabled={cell <= fitCell()}>−</button>
      <button onclick={() => zoomTo(cell <= fitCell() ? 44 : fitCell())}>{cell <= fitCell() ? 'Normal size' : 'Whole table'}</button>
      <button aria-label="Zoom in" onclick={() => zoomTo(cell + 10)} disabled={cell >= CELL_MAX}>+</button>
      {#if canRotate()}<button class="rot" aria-pressed={forced || landscape} onclick={() => setLandscape(!(forced || landscape))} title={forced || landscape ? 'Back to portrait' : 'Turn sideways to see the whole table'}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="13" height="10" rx="2"/><path d="M19 4a6 6 0 0 1 2 5l-1.5-1.5M21 9l-1.5-1"/></svg>{forced || landscape ? 'Portrait' : 'Rotate'}</button>{/if}
    </div>
    <section class="picked" style="--c:{bg(sel)}" aria-label="{sel.name} summary">
      <header class="phead">
        <div class="pk"><small>{sel.z}</small><b>{sel.sym}</b><i>{tileMass(sel.mass)}</i></div>
        <div class="ptitle">
          <h3 class="pname">{sel.name}</h3>
          <span class="pcat"><span class="dot"></span>{sel.category.charAt(0).toUpperCase() + sel.category.slice(1)}</span>
          <span class="ppos">Group {sel.group ?? (sel.z <= 71 ? 'La series' : 'Ac series')} · Period {sel.period} · {sel.block}-block</span>
        </div>
      </header>
      <dl class="pstats">
        <div class="wide"><dt>Atomic mass</dt><dd>{mp.v}{#if mp.note}<small>{mp.note}</small>{/if}</dd></div>
        <div class="wide"><dt>Electron configuration</dt><dd>{cfg}</dd></div>
        <div><dt>Electronegativity</dt><dd>{prop(sel, 'en') ?? '—'}</dd></div>
        <div><dt>First ionisation</dt><dd>{prop(sel, 'ie1') !== undefined ? `${fmtV(prop(sel, 'ie1'))} eV` : '—'}</dd></div>
        {#if sublimation[sel.z]}<div class="wide"><dt>Sublimes at 1 atm</dt><dd>{inUnit(sublimation[sel.z])}</dd></div>
        {:else}<div><dt>Melting point</dt><dd>{inUnit(prop(sel, 'mp'))}</dd></div><div><dt>Boiling point</dt><dd>{inUnit(prop(sel, 'bp'))}</dd></div>{/if}
        {#if mode !== 'category' && mode !== 'block' && mode !== 'state' && mode !== 'mass' && mode !== 'en' && mode !== 'ie1' && mode !== 'mp' && mode !== 'bp'}<div class="wide hl"><dt>{modeInfo[1]}</dt><dd>{fmtV(value(sel, mode))} {modeInfo[2]}</dd></div>{/if}
        {#if mode === 'state'}<div class="wide hl"><dt>State at {reading} {unit}</dt><dd>{phase(sel)}</dd></div>{/if}
      </dl>
      {#if pro.on}
        {@const hzs = hazardOf('elements', sel.z)}
        <div class="ppro" data-pro="element">
          {#if hzs}<div class="prow" data-pro="hazard"><span class="plbl">Hazard</span>
            {#if hzs.nc}<span class="hz nc">{hazardHead(hzs)}</span>
            {:else}<span class="hz" class:danger={hzs.s === 'Danger'} class:warn={hzs.s !== 'Danger'}>{hzs.s || 'No signal word'}</span>{#each hzs.p as pg}<span class="tag">{pg}</span>{/each}{/if}
          </div>{/if}
          <div class="prow"><span class="plbl">CAS</span><span class="mono">{casOf(sel.z)}</span></div>
          {#if d?.natural?.length}<div class="prow col"><span class="plbl">Natural isotopes</span><div class="isos">{#each d.natural as n}<span class="iso"><b>{n.iso}</b><span>{n.abundance ? pctOf(n.abundance) : '—'}</span></span>{/each}</div></div>{/if}
        </div>
      {/if}
      <button class="pdet" onclick={showDetails}>Full details<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
    </section>
  {/if}
  <div class="scroll" bind:this={scroller} data-zoom={phone ? '' : undefined} onpointerdown={pdown} onpointermove={pmove} onpointerup={pup} onpointercancel={pup}>
    <div class="table" role="grid" aria-label="Periodic table">
      {#each Array.from({ length: 18 }, (_, i) => i + 1) as g}<span class="gh" style="grid-row:1;grid-column:{g + 1}">{g}</span>{/each}
      {#each [1, 2, 3, 4, 5, 6, 7] as p}<span class="ph" style="grid-row:{p + 1};grid-column:1">{p}</span>{/each}

      <!-- Inset key: the hovered / selected element (on a phone it shows above the table instead) -->
      {#if !phone}
      <div class="inset" style="grid-row:2 / 5;grid-column:4 / 14" aria-hidden="true">
        <div class="ik" style="--c:{bg(shown)}">
          <small>{shown.z}</small><b>{shown.sym}</b><span>{shown.name}</span><i>{shown.mass}</i>
        </div>
        <div class="iinfo">
          <div class="iname">{shown.name} <em>{shown.category}</em></div>
          <div class="irow"><span>Configuration</span><b>{details?.[shown.z]?.configShort ?? shown.shortConfig}</b></div>
          <div class="irow"><span>Electronegativity</span><b>{prop(shown, 'en') ?? '—'}</b><span>Ionisation</span><b>{prop(shown, 'ie1') !== undefined ? `${fmtV(prop(shown, 'ie1'))} eV` : '—'}</b></div>
          {#if sublimation[shown.z]}
            <div class="irow"><span>Sublimation at 1 atm</span><b>{sublimation[shown.z]} K</b></div>
          {:else}
            <div class="irow"><span>Melting</span><b>{prop(shown, 'mp') !== undefined ? `${prop(shown, 'mp')} K` : '—'}</b><span>Boiling</span><b>{prop(shown, 'bp') !== undefined ? `${prop(shown, 'bp')} K` : '—'}</b></div>
          {/if}
          {#if mode !== 'category' && mode !== 'block' && mode !== 'state'}<div class="irow"><span>{modeInfo[1]}</span><b>{fmtV(value(shown, mode))} {modeInfo[2]}</b></div>{/if}
          {#if mode === 'state'}<div class="irow"><span>State at {reading} {unit}</span><b>{phase(shown)}</b></div>{/if}
        </div>
      </div>
      {/if}

      {#each ELEMENTS as e (e.z)}{@const p = pos(e)}
        <button id="pt-el-{e.z}" class="el" class:sel={panel==='Compare'?compare.includes(e.z):sel.z === e.z} class:dim={!matches(e)} class:pred={estimated(e,mode)} role="gridcell" aria-selected={panel==='Compare'?compare.includes(e.z):sel.z === e.z}
          style="grid-row:{p.r + 1};grid-column:{p.c + 1};--c:{bg(e)}"
          onclick={() => choose(e)} onmouseenter={() => (hover = e)} onmouseleave={() => (hover = null)} onfocus={() => (hover = null)}
          aria-label="{e.name}, {e.sym}, atomic number {e.z}">
          <small>{e.z}</small><b>{e.sym}</b><span class="nm">{e.name}</span><i>{mode === 'category' || mode === 'block' || mode === 'state' ? e.mass : caption(e,mode)}</i>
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
      <span class="pl"><i class="hatch"></i>largely predicted (Z ≥ 104)</span>
    {:else if mode === 'block'}
      {#each ['s', 'p', 'd', 'f'] as b}<span><i style="background:{BLOCK_COL[b]}"></i>{b}-block</span>{/each}
    {:else if mode === 'state'}
      {#each Object.entries(STATE_COL) as [k, c]}<span><i style="background:{c}"></i>{k} at {reading} {unit}</span>{/each}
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
        </p>
        <p class="chips"><span class="chip" style="--c:{COL[sel.category]}">{sel.category}</span>{#if d?.state}<span class="chip ghost">{d.state} at 298 K</span>{/if}{#if predicted(sel)}<span class="chip warn">synthetic · properties largely predicted</span>{/if}</p>
      </div>
      <div class="dnav"><button aria-pressed={saved.includes(sel.z)} onclick={()=>bookmark(sel.z)}>{saved.includes(sel.z)?'★ Saved':'☆ Save'}</button><button type="button" onclick={() => pick(ELEMENTS[Math.max(0, sel.z - 2)], false)} disabled={sel.z === 1}>← {sel.z > 1 ? ELEMENTS[sel.z - 2].sym : ''}</button><button type="button" onclick={() => pick(ELEMENTS[Math.min(117, sel.z)], false)} disabled={sel.z === 118}>{sel.z < 118 ? ELEMENTS[sel.z].sym : ''} →</button></div>
    </div>

    {#if savingError}<p class="err">Bookmarks are only available for this session.</p>{/if}
    {#if predicted(sel)}<p class="warning">Many values for {sel.name} are predicted. The calculated phase may differ from the reported state.</p>{/if}
    {#if sublimation[sel.z]}<p class="warning">{sel.name} sublimes at approximately {sublimation[sel.z]} K at 1 atm.</p>{/if}
    <div class="pt-controls profiles">
      {#each profile as tab}<button aria-expanded={section===tab} class:active={section===tab} onclick={()=>section=section===tab?'':tab}>{tab}</button>{/each}
    </div>
    {#if loadErr}<p class="err">{loadErr}</p>{:else if !details}<p class="loading">Loading element data…</p>{:else}
    {#if section==='Properties'}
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
          <dt>Standard atomic weight</dt><dd>{wt(d?.weight, sel.mass)}</dd>
          {#if pro.on}<dt>CAS number</dt><dd>{casOf(sel.z)}<br /><small>Checked: {casCheck('elements', sel.z)}</small></dd>{@const hz = hazardOf('elements', sel.z)}<dt class="wide">GHS hazard (the element)</dt><dd class="wide" data-pro="ghs">{#if hz}<b>{hazardHead(hz)}</b>{#each hz.h as x}<br />{statement(x)}{/each}<br /><small>{hazardSource(hz)}</small>{:else}No GHS classification listed by the EU or ECHA{/if}</dd>{/if}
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
          {#if sublimation[sel.z]}<dt>Sublimation at 1 atm</dt><dd>{sublimation[sel.z]} K</dd>{:else}
          <dt>Melting point</dt><dd>{d?.mp ?? '—'}</dd>
          <dt>Boiling point</dt><dd>{d?.bp ?? '—'}</dd>{/if}
          <dt>Earth’s crust</dt><dd>{d?.crust ?? '—'}</dd>
          <dt>Seawater</dt><dd>{d?.ocean ?? '—'}</dd>
          {#if d?.cpk}<dt>CPK colour</dt><dd><i class="sw" style="background:#{d.cpk}"></i>#{d.cpk}</dd>{/if}
          {#if d?.groupName}<dt>Group (IUPAC)</dt><dd>{d.groupName.replace(/^- /, '')}</dd>{/if}
        </dl>
      </article>

    </div>
    {:else if section==='3D atom & orbitals'}
      <ElementModel shells={selShells} symbol={sel.sym}/>
    {:else if section==='Photos & lab links'}
      <ElementReference element={sel}/>
    {:else if section==='Isotopes & ions'}
      <div class="card ion">
        <h4>Ion calculator</h4>
        <div class="pt-controls">
          <label>Isotope <select bind:value={isotope}>{#each isotopes as name}<option>{name}</option>{/each}</select></label>
          <label>Charge <input type="number" step="1" max={sel.z} bind:value={charge}/></label>
          {#if counts}
            <strong>{counts.protons} protons · {counts.neutrons} neutrons · {counts.electrons} electrons</strong>
          {:else}<span class="err">Use an integer charge no greater than {sel.z}.</span>{/if}
        </div>
        <p>Mass number {massNumber(isotope)} · Relative abundance {natural?.abundance??'unlisted'} · Half-life {nuclide?.halfLife??'unlisted'} {decay(nuclide?.decay)}</p>
        <small>Enter a signed charge, e.g. −1 or 2. Counts are arithmetic and do not imply a stable ion.</small>
      </div>
      <article class="card iso">
        <h4>Isotopes</h4>
        {#if d?.natural?.length}
          <table><caption>Naturally occurring (IUPAC)</caption><thead><tr><th>Isotope</th><th>Mass (u)</th><th>Abundance</th></tr></thead>
            <tbody>{#each d.natural as n}<tr><td>{n.iso}</td><td>{n.mass ? (pro.on ? plusMinus(n.mass) : n.mass) : '—'}</td><td><span class="ab"><i style="width:{Math.min(100, abundance(n.abundance) * 100)}%"></i></span>{n.abundance ? (pro.on ? plusMinus(n.abundance) : n.abundance) : '—'}</td></tr>{/each}</tbody></table>
        {:else}<p class="none">No stable or naturally abundant isotopes — {sel.name} is radioactive{predicted(sel) ? ' and synthetic' : ''}.</p>{/if}
        {#if d?.longest?.length}
          <table><caption>Longest-lived nuclides (IAEA){d.nuclideCount ? ` · ${d.nuclideCount} known` : ''}</caption><thead><tr><th>Nuclide</th><th>Half-life</th><th>Decay</th></tr></thead>
            <tbody>{#each d.longest as n}<tr><td>{n.iso}</td><td>{n.halfLife}</td><td class="dec">{n.halfLife === 'stable' ? '—' : decay(n.decay) || '—'}</td></tr>{/each}</tbody></table>
        {/if}
      </article>

    {:else if section==='History & uses'}
    <div class="cards prose">
      <article class="card text" class:open={more.about}>
        <h4>About {sel.name}</h4>
        {#if d?.classification}<p>{d.classification}</p>{/if}
          {#if d?.year}<span>Discovered <b>{d.year}</b></span>{/if}
        {#if d?.appearance}<p class="appear">{d.appearance}</p>{/if}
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
    {/if}
    {#if section}<p class="src">Data: PubChem (U.S. National Library of Medicine), compiled from U.S. DOE Jefferson Lab and Los Alamos National Laboratory, NIST Physical Measurement Laboratory, IUPAC CIAAW and the IAEA Atomic Mass Data Center. Values for elements beyond Z = 103 are largely theoretical. <a href="https://periodic-table.rsc.org/element/33/arsenic" target="_blank" rel="noreferrer">Arsenic sublimation · RSC</a></p>{/if}
    {/if}
  </section>
  {/if}
</div>

<style>
  .ptv { scroll-margin-top:68px; }
  .detail .profiles {margin-bottom:14px}
  .ptv .actions {gap:6px}
  .ptv .detail .dtitle {min-width:0;overflow-wrap:anywhere}
  .table .el i { max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis; }
  @container (max-width: 490px) {
    .ptv .actions button:last-child {grid-column:1/-1}
    .ptv .actions {display:grid;grid-template-columns:repeat(3, minmax(0,1fr))}
    .ptv .bar input[type=search], .ptv .bar label, .ptv .bar label select {width:100%}
    .ptv .detail .dhead {grid-template-columns:minmax(0,1fr)}
    .ptv .detail .big {display:none}
    .ptv .profiles button {flex:1 1 130px}
    .ptv .detail .dtitle h3 {font-size:23px}
    .ptv .bar {gap:9px}
  }
  .ptv { container-type:inline-size; font-size:13px; color:var(--ink); }
  .pt-controls {display:flex;align-items:center;flex-wrap:wrap;gap:8px}
  .pt-controls label {display:inline-flex;flex-wrap:wrap;align-items:center;gap:7px;color:var(--ink-dim);min-width:0;max-width:100%}
  .ptv :is(button,select,input) {box-sizing:border-box}
  .pt-controls :is(select,button,input[type=number]),.matrix button,.chart button {
    font:inherit;font-size:13px;line-height:1.4;min-height:34px;max-width:100%;padding:6px 11px;
    border:1px solid var(--border);border-radius:5px;background:var(--surface);color:var(--ink);cursor:pointer
  }
  .pt-controls input[type=number] {width:106px;cursor:text}
  .pt-controls button:hover,.matrix button:hover,.chart button:hover,.pt-controls button.active,.chart button.active,.dnav button[aria-pressed=true] {
    border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 9%,var(--surface))
  }
  .pt-controls button:disabled {opacity:.55;cursor:default}
  .pt-controls small,.drawer small,.ion small,.ion p,.warning,.drawer p{color:var(--ink-dim);line-height:1.6}
  .drawer {background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:16px;min-width:0}
  .heading {justify-content:space-between;margin-bottom:12px}
  .heading strong {font-size:16px}
  .filters {align-items:flex-end;gap:12px}
  .filters label:not(:last-child){flex-direction:column;align-items:flex-start}
  .profiles {padding-top:14px;margin-bottom:12px}
  .matrix{max-height:360px;margin:12px 0}
  .matrix table{width:100%;border-collapse:separate;border-spacing:0;font-variant-numeric:tabular-nums}
  .matrix :is(th,td){padding:9px 12px;white-space:nowrap;text-align:right;border-bottom:1px solid var(--border)}
  .matrix th{background:var(--surface);font-weight:500}
  .matrix th:first-child{text-align:left;position:sticky;left:0;z-index:1}
  .matrix thead th{position:sticky;top:0;z-index:2}
  .matrix thead th:first-child{z-index:3}
  .timeline{max-height:270px;overflow:auto}
  .timeline .pt-controls {padding:7px 0;border-bottom:1px solid var(--border)}
  .timeline strong{width:65px}
  .chart{display:flex;overflow-x:auto;gap:5px;margin:14px 0}
  .chart button{display:grid;flex:1 0 77px;gap:8px;grid-template-rows:auto 140px auto;font-size:12px;padding:9px 3px}
  .chart i {position:relative;display:block}
  .chart i::after{content:'';position:absolute;left:0;right:0;bottom:var(--zero);border-bottom:1px solid var(--muted)}
  .chart b{position:absolute;left:25%;width:50%;background:var(--accent);border-radius:4px}
  .ion {margin-bottom:12px}
  .iso{overflow-x:auto}
  .src a{color:var(--accent)}
  .cards.prose{grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr))}
  .detail .dnav{flex-wrap:wrap}
  .ptv > .bar :is(input,select,label) {max-width:100%;min-width:0;flex-wrap:wrap}
  @container (max-width: 830px) {
    .detail .dhead{grid-template-columns:auto minmax(0,1fr);gap:12px}
    .detail .dnav{grid-column:1/-1}
    .detail .cards{grid-template-columns:1fr}
    .detail .big{width:85px}
    .detail .dtitle h3{font-size:20px;overflow-wrap:anywhere}
    .ptv .detail,.ptv .drawer {padding:12px}
    .actions button{flex:1 1 80px}
    .matrix th:first-child{position:static}
  }
  .ptv { --pt-empty: #dce0e5; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .head h2 { margin: 0; font-size: 20px; font-weight: 600; color: var(--ink); } .head p { margin: 4px 0 0; font-size: 13.5px; color: var(--ink-dim); }
  .bar { display: flex; gap: 10px 16px; flex-wrap: wrap; align-items: center; font-size: 12.5px; color: var(--muted); }
  .bar input[type='search'], .bar select { background: var(--surface); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 13px; padding: 7px 10px; }
  .bar input[type='search'] { width: min(280px, 100%); } .bar label { display: inline-flex; align-items: center; gap: 8px; }
  .bar button { background: none; border: 1px solid var(--border); border-radius: 4px; color: var(--ink-dim); font: inherit; font-size: 12px; padding: 5px 9px; cursor: pointer; } .bar button:hover { color: var(--ink); border-color: var(--accent); }

  .scroll { overflow-x: auto; padding-bottom: 4px; }
  /* phone: symbol-only tiles sized by --cell, period numbers stay on the left while the table scrolls */
  .ptv.phone { --cell: 44px; }
  .ptv.phone .scroll { touch-action: pan-x pan-y; overscroll-behavior-x: contain; }
  .ptv.phone .table { grid-template-columns: 26px repeat(18, var(--cell)); grid-template-rows: 24px repeat(7, auto) 10px repeat(2, auto); gap: 2px; min-width: 0; width: max-content; }
  .ptv.phone .el { aspect-ratio: auto; width: var(--cell); height: calc(var(--cell) * 1.08); padding: 0; border-radius: 4px; }
  .ptv.phone .el small, .ptv.phone .el .nm, .ptv.phone .el i { display: none; }
  .ptv.phone .el b { font-size: calc(var(--cell) * .4); margin: 0; line-height: 1; }
  .ptv.phone .el:hover { transform: none; box-shadow: none; }
  .ptv.phone .gh, .ptv.phone .ph, .ptv.phone .fref, .ptv.phone .flbl { font-size: 12px; }
  .ptv.phone .ph { position: sticky; left: 0; z-index: 4; background: var(--card, var(--bg)); align-self: stretch; }
  .ptv.phone .flbl { position: sticky; left: 0; z-index: 4; justify-content: flex-start; padding: 0 6px; background: var(--card, var(--bg)); }
  .zoombar { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--muted); }
  .zoombar span { margin-right: auto; }
  .zoombar .rot { display: inline-flex; align-items: center; gap: 6px; }
  .zoombar .rot[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
  /* sideways phone: the table gets the room; the hint text goes */
  @media (orientation: landscape) and (max-height: 500px) { .zoombar span { display: none; } .zoombar { justify-content: flex-end; } }
  .zoombar button { min-height: 44px; min-width: 44px; padding: 0 14px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; color: var(--ink); font: inherit; font-size: 15px; cursor: pointer; }
  .zoombar button:disabled { opacity: .4; }
  .picked { --hz-red: #d23f31; --hz-amber: #c98a06; display: grid; gap: 14px; padding: 14px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); position: relative; overflow: hidden; }
  .phead { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; align-items: center; }
  .pk { width: 70px; height: 76px; border-radius: 12px; background: var(--c); color: #12161c; display: grid; place-items: center; align-content: center; position: relative; box-shadow: inset 0 0 0 1px rgba(0,0,0,.08); }
  .pk small { position: absolute; top: 6px; left: 8px; font-size: 12px; font-weight: 600; opacity: .8; font-variant-numeric: tabular-nums; }
  .pk b { font-size: 28px; line-height: 1; margin-top: 10px; } .pk i { font-style: normal; font-size: 12px; opacity: .75; margin-top: 3px; font-variant-numeric: tabular-nums; }
  .ptitle { display: grid; gap: 3px; min-width: 0; }
  .pname { margin: 0; font-size: 20px; line-height: 1.15; font-weight: 650; letter-spacing: -.01em; color: var(--ink); }
  .pcat { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink); text-transform: capitalize; }
  .pcat .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 1px color-mix(in srgb, var(--ink) 18%, transparent); }
  .ppos { font-size: 12.5px; color: var(--muted); }
  .pdet { display: flex; align-items: center; justify-content: center; gap: 4px; min-height: 44px; width: 100%; background: color-mix(in srgb, var(--ink) 6%, transparent); border: 0; border-radius: 999px; color: var(--ink); font: inherit; font-size: 14px; font-weight: 550; cursor: pointer; }
  .pdet svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .pstats { display: grid; grid-template-columns: 1fr 1fr; text-align: left; gap: 1px; margin: 0; border-radius: 12px; overflow: hidden; background: var(--border); border: 1px solid var(--border); }
  .pstats > div { background: var(--surface); padding: 9px 11px; display: grid; gap: 2px; min-width: 0; }
  .pstats > div.wide { grid-column: 1 / -1; }
  .pstats dt { font-size: 12px; color: var(--muted); }
  .pstats dt, .pstats dd { text-align: left; }
  .pstats dd { margin: 0; font-size: 15px; font-weight: 550; color: var(--ink); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .pstats dd small { display: block; font-size: 12px; font-weight: 400; color: var(--muted); margin-top: 1px; }
  .pstats > div.hl { background: color-mix(in srgb, var(--c) 14%, var(--surface)); }
  .ppro { display: grid; gap: 10px; padding-top: 12px; border-top: 1px dashed var(--border); }
  .prow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; color: var(--ink); text-align: left; }
  .plbl { flex: 0 0 100%; font-size: 12px; color: var(--muted); }
  .mono { font-size: 15px; font-weight: 550; }
  .isos { display: grid; width: 100%; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
  .iso { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; padding: 7px 11px; font-size: 13px; } .iso + .iso { border-top: 1px solid var(--border); }
  .iso b { font-weight: 600; } .iso span { color: var(--ink); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tag { display: inline-flex; align-items: baseline; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 12px; background: color-mix(in srgb, var(--ink) 6%, transparent); color: var(--ink); font-variant-numeric: tabular-nums; }
  .hz { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 650; letter-spacing: .02em; text-transform: uppercase; }
  .hz.danger { background: color-mix(in srgb, var(--hz-red) 16%, transparent); color: color-mix(in srgb, var(--hz-red) 78%, var(--ink)); }
  .hz.warn { background: color-mix(in srgb, var(--hz-amber) 18%, transparent); color: color-mix(in srgb, var(--hz-amber) 70%, var(--ink)); }
  .hz.nc { text-transform: none; font-weight: 500; letter-spacing: 0; padding: 0; color: var(--muted); }
  /* Phone: the page bar already names the tool, and the panel buttons sit in one scrolling row of pills */
  .ptv.phone .head { display: none; }
  .ptv.phone .actions { display: flex; flex-wrap: nowrap; overflow-x: auto; gap: 8px; scrollbar-width: none; margin: 0 -2px; padding: 2px; }
  .ptv.phone .actions::-webkit-scrollbar { display: none; }
  .ptv.phone .actions button { flex: 0 0 auto; grid-column: auto; min-height: 40px; padding: 0 16px; border-radius: 999px; font-size: 14px; }
  .ptv.phone .actions button.active { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  .ptv.phone .bar input[type='search'], .ptv.phone .bar select, .ptv.phone .bar button { min-height: 44px; font-size: 15px; }
  .ptv.phone .pt-controls :is(button, select, input:not([type=range]):not([type=checkbox])), .ptv.phone .dnav button { min-height: 44px; font-size: 14px; }
  .ptv.phone .legend button, .ptv.phone .legend span { min-height: 40px; font-size: 13px; }
  .ptv.phone .chip { font-size: 12.5px; padding: 4px 10px; }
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
  .ramp { width: 160px !important; background: linear-gradient(90deg, rgb(120,151,235), rgb(45,170,170), rgb(235,200,80), rgb(232,110,60)); } .rampv { font-variant-numeric: tabular-nums; } .note, .pl { color: var(--muted); }

  .detail { border: 1px solid var(--border); border-radius: 10px; background: var(--surface); padding: 20px; scroll-margin-top: 68px; }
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
  dt.wide, dd.wide { grid-column: 1 / -1; text-align: left; } dd.wide { margin-top: -2px; line-height: 1.5; }
</style>
