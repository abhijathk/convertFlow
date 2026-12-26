<script lang="ts">
  // The app's settings as a floating window: draggable, resizable, searchable, and left open while you work.
  // Every row comes from settings-registry.ts, so the window always shows every setting.
  import { onMount, tick, untrack } from 'svelte';
  import { t as tr, LOCALES } from '../lib/i18n';
  import { appSettings, settingsDefaults, setSyntaxTheme, updateAppSetting, saveWarning, refreshOwned, forgetKeys, type AppSettings } from '../stores/appSettings';
  import { shellState } from '../stores/shellState';
  import { THEMES } from '../lib/monaco-theme';
  import { DEFS, SECTIONS, defsFor, isChanged, isResettable, isVisible, keysOf, matches, type Def, type SectionKey } from '../lib/settings-registry';
  import { clampRect, defaultRect, isSmallScreen, maximisedRect, moveBy, parseRect, resizeBy, type Rect } from '../lib/floating-window';
  import presetsJson from '../data/presets.json';

  let { open = $bindable(false), desktop = false, sheetOnly = false }: { open: boolean; desktop?: boolean; sheetOnly?: boolean } = $props();

  import {version as APP_VERSION} from '../../package.json';
  import {newer} from '../lib/settings-extra';
  import {COUNTRY_CHOICES} from '../lib/toolkit/countries';
  import {TOOL_META} from '../lib/toolkit/meta';
  import {setTab,type Tab} from '../stores/shellState';
  let changedOnly=$state(false),pins=$state<string[]>([]),pinQuery=$state('');
  let undo=$state<Partial<AppSettings>>({});
  const apps:Partial<Record<SectionKey,Tab>>={word:'word',sheet:'sheet',notepad:'notepad',photo:'photo',editor:'editor',tools:'tools',chunk:'chunk',convert:'convert'};
  const groups:Partial<Record<SectionKey,string>>={appearance:'general',editor:'data',word:'apps',connections:'system',about:'help'};
  const scope:Partial<Record<SectionKey,string>>={
    word:'Drafts and versions are saved on this device. Open Writer for recovery and layout settings.',
    photo:'Applied the next time the Image Editor starts. Export your current project before reloading.',
    sheet:'Number defaults apply to cells without a custom format. Save before replacing the current grid.',
    notepad:'Indentation and wrapping apply now. Encoding and line endings apply to new files.',
    tools:'Choose favourite tools for the homepage. Regional defaults apply when a tool opens.',
    privacy:'Provider pushes and HTTP Client send data to destinations you select. Speech, translation and OCR can download models. Temporary file transfers use tab storage.',
    convert:'Provider defaults apply on the next preset change.',chunk:'Defaults apply when starting a new workspace.',
    syntax:'Syntax colours apply to the Data Editor.',advanced:'Set either timer to 0 to disable automatic locking.'
  };
  const rememberPins=(id:string)=>{
    const next=pins.includes(id)?pins.filter(x=>x!==id):[...pins,id];
    try{localStorage.setItem('dataprep:toolkit-pins',JSON.stringify(next));pins=next}catch{saveWarning.set('Could not save favourites.')}
  };
  function diagnostics(){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({version:APP_VERSION,desktop,storageAvailable:!$saveWarning,indexedDB:typeof indexedDB!=='undefined',webSerial:'serial' in navigator,online:navigator.onLine},null,2)]));
    a.download='convertflow-diagnostics.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  const STORE = 'dataprep:settingsWindow';

  let win = $state<HTMLElement>();
  let content = $state<HTMLElement>();
  let search = $state<HTMLInputElement>();
  let query = $state('');
  let active = $state<SectionKey>('appearance');
  let rect = $state<Rect>({ x: 0, y: 0, w: 640, h: 600 });
  let maximised = $state(false);
  let before: Rect | null = null;
  let small = $state(false);
  let moving = $state(false);
  let message = $state('');
  let messageIn = $state<SectionKey>('workspace');
  const notify = (section: SectionKey, text: string) => ((messageIn = section), (message = text));
  let storage=$state<'clear'|'backup'|'import'|'recovery'|'usage'>();
  let pending=$state<Def[]>([]);
  function confirmReset(node:HTMLDialogElement){
    const opener=document.activeElement as HTMLElement;
    node.showModal();node.querySelector('button')?.focus();
    return {destroy(){node.close();opener?.focus()}};
  }
  let updateStatus = $state<'idle' | 'checking' | 'uptodate' | 'available' | 'error'>('idle');
  let latestVersion = $state<string | null>(null);

  const viewport = () => ({ w: window.innerWidth, h: window.innerHeight });
  const text = (d: Def) => ({ label: label(d), hint: hint(d) });
  const word = (i18n: string | undefined, fallback: string) => {
    if (!i18n) return fallback;
    const v = $tr(i18n);
    return v && v !== i18n ? v : fallback;
  };
  const label = (d: Def) => word(d.i18n??'sw.'+d.id,d.label);
  const hint = (d: Def) => word(d.hintI18n, d.hint ?? '');
  const optionLabel = (o: { label: string; i18n?: string }) => word(o.i18n, o.label);
  const sectionLabel = (k: SectionKey) => word('settings.' + k, k);

  const sections = $derived(SECTIONS.filter((s) => sheetOnly ? s.key === 'sheet' : !s.desktopOnly || desktop));
  /** Rows to show, by section: filtered by the search box and by what applies right now. */
  const shown = $derived(
    sections
      .map((s) => ({ key: s.key, rows: defsFor(s.key).filter((d) => isVisible(d,query.trim()?{advancedFeaturesEnabled:true}:$appSettings,desktop)
        && (!changedOnly||isResettable(d)&&isChanged(d,$appSettings,settingsDefaults))
        && matches(d,query,{label:label(d),hint:hint(d)+' '+sectionLabel(s.key)})) }))
      .filter((s) => s.rows.length),
  );

  // ── Position and size ──
  function place() {
    small = isSmallScreen(viewport());
    let saved;try{saved=parseRect(localStorage.getItem(STORE),viewport())}catch{}
    rect = saved ?? defaultRect(viewport());
  }
  function remember() {
    if (small || maximised) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(rect));
    } catch {
      /* private mode: the window simply opens in the default place next time */
    }
  }
  function resetPosition() {
    maximised = false;
    rect = defaultRect(viewport());
    remember();
  }
  function toggleMaximise() {
    if (maximised) {
      maximised = false;
      rect = before ?? defaultRect(viewport());
    } else {
      before = rect;
      maximised = true;
      rect = maximisedRect(viewport());
    }
  }
  let drag: { px: number; py: number; start: Rect; mode: 'move' | 'size' } | null = null;
  function startDrag(e: PointerEvent, mode: 'move' | 'size') {
    if (small || maximised || e.button !== 0) return;
    if (mode === 'move' && (e.target as Element).closest('button, input, select')) return;
    drag = { px: e.clientX, py: e.clientY, start: { ...rect }, mode };
    moving = true;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function onDrag(e: PointerEvent) {
    if (!drag) return;
    const dx = e.clientX - drag.px;
    const dy = e.clientY - drag.py;
    rect = drag.mode === 'move' ? moveBy(drag.start, dx, dy, viewport()) : resizeBy(drag.start, dx, dy, viewport());
  }
  function endDrag() {
    if (!drag) return;
    drag = null;
    moving = false;
    remember();
  }
  /** Keyboard: arrows move the window, Alt+arrows resize it (hold Shift for bigger steps). */
  function titleKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 48 : 16;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = d[e.key];
    if (!move || small || maximised) return;
    e.preventDefault();
    rect = e.altKey ? resizeBy(rect, move[0], move[1], viewport()) : moveBy(rect, move[0], move[1], viewport());
    remember();
  }
  function onResize() {
    small = isSmallScreen(viewport());
    if (!small) rect = maximised ? maximisedRect(viewport()) : clampRect(rect, viewport());
  }

  // ── Opening, closing, focus ──
  function close() {
    open = false;
    storage=undefined;pending=[];changedOnly=false;undo={};
    query = '';
    (document.querySelector(sheetOnly ? '#sheet-settings' : '.settings-btn') as HTMLElement | null)?.focus();
  }
  $effect(() => {
    if (!open) return;
    untrack(()=>{
      place();refreshOwned();
      try{pins=JSON.parse(localStorage.getItem('dataprep:toolkit-pins')||'[]')}catch{pins=[]}
    });
    tick().then(() => sheetOnly ? content?.querySelector<HTMLElement>('input, select')?.focus() : search?.focus());
  });
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || storage||pending.length) return;
    e.stopPropagation();
    if (query) query = '';
    else close();
  }
  onMount(() => {
    const move = () => open && onResize();
    window.addEventListener('resize', move);
    return () => window.removeEventListener('resize', move);
  });

  // ── Sections ──
  const selected=$derived(shown.find(s=>s.key===active)??shown[0]);
  function go(key:SectionKey){active=key;message=''}
  $effect(()=>{
    const key=selected?.key;
    if(key&&content)content.scrollTop=0;
  });
  // ── Values ──
  const value = <K extends keyof AppSettings>(k: K) => $appSettings[k];
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => updateAppSetting(k, v);
  function resetRows(rows:Def[]){
    const keys=rows.flatMap(keysOf);
    undo=Object.fromEntries(keys.map(k=>[k,$appSettings[k]]));
    appSettings.update(s=>({...s,...Object.fromEntries(keys.map(k=>[k,structuredClone(settingsDefaults[k])]))}));
    pending=[];
  }
  function reset(d:Def){resetRows([d])}
  const resettable=(rows:Def[])=>rows.filter(d=>isResettable(d)&&isChanged(d,$appSettings,settingsDefaults));
  // Syntax themes follow the light/dark mode the app is actually in.
  const visibleThemes = $derived(THEMES.filter((th) => th.mode === $shellState.theme));
  // Default preset: provider then model.
  const providers = [...new Set(presetsJson.map((p) => p.provider))];
  const modelsOf = (provider: string) => presetsJson.filter((p) => p.provider === provider);
  const currentPreset = $derived(presetsJson.find((p) => p.id === $appSettings.defaultPresetId) ?? presetsJson[0]);
  const currentProvider = $derived(currentPreset?.provider ?? providers[0]);
  const TEMPLATES = [
    { value: '', label: 'default' },
    { value: 'qa', label: 'Q&A' },
    { value: 'context-answer', label: 'Context-answer' },
    { value: 'instruct', label: 'Instruction' },
  ];
  function setTemplate(provider: string, v: string) {
    const next = { ...$appSettings.defaultTemplateByProvider };
    if (v) next[provider] = v as 'qa';
    else delete next[provider];
    set('defaultTemplateByProvider', next);
  }
  function setChunkSize(provider: string, v: string) {
    const next = { ...$appSettings.defaultChunkSizeByProvider };
    const n = Number(v);
    if(v.trim()&&(!Number.isInteger(n)||n<64||n>200000||n%64)){notify('convert','Use a multiple of 64 between 64 and 200000. Previous value kept.');return}
    message='';if(v.trim())next[provider]=n;
    else delete next[provider];
    set('defaultChunkSizeByProvider', next);
  }

  // ── Actions ──
  async function openExternal(url: string) {
    if (desktop) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
    } else window.open(url, '_blank', 'noopener,noreferrer');
  }
  async function checkForUpdates() {
    updateStatus = 'checking';
    try {
      const res = await fetch('https://convertflow.live/latest.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      latestVersion = ((await res.json()) as { version: string }).version;
      updateStatus = newer(latestVersion,APP_VERSION)?'available':'uptodate';
    } catch {
      updateStatus = 'error';
    }
  }
  function run(d: Def) {
    switch (d.action) {
      case 'exportWorkspace': storage='backup';return;
      case 'importWorkspace': storage='import';return;
      case 'clearHfToken': forgetKeys(); notify('privacy','Provider keys and Hugging Face token cleared.'); return;
      case 'clearAll': storage='clear'; return;
      case 'checkUpdates': return void checkForUpdates();
      case 'openSupport': return void openExternal('https://convertflow.live/support');
    }
  }
  const actionText = (d: Def) =>
    d.action === 'checkUpdates'
      ? updateStatus === 'checking' ? $tr('set.checking')
        : updateStatus === 'uptodate' ? '✓ ' + $tr('set.upToDate')
        : updateStatus === 'available' ? `↑ v${latestVersion} ${$tr('set.available')}`
        : updateStatus === 'error' ? '× ' + $tr('set.checkFailed')
        : $tr('set.checkNow')
      : label(d);
</script>

{#if open}
  <div
    bind:this={win}
    id="settings-window"
    class="sw"
    class:moving
    class:small
    class:maximised
    role="dialog"
    aria-modal="false"
    aria-label={$tr('set.settingsTitle')}
    tabindex="-1"
    style={small ? '' : `left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px`}
    onkeydown={onKey}
  >
    <header
      class="sw-title"
      tabindex="0"
      aria-label="{$tr('set.settingsTitle')} — arrow keys move this window; Alt and arrow keys resize it"
      onpointerdown={(e) => startDrag(e, 'move')}
      onpointermove={onDrag}
      onpointerup={endDrag}
      onpointercancel={endDrag}
      onkeydown={titleKey}
      ondblclick={(e) => !(e.target as Element).closest('button') && !small && toggleMaximise()}
    >
      <svg class="grip" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="3" cy="3" r="1" /><circle cx="9" cy="3" r="1" /><circle cx="3" cy="9" r="1" /><circle cx="9" cy="9" r="1" /><circle cx="3" cy="6" r="1" /><circle cx="9" cy="6" r="1" /></svg>
      <h2>{$tr('set.settingsTitle')}</h2>
      <span class="spacer"></span>
      {#if !small}
        <button class="icon" onclick={resetPosition} title="Reset position and size" aria-label="Reset position and size">↺</button>
        <button class="icon" onclick={toggleMaximise} title={maximised ? 'Restore' : 'Maximise'} aria-label={maximised ? 'Restore' : 'Maximise'}>{maximised ? '❐' : '□'}</button>
      {/if}
      <button class="icon" onclick={close} title="Close (Esc)" aria-label="Close settings">×</button>
    </header>

    <div class="sw-body" class:sheetOnly>
      {#if !sheetOnly}
      <aside class="sw-nav" aria-label={$tr('set.settingsSections')}>
        <div class="sw-search">
          <input bind:this={search} type="search" bind:value={query} oninput={e=>{
            const term=e.currentTarget.value.trim().toLowerCase();
            const exact=sections.find(s=>s.key===term||sectionLabel(s.key).toLowerCase()===term);
            if(exact)go(exact.key);
          }} placeholder={$tr('sw.search')} aria-label={$tr('sw.search')} autocomplete="off" />
          <label class="changed"><input type="checkbox" bind:checked={changedOnly}/> {$tr('sw.changed')}</label>
        </div>
        {#if small}
          <select class="jump" aria-label={$tr('set.settingsSections')} value={selected?.key} onchange={e=>go(e.currentTarget.value as SectionKey)}>
            {#each shown as s}<option value={s.key}>{sectionLabel(s.key)} {query?'('+s.rows.length+')':''}</option>{/each}
          </select>
        {:else}
        <nav>
          {#each shown as s (s.key)}
            {#if groups[s.key]&&!query&&!changedOnly}<span class="group-label">{$tr('sw.'+groups[s.key])}</span>{/if}
            <button class="nav-btn"  class:active={selected?.key===s.key} aria-current={selected?.key===s.key?'page':undefined} data-section={s.key} onclick={() => go(s.key)}>
              {sectionLabel(s.key)}{#if query}<span class="count">{s.rows.length}</span>{/if}
            </button>
          {/each}
        </nav>
        {/if}
      </aside>
      {/if}
      <div class="sw-content" bind:this={content}>
        {#if !shown.length}
          <p class="empty" role="status">{$tr('sw.empty')} {query}</p>
        {/if}
        {#each selected?[selected]:[] as s (s.key)}
          <section id="sw-{s.key}" aria-labelledby="sw-h-{s.key}">
            <div class="sec-head">
              <h3 id="sw-h-{s.key}">{sectionLabel(s.key)}</h3>
              {#if resettable(s.rows).length}
                <button class="link-btn" onclick={()=>pending=resettable(s.rows)}>{$tr('sw.reset')} ({resettable(s.rows).length})</button>
              {/if}
            </div>

            {#if scope[s.key]}<p class="note">{scope[s.key]}</p>{/if}
            {#if !sheetOnly && apps[s.key]}<button class="link-btn launch" onclick={()=>{close();setTab(apps[s.key]!)}}>{$tr('sw.open')} {sectionLabel(s.key)}</button>{/if}
            {#if s.key==='workspace'}<div class="row"><button class="action" onclick={()=>storage='usage'}>{$tr('sw.usage')}</button><button class="action" onclick={()=>storage='recovery'}>{$tr('sw.recover')}</button></div>{/if}
            {#if s.key==='connections'}<p class="note">OpenAI · {$appSettings.openaiApiKey?'Configured':'Empty'} · Anthropic · {$appSettings.anthropicApiKey?'Configured':'Empty'}</p>{/if}
            {#each s.rows as d (d.id)}
              {@const changed = isResettable(d) && isChanged(d, $appSettings, settingsDefaults)}
              {#if d.advancedOnly&&!$appSettings.advancedFeaturesEnabled}
                <div class="row"><span class="grow">{label(d)}</span><button class="action" onclick={()=>set('advancedFeaturesEnabled',true)}>{$tr('sw.enable')}</button></div>
              {:else if d.id==='pins'}
                <div class="row stack"><input class="field" type="search" aria-label={label(d)} placeholder={label(d)} bind:value={pinQuery}/>
                  {#each TOOL_META.filter(t=>pinQuery?t.name.toLowerCase().includes(pinQuery.toLowerCase()):pins.includes(t.id)).slice(0,pinQuery?10:1000) as tool}
                    <button class="action" aria-pressed={pins.includes(tool.id)} onclick={()=>rememberPins(tool.id)}>{pins.includes(tool.id)?'★':'☆'} {tool.name}</button>
                  {/each}
                </div>
              {:else if d.id==='shortcuts'}
                <p class="note">⌘ / Ctrl + , · Settings<br/>⌘ / Ctrl + K · Command palette<br/>⌘ / Ctrl + 1–5 · Switch tabs<br/>Esc · Clear search or close settings</p>
              {:else if d.id==='diagnostics'}
                <div class="row"><button class="action" onclick={diagnostics}>{label(d)}</button><small>Version and capability flags only</small></div>
              {:else if d.control === 'toggle' && d.key}
                <div class="row">
                  <label class="grow"><span>{label(d)}</span>{#if hint(d)}<small>{hint(d)}</small>{/if}
                    <input type="checkbox" role="switch" checked={value(d.key) as boolean} onchange={(e) => set(d.key!, e.currentTarget.checked as never)} />
                  </label>
                  {#if changed}<button class="reset" onclick={() => reset(d)} title="Reset to default" aria-label="Reset {label(d)} to default">↺</button>{/if}
                </div>

              {:else if d.control === 'segmented' && d.key}
                <div class="row">
                  <span class="grow">{label(d)}</span>
                  <div class="segmented" role="group" aria-label={label(d)}>
                    {#each d.options ?? [] as o (o.value)}
                      <button class:on={value(d.key) === o.value} aria-pressed={value(d.key) === o.value} onclick={() => set(d.key!, o.value as never)}>{optionLabel(o)}</button>
                    {/each}
                  </div>
                  {#if changed}<button class="reset" onclick={() => reset(d)} title="Reset to default" aria-label="Reset {label(d)} to default">↺</button>{/if}
                </div>

              {:else if d.control === 'select' && d.key}
                <div class="row">
                  <label class="grow"><span>{label(d)}</span>
                    {#if d.key === 'accent'}<i class="accent-dot" aria-hidden="true"></i>{/if}
                    <select value={String(value(d.key))} onchange={(e) => set(d.key!, e.currentTarget.value as never)}>
                      {#if d.key==='region'}
                        <option value="auto">Automatic</option>{#each COUNTRY_CHOICES as c}<option value={c.value}>{c.label}</option>{/each}
                      {:else if d.key === 'locale'}
                        {#each LOCALES as l (l.code)}<option value={l.code}>{l.label}</option>{/each}
                      {:else}
                        {#each d.options ?? [] as o (o.value)}<option value={o.value}>{optionLabel(o)}</option>{/each}
                      {/if}
                    </select>
                  </label>
                  {#if changed}<button class="reset" onclick={() => reset(d)} title="Reset to default" aria-label="Reset {label(d)} to default">↺</button>{/if}
                </div>

              {:else if d.control === 'number' && d.key}
                <div class="row">
                  <label class="grow"><span>{label(d)}</span>
                    <input type="number" class="num" min={d.min} max={d.max} step={d.step} value={value(d.key) as number}
                      onchange={(e)=>{const el=e.currentTarget;if(!el.value||!el.validity.valid){el.value=String(value(d.key!));notify(s.key,'Check the allowed range and step. Previous value kept.');return}message='';set(d.key!,el.valueAsNumber as never)}} />
                  </label>
                  {#if changed}<button class="reset" onclick={() => reset(d)} title="Reset to default" aria-label="Reset {label(d)} to default">↺</button>{/if}
                </div>
                {#if d.key === 'editorFontSize'}
                  <div class="preview" style="font-size:{$appSettings.editorFontSize}px" aria-hidden="true"><span class="p">{'{'}</span><span class="k">"role"</span><span class="p">:</span> <span class="s">"user"</span><span class="p">{'}'}</span></div>
                {/if}

              {:else if (d.control === 'text' || d.control === 'secret') && d.key}
                <div class="row stack">
                  <label><span>{label(d)}{#if hint(d)} <small class="inline">({hint(d)})</small>{/if}</span>
                    <input class="field" type={d.control === 'secret' ? 'password' : 'text'} value={value(d.key) as string} placeholder={d.placeholder} autocomplete="off" spellcheck="false"
                      oninput={(e) => set(d.key!, e.currentTarget.value as never)} />
                  </label>
                  {#if d.control==='secret'&&value(d.key)}<button class="link-btn" onclick={()=>set(d.key!,'')}>Forget key</button>{:else if changed}<button class="link-btn" onclick={() => reset(d)}>{$tr('sw.reset')}</button>{/if}
                </div>

              {:else if d.id === 'syntaxTheme'}
                <div class="themes" role="radiogroup" aria-label={label(d)}>
                  {#each visibleThemes as th (th.id)}
                    <button role="radio" aria-checked={$appSettings.syntaxTheme === th.id} class:on={$appSettings.syntaxTheme === th.id} onclick={() => setSyntaxTheme(th.id)}>
                      <span class="swatch" style="background:{th.swatch}"></span>{th.label}
                    </button>
                  {/each}
                </div>

              {:else if d.id === 'defaultPreset'}
                <div class="row stack">
                  <span>{label(d)}</span>
                  <div class="two">
                    <select aria-label={$tr('set.provider')} value={currentProvider} onchange={(e) => { const first = modelsOf(e.currentTarget.value)[0]; if (first) set('defaultPresetId', first.id); }}>
                      {#each providers as p (p)}<option value={p}>{p}</option>{/each}
                    </select>
                    <select aria-label={$tr('set.model')} value={$appSettings.defaultPresetId} onchange={(e) => set('defaultPresetId', e.currentTarget.value)}>
                      {#each modelsOf(currentProvider) as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
                    </select>
                  </div>
                  {#if d.control==='secret'&&value(d.key)}<button class="link-btn" onclick={()=>set(d.key!,'')}>Forget key</button>{:else if changed}<button class="link-btn" onclick={() => reset(d)}>{$tr('sw.reset')}</button>{/if}
                </div>

              {:else if d.id === 'providerDefaults'}
                {@const setCount = Object.keys($appSettings.defaultTemplateByProvider).length + Object.keys($appSettings.defaultChunkSizeByProvider).length}
                <details class="providers">
                  <summary><span>{label(d)}</span><small>{hint(d)}</small>{#if setCount}<em>{setCount} set</em>{/if}</summary>
                  <div class="ptable" role="table" aria-label={label(d)}>
                    <div class="phead" role="row"><span role="columnheader">Provider</span><span role="columnheader">Template</span><span role="columnheader">Chunk size</span></div>
                    {#each providers as p (p)}
                      <div class="prow" role="row">
                        <span role="cell">{p}</span>
                        <select aria-label="{p} template" value={$appSettings.defaultTemplateByProvider[p] ?? ''} onchange={(e) => setTemplate(p, e.currentTarget.value)}>
                          {#each TEMPLATES as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
                        </select>
                        <input class="num" type="number" min="64" max="200000" step="64" placeholder="default" aria-label="{p} chunk size" value={$appSettings.defaultChunkSizeByProvider[p] ?? ''}
                          onchange={(e)=>{setChunkSize(p,e.currentTarget.value);e.currentTarget.value=String($appSettings.defaultChunkSizeByProvider[p]??'')}} />
                      </div>
                    {/each}
                  </div>
                  {#if changed}<button class="link-btn" onclick={() => reset(d)}>Reset all provider defaults</button>{/if}
                </details>

              {:else if d.control === 'note'}
                <p class="note">{label(d)}</p>

              {:else if d.control === 'info'}
                <div class="row"><span class="grow">{label(d)}</span><code>v{APP_VERSION}</code></div>

              {:else if d.control === 'action'}
                <div class="row">
                  <button class="action" class:danger={d.danger} disabled={d.action === 'checkUpdates' && updateStatus === 'checking'} onclick={() => run(d)}>{actionText(d)}</button>
                  {#if d.action === 'checkUpdates' && updateStatus === 'available'}
                    <a class="ext" href="https://convertflow.live#download" target="_blank" rel="noopener noreferrer">{$tr('set.downloadUpdate')} v{latestVersion} →</a>
                  {/if}
                </div>

              {:else if d.control === 'link' && d.href}
                <div class="row"><a class="ext" href={d.href} target={d.href.startsWith('mailto:') ? undefined : '_blank'} rel="noopener noreferrer">{label(d)}{d.href.startsWith('mailto:') ? ' →' : ''}</a></div>
              {/if}
            {/each}


            {#if message && s.key === messageIn}<p class="note" role="status">{message}</p>{/if}
          </section>
        {/each}
      </div>
    </div>

    {#if $saveWarning}<p class="note" role="alert">{$saveWarning}</p>{/if}
    <footer class="sw-foot">
      {#if Object.keys(undo).length}<button class="link-btn" onclick={()=>{appSettings.update(s=>({...s,...undo}));undo={}}}>{$tr('sw.undo')}</button>{/if}
      {#if !sheetOnly}<button class="coffee"  onclick={() => openExternal('https://buymeacoffee.com/abhijathkat')} title={$tr('set.coffeeTitle')}>
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h8v4a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6Z" /><path d="M11 7h1.5a1.5 1.5 0 0 1 0 3H11" /><path d="M5 2v2M7 2v2M9 2v2" /></svg>
        <span>{$tr('set.coffee')}</span>
      </button>{/if}
    </footer>

    {#if !small && !maximised}
      <div class="sw-size" role="separator" aria-label="Resize settings window" onpointerdown={(e) => startDrag(e, 'size')} onpointermove={onDrag} onpointerup={endDrag} onpointercancel={endDrag}></div>
    {/if}
  </div>

  {#if storage}
    {#await import('./SettingsStorage.svelte') then panel}
      <panel.default mode={storage} close={()=>storage=undefined}/>
    {:catch}<p role="alert">Storage manager unavailable.</p>{/await}
  {/if}
  {#if pending.length}
    <dialog class="box" use:confirmReset oncancel={()=>pending=[]} aria-label={$tr('sw.reset')}>
      <h3>{$tr('sw.reset')}</h3><p>{pending.map(label).join(', ')}</p>
      <div class="acts"><button onclick={()=>pending=[]}>{$tr('set.cancel')}</button><button class="danger" onclick={()=>resetRows(pending)}>{$tr('sw.reset')}</button></div>
    </dialog>
  {/if}
{/if}

<style>
  .sw {
    position: fixed;
    z-index: 300;
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--surface);
    color: var(--ink);
    border: 1px solid var(--border);
    border-radius: var(--cf-radius-16, 14px);
    box-shadow: var(--cf-elevation-3, 0 18px 48px rgba(0, 0, 0, 0.35));
    overflow: hidden;
    animation: sw-in 0.14s ease-out;
  }
  .sw.moving { user-select: none; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45); }
  @keyframes sw-in { from { opacity: 0; transform: translateY(6px) scale(0.99); } }
  @media (prefers-reduced-motion: reduce) { .sw { animation: none; } }
  :global([data-a11y-motion='reduce']) .sw { animation: none; }

  .sw-title {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 8px 8px 12px;
    background: color-mix(in srgb, var(--bg) 60%, var(--surface));
    border-bottom: 1px solid var(--border);
    cursor: grab;
    touch-action: none;
  }
  .moving .sw-title { cursor: grabbing; }
  .sw-title:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .sw-title h2 { margin: 0; font-size: 0.929rem; font-weight: 600; }
  .grip { fill: var(--muted); flex: none; }
  .spacer { flex: 1; }
  .icon {
    width: 26px; height: 26px; display: grid; place-items: center; padding: 0;
    background: none; border: 0; border-radius: var(--r-m, 6px); color: var(--ink-dim); cursor: pointer; font-size: 1.071rem; line-height: 1;
  }
  .icon:hover { background: var(--cf-surface-high, var(--bg)); color: var(--ink); }

  .sw-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 160px minmax(0, 1fr); }
  .sw-nav { display: flex; flex-direction: column; min-height: 0; background: color-mix(in srgb, var(--bg) 70%, var(--surface)); border-right: 1px solid var(--border); }
  .sw-search { padding: 8px; }
  .sw-search input[type=search] {
    width: 100%; box-sizing: border-box; padding: 5px 8px; font: inherit; font-size: 0.857rem;
    background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px);
  }
  .sw-search input[type=search]:focus { outline: none; border-color: var(--accent); }
  nav { display: flex; flex-direction: column; overflow-y: auto; padding-bottom: 8px; }
  .nav-btn {
    display: flex; justify-content: space-between; align-items: center; gap: 6px;
    background: none; border: 0; border-left: 2px solid transparent; text-align: left;
    padding: 6px 12px; font: inherit; font-size: 0.857rem; color: var(--ink-dim); cursor: pointer; text-transform: capitalize;
  }
  .nav-btn:hover { color: var(--ink); background: color-mix(in srgb, var(--accent) 6%, transparent); }
  .nav-btn.active { color: var(--accent); border-left-color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .count { font-size: 0.714rem; color: var(--muted); }

  .sw-content { overflow-y: auto; padding: 4px 0 12px; overflow-wrap: anywhere; scroll-padding-top: 8px; }
  section { padding: 6px 0 10px; border-bottom: 1px solid var(--border); }
  section:last-of-type { border-bottom: 0; }
  .sec-head { display: flex; align-items: baseline; justify-content: space-between; padding: 4px 14px; }
  h3 { margin: 0; font-size: 0.714rem; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
  .row { display: flex; align-items: center; gap: 8px; padding: 5px 14px; font-size: 0.857rem; }
  .row.stack { flex-direction: column; align-items: stretch; gap: 4px; }
  .row .grow, .row label.grow { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 10px; min-width: 0; }
  .row label.grow { flex-wrap: wrap; }
  .row label.grow > small { flex-basis: 100%; order: 3; }
  small { color: var(--ink-dim); font-size: 0.786rem; line-height: 1.4; }
  small.inline { color: var(--muted); font-size: 0.714rem; }
  .note { margin: 2px 14px 6px; font-size: 0.786rem; color: var(--ink-dim); line-height: 1.45; }
  .empty { margin: 24px 14px; color: var(--ink-dim); font-size: 0.857rem; }
  select, .num, .field {
    background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px); font: inherit; font-size: 0.857rem; padding: 3px 6px; min-width: 0;
  }
  .accent-dot { width: 14px; height: 14px; flex: none; background: var(--accent-dark); border: 1px solid var(--accent); border-radius: 50%; margin-inline-start: auto; }
  select { max-width: 190px; }
  .num { width: 84px; text-align: right; }
  .field { width: 100%; box-sizing: border-box; padding: 5px 8px; font-family: var(--font-mono, ui-monospace, monospace); font-size: 0.786rem; }
  .field:focus, select:focus-visible, .num:focus { outline: none; border-color: var(--accent); }
  input[type='checkbox'] { accent-color: var(--accent); width: 15px; height: 15px; flex: none; }
  .two { display: flex; gap: 6px; }
  .two select { flex: 1; max-width: none; }
  .providers { margin: 2px 14px 6px; border: 1px solid var(--border); border-radius: var(--r-m, 8px); background: var(--bg); }
  .providers summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; padding: 7px 10px; cursor: pointer; font-size: 0.857rem; }
  .providers summary small { flex-basis: 100%; }
  .providers summary em { margin-left: auto; font-style: normal; font-size: 0.714rem; color: var(--accent); }
  .ptable { display: grid; gap: 2px; padding: 0 10px 8px; }
  .phead, .prow { display: grid; grid-template-columns: minmax(70px, 1fr) 110px 90px; gap: 8px; align-items: center; font-size: 0.857rem; }
  .phead { font-size: 0.714rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; padding-bottom: 2px; }
  .prow select, .prow .num { width: 100%; max-width: none; box-sizing: border-box; }
  .providers .link-btn { margin: 0 10px 8px; }
  .preview { margin: 0 14px 6px; padding: 4px 8px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-m, 6px); font-family: var(--font-mono, ui-monospace, monospace); white-space: nowrap; overflow-x: auto; }
  .preview .p { color: var(--ink-dim); } .preview .k { color: var(--accent); } .preview .s { color: var(--ok); }

  .segmented { display: inline-flex; border: 1px solid var(--border); border-radius: var(--r-m, 6px); overflow: hidden; }
  .segmented button { background: none; border: 0; border-right: 1px solid var(--border); padding: 4px 10px; font: inherit; font-size: 0.786rem; color: var(--ink-dim); cursor: pointer; text-transform: lowercase; }
  .segmented button:last-child { border-right: 0; }
  .segmented button.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); font-weight: 600; }
  .themes { display: flex; flex-direction: column; max-height: 280px; overflow-y: auto; padding: 0 6px; }
  .themes button { display: flex; align-items: center; gap: 8px; background: none; border: 0; border-radius: var(--r-m, 6px); padding: 5px 8px; font: inherit; font-size: 0.857rem; color: var(--ink-dim); cursor: pointer; text-align: left; }
  .themes button:hover { background: var(--bg); color: var(--ink); }
  .themes button.on { color: var(--ink); font-weight: 600; background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .swatch { width: 10px; height: 10px; border-radius: 50%; flex: none; }

  .reset, .link-btn { background: none; border: 0; padding: 2px 4px; font: inherit; font-size: 0.786rem; color: var(--accent); cursor: pointer; border-radius: var(--r-s, 4px); }
  .reset { font-size: 0.929rem; line-height: 1; }
  .reset:hover, .link-btn:hover { background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .action { background: none; border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 5px 10px; font: inherit; font-size: 0.857rem; color: var(--ink); cursor: pointer; }
  .action:hover { border-color: var(--ink-dim); background: var(--bg); }
  .action.danger { color: var(--err); border-color: color-mix(in srgb, var(--err) 50%, var(--border)); }
  .action.danger:hover { background: color-mix(in srgb, var(--err) 12%, transparent); }
  .action:disabled { opacity: 0.5; cursor: wait; }
  .ext { font-size: 0.857rem; color: var(--ink-dim); text-decoration: none; }
  .ext:hover { color: var(--accent); text-decoration: underline; }
  code { font-family: var(--font-mono, ui-monospace, monospace); font-size: 0.786rem; color: var(--ink-dim); }

  .sw-foot:empty{display:none}
  /* Pinned under every section: the coffee button is always visible at the bottom of the window. */
  .sw-foot { flex-shrink: 0; display: flex; flex-direction: column; align-items: stretch; gap: 6px; padding: 8px 12px; border-top: 1px solid var(--border); }
  .sw-foot .link-btn { align-self: flex-start; }
  .coffee { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 100%; background: var(--accent); border: 1px solid var(--accent); color: var(--accent-ink); border-radius: var(--r-m, 6px); padding: 6px 12px; font: inherit; font-size: 0.857rem; font-weight: 600; cursor: pointer; }
  .coffee:hover { opacity: 0.88; }
  .sw-size { position: absolute; right: 0; bottom: 0; width: 18px; height: 18px; cursor: nwse-resize; touch-action: none;
    background: linear-gradient(135deg, transparent 50%, var(--muted) 50%, var(--muted) 56%, transparent 56%, transparent 70%, var(--muted) 70%, var(--muted) 76%, transparent 76%); opacity: 0.7; }
  .sw-size:hover { opacity: 1; }
  :global(html[dir='rtl']) .sw-size { right: auto; left: 0; cursor: nesw-resize; transform: scaleX(-1); }

  .sw.small { inset: auto 0 0 0; width: 100%; height: 82vh; border-radius: 14px 14px 0 0; border-bottom: 0; animation: none; }
  .sw.small .sw-body { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
  .sw.small .sw-nav { border-right: 0; border-bottom: 1px solid var(--border); }
  .sw.small nav { flex-direction: row; overflow-x: auto; overflow-y: hidden; padding: 0 4px 4px; }
  .sw.small .nav-btn { border-left: 0; border-bottom: 2px solid transparent; white-space: nowrap; }
  .sw.small .nav-btn.active { border-bottom-color: var(--accent); }
  .sw.small .sw-title { cursor: default; }

  .overlay { position: fixed; inset: 0; z-index: 500; background: rgba(0, 0, 0, 0.6); display: flex; align-items: center; justify-content: center; }
  .box { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 20px 24px; max-width: 400px; width: calc(100vw - 32px); }
  .title { margin: 0 0 8px; font-size: 1.0rem; font-weight: 700; }
  .sub { margin: 0 0 16px; font-size: 0.857rem; color: var(--ink-dim); line-height: 1.5; }
  .acts { display: flex; gap: 8px; justify-content: flex-end; }
  .acts button { background: none; border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 5px 12px; font: inherit; font-size: 0.857rem; color: var(--ink-dim); cursor: pointer; }
  .acts button:hover { color: var(--ink); border-color: var(--ink-dim); }
  .acts .danger { color: var(--err); border-color: var(--err); }
  .acts .danger:hover { background: color-mix(in srgb, var(--err) 14%, transparent); }

  .sw-body,.sw-content,.sw-nav,nav,.sw-search,.row,.grow,.stack,.sw-title,.row label,.row input,.row select{min-width:0;box-sizing:border-box}
  .sw .jump{margin:0 8px 8px;width:calc(100% - 16px);font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--border);padding:7px;border-radius: var(--r-s, 5px)}
  .sw .changed input{width:auto;accent-color:var(--accent)}
  .sw-content{scroll-behavior:auto}
  .sw .nav-btn{flex-shrink:0;text-align:start}
  .sw.small .sw-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
  .sw.small nav{max-width:100%;flex-direction:row}
  .sw.small .nav-btn{width:auto;flex:0 0 auto}
  .sw.small .sw-nav {display:grid;grid-template-columns:minmax(0,1fr)}
  .sw.small .row,.sw.small .row label{flex-wrap:wrap;gap:8px}
  .sw.small .row select,.sw.small .row input,.sw.small .field{max-width:100%}
  .sw.small .prow{display:grid;grid-template-columns:minmax(0,1fr) 90px}
  .sw.small .prow span{grid-column:1/-1}
  .sw.small .phead{display:none}
  .sw.small .segmented {flex-wrap:wrap}
  .sw.small .sw-content{white-space:normal}
  .sw.small .row.stack{flex-wrap:nowrap}
  .sw.small .stack > *{width:100%;min-width:0;box-sizing:border-box}
  .sw.small .two{display:grid;grid-template-columns:minmax(0,1fr)}
  .sw.small .two select{width:100%}
  .sw.small .sec-head{flex-wrap:wrap}
  .group-label{padding:12px 10px 4px;font-size:.75rem;letter-spacing:.06em;color:var(--muted);text-transform:uppercase}
  .sw.small .group-label{display:none}
  .changed{display:flex;align-items:center;gap:6px;font-size:.84rem;margin-top:6px}
  .launch{margin-inline:14px}
  dialog.box{color:var(--ink);max-height:85dvh;overflow:auto}
  dialog::backdrop{background:#0009}
  .sw :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
  .row:has(.action){flex-wrap:wrap}
  .sw button.action{white-space:normal;text-align:start}
  .sw .sw-body.sheetOnly, .sw.small .sw-body.sheetOnly { grid-template-columns: 1fr; grid-template-rows: 1fr; }
</style>
