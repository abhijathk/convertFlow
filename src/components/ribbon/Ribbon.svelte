<script lang="ts">
  import type { Snippet } from 'svelte';
  import RibbonIcon from './RibbonIcon.svelte';
  import type { RItem, RTab } from './types';
  // A word-processor-style ribbon in convertFlow's look: a File button and tabs on top, captioned groups of buttons below.
  let { tabs, active = $bindable(''), fileOpen = $bindable(false), file = true, right, body, onselect, collapsible = false, label = 'Ribbon' }:
    { tabs: RTab[]; active?: string; fileOpen?: boolean; file?: boolean; right?: Snippet; body?: Snippet<[string]>; onselect?: (id: string) => void; collapsible?: boolean; label?: string } = $props();
  import { onMount, tick } from 'svelte';
  import { Ellipsis } from 'lucide';
  import RibbonIconMore from './RibbonIcon.svelte';
  // Groups that do not fit the window width move into a "More" menu, so nothing is hidden or needs scrolling.
  let bodyEl = $state<HTMLDivElement>(), cut = $state(Infinity), more = $state(false), fitting = false;
  async function fit() {
    if (fitting || !bodyEl) return; fitting = true; more = false; cut = Infinity; await tick();
    const els = [...(bodyEl?.querySelectorAll<HTMLElement>(':scope > .group') ?? [])], total = els.reduce((a, e) => a + e.offsetWidth, 0), room = bodyEl?.clientWidth ?? 0;
    if (total <= room) cut = Infinity; else { let used = 0, k = 0; for (const e of els) { if (used + e.offsetWidth > room - 84) break; used += e.offsetWidth; k++; } cut = Math.max(1, k); }
    fitting = false;
  }
  onMount(() => { const ro = new ResizeObserver(() => void fit()); const watch = () => bodyEl && ro.observe(bodyEl); watch(); return () => ro.disconnect(); });
  $effect(() => { void tab?.id; void fileOpen; void tabs; void bodyEl; void fit(); });
  let collapsed = $state(false);
  const tab = $derived(tabs.find(t => t.id === active) ?? tabs[0]);
  const isOn = (i: RItem) => !!i.active?.();
  const isEnabled = (i: RItem) => i.enabled ? i.enabled() : true;
  function arrows(e: KeyboardEvent) {
    const i = tabs.findIndex(t => t.id === tab?.id); let n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length; else return;
    e.preventDefault(); active = tabs[n].id; fileOpen = false; onselect?.(active);
  }
</script>

