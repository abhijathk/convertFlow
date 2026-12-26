<script lang="ts">
  import {onMount,type Component} from 'svelte';
  import {shellState} from '../stores/shellState';

  import { loaders } from './workspace-loaders';
  let {name}:{name:keyof typeof loaders}=$props();
  const labels={convert:'Data Converter',chunk:'Chunk',editor:'Data Editor',tools:'Tools',word:'Word Editor',sheet:'Sheet Editor',photo:'Image Editor',notepad:'Notepad',accounts:'Accounts',palette:'Search'};
  let Panel=$state<Component>(),failed=$state(false),started=false;
  function load(){
    if(started)return;
    started=true;failed=false;
    void loaders[name]().then(m=>Panel=m.default as Component).catch(()=>{started=false;failed=true});
  }
  // Keep opened workspaces mounted so changing tabs never destroys a draft.
  onMount(()=>shellState.subscribe(s=>{
    if(!failed&&(name==='palette'?s.paletteOpen:s.activeTab===name))load();
  }));
</script>
{#if Panel}<Panel/>
{:else if failed}<p role="alert">Could not load {name}. <button onclick={load}>Retry</button></p>
{:else if name!=='palette'}<div class="cf-loading" role="status"><span class="cf-spinner" aria-hidden="true"></span>Opening {labels[name]}…</div>{/if}
