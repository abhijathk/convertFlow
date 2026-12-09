<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { TOOL_META as ALL_META, getMeta, searchMeta } from '../lib/toolkit/meta';
  import { loadToolDef, prefetchTool } from '../lib/toolkit/loader';
  import { CATEGORY_LABELS, type ToolCategory, type ToolDef } from '../lib/toolkit/types';
  import { selectedToolkitId } from '../stores/toolkitState';
  import type { Component } from 'svelte';
  import ToolIcon from './toolkit/ToolIcon.svelte';

  let q = $state('');
  const hits = $derived(searchMeta(ALL_META, q));
  const groups = $derived((Object.keys(CATEGORY_LABELS) as ToolCategory[]).map(cat => ({ cat, items: hits.filter(t => t.category === cat) })).filter(g => g.items.length));
  const meta = $derived(getMeta($selectedToolkitId));
  const related = $derived(meta ? ALL_META.filter(t => t.category === meta.category && t.id !== meta.id).slice(0, 6) : []);

  // ToolView is loaded on demand like the tool code, so its styles arrive with it.
  const viewLoader = () => import('./toolkit/ToolView.svelte');
  let View = $state<Component<{ def: ToolDef; variant: 'simple' | 'dev' }> | null>(null);
  let def = $state<ToolDef | null>(null), loadErr = $state(''), scroller: HTMLDivElement | undefined = $state(), menuScroll = 0, searchEl: HTMLInputElement | undefined = $state();

  // Load the tool's code when the selection changes; the header shows instantly from meta.
  $effect(() => {
    const id = $selectedToolkitId; def = null; loadErr = '';
    if (!id || !getMeta(id)) { if (id) selectedToolkitId.set(null); return; }
    let live = true;
    Promise.all([loadToolDef(id), viewLoader()]).then(([d, v]) => { if (live) { View = v.default as typeof View; def = d; } }).catch(() => { if (live) loadErr = 'This tool could not be loaded. Check your connection and try again.'; });
    return () => { live = false; };
  });

  function open(id: string) {
    menuScroll = scroller?.scrollTop ?? 0;
    try { history.pushState({ jkTool: id }, ''); } catch { /* ignore */ }
    selectedToolkitId.set(id);
    void tick().then(() => scroller?.scrollTo({ top: 0 }));
  }
  function back() {
    if (history.state?.jkTool) { history.back(); return; }
    selectedToolkitId.set(null); void tick().then(() => scroller?.scrollTo({ top: menuScroll }));
  }
  function onPop(e: PopStateEvent) {
    if (!e.state?.jkTool && $selectedToolkitId) { selectedToolkitId.set(null); void tick().then(() => scroller?.scrollTo({ top: menuScroll })); }
    else if (e.state?.jkTool) selectedToolkitId.set(e.state.jkTool);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !$selectedToolkitId || e.defaultPrevented) return;
    const el = e.target as HTMLElement; if (el.closest('.modal, dialog, [role=dialog]')) return;
    if (document.getElementById('panel-tools')?.hidden || document.querySelector('[data-presenting]') || document.fullscreenElement) return;
    back();
  }
  onMount(() => { const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 800)); idle(() => { for (const id of ['word-counter', 'case-converter']) prefetchTool(id); void viewLoader(); }); });
</script>

<svelte:window onpopstate={onPop} onkeydown={onKey} />

