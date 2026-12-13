<script lang="ts">
  import { onMount } from 'svelte';
  import { shellState } from '../stores/shellState';

  // The editor is a static WebAssembly app served from /image-editor/ (see THIRD-PARTY-NOTICES in that folder).
  // It is ~32 MB, so it starts only the first time this tab is opened, then stays alive (and cached) for the session.
  const mode = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  let src = $state(''), ready = $state(false), slow = $state(false), failed = $state(false), frame = $state<HTMLIFrameElement>();
  onMount(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = shellState.subscribe(s => {
      if (s.activeTab === 'photo' && !src) { src = `/image-editor/index.html?theme=${mode()}`; timer = setTimeout(() => (slow = true), 8000); }
    });
    return () => { unsub(); clearTimeout(timer); };
  });
  // The editor removes its own "Loading…" element once it is running; poll for that instead of trusting the iframe load event.
  $effect(() => {
    if (!src || !frame) return;
    const iv = setInterval(() => {
      try { const d = frame!.contentDocument; if (d && d.location.pathname.startsWith('/image-editor/') && !d.getElementById('photocraft_loading') && d.readyState === 'complete') { ready = true; clearInterval(iv); } } catch { ready = true; clearInterval(iv); }
    }, 250);
    const stop = setTimeout(() => { clearInterval(iv); if (!ready) failed = true; }, 120000);
    return () => { clearInterval(iv); clearTimeout(stop); };
  });
  // Follow the app's light/dark switch without reloading the editor (that would lose the open image).
  onMount(() => {
    const send = () => frame?.contentWindow?.postMessage({ type: 'cf-theme', theme: mode() }, location.origin);
    const mo = new MutationObserver(send); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  });
  const focusEditor = () => frame?.contentWindow?.focus();
</script>

<section class="photo" aria-label="Image Editor">
  {#if src}
    <iframe bind:this={frame} {src} title="Image Editor" allow="fullscreen; clipboard-read; clipboard-write" onload={focusEditor}></iframe>
  {/if}
  {#if !ready}
    <div class="cover" role="status" aria-live="polite">
      {#if failed}
        <p class="t">The Image Editor didn’t start.</p>
        <p>It needs a browser with WebGPU or WebGL2 and about 100 MB of free memory. Try reloading, or use a recent Chrome, Edge, Safari or Firefox.</p>
        <button onclick={() => location.reload()}>Reload</button>
      {:else}
        <div class="spin" aria-hidden="true"></div>
        <p class="t">Loading the Image Editor…</p>
        <p>{slow ? 'The first start downloads about 32 MB of editor code; after that it opens from your browser cache.' : 'Everything runs on your device. Nothing is uploaded.'}</p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .photo { position: relative; flex: 1; min-height: 0; display: flex; background: var(--bg); }
  iframe { flex: 1; width: 100%; height: 100%; border: 0; background: #1b1d22; min-height: 0; }
  .cover { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 10px; text-align: center; padding: 24px; background: var(--bg); color: var(--ink-dim); font-size: 13px; line-height: 1.6; }
  .cover p { margin: 0; max-width: 46ch; } .cover .t { color: var(--ink); font-size: 15px; font-weight: 600; }
  .spin { width: 28px; height: 28px; border-radius: 50%; border: 2px solid var(--border); border-top-color: var(--accent); animation: spin .9s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  button { background: var(--accent); color: var(--accent-ink); border: 0; border-radius: 3px; font: inherit; font-weight: 600; padding: 7px 16px; cursor: pointer; }
  @media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
</style>
