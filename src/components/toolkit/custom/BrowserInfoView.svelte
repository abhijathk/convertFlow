<script lang="ts">
  import { onMount } from 'svelte';
  let rows = $state<[string, string][]>([]);
  onMount(async () => {
    const n = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; downlink?: number; saveData?: boolean }; userAgentData?: { platform?: string; mobile?: boolean; brands?: { brand: string; version: string }[] } };
    const gl = (() => { try { const c = document.createElement('canvas').getContext('webgl'); const e = c?.getExtension('WEBGL_debug_renderer_info'); return e ? String(c!.getParameter(e.UNMASKED_RENDERER_WEBGL)) : c ? 'WebGL available' : 'not available'; } catch { return 'not available'; } })();
    const tz = Intl.DateTimeFormat().resolvedOptions();
    let storage = '—'; try { const e = await navigator.storage?.estimate?.(); if (e?.quota) storage = `${((e.usage ?? 0) / 1048576).toFixed(1)} MB used of ${(e.quota / 1073741824).toFixed(1)} GB`; } catch { /* ignore */ }
    const r: [string, string][] = [['User agent', n.userAgent], ['Platform', n.userAgentData?.platform ?? n.platform], ['Browser brands', n.userAgentData?.brands?.map(b => `${b.brand} ${b.version}`).join(', ') ?? '—'], ['Language', `${n.language} (${n.languages?.join(', ')})`], ['Time zone', `${tz.timeZone} · ${new Date().toString().match(/GMT[+-]\d{4}/)?.[0] ?? ''}`], ['Screen', `${screen.width} × ${screen.height} @ ${devicePixelRatio}x · ${screen.colorDepth}-bit`], ['Window', `${innerWidth} × ${innerHeight}`], ['CPU threads', String(n.hardwareConcurrency ?? '—')], ['Memory (approx)', n.deviceMemory ? `${n.deviceMemory} GB` : '—'], ['Touch points', String(n.maxTouchPoints)], ['Online', n.onLine ? 'Yes' : 'No'], ['Connection', n.connection ? `${n.connection.effectiveType ?? ''} ${n.connection.downlink ? n.connection.downlink + ' Mbps' : ''}${n.connection.saveData ? ' · data saver' : ''}` : '—'], ['Cookies enabled', n.cookieEnabled ? 'Yes' : 'No'], ['Do Not Track', n.doNotTrack === '1' ? 'On' : 'Off / unset'], ['Dark mode', matchMedia('(prefers-color-scheme: dark)').matches ? 'Yes' : 'No'], ['Reduced motion', matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Yes' : 'No'], ['GPU', gl], ['Storage', storage], ['Secure context', isSecureContext ? 'Yes' : 'No'], ['Service workers', 'serviceWorker' in n ? 'Supported' : 'No'], ['WebAssembly', typeof WebAssembly === 'object' ? 'Supported' : 'No'], ['Clipboard API', n.clipboard ? 'Supported' : 'No']];
    rows = r;
  });
  async function copy() { await navigator.clipboard?.writeText(rows.map(([k, v]) => `${k}: ${v}`).join('\n')); }
</script>
<div class="b">
  <p class="note">Everything here is read locally from your browser. Nothing is sent anywhere.</p>
  <dl>{#each rows as [k, v]}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl>
  <button onclick={copy}>Copy all</button>
</div>
<style>
  .b { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; } .note { margin: 0; color: var(--muted); font-size: 12px; } dl { margin: 0; width: 100%; } dl div { display: grid; grid-template-columns: 160px 1fr; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 13px; } dt { color: var(--muted); } dd { margin: 0; color: var(--ink); word-break: break-word; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover { border-color: var(--accent); } @media (max-width: 560px) { dl div { grid-template-columns: 1fr; gap: 2px; } }
</style>
