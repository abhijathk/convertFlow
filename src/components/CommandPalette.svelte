<script lang="ts">
  import {t as tr} from '../lib/i18n';
  import { shellState, closePalette, dispatchPaletteAction, toggleTheme, setTab, paletteQuery } from '../stores/shellState';
  import { TOOL_META } from '../lib/toolkit/meta';
  import { openTool } from '../stores/toolkitState';
  import { convertState, type ExportFormat } from '../stores/convertState';
  import { chunkState, type ChunkStrategy } from '../stores/chunkState';
  import { toggleSplitPane, setSplitPaneFormat, toggleBottomPanel, setBottomPanelTab, openFile as editorOpenFile } from '../stores/editorState';
  import { shortcut, isMac } from '../lib/platform';

  let selectedIndex = $state(0);
  let query = $derived($paletteQuery);

  let isOpen = $derived($shellState.paletteOpen);
  let tab = $derived($shellState.activeTab);

  // ── Global (always available) ────────────────────────────────────────────
  const globalActions = [
    { label: 'Toggle theme (light/dark)', shortcut: shortcut('T'), handler: () => toggleTheme() },
    { label: 'Switch to Data tab — Convert', shortcut: shortcut('1'), handler: () => setTab('convert') },
    { label: 'Switch to Data tab — Chunk', shortcut: isMac() ? '⌥2' : 'Alt+2', handler: () => setTab('chunk') },
    { label: 'Switch to Data tab — Data Editor', shortcut: isMac() ? '⌥3' : 'Alt+3', handler: () => setTab('editor') },
    { label: 'Switch to Image Editor tab', shortcut: shortcut('2'), handler: () => setTab('photo') },
    { label: 'Switch to Word Editor tab', shortcut: shortcut('3'), handler: () => setTab('word') },
    { label: 'Switch to Sheet Editor tab', shortcut: shortcut('4'), handler: () => setTab('sheet') },
    { label: 'Open the Downloader', shortcut: shortcut('5'), handler: () => openTool('downloader') },
    { label: 'Switch to Notepad tab', shortcut: shortcut('6'), handler: () => setTab('notepad') },
    { label: 'Open Accounts (invoices and books)', shortcut: '', handler: () => setTab('accounts') },
    { label: 'Switch to Tools tab', shortcut: shortcut('7'), handler: () => setTab('tools') },
    { label: 'Open help docs (new tab)', shortcut: '', handler: () => window.open('/help', '_blank') },
    { label: 'Open privacy policy (new tab)', shortcut: '', handler: () => window.open('/privacy', '_blank') },
  ];

  // ── Convert tab ──────────────────────────────────────────────────────────
  const exportFormats: ExportFormat[] = ['jsonl', 'json', 'csv', 'tsv', 'parquet', 'md', 'txt', 'alpaca', 'sharegpt'];
  const convertFormatActions = exportFormats.map(fmt => ({
    label: `Convert: export as ${fmt.toUpperCase()}`,
    shortcut: '',
    handler: () => convertState.update(s => ({ ...s, exportFormat: fmt })),
  }));

  const convertActions = [
    ...convertFormatActions,
    { label: 'Convert: calculate exact tokens', shortcut: shortcut('↵'), handler: () => dispatchPaletteAction({ type: 'exact-tokens' }) },
    { label: 'Convert: copy share link', shortcut: '', handler: () => dispatchPaletteAction({ type: 'copy-share' }) },
    { label: 'Convert: toggle CSV header row', shortcut: '', handler: () => convertState.update(s => ({ ...s, formatSettings: { ...s.formatSettings, csv: { ...s.formatSettings.csv, header: !s.formatSettings.csv.header } } })) },
    { label: 'Convert: toggle TSV header row', shortcut: '', handler: () => convertState.update(s => ({ ...s, formatSettings: { ...s.formatSettings, tsv: { ...s.formatSettings.tsv, header: !s.formatSettings.tsv.header } } })) },
  ];

  // ── Chunk tab ────────────────────────────────────────────────────────────
  const strategies: ChunkStrategy[] = ['fixed', 'paragraph', 'semantic'];
  const chunkStrategyActions = strategies.map(strat => ({
    label: `Chunk: use ${strat} strategy`,
    shortcut: '',
    handler: () => chunkState.update(s => ({ ...s, strategy: strat })),
  }));
  const chunkSizes = [256, 512, 1024, 2048];
  const chunkSizeActions = chunkSizes.map(size => ({
    label: `Chunk: set size to ${size} tokens`,
    shortcut: '',
    handler: () => chunkState.update(s => ({ ...s, chunkSize: size })),
  }));
  const chunkOverlapActions = [0, 10, 15, 20].map(pct => ({
    label: `Chunk: set overlap to ${pct}%`,
    shortcut: '',
    handler: () => chunkState.update(s => ({ ...s, chunkOverlap: Math.round(s.chunkSize * pct / 100) })),
  }));

  const chunkActions = [
    ...chunkStrategyActions,
    ...chunkSizeActions,
    ...chunkOverlapActions,
  ];

  // ── Editor tab ───────────────────────────────────────────────────────────
  const splitFormats = ['jsonl', 'csv', 'json', 'md', 'txt', 'alpaca', 'sharegpt'] as const;
  const editorSplitFormatActions = splitFormats.map(fmt => ({
    label: `Editor: preview split as ${fmt.toUpperCase()}`,
    shortcut: '',
    handler: () => setSplitPaneFormat(fmt),
  }));

  const editorActions = [
    { label: 'Editor: new untitled file', shortcut: '', handler: () => editorOpenFile(`untitled-${Date.now()}.txt`, '') },
    { label: 'Editor: toggle split pane', shortcut: '', handler: () => toggleSplitPane() },
    ...editorSplitFormatActions,
    { label: 'Editor: open Linter panel', shortcut: '', handler: () => setBottomPanelTab('linter') },
    { label: 'Editor: open Find panel', shortcut: '', handler: () => setBottomPanelTab('find') },
    { label: 'Editor: toggle bottom panel', shortcut: '', handler: () => toggleBottomPanel() },
  ];

  const toolkitActions = TOOL_META.map(t => ({ label: `Tool: ${t.name}`, shortcut: '', handler: () => openTool(t.id) }));

  let actions = $derived(
    tab === 'convert' ? [...convertActions, ...globalActions, ...toolkitActions]
    : tab === 'chunk' ? [...chunkActions, ...globalActions, ...toolkitActions]
    : tab === 'editor' ? [...editorActions, ...globalActions, ...toolkitActions]
    : [...globalActions, ...toolkitActions],
  );

  let filtered = $derived(
    query.trim()
      ? actions.filter(a => a.label.toLowerCase().includes(query.toLowerCase()))
      : actions
  );

  let dialog:HTMLDialogElement;
  let field:HTMLInputElement;
  $effect(()=>{
    if(isOpen){
      dialog.showModal();
      field.focus();
    }else{
      dialog.close();
      selectedIndex=0;
    }
  });
  $effect(()=>{
    if(isOpen)dialog.querySelector('#command-'+selectedIndex)?.scrollIntoView({block:'nearest'});
  });
  function handleKeydown(e: KeyboardEvent) {
    if (!isOpen || e.isComposing) return;
    if (e.key === 'Escape') { closePalette(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); selectedIndex = Math.max(0,Math.min(selectedIndex + 1, filtered.length - 1)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); selectedIndex = Math.max(selectedIndex - 1, 0); return; }
    if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].handler();
      closePalette();
    }
  }

  function selectAction(action: { label: string; shortcut: string; handler: () => void }) {
    action.handler();
    closePalette();
  }
