<script lang="ts">
  import DataOptionsToggle from './DataOptionsToggle.svelte';
  import DataIcon from './DataIcon.svelte';
  import { convertState } from '../stores/convertState';
  import type { ExportFormat } from '../stores/convertState';
  import presetsJson from '../data/presets.json';
  import { setToolInput } from '../stores/utilitiesState';
  import { openTool } from '../stores/toolkitState';
  import { setTab, pushFinetuneProvider, magpieDialogOpen } from '../stores/shellState';
  import { appSettings } from '../stores/appSettings';
  import { t as tr } from '../lib/i18n';

  function openInUtilities() {
    const content = $convertState.editorContent ?? '';
    if (content) {
      setToolInput('json-validator', content);
      setToolInput('token-analyzer', content);
      setToolInput('token-estimator', content);
      setToolInput('duplicate-detector', content);
    }
    openTool('json-validator');
  }

  interface Props {
    oncopy?: () => void;
    ondownload?: () => void;
    ondownloadzip?: () => void;
    onopeneditor?: () => void;
    datasetFileCount?: number;
    onpresetchange?: (presetId: string) => void;
    copyFeedback?: string;
    onimporttoggle?: () => void;
    onformatchange?: (id: ExportFormat) => void;
    onhfpush?: () => void;
    onstatstoggle?: () => void;
    statsOpen?: boolean;
    // Content translation (opt-in via Settings → Language). Only shown when enabled.
    showTranslate?: boolean;
    translating?: boolean;
    translateProgress?: number;
    ontranslate?: () => void;
  }

  let { oncopy, ondownload, ondownloadzip, onopeneditor, datasetFileCount = 0, onpresetchange, copyFeedback = '', onimporttoggle, onformatchange, onhfpush, onstatstoggle, statsOpen = false, showTranslate = false, translating = false, translateProgress = 0, ontranslate }: Props = $props();

  // Push dropdown state
  let pushMenuOpen = $state(false);
  let pushMenuEl = $state<HTMLDivElement | undefined>();

  function openPushMenu(e: MouseEvent) {
    e.stopPropagation();
    pushMenuOpen = !pushMenuOpen;
  }

  function closePushMenu() {
    pushMenuOpen = false;
  }

  function handlePushOutsideClick(e: MouseEvent) {
    if (pushMenuEl && !pushMenuEl.contains(e.target as Node)) {
      pushMenuOpen = false;
    }
  }


  // ── Format tab definitions ────────────────────────────────────────────────

  interface FormatDef {
    id: ExportFormat;
    label: string;
    title: string;
  }

  const formats: FormatDef[] = [
    { id: 'jsonl',    label: 'JSONL',      title: 'One JSON object per line — OpenAI fine-tuning format' },
    { id: 'json',     label: 'JSON',       title: 'Pretty-printed JSON array' },
    { id: 'csv',      label: 'CSV',        title: 'Flat CSV — one row per message, opens in Excel' },
    { id: 'tsv',      label: 'TSV',        title: 'Tab-separated values — universal tabular format' },
    { id: 'parquet',  label: 'Parquet',    title: 'Apache Parquet — HuggingFace datasets compatible' },
    { id: 'md',       label: 'Markdown',   title: 'Conversations formatted as readable Markdown' },
    { id: 'txt',      label: 'TXT',        title: 'Plain text — message content only, no JSON structure' },
    { id: 'alpaca',   label: 'Alpaca',     title: 'Alpaca JSONL — instruction/input/output format' },
    { id: 'sharegpt', label: 'ShareGPT',   title: 'ShareGPT JSONL — conversations [{from, value}] format' },
  ];

  // ── Derived state ─────────────────────────────────────────────────────────

  let fmt = $derived($convertState.exportFormat);
  let hasContent = $derived($convertState.lineCount > 0);
  let isBinary = $derived(fmt === 'parquet');
  let advancedOn = $derived($appSettings.advancedFeaturesEnabled);
  let presetLocked = $derived(advancedOn && hasContent && !$convertState.presetUnlocked);
  let prepLocked = $derived(advancedOn && hasContent && !$convertState.prepUnlocked);
  let confirmingUnlock = $state(false);
  let autoLockSecondsLeft = $state(0);

  let autoLockInterval: ReturnType<typeof setInterval> | undefined;

  function clearAutoLockTimer() {
    if (autoLockInterval) { clearInterval(autoLockInterval); autoLockInterval = undefined; }
    autoLockSecondsLeft = 0;
  }

  function startAutoLockTimer() {
    clearAutoLockTimer();
    const total = Math.max(0, $appSettings.presetAutoLockSeconds);
    if (total === 0) return; // user set it to 0 → never auto-lock
    autoLockSecondsLeft = total;
    autoLockInterval = setInterval(() => {
      autoLockSecondsLeft -= 1;
      if (autoLockSecondsLeft <= 0) {
        clearAutoLockTimer();
        // Auto-lock back to the model that generated the current output.
        // Bumping presetSelectVersion forces the dropdown to repaint with
        // convertState.presetId (the source of truth), discarding any
        // in-flight selection the user made but didn't confirm.
        convertState.update(s => ({
          ...s,
          presetUnlocked: false,
          presetSelectVersion: s.presetSelectVersion + 1,
        }));
      }
    }, 1000);
  }

  // Auto-lock while unlocked (advanced mode only). Clears if the user
  // manually locks, the dataset is cleared, or advanced is turned off.
  $effect(() => {
    if (advancedOn && $convertState.presetUnlocked && hasContent) {
      startAutoLockTimer();
    } else {
      clearAutoLockTimer();
    }
    return () => clearAutoLockTimer();
  });

  function requestUnlockOrLock() {
    if (presetLocked) {
      if ($appSettings.skipLockConfirmation) {
        convertState.update(s => ({ ...s, presetUnlocked: true }));
      } else {
        confirmingUnlock = true;
      }
    } else {
      // Re-lock instantly; no confirmation needed for re-locking.
      convertState.update(s => ({ ...s, presetUnlocked: false }));
    }
  }

  function confirmUnlock() {
    convertState.update(s => ({ ...s, presetUnlocked: true }));
    confirmingUnlock = false;
  }

  function cancelUnlock() {
    confirmingUnlock = false;
  }

  function pick(id: ExportFormat, e: MouseEvent) {
    (e.currentTarget as HTMLElement).blur();
    if (onformatchange) {
      onformatchange(id);
    } else {
      convertState.update(s => ({ ...s, exportFormat: id }));
    }
  }

  // ── Preset picker (inline, same logic as ConvertPresetBar) ─────────────────

  let dropdownOpen = $state(false);
  let dropdownEl: HTMLDivElement | undefined = $state();

  let preset = $derived(presetsJson.find(p => p.id === $convertState.presetId) ?? presetsJson[0]);
  let daysSinceVerified = $derived(
    preset ? Math.floor((Date.now() - new Date(preset.lastVerified).getTime()) / 86400000) : 0
  );
  let isStale = $derived(daysSinceVerified > 60);

  const providerLabels: Record<string, string> = {
    openai: 'OpenAI', deepseek: 'DeepSeek', ibm: 'IBM', bigcode: 'BigCode',
    xai: 'xAI', tii: 'TII', '01ai': '01.AI',
  };
  const providers = [...new Set(presetsJson.map(p => p.provider))];
  function presetsForProvider(provider: string) {
    return presetsJson.filter(p => p.provider === provider);
  }

  let selectedProvider = $derived(preset?.provider ?? providers[0]);
  let modelsForSelected = $derived(presetsForProvider(selectedProvider));

  function selectPreset(id: string) {
    convertState.update(s => ({ ...s, presetId: id }));
    onpresetchange?.(id);
    dropdownOpen = false;
  }

  function onProviderChange(provider: string) {
    const first = presetsForProvider(provider)[0];
    if (first) selectPreset(first.id);
  }

  function toggleDropdown(e: MouseEvent) {
    e.stopPropagation();
    dropdownOpen = !dropdownOpen;
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') dropdownOpen = false;
  }

  function handleOutsideClick(e: MouseEvent) {
    if (dropdownEl && !dropdownEl.contains(e.target as Node)) {
      dropdownOpen = false;
    }
  }

  // ── Format settings ───────────────────────────────────────────────────────

  let settings = $derived($convertState.formatSettings);

  function updateSetting<K extends keyof typeof $convertState.formatSettings>(
    format: K,
    key: string,
    value: unknown
  ) {
    convertState.update(s => ({
      ...s,
      formatSettings: {
        ...s.formatSettings,
        [format]: { ...s.formatSettings[format], [key]: value },
      },
    }));
  }

