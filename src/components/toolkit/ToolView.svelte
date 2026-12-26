<script lang="ts">
  import {appSettings} from '../../stores/appSettings';
  import { untrack } from 'svelte';
  import type { ToolDef, ToolOpts, ToolOutput } from '../../lib/toolkit/types';
  import { defaultOpts, runTool, runFileTool } from '../../lib/toolkit/run';
  import DOMPurify from 'dompurify';
  import { CUSTOM_VIEWS } from './customViews';
  import ToolIcon from './ToolIcon.svelte';
  import CalcResults from './CalcResults.svelte';
  import ProPanel from './ProPanel.svelte';
  import { pro } from '../../lib/pro/state.svelte';
  import { proValue, type Sig } from '../../lib/pro/format';
  import { sourceFor } from '../../lib/pro/sources';
  import { COUNTRY_CHOICES, getCountry, localise, initRegion, setRegion, datePattern, uses12h, currencySymbol } from '../../lib/toolkit/countries';
  import { parseColor, toHex } from '../../lib/toolkit/color-core';

  interface Props { def: ToolDef; variant: 'simple' | 'dev' }
  let { def, variant }: Props = $props();

  import {legacyKey as KEY, takeMode, relatedActions, sensitive, receive, forward, takeAction, actions, actionKeys, uniqueFiles, type Action} from '../../lib/toolkit/discovery';
  import {takeFile} from '../../lib/home/transfer';
  import PlayBadge from './PlayBadge.svelte';
  let job:AbortController|undefined;
  $effect(()=>()=>{ticket++;job?.abort();setAudio(null)});
  let sessionPdf=$state<File>();
  import {openTool} from '../../stores/toolkitState';
  let action=$state<Action>();
  const bus=$derived(def.id==='bus-protocol-simulators');
  let bench=$state(true),initialBus=$state('can');
  const extra=$derived(actionKeys.filter(k=>actions[k][0]===def.id));
  // Scripts, event handlers and javascript: URLs are stripped; inline styles and SVG previews are kept.
  const safeHtml = (h: string) => DOMPurify.sanitize(h, { USE_PROFILES: { html: true, svg: true, svgFilters: true }, FORCE_BODY: true });
  let liveTimer: ReturnType<typeof setTimeout> | undefined;
  function invalidate(){clearTimeout(liveTimer);job?.abort();ticket++;busy=false;out=null;err='';setAudio(null)}
  async function captions(file:Blob){
    const id=ticket,text=await file.text();
    if(id!==ticket)return;
    forward('subtitle-tools',text);openTool('subtitle-tools');
  }
  function load(id: string): { input: string; input2: string; opts: ToolOpts } {
    const base = { input: def.example ?? '', input2: def.input === 'two' || Object.values(def.inputByMode ?? {}).includes('two') ? (def.examples2 ? Object.values(def.examples2)[0] : def.example2) ?? '' : '', opts: { ...defaultOpts(def), ...(def.countryAware ? { country: initRegion() } : {}) } };
    for(const opt of def.options??[]){
      const units=$appSettings.toolUnits;
      if(units!=='auto'&&opt.choices?.some(c=>c.value==='metric')){
        const choice=opt.choices.find(c=>c.value===units||(units==='imperial'&&['us','imp'].includes(c.value)));
        if(choice)(base.opts as ToolOpts)[opt.key]=choice.value;
      }
    }
    const requested=takeMode(id,def.options?.find(o=>o.key==='mode')?.choices);
    if(id==='bus-protocol-simulators'){
      bench=!requested||requested.startsWith('lab-');
      initialBus=requested?.startsWith('lab-')?requested.slice(4):'can';
      if(bench)return base;
    }
    if(requested){
      base.opts.mode=requested;
      base.input=def.examples?.[requested]??'';
      base.input2=def.examples2?.[requested]??'';
      return base;
    }
    const imported=receive(id);
    if(imported!==undefined)base.input=imported;
    else if(!sensitive(id))try{
      const raw=localStorage.getItem(KEY+id);
      if(raw){const p=JSON.parse(raw);base.input=p.input??base.input;base.input2=p.input2??base.input2}
    }catch{}
    return base;
  }

  let input = $state('');
  let input2 = $state('');
  let opts = $state<ToolOpts>({});
  let out = $state<ToolOutput | null>(null);
  let err = $state('');
  let copied = $state(false);
  let files = $state<File[]>([]);
  let busy = $state(false), prog = $state<{ p: number; label: string } | null>(null);
  // long-running engines (video, AI models) report progress while this tool is busy
  $effect(() => { const fn = (p: number, label: string) => { if (busy) prog = { p, label }; }; let off = () => {}; import('../../lib/toolkit/progress').then(m => { m.progressListeners.add(fn); off = () => m.progressListeners.delete(fn); }); return () => off(); });
  $effect(() => { if (!busy) prog = null; });
  let ticket = 0;
  let audioUrl = $state('');
  // Merged tools: the selected mode can change which input boxes, labels and defaults apply.
  const mode = $derived(String(opts.mode ?? ''));
  const modeGroups = $derived.by(() => { const out: { name: string; items: NonNullable<ToolDef['modes']> }[] = []; for (const m of def.modes ?? []) { const n = m.group ?? ''; let g = out.find(x => x.name === n); if (!g) out.push((g = { name: n, items: [] })); g.items.push(m); } return out; });
  const inputKind = $derived(def.inputByMode?.[mode] ?? def.input);
  const isFiles = $derived(inputKind === 'files');
  const cl = $derived(!!def.calcLayout && !def.custom);
  const cc = $derived(getCountry(String(opts.country ?? 'US')));
  const L = (t: string) => (def.countryAware ? localise(t, cc) : t);
  function setCountry(code: string) { opts.country = code; setRegion(code, true); changed(); }
  const fmtInfo = $derived(`${cc.cur} (${currencySymbol(cc)}) · dates ${datePattern(cc)} · ${uses12h(cc) ? '12-hour' : '24-hour'} clock`);
  const about = $derived(def.aboutByMode?.[mode]);
  const isLive = $derived(def.liveByMode?.[mode] ?? def.live);
  const multi = $derived(def.multipleByMode?.[mode] ?? def.multiple);
  const isDir = $derived(def.directoryByMode?.[mode] ?? def.directory);
  const accept = $derived(def.acceptByMode?.[mode] ?? def.accept);
  const minFiles = $derived(def.minFilesByMode?.[mode] ?? def.minFiles ?? 1);
  let prevMode = '';
  const autoRuns = () => { const m = String(opts.mode ?? ''), k = def.inputByMode?.[m] ?? def.input, lv = def.liveByMode?.[m] ?? def.live; return k === 'none' || (!!lv && k !== 'files'); };
  const holds = (c: { key: string; is: string | string[] }) => [c.is].flat().includes(String(opts[c.key]));
  // Professional mode (Settings > Tools), the same switch and options as in the Flow apps
  $effect(() => { pro.on = !!$appSettings.proMode; pro.sig = ($appSettings.proSig || 'auto') as Sig; pro.sci = !!$appSettings.proSci; pro.sources = $appSettings.proSources !== false; });
  const pv = (v: string) => (pro.on ? proValue(v, pro) : v);
  const proInputs = $derived.by((): [string, string][] => {
    if (!pro.on) return [];
    const rows = visibleOpts.filter(o => o.key !== 'mode' && o.key !== 'country' && (o.type !== 'checkbox' || opts[o.key])).map(o => [L(o.label), o.type === 'select' ? L(o.choices?.find(c => c.value === String(opts[o.key]))?.label ?? String(opts[o.key])) : o.type === 'checkbox' ? 'Yes' : String(opts[o.key] ?? '')] as [string, string]);
    // a box left blank (the value being solved for) is not an input
    for (let k = rows.length - 1; k >= 0; k--) if (!rows[k][1].trim()) rows.splice(k, 1);
    if (input.trim() && inputKind !== 'none' && !isFiles) rows.push(['Input', input.trim().length > 80 ? input.trim().slice(0, 80) + '…' : input.trim()]);
    return rows;
  });
  const visibleOpts = $derived((def.options ?? []).filter(o => !o.showIf || (holds(o.showIf) && (!o.showIf.and || holds(o.showIf.and)))));
  const lblIn = $derived(def.inputLabelByMode?.[mode] ?? def.inputLabel);
  const lblIn2 = $derived(def.input2LabelByMode?.[mode] ?? def.input2Label);
  const phIn = $derived(def.placeholderByMode?.[mode] ?? def.placeholder);
  const sample = $derived(def.examples?.[mode] ?? def.example);
  const sample2 = $derived(def.examples2?.[mode] ?? def.example2);

  // Re-initialise whenever the selected tool changes.
  // Only `def` is tracked: run() reads input/opts/files, which this effect also writes,
  // so everything else runs untracked (otherwise: effect_update_depth_exceeded).
  $effect(() => {
    const d = def;
    untrack(() => {
      invalidate();action=takeAction(d.id);
      const s = load(d.id);
      input = s.input; input2 = s.input2; opts = s.opts; out = null; err = ''; files = []; setAudio(null);
      const transferred=takeFile(d.id);
      sessionPdf=d.id==='pdf-studio'?transferred:undefined;
      if(transferred && !d.custom && isFiles)files=[transferred];
      prevMode = String(opts.mode ?? ''); if (!action && !d.custom && (autoRuns()||!!transferred&&isFiles&&!multi)) void run();
    });
  });

  function setAudio(b: Blob | null | undefined) {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = b ? URL.createObjectURL(b) : '';
  }

  async function run(retry?:true|MouseEvent) {
    const previous=retry===true?out:null;
    job?.abort();
    job=new AbortController();
    const mine = ++ticket;
    busy = true;
    try {
      if (isFiles && files.length < minFiles) throw new Error(minFiles > 1 ? `Choose at least ${minFiles} files.` : 'Choose a file first.');
      const r = isFiles ? await runFileTool(def, previous?.failed??files, $state.snapshot(opts), job.signal) : await runTool(def, input, pro.on ? { ...$state.snapshot(opts), __pro: true } : opts, input2);
      if (mine !== ticket) return;
      if(previous){
        r.files=[...(previous.files??[]),...(r.files??[])];
        r.text=previous.text+'\nRetry\n'+r.text;
        r.stats=[['Completed',String(r.files.length)],['Failed',String(r.failed?.length??0)]];
      }
      if(r.files)r.files=uniqueFiles(r.files);
      out = r; err = ''; setAudio(r.audio);
    } catch (e) {
      if (mine !== ticket) return;
      out = null; err = e instanceof Error ? e.message : 'Something went wrong.';
    } finally { if (mine === ticket) busy = false; }
  }

  function saveBlob(name: string, blob: Blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  async function saveAll() {
    if (!out?.files?.length) return;
    const { default: JSZip } = await import('jszip');
    const z = new JSZip();
    for (const f of out.files) z.file(f.name, f.blob);
    saveBlob(def.id + '.zip', await z.generateAsync({ type: 'blob' }));
  }
  function addFiles(list: FileList | File[] | null | undefined) {
    const picked = [...(list ?? [])];
    if (!picked.length) return;
    invalidate();
    files = multi || isDir ? [...files, ...picked] : picked.slice(0, 1);
    out = null; err = '';
    if (!multi && !isDir) void run();
  }

  function changed() {
    invalidate();
    const m = String(opts.mode ?? '');
    if (m !== prevMode) { // switching mode: swap in that mode's sample if the box still holds the old sample
      const old = def.examples?.[prevMode], nu = def.examples?.[m];
      if (nu !== undefined && (!input.trim() || input === old)) input = nu;
      const old2 = def.examples2?.[prevMode], nu2 = def.examples2?.[m];
      if (nu2 !== undefined && (!input2.trim() || input2 === old2)) input2 = nu2;
      prevMode = m; out = null; err = ''; files = [];
    }

    if (!autoRuns()) return;
    // Live tools run on the main thread: coalesce keystrokes so large inputs don't re-run on every one.
    clearTimeout(liveTimer);
    const size = input.length + input2.length;
    if (size < 4000) void run();
    else liveTimer = setTimeout(() => void run(), Math.min(500, 80 + size / 400));
  }

  async function copy() {
    if (!out) return;
    try { await navigator.clipboard.writeText(out.text); copied = true; setTimeout(() => (copied = false), 1600); } catch { /* ignore */ }
  }
  function download() {
    if (!out) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([out.text], { type: 'text/plain;charset=utf-8' }));
    a.download = def.filenameByMode?.[mode] ?? def.filename ?? def.id + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function pick(e: Event, which: 1 | 2) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    const text = await f.text();
    if (which === 1) input = text; else input2 = text;
    (e.target as HTMLInputElement).value = '';
    changed();
  }
  function drop(e: DragEvent, which: 1 | 2) {
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    e.preventDefault();
    void f.text().then(t => { if (which === 1) input = t; else input2 = t; changed(); });
  }
  // ── colour fields: a picker beside the typed value; either one can be used ──
  const hexOf = (v: unknown): string => { try { const c = parseColor(String(v ?? '').split(/[\n,]/)[0]); return toHex(c); } catch { return '#000000'; } };
  const isTransparent = (v: unknown) => /^transparent$/i.test(String(v ?? '').trim());
  const colorTokens = (v: unknown): string[] => String(v ?? '').match(/(?:rgba?|hsla?)\([^)]*\)|#[0-9a-fA-F]{3,8}\b|[a-zA-Z]+/g) ?? [];
  function setColorAt(key: string, i: number, hex: string) { const t = colorTokens(opts[key]); t[i] = hex; opts[key] = t.join(', '); changed(); }
  function addColor(key: string) { opts[key] = [...colorTokens(opts[key]), '#7c9cff'].join(', '); changed(); }
  function removeColor(key: string, i: number) { const t = colorTokens(opts[key]); t.splice(i, 1); opts[key] = t.join(', '); changed(); }
  function reset() {
    invalidate();input='';input2='';files=[];
    if(sensitive(def.id))opts={...defaultOpts(def),mode:opts.mode};
    try{localStorage.removeItem(KEY+def.id)}catch{}
  }
  function clearForm() { opts = { ...defaultOpts(def), mode: opts.mode }; err = ''; changed(); }
