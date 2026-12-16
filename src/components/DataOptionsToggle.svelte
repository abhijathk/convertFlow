<script lang="ts">
  import { t as tr } from '../lib/i18n';
  let { summary }: { summary: string } = $props();
  let expanded = $state(false);
</script>

<button class="data-options" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
  <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" aria-hidden="true">
    <path d="M3 7h4m6 0h8M3 17h9m6 0h3"/><circle cx="10" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>
  </svg>
  {$tr('set.settingsTitle')}
  <span>{summary}</span>
  <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true">
    <path d={expanded ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}/>
  </svg>
</button>

<style>
  .data-options { display: none; }
  @media (max-width: 768px) {
    .data-options {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 var(--gap);
      min-height: 38px;
      background: var(--bg);
      color: var(--accent);
      border: 1px solid var(--border);
      border-top: 0;
      padding: 0 12px;
      font: 500 13px var(--font-family-mono);
      cursor: pointer;
    }
    .data-options[aria-expanded=false] { border-radius: 0 0 4px 4px; }
    span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: end; color: var(--ink-dim); font-size: 12px; }
  }
</style>
