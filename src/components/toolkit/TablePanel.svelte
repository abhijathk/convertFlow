<script lang="ts">
  import type {Action} from '../../lib/toolkit/discovery';
  import {readTable,compare,merge,pivot,split,validate,jsonRows,check,type Table} from '../../lib/toolkit/table-workflows';
  import {toCsv,parseCsv} from '../../lib/toolkit/data-core';
  import {cards,mapping} from '../../lib/toolkit/contact-files';
  import {openSheet} from '../../lib/toolkit/sheet-transfer';
  let {action,source}:{action:Action;source:string}=$props();
  let tables=$state.raw<Table[]>([]), files=$state<File[]>([]), sheet=$state(1);
  let original=$state(false);
  let keys=$state<string[]>([]),group=$state(''),column=$state(''),value=$state(''),op=$state('Count'),filter=$state(''),match=$state(''),size=$state(500);
  let rules=$state('{"id":{"required":true,"unique":true},"amount":{"type":"number","min":0}}');
  let fields=$state<Record<string,string>>({}),result=$state.raw<Table>([]),note=$state(''),error=$state(''),preview=$state(''),busy=$state(false);
  let output=$state.raw<{name:string;blob:Blob}[]>([]);
  const header=$derived(tables[0]?.[0]??[]);
  const kind=$derived(action==='contacts'||action==='calendar'?action:null);
  let ticket=0;
  function reset(){ticket++;busy=false;result=[];output=[];note='';error='';preview=''}
  function initialise(data:Table[]){
    tables=data;keys=[];group=header[0];value=header[1]??group;column='';filter='';fields={};
    if(kind)for(const k of mapping[kind])fields[k]=header.find(h=>h.toLowerCase()===k.toLowerCase())??'';
  }
  async function load(pasted=false){
    reset();tables=[];busy=true;const id=ticket;
    try{
      if(pasted){files=[];initialise([action==='jsonl'?jsonRows(source):check(parseCsv(source))]);}
      else {
        const data=await Promise.all(files.map(f=>readTable(f,sheet)));
        if(id===ticket && data.length){
          if(original && action==='compare')data.unshift(check(parseCsv(source)));
          initialise(data);
        }
      }
    }catch(e){if(id===ticket)error=(e as Error).message}
    finally{if(id===ticket)busy=false}
  }
  function save(name:string,blob:Blob){
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
  async function run(){
    reset();busy=true;const id=ticket;
    try{
      const [a,b]=tables;
      let t=a;
      if(action==='compare'){if(tables.length!==2)throw Error('Choose exactly two files, original first.');t=compare(a,b,keys)}
      if(action==='pivot')t=pivot(a,group,column,value,op,filter,match);
      if(action==='validate')t=validate(a,rules);
      if(action==='merge'){
        if(!b)throw Error('Choose at least two files.');
        const merged=merge(tables);t=merged.table;
        if(merged.conflicts.length)note='Mixed numbers and text preserved in '+merged.conflicts.join(', ');
      }
      const csv=(rows:Table)=>new Blob([toCsv(rows)],{type:'text/csv;charset=utf-8'});
      if(action==='split'){
        const parts=split(a,column,size);
        const {default:Zip}=await import('jszip');const zip=new Zip();
        let n=0;for(const [key,rows] of parts)zip.file(++n+'-'+(key.replace(/[^\p{L}\p{N}._-]/gu,'_').slice(0,70)||'blank')+'.csv',toCsv(rows));
        const blob=await zip.generateAsync({type:'blob'});
        if(id!==ticket)return;
        result=[['Group','Rows'],...Array.from(parts,([key,r])=>[key,String(r.length-1)])];
        output=[{name:'tables.zip',blob}];return;
      }
      if(kind){
        const r=await cards(a,kind,fields);if(id!==ticket)return;
        note=r.skipped+' identical duplicates skipped';preview=r.text.slice(0,900);
        output=[{name:kind==='calendar'?'events.ics':'contacts.vcf',blob:new Blob([r.text],{type:kind==='calendar'?'text/calendar':'text/vcard'})}];return;
      }
      if(action==='excel'){
        const x=await import('xlsx');if(id!==ticket)return;
        const book=x.utils.book_new();x.utils.book_append_sheet(book,x.utils.aoa_to_sheet(t),'Data');
        output=[{name:'table.xlsx',blob:new Blob([x.write(book,{type:'array',bookType:'xlsx'})])}];
      } else output=[{name:action+'.csv',blob:csv(t)}];
      result=t;
    }catch(e){if(id===ticket)error=(e as Error).message}
    finally{if(id===ticket)busy=false}
  }
</script>
<div class="row">
  <input aria-label="Source tables" type="file" multiple={action==='compare'&&!original||action==='merge'} accept={action==='jsonl'?'.jsonl,.ndjson':'.csv,.tsv,.xlsx,.xls,.ods'} onchange={e=>{files=Array.from(e.currentTarget.files??[]);void load()}} />
  {#if files.some(f=>/\.(xlsx?|ods)$/i.test(f.name))}<label>Sheet number <input type="number" min="1" bind:value={sheet} onchange={()=>load()} /></label>{/if}
  {#if source.trim() && !['merge','compare','workbook'].includes(action)}<button onclick={()=>load(true)}>Use current input</button>{/if}
</div>
{#if action==='compare'}
  {#if source.trim()}<label><input type="checkbox" bind:checked={original} onchange={()=>{tables=[];files=[];reset()}}/> Use current CSV input as original</label>{/if}
  <p>{original?'Choose the revised file.':'Original first, revised second.'} Select one or more matching columns.</p>
  {#if !original && files.length===2}<button onclick={()=>{files=[files[1],files[0]];void load()}}>Swap files</button>{/if}
{/if}
{#if tables.length}
  {#each tables as t,i}<p>{files[original?i-1:i]?.name??'Input'} · {t.length-1} rows · {t[0].length} columns</p>{/each}
  {@render grid(tables[0])}
  <div class="row" onchange={reset} oninput={reset}>
    {#if action==='compare'}
      {#each header as h}<label><input type="checkbox" bind:group={keys} value={h} /> {h}</label>{/each}
    {:else if action==='pivot'}
      <label>Rows <select bind:value={group}>{@render options()}</select></label>
      <label>Columns <select bind:value={column}><option value="">None</option>{@render options()}</select></label>
      <select aria-label="Aggregate" bind:value={op}><option>Count</option><option>Sum</option><option>Average</option></select>
      {#if op!=='Count'}<label>Values <select bind:value={value}>{@render options()}</select></label>{/if}
      <label>Filter <select bind:value={filter}><option value="">All rows</option>{@render options()}</select></label>
      {#if filter}<label>Equals <input bind:value={match}/></label>{/if}
    {:else if action==='split'}
      <label>Split by <select bind:value={column}><option value="">Row limit</option>{@render options()}</select></label>
      {#if !column}<input type="number" aria-label="Rows per file" min="1" bind:value={size}/>{/if}
    {:else if action==='validate'}
      <p>Use required, unique, type, min, max or allowed (an array). Types include string, number, integer, boolean and email.</p>
      <textarea aria-label="JSON rules" bind:value={rules}></textarea>
      <button onclick={()=>save('rules.json',new Blob([rules]))}>Save rules</button>
      <label>Load rules <input type="file" accept=".json" onchange={async e=>{const file=e.currentTarget.files?.[0];if(file)rules=await file.text()}}/></label>
    {:else if kind}
      {#if kind==='calendar'}<p>Use ISO dates with time zones, e.g. 2026-12-16T09:00:00+11:00.</p>{/if}
      {#each mapping[kind] as k}<label>{k} <select bind:value={fields[k]}><option value="">Choose</option>{@render options()}</select></label>{/each}
    {/if}
  </div>
  <button class="primary" onclick={run} disabled={busy}>Run</button>
{/if}
{#if busy}<span role="status">Working…</span> <button onclick={reset}>Cancel</button>{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if note}<p>{note}</p>{/if}
{#if preview}<pre>{preview}</pre>{/if}
{#if result.length}<p>{result.length-1} result rows</p>{@render grid(result)}{/if}
<div class="row">
  {#each output as f}<button onclick={()=>save(f.name,f.blob)}>Download {f.name}</button>{/each}
  {#if result.length && action!=='split'}<button onclick={()=>{try{openSheet(result)}catch(e){error=(e as Error).message}}}>Open in Sheet Editor</button>{/if}
</div>
{#snippet options()}{#each header as h}<option>{h}</option>{/each}{/snippet}
{#snippet grid(rows:Table)}
  <div class="grid"><table><tbody>{#each rows.slice(0,7) as r,i}<tr>{#each r as v}{#if i}<td>{v}</td>{:else}<th>{v}</th>{/if}{/each}</tr>{/each}</tbody></table></div>
{/snippet}
<style>
  .grid,pre{overflow:auto;max-height:16rem;margin:10px 0}
  table{border-collapse:collapse;font:inherit}td,th{padding:5px 10px;border:1px solid var(--border);text-align:left;white-space:nowrap;max-width:30rem;overflow:hidden;text-overflow:ellipsis}
  th{color:var(--accent)}[role=alert]{color:var(--err)}textarea{width:100%}
</style>
