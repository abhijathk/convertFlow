<script lang="ts">
  import { onMount } from 'svelte';
  import { shellState } from '../stores/shellState';
  import { appSettings } from '../stores/appSettings';

  // The editor is a static WebAssembly app served from /image-editor/ (see THIRD-PARTY-NOTICES in that folder).
  // It is ~32 MB, so it starts only the first time this tab is opened, then stays alive (and cached) for the session.
  // The new editor (brushFlow design, public/brushflow-editor) is a preview behind a setting, or ?editor=new.
  const useNew = () => $appSettings.photoNew || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('editor') === 'new');
  const editorUrl = () => (useNew() ? `/brushflow-editor/index.html?theme=${mode()}` : `/image-editor/index.html?theme=${mode()}`);
  const mode = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  let src = $state(''), ready = $state(false), slow = $state(false), failed = $state(false), frame = $state<HTMLIFrameElement>();
  // The editor needs a large screen (and a lot of memory); on phones it is not loaded at all and a message says why.
  const SMALL = '(max-width: 820px)';
  let small = $state(typeof matchMedia !== 'undefined' && matchMedia(SMALL).matches), anyway = $state(false);
  onMount(() => { const mq = matchMedia(SMALL), on = () => (small = mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); });
  onMount(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = shellState.subscribe(s => {
      if (s.activeTab === 'photo' && !src && (!small || anyway)) { src = editorUrl(); timer = setTimeout(() => (slow = true), 8000); }
    });
    return () => { unsub(); clearTimeout(timer); };
  });
  // The editor removes its own "Loading…" element once it is running; poll for that instead of trusting the iframe load event.
  $effect(() => {
    if (!src || !frame) return;
    const iv = setInterval(() => {
      try { const d = frame!.contentDocument; if (d && /^\/(image-editor|brushflow-editor)\//.test(d.location.pathname) && !d.getElementById('photocraft_loading') && !d.getElementById('loading') && d.readyState === 'complete') { ready = true; clearInterval(iv); } } catch { ready = true; clearInterval(iv); }
    }, 250);
    const stop = setTimeout(() => { clearInterval(iv); if (!ready) failed = true; }, 120000);
    return () => { clearInterval(iv); clearTimeout(stop); };
  });
  // Follow the app's light/dark switch without reloading the editor (that would lose the open image).
  onMount(() => {
    const send = () => frame?.contentWindow?.postMessage({ type: 'cf-theme', theme: mode() }, location.origin);
    const mo = new MutationObserver(send); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent', 'data-a11y-contrast'] });
    return () => mo.disconnect();
  });
  async function openImageTools() { const { selectedSection } = await import('../stores/toolkitState'); selectedSection.set('images'); const { setTab } = await import('../stores/shellState'); setTab('tools'); }
  const focusEditor = () => {
    frame?.contentWindow?.focus();
    frame?.contentWindow?.postMessage({ type: 'cf-theme', theme: mode() }, location.origin);
  };
</script>

<section class="photo" aria-label="Image Editor">
  {#if small && !anyway}
    <div class="cover big" role="status">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
      <p class="t">The Image Editor is made for big screens</p>
      <p>Its layers, panels and tools need a laptop, desktop or large tablet. For quick edits on this device, the image tools (resize, crop, compress, convert, remove background) work well on a phone.</p>
      <div class="row"><a class="btn" href="/app/?tab=tools&tool=image-converter" onclick={(e) => { e.preventDefault(); openImageTools(); }}>Open image tools</a><button class="ghost" onclick={() => { anyway = true; src = editorUrl(); }}>Open it anyway</button></div>
    </div>
  {:else}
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
        <span class="cf-spinner" aria-hidden="true"></span>
        <p class="t">Loading the Image Editor…</p>
        <p>{slow ? 'The first start downloads about 32 MB of editor code; after that it opens from your browser cache.' : 'Everything runs on your device. Nothing is uploaded.'}</p>
      {/if}
    </div>
  {/if}
  {/if}
</section>

<style>
  .photo { position: relative; flex: 1; min-height: 0; display: flex; background: var(--bg); }
  iframe { flex: 1; width: 100%; height: 100%; border: 0; background: #1b1d22; min-height: 0; }
  .cover { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 10px; text-align: center; padding: 24px; background: var(--bg); color: var(--ink-dim); font-size: 13px; line-height: 1.6; }
  .cover p { margin: 0; max-width: 46ch; } .cover .t { color: var(--ink); font-size: 15px; font-weight: 600; }
  .cover.big svg { color: var(--accent); margin-bottom: 4px; } .row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 6px; }
  .btn { background: var(--accent); color: var(--accent-ink); border-radius: var(--r-m, 6px); font-weight: 600; padding: 10px 16px; text-decoration: none; min-height: 44px; box-sizing: border-box; display: inline-flex; align-items: center; }
  .ghost { background: none !important; color: var(--ink-dim) !important; border: 1px solid var(--border) !important; min-height: 44px; }
  button { background: var(--accent); color: var(--accent-ink); border: 0; border-radius: var(--r-s, 3px); font: inherit; font-weight: 600; padding: 7px 16px; cursor: pointer; }
</style>
