<script lang="ts">
  import { warmWorkspace } from './workspace-loaders';
  import { openTool } from '../stores/toolkitState';
  import TopBar from './TopBar.svelte';
  import { shellState, navigateHome, setTab, convertStatsOpen, convertViewerOpen, convertHfDialogOpen, chunkStatsOpen } from '../stores/shellState';
  import { convertState } from '../stores/convertState';
  import { chunkState } from '../stores/chunkState';
  import { isMac, shortcut } from '../lib/platform';
  import { t as tr } from '../lib/i18n';


  let activeTab = $derived($shellState.activeTab);
  let k1 = $state('⌘1');
  let k2 = $state('⌘2');
  let k3 = $state('⌘3');
  let k4 = $state('⌘4');
  let k5 = $state('⌘5');
  let k6 = $state('⌘6');
  let k7 = $state('⌘7');
  let a1 = $state('⌥1');
  let a2 = $state('⌥2');
  let a3 = $state('⌥3');
  let k0 = $state('⌘0');
  $effect(() => { k1 = shortcut('1'); k2 = shortcut('2'); k3 = shortcut('3'); k4 = shortcut('4'); k5 = shortcut('5'); k6 = shortcut('6'); k7 = shortcut('7'); k0 = shortcut('0'); const alt = isMac() ? '⌥' : 'Alt+'; a1 = alt + '1'; a2 = alt + '2'; a3 = alt + '3'; });

  import {onMount} from 'svelte';
  let sheetOnly = $state(false);
  function openSheetSettings() {
    sheetOnly = true;
    settingsOpen = true;
  }
  let settingsOpen = $state(false);
  onMount(()=>{
    const url=new URL(location.href);
    if(url.searchParams.has('settings')){
      settingsOpen=true;url.searchParams.delete('settings');history.replaceState(history.state,'',url);
    }
    const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key===','){e.preventDefault();sheetOnly=false;settingsOpen=true}};
    document.addEventListener('cf-sheet-settings', openSheetSettings);
    document.addEventListener('keydown',key);
    return () => {
      document.removeEventListener('cf-sheet-settings', openSheetSettings);
      document.removeEventListener('keydown',key);
    };
  });
  // ── Desktop detection ─────────────────────────────────────────────────────
  let isDesktop = $derived(typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window);

  function handleKeydown(e: KeyboardEvent) {
    const mod = isMac() ? e.metaKey : e.ctrlKey;
    // ⌘1–⌘4 follow the four main tabs; ⌥1–⌥3 (Alt on Windows/Linux) pick Convert, Chunk or Data Editor inside Data.
    const alt = e.altKey && !e.shiftKey && (isMac() ? e.metaKey === false : e.ctrlKey === false);
    if (alt && /^Digit[1-3]$/.test(e.code) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); setTab(DATA_TABS[Number(e.code.slice(5)) - 1]); return; }
    if (mod && !e.altKey && e.key === '1') { e.preventDefault(); setTab(lastData); }
    if (mod && !e.altKey && e.key === '2') { e.preventDefault(); setTab('photo'); }
    if (mod && !e.altKey && e.key === '3') { e.preventDefault(); setTab('word'); }
    if (mod && !e.altKey && e.key === '4') { e.preventDefault(); setTab('sheet'); }
    if (mod && !e.altKey && e.key === '5') { e.preventDefault(); openTool('downloader'); } // the Downloader lives in Tools now
    if (mod && !e.altKey && e.key === '6') { e.preventDefault(); setTab('notepad'); }
    if (mod && !e.altKey && e.key === '7') { e.preventDefault(); setTab('tools'); }
    if (mod && e.key === '0' && !isDesktop) { e.preventDefault(); navigateHome(); }
  }

  // ── Tabs: WAI-ARIA pattern (roving tabindex + arrow keys) ────────────────
  type TabKey = 'convert' | 'chunk' | 'editor' | 'tools' | 'photo' | 'word' | 'sheet' | 'notepad' | 'accounts';
  const TAB_DEFS: { key: TabKey; label: string; kbd: () => string }[] = [
    { key: 'convert',   label: 'Convert',   kbd: () => a1 },
    { key: 'chunk',     label: 'Chunk',     kbd: () => a2 },
    { key: 'editor',    label: 'Data Editor', kbd: () => a3 },
    { key: 'photo',     label: 'Image Editor', kbd: () => k2 },
    { key: 'word',      label: 'Word Editor', kbd: () => k3 },
    { key: 'sheet',     label: 'Sheet Editor', kbd: () => k4 },
    { key: 'notepad',   label: 'Notepad',   kbd: () => k6 },
    { key: 'accounts',  label: 'Accounts',  kbd: () => '' },
    { key: 'tools',     label: 'Tools',     kbd: () => k7 },
  ];

  // Convert, Chunk and Data Editor live together under one "Data" tab; the others stay top-level.
  type DataKey = 'convert' | 'chunk' | 'editor';
  const DATA_TABS: DataKey[] = ['convert', 'chunk', 'editor'];
  const SUB_DEFS = TAB_DEFS.filter(t => DATA_TABS.includes(t.key as DataKey));
  const inData = $derived(DATA_TABS.includes(activeTab as DataKey));
  let lastData = $state<DataKey>('convert');
  $effect(() => { if (inData) lastData = activeTab as DataKey; });
  const TOP_DEFS: { key: TabKey | 'data'; label: string; kbd: () => string }[] = [
    { key: 'data', label: 'Data', kbd: () => k1 },
    ...TAB_DEFS.filter(t => !DATA_TABS.includes(t.key as DataKey)),
  ];
  $effect(()=>{
    const id=inData?'data':activeTab;
    requestAnimationFrame(()=>document.getElementById('tab-'+id)?.scrollIntoView({block:'nearest',inline:'nearest'}));
  });
  // Rail icons and short labels (website tablet look): one per top-level tab.
  const ICON: Record<string, string> = {
    data: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    photo: '<g transform="scale(.0234375)" stroke-linejoin="miter"><rect stroke="none" width="1024" height="1024" rx="230" fill="#ffc53d"/><path d="M897.3 371.8A410 410 0 1 1 652.2 126.7" fill="none" stroke="#fdf6e6" stroke-width="76" stroke-linecap="round"/><g fill="none" stroke-linecap="butt" stroke-width="130"><path d="M779.9 464.8A272 272 0 0 1 742.6 656.3" stroke="#f28b3c"/><path d="M744.1 653.8A272 272 0 0 1 589.4 772.7" stroke="#e0483e"/><path d="M592.2 771.9A272 272 0 0 1 397.5 758.7" stroke="#c2478f"/><path d="M400.1 759.9A272 272 0 0 1 262.9 621.3" stroke="#5b62b8"/><path d="M264.1 623.9A272 272 0 0 1 252.9 429.1" stroke="#2f7fc1"/><path d="M252.1 431.8A272 272 0 0 1 372.6 278.4" stroke="#2f8f94"/><path d="M370.2 279.9A272 272 0 0 1 559.2 244.1" stroke="#6aa84f"/></g><g stroke="none" transform="translate(505 519) rotate(45) scale(1.2)"><path d="M-46-345q46-60 92 0l-8 275h-76z" fill="#292d37"/><path d="M-60-60h120c10 90-14 160-60 215-46-55-70-125-60-215z" fill="#f0643f"/></g></g>',
    word: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 15.5h6"/>',
    sheet: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
    notepad: '<path d="M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v15H5.5V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M9 8.5h6M9 12h6M9 15.5h4"/>',
    accounts: '<path d="M5 3.5h14v17l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 11.5h6M9 15h3"/>',
    tools: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  };
  const SHORT: Record<string, string> = { data: 'Data', photo: 'Image', word: 'Word', sheet: 'Sheet' };
  const topActive = (key: string) => (key === 'data' ? inData : activeTab === key);
  const topTarget = (key: string): TabKey => (key === 'data' ? lastData : (key as TabKey));

  function handleTablistArrows(e: KeyboardEvent) {
    const keys: (TabKey | 'data')[] = TOP_DEFS.map(t => t.key);
    const idx = keys.indexOf(inData ? 'data' : (activeTab as TabKey));
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % keys.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + keys.length) % keys.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = keys.length - 1;
    if (nextIdx === -1) return;
    e.preventDefault();
    setTab(topTarget(keys[nextIdx]), () => {
      queueMicrotask(() => document.getElementById(`tab-${keys[nextIdx]}`)?.focus());
    });
  }

  function handleSubArrows(e: KeyboardEvent) {
    const idx = DATA_TABS.indexOf(activeTab as DataKey);
    const next = e.key === 'ArrowRight' ? (idx + 1) % 3 : e.key === 'ArrowLeft' ? (idx + 2) % 3 : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(DATA_TABS[next]);
    queueMicrotask(() => document.getElementById(`tab-${DATA_TABS[next]}`)?.focus());
  }

