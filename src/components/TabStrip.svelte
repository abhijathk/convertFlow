<script lang="ts">
  import TopBar from './TopBar.svelte';
  import { shellState, navigateHome, setTab, convertStatsOpen, convertViewerOpen, convertHfDialogOpen, chunkStatsOpen } from '../stores/shellState';
  import { convertState } from '../stores/convertState';
  import { chunkState } from '../stores/chunkState';
  import { isMac, shortcut } from '../lib/platform';
  import { t as tr, translate, LOCALES } from '../lib/i18n';
  import { appSettings, setSyntaxTheme, updateAppSetting, clearAllStoredData, clearHfHubToken } from '../stores/appSettings';
  import { THEMES } from '../lib/monaco-theme';
  import presetsJson from '../data/presets.json';

  let appMode = $derived($shellState.theme); // 'dark' | 'light'
  let visibleThemes = $derived(THEMES.filter(t => t.mode === appMode));

  let activeTab = $derived($shellState.activeTab);
  let k1 = $state('⌘1');
  let k2 = $state('⌘2');
  let k3 = $state('⌘3');
  let k4 = $state('⌘4');
  let k5 = $state('⌘5');
  let k6 = $state('⌘6');
  let a1 = $state('⌥1');
  let a2 = $state('⌥2');
  let a3 = $state('⌥3');
  let k0 = $state('⌘0');
  $effect(() => { k1 = shortcut('1'); k2 = shortcut('2'); k3 = shortcut('3'); k4 = shortcut('4'); k5 = shortcut('5'); k6 = shortcut('6'); k0 = shortcut('0'); const alt = isMac() ? '⌥' : 'Alt+'; a1 = alt + '1'; a2 = alt + '2'; a3 = alt + '3'; });

  let settingsOpen = $state(false);
  let confirmingClear = $state(false);

  // ── Workspace export / import ─────────────────────────────────────────────
  let workspaceMsg = $state('');
  let workspaceFileInput: HTMLInputElement | undefined = $state();
  let confirmingImport = $state<{ json: string; name: string } | null>(null);

  function exportWorkspace() {
    import('../lib/workspace').then(({ exportWorkspaceJson }) => {
      const now = new Date();
      const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const json = exportWorkspaceJson(now.toISOString());
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `convertflow-workspace_${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      workspaceMsg = translate('set.workspaceExported');
    });
  }

  function pickWorkspaceFile() {
    workspaceMsg = '';
    if (workspaceFileInput) { workspaceFileInput.value = ''; workspaceFileInput.click(); }
  }

  async function onWorkspaceFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { parseWorkspace } = await import('../lib/workspace');
      parseWorkspace(text); // validate before asking to confirm
      confirmingImport = { json: text, name: file.name };
    } catch (err) {
      workspaceMsg = `${translate('set.importFailed')} ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  async function confirmImportWorkspace() {
    if (!confirmingImport) return;
    const { importWorkspaceJson } = await import('../lib/workspace');
    try {
      importWorkspaceJson(confirmingImport.json);
      confirmingImport = null;
      settingsOpen = false;
      location.reload();
    } catch (err) {
      workspaceMsg = `${translate('set.importFailed')} ${err instanceof Error ? err.message : String(err)}`;
      confirmingImport = null;
    }
  }

  // ── Desktop detection ─────────────────────────────────────────────────────
  let isDesktop = $derived(typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window);

  // ── External link helper (works in Tauri webview) ─────────────────────────
  async function openExternal(url: string) {
    if (isDesktop) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  // ── About / update check ──────────────────────────────────────────────────
  const APP_VERSION = '0.2.0'; // keep in sync with src-tauri/tauri.conf.json and package.json
  let updateStatus = $state<'idle' | 'checking' | 'uptodate' | 'available' | 'error'>('idle');
  let latestVersion = $state<string | null>(null);

  async function checkForUpdates() {
    updateStatus = 'checking';
    latestVersion = null;
    try {
      const res = await fetch('https://convertflow.live/latest.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json() as { version: string };
      latestVersion = data.version;
      updateStatus = data.version === APP_VERSION ? 'uptodate' : 'available';
    } catch {
      updateStatus = 'error';
    }
  }

  function confirmClearAll() {
    clearAllStoredData();
    confirmingClear = false;
    settingsOpen = false;
    location.reload();
  }

  // ── Default preset: provider → model selection ──────────────────────────
  const presetProviders = [...new Set(presetsJson.map(p => p.provider))];
  function presetsForProvider(provider: string) {
    return presetsJson.filter(p => p.provider === provider);
  }
  let defaultPreset = $derived(presetsJson.find(p => p.id === $appSettings.defaultPresetId) ?? presetsJson[0]);
  let defaultProvider = $derived(defaultPreset?.provider ?? presetProviders[0]);
  let modelsForDefaultProvider = $derived(presetsForProvider(defaultProvider));

  function onDefaultProviderChange(provider: string) {
    const first = presetsForProvider(provider)[0];
    if (first) updateAppSetting('defaultPresetId', first.id);
  }

  function handleKeydown(e: KeyboardEvent) {
    const mod = isMac() ? e.metaKey : e.ctrlKey;
    // ⌘1–⌘4 follow the four main tabs; ⌥1–⌥3 (Alt on Windows/Linux) pick Convert, Chunk or Data Editor inside Data.
    const alt = e.altKey && !e.shiftKey && (isMac() ? e.metaKey === false : e.ctrlKey === false);
    if (alt && /^Digit[1-3]$/.test(e.code) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); setTab(DATA_TABS[Number(e.code.slice(5)) - 1]); return; }
    if (mod && !e.altKey && e.key === '1') { e.preventDefault(); setTab(lastData); }
    if (mod && !e.altKey && e.key === '2') { e.preventDefault(); setTab('photo'); }
    if (mod && !e.altKey && e.key === '3') { e.preventDefault(); setTab('word'); }
    if (mod && !e.altKey && e.key === '4') { e.preventDefault(); setTab('sheet'); }
    if (mod && !e.altKey && e.key === '5') { e.preventDefault(); setTab('notepad'); }
    if (mod && !e.altKey && e.key === '6') { e.preventDefault(); setTab('tools'); }
    if (mod && e.key === '0' && !isDesktop) { e.preventDefault(); navigateHome(); }
    if (e.key === 'Escape') settingsOpen = false;
  }

  // ── Tabs: WAI-ARIA pattern (roving tabindex + arrow keys) ────────────────
  type TabKey = 'convert' | 'chunk' | 'editor' | 'tools' | 'photo' | 'word' | 'sheet' | 'notepad';
  const TAB_DEFS: { key: TabKey; label: string; kbd: () => string }[] = [
    { key: 'convert',   label: 'Convert',   kbd: () => a1 },
    { key: 'chunk',     label: 'Chunk',     kbd: () => a2 },
    { key: 'editor',    label: 'Data Editor', kbd: () => a3 },
    { key: 'photo',     label: 'Image Editor', kbd: () => k2 },
    { key: 'word',      label: 'Word Editor', kbd: () => k3 },
    { key: 'sheet',     label: 'Sheet Editor', kbd: () => k4 },
    { key: 'notepad',   label: 'Notepad',   kbd: () => k5 },
    { key: 'tools',     label: 'Tools',     kbd: () => k6 },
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

  function handleOutsideClick(e: MouseEvent) {
    if (settingsOpen) {
      const el = (e.target as Element).closest('.settings-wrap');
      if (!el) settingsOpen = false;
    }
  }

  // ── Settings popover nav rail ────────────────────────────────────────────
  type SectionKey = 'appearance' | 'language' | 'syntax' | 'editor' | 'convert' | 'chunk' | 'desktop' | 'advanced' | 'accessibility' | 'workspace' | 'privacy' | 'about' | 'support';
  const SETTINGS_SECTIONS: { key: SectionKey; label: string; desktopOnly?: boolean }[] = [
    { key: 'appearance', label: 'Appearance' },
    { key: 'language',   label: 'Language' },
    { key: 'syntax',     label: 'Syntax' },
    { key: 'editor',     label: 'Data Editor' },
    { key: 'convert',    label: 'Convert' },
    { key: 'chunk',      label: 'Chunk' },
    { key: 'desktop',    label: 'Desktop', desktopOnly: true },
    { key: 'advanced',   label: 'Advanced' },
    { key: 'accessibility', label: 'Accessibility' },
    { key: 'workspace',  label: 'Workspace' },
    { key: 'privacy',    label: 'Privacy' },
    { key: 'about',      label: 'About' },
    { key: 'support',    label: 'Support' },
  ];
  let activeSection = $state<SectionKey>('appearance');
  function scrollToSettingsSection(key: SectionKey) {
    activeSection = key;
    const el = document.getElementById(`settings-section-${key}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
</script>

<svelte:window onkeydown={handleKeydown} onclick={handleOutsideClick} />

<TopBar>
<div class="tabstrip">
  {#if !isDesktop}<a class="home-link" href="/" onclick={navigateHome} title="convertFlow home ({k0})" aria-label={$tr('tab.home')}>
    <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 10 12 3l9 7v11h-6v-7H9v7H3Z"/></svg>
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
        id="tab-{td.key}"
        tabindex={topActive(td.key) ? 0 : -1}
        class:active={topActive(td.key)}
        onclick={() => setTab(topTarget(td.key))}
        title="{td.key === 'data' ? 'Data' : $tr('tab.' + td.key)} ({td.kbd()})"
      >
        {td.key === 'data' ? 'Data' : $tr('tab.' + td.key)}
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
      onclick={(e) => { e.stopPropagation(); settingsOpen = !settingsOpen; }}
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
      <div class="settings-popover" role="dialog" aria-label={$tr('set.settingsTitle')}>
        <aside class="settings-nav" aria-label={$tr('set.settingsSections')}>
          {#each SETTINGS_SECTIONS as s}
            {#if !s.desktopOnly || isDesktop}
              <button
                class="settings-nav-btn"
                class:active={activeSection === s.key}
                onclick={() => scrollToSettingsSection(s.key)}
                aria-controls="settings-section-{s.key}"
              >{$tr('settings.' + s.key)}</button>
            {/if}
          {/each}
        </aside>
        <div class="settings-content">
        <div class="settings-section" id="settings-section-appearance">
          <span class="settings-label">{$tr('settings.appearance')}</span>
          <div class="setting-row">
            <span>{$tr('set.theme')}</span>
            <div class="theme-mode-group">
              {#each (['auto','light','dark'] as const) as mode}
                <button
                  class="theme-mode-btn"
                  class:active={$appSettings.themeMode === mode}
                  onclick={() => updateAppSetting('themeMode', mode)}
                  title={mode === 'auto' ? $tr('set.followOsPref') : `${$tr('set.forceModePrefix')} ${mode} ${$tr('set.forceModeSuffix')}`}
                >{mode}</button>
              {/each}
            </div>
          </div>
          <label class="setting-row">
            <span>{$tr('set.showSupport')}</span>
            <input type="checkbox" checked={$appSettings.showSupportPanel} onchange={(e) => updateAppSetting('showSupportPanel', e.currentTarget.checked)} />
          </label>
        </div>

        <div class="settings-section" id="settings-section-language">
          <span class="settings-label">{$tr('settings.language')}</span>
          <label class="setting-row">
            <span>{$tr('lang.ui')}</span>
            <select
              class="select-input"
              value={$appSettings.locale}
              onchange={(e) => updateAppSetting('locale', e.currentTarget.value as typeof $appSettings.locale)}
              aria-label={$tr('lang.ui')}
            >
              {#each LOCALES as l (l.code)}
                <option value={l.code}>{l.label}</option>
              {/each}
            </select>
          </label>
          <div class="setting-row stacked">
            <span class="setting-row-sub">{$tr('lang.note')}</span>
          </div>
          <label class="setting-row">
            <span>{$tr('lang.translateContent')}</span>
            <input type="checkbox" checked={$appSettings.translateContent} onchange={(e) => updateAppSetting('translateContent', e.currentTarget.checked)} />
          </label>
          <div class="setting-row stacked">
            <span class="setting-row-sub">{$tr('lang.translateContentHint')}</span>
          </div>
        </div>

        <div class="settings-section" id="settings-section-syntax">
          <span class="settings-label">{$tr('set.syntaxTheme')}</span>
          <div class="theme-list">
            {#each visibleThemes as t (t.id)}
              <button
                class="theme-row"
                class:active={$appSettings.syntaxTheme === t.id}
                onclick={() => { setSyntaxTheme(t.id); }}
              >
                <span class="swatch" style="background:{t.swatch}"></span>
                {t.label}
              </button>
            {/each}
          </div>
        </div>

        <div class="settings-section" id="settings-section-editor">
          <span class="settings-label">{$tr('settings.editor')}</span>
          <label class="setting-row">
            <span>{$tr('set.wordWrap')}</span>
            <input type="checkbox" checked={$appSettings.editorWordWrap} onchange={(e) => updateAppSetting('editorWordWrap', e.currentTarget.checked)} />
          </label>
          <label class="setting-row">
            <span>{$tr('set.minimap')}</span>
            <input type="checkbox" checked={$appSettings.editorMinimap} onchange={(e) => updateAppSetting('editorMinimap', e.currentTarget.checked)} />
          </label>
          <div class="setting-row stacked">
            <div class="setting-row-header">
              <span>{$tr('set.fontSize')}</span>
              <input
                type="number"
                min="10"
                max="24"
                step="1"
                value={$appSettings.editorFontSize}
                oninput={(e) => updateAppSetting('editorFontSize', Math.max(10, Math.min(24, Number(e.currentTarget.value) || 14)))}
                class="number-input"
              />
            </div>
            <div class="font-preview" style="font-size: {$appSettings.editorFontSize}px;"><span class="tk-punct">{`{`}</span><span class="tk-key">"role"</span><span class="tk-punct">:</span> <span class="tk-str">"user"</span><span class="tk-punct">{`}`}</span></div>
          </div>
        </div>

        <div class="settings-section" id="settings-section-convert">
          <span class="settings-label">{$tr('settings.convert')}</span>
          <label class="setting-row">
            <span>{$tr('set.sampleThreshold')}</span>
            <input
              type="number"
              min="50"
              max="100000"
              step="50"
              value={$appSettings.convertSampleThreshold}
              onchange={(e) => updateAppSetting('convertSampleThreshold', Math.max(50, Number(e.currentTarget.value) || 500))}
              class="number-input"
            />
          </label>
          <div class="setting-row stacked">
            <span>{$tr('set.defaultPreset')}</span>
            <div class="two-selects">
              <select
                class="select-input"
                value={defaultProvider}
                onchange={(e) => onDefaultProviderChange(e.currentTarget.value)}
                aria-label={$tr('set.provider')}
              >
                {#each presetProviders as p (p)}
                  <option value={p}>{p}</option>
                {/each}
              </select>
              <select
                class="select-input"
                value={$appSettings.defaultPresetId}
                onchange={(e) => updateAppSetting('defaultPresetId', e.currentTarget.value)}
                aria-label={$tr('set.model')}
              >
                {#each modelsForDefaultProvider as p (p.id)}
                  <option value={p.id}>{p.name}</option>
                {/each}
              </select>
            </div>
          </div>

          <div class="setting-row stacked">
            <span>{$tr('set.openaiApiKey')} <span class="key-hint">({$tr('set.fineTunePushHint')})</span></span>
            <input
              type="password"
              class="key-input"
              value={$appSettings.openaiApiKey}
              placeholder="sk-..."
              autocomplete="off"
              oninput={(e) => updateAppSetting('openaiApiKey', e.currentTarget.value)}
            />
          </div>
          <div class="setting-row stacked">
            <span>{$tr('set.anthropicApiKey')} <span class="key-hint">({$tr('set.fineTunePushHint')})</span></span>
            <input
              type="password"
              class="key-input"
              value={$appSettings.anthropicApiKey}
              placeholder="sk-ant-..."
              autocomplete="off"
              oninput={(e) => updateAppSetting('anthropicApiKey', e.currentTarget.value)}
            />
          </div>
        </div>

        <div class="settings-section" id="settings-section-chunk">
          <span class="settings-label">{$tr('settings.chunk')}</span>
          <label class="setting-row">
            <span>{$tr('set.imagesByDefault')}</span>
            <input type="checkbox" checked={$appSettings.chunkEnableImagesDefault} onchange={(e) => updateAppSetting('chunkEnableImagesDefault', e.currentTarget.checked)} />
          </label>
          <label class="setting-row">
            <span>{$tr('set.ocrByDefault')}</span>
            <input type="checkbox" checked={$appSettings.chunkEnableOcrDefault} onchange={(e) => updateAppSetting('chunkEnableOcrDefault', e.currentTarget.checked)} />
          </label>
        </div>

        {#if isDesktop}
          <div class="settings-section" id="settings-section-desktop">
            <span class="settings-label">{$tr('settings.desktop')}</span>
            <label class="setting-row">
              <span>{$tr('set.startMinimized')}</span>
              <input type="checkbox" checked={$appSettings.desktopStartMinimized} onchange={(e) => updateAppSetting('desktopStartMinimized', e.currentTarget.checked)} />
            </label>
            <label class="setting-row">
              <span>{$tr('set.minimizeToTray')}</span>
              <input type="checkbox" checked={$appSettings.desktopMinimizeToTray} onchange={(e) => updateAppSetting('desktopMinimizeToTray', e.currentTarget.checked)} />
            </label>
            <label class="setting-row">
              <span>{$tr('set.rememberWindowSize')}</span>
              <input type="checkbox" checked={$appSettings.desktopRememberWindowSize} onchange={(e) => updateAppSetting('desktopRememberWindowSize', e.currentTarget.checked)} />
            </label>
            <label class="setting-row">
              <span>{$tr('set.autoCheckUpdates')}</span>
              <input type="checkbox" checked={$appSettings.desktopAutoUpdate} onchange={(e) => updateAppSetting('desktopAutoUpdate', e.currentTarget.checked)} />
            </label>
            <label class="setting-row">
              <span>{$tr('set.confirmBeforeExit')}</span>
              <input type="checkbox" checked={$appSettings.desktopConfirmExit} onchange={(e) => updateAppSetting('desktopConfirmExit', e.currentTarget.checked)} />
            </label>
          </div>
        {/if}

        <div class="settings-section" id="settings-section-advanced">
          <span class="settings-label">{$tr('settings.advanced')}</span>
          <label class="setting-row">
            <span>{$tr('set.advancedFeatures')}</span>
            <input type="checkbox" checked={$appSettings.advancedFeaturesEnabled} onchange={(e) => updateAppSetting('advancedFeaturesEnabled', e.currentTarget.checked)} />
          </label>
          <div class="setting-row stacked">
            <span class="setting-row-sub">
              {$tr('set.advancedFeaturesHint')}
            </span>
          </div>

          {#if $appSettings.advancedFeaturesEnabled}
            <label class="setting-row">
              <span>{$tr('set.skipLockConfirm')}</span>
              <input type="checkbox" checked={$appSettings.skipLockConfirmation} onchange={(e) => updateAppSetting('skipLockConfirmation', e.currentTarget.checked)} />
            </label>
            <label class="setting-row">
              <span>{$tr('set.presetAutoLock')}</span>
              <input type="number" min="0" max="600" step="5" value={$appSettings.presetAutoLockSeconds} onchange={(e) => updateAppSetting('presetAutoLockSeconds', Math.max(0, Number(e.currentTarget.value) || 0))} class="number-input" />
            </label>
            <label class="setting-row">
              <span>{$tr('set.prepAutoLock')}</span>
              <input type="number" min="0" max="600" step="5" value={$appSettings.prepAutoLockSeconds} onchange={(e) => updateAppSetting('prepAutoLockSeconds', Math.max(0, Number(e.currentTarget.value) || 0))} class="number-input" />
            </label>
            <label class="setting-row">
              <span>{$tr('set.multiPromptMode')}</span>
              <select class="select-input" value={$appSettings.defaultMultiPromptMode} onchange={(e) => updateAppSetting('defaultMultiPromptMode', e.currentTarget.value as 'round-robin' | 'random')}>
                <option value="round-robin">round-robin</option>
                <option value="random">random</option>
              </select>
            </label>
            <div class="setting-row stacked">
              <span>{$tr('set.localLlmEndpoint')} <span class="key-hint">(Ollama / LM Studio)</span></span>
              <input
                type="text"
                class="key-input"
                value={$appSettings.localLlmEndpoint}
                placeholder="http://localhost:11434"
                autocomplete="off"
                oninput={(e) => updateAppSetting('localLlmEndpoint', e.currentTarget.value)}
              />
            </div>
            <div class="setting-row stacked">
              <span>{$tr('set.localLlmModel')}</span>
              <input
                type="text"
                class="key-input"
                value={$appSettings.localLlmModel}
                placeholder="llama3.1"
                autocomplete="off"
                oninput={(e) => updateAppSetting('localLlmModel', e.currentTarget.value)}
              />
            </div>
          {/if}
        </div>

        <div class="settings-section" id="settings-section-accessibility">
          <span class="settings-label">{$tr('settings.accessibility')}</span>
          <label class="setting-row">
            <span>{$tr('set.uiTextSize')}</span>
            <select
              class="select-input"
              value={$appSettings.a11yFontScale}
              onchange={(e) => updateAppSetting('a11yFontScale', e.currentTarget.value as 'sm' | 'md' | 'lg')}
              aria-label={$tr('set.uiTextSize')}
            >
              <option value="sm">{$tr('set.fontScaleSmall')}</option>
              <option value="md">{$tr('set.fontScaleDefault')}</option>
              <option value="lg">{$tr('set.fontScaleLarge')}</option>
            </select>
          </label>
          <label class="setting-row">
            <span>{$tr('set.highContrast')}</span>
            <input type="checkbox" checked={$appSettings.a11yHighContrast} onchange={(e) => updateAppSetting('a11yHighContrast', e.currentTarget.checked)} />
          </label>
          <div class="setting-row stacked">
            <span class="setting-row-sub">{$tr('set.highContrastHint')}</span>
          </div>
          <label class="setting-row">
            <span>{$tr('set.reduceMotion')}</span>
            <input type="checkbox" checked={$appSettings.a11yReduceMotion} onchange={(e) => updateAppSetting('a11yReduceMotion', e.currentTarget.checked)} />
          </label>
          <div class="setting-row stacked">
            <span class="setting-row-sub">
              {$tr('set.reduceMotionHint')}
            </span>
          </div>
        </div>

        <div class="settings-section" id="settings-section-workspace">
          <span class="settings-label">{$tr('settings.workspace')}</span>
          <div class="setting-row stacked">
            <span class="setting-row-sub">
              {$tr('set.workspaceHint')}
            </span>
          </div>
          <button class="settings-action" onclick={exportWorkspace}>{$tr('set.exportWs')}</button>
          <button class="settings-action" onclick={pickWorkspaceFile}>{$tr('set.importWs')}</button>
          <input
            bind:this={workspaceFileInput}
            type="file"
            accept=".json,application/json"
            style="display:none"
            onchange={onWorkspaceFile}
          />
          {#if workspaceMsg}<span class="workspace-msg">{workspaceMsg}</span>{/if}
        </div>

        <div class="settings-section" id="settings-section-privacy">
          <span class="settings-label">{$tr('settings.privacy')}</span>
          <label class="setting-row">
            <span>{$tr('set.telemetry')}</span>
            <input type="checkbox" checked={$appSettings.telemetryEnabled} onchange={(e) => updateAppSetting('telemetryEnabled', e.currentTarget.checked)} />
          </label>
          <button class="settings-action" onclick={() => { clearHfHubToken(); settingsOpen = false; }}>{$tr('set.clearHfToken')}</button>
          <button class="settings-action danger" onclick={() => (confirmingClear = true)}>{$tr('set.clearAll')}</button>
        </div>

        <div class="settings-section" id="settings-section-about">
          <span class="settings-label">{$tr('settings.about')}</span>
          <div class="setting-row">
            <span>{$tr('set.version')}</span>
            <span class="version-label">v{APP_VERSION}</span>
          </div>
          <!-- Update check is desktop-only — the web app updates itself on reload. -->
          {#if isDesktop}
            <div class="setting-row">
              <span>{$tr('set.checkUpdates')}</span>
              <button class="settings-action" onclick={checkForUpdates} disabled={updateStatus === 'checking'}>
                {#if updateStatus === 'checking'}{$tr('set.checking')}
                {:else if updateStatus === 'uptodate'}✓ {$tr('set.upToDate')}
                {:else if updateStatus === 'available'}↑ v{latestVersion} {$tr('set.available')}
                {:else if updateStatus === 'error'}× {$tr('set.checkFailed')}
                {:else}{$tr('set.checkNow')}
                {/if}
              </button>
            </div>
            {#if updateStatus === 'available' && latestVersion}
              <div class="setting-row stacked">
                <a class="update-link" href="https://convertflow.live#download" target="_blank" rel="noopener noreferrer">
                  {$tr('set.downloadUpdate')} v{latestVersion} →
                </a>
              </div>
            {/if}
          {/if}
          <div class="setting-row stacked">
            <a class="about-link" href="https://convertflow.live" target="_blank" rel="noopener noreferrer">convertflow.live</a>
            <a class="about-link" href="https://convertflow.live/help" target="_blank" rel="noopener noreferrer">{$tr('set.documentation')}</a>
            <a class="about-link" href="https://convertflow.live/about" target="_blank" rel="noopener noreferrer">{$tr('set.aboutLink')}</a>
          </div>
        </div>

        <div class="settings-section" id="settings-section-support">
          <span class="settings-label">{$tr('settings.support')}</span>
          <div class="setting-row stacked">
            <a class="about-link" href="mailto:support@quakkainfo.com?subject=Sponsor a feature">{$tr('set.sponsorFeature')} →</a>
            <a class="about-link" href="mailto:support@quakkainfo.com?subject=Bug report">{$tr('set.reportBug')} →</a>
            <button class="about-link-btn" onclick={() => openExternal('https://convertflow.live/support')}>{$tr('set.visitSupportPage')} →</button>
          </div>
        </div>
        </div>
        <!-- Pinned: always visible regardless of which section is in view -->
        <footer class="settings-footer">
          <button class="settings-coffee-btn" onclick={() => openExternal('https://buymeacoffee.com/abhijathkat')} title={$tr('set.coffeeTitle')}>
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 6h8v4a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6Z"/>
              <path d="M11 7h1.5a1.5 1.5 0 0 1 0 3H11"/>
              <path d="M5 2v2M7 2v2M9 2v2"/>
            </svg>
            <span>{$tr('set.coffee')}</span>
          </button>
        </footer>
      </div>
    {/if}

    {#if confirmingClear}
      <div class="confirm-overlay" role="dialog" aria-modal="true" aria-label={$tr('set.confirmClearLabel')}>
        <div class="confirm-box">
          <p class="confirm-title">{$tr('set.clearAllTitle')}</p>
          <p class="confirm-sub">{$tr('set.clearAllSub')}</p>
          <div class="confirm-actions">
            <button class="confirm-btn danger" onclick={confirmClearAll}>{$tr('set.clearEverything')}</button>
            <button class="confirm-btn" onclick={() => (confirmingClear = false)}>{$tr('set.cancel')}</button>
          </div>
        </div>
      </div>
    {/if}

    {#if confirmingImport}
      <div class="confirm-overlay" role="dialog" aria-modal="true" aria-label={$tr('set.confirmImportLabel')}>
        <div class="confirm-box">
          <p class="confirm-title">{$tr('set.importWsTitle')}</p>
          <p class="confirm-sub">{$tr('set.importWsSubPrefix')} <strong>{confirmingImport.name}</strong> {$tr('set.importWsSubSuffix')}</p>
          <div class="confirm-actions">
            <button class="confirm-btn danger" onclick={confirmImportWorkspace}>{$tr('set.replaceImport')}</button>
            <button class="confirm-btn" onclick={() => (confirmingImport = null)}>{$tr('set.cancel')}</button>
          </div>
        </div>
      </div>
    {/if}
  </div>
  {/snippet}
</TopBar>
{#if inData}
  <div class="subtabs tools-chrome">
    <div class="data-tabs" role="tablist" tabindex="-1" aria-label="Data workspaces" onkeydown={handleSubArrows}>
      {#each SUB_DEFS as td (td.key)}
        <button role="tab" id="tab-{td.key}" aria-selected={activeTab === td.key} aria-controls="panel-{td.key}" tabindex={activeTab === td.key ? 0 : -1} class:active={activeTab === td.key} onclick={() => setTab(td.key)} title="{$tr('tab.' + td.key)} ({td.kbd()})">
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
    border-radius: 4px;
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
    border-radius: 4px;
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
    border-radius: 4px;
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

  .settings-popover {
    position: absolute;
    top: calc(100% + 4px);
    /* Logical inset so the popover anchors to the correct edge in both LTR and
       RTL (Arabic) instead of overflowing off-screen. */
    inset-inline-end: 0;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--cf-radius-16);
    padding: 0;
    width: min(470px, calc(100vw - 24px));
    max-height: 70vh;
    z-index: 200;
    box-shadow: var(--cf-elevation-3);
    display: grid;
    grid-template-columns: 116px minmax(0, 1fr);
    grid-template-rows: 1fr auto;
    overflow: hidden;
  }

  .settings-nav {
    grid-column: 1;
    grid-row: 1 / span 2;
    display: flex;
    flex-direction: column;
    padding: 8px 0;
    background: color-mix(in srgb, var(--bg) 70%, var(--surface));
    border-right: 1px solid var(--border);
    overflow-y: auto;
  }
  .settings-nav-btn {
    background: none;
    border: none;
    text-align: left;
    padding: 6px 14px;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink-dim);
    cursor: pointer;
    border-left: 2px solid transparent;
    transition: color 0.1s, border-color 0.1s, background 0.1s;
  }
  .settings-nav-btn:hover {
    color: var(--ink);
    background: color-mix(in srgb, var(--accent) 6%, transparent);
  }
  .settings-nav-btn.active {
    color: var(--accent);
    border-left-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }

  .settings-content {
    overflow-wrap: anywhere;
    grid-column: 2;
    grid-row: 1;
    overflow-y: auto;
    padding: 8px 0;
  }

  .settings-footer {
    grid-column: 2;
    grid-row: 2;
    padding: 8px 12px;
    border-top: 1px solid var(--border);
    background: var(--surface);
    display: flex;
    justify-content: stretch;
  }
  .settings-coffee-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    /* Filled accent CTA with guaranteed-contrast text (accent-ink), so the
       label is always readable rather than accent-on-accent. */
    background: var(--accent);
    border: 1px solid var(--accent);
    color: var(--accent-ink);
    border-radius: 3px;
    padding: 6px 12px;
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 0.1s;
  }
  .settings-coffee-btn:hover {
    opacity: 0.88;
  }

  @media (max-width: 600px) {
    .settings-popover {
      position: fixed;
      top: auto;
      bottom: 0;
      left: 0;
      right: 0;
      width: 100%;
      max-height: 80vh;
      border-radius: 4px 4px 0 0;
      border-bottom: none;
      grid-template-columns: 1fr;
      grid-template-rows: auto 1fr auto;
    }
    .settings-nav {
      grid-column: 1;
      grid-row: 1;
      flex-direction: row;
      overflow-x: auto;
      overflow-y: hidden;
      border-right: none;
      border-bottom: 1px solid var(--border);
      padding: 4px;
    }
    .settings-nav-btn {
      border-left: none;
      border-bottom: 2px solid transparent;
      white-space: nowrap;
    }
    .settings-nav-btn.active {
      border-left-color: transparent;
      border-bottom-color: var(--accent);
    }
    .settings-content { grid-column: 1; grid-row: 2; }
    .settings-footer  { grid-column: 1; grid-row: 3; }
  }

  .settings-section {
    display: flex;
    flex-direction: column;
    padding: 4px 0 8px;
    border-bottom: 1px solid var(--border);
  }
  .settings-section:last-of-type { border-bottom: none; }

  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 5px 12px;
    font-size: 12px;
    color: var(--ink-dim);
    gap: 8px;
  }
  .setting-row span { color: var(--ink); }
  .number-input {
    width: 70px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 2px 6px;
    color: var(--ink);
    font-family: inherit;
    font-size: 12px;
    text-align: right;
  }
  .select-input {
    min-width: 0;
    flex: 1;
    max-width: 150px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 2px 6px;
    color: var(--ink);
    font-family: inherit;
    font-size: 11px;
  }
  .setting-row.stacked { flex-direction: column; align-items: stretch; gap: 4px; }
  .setting-row-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .setting-row-header span { color: var(--ink); }
  .two-selects { display: flex; gap: 6px; }
  .two-selects .select-input { flex: 1; max-width: none; }
  .font-preview {
    padding: 4px 8px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 3px;
    color: var(--ink);
    font-family: var(--font-mono, ui-monospace, monospace);
    line-height: 1.4;
    white-space: nowrap;
    overflow-x: auto;
  }
  .font-preview .tk-punct { color: var(--ink-dim); }
  .font-preview .tk-key { color: var(--accent); }
  .font-preview .tk-str { color: var(--ok); }

  .workspace-msg {
    font-size: 11px;
    color: var(--ink-dim);
    padding: 2px 12px;
  }
  .settings-action {
    background: none;
    border: none;
    text-align: left;
    padding: 6px 12px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink-dim);
  }
  .settings-action:hover { background: var(--bg); color: var(--ink); }
  .settings-action.danger { color: var(--err); }
  .settings-action.danger:hover { background: color-mix(in srgb, var(--err) 12%, transparent); }

  .confirm-overlay {
    position: fixed; inset: 0; z-index: 500;
    background: rgba(0, 0, 0, 0.6);
    display: flex; align-items: center; justify-content: center;
  }
  .confirm-box {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 20px 24px;
    max-width: 400px;
  }

  @media (max-width: 480px) {
    .confirm-box {
      width: calc(100vw - 32px);
      padding: 16px;
    }
  }

  .confirm-title { font-size: 14px; font-weight: 700; color: var(--ink); margin: 0 0 8px; }
  .confirm-sub { font-size: 12px; color: var(--ink-dim); margin: 0 0 16px; line-height: 1.5; }
  .confirm-actions { display: flex; gap: 8px; justify-content: flex-end; }
  .confirm-btn {
    background: none;
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 4px 12px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink-dim);
  }
  .confirm-btn:hover { color: var(--ink); border-color: var(--ink-dim); }
  .confirm-btn.danger { color: var(--err); border-color: var(--err); }
  .confirm-btn.danger:hover { background: color-mix(in srgb, var(--err) 14%, transparent); }

  .settings-label {
    font-size: 10px;
    font-weight: 700;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 0 12px 4px;
  }

  .setting-row-sub {
    font-size: 11px;
    color: var(--ink-dim);
    line-height: 1.4;
  }

  .theme-list {
    display: flex;
    flex-direction: column;
    max-height: 280px;
    overflow-y: auto;
  }

  .theme-row {
    display: flex;
    align-items: center;
    gap: 8px;
    background: none;
    border: none;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink-dim);
    padding: 5px 12px;
    text-align: left;
    transition: background 0.1s;
  }
  .theme-row:hover { background: var(--bg); color: var(--ink); }
  .theme-row.active { color: var(--ink); font-weight: 600; }

  .swatch {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  /* ── Appearance: theme mode button group ──────────────────────────────── */
  .theme-mode-group {
    display: inline-flex;
    gap: 0;
    border: 1px solid var(--border);
    border-radius: 3px;
    overflow: hidden;
  }
  .theme-mode-btn {
    background: none;
    border: none;
    padding: 4px 10px;
    font-family: inherit;
    font-size: 11px;
    color: var(--ink-dim);
    cursor: pointer;
    border-right: 1px solid var(--border);
    text-transform: lowercase;
  }
  .theme-mode-btn:last-child { border-right: none; }
  .theme-mode-btn:hover { color: var(--ink); background: color-mix(in srgb, var(--accent) 8%, transparent); }
  .theme-mode-btn.active { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); font-weight: 500; }

  /* ── About section ────────────────────────────────────────────────────── */
  .version-label {
    font-family: var(--font-mono, ui-monospace, monospace);
    color: var(--ink-dim);
    font-size: 11px;
  }
  .update-link {
    font-size: 12px;
    color: var(--accent);
    text-decoration: none;
  }
  .update-link:hover { text-decoration: underline; }
  .about-link {
    font-size: 11px;
    color: var(--ink-dim);
    text-decoration: none;
    padding: 2px 0;
  }
  .about-link:hover { color: var(--accent); }
  .about-link-btn {
    background: none;
    border: none;
    padding: 2px 0;
    cursor: pointer;
    font-family: inherit;
    font-size: 11px;
    color: var(--ink-dim);
    text-align: left;
    text-decoration: none;
  }
  .about-link-btn:hover { color: var(--accent); }
  .settings-action:disabled { opacity: 0.5; cursor: wait; }

  .key-input {
    width: 100%;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 4px 8px;
    color: var(--ink);
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 11px;
    outline: none;
    box-sizing: border-box;
  }
  .key-input:focus { border-color: var(--accent); }
  .key-input::placeholder { color: var(--muted); }

  .key-hint {
    font-size: 10px;
    color: var(--muted);
    font-weight: 400;
    letter-spacing: 0;
  }
</style>
