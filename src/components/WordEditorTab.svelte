<script lang="ts">
  import { onMount } from 'svelte';
  import { shellState } from '../stores/shellState';

  const mode = () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  let src = $state(''), ready = $state(false), failed = $state(false);
  $effect(()=>{
    if(!src || ready)return;
    const timeout=setTimeout(()=>failed=true,60000);
    return ()=>clearTimeout(timeout);
  });
  let frame = $state<HTMLIFrameElement>();
  function loaded(){
    syncTheme();
    const doc=frame?.contentDocument;
    if(!doc?.getElementById('blank')){failed=true;return}
    if(doc.getElementById('cf-startup'))frame?.contentWindow?.addEventListener('cf-page-ready',()=>ready=true,{once:true});
    else ready=true;
  }
  function syncTheme() {
    frame?.contentWindow?.postMessage({ type: 'cf-theme', theme: mode(), accent: document.documentElement.dataset.accent }, location.origin);
  }
  onMount(() => {
    const unsubscribe = shellState.subscribe(state => {
      if (state.activeTab === 'word' && !src) src = `/writer/?theme=${mode()}`;
    });
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
    return () => { unsubscribe(); observer.disconnect(); };
  });
</script>

{#if src}
  {#if !ready}
    {#if failed}<p role="alert">Word Editor could not load. <button onclick={()=>location.reload()}>Retry</button></p>
    {:else}<div class="cf-loading" role="status"><span class="cf-spinner" aria-hidden="true"></span>Preparing Word Editor…</div>{/if}
  {/if}
  <iframe class:pending={!ready} bind:this={frame} {src} title="Word Editor" allow="clipboard-read; clipboard-write" onload={loaded}></iframe>
{/if}

<style>
  .pending { position:absolute; visibility:hidden; pointer-events:none }
  iframe { flex: 1; width: 100%; height: 100%; min-height: 0; border: 0; background: var(--bg); }
</style>