<div class="toolkit" bind:this={scroller}>
  <div class="wrap">
    {#if meta}
      <div class="topbar">
        <button class="back" onclick={back} aria-label="Back to all tools"><span aria-hidden="true">←</span> All tools</button>
        <nav class="crumb" aria-label="Breadcrumb">{CATEGORY_LABELS[meta.category]} / {meta.name}</nav>
      </div>
      {#if def && View && def.id === meta.id}
        <View {def} variant={def.audience === 'dev' ? 'dev' : 'simple'} />
      {:else if loadErr}
        <div class="err" role="alert">{loadErr} <button class="link" onclick={() => { const id = meta.id; selectedToolkitId.set(null); void tick().then(() => selectedToolkitId.set(id)); }}>Retry</button></div>
      {:else}
        <div class="skel" aria-busy="true" aria-live="polite"><div class="hd"><ToolIcon name={meta.icon} category={meta.category} size={26} /><div><h2>{meta.name}</h2><p>{meta.description}</p></div></div><div class="bar"></div><div class="bar short"></div></div>
      {/if}
      {#if related.length}
        <div class="rel"><h3>More {CATEGORY_LABELS[meta.category].toLowerCase()} tools</h3>
          <div class="list">{#each related as t (t.id)}<button onclick={() => open(t.id)} onpointerenter={() => prefetchTool(t.id)} onfocus={() => prefetchTool(t.id)}><ToolIcon name={t.icon} category={t.category} /><span>{t.name}</span></button>{/each}</div></div>
      {/if}
    {:else}
      <h1>Tools</h1>
      <p class="sub">Everyday tools that run in your browser. Nothing is uploaded.</p>
      <input type="search" bind:this={searchEl} bind:value={q} placeholder="Search {ALL_META.length} tools…" aria-label="Search tools" />
      {#each groups as g (g.cat)}
        <section class="cat">
          <h2>{CATEGORY_LABELS[g.cat]} <b>{g.items.length}</b></h2>
          <div class="list">{#each g.items as t (t.id)}
            <button onclick={() => open(t.id)} onpointerenter={() => { prefetchTool(t.id); void viewLoader(); }} onfocus={() => prefetchTool(t.id)}>
              <ToolIcon name={t.icon} category={t.category} /><span>{t.name}<small>{t.description}</small></span>
            </button>{/each}</div>
        </section>
      {:else}
        <p class="sub">No tools match “{q}”.</p>
      {/each}
      <p class="note">LLM and dataset tools (tokens, cost, JSONL, chat templates…) live in the Utilities tab.</p>
    {/if}
  </div>
</div>

<style>
  .toolkit { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; }
  .wrap { max-width: 920px; margin: 0 auto; padding: 24px 20px 60px; }
  h1 { font-size: 20px; margin: 0 0 4px; font-weight: 600; color: var(--ink); }
  .sub { color: var(--ink-dim); margin: 0 0 18px; font-size: 14px; }
  input[type=search] { width: 100%; max-width: 440px; background: var(--surface); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 16px; padding: 9px 10px; box-sizing: border-box; }
  input:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .cat { margin-top: 26px; content-visibility: auto; contain-intrinsic-size: auto 260px; }
  h2 { font-size: 11px; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); margin: 0 0 6px; font-weight: 700; display: flex; gap: 8px; }
  h2 b { font-weight: 400; }
  .list { columns: 3 230px; column-gap: 28px; }
  .list button { display: flex; gap: 11px; align-items: flex-start; width: 100%; text-align: left; background: none; border: 0; border-bottom: 1px solid var(--border); padding: 8px 0; min-height: 44px; box-sizing: border-box; color: var(--ink); font: inherit; font-size: 14px; cursor: pointer; break-inside: avoid; }
  .list button :global(svg) { margin-top: 3px; color: var(--muted); }
  .list button:hover, .list button:focus-visible { color: var(--accent); } .list button:hover :global(svg) { color: var(--accent); }
  small { display: block; color: var(--muted); font-size: 12px; line-height: 1.3; margin-top: 1px; }
  .topbar { display: flex; align-items: center; gap: 14px; margin: 0 0 16px; position: sticky; top: 0; z-index: 5; background: var(--bg); padding: 8px 0; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
  .back { display: inline-flex; gap: 6px; align-items: center; background: var(--surface); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 14px; font-weight: 600; padding: 8px 14px; min-height: 40px; cursor: pointer; }
  .back:hover { border-color: var(--accent); color: var(--accent); }
  .crumb { color: var(--muted); font-size: 13px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .note { color: var(--muted); font-size: 12px; margin-top: 28px; border-top: 1px solid var(--border); padding-top: 10px; }
  .rel { margin-top: 34px; } .rel h3 { font-size: 11px; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); margin: 0 0 6px; }
  .skel .hd { display: flex; gap: 12px; align-items: center; } .skel :global(svg) { color: var(--accent); } .skel h2 { font-size: 18px; text-transform: none; letter-spacing: 0; color: var(--ink); margin: 0; font-weight: 600; } .skel p { margin: 2px 0 0; color: var(--ink-dim); font-size: 13px; }
  .bar { height: 160px; margin-top: 16px; border-radius: 6px; background: linear-gradient(90deg, var(--surface), color-mix(in srgb, var(--border) 60%, var(--surface)), var(--surface)); background-size: 200% 100%; animation: sh 1.2s linear infinite; } .bar.short { height: 36px; width: 40%; }
  @keyframes sh { to { background-position: -200% 0; } } @media (prefers-reduced-motion: reduce) { .bar { animation: none; } }
  .err { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: 4px; padding: 10px 14px; font-size: 13px; }
  .link { all: unset; color: var(--accent); cursor: pointer; text-decoration: underline; }
  @media (max-width: 600px) { .wrap { padding: 16px 14px 48px; } .list { columns: 1; } }
</style>
