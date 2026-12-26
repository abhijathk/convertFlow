<script lang="ts">
  import { ELEMENTS, type Element as El } from '../../../lib/toolkit/chem-data';
  import { position } from '../../../lib/toolkit/periodic';
  let { pool }: {pool: El[]} = $props();
  let kind = $state('Flashcards'), index = $state(0), revealed = $state(false), answer = $state('');
  let correct = $state(0), attempted = $state(0), placed = $state<number[]>([]);
  let target = $derived(pool[index]);
  let front = $state('Symbol');
  const prompt = (e: El) => front==='Symbol' ? e.sym : front==='Name' ? e.name : String(e.z);
  const solution = (e: El) => front==='Symbol' ? e.name : e.sym;
  let choices = $derived.by(()=>{
    if (!target) return [];
    const others = (pool.length>=4 ? pool : ELEMENTS).filter(e=>e.z!==target.z);
    const list = [target];
    while(list.length<4)list.push(...others.splice(Math.floor(Math.random()*others.length),1));
    return list.sort((a,b)=>a.z-b.z);
  });
  function reset() { index=0; revealed=false; answer=''; correct=0; attempted=0; placed=[]; }
  function next() { index=(index+1)%pool.length; answer=''; revealed=false; }
  function guess(e:El){
    if(revealed || placed.includes(e.z))return;
    attempted++;
    if (e.z===target.z) correct++;
    if(kind==='Blank table'){
      if(e.z===target.z){
        placed=[...placed,e.z];
        if(placed.length<pool.length)next();
        else answer='Complete';
      }else answer='Try a different position.';
    }else{answer=e.sym;revealed=true}
  }
</script>
<div class="line">
  {#each ['Flashcards','Quiz','Blank table'] as name}
    <button aria-pressed={kind===name} onclick={()=>{kind=name;reset()}}>{name}</button>
  {/each}
  {#if kind!=='Blank table'}
    <label>Prompt <select bind:value={front} onchange={reset}><option>Symbol</option><option>Name</option><option>Atomic number</option></select></label>
  {/if}
  <button onclick={reset}>Restart</button>
</div>
{#if target}
  {#if kind==='Blank table'}
    <p aria-live="polite">{#if placed.length===pool.length}Complete!{:else}Find <strong>{target.name} ({target.sym})</strong>. {answer}{/if} {placed.length} of {pool.length} placed · {attempted} attempts</p>
    <div class="overflow">
      <div class="blank">
        {#each ELEMENTS as e}
          {@const p=position(e)}
          {@const done=placed.includes(e.z)}
          <button style="grid-area:{p.r}/{p.c}" aria-label="Row {p.r}, column {p.c}" disabled={done || !pool.includes(e)} onclick={()=>guess(e)}>{done?e.sym:''}</button>
        {/each}
      </div>
    </div>
  {:else}
    <div class="study">
      <small>{index+1} / {pool.length}{kind==='Quiz'?' · '+correct+' correct in '+attempted+' attempts':''}</small>
      <h3>{prompt(target)}</h3>
      {#if kind==='Quiz'}
        <div class="line choices">{#each choices as e}<button disabled={revealed} class:right={revealed&&e===target} onclick={()=>guess(e)}>{solution(e)}</button>{/each}</div>
      {/if}
      {#if revealed}
        <p aria-live="polite">{kind==='Quiz'?(answer===target.sym?'Correct. ':'The answer is '):''}<strong>{solution(target)}</strong> · No. {target.z} · {target.category}</p>
        <button onclick={next}>Next →</button>
      {:else if kind==='Flashcards'}<button onclick={()=>revealed=true}>Reveal answer</button>{/if}
    </div>
  {/if}
{:else}<p>No elements match. Clear the filters to start practising.</p>{/if}
<style>
  .line{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  button,select{background:var(--surface);color:var(--ink);border:1px solid var(--border);border-radius: var(--r-s, 5px);padding:8px 12px;font:inherit;cursor:pointer}
  button[aria-pressed=true],button:hover:not(:disabled),.right{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--surface))}
  .study{text-align:center;padding:24px 0 10px}.choices{justify-content:center}h3{font-size:clamp(24px,4vw,44px);margin:12px 0;overflow-wrap:anywhere}
  .overflow{overflow:auto}.blank{display:grid;grid-template-columns:repeat(18,minmax(32px,1fr));min-width:640px;gap:4px;grid-template-rows:repeat(7,36px) 6px repeat(2,36px)}
  .blank button{padding:0}.blank button:disabled:empty{opacity:.25}.blank button:not(:empty){background:var(--accent);color:var(--accent-ink)}
</style>
