<script lang="ts">
  import unitsLogo from '../assets/flavor/units/logo.png?url';

  // Companion apps built from single sections of convertFlow; listed here until their store pages go live.
  // Used in the app's top bar and in the home page header (variant sets the button shape to match each).
  let { variant = 'app' }: { variant?: 'app' | 'home' } = $props();
  const APPS = [{ name: 'unitsFlow', desc: 'Unit converter', logo: unitsLogo, store: 'Google Play' }];
  let open = $state(false), btn = $state<HTMLButtonElement>(), wrap = $state<HTMLDivElement>();
</script>

<svelte:window onclick={e => { if (open && wrap && !e.composedPath().includes(wrap)) open = false; }} />

<div class="dlwrap {variant}" bind:this={wrap}>
  <button bind:this={btn} class="dl-trigger" onclick={() => (open = !open)} aria-label="Get the apps" aria-haspopup="menu" aria-expanded={open} title="Get the apps">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11.5m0 0-4.5-4.5M12 15l4.5-4.5"/><path d="M4.5 15.5v2.5a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5v-2.5"/></svg>
  </button>
  {#if open}
    <div class="dlmenu" role="menu" aria-label="Get the apps" tabindex="-1" onkeydown={e => { if (e.key === 'Escape') { open = false; btn?.focus(); } }}>
      <div class="fh">Get the apps</div>
      {#each APPS as app (app.name)}
        <div class="dlrow" role="menuitem" aria-disabled="true" tabindex="-1">
          <img src={app.logo} alt="" width="36" height="36" />
          <span class="dlt"><span class="dln">{app.name}</span><span class="dld">{app.desc}</span></span>
          <span class="soon">Coming soon</span>
          <!-- which store the app is on -->
          <svg class="store" viewBox="0 0 24 24" width="16" height="16" role="img" aria-label="On {app.store}"><title>{app.store}</title><path d="M4.6 2.3 13.3 12l-8.7 9.7c-.4-.2-.6-.6-.6-1.1V3.4c0-.5.2-.9.6-1.1Z" fill="#34a853"/><path d="M16.4 8.9 13.3 12 4.6 2.3c.2-.1.5-.1.8 0l11 6.6Z" fill="#fbbc04"/><path d="M16.4 15.1 5.4 21.7c-.3.1-.6.1-.8 0L13.3 12l3.1 3.1Z" fill="#ea4335"/><path d="m20.2 10.9-3.8-2L13.3 12l3.1 3.1 3.8-2.1c.9-.5.9-1.6 0-2.1Z" fill="#4285f4"/></svg>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .dlwrap { position: relative; display: inline-flex; }
  .dl-trigger { display: inline-flex; align-items: center; justify-content: center; background: none; border: 0; padding: 0; cursor: pointer; color: inherit; font: inherit; transition: background-color var(--cf-duration, .15s), color var(--cf-duration, .15s); }
  .dl-trigger svg { width: 18px; height: 18px; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; fill: none; }
  .app .dl-trigger { width: 36px; height: 36px; border-radius: 50%; }
  .app .dl-trigger:hover, .app .dl-trigger[aria-expanded=true] { background: var(--cf-surface-high); color: var(--accent); }
  .home .dl-trigger { padding: 9px; border-radius: var(--r-s, 4px); }
  .home .dl-trigger:hover, .home .dl-trigger[aria-expanded=true] { background: var(--bg); color: var(--ink); }
  .dlmenu { position: absolute; z-index: 220; inset-block-start: calc(100% + 8px); inset-inline-end: 0; width: 320px; background: var(--surface, var(--bg)); border: 1px solid var(--border); border-radius: var(--r-m, 6px); box-shadow: var(--cf-elevation-2, 0 10px 30px rgba(0,0,0,.35)); padding: 6px; white-space: normal; font-weight: 400; }
  .fh { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); padding: 6px 10px 8px; }
  .dlrow { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: var(--r-s, 4px); cursor: default; }
  .dlrow img { width: 36px; height: 36px; border-radius: 9px; flex-shrink: 0; }
  .dlt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .dln { color: var(--ink); font-size: 13.5px; font-weight: 600; } .dld { color: var(--muted); font-size: 12px; }
  .soon { flex-shrink: 0; font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 999px; background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); white-space: nowrap; }
  .store { flex-shrink: 0; }
  @media (max-width: 440px) { .dlmenu { width: min(320px, calc(100vw - 24px)); } }
</style>
