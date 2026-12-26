<script lang="ts">
  import ChoiceMenu from './ChoiceMenu.svelte';
  // The app's settings as a floating window: draggable, resizable, searchable, and left open while you work.
  // Every row comes from settings-registry.ts, so the window always shows every setting.
  import { onMount, tick, untrack } from 'svelte';
  import { t as tr, LOCALES, locale } from '../lib/i18n';
  import { appSettings, settingsDefaults, setSyntaxTheme, updateAppSetting, saveWarning, refreshOwned, forgetKeys, type AppSettings } from '../stores/appSettings';
  import { shellState } from '../stores/shellState';
  import { THEMES } from '../lib/monaco-theme';
  import { DEFS, SETTINGS_PAGES, defsFor, isChanged, isResettable, isVisible, keysOf, type Def, type SectionKey } from '../lib/settings-registry';
  import { defaultRect, isSmallScreen, maximisedRect, moveBy, parseRect, resizeBy, type Rect } from '../lib/floating-window';
  import presetsJson from '../data/presets.json';

  let { open = $bindable(false), desktop = false, sheetOnly = false }: { open: boolean; desktop?: boolean; sheetOnly?: boolean } = $props();

  import {version as APP_VERSION} from '../../package.json';
  import {newer} from '../lib/settings-extra';
  import {COUNTRY_CHOICES} from '../lib/toolkit/countries';
  import {TOOL_META} from '../lib/toolkit/meta';
  import {setTab,type Tab} from '../stores/shellState';
  let pins=$state<string[]>([]),pinQuery=$state('');
  let undo=$state<Partial<AppSettings>>({});
  const apps:Partial<Record<SectionKey,Tab>>={word:'word',sheet:'sheet',notepad:'notepad',accounts:'accounts',photo:'photo',editor:'editor',tools:'tools',chunk:'chunk',convert:'convert'};
  import RibbonIcon from './ribbon/RibbonIcon.svelte';
  import { Palette, Languages, Accessibility, FileCode, Code, ArrowLeftRight, Layers,
    SlidersHorizontal, FileText, Table, Image, Notebook, Calculator, Wrench, Plug, HardDrive,
    ShieldCheck, Monitor, Info, Heart, Settings, Sun, Moon, Maximize2, Minimize2, X } from 'lucide';
  const sectionIcons = {
    appearance:Palette, language:Languages, accessibility:Accessibility, editor:FileCode,
    syntax:Code, convert:ArrowLeftRight, chunk:Layers, advanced:SlidersHorizontal,
    word:FileText, sheet:Table, photo:Image, notepad:Notebook, accounts:Calculator, tools:Wrench,
    connections:Plug, workspace:HardDrive, privacy:ShieldCheck, desktop:Monitor, about:Info, support:Heart,
  };
  const groups:Partial<Record<SectionKey,string>>={appearance:'general',editor:'data',word:'apps',connections:'system',about:'help'};
  function scope(section:SectionKey) {
    return word('scope.'+section,'');
  }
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
  let active = $state<SectionKey>('appearance');
  let rect = $state<Rect>({ x: 0, y: 0, w: 884, h: 732 });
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
  const hint = (d: Def) => word(d.hintI18n ?? 'hint.' + d.id, d.hint ?? '');
  const optionLabel = (o: { label: string; i18n?: string }) => word(o.i18n ?? 'ui.' + o.label, o.label);
  const regions = $derived(new Intl.DisplayNames([$locale], {type:'region'}));
  const seconds = $derived(new Intl.NumberFormat($locale, {style:'unit',unit:'second',unitDisplay:'long'}));
  function startupLabel(value: unknown, fallback: string) {
    if (value === 'last' || value === 'home') return word('ui.'+fallback, fallback);
    return word('tab.' + (value === 'convert' ? 'data' : value), fallback);
  }
  const sectionLabel = (k: SectionKey) => {
    const name = word('settings.' + k, k);
    return name.charAt(0).toLocaleUpperCase() + name.slice(1);
  };

  const sections = $derived(SETTINGS_PAGES.filter((s) => sheetOnly ? s.key === 'sheet' : !s.desktopOnly || desktop));
  /** Group settings that apply to the current app. */
  const shown = $derived(
    sections
      .map((s) => ({ key: s.key, title: s.sections.map(sectionLabel).join(' & '),
        rows: s.sections.flatMap(key => defsFor(key)).filter(d => isVisible(d,$appSettings,desktop)) }))
      .filter((s) => s.rows.length),
  );

  // ── Position and size ──
  function place() {
    small = isSmallScreen(viewport());
    let saved;try{saved=parseRect(localStorage.getItem(STORE),viewport())}catch{}
    rect = saved ? resizeBy(saved, 0, 0, viewport()) : defaultRect(viewport());
  }
  function remember() {
    if (small || maximised) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(rect));
    } catch {
      /* private mode: the window simply opens in the default place next time */
    }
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
    if (!small) rect = maximised ? maximisedRect(viewport()) : resizeBy(rect, 0, 0, viewport());
  }

  // ── Opening, closing, focus ──
  function close() {
    open = false;
    storage=undefined;pending=[];undo={};
    (document.querySelector(sheetOnly ? '#sheet-settings' : '.settings-btn') as HTMLElement | null)?.focus();
  }
  $effect(() => {
    if (!open) return;
    untrack(()=>{
      place();refreshOwned();
      try{pins=JSON.parse(localStorage.getItem('dataprep:toolkit-pins')||'[]')}catch{pins=[]}
    });
    tick().then(() => sheetOnly ? content?.querySelector<HTMLElement>('input, .cf-choice')?.focus() : content?.closest('.sw')?.querySelector<HTMLElement>('.nav-btn.active, .jump button')?.focus());
  });
  function choices(d:Def) {
    if (d.key === 'region') return [{value:'auto',label:$tr('ui.Automatic')},
      ...COUNTRY_CHOICES.map(c=>({value:c.value,label:regions.of(c.value) ?? c.label}))];
    if (d.key === 'locale') return LOCALES.map(l=>({value:l.code,label:l.label}));
    return (d.options ?? []).map(o=>({
      value:String(o.value), swatch:d.key === 'accent' ? String(o.value) : undefined,
      label:d.key === 'startup' ? startupLabel(o.value,o.label) :
        d.key === 'writerDelay' ? seconds.format(parseFloat(o.label)) : optionLabel(o)
    }));
  }
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || storage||pending.length) return;
    e.stopPropagation();
    close();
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
  const resettable=(rows:Def[])=>rows.filter(d=>isResettable(d)&&isChanged(d,$appSettings,settingsDefaults));
  // Syntax themes follow the light/dark mode the app is actually in.
  const visibleThemes = $derived(THEMES.filter((th) => th.mode === $shellState.theme));
  // Default preset: provider then model.
  const providers = [...new Set(presetsJson.map((p) => p.provider))];
  const modelsOf = (provider: string) => presetsJson.filter((p) => p.provider === provider);
  const currentPreset = $derived(presetsJson.find((p) => p.id === $appSettings.defaultPresetId) ?? presetsJson[0]);
  const currentProvider = $derived(currentPreset?.provider ?? providers[0]);
  const TEMPLATES = $derived([
    { value: '', label: $tr('ui.Default') },
    { value: 'qa', label: $tr('sw.qa') },
    { value: 'context-answer', label: $tr('sw.context') },
    { value: 'instruct', label: $tr('sw.instruct') },
  ]);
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
      <span class="gear"><RibbonIcon node={Settings} size={21}/></span>
      <h2>{$tr('set.settingsTitle')}</h2>
      <span class="spacer"></span>
      {#if !small}
        <button class="icon" onclick={toggleMaximise} title={$tr(maximised ? 'ui.Restore' : 'ui.Maximise')} aria-label={$tr(maximised ? 'ui.Restore' : 'ui.Maximise')}><RibbonIcon node={maximised ? Minimize2 : Maximize2}/></button>
      {/if}
      <button class="icon" onclick={close} title="{$tr('ui.Close settings')} (Esc)"  aria-label={$tr('ui.Close settings')}><RibbonIcon node={X} size={21}/></button>
    </header>

    <div class="sw-body" class:sheetOnly>
      {#if !sheetOnly}
      <aside class="sw-nav" aria-label={$tr('set.settingsSections')}>
        {#if small}
          <div class="jump">
            <ChoiceMenu label={$tr('set.settingsSections')} value={selected?.key ?? ''}
              items={shown.map(s=>({value:s.key,label:s.title}))}
              onchange={key=>go(key as SectionKey)} />
          </div>
        {:else}
        <nav>
          {#each shown as s (s.key)}
            {#if groups[s.key]}<span class="group-label">{$tr('sw.'+groups[s.key])}</span>{/if}
            <button class="nav-btn"  class:active={selected?.key===s.key} aria-current={selected?.key===s.key?'page':undefined} data-section={s.key} onclick={() => go(s.key)}>
              <RibbonIcon node={sectionIcons[s.key]} size={18}/><span>{s.title}</span>
            </button>
          {/each}
        </nav>
        {/if}
      </aside>
      {/if}
      <div class="sw-content" bind:this={content}>
        {#if !shown.length}
          <p class="empty" role="status">{$tr('sw.empty')}</p>
        {/if}
        {#each selected?[selected]:[] as s (s.key)}
          <section id="sw-{s.key}" aria-labelledby="sw-h-{s.key}">
            <div class="sec-head">
              <h3 id="sw-h-{s.key}">{sectionLabel(s.key)}</h3>
              <button class="link-btn" disabled={!resettable(s.rows).length} onclick={()=>pending=resettable(s.rows)}>{$tr('sw.reset')}</button>
            </div>

            {#if scope(s.key)}<p class="note">{scope(s.key)}</p>{/if}
            {#if !sheetOnly && apps[s.key]}<button class="link-btn launch" onclick={()=>{close();setTab(apps[s.key]!)}}>{$tr('sw.open')} {sectionLabel(s.key)}</button>{/if}
            {#if s.key==='workspace'}<div class="row"><button class="action" onclick={()=>storage='usage'}>{$tr('sw.usage')}</button><button class="action" onclick={()=>storage='recovery'}>{$tr('sw.recover')}</button></div>{/if}
            {#if s.key==='connections'}<p class="note">OpenAI · {$appSettings.openaiApiKey?$tr('sw.configured'):$tr('sw.emptyKey')} · Anthropic · {$appSettings.anthropicApiKey?$tr('sw.configured'):$tr('sw.emptyKey')}</p>{/if}
            {#each s.rows as d, index (d.id)}
              {#if d.section !== s.key && s.rows[index-1]?.section !== d.section}
                <h4 class="subheading">{sectionLabel(d.section)}</h4>
                {#if scope(d.section)}<p class="note">{scope(d.section)}</p>{/if}
              {/if}
              {#if d.advancedOnly&&!$appSettings.advancedFeaturesEnabled}
                <div class="row"><span class="grow">{label(d)}</span><button class="action" onclick={()=>set('advancedFeaturesEnabled',true)}>{$tr('sw.enable')}</button></div>
              {:else if d.id==='pins'}
                <div class="row stack"><input class="field" type="search" aria-label={label(d)} placeholder={label(d)} bind:value={pinQuery}/>
                  {#each TOOL_META.filter(t=>pinQuery?t.name.toLowerCase().includes(pinQuery.toLowerCase()):pins.includes(t.id)).slice(0,pinQuery?10:1000) as tool}
                    <button class="action" aria-pressed={pins.includes(tool.id)} onclick={()=>rememberPins(tool.id)}>{pins.includes(tool.id)?'★':'☆'} {tool.name}</button>
                  {/each}
                </div>
              {:else if d.id==='shortcuts'}
                <p class="note">⌘ / Ctrl + , · {$tr('set.settingsTitle')}<br/>⌘ / Ctrl + K · {$tr('sw.command')}<br/>⌘ / Ctrl + 1–5 · {$tr('sw.tabs')}<br/>Esc · {$tr('sw.escape')}</p>
              {:else if d.id==='diagnostics'}
                <div class="row"><button class="action" onclick={diagnostics}>{label(d)}</button><small>{$tr('sw.flags')}</small></div>
              {:else if d.control === 'toggle' && d.key}
                <div class="row">
                  <label class="grow"><span>{label(d)}</span>{#if hint(d)}<small>{hint(d)}</small>{/if}
                    <input type="checkbox" role="switch" disabled={d.key === 'supportPanelCompact' && !$appSettings.showSupportPanel} checked={value(d.key) as boolean} onchange={(e) => set(d.key!, e.currentTarget.checked as never)} />
                  </label>
                </div>

              {:else if d.control === 'segmented' && d.key}
                <div class="row">
                  <div class="choice-row">
                    <span>{label(d)}</span>
                    <div class="segmented" role="group" aria-label={label(d)}>
                      {#each d.options ?? [] as o (o.value)}
                        <button type="button" aria-pressed={value(d.key) === o.value} onclick={() => set(d.key!, o.value as never)}>
                          <RibbonIcon node={o.value === 'auto' ? Monitor : o.value === 'light' ? Sun : Moon} size={18}/>
                          {optionLabel(o)}
                        </button>
                      {/each}
                    </div>
                  </div>
                </div>

              {:else if d.control === 'select' && d.key}
                <div class="row">
                  <div class="choice-row">
                    <span>{label(d)}</span>
                    <ChoiceMenu label={label(d)} value={String(value(d.key))} items={choices(d)}
                      onchange={next=>set(d.key!,next as never)} />
                    {#if hint(d)}<small>{hint(d)}</small>{/if}
                  </div>
                </div>

              {:else if d.control === 'number' && d.key}
                <div class="row">
                  <label class="grow"><span>{label(d)}</span>
                    <input type="number" class="num" min={d.min} max={d.max} step={d.step} value={value(d.key) as number}
                      onchange={(e)=>{const el=e.currentTarget;if(!el.value||!el.validity.valid){el.value=String(value(d.key!));notify(s.key,'Check the allowed range and step. Previous value kept.');return}message='';set(d.key!,el.valueAsNumber as never)}} />
                  </label>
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
                  {#if d.control==='secret'&&value(d.key)}<button class="link-btn" onclick={()=>set(d.key!,'')}>{$tr('sw.forget')}</button>{/if}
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
                    <ChoiceMenu label={$tr('set.provider')} value={currentProvider}
                      items={providers.map(p=>({value:p,label:p}))}
                      onchange={next=>{const first=modelsOf(next)[0];if(first)set('defaultPresetId',first.id)}} />
                    <ChoiceMenu label={$tr('set.model')} value={$appSettings.defaultPresetId}
                      items={modelsOf(currentProvider).map(p=>({value:p.id,label:p.name}))}
                      onchange={next=>set('defaultPresetId',next)} />
                  </div>
                  {#if d.control==='secret'&&value(d.key)}<button class="link-btn" onclick={()=>set(d.key!,'')}>{$tr('sw.forget')}</button>{/if}
                </div>

              {:else if d.id === 'providerDefaults'}
                {@const setCount = Object.keys($appSettings.defaultTemplateByProvider).length + Object.keys($appSettings.defaultChunkSizeByProvider).length}
                <details class="providers">
                  <summary><span>{label(d)}</span><small>{hint(d)}</small>{#if setCount}<em>{setCount}</em>{/if}</summary>
                  <div class="ptable" role="table" aria-label={label(d)}>
                    <div class="phead" role="row"><span role="columnheader">{$tr('set.provider')}</span><span role="columnheader">{$tr('prep.template')}</span><span role="columnheader">{$tr('prep.chunkSize')}</span></div>
                    {#each providers as p (p)}
                      <div class="prow" role="row">
                        <span role="cell">{p}</span>
                        <ChoiceMenu label={p+' '+$tr('prep.template')} value={$appSettings.defaultTemplateByProvider[p] ?? ''}
                          items={TEMPLATES} onchange={next=>setTemplate(p,next)} />
                        <input class="num" type="number" min="64" max="200000" step="64" placeholder={$tr('ui.Default')} aria-label="{p} {$tr('prep.chunkSize')}"  value={$appSettings.defaultChunkSizeByProvider[p] ?? ''}
                          onchange={(e)=>{setChunkSize(p,e.currentTarget.value);e.currentTarget.value=String($appSettings.defaultChunkSizeByProvider[p]??'')}} />
                      </div>
                    {/each}
                  </div>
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
      <div class="sw-size" role="separator" aria-label={$tr('ui.Resize settings window')} onpointerdown={(e) => startDrag(e, 'size')} onpointermove={onDrag} onpointerup={endDrag} onpointercancel={endDrag}></div>
    {/if}
  </div>

  {#if storage}
    {#await import('./SettingsStorage.svelte') then panel}
      <panel.default mode={storage} close={()=>storage=undefined}/>
    {:catch}<p role="alert">Storage manager unavailable.</p>{/await}
  {/if}
  {#if pending.length}
    <dialog class="box" use:confirmReset oncancel={()=>pending=[]} aria-label={$tr('sw.reset')}>
      <h3>{$tr('sw.resetQuestion')}</h3><p>{pending.map(label).join(', ')}</p>
      <div class="acts"><button onclick={()=>pending=[]}>{$tr('set.cancel')}</button><button class="danger" onclick={()=>resetRows(pending)}>{$tr('sw.reset')}</button></div>
    </dialog>
  {/if}
{/if}

<style>
  .sw {
    position: fixed;
    z-index: 300;
    font:400 1rem/1.5 var(--font-family-mono);
    box-sizing:border-box;
    container-type:inline-size;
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
    padding: 8px 12px 8px 20px;
    background: color-mix(in srgb, var(--bg) 60%, var(--surface));
    border-bottom: 1px solid var(--border);
    cursor: grab;
    touch-action: none;
  }
  .moving .sw-title { cursor: grabbing; }
  .sw-title:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .sw-title h2 { margin: 0; font-size: 1.28rem; font-weight: 600; }
  .gear { display:flex; color:var(--accent); }
  .spacer { flex: 1; }
  .icon {
    width: 40px; height: 40px; display: grid; place-items: center; padding: 0;
    background: none; border: 0; border-radius: var(--r-m, 6px); color: var(--ink-dim); cursor: pointer; font-size: 1.071rem; line-height: 1;
  }
  .icon:hover { background: var(--cf-surface-high, var(--bg)); color: var(--ink); }

  .sw-body { flex: 1; min-height: 0; grid-template-rows:minmax(0,1fr); display: grid; grid-template-columns: clamp(194px, 28%, 252px) minmax(0, 1fr); }
  .sw-nav { display: flex; flex-direction: column; min-height: 0; background: color-mix(in srgb, var(--bg) 70%, var(--surface)); border-right: 1px solid var(--border); }
  nav { display: flex; flex-direction: column; overflow-y: auto; padding: 0 9px 14px; }
  .nav-btn {
    display: flex; align-items: center; gap: 11px; min-height:43px; border-radius: var(--r-m, 6px); overflow-wrap:anywhere;
    background: none; border: 0; text-align: left;
    padding: 9px 10px; font: inherit; color: var(--ink-dim); cursor: pointer;
  }
  .nav-btn:hover { color: var(--ink); background: color-mix(in srgb, var(--accent) 6%, transparent); }
  .nav-btn :global(svg) { transition: color .12s; } .nav-btn:hover :global(svg), .nav-btn:focus-visible :global(svg), .nav-btn.active :global(svg) { color: var(--accent); }
  .nav-btn.active { color: var(--accent); background: color-mix(in srgb, var(--accent) 10%, transparent); }

  .sw-content { overflow-y: auto; padding: 4px 0 12px; overflow-wrap: anywhere; scroll-padding-top: 8px; }
  section { padding: 6px 0 10px; border-bottom: 1px solid var(--border); }
  section:last-of-type { border-bottom: 0; }
  .subheading {margin:14px 0 0; padding:16px 22px 12px; border-top:1px solid var(--border); font-size:1.18rem; font-weight:600;}
  .sec-head { display: flex; align-items: center; flex-wrap:wrap; gap:8px; justify-content: space-between; padding: 14px 22px 16px; }
  h3 { margin:0; font-size:1.4rem; font-weight:600; color:var(--ink); }
  .row { display: flex; align-items: center; gap: 10px; padding: 12px 22px; min-height:64px; font-size:1.07rem; border-top:1px solid var(--border); }
  .row.stack { flex-direction: column; align-items: stretch; gap: 4px; }
  .row .grow, .row label.grow { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 10px; min-width: 0; }
  .row label.grow { flex-wrap: wrap; }
  .row label.grow > small { flex-basis: 100%; order: 3; }
  small { color: var(--ink-dim); font-size: 0.93rem; line-height: 1.4; }
  small.inline { color: var(--muted); font-size: 0.86rem; }
  .note { margin: 2px 14px 6px; font-size: 0.93rem; color: var(--ink-dim); line-height: 1.45; }
  .empty { margin: 24px 14px; color: var(--ink-dim); font-size: 1rem; }
  .num, .field {
    background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px); font: inherit; font-size: 1rem; padding: 8px 10px; min-height:42px; min-width:0; box-sizing:border-box;
  }
  .segmented {
    display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:3px; padding:3px;
    border:1px solid var(--border); border-radius: var(--r-m, 8px); background:var(--bg); box-sizing:border-box;
  }
  .segmented button {
    display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5px;
    background:transparent; border:1px solid transparent; border-radius: var(--r-s, 5px); padding:7px 2px;
    min-width:0; min-height:54px; color:var(--ink-dim); font:inherit; font-size:.94rem;
    line-height:1.2; cursor:pointer; overflow-wrap:anywhere;
  }
  .segmented button:hover { background:color-mix(in srgb,var(--accent) 8%,transparent); color:var(--ink); }
  .segmented button[aria-pressed=true] {
    background:color-mix(in srgb,var(--accent) 14%,var(--surface)); color:var(--accent);
    border-color:color-mix(in srgb,var(--accent) 45%,transparent); font-weight:600;
  }
  .choice-row { display:flex; flex:1; flex-wrap:wrap; min-width:0; align-items:center; gap:10px; }
  .choice-row > span { flex:1; min-width:8rem; }
  .choice-row > small { flex-basis:100%; }
  .choice-row :global(.cf-choice), .choice-row .segmented { width:min(100%,16rem); }
  .row label:has(input[role=switch]:disabled) { opacity:.6; cursor:default; }
  .num { width: 104px; text-align: right; }
  .field { width: 100%; box-sizing: border-box; padding: 5px 8px; font-family: var(--font-mono, ui-monospace, monospace); font-size: 0.93rem; }
  .field:focus, .num:focus { outline: none; border-color: var(--accent); }
  input[type='checkbox'] { accent-color: var(--accent); width: 18px; height: 18px; flex: none; }
  .two { display: flex; gap: 6px; }
  .two :global(.cf-choice) { flex: 1; max-width: none; }
  .providers { margin: 2px 14px 6px; border: 1px solid var(--border); border-radius: var(--r-m, 8px); background: var(--bg); }
  .providers summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; padding: 7px 10px; cursor: pointer; font-size: 1rem; }
  .providers summary small { flex-basis: 100%; }
  .providers summary em { margin-left: auto; font-style: normal; font-size: 0.86rem; color: var(--accent); }
  .ptable { display: grid; gap: 2px; padding: 0 10px 8px; }
  .phead, .prow { display: grid; grid-template-columns: minmax(70px, 1fr) 110px 90px; gap: 8px; align-items: center; font-size: 1rem; }
  .phead { font-size: 0.86rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; padding-bottom: 2px; }
  .prow .num { width: 100%; max-width: none; box-sizing: border-box; }
  .providers .link-btn { margin: 0 10px 8px; }
  .preview { margin: 0 14px 6px; padding: 4px 8px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-m, 6px); font-family: var(--font-mono, ui-monospace, monospace); white-space: nowrap; overflow-x: auto; }
  .preview .p { color: var(--ink-dim); } .preview .k { color: var(--accent); } .preview .s { color: var(--ok); }

  .themes { display: flex; flex-direction: column; max-height: 280px; overflow-y: auto; padding: 0 6px; }
  .themes button { display: flex; align-items: center; gap: 8px; background: none; border: 0; border-radius: var(--r-m, 6px); padding: 5px 8px; font: inherit; font-size: 1rem; color: var(--ink-dim); cursor: pointer; text-align: left; }
  .themes button:hover { background: var(--bg); color: var(--ink); }
  .themes button.on { color: var(--ink); font-weight: 600; background: color-mix(in srgb, var(--accent) 10%, transparent); }
  .swatch { width: 10px; height: 10px; border-radius: 50%; flex: none; }

  .link-btn { background: none; border: 0; min-height:38px; padding: 6px 9px; font: inherit; font-size: 0.93rem; color: var(--accent); cursor: pointer; border-radius: var(--r-s, 4px); }
  .link-btn:disabled { opacity:.5; cursor:default; }
  .link-btn:hover { background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .action { background: none; border: 1px solid var(--border); border-radius: var(--r-m, 6px); min-height:42px; padding: 9px 14px; font: inherit; font-size: 1rem; color: var(--ink); cursor: pointer; }
  .action:hover { border-color: var(--ink-dim); background: var(--bg); }
  .action.danger { color: var(--err); border-color: color-mix(in srgb, var(--err) 50%, var(--border)); }
  .action.danger:hover { background: color-mix(in srgb, var(--err) 12%, transparent); }
  .action:disabled { opacity: 0.5; cursor: wait; }
  .ext { font-size: 1rem; color: var(--ink-dim); text-decoration: none; }
  .ext:hover { color: var(--accent); text-decoration: underline; }
  code { font-family: var(--font-mono, ui-monospace, monospace); font-size: 0.93rem; color: var(--ink-dim); }

  .sw-foot:empty{display:none}
  /* Pinned under every section: the coffee button is always visible at the bottom of the window. */
  .sw-foot { flex-shrink: 0; display: flex; flex-direction: column; align-items: stretch; gap: 6px; padding: 8px 12px; border-top: 1px solid var(--border); }
  .sw-foot .link-btn { align-self: flex-start; }
  .coffee { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 100%; background: var(--accent); border: 1px solid var(--accent); color: var(--accent-ink); border-radius: var(--r-m, 6px); padding: 9px 14px; min-height:42px; font: inherit; font-size: 1rem; font-weight: 600; cursor: pointer; }
  .coffee:hover { opacity: 0.88; }
  .sw-size { position: absolute; right: 0; bottom: 0; width: 18px; height: 18px; cursor: nwse-resize; touch-action: none;
    background: linear-gradient(135deg, transparent 50%, var(--muted) 50%, var(--muted) 56%, transparent 56%, transparent 70%, var(--muted) 70%, var(--muted) 76%, transparent 76%); opacity: 0.7; }
  .sw-size:hover { opacity: 1; }
  :global(html[dir='rtl']) .sw-size { right: auto; left: 0; cursor: nesw-resize; transform: scaleX(-1); }

  .sw.small { inset: auto 0 0 0; width: 100%; height: 94dvh; border-radius: 14px 14px 0 0; border-bottom: 0; animation: none; }
  .sw.small .sw-body { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
  .sw.small .sw-nav { border-right: 0; border-bottom: 1px solid var(--border); }
  .sw.small nav { flex-direction: row; overflow-x: auto; overflow-y: hidden; padding: 0 4px 4px; }
  .sw.small .nav-btn { border-bottom: 2px solid transparent; white-space: nowrap; }
  .sw.small .nav-btn.active { border-bottom-color: var(--accent); }
  .sw.small .sw-title { cursor: default; }

  .overlay { position: fixed; inset: 0; z-index: 500; background: rgba(0, 0, 0, 0.6); display: flex; align-items: center; justify-content: center; }
  .box { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 20px 24px; max-width: 400px; width: calc(100vw - 32px); }
  .title { margin: 0 0 8px; font-size: 1.0rem; font-weight: 700; }
  .sub { margin: 0 0 16px; font-size: 1rem; color: var(--ink-dim); line-height: 1.5; }
  .acts { display: flex; gap: 8px; justify-content: flex-end; }
  .acts button { background: none; border: 1px solid var(--border); border-radius: var(--r-m, 6px); min-height:42px; padding: 8px 14px; font: inherit; font-size: 1rem; color: var(--ink-dim); cursor: pointer; }
  .acts button:hover { color: var(--ink); border-color: var(--ink-dim); }
  .acts .danger { color: var(--err); border-color: var(--err); }
  .acts .danger:hover { background: color-mix(in srgb, var(--err) 14%, transparent); }

  .sw-body,.sw-content,.sw-nav,nav,.row,.grow,.stack,.sw-title,.row label,.row input,.row select{min-width:0;box-sizing:border-box}
  .sw .jump{margin:8px}
  .sw-content{scroll-behavior:auto}
  .sw .nav-btn{flex-shrink:0;text-align:start}
  .sw.small .sw-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
  .sw.small nav{max-width:100%;flex-direction:row}
  .sw.small .nav-btn{width:auto;flex:0 0 auto}
  .sw.small .sw-nav {display:grid;grid-template-columns:minmax(0,1fr)}
  .sw.small .row:not(.stack),.sw.small .row label{flex-wrap:wrap;gap:8px}
  .sw.small .row select,.sw.small .row input,.sw.small .field{max-width:100%}
  .sw.small .prow{display:grid;grid-template-columns:minmax(0,1fr) 90px}
  .sw.small .prow span{grid-column:1/-1}
  .sw.small .phead{display:none}
  .sw.small .sw-content{white-space:normal}
  .sw.small .row.stack{flex-wrap:nowrap}
  .sw.small .stack > *{width:100%;min-width:0;box-sizing:border-box}
  .sw.small .two{display:grid;grid-template-columns:minmax(0,1fr)}
  .sw.small .two :global(.cf-choice){width:100%}
  .sw.small .sec-head{flex-wrap:wrap}
  .group-label{padding:18px 12px 6px;font-size:.86rem;letter-spacing:.06em;color:var(--muted);text-transform:uppercase}
  .sw.small .group-label{display:none}
  .launch{margin:0 14px 10px; border:1px solid var(--border); padding-inline:12px;}
  dialog.box{color:var(--ink);max-height:85dvh;overflow:auto}
  dialog::backdrop{background:#0009}
  .sw :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
  .row:has(.action){flex-wrap:wrap}
  .sw button.action{white-space:normal;text-align:start}
  .sw .sw-body.sheetOnly, .sw.small .sw-body.sheetOnly { grid-template-columns: 1fr; grid-template-rows: 1fr; }

  .row label:has([role=switch]) { cursor:pointer; min-height:40px }
  .row input[role=switch] {
    appearance:none; position:relative; width:46px; height:26px; margin:0; padding:0;
    border-radius:20px; border:1px solid var(--muted); background:var(--bg); cursor:pointer;
  }
  .row input[role=switch]::before {
    content:''; position:absolute; inset-block-start:3px; inset-inline-start:3px;
    width:18px; height:18px; background:var(--ink-dim); border-radius:50%;
  }
  .row input[role=switch]:checked { background:var(--accent); border-color:var(--accent); }
  .row input[role=switch]:checked::before { inset-inline-start:23px; background:var(--accent-ink); }
  .row label.grow > span { flex:1; min-width:8rem }
  .sw .row:not(.stack) { flex-wrap:wrap; }
  .row.stack > *, .two { min-width:0;max-width:100%;box-sizing:border-box }
  .themes button,.providers summary {min-height:40px;box-sizing:border-box}
  .sw.small { max-width:100vw }
  .sw.small :is(input[type=search],select,.num,.field) {font-size:16px}
  @container (max-width:720px) {
    .sw-content .subheading {padding-inline:14px}
    .sw-content .row { padding:10px 14px; }
    .sw-content .sec-head { padding:10px 14px 14px; }
    .sw-content .choice-row :global(.cf-choice), .sw-content .choice-row .segmented {width:100%}
    .sw-content .choice-row > span { flex:1 1 60% }
    .sw-content .prow {grid-template-columns:minmax(0,1fr) 90px}
    .sw-content .prow span {grid-column:1/-1}
    .sw-content .phead {display:none}
    .sw-content .two {display:grid;grid-template-columns:minmax(0,1fr)}
  }
  @media (forced-colors:active) {
    .row input[role=switch] {appearance:auto}
    .row input[role=switch]::before {display:none}
  }
</style>