</script>

<section class="tool {variant}" class:calc={cl} class:wide={def.wide}>
  {#if !def.ownHeader}<header>
    {#if variant === 'simple'}<ToolIcon name={def.icon} category={def.category} size={26} />{/if}
    <div>
      <h2>{def.name}</h2>
      <p>{def.description}</p>
    </div>
    {#if def.category === 'units'}<PlayBadge />{/if}
  </header>{/if}

  {#if bus}
    <nav class="calcnav" aria-label="Bus workspace">
      <button class:on={bench} onclick={()=>bench=true}>Simulator & USB</button>
      <button class:on={!bench} onclick={()=>{bench=false;void run()}}>Calculators & decoders</button>
    </nav>
  {/if}
  {#if extra.length}
    <nav class="calcnav" aria-label="Tasks">
      <button class:on={!action} onclick={()=>{action=undefined;if(!def.custom&&autoRuns())void run()}}>Main tools</button>
      {#each extra as k}<button class:on={action===k} onclick={()=>{job?.abort();ticket++;busy=false;action=k}}>{actions[k][1]}</button>{/each}
    </nav>
  {/if}
  {#if def.id==='pdf-studio'}
    <div hidden={!!action}>
      {#await CUSTOM_VIEWS.pdfstudio() then studio}
        <studio.default {def} initial={sessionPdf} onfile={(file:File)=>sessionPdf=file}/>
      {/await}
    </div>
  {/if}
  {#if bus && bench}
    {#await import('./BusLab.svelte') then lab}
      <lab.default initial={initialBus}/>
    {:catch}
      <p role="alert">Could not load the simulator. Reload to try again.</p>
    {/await}
  {:else if action}
    {#key action}
      <div class="workflow">
        {#if action==='form'||action==='inspect'}
          {#await import('./PdfPanel.svelte') then pdf}<pdf.default initial={sessionPdf??files[0]} inspect={action==='inspect'}/>{/await}
        {:else if action==='captions'}
          {#await import('./CaptionPanel.svelte') then captionsPanel}<captionsPanel.default source={out?.text?.includes('-->')?out.text:input}/>{/await}
        {:else}
          {#await import('./TablePanel.svelte') then tablePanel}<tablePanel.default {action} source={input}/>{/await}
        {/if}
      </div>
    {/key}
  {:else}
  {#if def.custom}
    {#if def.id!=='pdf-studio'}
    {#await CUSTOM_VIEWS[def.custom]()}
      <div class="cf-loading" role="status"><span class="cf-spinner" aria-hidden="true"></span>Preparing {def.name}…</div>
    {:then mod}
      {@const View = mod.default}
      <View {def} />
    {:catch}
      <div class="error" role="alert">This tool could not be loaded.</div>
    {/await}
    {/if}
  {:else if isFiles}
    <label class="drop" ondragover={e => e.preventDefault()} ondrop={e => { e.preventDefault(); addFiles(e.dataTransfer?.files); }}>
      <input type="file" hidden accept={accept} multiple={multi || isDir} webkitdirectory={isDir} onchange={e => { addFiles((e.target as HTMLInputElement).files); (e.target as HTMLInputElement).value = ''; }} />
      <strong>{files.length ? (multi || isDir ? 'Add more' : 'Choose a different file') : isDir ? 'Click to choose a folder' : multi ? 'Drop files here, or click to choose' : 'Drop a file here, or click to choose'}</strong>
      <span>{!accept ? 'any file' : accept.length > 36 ? 'common formats' : accept} · stays on this device</span>
    </label>
    {#if files.length}
      <ul class="flist">{#each files as f, i (f.name + i)}<li>{f.name} <small>{(f.size / 1024).toFixed(1)} KB</small>{#if multi || isDir}<button class="link" onclick={() => { invalidate(); files = files.filter((_, j) => j !== i); out = null; }}>remove</button>{/if}</li>{/each}</ul>
    {/if}
  {/if}

  {#if !def.custom && !isFiles && inputKind !== 'none'}
    <div class="panes" class:two={inputKind === 'two'}>
      <div class="pane">
        <div class="lbl"><label for="in-{def.id}">{lblIn ?? (variant === 'simple' ? 'Your text' : 'Input')}</label>
          <span class="meta">{input.length.toLocaleString()} chars
            · <label class="link">open file<input type="file" hidden onchange={e => pick(e, 1)} /></label>
            {#if sample}· <button class="link" onclick={() => { input = sample ?? ''; changed(); }}>sample</button>{/if}
            · <button class="link" onclick={reset}>clear</button></span></div>
        {#if def.colorInput}<div class="colorrow in"><input type="color" class="swatch" aria-label="Pick a colour" value={hexOf(input)} oninput={e => { input = (e.currentTarget as HTMLInputElement).value; changed(); }} /><span class="hint">Pick a colour, or type a code (#3366ff, rgb(), hsl(), a name)</span></div>{/if}
        <textarea autocomplete="off" id="in-{def.id}" bind:value={input} oninput={changed} ondrop={e => drop(e, 1)} placeholder={phIn ?? 'Type or paste here, or drop a text file'} spellcheck="false"></textarea>
      </div>
      {#if inputKind === 'two'}
        <div class="pane">
          <div class="lbl"><label for="in2-{def.id}">{lblIn2 ?? 'Second text'}</label>
            <span class="meta"><label class="link">open file<input type="file" hidden onchange={e => pick(e, 2)} /></label></span></div>
          <textarea autocomplete="off" id="in2-{def.id}" bind:value={input2} oninput={changed} ondrop={e => drop(e, 2)} spellcheck="false"></textarea>
        </div>
      {/if}
    </div>
  {/if}

  {#if def.countryAware && !def.custom}<div class="regionbar"><label>Country / region <select value={String(opts.country)} onchange={e => setCountry(e.currentTarget.value)}>{#each COUNTRY_CHOICES as c (c.value)}<option value={c.value}>{c.label}</option>{/each}</select></label><span>{fmtInfo}</span></div>{/if}

  {#snippet optionsBlock()}
  {#if visibleOpts.length}
    <div class="opts" role="group" aria-label="Options">
      {#each visibleOpts.filter(o => !(cl && o.key === 'mode')) as o (o.key)}
        {#if o.type === 'checkbox'}
          <label class="chk"><input type="checkbox" bind:checked={opts[o.key] as boolean} onchange={changed} /> {L(o.label)}</label>
        {:else if o.type === 'select'}
          <label class="fld sel">{L(o.label)}
            <select bind:value={opts[o.key]} onchange={changed}>{#each (o.choices ?? []).filter(c=>!bus||o.key!=="mode"||!c.value.startsWith("lab-")) as ch (ch.value)}<option value={ch.value}>{L(ch.label)}</option>{/each}</select></label>
        {:else if o.type === 'color'}
          <div class="fld"><span>{o.label}</span>
            <span class="colorrow"><input type="color" class="swatch" class:none={isTransparent(opts[o.key])} aria-label="{o.label}: pick a colour" value={hexOf(opts[o.key])} oninput={e => { opts[o.key] = (e.currentTarget as HTMLInputElement).value; changed(); }} />
              <input type="text" aria-label="{o.label}: colour code" spellcheck="false" bind:value={opts[o.key]} oninput={changed} /></span></div>
        {:else if o.type === 'colors'}
          <div class="fld wide"><span>{o.label}</span>
            <span class="chips">{#each colorTokens(opts[o.key]) as tok, i (i + tok)}<span class="chip"><input type="color" class="swatch" aria-label="Colour {i + 1}" value={hexOf(tok)} oninput={e => setColorAt(o.key, i, (e.currentTarget as HTMLInputElement).value)} />{#if colorTokens(opts[o.key]).length > 1}<button class="x" aria-label="Remove colour {i + 1}" onclick={() => removeColor(o.key, i)}>×</button>{/if}</span>{/each}<button class="add" onclick={() => addColor(o.key)} aria-label="Add a colour">+ add</button></span>
            <input type="text" aria-label="{o.label}: colour codes" spellcheck="false" bind:value={opts[o.key]} oninput={changed} /></div>
        {:else if o.type === 'number'}
          <label class="fld">{L(o.label)}
            <input type="number" bind:value={opts[o.key]} min={o.min} max={o.max} step={o.step ?? 1} oninput={changed} /></label>
        {:else}
          <label class="fld">{L(o.label)}
            <input type={/password|passphrase|secret/i.test(o.label) ? 'password' : 'text'} autocomplete="off" spellcheck="false" bind:value={opts[o.key]} oninput={changed} /></label>
        {/if}
      {/each}
    </div>
  {/if}
  {/snippet}

  {#if cl}
    <nav class="calcnav" class:grouped={modeGroups.length > 1} aria-label="Calculators">{#each modeGroups as g (g.name)}<div class="cgrp">{#if g.name}<span class="cgl">{g.name}</span>{/if}<div class="cbtns">{#each g.items as m (m.value)}<button class:on={mode === m.value} onclick={() => { opts.mode = m.value; changed(); }}>{L(m.label)}</button>{/each}</div></div>{/each}</nav>
    {#if about}<h3 class="ctitle">{L(about.title)}</h3><p class="cintro">{L(about.text[0])}</p>{/if}
    <div class="calcgrid">
      <div class="calcform">
        {@render optionsBlock()}
        <div class="btns"><button class="primary" onclick={run} disabled={busy}>Calculate</button><button onclick={clearForm}>Clear</button></div>
      </div>
      <div class="calcres">
        {#if err}<div class="error" role="alert">{err}</div>{/if}
        {#if out?.calc}<CalcResults calc={out.calc} part="main" {pv} />{:else if out?.text}<p class="plain">{out.text}</p>{/if}
      </div>
    </div>
    {#if out?.calc}<CalcResults calc={out.calc} part="below" />{/if}
    {#if pro.on && out && (out.calc || out.stats?.length || out.text?.trim())}
      <ProPanel {out} name={(def.modes?.find(m => m.value === mode)?.label) ?? def.name} source={sourceFor(def.id, mode || undefined, def.countryAware ? cc.code : undefined)} inputs={proInputs} {pv} showSource={pro.sources} scenarios={def.category === 'business' && !!out.calc} advice={def.category === 'business'} />
    {/if}
    {#if about && about.text.length > 1}<section class="about"><h3>About the {about.title.toLowerCase()}</h3>{#each about.text.slice(1) as para}<p>{para}</p>{/each}</section>{/if}
  {:else}
    {@render optionsBlock()}
  {/if}

  {#if !def.custom && ((!isLive && inputKind !== 'none') || (isFiles && (multi || isDir)))}
    <div class="row"><button class="primary" onclick={run} disabled={busy}>{busy ? 'Working…' : 'Run'}</button>{#if busy && prog}<span class="prog" aria-live="polite">{prog.label}{prog.p > 0 && prog.p < 1 ? ` — ${Math.round(prog.p * 100)}%` : ''}</span>{/if}</div>
  {:else if busy}<p class="priv" style="border:0">Working…{#if prog} {prog.label}{prog.p > 0 && prog.p < 1 ? ` — ${Math.round(prog.p * 100)}%` : ''}{/if}</p>{/if}

  {#if busy}<button class="link" onclick={invalidate}>{def.id==='image-converter'?'Cancel batch':'Cancel result'}</button>{/if}
  {#if err && !cl}<div class="error" role="alert">{err}</div>{/if}

  {#if out}
    {#if out.stats?.length && !cl}
      <dl class="stats">{#each out.stats as [k, v] (k)}<div><dt>{k}</dt><dd>{pv(v)}</dd></div>{/each}</dl>
    {/if}
    {#if out.html}
      <div class="lbl"><span>Preview</span></div>
      <!-- Tool HTML often embeds user input (SVG, tables, markdown); it is sanitised before it reaches the DOM. -->
      <div class="preview">{@html safeHtml(out.html)}</div>
    {/if}
    {#if audioUrl}<audio controls src={audioUrl} style="width:100%"></audio>{/if}
    {#if out.files?.length}
      {#if def.id==='speech-to-text'}{#each out.files as f}{#if f.name.endsWith('.srt')}<button onclick={()=>captions(f.blob)}>Edit captions</button>{/if}{/each}{/if}
      {#if out.failed?.length}<button onclick={()=>void run(true)}>Retry {out.failed.length} failed files</button>{/if}
      <ul class="flist">{#each out.files as f (f.name)}<li>{f.name} <small>{(f.blob.size / 1024).toFixed(1)} KB</small> <button class="link" onclick={() => saveBlob(f.name, f.blob)}>download</button></li>{/each}</ul>
      {#if out.files.length > 1}<div class="row"><button class="primary" onclick={saveAll}>Download all (.zip)</button></div>{/if}
    {/if}
    {#if cl && out.text}<div class="row"><button onclick={copy}>{copied ? 'Copied' : 'Copy results'}</button><button onclick={download}>Download</button></div>{:else if out.text}
      <div class="lbl"><label for="out-{def.id}">{out.html ? 'Source' : variant === 'simple' ? 'Result' : 'Output'}</label></div>
      <textarea id="out-{def.id}" class="outbox" readonly value={out.text} spellcheck="false"></textarea>
      <div class="row">
        <button class="primary" onclick={copy}>{copied ? 'Copied' : 'Copy'}</button>
        <button onclick={download}>Download</button>
        {#if def.id==='csv-cleaner' && mode==='clean'||def.id==='csv-studio' && opts.out==='csv'}
          <button onclick={async()=>{const text=out?.text;if(!text)return;try{const {parseCsv}=await import('../../lib/toolkit/data-core');const {openSheet}=await import('../../lib/toolkit/sheet-transfer');openSheet(parseCsv(text))}catch(e){err=(e as Error).message}}}>Open in Sheet Editor</button>
        {/if}
      </div>
    {/if}
  {/if}

  {#if !cl && pro.on && out && !def.custom && (out.calc || out.stats?.length || out.text?.trim())}
    <ProPanel {out} name={(def.modes?.find(m => m.value === mode)?.label) ?? def.name} source={sourceFor(def.id, mode || undefined, def.countryAware ? cc.code : undefined)} inputs={proInputs} {pv} showSource={pro.sources} scenarios={def.category === 'business' && !!out.calc} advice={def.category === 'business'} />
  {/if}
  {#if input.trim()&&relatedActions(def.id).length}
    <div class="row" style="flex-wrap:wrap">
      <span>Open input in</span>
      {#each relatedActions(def.id) as a}<button onclick={()=>{forward(a.target,input);openTool(a.target)}}>{a.label}</button>{/each}
    </div>
  {/if}
  {#if !def.custom}<button class="link"  onclick={reset}>Clear saved data</button>{/if}
  {/if}
  <p class="priv">{def.id==='http-client'?'Requests send headers and content to the entered URL.':def.id==='money-tools'?'Currency conversion downloads reference rates from Frankfurter.':def.id==='speech-to-text'||def.id==='background-remover'||def.id==='ai-image-tools'?'Models download on demand. Processing runs locally.':def.custom?'Check the tool’s save and export options before sharing files.':'New form inputs are not saved by this tool.'}</p>
</section>

<style>
  .tool { display: flex; flex-direction: column; gap: 12px; max-width: 880px; } .tool.calc { max-width: 1040px; } .tool.wide { max-width: none; }
  .calcgrid { display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); gap: 20px 28px; align-items: start; } .calcform { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 14px 14px 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0; } .calcres { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
  .calcform .opts { display: flex; flex-direction: column; gap: 9px; } .calcform .opts .fld { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 150px); gap: 10px; align-items: center; text-align: right; } .calcform .opts .fld select, .calcform .opts .fld input { width: 100%; box-sizing: border-box; min-width: 0; } .calcform .opts .chk { justify-content: flex-start; } .calcform .opts .fld.sel { grid-template-columns: minmax(0, 1fr); text-align: left; gap: 4px; }
  .calcform .btns { display: flex; gap: 8px; margin-top: 4px; } .calcform .btns button { min-width: 96px; }
  .regionbar { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; padding: 8px 12px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); font-size: 13px; } .regionbar label { display: flex; align-items: center; gap: 8px; color: var(--ink-dim); } .regionbar select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 5px 8px; max-width: 240px; } .regionbar span { color: var(--muted); font-size: 12px; }
  .calcnav.grouped { flex-direction: column; gap: 8px; } .cgrp { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; } .cgl { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); min-width: 130px; } .cbtns { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; }
  .calcnav { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); } .calcnav button { background: none; border: 1px solid transparent; border-radius: var(--r-s, 4px); color: var(--ink-dim); font: inherit; font-size: 12.5px; padding: 4px 10px; cursor: pointer; } .calcnav button:hover { border-color: var(--border); color: var(--ink); } .calcnav button.on { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .ctitle { margin: 4px 0 0; font-size: 20px; color: var(--ink); } .cintro { margin: 0; color: var(--ink-dim); font-size: 14px; line-height: 1.6; max-width: 80ch; }
  .about { border-top: 1px solid var(--border); padding-top: 14px; max-width: 80ch; } .about h3 { margin: 0 0 8px; font-size: 15px; } .about p { margin: 0 0 10px; color: var(--ink-dim); font-size: 14px; line-height: 1.65; }
  .plain { margin: 0; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--r-s, 4px); background: var(--surface); font-size: 14px; line-height: 1.5; }
  @media (max-width: 820px) { .calcgrid { grid-template-columns: minmax(0, 1fr); } }
  header { display: flex; gap: 12px; align-items: center; }
  .simple header :global(svg) { color: var(--accent); }
  h2 { margin: 0; font-size: 18px; font-weight: 600; color: var(--ink); }
  .dev h2 { font-size: 15px; font-weight: 700; }
  header p { margin: 2px 0 0; color: var(--ink-dim); font-size: 13px; }
  @media (max-width: 560px) { header { flex-wrap: wrap; } }
  .panes { display: grid; gap: 14px; grid-template-columns: 1fr; }
  .panes.two { grid-template-columns: 1fr 1fr; }
  @media (max-width: 760px) { .panes.two { grid-template-columns: 1fr; } }
  .lbl { display: flex; justify-content: space-between; align-items: baseline; font-size: 12px; color: var(--muted); margin-bottom: 5px; }
  .dev .lbl > label:first-child, .dev .lbl > span:first-child { text-transform: uppercase; letter-spacing: .06em; font-weight: 700; font-size: 11px; }
  textarea, select, input[type=number], input[type=text] {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink);
    font: inherit; padding: 8px 10px; box-sizing: border-box;
  }
  textarea { width: 100%; min-height: 200px; resize: vertical; line-height: 1.55; font-size: 13px; }
  .dev textarea { font-family: var(--font-family-mono, ui-monospace, monospace); font-size: 12px; }
  .outbox { min-height: 150px; background: var(--bg); }
  :global(.tool) textarea:focus-visible, select:focus-visible, input:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .opts { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: end; }
  .fld { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); min-width: 0; max-width: 100%; }
  .fld select, .fld input[type=text] { max-width: 100%; box-sizing: border-box; text-overflow: ellipsis; }
  .fld input[type=number] { width: 110px; }
  .colorrow { display: flex; gap: 8px; align-items: center; } .colorrow.in { margin-bottom: 6px; } .colorrow input[type=text] { flex: 1; min-width: 0; font-family: var(--font-family-mono, ui-monospace, monospace); }
  .swatch { width: 38px; height: 34px; padding: 2px; border: 1px solid var(--border); border-radius: var(--r-s, 4px); background: var(--surface); cursor: pointer; flex: none; }
  .swatch.none { background: repeating-conic-gradient(#8885 0 25%, transparent 0 50%) 0 / 10px 10px; } .hint { color: var(--muted); font-size: 12px; }
  .fld.wide { flex: 1 1 100%; } .chips { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; } .chip { position: relative; display: inline-flex; } .chip .x { position: absolute; top: -7px; right: -7px; width: 16px; height: 16px; padding: 0; border-radius: 50%; line-height: 1; font-size: 11px; background: var(--surface); } .add { padding: 4px 10px; font-size: 12px; }
  .chk { display: flex; gap: 6px; align-items: center; font-size: 13px; color: var(--ink-dim); cursor: pointer; }
  .row { display: flex; gap: 8px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; }
  button:hover { border-color: var(--accent); }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  button.link, .link { all: unset; color: var(--ink-dim); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; font-size: 12px; }
  .link:hover { color: var(--accent); }
  .stats { display: flex; flex-wrap: wrap; gap: 14px 28px; margin: 4px 0; }
  .stats div { font-size: 12px; color: var(--muted); }
  .stats dt { order: 2; overflow-wrap: anywhere; } .stats div { display: flex; flex-direction: column; min-width: 0; max-width: 100%; }
  .stats dd { margin: 0; order: 1; overflow-wrap: anywhere; font-size: 20px; font-weight: 600; color: var(--ink); font-variant-numeric: tabular-nums; }
  .preview { border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 12px 16px; background: var(--surface); font-size: 14px; line-height: 1.6; overflow: auto; max-height: 360px; }
  .preview :global(h1), .preview :global(h2), .preview :global(h3) { margin: .6em 0 .3em; line-height: 1.25; }
  .preview :global(code) { font-family: var(--font-family-mono, monospace); background: var(--bg); padding: 1px 4px; border-radius: var(--r-s, 3px); }
  .preview :global(pre) { background: var(--bg); padding: 10px; border-radius: var(--r-s, 4px); overflow: auto; }
  .preview :global(table) { border-collapse: collapse; } .preview :global(th), .preview :global(td) { border: 1px solid var(--border); padding: 4px 10px; }
  .preview :global(blockquote) { margin: .5em 0; padding-left: 12px; border-left: 3px solid var(--border); color: var(--ink-dim); }
  .preview :global(a) { color: var(--accent); }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 12px; font-size: 13px; }
  .drop { display: flex; flex-direction: column; gap: 4px; align-items: center; justify-content: center; padding: 30px 16px; border: 1px dashed var(--border); border-radius: var(--r-m, 6px); background: var(--surface); cursor: pointer; color: var(--ink); text-align: center; }
  .drop:hover, .drop:focus-within { border-color: var(--accent); }
  .drop span { color: var(--muted); font-size: 12px; overflow-wrap: anywhere; max-width: 100%; }
  .drop { max-width: 100%; box-sizing: border-box; }
  .flist { list-style: none; margin: 0; padding: 0; font-size: 13px; }
  .flist li { padding: 4px 0; border-bottom: 1px solid var(--border); display: flex; gap: 10px; align-items: baseline; }
  .flist small { color: var(--muted); }
  .priv { margin: 8px 0 0; padding-top: 10px; border-top: 1px solid var(--border); color: var(--muted); font-size: 12px; }
  .workflow{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);font-size:13px}
  .workflow :global(.row){display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .workflow :global(:is(button,select,input,textarea)){font:inherit;color:var(--ink);background:var(--surface);border:1px solid var(--border);border-radius: var(--r-s, 4px);padding:6px 10px;max-width:100%;box-sizing:border-box}
  .workflow :global(button){cursor:pointer;width:fit-content}
  .workflow :global(button:hover){border-color:var(--accent)}
  .workflow :global(button.primary){background:var(--accent);color:var(--accent-ink);font-weight:600}
  .prog { margin-left: 10px; font-size: 12px; color: var(--muted); align-self: center; }
</style>