</script>

<dialog bind:this={dialog} class="palette tools-chrome" aria-label="Search commands and tools" oncancel={closePalette}
  onpointerdown={(e)=>{if(e.target===dialog)closePalette()}}>
  <div class="input-row">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.25"/><path d="m16 16 5 5"/></svg>
    <input bind:this={field} type="text" placeholder={$tr('top.commandPlaceholder')} value={query}
      oninput={e=>{selectedIndex=0;paletteQuery.set(e.currentTarget.value)}} onkeydown={handleKeydown}
      autocomplete="off" spellcheck="false" aria-label="Search commands and tools" role="combobox"
      aria-controls="palette-results" aria-expanded={isOpen} aria-activedescendant={filtered.length?'command-'+selectedIndex:undefined} />
    <button aria-label="Close search" onclick={closePalette}>Esc</button>
  </div>
  {#if isOpen}
      <ul class="results" id="palette-results" role="listbox">
        {#each filtered as action, i}
          <li
            id="command-{i}" role="option"
            aria-selected={i === selectedIndex}
            class:selected={i === selectedIndex}
            onclick={() => selectAction(action)}
          >
            <span class="label">{action.label}</span>
            {#if action.shortcut}
              <span class="shortcut">{action.shortcut}</span>
            {/if}
          </li>
        {/each}
        {#if filtered.length === 0}
          <li class="empty" role="option" aria-selected="false">no results</li>
        {/if}
      </ul>
      <div class="footer" aria-label="Keyboard hints">
        <span>↑↓ navigate</span>
        <span aria-hidden="true">·</span>
        <span>↵ select</span>
        <span aria-hidden="true">·</span>
        <span>esc close</span>
      </div>
  {/if}
</dialog>
<style>
  .palette {
    width:min(600px,94vw);max-height:72dvh;margin:12dvh auto auto;
    padding:0;color:var(--ink);background:var(--surface);
    border:1px solid var(--border);border-radius:var(--cf-radius-16);overflow:hidden;
    box-shadow:var(--cf-elevation-3);font-family:var(--font-family-mono);
  }
  .palette[open]{display:flex;flex-direction:column}
  .palette::backdrop{background:#06090e80;backdrop-filter:blur(3px)}
  .input-row button{border:1px solid var(--border);padding:3px 7px;background:var(--bg);color:var(--ink-dim);font-family:inherit;font-size:11px;cursor:pointer;border-radius: var(--r-s, 4px)}
  .input-row svg{color:var(--accent)}
  .input-row input{min-width:0}
  .input-row {
    display: flex;
    align-items: center;
    padding: 0 10px;
    border-bottom: 1px solid var(--border);
    height: 52px;
    gap: 8px;
    flex-shrink: 0;
  }

  input {
    flex: 1;
    background: none;
    border: none;
    color: var(--ink);
    font-family: inherit;
    font-size: 13px;
    outline: none;
  }
  input::placeholder { color: var(--muted); }
  .results {
    list-style: none;
    margin: 0;
    padding: 4px 0;
    overflow-y: auto;
    flex: 1;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    cursor: pointer;
    font-size: 13px;
    color: var(--ink);
  }
  li:hover { background: var(--cf-surface-high); }
  li.selected { background: var(--cf-primary-container); color: var(--cf-on-primary-container); }
  .shortcut { color: var(--accent); font-size: 12px; }
  .empty { color: var(--ink-dim); font-style: italic; }
  .footer {
    display: flex;
    gap: 6px;
    padding: 8px 12px;
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--ink-dim);
    flex-shrink: 0;
  }
</style>