</script>

<svelte:window onkeydown={handleKeydown} onclick={(e) => { handleOutsideClick(e); handlePushOutsideClick(e); }} />

<!-- Row 1: Format tabs + copy/download actions -->
<div class="toolbar-row toolbar-tabs">
  <div class="format-tabs" role="tablist" aria-label="Export format">
    {#each formats as f}
      <button
        role="tab"
        aria-selected={fmt === f.id}
        class:active={fmt === f.id}
        onclick={(e) => pick(f.id, e)}
        title={f.title}
      >{f.label}</button>
    {/each}
  </div>

  <!-- Button hierarchy: filled = primary entry action, outlined = secondary
       actions, ghost = tertiary navigation. Thin separators split the groups:
       get-data-in | synthesize/push | get-data-out. -->
  <div class="actions">
    <button class="import-btn" onclick={onimporttoggle} title="Import files — single, multiple, or a folder"><DataIcon name="upload" /> {$tr('toolbar.import')}</button>
    <button onclick={onopeneditor} disabled={!hasContent} class="editor-btn" title="Edit current content in Data Editor tab (⌥3)"><DataIcon name="pen" /> {$tr('tab.editor')}</button>
    <button onclick={openInUtilities} disabled={!$convertState.editorContent?.trim()} class="utilities-btn" title="Analyze content in Utilities tab"><DataIcon name="grid" /> {$tr('tab.utilities')}</button>
    <span class="group-sep" aria-hidden="true"></span>
    <!-- Generate: Magpie local-LLM synthesis -->
    <button
      class="generate-btn"
      onclick={() => magpieDialogOpen.set(true)}
      title="Generate synthetic data with local LLM (Magpie)"
    ><DataIcon name="sparkles" /> {$tr('toolbar.generate')}</button>
    {#if showTranslate}
      <button class="generate-btn" onclick={ontranslate} disabled={translating} title="Translate editor content into the selected language (local model, downloaded on first use)">
        {#if translating}
          {$tr('action.translating')}{translateProgress > 0 && translateProgress < 100 ? ` ${translateProgress}%` : ''}
        {:else}
          {$tr('action.translate')}
        {/if}
      </button>
    {/if}
    <!-- Push dropdown: HF Hub / OpenAI / Anthropic -->
    <div class="push-wrap" bind:this={pushMenuEl}>
      <button
        class="push-btn"
        disabled={!hasContent}
        onclick={openPushMenu}
        title="Push dataset to a fine-tune API"
        aria-haspopup="true"
        aria-expanded={pushMenuOpen}
      ><DataIcon name="cloud" /> {$tr('toolbar.push')}</button>
      {#if pushMenuOpen}
        <div class="push-menu" role="menu">
          <button class="push-menu-item" role="menuitem" onclick={() => { onhfpush?.(); closePushMenu(); }}>
            {$tr('push.hfHub')}
          </button>
          <button class="push-menu-item" role="menuitem" onclick={() => { pushFinetuneProvider.set('openai'); closePushMenu(); }}>
            {$tr('push.openai')}
          </button>
          <button class="push-menu-item" role="menuitem" onclick={() => { pushFinetuneProvider.set('anthropic'); closePushMenu(); }}>
            {$tr('push.anthropic')}
          </button>
        </div>
      {/if}
    </div>
    <span class="group-sep" aria-hidden="true"></span>
    {#if !isBinary}
      <button
        onclick={oncopy}
        disabled={!hasContent}
        class:ok={!!copyFeedback}
        title="Copy to clipboard"
      ><DataIcon name="copy" /> {copyFeedback ? '✓ ' + $tr('toolbar.copied') : $tr('toolbar.copy')}</button>
    {/if}
    {#if datasetFileCount > 1}
      <button onclick={ondownload} disabled={!hasContent} title="Download combined file"><DataIcon name="download" /> {$tr('toolbar.combined')}</button>
      <button onclick={ondownloadzip} disabled={!hasContent} title="Download individual files as zip"><DataIcon name="download" /> {$tr('toolbar.zip')}</button>
    {:else}
      <button onclick={ondownload} disabled={!hasContent} title="Download file"><DataIcon name="download" /> {$tr('toolbar.download')}</button>
    {/if}
  </div>
</div>

<DataOptionsToggle summary={formats.find(f => f.id === fmt)?.label ?? fmt} />

<!-- Row 2: Dynamic settings/info zone per format -->
<div class="format-settings" class:conversation={fmt === 'jsonl'} class:with-prep={['jsonl','alpaca','sharegpt'].includes(fmt)}>
  <div class="toolbar-row toolbar-info">
    {#if fmt === 'jsonl'}
      <div class="info-left">
        {#key $convertState.presetSelectVersion}
          <label class="setting-field provider-field">
            <span>{$tr('jsonl.provider')}</span>
            <select
              class="setting-select preset-provider"
              class:locked={presetLocked}
              value={selectedProvider}
              onchange={(e) => onProviderChange(e.currentTarget.value)}
              aria-label="Select provider"
              disabled={presetLocked}
              title={presetLocked ? 'Locked — click the lock icon to unlock' : 'Select provider'}
            >
              {#each providers as provider (provider)}
                <option value={provider}>{providerLabels[provider] ?? provider.charAt(0).toUpperCase() + provider.slice(1)}</option>
              {/each}
            </select>
          </label>
          <label class="setting-field model-field">
            <span>{$tr('jsonl.model')}</span>
            <select
              class="setting-select preset-model"
              class:locked={presetLocked}
              value={$convertState.presetId}
              onchange={(e) => selectPreset(e.currentTarget.value)}
              aria-label="Select model"
              disabled={presetLocked}
              title={presetLocked ? 'Locked — click the lock icon to unlock' : 'Select model'}
            >
              {#each modelsForSelected as p (p.id)}
                <option value={p.id}>{p.name} — {p.pricing.trainingPerMTokens > 0 ? `$${p.pricing.trainingPerMTokens}/M train` : 'no hosted training'}</option>
              {/each}
            </select>
          </label>
        {/key}
        {#if advancedOn && hasContent}
          <button
            type="button"
            class="lock-btn"
            class:locked={presetLocked}
            class:unlocked={!presetLocked}
            onclick={requestUnlockOrLock}
            title={presetLocked ? 'Locked — click to unlock provider/model (with confirmation)' : `Unlocked — auto-locks in ${autoLockSecondsLeft}s. Click to re-lock now.`}
            aria-label={presetLocked ? 'Unlock provider and model' : 'Re-lock provider and model'}
          >
            {#if presetLocked}
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="7" width="10" height="7" rx="1"/>
                <path d="M5 7V5a3 3 0 0 1 6 0v2"/>
              </svg>
            {:else}
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="7" width="10" height="7" rx="1"/>
                <path d="M5 7V5a3 3 0 0 1 5.4-1.8"/>
              </svg>
            {/if}
          </button>
          {#if !presetLocked && autoLockSecondsLeft > 0}
            <span class="lock-countdown" title="Auto-locks after {$appSettings.presetAutoLockSeconds} seconds of inactivity">{autoLockSecondsLeft}s</span>
          {/if}
        {/if}
      </div>
      {#if isStale}
        <span class="info-sep">·</span>
        <span class="warn" title="Pricing may have changed — verify before relying on cost estimates"><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-right:3px"><path d="M8 2L1.5 13h13L8 2Z"/><line x1="8" y1="6" x2="8" y2="9.5"/><circle cx="8" cy="11.5" r="0.6" fill="currentColor" stroke="none"/></svg>verify</span>
      {/if}

    {:else if fmt === 'json'}
      <span class="info-text dim">{$tr('fmt.indent')}</span>
      <select class="setting-select" value={settings.json.indent} onchange={e => updateSetting('json', 'indent', Number(e.currentTarget.value))}>
        <option value={2}>{$tr('fmt.spaces2')}</option>
        <option value={4}>{$tr('fmt.spaces4')}</option>
        <option value={0}>{$tr('fmt.minified')}</option>
      </select>

    {:else if fmt === 'csv'}
      <select class="setting-select" value={settings.csv.delimiter} onchange={e => updateSetting('csv', 'delimiter', e.currentTarget.value)}>
        <option value=",">{$tr('fmt.comma')}</option>
        <option value={'\t'}>{$tr('fmt.tab')}</option>
        <option value="|">{$tr('fmt.pipe')}</option>
        <option value=";">{$tr('fmt.semicolon')}</option>
      </select>
      <span class="info-sep">·</span>
      <label class="inline-toggle">
        <input type="checkbox" checked={settings.csv.header} onchange={e => updateSetting('csv', 'header', e.currentTarget.checked)} />
        <span>{$tr('fmt.headerRow')}</span>
      </label>

    {:else if fmt === 'tsv'}
      <select class="setting-select" value={settings.tsv.delimiter} onchange={e => updateSetting('tsv', 'delimiter', e.currentTarget.value)}>
        <option value={'\t'}>{$tr('fmt.tab')}</option>
        <option value=",">{$tr('fmt.comma')}</option>
        <option value="|">{$tr('fmt.pipe')}</option>
        <option value=";">{$tr('fmt.semicolon')}</option>
      </select>
      <span class="info-sep">·</span>
      <label class="inline-toggle">
        <input type="checkbox" checked={settings.tsv.header} onchange={e => updateSetting('tsv', 'header', e.currentTarget.checked)} />
        <span>{$tr('fmt.headerRow')}</span>
      </label>

    {:else if fmt === 'parquet'}
      <span class="info-text dim">{$tr('fmt.compression')}</span>
      <select class="setting-select" value={settings.parquet.compression} onchange={e => updateSetting('parquet', 'compression', e.currentTarget.value)}>
        <option value="snappy">snappy</option>
        <option value="gzip">gzip</option>
        <option value="uncompressed">{$tr('fmt.none')}</option>
      </select>
      <span class="info-sep">·</span>
      <span class="info-text dim">{$tr('fmt.hfCompatible')}</span>

    {:else if fmt === 'md'}
      <select class="setting-select" value={settings.md.headingLevel} onchange={e => updateSetting('md', 'headingLevel', Number(e.currentTarget.value))}>
        <option value={2}>## {$tr('fmt.heading')}</option>
        <option value={3}>### {$tr('fmt.heading')}</option>
      </select>
      <span class="info-sep">·</span>
      <select class="setting-select" value={settings.md.separator} onchange={e => updateSetting('md', 'separator', e.currentTarget.value)}>
        <option value="---">--- {$tr('fmt.separator')}</option>
        <option value="===">=== {$tr('fmt.separator')}</option>
      </select>

    {:else if fmt === 'txt'}
      <span class="info-text dim">{$tr('fmt.rolePrefix')}</span>
      <select class="setting-select" value={settings.txt.rolePrefix} onchange={e => updateSetting('txt', 'rolePrefix', e.currentTarget.value)}>
        <option value="bracket">[ROLE]</option>
        <option value="colon">Role:</option>
        <option value="upper">ROLE:</option>
      </select>

    {:else if fmt === 'alpaca'}
      <span class="info-text dim">{$tr('fmt.system')}</span>
      <select class="setting-select" value={settings.alpaca.systemAs} onchange={e => updateSetting('alpaca', 'systemAs', e.currentTarget.value)}>
        <option value="input">{$tr('fmt.asInput')}</option>
        <option value="ignore">{$tr('fmt.ignore')}</option>
      </select>
      <span class="info-sep">·</span>
      <label class="inline-toggle">
        <input type="checkbox" checked={settings.alpaca.splitMultiTurn} onchange={e => updateSetting('alpaca', 'splitMultiTurn', e.currentTarget.checked)} />
        <span>{$tr('fmt.splitMultiTurn')}</span>
      </label>

    {:else if fmt === 'sharegpt'}
      <span class="info-text dim">{$tr('fmt.roles')}</span>
      <select
        class="setting-select"
        value={`${settings.sharegpt.roleHuman}+${settings.sharegpt.roleAssistant}`}
        onchange={e => {
          const [h, a] = e.currentTarget.value.split('+');
          updateSetting('sharegpt', 'roleHuman', h);
          updateSetting('sharegpt', 'roleAssistant', a);
        }}
      >
        <option value="human+gpt">human + gpt</option>
        <option value="user+assistant">user + assistant</option>
      </select>
      <span class="info-sep">·</span>
      <label class="inline-toggle">
        <input type="checkbox" checked={settings.sharegpt.includeSystem} onchange={e => updateSetting('sharegpt', 'includeSystem', e.currentTarget.checked)} />
        <span>{$tr('fmt.systemTurns')}</span>
      </label>
    {/if}
  </div>

  <!-- Row 3: JSONL conversation settings (role rename, filter, system prompt) -->
  {#if fmt === 'jsonl'}
  <div class="toolbar-row toolbar-jsonl-settings">
    <label class="setting-field user-field">
      <span>{$tr('jsonl.user')}</span>
      <input
        class="role-input"
        class:input-locked={prepLocked}
        type="text"
        value={settings.jsonl.roleUser}
        placeholder="user"
        aria-label="User role name"
        disabled={prepLocked}
        title={prepLocked ? 'Locked — click the lock icon to unlock prep settings' : undefined}
        oninput={e => updateSetting('jsonl', 'roleUser', e.currentTarget.value || 'user')}
      />
    </label>
    <label class="setting-field assistant-field">
      <span>{$tr('jsonl.assistant')}</span>
      <input
        class="role-input"
        class:input-locked={prepLocked}
        type="text"
        value={settings.jsonl.roleAssistant}
        placeholder="assistant"
        aria-label="Assistant role name"
        disabled={prepLocked}
        title={prepLocked ? 'Locked — click the lock icon to unlock prep settings' : undefined}
        oninput={e => updateSetting('jsonl', 'roleAssistant', e.currentTarget.value || 'assistant')}
      />
    </label>
    <label class="inline-toggle" class:toggle-locked={prepLocked}>
      <input type="checkbox" checked={settings.jsonl.filterIncomplete} disabled={prepLocked} onchange={e => updateSetting('jsonl', 'filterIncomplete', e.currentTarget.checked)} />
      <span>{$tr('jsonl.filterIncomplete')}</span>
    </label>
    <label class="setting-field sys-field">
      <span>{$tr('jsonl.fallback')}</span>
      <input
        class="sys-input"
        class:input-locked={prepLocked}
        type="text"
        value={settings.jsonl.systemPrompt}
        placeholder={$tr('jsonl.sysPlaceholder')}
        aria-label="Default system prompt"
        disabled={prepLocked}
        title={prepLocked ? 'Locked — click the lock icon to unlock prep settings' : undefined}
        oninput={e => updateSetting('jsonl', 'systemPrompt', e.currentTarget.value)}
      />
    </label>
  </div>
  {/if}
</div>

{#if confirmingUnlock}
  <div class="unlock-overlay" role="dialog" aria-modal="true" aria-labelledby="unlock-dialog-title">
    <div class="unlock-box">
      <p class="unlock-title" id="unlock-dialog-title">{$tr('unlock.title')}</p>
      <p class="unlock-sub">{$tr('unlock.sub')}</p>
      <div class="unlock-actions">
        <button class="unlock-btn unlock-danger" onclick={confirmUnlock}>{$tr('unlock.unlock')}</button>
        <button class="unlock-btn" onclick={cancelUnlock}>{$tr('unlock.cancel')}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* ── Row shared ─────────────────────────────────────────────────────────── */
  .toolbar-row {
    display: flex;
    align-items: center;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    flex-wrap: wrap;
    row-gap: 4px;
  }

  /* ── Row 1: tabs + actions ──────────────────────────────────────────────── */
  .toolbar-tabs {
    min-height: 36px;
    justify-content: space-between;
    padding-right: 16px;
    position: relative;
    /* Above the row-2 info zone (z-index 20) so the Push dropdown, which opens
       downward from this row, isn't painted behind row 2. */
    z-index: 30;
  }

  .format-tabs {
    display: flex;
    align-items: stretch;
    flex-wrap: wrap;
    min-height: 36px;
  }

  .format-tabs button {
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    padding: 0 11px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink-dim);
    margin-bottom: -1px;
    transition: color 0.1s;
    white-space: nowrap;
    align-self: stretch;
    display: flex;
    align-items: center;
  }

  .format-tabs button:hover:not(:disabled) { color: var(--ink); }

  .format-tabs button.active {
    color: var(--ink);
    font-weight: 700;
  }


  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    padding: 4px 0;
  }

  /* Tier 2 — secondary actions: accent-tinted outline (default). */
  .actions button {
    background: none;
    border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
    border-radius: 2px;
    padding: 2px 8px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--accent);
  }

  .actions button:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 10%, transparent); border-color: var(--accent); }
  .actions button:disabled { opacity: 0.35; cursor: default; }

  /* Tier 1 — primary entry point: filled accent. */
  .actions button.import-btn {
    font-size: 13px;
    padding: 3px 10px;
    font-weight: 600;
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
  }
  .actions button.import-btn:hover:not(:disabled) { opacity: 0.85; background: var(--accent); }

  /* Tier 3 — ghost navigation (borderless, dim until hover). */
  .actions button.editor-btn,
  .actions button.utilities-btn {
    border-color: transparent;
    color: var(--ink-dim);
  }
  .actions button.editor-btn:hover:not(:disabled),
  .actions button.utilities-btn:hover:not(:disabled) {
    color: var(--ink);
    background: var(--border);
    border-color: transparent;
  }

  .actions button.ok { color: var(--ok); border-color: var(--ok); }
  .actions button.hf-btn { color: var(--syntax-key); border-color: color-mix(in srgb, var(--syntax-key) 40%, transparent); }
  .actions button.hf-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--syntax-key) 10%, transparent); }

  /* Thin divider between action groups (in | synth/push | out). */
  .group-sep {
    width: 1px;
    height: 16px;
    background: var(--border);
    flex-shrink: 0;
    margin: 0 2px;
  }
  .actions button.stats-btn { color: var(--syntax-key); border-color: color-mix(in srgb, var(--syntax-key) 40%, transparent); }
  .actions button.stats-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--syntax-key) 10%, transparent); }
  .actions button.stats-btn.active { background: color-mix(in srgb, var(--syntax-key) 18%, transparent); color: var(--syntax-key); border-color: var(--syntax-key); }

  /* ── Row 2: info zone ───────────────────────────────────────────────────── */
  .toolbar-info {
    min-height: 32px;
    padding: 4px 16px;
    gap: 8px;
    font-size: 12px;
    overflow: visible;
    position: relative;
    z-index: 20;
  }

  .info-sep {
    color: var(--muted);
    margin: 0 7px;
    user-select: none;
  }

  .info-text {
    color: var(--ink);
    white-space: nowrap;
  }

  .info-text.dim {
    color: var(--ink-dim);
  }

  .col {
    color: var(--syntax-key);
  }

  .warn {
    font-size: 12px;
    color: var(--warn);
    cursor: help;
  }

  /* Lock toggle button — identical styling to the Editor tab read-only btn.
     Icon-only, no border, no background. Red when locked, green when
     unlocked, with a tinted background only on hover. */
  .lock-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    border-radius: 2px;
    padding: 3px 6px;
    cursor: pointer;
    margin-left: 4px;
    transition: background 0.1s;
  }
  .lock-btn svg { flex-shrink: 0; }
  .lock-btn.locked { color: var(--err); }
  .lock-btn.locked:hover { background: color-mix(in srgb, var(--err) 12%, transparent); }
  .lock-btn.unlocked { color: var(--ok); }
  .lock-btn.unlocked:hover { background: color-mix(in srgb, var(--ok) 12%, transparent); }

  .lock-countdown {
    font-size: 11px;
    color: var(--ok);
    font-variant-numeric: tabular-nums;
    margin-left: 2px;
    cursor: help;
    min-width: 24px;
  }

  /* Disabled select while locked — clearly grayed out so the user sees it
     can't be edited until the lock is released. */
  .setting-select.locked,
  .setting-select:disabled {
    opacity: 0.45;
    color: var(--ink-dim) !important;
    background-color: color-mix(in srgb, var(--ink-dim) 8%, transparent) !important;
    cursor: not-allowed;
    border-color: var(--border);
  }

  /* Unlock confirmation modal */
  .unlock-overlay {
    position: fixed;
    inset: 0;
    z-index: 500;
    background: rgba(0, 0, 0, 0.6);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .unlock-box {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 4px);
    padding: 20px 24px;
    max-width: 460px;
    width: calc(100vw - 32px);
  }
  .unlock-title { font-size: 14px; font-weight: 700; color: var(--ink); margin: 0 0 8px; }
  .unlock-sub   { font-size: 12px; color: var(--ink-dim); margin: 0 0 16px; line-height: 1.5; }
  .unlock-actions { display: flex; gap: 8px; justify-content: flex-end; }
  .unlock-btn {
    background: none;
    border: 1px solid var(--border);
    border-radius: var(--r-s, 3px);
    padding: 4px 12px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink-dim);
  }
  .unlock-btn:hover { color: var(--ink); border-color: var(--ink-dim); }
  .unlock-btn.unlock-danger { color: var(--err); border-color: var(--err); }
  .unlock-btn.unlock-danger:hover { background: color-mix(in srgb, var(--err) 14%, transparent); }

  /* ── Inline preset picker ───────────────────────────────────────────────── */
  .info-left {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    position: relative;
  }

  .picker {
    display: flex;
    align-items: center;
    gap: 5px;
    background: none;
    border: none;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink);
    padding: 3px 5px;
    border-radius: 2px;
    white-space: nowrap;
  }

  .picker:hover,
  .picker.open {
    background: var(--border);
  }

  .dot {
    color: var(--accent);
    font-size: 9px;
  }

  .arrow {
    color: var(--ink-dim);
    font-size: 9px;
  }

  .dropdown {
    position: absolute;
    top: calc(100% + 3px);
    left: 0;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 3px);
    min-width: 280px;
    max-height: 320px;
    overflow-y: auto;
    z-index: 50;
    padding: 4px 0;
  }

  .provider-group {
    padding: 4px 0;
  }

  .provider-group + .provider-group {
    border-top: 1px solid var(--border);
  }

  .provider-label {
    display: block;
    padding: 4px 12px 2px;
    font-size: 11px;
    color: var(--muted);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .preset-option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 5px 12px;
    background: none;
    border: none;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink);
    text-align: left;
    gap: 12px;
  }

  .preset-option:hover { background: var(--border); }
  .preset-option.selected { color: var(--accent); }
  .preset-option.selected::before { content: '✓ '; }

  .option-name { flex: 1; }
  .option-price {
    font-size: 11px;
    color: var(--ink-dim);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  /* ── Inline settings controls ───────────────────────────────────────────── */
  .setting-select {
    appearance: none;
    -webkit-appearance: none;
    background: none;
    border: 1px solid var(--border);
    border-radius: 2px;
    color: var(--ink);
    font-family: inherit;
    font-size: 12px;
    padding: 1px 18px 1px 6px;
    cursor: pointer;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5' viewBox='0 0 8 5'%3E%3Cpath fill='%23a8a296' d='M0 0l4 5 4-5z'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 5px center;
  }

  .setting-select:hover {
    border-color: var(--ink-dim);
  }

  .setting-select option {
    background: var(--surface);
    color: var(--ink);
  }

  .inline-toggle {
    display: flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    font-size: 12px;
    color: var(--ink-dim);
    user-select: none;
  }

  .inline-toggle input[type='checkbox'] {
    accent-color: var(--accent);
    cursor: pointer;
    margin: 0;
    width: 12px;
    height: 12px;
  }

  /* ── Row 3: JSONL conversation settings ─────────────────────────────────── */
  .toolbar-jsonl-settings {
    min-height: 32px;
    padding: 4px 16px;
    gap: 8px;
    font-size: 12px;
    overflow: visible;
    position: relative;
    z-index: 15;
  }

  .toolbar-jsonl-settings .setting-field > span {
    color: var(--ink-dim);
    margin-right: 5px;
    white-space: nowrap;
  }

  .role-input {
    width: 80px;
    background: none;
    border: 1px solid var(--border);
    border-radius: 2px;
    color: var(--ink);
    font-family: inherit;
    font-size: 12px;
    padding: 1px 6px;
    outline: none;
  }

  .role-input:focus { border-color: var(--accent); }
  .role-input::placeholder { color: var(--muted); }

  /* Grayed-out locked state for text inputs — mirrors .setting-select.locked */
  .role-input.input-locked,
  .role-input:disabled,
  .sys-input.input-locked,
  .sys-input:disabled {
    opacity: 0.45;
    color: var(--ink-dim) !important;
    background-color: color-mix(in srgb, var(--ink-dim) 8%, transparent) !important;
    cursor: not-allowed;
    border-color: var(--border);
  }

  .toggle-locked {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .toggle-locked input[type='checkbox'] {
    cursor: not-allowed;
  }

  .sys-input {
    flex: 1;
    min-width: 0;
    background: none;
    border: 1px solid var(--border);
    border-radius: 2px;
    color: var(--ink);
    font-family: inherit;
    font-size: 12px;
    padding: 1px 6px;
    outline: none;
  }

  .sys-input:focus:not(:disabled) { border-color: var(--accent); }
  .sys-input::placeholder { color: var(--muted); font-style: italic; }

  /* ── Push dropdown ──────────────────────────────────────────────────────── */
  .push-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }
  .push-btn {
    background: none;
    border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
    border-radius: 2px;
    padding: 2px 8px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--accent);
  }
  .push-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 10%, transparent); border-color: var(--accent); }
  .push-btn:disabled { opacity: 0.35; cursor: default; }
  .push-menu {
    position: absolute;
    top: calc(100% + 3px);
    right: 0;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 3px);
    z-index: 50;
    min-width: 160px;
    padding: 2px 0;
    box-shadow: 0 4px 12px rgba(0,0,0,0.25);
  }
  .push-menu-item {
    width: 100%;
    background: none;
    border: none;
    padding: 6px 12px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--ink);
    text-align: left;
  }
  .push-menu-item:hover { background: var(--border); }

  /* ── Generate button ────────────────────────────────────────────────────── */
  .generate-btn {
    background: none;
    border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
    border-radius: 2px;
    padding: 2px 8px;
    cursor: pointer;
    font-family: inherit;
    font-size: 12px;
    color: var(--accent);
  }
  .generate-btn:hover { background: color-mix(in srgb, var(--accent) 10%, transparent); border-color: var(--accent); }
</style>
