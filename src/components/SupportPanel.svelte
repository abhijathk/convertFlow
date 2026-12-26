<script lang="ts">
  import { appSettings } from '../stores/appSettings';
  import { shellState } from '../stores/shellState';
  import { isDesktop } from '../lib/tauri-runtime';

  let visible = $derived($appSettings.showSupportPanel);
  let compact = $derived($appSettings.supportPanelCompact);

  // The support bar is hidden entirely from Settings → Appearance → "Show
  // support panel"; the in-bar control only collapses it to one line.
  /** Hide the bar (Settings → Appearance → Show the sponsor bar turns it back on). */
  function hideBar() { appSettings.update(s => ({ ...s, showSupportPanel: false })); }
  function toggleCompact() {
    appSettings.update(s => ({ ...s, supportPanelCompact: !s.supportPanelCompact }));
  }

  const desktop = isDesktop();

  async function openExternal(url: string) {
    if (desktop) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  function handleBannerClick(e: MouseEvent) {
    e.preventDefault();
    openExternal('https://retroarcadegames.games/');
  }

</script>

{#if visible}
  <aside class="support-panel" class:compact role="complementary" aria-label="Support convertFlow">
    {#if compact}
      <!-- Slim single-line mode: sponsor stays visible as a text link;
           reclaims ~50px of vertical space for the editor. -->
      <span class="compact-title">Free, no signup, no tracking.</span>
      <span class="compact-dot" aria-hidden="true">·</span>
      <span class="ad-label" aria-hidden="true">sponsored</span>
      <a
        class="compact-sponsor"
        href="https://retroarcadegames.games/"
        target="_blank"
        rel="noopener noreferrer sponsored"
        onclick={handleBannerClick}
      >RETRO-BOX — 24 free arcade games ↗</a>
      <span class="compact-spacer" aria-hidden="true"></span>
    {:else}
    <div class="support-section coffee">
      <span class="support-icon" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 6h8v4a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6Z"/>
          <path d="M11 7h1.5a1.5 1.5 0 0 1 0 3H11"/>
          <path d="M5 2v2M7 2v2M9 2v2"/>
        </svg>
      </span>
      <div class="support-text">
        <span class="support-title">Free, no signup, no tracking.</span>
        <span class="support-sub">If convertFlow saved you time, a coffee helps keep it that way.</span>
      </div>
    </div>
    <div class="support-divider" aria-hidden="true"></div>
    <div class="support-section ad-slot" aria-label="Sponsored">
      <span class="ad-label" aria-hidden="true">sponsored</span>

      <!-- Live sponsor: RETRO-BOX (retroarcadegames.games) — swaps dark/light per theme -->
      <a
        class="retro-banner"
        class:retro-banner-dark={$shellState.theme === 'dark'}
        class:retro-banner-light={$shellState.theme === 'light'}
        href="https://retroarcadegames.games/"
        target="_blank"
        rel="noopener noreferrer sponsored"
        onclick={handleBannerClick}
        aria-label="RETRO-BOX — play 24 classic arcade games free, opens retroarcadegames.games"
      >
        <span class="retro-corner retro-tl"></span>
        <span class="retro-corner retro-tr"></span>
        <span class="retro-corner retro-bl"></span>
        <span class="retro-corner retro-br"></span>

        <span class="retro-id">
          <span class="retro-brand">RETRO-<span>BOX</span></span>
          <span class="retro-sub">FREE · BROWSER · NO ADS<br>IN GAME</span>
        </span>

        <span class="retro-icons">
          <span class="retro-icon-cell">
            <svg width="22" height="22" viewBox="0 0 8 8" style="image-rendering:pixelated">
              <rect x="1" y="3" width="5" height="1" class="retro-fill-1"/>
              <rect x="1" y="4" width="2" height="1" class="retro-fill-1"/>
              <rect x="5" y="4" width="2" height="3" class="retro-fill-1"/>
              <rect x="1" y="5" width="1" height="1" class="retro-fill-1"/>
            </svg>
            <span class="retro-ic-lbl">SNAKE</span>
          </span>
          <span class="retro-icon-cell">
            <svg width="22" height="22" viewBox="0 0 8 8" style="image-rendering:pixelated">
              <rect x="3" y="1" width="2" height="1" class="retro-fill-2"/>
              <rect x="2" y="2" width="4" height="1" class="retro-fill-2"/>
              <rect x="1" y="3" width="6" height="2" class="retro-fill-2"/>
              <rect x="2" y="6" width="1" height="1" class="retro-fill-2"/>
              <rect x="5" y="6" width="1" height="1" class="retro-fill-2"/>
            </svg>
            <span class="retro-ic-lbl">TETRIS</span>
          </span>
          <span class="retro-icon-cell">
            <svg width="22" height="22" viewBox="0 0 8 8" style="image-rendering:pixelated">
              <rect x="1" y="3" width="2" height="2" class="retro-fill-3"/>
              <rect x="5" y="3" width="2" height="2" class="retro-fill-3"/>
              <rect x="3" y="1" width="2" height="6" class="retro-fill-3"/>
            </svg>
            <span class="retro-ic-lbl">PONG</span>
          </span>
          <span class="retro-icon-cell">
            <svg width="22" height="22" viewBox="0 0 8 8" style="image-rendering:pixelated">
              <rect x="2" y="1" width="4" height="1" class="retro-fill-4"/>
              <rect x="1" y="2" width="1" height="4" class="retro-fill-4"/>
              <rect x="6" y="2" width="1" height="4" class="retro-fill-4"/>
              <rect x="2" y="6" width="4" height="1" class="retro-fill-4"/>
              <rect x="3" y="3" width="2" height="2" class="retro-fill-4"/>
            </svg>
            <span class="retro-ic-lbl">MORE</span>
          </span>
        </span>

        <span class="retro-mid">
          <span class="retro-tag1">Play <em>24 classic arcade games</em> — free, forever</span>
          <span class="retro-tag2">No sign-up · no plugins · no cost · instant play in browser</span>
        </span>

        <span class="retro-cta">
          <span class="retro-play-arrow">►</span>
          <span class="retro-cta-btn">PLAY NOW</span>
        </span>
      </a>

    </div>
    {/if}
    <button class="support-min" onclick={toggleCompact} title={compact ? 'Expand support panel' : 'Collapse to one line'} aria-label={compact ? 'Expand support panel' : 'Collapse support panel to one line'} aria-expanded={!compact}>{compact ? '+' : '−'}</button>
    <button class="support-min" onclick={hideBar} title="Hide this bar (turn it back on in Settings → Appearance)" aria-label="Hide the sponsor bar">×</button>
  </aside>
{/if}

<style>
  .support-panel {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 8px 16px;
    background: var(--surface);
    border-top: 1px solid var(--border);
    font-size: 12px;
    flex-shrink: 0;
    position: relative;
  }
  .support-section {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .support-section.coffee { flex: 1 1 auto; min-width: 220px; }
  .support-section.ad-slot { flex: 1 1 auto; justify-content: flex-end; min-width: 0; gap: 10px; }

  .support-icon { display: inline-flex; align-items: center; flex-shrink: 0; }
  .support-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .support-title { color: var(--ink); font-weight: 500; }
  .support-sub   { color: var(--ink-dim); font-size: 11px; }

  .support-divider {
    width: 1px;
    height: 28px;
    background: var(--border);
    flex-shrink: 0;
  }

  .ad-label {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
    padding: 2px 7px;
    border-radius: var(--r-s, 3px);
    font-weight: 600;
    flex-shrink: 0;
  }

  /* ── RETRO-BOX sponsored banner — 600 × 60, dark/light per app theme ───── */
  .retro-banner {
    --retro-bg: color-mix(in srgb, var(--accent) 5%, var(--bg));
    --retro-edge: color-mix(in srgb, var(--accent) 32%, var(--border));
    --retro-rule: color-mix(in srgb, var(--accent) 14%, var(--border));
    width: 600px;
    height: 60px;
    flex-shrink: 0;
    display: flex;
    align-items: stretch;
    font-family: 'Courier New', 'Courier', monospace;
    cursor: pointer;
    position: relative;
    overflow: hidden;
    text-decoration: none;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .retro-banner-dark {
    background: var(--retro-bg);
    border: 1px solid var(--retro-edge);
    box-shadow: 2px 2px 0 #000;
  }
  .retro-banner-dark:hover {
    border-color: var(--accent);
  }
  .retro-banner-light {
    background: var(--retro-bg);
    border: 1px solid var(--retro-edge);
    box-shadow: 2px 2px 0 var(--retro-edge);
  }
  .retro-banner-light:hover {
    border-color: var(--accent);
    box-shadow: 2px 2px 0 var(--accent);
  }

  .retro-corner {
    position: absolute;
    width: 4px;
    height: 4px;
  }
  .retro-banner-dark .retro-corner { background: var(--accent); }
  .retro-banner-light .retro-corner { background: var(--accent); }
  .retro-tl { top: 0; left: 0; }
  .retro-tr { top: 0; right: 0; }
  .retro-bl { bottom: 0; left: 0; }
  .retro-br { bottom: 0; right: 0; }

  /* Brand block */
  .retro-id {
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 0 14px;
    flex-shrink: 0;
    width: 142px;
  }
  .retro-banner-dark .retro-id { border-right: 1px solid var(--retro-rule); }
  .retro-banner-light .retro-id { border-right: 1px solid var(--retro-rule); }
  .retro-brand {
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.04em;
    line-height: 1;
  }
  .retro-banner-dark .retro-brand { color: var(--ink); }
  .retro-banner-light .retro-brand { color: var(--ink); }
  .retro-brand :global(span) { /* the "BOX" half */ }
  .retro-banner-dark .retro-brand :global(span) { color: var(--accent); }
  .retro-banner-light .retro-brand :global(span) { color: var(--accent); }
  .retro-sub {
    font-size: 7px;
    letter-spacing: 0.08em;
    margin-top: 4px;
  }
  .retro-banner-dark .retro-sub { color: var(--ink-dim); }
  .retro-banner-light .retro-sub { color: var(--ink-dim); }

  /* Game icons */
  .retro-icons {
    display: flex;
    align-items: stretch;
    flex-shrink: 0;
  }
  .retro-banner-dark .retro-icons { border-right: 1px solid var(--retro-rule); }
  .retro-banner-light .retro-icons { border-right: 1px solid var(--retro-rule); }
  .retro-icon-cell {
    width: 38px;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
  }
  .retro-banner-dark .retro-icon-cell { border-right: 1px solid var(--border); }
  .retro-banner-light .retro-icon-cell { border-right: 1px solid var(--border); }
  .retro-banner-dark .retro-icon-cell:last-child,
  .retro-banner-light .retro-icon-cell:last-child { border-right: none; }
  .retro-ic-lbl {
    font-size: 6px;
    letter-spacing: 0.06em;
    font-weight: 700;
  }
  .retro-banner-dark .retro-ic-lbl { color: var(--ink-dim); }
  .retro-banner-light .retro-ic-lbl { color: var(--ink-dim); }

  /* Pixel-art SVG fills swap per theme */
  .retro-banner-dark :global(.retro-fill-1) { fill: var(--accent); }
  .retro-banner-light :global(.retro-fill-1) { fill: var(--accent); }
  .retro-banner-dark :global(.retro-fill-2) { fill: #3a9870; }
  .retro-banner-light :global(.retro-fill-2) { fill: #3a7860; }
  .retro-banner-dark :global(.retro-fill-3) { fill: #9860d8; }
  .retro-banner-light :global(.retro-fill-3) { fill: #7848c8; }
  .retro-banner-dark :global(.retro-fill-4) { fill: #d84820; }
  .retro-banner-light :global(.retro-fill-4) { fill: #c84820; }

  /* Tagline */
  .retro-mid {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 0 14px;
    overflow: hidden;
    min-width: 0;
  }
  .retro-tag1 {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.02em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .retro-banner-dark .retro-tag1 { color: var(--ink); }
  .retro-banner-light .retro-tag1 { color: var(--ink); }
  .retro-tag1 :global(em) {
    font-style: normal;
  }
  .retro-banner-dark .retro-tag1 :global(em) { color: var(--accent); }
  .retro-banner-light .retro-tag1 :global(em) { color: var(--accent); }
  .retro-tag2 {
    font-size: 7px;
    letter-spacing: 0.04em;
    margin-top: 3px;
    white-space: nowrap;
  }
  .retro-banner-dark .retro-tag2 { color: var(--ink-dim); }
  .retro-banner-light .retro-tag2 { color: var(--ink-dim); }

  /* PLAY NOW CTA */
  .retro-cta {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    padding: 0 14px;
    gap: 8px;
  }
  .retro-banner-dark .retro-cta { border-left: 1px solid var(--retro-rule); }
  .retro-banner-light .retro-cta { border-left: 1px solid var(--retro-rule); }
  .retro-play-arrow {
    font-size: 13px;
    flex-shrink: 0;
  }
  .retro-banner-dark .retro-play-arrow { color: var(--accent); }
  .retro-banner-light .retro-play-arrow { color: var(--accent); }
  .retro-cta-btn {
    font-family: 'Courier New', 'Courier', monospace;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.12em;
    padding: 7px 13px;
    white-space: nowrap;
    transition: background 0.15s, color 0.15s, border-color 0.15s;
  }
  .retro-banner-dark .retro-cta-btn {
    background: var(--ink);
    color: var(--retro-bg);
    border: 1px solid var(--ink);
  }
  .retro-banner-dark:hover .retro-cta-btn {
    background: var(--retro-bg);
    color: var(--ink);
    border-color: var(--ink);
  }
  .retro-banner-light .retro-cta-btn {
    background: var(--ink);
    color: var(--retro-bg);
    border: none;
  }
  .retro-banner-light:hover .retro-cta-btn {
    background: color-mix(in srgb, var(--ink) 78%, var(--accent));
    color: var(--retro-bg);
  }

  .support-panel.compact {
    padding: 3px 16px;
    gap: 8px;
    font-size: 11px;
    min-height: 26px;
  }
  .compact-title { color: var(--ink-dim); white-space: nowrap; }
  .compact-dot { color: var(--muted); }
  .compact-sponsor {
    color: var(--accent);
    text-decoration: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }
  .compact-sponsor:hover { text-decoration: underline; }
  .compact-spacer { flex: 1; }

  .support-min {
    background: none;
    border: none;
    color: var(--muted);
    font-size: 15px;
    line-height: 1;
    cursor: pointer;
    padding: 4px 6px;
    border-radius: var(--r-s, 3px);
    flex-shrink: 0;
  }
  .support-min:hover { color: var(--ink); background: var(--border); }


  /* On narrow desktops, drop the 600px banner but keep the
     "sponsored" badge so the slot is still recognisable. */
  @media (max-width: 1000px) {
    .retro-banner { display: none; }
  }
  @media (max-width: 700px) {
    /* phones: always one slim line; the sponsor link shortens with an ellipsis */
    .support-panel.compact { flex-wrap: nowrap; white-space: nowrap; overflow: hidden; }
    .support-panel.compact .compact-title, .support-panel.compact .compact-dot { display: none; }
    .support-panel.compact .compact-sponsor { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .support-panel { flex-wrap: wrap; }
    .support-divider { display: none; }
    .support-section.ad-slot { display: none; }
  }
</style>
