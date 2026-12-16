<script lang="ts">
  import { t as tr } from '../lib/i18n';
  import { isDesktop } from '../lib/tauri-runtime';

  // The same settings button and window as the app's header, so settings are reachable from the home page too.
  let open = $state(false);
  const desktop = isDesktop();
  $effect(() => {
    try { const u = new URL(location.href); if (u.searchParams.get('settings')) { open = true; u.searchParams.delete('settings'); history.replaceState(history.state, '', u); } } catch { /* no URL support */ }
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === ',') { e.preventDefault(); open = true; } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
</script>

<button class="gear" class:open onclick={e => { e.stopPropagation(); open = !open; }} title={$tr('set.settingsTitle')} aria-label={$tr('set.settingsTitle')} aria-expanded={open}>
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3"/>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
      </svg>
</button>
{#if open}
  {#await import('./SettingsWindow.svelte') then mod}
    <mod.default bind:open desktop={desktop} />
  {:catch}<button onclick={() => (open = false)}>Could not load settings · Close</button>{/await}
{/if}

<style>
  .gear { display: inline-flex; align-items: center; justify-content: center; background: none; border: 0; color: var(--ink-dim); cursor: pointer; padding: 9px; border-radius: 4px; font: inherit; }
  .gear:hover, .gear.open { background: var(--bg); color: var(--ink); }
  .gear:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
</style>
