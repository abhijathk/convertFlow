<script lang="ts">
  import {scan,fill,formFields} from '../../lib/toolkit/pdf-workflows';
  import {onMount} from 'svelte';
  let {inspect,initial}:{inspect:boolean;initial?:File}=$props();
  onMount(()=>{if(initial)void load(initial)});
  let fields=$state<Awaited<ReturnType<typeof formFields>>>([]),report=$state<string[][]>([]);
  let bytes:ArrayBuffer, busy=$state(false),error=$state(''),flat=$state(false);
  async function load(f?:File){
    fields=[];report=[];error='';flat=false;if(!f)return;
    busy=true;
    try{
      bytes=await f.arrayBuffer();
      if(inspect)report=await scan(bytes);
      else{
        fields=await formFields(bytes);
        if(!fields.length)error='No supported interactive fields found. For a scanned form, use a text overlay in Studio.';
      }
    }catch(e){error=(e as Error).message}finally{busy=false}
  }
  async function save(){
    busy=true;error='';
    try{
      const entries=fields.flatMap(f=>f.value===null?[]:[[f.name,f.value]]);
      const data=await fill(bytes,Object.fromEntries(entries),flat);
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data as BlobPart],{type:'application/pdf'}));a.download='filled.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    }catch(e){error=(e as Error).message}finally{busy=false}
  }
</script>
{#if initial}<p>Using {initial.name} from the original file. Export Studio edits separately.</p>{/if}
<input aria-label="PDF file" type="file" accept=".pdf" disabled={busy} onchange={e=>load(e.currentTarget.files?.[0])}/>
{#if busy}<p role="status">Working…</p>{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if report.length}
  {#each report as [label,value]}<div>{label} · {value}</div>{/each}
  <p>Basic checks only. Review untagged images, alternate text quality, reading order and contrast manually.</p>
{/if}
{#if fields.length}
  {#if fields.some(f=>f.value===null)}<p>Unsupported fields are listed below. Flattening is disabled to preserve them.</p>{/if}
  {#each fields as f}
    <label>{f.name}
      {#if typeof f.value==='string'}<input type="text" disabled={f.locked} bind:value={f.value}/>
      {:else if typeof f.value==='boolean'}<input type="checkbox" disabled={f.locked} bind:checked={f.value}/>
      {:else} · unsupported field{/if}
    </label>
  {/each}
  <label><input type="checkbox" disabled={fields.some(f=>f.value===null)} bind:checked={flat}/> Flatten fields permanently in downloaded copy</label>
  <button class="primary" disabled={busy} onclick={save}>Download filled PDF</button>
{/if}