<div class="rb" role="region" aria-label={label}>
  <div class="tabrow">
  <div class="tabs" role="tablist" aria-label="{label} tabs" tabindex="-1" onkeydown={arrows}>
    {#if file}<button class="tab file" class:on={fileOpen} aria-pressed={fileOpen} onclick={() => (fileOpen = !fileOpen)}>File</button>{/if}
    {#each tabs as t (t.id)}
      <button class="tab" role="tab" aria-selected={!fileOpen && tab?.id === t.id} class:on={!fileOpen && tab?.id === t.id} tabindex={tab?.id === t.id ? 0 : -1} onclick={() => { active = t.id; fileOpen = false; onselect?.(t.id); }}>{t.label}</button>
    {/each}
  </div>
  {#if right || collapsible}<div class="right">{@render right?.()}{#if collapsible}<button class="collapse" title={collapsed ? 'Show the ribbon' : 'Hide the ribbon'} aria-label={collapsed ? 'Show the ribbon' : 'Hide the ribbon'} aria-expanded={!collapsed} onclick={() => (collapsed = !collapsed)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style:transform={collapsed ? 'rotate(180deg)' : null}><path d="m18 15-6-6-6 6"/></svg></button>{/if}</div>{/if}
  </div>
  {#snippet grp(g: RTab['groups'][number])}
<div class="group" role="group" aria-label={g.label}>
          <div class="items">
            {#each g.items as it, k (k)}
              {#if Array.isArray(it)}
                <div class="col">
                  {#each it as s (s.id)}
                    {#if s.color}<label class="small cp" title={s.title ?? s.label}><RibbonIcon node={s.icon} size={16} />{#if s.label}<span>{s.label}</span>{/if}<i style:background={s.swatch?.() ?? 'var(--accent)'}></i><input type="color" aria-label={s.label} value={s.swatch?.() ?? '#e0a84e'} oninput={e => s.color?.(e.currentTarget.value)} /></label>
                    {:else}<button class="small" class:on={isOn(s)} disabled={!isEnabled(s)} title={s.title ?? s.label} aria-pressed={s.active ? isOn(s) : undefined} onclick={() => s.on?.()}><RibbonIcon node={s.icon} size={16} />{#if s.label}<span>{s.label}</span>{/if}</button>{/if}
                  {/each}
                </div>
              {:else}
                <button class="big" class:on={isOn(it)} disabled={!isEnabled(it)} title={it.title ?? it.label} aria-pressed={it.active ? isOn(it) : undefined} onclick={() => it.on?.()}><RibbonIcon node={it.icon} size={24} /><span>{it.label}</span></button>
              {/if}
            {/each}
          </div>
          <div class="cap">{g.label}</div>
        </div>
{/snippet}
  {#if collapsed}{:else if !fileOpen && tab && body}
    <div class="body custom" role="tabpanel">{@render body(tab.id)}</div>
  {:else if !fileOpen && tab}
    <div class="body" role="tabpanel" bind:this={bodyEl}>
      {#each tab.groups as g, gi (g.label)}{#if gi < cut}{@render grp(g)}{/if}{/each}
      {#if cut < tab.groups.length}
        <div class="morewrap"><button class="more" class:on={more} aria-haspopup="true" aria-expanded={more} title="More tools" onclick={() => (more = !more)}><RibbonIconMore node={Ellipsis} size={22} /><span>More</span></button></div>
      {/if}
    </div>
    {#if more && cut < tab.groups.length}
      <div class="morelist" role="group" aria-label="More tools">{#each tab.groups.slice(cut) as g (g.label)}{@render grp(g)}{/each}</div>
    {/if}
  {/if}
</div>

<style>
  .rb { background: var(--bg); flex: none; min-width: 0; padding-bottom: 8px; }
  .tabrow { display: flex; align-items: stretch; padding: 0 12px; min-height: 38px; }
  .tabs { display: flex; align-items: stretch; gap: 2px; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .right { display: flex; align-items: center; flex: none; padding-left: 10px; }
  .tab { flex: none; white-space: nowrap; background: none; border: 0; border-bottom: 2px solid transparent; color: var(--ink-dim); font: inherit; font-size: 13px; padding: 0 10px; cursor: pointer; }
  .tab:hover { color: var(--ink); }
  .tab.on { color: var(--accent); border-bottom-color: var(--accent); font-weight: 600; }
  .grow { flex: 1; }
  .body.custom { display: block; padding: 6px 10px; overflow: visible; }
  .collapse { display: grid; place-items: center; width: 28px; height: 28px; background: none; border: 0; border-radius: var(--r-s, 4px); color: var(--ink-dim); cursor: pointer; margin-left: 4px; } .collapse:hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 8%, transparent); }
  .body { margin: 0 12px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); display: flex; align-items: stretch; padding: 6px 8px 4px; overflow: hidden; min-height: 92px; position: relative; }
  .morewrap { margin-left: auto; display: flex; align-items: center; flex: none; padding-left: 6px; }
  button.more { color: var(--accent) !important; display: flex; flex-direction: column; align-items: center; gap: 4px; width: 56px; padding: 8px 4px; background: none; border: 1px solid transparent; border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 11.5px; cursor: pointer; } button.more:hover, button.more.on { background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .morelist { display: flex; flex-wrap: wrap; gap: 4px 0; padding: 8px; margin: 4px 12px 0; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); box-shadow: 0 8px 20px rgba(0,0,0,.3); position: relative; z-index: 20; }
  .group { display: flex; flex-direction: column; padding: 0 8px; border-right: 1px solid var(--border); flex: none; } .group:last-child { border-right: 0; }
  .items { display: flex; align-items: stretch; gap: 2px; flex: 1; min-height: 0; }
  .col { display: flex; flex-direction: column; justify-content: center; gap: 1px; }
  button.big, button.small { background: none; border: 1px solid transparent; border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; cursor: pointer; }
  button.big:hover:not(:disabled), button.small:hover:not(:disabled) { background: color-mix(in srgb, var(--ink) 7%, transparent); }
  button.on { background: color-mix(in srgb, var(--accent) 18%, transparent); border-color: color-mix(in srgb, var(--accent) 50%, transparent); color: var(--accent); }
  button:disabled { opacity: .4; cursor: default; }
  label.small { position: relative; display: flex; align-items: center; gap: 7px; height: 27px; padding: 0 9px; font-size: 12px; white-space: nowrap; border: 1px solid transparent; border-radius: var(--r-s, 4px); cursor: pointer; } label.small:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); }
  label.cp i { width: 14px; height: 4px; border-radius: 1px; margin-left: -2px; } label.cp input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  button.big { display: flex; flex-direction: column; align-items: center; gap: 5px; width: 66px; padding: 7px 4px 4px; font-size: 11.5px; line-height: 1.2; text-align: center; }
  button.small { display: flex; align-items: center; gap: 7px; height: 27px; padding: 0 9px; font-size: 12px; white-space: nowrap; justify-content: flex-start; }
  .cap { text-align: center; font-size: 11px; color: var(--muted); padding-top: 3px; white-space: nowrap; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
</style>
