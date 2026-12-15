<script lang="ts">
  import { onMount } from 'svelte';
  import { shellState } from '../stores/shellState';

  // The notepad is a WebAssembly app served from /notepad/.
  // It starts only the first time this tab is opened, then stays alive (and cached) for the session.
  const mode = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  let progress = $state<number | null>(null);
  let src = $state(''), ready = $state(false), slow = $state(false), failed = $state(false), frame = $state<HTMLIFrameElement>();
  onMount(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = shellState.subscribe(s => {
      if (s.activeTab === 'notepad' && !src) { src = `/notepad/index.html?v=aqua-notepad-fullwidth-2&theme=${mode()}`; timer = setTimeout(() => (slow = true), 8000); }
    });
    return () => { unsub(); clearTimeout(timer); };
  });
  // The editor removes its own "Loading…" element once it is running; poll for that instead of trusting the iframe load event.
  $effect(() => {
    if (!src || !frame) return;
    const iv = setInterval(() => {
      try { const d = frame!.contentDocument; if (d && d.location.pathname.startsWith('/notepad/') && !d.getElementById('loading') && d.readyState === 'complete') { ready = true; clearInterval(iv); } } catch { ready = true; clearInterval(iv); }
    }, 250);
    const stop = setTimeout(() => { clearInterval(iv); if (!ready) failed = true; }, 120000);
    return () => { clearInterval(iv); clearTimeout(stop); };
  });
  onMount(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame?.contentWindow || event.data?.type !== 'cf-notepad-progress') return;
      const value = event.data.progress;
      progress = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  });
  // Follow the app's light/dark switch without reloading the editor.
  onMount(() => {
    const send = () => frame?.contentWindow?.postMessage({ type: 'cf-theme', theme: mode() }, location.origin);
    const mo = new MutationObserver(send); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  });
  const focusEditor = () => frame?.contentWindow?.focus();
</script>

<section class="photo" aria-label="Notepad">
  {#if src}
    <iframe bind:this={frame} {src} title="Notepad" allow="fullscreen; clipboard-read; clipboard-write" onload={focusEditor}></iframe>
  {/if}
  {#if !ready}
    <div class="cover" role="status" aria-live="polite">
      {#if failed}
        <p class="t">Notepad didn’t start.</p>
        <p>It needs a browser with WebGL2 or WebGPU. Try reloading, or use a recent Chrome, Edge, Safari or Firefox.</p>
        <button onclick={() => location.reload()}>Reload</button>
      {:else}
        <p class="t">{progress === null ? 'Preparing Notepad…' : `Loading Notepad… ${progress}%`}</p>
        {#if progress !== null}<div class="progress" role="progressbar" aria-label="Downloading Notepad" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}><span style={`width: ${progress}%`}></span></div>{/if}
        {#if slow}<p>Preparing the editor on your device.</p>{/if}
      {/if}
    </div>
  {/if}
</section>

<style>
  .photo {
    --bg: #12181f;
    --ink: #edf5f7;
    --ink-dim: #a9bcc6;
    --accent: #50e0e0;
    --accent-ink: #003638;
    --border: #40515d;
    font-family: Inter, system-ui, sans-serif;
    position: relative; flex: 1; min-height: 0; display: flex; background: var(--bg); }
  :global([data-theme="light"]) .photo {
    --bg: #f4f8fa;
    --ink: #10212b;
    --ink-dim: #52646f;
    --accent: #007e87;
    --accent-ink: white;
    --border: #cfdce2;
  }
  iframe { flex: 1; width: 100%; height: 100%; border: 0; background: var(--bg); min-height: 0; }
  .cover { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 10px; text-align: center; padding: 24px; background: var(--bg); color: var(--ink-dim); font-size: 13px; line-height: 1.6; }
  .cover p { margin: 0; max-width: 46ch; } .cover .t { color: var(--ink); font-size: 15px; font-weight: 600; }
  .progress { width: min(240px, 70vw); height: 5px; border-radius: 999px; background: var(--border); overflow: hidden; }
  .progress span { display: block; height: 100%; background: var(--accent); transition: width .15s ease; }
  button { background: var(--accent); color: var(--accent-ink); border: 0; border-radius: 999px; font: inherit; font-weight: 600; padding: 7px 16px; cursor: pointer; }
  @media (prefers-reduced-motion: reduce) { .progress span { transition: none; } }
</style>