</script>

<svelte:window onkeydown={handleKeydown} />

<TopBar>
<div class="tabstrip">
  {#if !isDesktop}<a class="home-link" href="/" onclick={navigateHome} title="convertFlow home ({k0})" aria-label={$tr('tab.home')}>
    <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4Z"/></svg>
    <span>{$tr('tab.home')}</span>
  </a>{/if}
  <!-- role="tablist" wraps ONLY the tabs (WCAG 1.3.1 / 4.1.2 — a tablist may
       not contain non-tab children). Roving tabindex + arrow keys per the
       WAI-ARIA tabs pattern; the action buttons stay ordinary tab stops. -->
  <div class="tabs-group" role="tablist" tabindex="-1" aria-label={$tr('set.tabsAriaLabel')} onkeydown={handleTablistArrows}>
    {#each TOP_DEFS as td (td.key)}
      <button
        role="tab"
        aria-selected={topActive(td.key)}
        aria-controls="panel-{topTarget(td.key)}"
        id="tab-{td.key}" use:warmWorkspace
        tabindex={topActive(td.key) ? 0 : -1}
        class:active={topActive(td.key)}
        onclick={() => setTab(topTarget(td.key))}
        title="{$tr('tab.' + td.key)}{td.kbd() ? ` (${td.kbd()})` : ''}"
        aria-label={$tr('tab.' + td.key)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html ICON[td.key] ?? ''}</svg>
        <span class="tl">{SHORT[td.key] ?? $tr('tab.' + td.key)}</span>
      </button>
    {/each}
  </div>

</div>
  {#snippet settings()}
  <!-- Settings -->
  <div class="settings-wrap">
    <button
      class="settings-btn"
      class:open={settingsOpen}
      onclick={(e) => { e.stopPropagation(); sheetOnly = false; settingsOpen = !settingsOpen; }}
      title={$tr('set.settingsTitle')}
      aria-label={$tr('set.settingsTitle')}
      aria-expanded={settingsOpen}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3"/>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
      </svg>
    </button>

    {#if settingsOpen}
      {#await import('./SettingsWindow.svelte') then mod}
        <mod.default bind:open={settingsOpen} {sheetOnly} desktop={isDesktop} />
      {:catch}<button onclick={()=>settingsOpen=false}>Could not load settings · Close</button>{/await}
    {/if}
  </div>
  {/snippet}
</TopBar>
{#if inData}
  <div class="subtabs tools-chrome">
    <div class="data-tabs" role="tablist" tabindex="-1" aria-label="Data workspaces" onkeydown={handleSubArrows}>
      {#each SUB_DEFS as td (td.key)}
        <button role="tab" id="tab-{td.key}" use:warmWorkspace aria-selected={activeTab === td.key} aria-controls="panel-{td.key}" tabindex={activeTab === td.key ? 0 : -1} class:active={activeTab === td.key} onclick={() => setTab(td.key)} title="{$tr('tab.' + td.key)} ({td.kbd()})">
          {$tr('tab.' + td.key)}
        </button>
      {/each}
    </div>
    {#if activeTab === 'convert' || activeTab === 'chunk'}
      <div class="data-actions">
        {#if activeTab === 'chunk'}
          <button
            class="convert-action-btn"
            class:active={$chunkStatsOpen}
            onclick={() => chunkStatsOpen.update(v => !v)}
            disabled={$chunkState.chunks.length === 0}
            title={$tr('set.chunkHealthStats')}
          >{$tr('convert.stats')}</button>
        {/if}

        {#if activeTab === 'convert'}
          <button
            class="convert-action-btn"
            class:active={$convertViewerOpen}
            onclick={() => { convertViewerOpen.update(v => !v); convertStatsOpen.set(false); }}
            disabled={!$convertState.editorContent?.trim()}
            title={$tr('set.viewChatTranscripts')}
          >{$tr('convert.view')}</button>
          <button
            class="convert-action-btn"
            class:active={$convertStatsOpen}
            onclick={() => { convertStatsOpen.update(v => !v); convertViewerOpen.set(false); }}
            disabled={!$convertState.editorContent?.trim()}
            title={$tr('set.datasetHealthStats')}
          >{$tr('convert.stats')}</button>
          <button
            class="convert-action-btn"
            onclick={() => convertHfDialogOpen.set(true)}
            disabled={!$convertState.editorContent?.trim()}
            title={$tr('set.pushToHfHub')}
          >↑ HF Hub</button>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .tabstrip {
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
    white-space: nowrap;
  }
  .home-link svg { display: none; }
  .tabstrip > :first-child { margin-inline-start: auto; }
  .tabstrip > :last-child { margin-inline-end: auto; }
  .tabs-group { display: flex; gap: 2px; }
  .tabstrip .home-link, .tabstrip button[role="tab"] {
    display: inline-flex;
    align-items: center;
    padding: 0 14px;
    min-height: 35px;
    text-decoration: none;
    font: 500 13px var(--font-family-mono);
    border: 0;
    border-radius: var(--r-s, 4px);
    color: var(--ink-dim);
    transition: background-color var(--cf-duration), color var(--cf-duration);
  }
  .tabstrip :is(.home-link, button[role="tab"]):hover {
    color: var(--ink);
    background: var(--cf-surface-high);
  }
  .tabstrip button[role="tab"].active {
    background: var(--cf-primary-container);
    color: var(--cf-on-primary-container);
    font-weight: 600;
  }
  @media (max-width: 950px) {
    .tabstrip { grid-area: 2/1/3/-1; padding: 0; }
  }
  @media (max-width: 550px) {
    .tabstrip .home-link, .tabstrip button[role="tab"] {
      padding-inline: clamp(3px, 1.45vw, 8px);
      font-size: clamp(11px, 3.15vw, 13px);
      min-height: 32px;
    }
  }
  @media (max-width: 375px) {
    .home-link svg { display: block; }
    .home-link span { display: none; }
    .tabstrip, .tabs-group { gap: 0; }
    .tabstrip .home-link, .tabstrip button[role="tab"] {
      min-width: 32px;
      padding-inline: clamp(3px, calc(5vw - 13px), 6px);
      justify-content: center;
    }
  }
  .subtabs {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    padding: 4px 12px;
    gap: 4px;
    background: var(--bg);
    border-bottom: 1px solid var(--border);
  }
  .data-tabs, .data-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .subtabs button[role="tab"] {
    justify-content: center;
    min-height: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-s, 4px);
    font-size: 12.5px;
    white-space: nowrap;
  }
  .subtabs button[role="tab"]:hover { background: var(--cf-surface-high); }
  .subtabs button[role="tab"].active {
    background: var(--cf-primary-container);
    color: var(--cf-on-primary-container);
    font-weight: 600;
  }
  @media (max-width: 560px) {
    .subtabs { padding: 4px 6px; justify-content: center; }
    .data-tabs, .data-actions { justify-content: center; }
    .subtabs button[role="tab"] { min-height: 34px; }
  }
  button[role="tab"] {
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    padding: 0 12px;
    cursor: pointer;
    font-family: inherit;
    font-size: 13px;
    color: var(--ink-dim);
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 0;
    transition: color 0.1s;
  }
  button[role="tab"]:hover { color: var(--ink); }

  .convert-action-btn {
    background: none;
    border: 1px solid color-mix(in srgb, var(--syntax-key) 40%, transparent);
    border-radius: var(--r-s, 4px);
    padding: 4px 12px;
    min-height: 30px;
    white-space: nowrap;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--syntax-key);
    margin: 0 4px;
    align-self: center;
    transition: color 0.1s, border-color 0.1s, background 0.1s;
  }
  .convert-action-btn:hover:not(:disabled) {
    background: color-mix(in srgb, var(--syntax-key) 10%, transparent);
    border-color: var(--syntax-key);
  }
  .convert-action-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .convert-action-btn.active {
    background: color-mix(in srgb, var(--syntax-key) 18%, transparent);
    color: var(--syntax-key);
    border-color: var(--syntax-key);
  }

  .settings-wrap {
    display: flex;
    align-items: center;
    position: relative;
  }

  .settings-btn {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    background: none;
    border-radius: 50%;
    border: 0;
    cursor: pointer;
    color: var(--ink-dim);
    padding: 0;
  }
  .settings-btn svg { width: 18px; height: 18px; stroke-width: 1.65; }
  .settings-btn:hover, .settings-btn.open {
    color: var(--accent);
    background: var(--cf-surface-high);
  }
</style>
