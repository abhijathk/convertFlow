<script lang="ts">
  import {onMount} from 'svelte';
  import {usage,groups,recovery,backup,erase,restore,parseWorkspace,describe,cleanupGroups,type Group} from '../lib/workspace';
  import {forgetKeys} from '../stores/appSettings';
  import {t as tr} from '../lib/i18n';
  let {mode,close}:{mode:'clear'|'backup'|'import'|'recovery'|'usage';close:()=>void}=$props();
  let dialog:HTMLDialogElement;
  let inspecting=$state(true);
  let info=$state<Awaited<ReturnType<typeof usage>>>();
  let selected=$state<string[]>([]),error=$state(''),details=$state(''),json=$state(''),busy=$state(false),ready=$state(false);
  const size=(n:number)=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
  const title=$derived(mode==='usage'?'Device storage':mode==='clear'?'Delete selected data':mode==='backup'?'Back up saved data':mode==='recovery'?'Recover previous workspace':'Restore saved data');
  async function attempt(task:()=>Promise<void>){
    if(busy)return;busy=true;error='';
    try{await task()}catch(e){error=(e as Error).message||'Storage operation failed.'}finally{busy=false}
  }
  onMount(()=>{
    const opener=document.activeElement as HTMLElement;
    dialog.showModal();dialog.querySelector<HTMLButtonElement>('.cancel')?.focus();
    void attempt(async()=>{
      if(mode==='recovery'){const raw=await recovery();if(!raw)throw Error('No previous restore point on this device.');preview(raw);return}
      if(mode==='import')return;
      info=await usage();
    }).finally(()=>{inspecting=false});
    return ()=>{dialog.close();opener?.focus()};
  });
  function preview(raw:string){
    const wf=parseWorkspace(raw);
    json=JSON.stringify(wf);
    details=wf.keyCount+' records · '+describe(wf)+' · '+(wf.exportedAt||'Date unknown');
    ready=true;
  }
  function pick(f?:File){
    ready=false;json='';details='';
    if(!f)return;
    void attempt(async()=>{if(f.size>128*1024*1024)throw Error('Maximum file size is 128 MB.');preview(await f.text())});
  }
  function perform(){
    void attempt(async()=>{
      if(mode==='backup'){
        if(!ready){
          const wf=await backup(selected as Group[]);
          if(!wf.keyCount)throw Error('No saved records in this selection.');
          preview(JSON.stringify(wf));return;
        }
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));a.download='convertflow-'+new Date().toISOString().slice(0,10)+'.json';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),3000);close();return;
      }
      if(mode==='clear'){
        if(!ready){ready=true;details=selected.join(', ');return}
        if(selected.includes('Credentials'))forgetKeys();
        await erase(selected);
      }else await restore(json);
      location.reload();
    });
  }
</script>
<dialog bind:this={dialog} oncancel={e=>{e.preventDefault();if(!busy||inspecting)close()}} aria-labelledby="storage-heading">
  <h3 id="storage-heading">{title}</h3>
  {#if mode==='import'}<input aria-label="Workspace JSON" type="file" accept=".json,application/json" disabled={busy} onchange={e=>pick(e.currentTarget.files?.[0])}/>{/if}
  {#if mode==='clear'||mode==='backup'}
    <p>{mode==='backup'?'Only saved records are included. Credentials, temporary transfers, model caches, playground code, unsaved work and Image Editor projects are excluded. Documents may contain private text.':'Select what to remove from this browser. Save open work and close other tabs first. Deleting saved work does not remove copies held in recovery.'}</p>
    {#if !ready}
      <button disabled={busy} onclick={()=>selected=selected.length?[]:[...(mode==='clear'?cleanupGroups:groups)]}>{selected.length?'Deselect all':'Select all'}</button>
      {#each mode==='clear'?cleanupGroups:groups as name}
        <label><input type="checkbox" value={name} disabled={busy} bind:group={selected}/>{name}<small>{name==='Model caches'?(info?.models.length??0)+' caches':size(info?.stats.get(name)??0)}</small></label>
      {/each}
    {/if}
  {/if}
  {#if info&&mode==='usage'}
    <p>Estimated site storage · {size(info.estimate?.usage??0)} / {size(info.estimate?.quota??0)}</p>
    {#each [...info.stats] as [k,n]}<label>{k}<small>{size(n)}</small></label>{/each}
    <p>{info.documents} Writer drafts · {info.versions} versions and templates · {info.models.length} model caches</p>
    <p>Record sizes are approximate. Browser overhead, app assets and other caches are included only in the site estimate.</p>
  {/if}
  {#if ready}
    <p><strong>{details}</strong></p>
    {#if mode==='clear'}<p>This permanently deletes the selected categories. The app will reload. Open unsaved changes may be lost.</p>
    {:else if mode!=='backup'}<p>Only the listed records will be replaced. Save open work first. A recovery copy of saved records is created before import. This reloads the app.</p>{/if}
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
  {#if busy}<p role="status">Working…</p>{/if}
  <footer>
    <button class="cancel" disabled={busy && !inspecting} onclick={close}>{$tr('set.cancel')}</button>
    {#if (mode==='clear'||mode==='backup')&&ready}<button disabled={busy} onclick={()=>{ready=false;json='';details=''}}>Back</button>{/if}
    {#if mode!=='usage'}
      <button class:danger={ready&&mode!=='backup'} disabled={busy||(!ready&&!selected.length)} onclick={perform}>{ready?(mode==='backup'?'Download JSON':mode==='clear'?'Delete selected':'Restore and reload'):'Review selection'}</button>
    {/if}
  </footer>
</dialog>
<style>
  dialog{box-sizing:border-box;background:var(--surface);border:1px solid var(--border);color:var(--ink);width:min(460px,94vw);max-height:90dvh;overflow:auto;font:inherit;font-size:.95rem;border-radius:12px;padding:18px;line-height:1.5}
  dialog::backdrop{background:#0009}h3{margin:0 0 12px;font-size:1.12rem}p,small{color:var(--ink-dim)}small{margin-inline-start:auto}
  label{display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--border);padding:7px 0}
  button,input{font:inherit;max-width:100%;accent-color:var(--accent)}
  button{background:var(--bg);border:1px solid var(--border);color:var(--ink);padding:6px 10px;cursor:pointer;border-radius: var(--r-s, 5px)}
  button:disabled{opacity:.55}button:hover{border-color:var(--accent)}footer{display:flex;gap:8px;justify-content:end;flex-wrap:wrap;margin-top:16px}
  .danger,[role=alert]{color:var(--err)}
</style>
