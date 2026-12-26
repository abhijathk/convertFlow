<script lang="ts">
  import { FLAVOR } from '../../lib/flavor';
</script>

<!-- The units section ships as its own Android app (unitsFlow); not shown inside that app itself. -->
{#if !FLAVOR}
  <span class="play" role="img" aria-label="unitsFlow for Android on Google Play: coming soon" title="unitsFlow for Android is coming soon to Google Play">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4.6 2.3 13.3 12l-8.7 9.7c-.4-.2-.6-.6-.6-1.1V3.4c0-.5.2-.9.6-1.1Z" fill="#34a853"/><path d="M16.4 8.9 13.3 12 4.6 2.3c.2-.1.5-.1.8 0l11 6.6Z" fill="#fbbc04"/><path d="M16.4 15.1 5.4 21.7c-.3.1-.6.1-.8 0L13.3 12l3.1 3.1Z" fill="#ea4335"/><path d="m20.2 10.9-3.8-2L13.3 12l3.1 3.1 3.8-2.1c.9-.5.9-1.6 0-2.1Z" fill="#4285f4"/></svg>
    <span class="pt"><small>unitsFlow on</small>Google Play</span>
    <em>Coming soon</em>
  </span>
{/if}

<style>
  .play { margin-left: auto; flex-shrink: 0; display: inline-flex; align-items: center; gap: 8px; padding: 9px 12px 6px 10px; border-radius: var(--r-m, 8px); background: #000; color: #fff; border: 1px solid #5f6368; cursor: default; user-select: none; position: relative; }
  .pt { display: flex; flex-direction: column; line-height: 1.1; font-size: 15px; font-weight: 600; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; letter-spacing: normal; }
  small { font-size: 9.5px; font-weight: 500; text-transform: uppercase; letter-spacing: .04em; opacity: .85; }
  em { position: absolute; top: -11px; right: -6px; line-height: 1.3; font-style: normal; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 999px; background: var(--accent); color: var(--accent-ink, #000); white-space: nowrap; }
  @media (max-width: 560px) { .play { margin-left: 0; } }
</style>
