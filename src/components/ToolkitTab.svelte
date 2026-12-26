<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { TOOL_META as ALL_META, getMeta, searchMeta } from '../lib/toolkit/meta';
  import { loadToolDef, prefetchTool } from '../lib/toolkit/loader';
  import { CATEGORY_LABELS, type ToolCategory, type ToolDef } from '../lib/toolkit/types';
  import { selectedToolkitId, selectedSection } from '../stores/toolkitState';
  import type { Component } from 'svelte';
  import ToolIcon from './toolkit/ToolIcon.svelte';
  import SectionBanner from './toolkit/SectionBanner.svelte';
  import { TOOL_ABOUT } from '../lib/toolkit/about';
  import { favorites, toggleFavorite } from '../stores/favorites';

  let q = $state('');
  const hits = $derived(searchMeta(ALL_META, q));
  const groups = $derived((Object.keys(CATEGORY_LABELS) as ToolCategory[]).map(cat => ({ cat, items: hits.filter(t => t.category === cat) })).filter(g => g.items.length));
  const meta = $derived(getMeta($selectedToolkitId));
  const isFav = $derived(!!meta && $favorites.includes(meta.id));
  let confirmRm = $state(false);
  $effect(() => { void meta?.id; confirmRm = false; });
  const alphabet = new Intl.Collator('en', {sensitivity:'base', numeric:true});
  const menuTools = [...ALL_META].sort((a,b) =>
    Number(b.id === 'periodic-table') - Number(a.id === 'periodic-table') || alphabet.compare(a.name,b.name));
  // Sidebar: every section with how many tools match the search; the active one is expanded.
  const sections = $derived((Object.keys(CATEGORY_LABELS) as ToolCategory[]).sort((a,b)=>alphabet.compare(CATEGORY_LABELS[a],CATEGORY_LABELS[b])).map(cat => ({ cat, items: hits.filter(t => t.category === cat), total: ALL_META.filter(t => t.category === cat).length })).filter(x => x.total > 0));
  const active = $derived(q.trim() ? 'all' : (SECTION_OK($selectedSection) ? $selectedSection : 'all'));
  // Sidebar groups open and close when clicked; the one you are working in starts open.
  let openSecs = $state<Record<string, boolean>>({});
  const isOpen = (cat: string) => openSecs[cat] ?? (meta?.category === cat || (!meta && active === cat));
  const shown = $derived(active === 'all' ? groups : groups.filter(g => g.cat === active));
  function SECTION_OK(v: string) { return v === 'all' || v in CATEGORY_LABELS; }
  function toggleSection(cat: string) {
    const wasOpen = isOpen(cat); openSecs[cat] = !wasOpen;
    if (!wasOpen) pickSection(cat); // opening a group also shows its page; closing just collapses it
  }
  // Phones: the section menu is a panel opened from a button, closed again after a choice.
  let secOpen = $state(false);
  function pickSection(cat: string) {
    secOpen = false;
    selectedSection.set(cat); q = '';
    if ($selectedToolkitId) { selectedToolkitId.set(null); void tick().then(() => scroller?.scrollTo({ top: 0 })); } else scroller?.scrollTo({ top: 0 });
  }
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

  import { queueAction } from '../lib/toolkit/discovery';
  function open(id: string) {
    secOpen = false;
    queueAction(id,q,getMeta(id)?.keywords);
    menuScroll = scroller?.scrollTop ?? 0;
    try { history.pushState({ jkTool: id }, ''); } catch { /* ignore */ }
    selectedToolkitId.set(id);
    const m = getMeta(id); if (m && $selectedSection !== 'all') selectedSection.set(m.category);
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
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !$selectedToolkitId && !(e.target as HTMLElement).closest('input, textarea, select, [contenteditable]') && !document.getElementById('panel-tools')?.hidden) { e.preventDefault(); searchEl?.focus(); return; }
    if (e.key !== 'Escape' || !$selectedToolkitId || e.defaultPrevented) return;
    const el = e.target as HTMLElement; if (el.closest('.modal, dialog, [role=dialog]')) return;
    if (document.getElementById('panel-tools')?.hidden || document.querySelector('[data-presenting]') || document.fullscreenElement) return;
    back();
  }
  onMount(() => { const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 800)); idle(() => { for (const id of ['word-counter', 'case-converter']) prefetchTool(id); void viewLoader(); }); });
