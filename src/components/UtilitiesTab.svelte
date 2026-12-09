<script lang="ts">
  import { TOOLS, type UtilityMeta } from '../lib/utilities/registry';
  import { selectedUtilityId } from '../stores/utilitiesState';
  import { t as tr } from '../lib/i18n';
  import UtilityToolPanel from './UtilityToolPanel.svelte';

  let selectedId = $state($selectedUtilityId);
  let search = $state('');

  $effect(() => { selectedId = $selectedUtilityId; });
  $effect(() => { selectedUtilityId.set(selectedId); });

  type Row = { id: string; name: string; category: string; description: string };
  const ALL: Row[] = TOOLS;

  let filtered = $derived(
    search.trim()
      ? ALL.filter(t => (t.name + ' ' + t.description).toLowerCase().includes(search.toLowerCase()))
      : ALL
  );

  const categories = $derived([...new Set(filtered.map(t => t.category))]);

  let selectedMeta = $derived(TOOLS.find(t => t.id === selectedId) ?? TOOLS[0]);
  // On narrow screens the menu and the tool take turns; this is the "back to menu" state.
  let showMenu = $state(true);
  function pick(id: string) { selectedId = id; showMenu = false; }

  // Tool names/descriptions are authored in English in the registry; a
  // translation is used when present, otherwise the registry text is shown.
  function toolLabel(tool: Row): string {
    const key = 'util.' + tool.id + '.name';
    const v = $tr(key);
    return v === key ? tool.name : v;
  }

  const CAT_LABEL_KEYS: Record<string, string> = {
    llm: 'util.catLlm',
    data: 'util.catData',
    text: 'util.catText',
    validation: 'util.catValidation',
    encoding: 'util.catEncoding',
    utility: 'util.catUtility',
  };

  function catLabel(cat: string): string {
    const key = CAT_LABEL_KEYS[cat] ?? cat;
    const v = $tr(key);
    return v === key ? cat : v;
  }
</script>

<div class="utilities-tab" class:tool-open={!showMenu}>
  <aside class="sidebar">
    <div class="search-wrap">
      <input
        type="search"
        class="search-input"
        placeholder={$tr('util.searchPlaceholder')}
        bind:value={search}
        aria-label={$tr('util.searchAriaLabel')}
      />
    </div>
    <nav class="tool-list" aria-label={$tr('util.navAriaLabel')}>
      {#each categories as cat (cat)}
        <div class="category-group">
          <span class="category-label">{catLabel(cat)}</span>
          {#each filtered.filter(t => t.category === cat) as tool (tool.id)}
            <button
              class="tool-item"
              class:active={selectedId === tool.id}
              onclick={() => pick(tool.id)}
              aria-pressed={selectedId === tool.id}
            >
              {toolLabel(tool)}
            </button>
          {/each}
        </div>
      {/each}
      {#if filtered.length === 0}
        <p class="no-results">{$tr('util.noResults')}</p>
      {/if}
    </nav>
  </aside>

  <main class="tool-main">
    <button class="back-menu" onclick={() => (showMenu = true)} aria-label="Back to the utilities menu">← All utilities</button>
    {#if selectedMeta}
      <UtilityToolPanel meta={selectedMeta} />
    {/if}
  </main>
</div>

<style>
  .utilities-tab {
    display: flex;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
  .dev-wrap { padding: 20px 24px; max-width: 800px; width: 100%; box-sizing: border-box; }
  .sidebar {
    width: 200px;
    flex-shrink: 0;
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .search-wrap {
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }
  .search-input {
    width: 100%;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 5px 8px;
    color: var(--ink);
    font-family: inherit;
    font-size: 12px;
    outline: none;
    box-sizing: border-box;
  }
  .search-input:focus { border-color: var(--accent); }
  .tool-list {
    overflow-y: auto;
    flex: 1;
    padding: 8px 0;
  }
  .category-group { display: flex; flex-direction: column; }
  .category-label {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    padding: 8px 14px 4px;
  }
  .tool-item {
    background: none;
    border: none;
    padding: 7px 14px;
    cursor: pointer;
    font-family: inherit;
    font-size: 13px;
    color: var(--ink-dim);
    text-align: left;
    width: 100%;
    transition: background 0.1s, color 0.1s;
    border-radius: 0;
  }
  .tool-item:hover { background: var(--border); color: var(--ink); }
  .tool-item.active {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    color: var(--ink);
    font-weight: 600;
  }
  .no-results {
    font-size: 12px;
    color: var(--ink-dim);
    padding: 12px 14px;
    margin: 0;
  }
  .tool-main {
    flex: 1;
    overflow-y: auto;
    min-width: 0;
  }
  .back-menu { display: none; }
  .loading-title { font-size: 15px; margin: 0 0 6px; color: var(--ink); }
  @media (max-width: 700px) {
    .utilities-tab { flex-direction: column; }
    .sidebar { width: 100%; border-right: none; flex: 1; }
    .tool-item { padding: 11px 16px; }
    .tool-main { display: none; }
    .utilities-tab.tool-open .sidebar { display: none; }
    .utilities-tab.tool-open .tool-main { display: block; }
    .back-menu { display: inline-flex; margin: 12px 14px 0; background: var(--surface); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 14px; font-weight: 600; padding: 8px 14px; min-height: 40px; cursor: pointer; }
    .dev-wrap { padding: 14px; }
  }
</style>
