<script lang="ts">
  import type { Snippet } from 'svelte';
  let { children, settings }: { children:Snippet; settings:Snippet } = $props();
  import { openPalette, shellState, navigateHome } from '../stores/shellState';
  import { shortcut } from '../lib/platform';
  import { isDesktop } from '../lib/tauri-runtime';
  import { t as tr } from '../lib/i18n';
  import { favorites, removeFavorite } from '../stores/favorites';
  import type { ToolMeta } from '../lib/toolkit/meta';
  let lookup = $state<typeof import('../lib/toolkit/meta').getMeta>();
  let failed = $state(false);
  $effect(() => {
    if (!favOpen || lookup || !$favorites.length) return;
    failed = false;
    import('../lib/toolkit/meta').then(m => lookup = m.getMeta).catch(() => failed = true);
  });
  import { openTool } from '../stores/toolkitState';
  import { CATEGORY_LABELS } from '../lib/toolkit/types';
  import ToolIcon from './toolkit/ToolIcon.svelte';
  import AppsMenu from './AppsMenu.svelte';

  // Favourite tools: starred on a tool's page (or on the home page) and listed here for one-click access.
  let favOpen = $state(false), favBtn = $state<HTMLButtonElement>(), confirmFav = $state('');
  $effect(() => { if (!favOpen) confirmFav = ''; });
  const favTools = $derived($favorites.map(id => lookup?.(id)).filter((m): m is ToolMeta => !!m));
  function pickFav(id: string) { favOpen = false; openTool(id); }
  function favKey(e: KeyboardEvent) {
    if (e.key === 'Escape') { favOpen = false; favBtn?.focus(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault();
    const items = [...document.querySelectorAll<HTMLButtonElement>('.favmenu .fi')], i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  }

  const desktop = isDesktop();

  async function openSupport() {
    const url = desktop ? 'https://convertflow.live/support' : '/support';
    if (desktop) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  let kK = $state('⌘K');
  $effect(() => { kK = shortcut('K'); });

  function handleKeydown(e: KeyboardEvent) {
    if (e.key !== '?') return;
    if (desktop) return; // no help page in desktop build
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement).isContentEditable) return;
    e.preventDefault();
    window.open('/help', '_blank');
  }

</script>

<svelte:window onkeydown={handleKeydown} onclick={e => { if (favOpen && !e.composedPath().some(n => (n as HTMLElement).classList?.contains('favwrap'))) favOpen = false; }} />

<header class="topbar tools-chrome">
  <a href="/" class="brand" onclick={navigateHome} aria-label="convertFlow home">
    <span>convert<span class="flow">Flow</span></span>
  </a>

  {@render children()}
  <nav class="actions" aria-label="Workspace actions">
    <div class="favwrap">
      <button bind:this={favBtn} class="fav-trigger" class:has={$favorites.length > 0} onclick={() => (favOpen = !favOpen)} aria-label="Favourite tools ({$favorites.length})" aria-haspopup="menu" aria-expanded={favOpen} title="Favourite tools">
        <svg viewBox="0 0 24 24" aria-hidden="true" style:fill={$favorites.length ? 'currentColor' : 'none'}><path d="m12 3.3 2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.6l6-.8L12 3.3Z"/></svg>
        {#if $favorites.length}<span class="favn" aria-hidden="true">{$favorites.length}</span>{/if}
      </button>
      {#if favOpen}
        <div class="favmenu" role="menu" aria-label="Favourite tools" tabindex="-1" onkeydown={favKey}>
          <div class="fh">Favourite tools</div>
          {#if $favorites.length && !lookup}
            <p role="status">{failed ? 'Could not load favourites. Reopen to retry.' : 'Loading favourites…'}</p>
          {:else if favTools.length}
            {#each favTools as m (m.id)}
              <div class="frow" class:asking={confirmFav === m.id}>
                <button class="fi" role="menuitem" onclick={() => pickFav(m.id)}><ToolIcon name={m.icon} category={m.category} size={16} /><span class="fn">{m.name}</span><span class="fc">{CATEGORY_LABELS[m.category]}</span></button>
                {#if confirmFav === m.id}
                  <span class="fconfirm" role="group" aria-label="Remove {m.name}?"><span>Remove?</span><button class="yes" onclick={() => { removeFavorite(m.id); confirmFav = ''; }}>Remove</button><button class="no" onclick={() => (confirmFav = '')}>Keep</button></span>
                {:else}
                  <button class="fx" onclick={() => (confirmFav = m.id)} aria-label="Remove {m.name} from favourites" title="Remove from favourites">×</button>
                {/if}
              </div>
            {/each}
          {:else}
            <p class="fe">No favourites yet. Open any tool and click its ☆ to keep it here.</p>
          {/if}
        </div>
      {/if}
    </div>
    <button class="search-trigger" onclick={openPalette} aria-label="Search commands and tools ({kK})" aria-haspopup="dialog" aria-expanded={$shellState.paletteOpen} title="Search commands and tools ({kK})">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.25"/><path d="m16 16 5 5"/></svg>
    </button>
    {#if !desktop}
      <a href="/help" target="_blank" rel="noopener noreferrer" aria-label="Help and documentation" title="{$tr('top.help')} (?)">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5.1 2.1C13 12 12 12.3 12 14m0 3h.01"/>
        </svg>
      </a>
    {/if}
    <button class="support-link" onclick={openSupport} aria-label="Support convertFlow — opens the support page" title="Support convertFlow">
      <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 6h8v4a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6Z"/>
        <path d="M11 7h1.5a1.5 1.5 0 0 1 0 3H11"/>
        <path d="M5 2v2M7 2v2M9 2v2"/>
      </svg>
    </button>
    <AppsMenu />
    {@render settings()}
  </nav>
</header>

<style>
  .topbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    min-height: 54px;
    padding: 0 18px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    column-gap: 12px;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: 9px;
    color: var(--ink);
    font-size: 18px;
    letter-spacing: -.045em;
    font-weight: 600;
    text-decoration: none;
    border-radius: var(--r-s, 4px);
  }
  .flow, .brand:hover { color: var(--accent); }
  .actions {
    position: relative;
    justify-self: end;
    display: flex;
    align-items: center;
    gap: 3px;
    color: var(--ink-dim);
    font-size: 13px;
  }
  .actions button, .actions a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: 0;
    padding: 0;
    width: 36px;
    height: 36px;
    cursor: pointer;
    color: inherit;
    border-radius: 50%;
    font: inherit;
    text-decoration: none;
    transition: background-color var(--cf-duration), color var(--cf-duration);
  }
  .actions svg {
    width: 18px;
    height: 18px;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
    fill: none;
  }
  .actions :is(button, a):hover, .actions .search-trigger[aria-expanded=true] {
    background: var(--cf-surface-high);
    color: var(--accent);
  }
  .favwrap { position: relative; display: inline-flex; }
  .actions .fav-trigger { position: relative; } .actions .fav-trigger.has { color: var(--accent); }
  .favn { position: absolute; top: 2px; right: 1px; min-width: 15px; height: 15px; padding: 0 3px; box-sizing: border-box; border-radius: var(--r-m, 8px); background: var(--accent); color: var(--accent-ink); font-size: 10px; line-height: 15px; font-weight: 700; text-align: center; }
  .favmenu { position: absolute; z-index: 220; inset-block-start: calc(100% + 8px); inset-inline-end: 0; width: 380px; max-height: 70vh; overflow-y: auto; background: var(--surface, var(--bg)); border: 1px solid var(--border); border-radius: var(--r-m, 6px); box-shadow: var(--cf-elevation-2, 0 10px 30px rgba(0,0,0,.35)); padding: 6px; }
  .fh { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); padding: 6px 10px 8px; }
  .frow { display: flex; align-items: center; } .frow.asking .fc { display: none; }
  .favmenu .fi { flex: 1; min-width: 0; width: auto; height: auto; min-width: 0; justify-content: flex-start; gap: 10px; padding: 8px 10px; border-radius: var(--r-s, 4px); font-size: 13px; text-align: left; color: var(--ink); }
  .favmenu .fi:hover, .favmenu .fi:focus-visible { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--ink); outline: none; }
  .favmenu .fn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .favmenu .fc { font-size: 11px; color: var(--muted); white-space: nowrap; }
  .favmenu .fx { width: 28px; height: 28px; border-radius: var(--r-s, 4px); font-size: 18px; color: var(--muted); } .favmenu .fx:hover { color: var(--err, #e5484d); background: color-mix(in srgb, var(--err, #e5484d) 14%, transparent); }
  .fconfirm { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--ink-dim); padding-right: 4px; white-space: nowrap; }
  .favmenu .fconfirm button { width: auto; height: 26px; padding: 0 9px; border-radius: var(--r-s, 4px); font-size: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--ink); } .favmenu .fconfirm .yes { background: var(--err, #e5484d); border-color: var(--err, #e5484d); color: #fff; } .favmenu .fconfirm .yes:hover { color: #fff; background: var(--err, #e5484d); filter: brightness(1.1); }
  .fe { margin: 0; padding: 10px; font-size: 12.5px; color: var(--muted); line-height: 1.55; }
  /* the coffee icon is always amber (as on the home page), whatever the accent colour */
  .actions button.support-link { color: #e0a84e; }
  :global(html[data-theme="light"]) .actions button.support-link { color: #996000; }
  .actions .support-link svg { stroke-width: 1.25; }
  @media (max-width: 950px) {
    .topbar { grid-template-columns: 1fr auto; grid-template-rows: 46px 40px; padding: 0 10px; }
  }
  @media (max-width: 440px) {
    .topbar { padding: 0 6px; column-gap: 4px; }
    .brand { font-size: 16px; gap: 6px; }
    .actions { gap: 0; }
  }
  @media (max-width: 335px) {
    .brand { font-size: 14px; }
    .actions :is(button, a) { min-width: 32px; width: 32px; }
  }
</style>
