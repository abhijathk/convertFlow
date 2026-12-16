<script lang="ts">
  import { isDesktop } from '../lib/tauri-runtime';

  // The settings window for the home page. The gear button itself is plain markup in the header (#openSettings),
  // so nothing from this island is injected into the header before it loads.
  let open = $state(false);
  const desktop = isDesktop();
  $effect(() => {
    try { const u = new URL(location.href); if (u.searchParams.get('settings')) { open = true; u.searchParams.delete('settings'); history.replaceState(history.state, '', u); } } catch { /* no URL support */ }
    const btn = document.getElementById('openSettings');
    const click = (e: Event) => { e.stopPropagation(); open = !open; };
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === ',') { e.preventDefault(); open = true; } };
    btn?.addEventListener('click', click); window.addEventListener('keydown', key);
    return () => { btn?.removeEventListener('click', click); window.removeEventListener('keydown', key); };
  });
  $effect(() => { const b = document.getElementById('openSettings'); b?.classList.toggle('open', open); b?.setAttribute('aria-expanded', String(open)); });
</script>

{#if open}
  {#await import('./SettingsWindow.svelte') then mod}
    <mod.default bind:open desktop={desktop} />
  {:catch}<button onclick={() => (open = false)}>Could not load settings · Close</button>{/await}
{/if}
