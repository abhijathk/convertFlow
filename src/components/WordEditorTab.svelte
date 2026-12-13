<script lang="ts">
  import { onMount } from 'svelte';
  import { shellState } from '../stores/shellState';

  // The editor is a static WebAssembly app served from /word-editor/ (see THIRD-PARTY-NOTICES in that folder).
  // It is ~45 MB, so it starts only the first time this tab is opened, then stays alive (and cached) for the session.
  const mode = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  let progress = $state<number | null>(null);
  let src = $state(''), ready = $state(false), slow = $state(false), failed = $state(false), frame = $state<HTMLIFrameElement>();
  onMount(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = shellState.subscribe(s => {
      if (s.activeTab === 'word' && !src) { src = `/word-editor/index.html?theme=${mode()}`; timer = setTimeout(() => (slow = true), 8000); }
    });
    return () => { unsub(); clearTimeout(timer); };
  });
  // The editor removes its own "Loading…" element once it is running; poll for that instead of trusting the iframe load event.
  $effect(() => {
    if (!src || !frame) return;
    const iv = setInterval(() => {
      try { const d = frame!.contentDocument; if (d && d.location.pathname.startsWith('/word-editor/') && !d.getElementById('wordcraft_loading') && d.readyState === 'complete') { ready = true; clearInterval(iv); } } catch { ready = true; clearInterval(iv); }
    }, 250);
    const stop = setTimeout(() => { clearInterval(iv); if (!ready) failed = true; }, 120000);
    return () => { clearInterval(iv); clearTimeout(stop); };
  });
  onMount(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame?.contentWindow || event.data?.type !== 'cf-word-progress') return;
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

<section class="photo" aria-label="Word Editor">
  {#if src}
    <iframe bind:this={frame} {src} title="Word Editor" allow="fullscreen; clipboard-read; clipboard-write" onload={focusEditor}></iframe>
  {/if}
  {#if !ready}
    <div class="cover" role="status" aria-live="polite">
      {#if failed}
        <p class="t">The Word Editor didn’t start.</p>
        <p>It needs a browser with WebGPU or WebGL2 and about 100 MB of free memory. Try reloading, or use a recent Chrome, Edge, Safari or Firefox.</p>
        <button onclick={() => location.reload()}>Reload</button>
      {:else}
        <p class="t">{progress === null ? 'Preparing Word Editor…' : `Loading Word Editor… ${progress}%`}</p>
        {#if progress !== null}<div class="progress" role="progressbar" aria-label="Downloading Word Editor" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}><span style={`width: ${progress}%`}></span></div>{/if}
        {#if slow}<p>Preparing the editor on your device.</p>{/if}
      {/if}
    </div>
  {/if}
</section>

<style>
  .photo { position: relative; flex: 1; min-height: 0; display: flex; background: var(--bg); }
  iframe { flex: 1; width: 100%; height: 100%; border: 0; background: #1b1d22; min-height: 0; }
  .cover { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 10px; text-align: center; padding: 24px; background: var(--bg); color: var(--ink-dim); font-size: 13px; line-height: 1.6; }
  .cover p { margin: 0; max-width: 46ch; } .cover .t { color: var(--ink); font-size: 15px; font-weight: 600; }
  .progress { width: min(240px, 70vw); height: 3px; background: var(--border); overflow: hidden; }
  .progress span { display: block; height: 100%; background: var(--accent); transition: width .15s ease; }
  button { background: var(--accent); color: var(--accent-ink); border: 0; border-radius: 3px; font: inherit; font-weight: 600; padding: 7px 16px; cursor: pointer; }
  @media (prefers-reduced-motion: reduce) { .progress span { transition: none; } }
</style>
