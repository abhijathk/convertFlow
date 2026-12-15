<script lang="ts">
  import brandMark from '../../ConvertFlow-UI-Kit/icons/brand.svg?url';
  import type { Snippet } from 'svelte';
  let { children, settings }: { children:Snippet; settings:Snippet } = $props();
  import { openPalette, shellState, navigateHome } from '../stores/shellState';
  import { shortcut } from '../lib/platform';
  import { getActiveFile } from '../stores/editorState';
  import { convertState } from '../stores/convertState';
  import { chunkState } from '../stores/chunkState';
  import { encodeConvertShare, encodeEditorShare, encodeChunkShare } from '../lib/share-url';
  import { isDesktop } from '../lib/tauri-runtime';
  import { t as tr } from '../lib/i18n';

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

  let shareFeedback = $state('');
  let shareTimer: ReturnType<typeof setTimeout> | undefined;
  function handleKeydown(e: KeyboardEvent) {
    if (e.key !== '?') return;
    if (desktop) return; // no help page in desktop build
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement).isContentEditable) return;
    e.preventDefault();
    window.open('/help', '_blank');
  }

  function copyShare() {
    const tab = $shellState.activeTab;
    let encoded = '';
    let param = '';

    if (tab === 'convert') {
      const s = $convertState;
      if (!s.editorContent.trim()) return;
      encoded = encodeConvertShare(s.presetId, s.editorContent);
      param = `t=convert&s=${encoded}`;
    } else if (tab === 'chunk') {
      const s = $chunkState;
      encoded = encodeChunkShare(s.strategy, s.embedderId, s.chunkSize, s.chunkOverlap);
      param = `t=chunk&s=${encoded}`;
    } else if (tab === 'editor') {
      const file = getActiveFile();
      if (!file) return;
      encoded = encodeEditorShare(file.name, file.content);
      param = `t=editor&s=${encoded}`;
    } else if (tab === 'tools') {
      param = `t=tools`;
    }

    if (!param) {
      if (shareTimer) clearTimeout(shareTimer);
      shareFeedback = 'nothing to share';
      shareTimer = setTimeout(() => (shareFeedback = ''), 2200);
      return;
    }
    const url = `${location.origin}${location.pathname}#${param}`;
    navigator.clipboard.writeText(url).then(() => {
      if (shareTimer) clearTimeout(shareTimer);
      shareFeedback = 'link copied';
      shareTimer = setTimeout(() => (shareFeedback = ''), 2200);
    });
  }

</script>

<svelte:window onkeydown={handleKeydown} />

<header class="topbar aqua-chrome">
  <a href="/" class="brand" onclick={navigateHome} aria-label="convertFlow home">
    <img src={brandMark} alt="" width="29" height="29" />
    <span>convert<span class="flow">Flow</span></span>
  </a>

  {@render children()}
  <nav class="actions" aria-label="Workspace actions">
    <button class="search-trigger" onclick={openPalette} aria-label="Search commands and tools ({kK})" aria-haspopup="dialog" aria-expanded={$shellState.paletteOpen} title="Search commands and tools ({kK})">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.25"/><path d="m16 16 5 5"/></svg>
    </button>
    <button onclick={copyShare} class:share-ok={!!shareFeedback} aria-label="Copy share link for current tab" title={$tr('top.share')}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
        <path d="M8.6 10.5 15.4 6.5M8.6 13.5l6.8 4"/>
      </svg>
    </button>
    <span class="share-feedback" role="status">{shareFeedback}</span>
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
      <span>{$tr('top.support')}</span>
    </button>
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
    border-radius: 8px;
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
  .actions button.share-ok { color: var(--ok); }
  .share-feedback:not(:empty) {
    position: absolute;
    z-index: 210;
    inset-block-start: calc(100% + 7px);
    inset-inline-start: 0;
    background: var(--cf-inverse-surface);
    color: var(--cf-inverse-on-surface);
    box-shadow: var(--cf-elevation-2);
    border-radius: 10px;
    padding: 9px 13px;
    white-space: nowrap;
  }
  .actions button.support-link {
    background: var(--cf-primary-container);
    color: var(--cf-on-primary-container);
    width: auto;
    height: 33px;
    padding: 0 14px;
    margin: 0 5px;
    gap: 6px;
    border-radius: 24px;
    font-weight: 600;
    text-transform: capitalize;
  }
  .actions .support-link svg { stroke-width: 1.25; }
  .actions button.support-link:hover { background: var(--accent); color: var(--accent-ink); }
  @media (max-width: 1150px) {
    .actions button.support-link { width: 36px; height: 36px; padding: 0; margin: 0; }
    .support-link span { display: none; }
  }
  @media (max-width: 950px) {
    .topbar { grid-template-columns: 1fr auto; grid-template-rows: 46px 40px; padding: 0 10px; }
  }
  @media (max-width: 440px) {
    .topbar { padding: 0 6px; column-gap: 4px; }
    .brand { font-size: 16px; gap: 6px; }
    .brand img { width: 25px; height: 25px; }
    .actions { gap: 0; }
  }
  @media (max-width: 335px) {
    .brand > span { display: none; }
  }
</style>
