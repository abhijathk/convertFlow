<script lang="ts">
  import { onMount } from 'svelte';
  import { shellState } from '../stores/shellState';

  const mode = () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  let src = $state('');
  let frame = $state<HTMLIFrameElement>();
  function syncTheme() {
    frame?.contentWindow?.postMessage({ type: 'cf-theme', theme: mode() }, location.origin);
  }
  onMount(() => {
    const unsubscribe = shellState.subscribe(state => {
      if (state.activeTab === 'word' && !src) src = `/writer/?theme=${mode()}`;
    });
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { unsubscribe(); observer.disconnect(); };
  });
</script>

{#if src}
  <iframe bind:this={frame} {src} title="Word Editor" allow="clipboard-read; clipboard-write" onload={syncTheme}></iframe>
{/if}

<style>
  iframe { flex: 1; width: 100%; height: 100%; min-height: 0; border: 0; background: var(--bg); }
</style>