</script>

<svelte:window onpopstate={onPop} onkeydown={onKey} />

<div class="shell" class:secopen={secOpen} class:periodic={meta?.id==='periodic-table'||meta?.id==='formula-directory'} class:bus-open={meta?.id==='bus-protocol-simulators'}>
  <nav class="side" aria-label="Tool sections">
    <button class="all" class:on={!meta && active === 'all'} aria-current={!meta && active === 'all' ? 'true' : undefined} onclick={() => pickSection('all')}>All tools <b>{q.trim() ? hits.length : ALL_META.length}</b></button>
    {#each sections as s (s.cat)}
      <div class="sec">
        <button class:on={meta ? meta.category === s.cat : active === s.cat} aria-current={(meta ? meta.category === s.cat : active === s.cat) ? 'true' : undefined} aria-expanded={isOpen(s.cat)} aria-controls="sub-{s.cat}" onclick={() => toggleSection(s.cat)}><ToolIcon category={s.cat} size={15} /><span>{CATEGORY_LABELS[s.cat]}</span><b>{q.trim() ? s.items.length : s.total}</b><i class="chev" class:open={isOpen(s.cat)} aria-hidden="true">›</i></button>
        {#if isOpen(s.cat)}<ul id="sub-{s.cat}">{#each menuTools.filter(t => t.category === s.cat) as t (t.id)}<li><button class="leaf" class:cur={meta?.id === t.id} aria-current={meta?.id === t.id ? 'page' : undefined} onclick={() => open(t.id)} onpointerenter={() => prefetchTool(t.id)} onfocus={() => prefetchTool(t.id)}>{t.name}</button></li>{/each}</ul>{/if}
      </div>
    {/each}
  </nav>
  <div class="main">
<button class="secbtn" aria-expanded={secOpen} onclick={() => (secOpen = !secOpen)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>{secOpen ? 'Close sections' : (meta ? CATEGORY_LABELS[meta.category] : $selectedSection === 'all' ? 'All sections' : CATEGORY_LABELS[$selectedSection as keyof typeof CATEGORY_LABELS] ?? 'Sections')}<span class="secchev" class:up={secOpen} aria-hidden="true">›</span></button>
<div class="toolkit" bind:this={scroller}>
  <div class="wrap" class:wide={!!meta && def?.id === meta.id && !!def?.wide}>
    {#if meta}
      <div class="topbar">
        <button class="back" onclick={back} aria-label="Back to all tools"><span aria-hidden="true">←</span> All tools</button>
        <nav class="crumb" aria-label="Breadcrumb">{CATEGORY_LABELS[meta.category]} / {meta.name}</nav>
        {#if confirmRm}
          <span class="favconfirm" role="group" aria-label="Remove from favourites?"><span>Remove from favourites?</span><button class="yes" onclick={() => { toggleFavorite(meta.id); confirmRm = false; }}>Remove</button><button onclick={() => (confirmRm = false)}>Keep</button></span>
        {:else}
          <button class="favbtn" class:on={isFav} aria-pressed={isFav} onclick={() => (isFav ? (confirmRm = true) : toggleFavorite(meta.id))} title={isFav ? 'Remove from favourites' : 'Add to favourites (shows in the ★ at the top)'}><span aria-hidden="true">{isFav ? '★' : '☆'}</span> {isFav ? 'Favourite' : 'Add to favourites'}</button>
        {/if}
      </div>
      {#if def && View && def.id === meta.id}
        <View {def} variant={def.audience === 'dev' ? 'dev' : 'simple'} />
        {#if TOOL_ABOUT[meta.id]}<section class="abouttool" aria-label="About {meta.name}"><h3>About this tool</h3><p>{TOOL_ABOUT[meta.id]}</p></section>{/if}
      {:else if loadErr}
        <div class="err" role="alert">{loadErr} <button class="link" onclick={() => { const id = meta.id; selectedToolkitId.set(null); void tick().then(() => selectedToolkitId.set(id)); }}>Retry</button></div>
      {:else}
        <div class="cf-loading" role="status"><span class="cf-spinner" aria-hidden="true"></span>Loading {meta.name}…</div>
      {/if}
      {#if related.length}
        <div class="rel"><h3>More {CATEGORY_LABELS[meta.category].toLowerCase()} tools</h3>
          <div class="list">{#each related as t (t.id)}<button onclick={() => open(t.id)} onpointerenter={() => prefetchTool(t.id)} onfocus={() => prefetchTool(t.id)}><ToolIcon name={t.icon} category={t.category} /><span>{t.name}</span></button>{/each}</div></div>
      {/if}
    {:else}
      <SectionBanner cat={active as ToolCategory | 'all'} count={active === 'all' ? ALL_META.length : shown[0]?.items.length ?? 0} />
      <div class="searchrow"><label class="search"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg><input type="search" bind:this={searchEl} bind:value={q} placeholder="Search tools" aria-label="Search {ALL_META.length} tools" autocomplete="off" spellcheck="false" />{#if q}<button class="clear" onclick={() => { q = ''; searchEl?.focus(); }} aria-label="Clear search">×</button>{:else}<kbd aria-hidden="true">/</kbd>{/if}</label>{#if q.trim()}<span class="found">{hits.length} found</span>{/if}</div>
      {#each shown as g (g.cat)}
        <section class="cat">
          {#if active === 'all'}<h2>{CATEGORY_LABELS[g.cat]} <b>{g.items.length}</b></h2>{/if}
          <div class="list">{#each g.items as t (t.id)}
            <button onclick={() => open(t.id)} onpointerenter={() => { prefetchTool(t.id); void viewLoader(); }} onfocus={() => prefetchTool(t.id)}>
              <ToolIcon name={t.icon} category={t.category} /><span>{t.name}<small>{t.description}</small></span>
            </button>{/each}</div>
        </section>
      {:else}
        <p class="sub">{q.trim() ? `No tools match “${q}”.` : 'Nothing in this section yet.'}</p>
      {/each}
      <p class="note">LLM and dataset tools (tokens, cost, JSONL, chat templates…) are under the LLM section.</p>
    {/if}
  </div>
</div>
</div>
</div>

<style>
  .shell { display: flex; flex: 1; min-height: 0; min-width: 0; }
  .side { width: 232px; flex: none; border-right: 1px solid var(--border); overflow-y: auto; padding: 12px 8px 24px; display: flex; flex-direction: column; gap: 2px; background: var(--bg); }
  .side button { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; background: none; border: 0; border-radius: var(--r-s, 4px); padding: 7px 10px; color: var(--ink-dim); font: inherit; font-size: 13px; cursor: pointer; min-height: 32px; box-sizing: border-box; }
  .side button b { margin-left: auto; font-weight: 400; font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .side button:hover { background: color-mix(in srgb, var(--border) 60%, transparent); color: var(--ink); }
  .side button.on { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--ink); font-weight: 600; }
  .side button :global(svg) { color: var(--muted); flex: none; transition: color .12s; } .side button.on :global(svg), .side button:hover :global(svg), .side button:focus-visible :global(svg) { color: var(--accent); }
  .chev { font-style: normal; margin-left: 4px; color: var(--muted); transition: transform .15s; display: inline-block; width: 10px; text-align: center; } .chev.open { transform: rotate(90deg); }
  .side .all { font-weight: 600; margin-bottom: 4px; }
  .side ul { list-style: none; margin: 2px 0 6px 16px; padding: 0 0 0 8px; border-left: 1px solid var(--border); }
  .side .leaf { font-size: 12.5px; padding: 5px 8px; min-height: 28px; color: var(--ink-dim); } .side .leaf.cur { color: var(--accent); font-weight: 600; background: none; }
  .main { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .toolkit { flex: 1; min-width: 0; min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; }
  .wrap { max-width: 920px; margin: 0 auto; padding: 24px 20px 60px; }
  .wrap.wide { max-width: 1600px; }
  .abouttool { margin: 28px 0 8px; padding-top: 16px; border-top: 1px solid var(--border); max-width: 80ch; } .abouttool h3 { margin: 0 0 8px; font-size: 13px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); } .abouttool p { margin: 0; font-size: 14px; line-height: 1.7; color: var(--ink-dim); }
  .sub { color: var(--ink-dim); margin: 0 0 18px; font-size: 14px; }
  .searchrow { display: flex; align-items: center; gap: 12px; margin: 0 0 4px; }
  .search { position: relative; display: flex; align-items: center; width: min(100%, 260px); }
  .search svg { position: absolute; left: 10px; stroke: var(--muted); fill: none; stroke-width: 2; stroke-linecap: round; pointer-events: none; }
  .search input { width: 100%; height: 32px; box-sizing: border-box; padding: 0 30px 0 32px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; -webkit-appearance: none; appearance: none; }
  .search input::placeholder { color: var(--muted); } .search input::-webkit-search-cancel-button { display: none; }
  .search input:focus { border-color: var(--accent); outline: none; } .search:focus-within svg { stroke: var(--accent); }
  .search kbd { position: absolute; right: 8px; font: inherit; font-size: 11px; line-height: 1; color: var(--muted); border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 2px 5px; pointer-events: none; }
  .search .clear { position: absolute; right: 4px; width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center; background: none; border: 0; border-radius: var(--r-s, 3px); color: var(--muted); font-size: 16px; line-height: 1; cursor: pointer; padding: 0; }
  .search .clear:hover { color: var(--ink); background: color-mix(in srgb, var(--border) 60%, transparent); }
  .found { font-size: 12px; color: var(--muted); }
  @media (hover: none) { .search kbd { display: none; } }
  @media (max-width: 600px) { .search { width: 100%; } }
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
  .back { display: inline-flex; gap: 6px; align-items: center; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 14px; font-weight: 600; padding: 8px 14px; min-height: 40px; cursor: pointer; }
  .back:hover { border-color: var(--accent); color: var(--accent); }
  .favconfirm { margin-left: auto; display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink-dim); } .favconfirm button { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } .favconfirm .yes { background: var(--err, #e5484d); border-color: var(--err, #e5484d); color: #fff; }
  .favbtn { margin-left: auto; display: inline-flex; align-items: center; gap: 7px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink-dim); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; white-space: nowrap; } .favbtn:hover { border-color: var(--accent); color: var(--accent); }
  .favbtn.on { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 55%, var(--border)); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); } .favbtn span { font-size: 15px; line-height: 1; }
  .crumb { color: var(--muted); font-size: 13px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .note { color: var(--muted); font-size: 12px; margin-top: 28px; border-top: 1px solid var(--border); padding-top: 10px; }
  .rel { margin-top: 34px; } .rel h3 { font-size: 11px; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); margin: 0 0 6px; }
  .err { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 10px 14px; font-size: 13px; }
  .link { all: unset; color: var(--accent); cursor: pointer; text-decoration: underline; }
  @media (max-width: 860px) {
    .bus-open .side, .periodic .side { display: none; }
    .periodic .crumb { display: none; }
    .periodic .topbar { flex-wrap:wrap; gap:6px; }
    .bus-open .crumb { overflow-wrap: anywhere; min-width: 0; }
    .bus-open .back { flex-shrink: 0; }
  }
  @media (max-width: 600px) { .wrap { padding: 16px 14px 48px; } .list { columns: 1; } }
  /* Phones: one column. The section menu opens from a button above the content and covers it until a choice is made. */
  .secbtn { display: none; }
  @media (max-width: 760px) {
    .shell { position: relative; }
    .side { display: none; }
    .shell.secopen .side { display: flex; position: absolute; inset: 44px 0 0 0; width: auto; z-index: 20; padding: 8px 10px 24px; border-right: 0; box-shadow: 0 12px 30px rgba(0,0,0,.18); }
    .side button { min-height: 44px; font-size: 14px; }
    .main { display: flex; flex-direction: column; min-width: 0; flex: 1; }
    .secbtn { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; background: var(--surface); border: 0; border-bottom: 1px solid var(--border); color: var(--ink); font: inherit; font-size: 13px; font-weight: 600; text-align: left; cursor: pointer; flex: none; }
    .secbtn svg { color: var(--accent); } .secchev { margin-left: auto; color: var(--muted); transform: rotate(90deg); transition: transform .15s; } .secchev.up { transform: rotate(-90deg); }
    .back, .favbtn { min-height: 40px; }
  }
</style>
