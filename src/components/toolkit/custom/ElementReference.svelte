<script lang="ts">
  import { onMount } from 'svelte';
  import type { Element as El } from '../../../lib/toolkit/chem-data';
  import { CATION_TESTS } from '../../../lib/toolkit/chem-data2';
  import { openTool } from '../../../stores/toolkitState';
  let { element }: { element: El } = $props();
  type Photo = { title:string; url:string; attribution:string; path:string };
  let photos=$state<Record<string,Photo>>({}), failed=$state(false);
  onMount(()=>{fetch('/elements/credits.json').then(r=>r.json()).then(data=>photos=data.photos).catch(()=>failed=true)});
  const photo=$derived(photos[element.z]);
  const flames:Record<string,string>={Li:'#df2446',Na:'#f9bc16',K:'#ce9bff',Ca:'#e25132',Sr:'#d31836',Ba:'#9cd556',Cu:'#13c6ac'};
  const flame=$derived(element.sym==='Li'?'crimson':CATION_TESTS.find(t=>t.ion.match(/^[A-Z][a-z]?/)?.[0]===element.sym)?.flame);
  const compounds=[
    ['H₂O','Water'],['NaCl','Sodium chloride'],['CO₂','Carbon dioxide'],['NaHCO₃','Sodium bicarbonate'],['NH₃','Ammonia'],
    ['CaCO₃','Calcium carbonate'],['SiO₂','Silicon dioxide'],['Al₂O₃','Aluminium oxide'],['Fe₂O₃','Iron(III) oxide'],
    ['Fe₃O₄','Iron(II,III) oxide'],['FeSO₄','Iron(II) sulfate'],['CuSO₄','Copper(II) sulfate'],['CuO','Copper(II) oxide'],
    ['ZnO','Zinc oxide'],['MgSO₄','Magnesium sulfate'],['KCl','Potassium chloride'],['CaF₂','Calcium fluoride'],
    ['Li₂CO₃','Lithium carbonate'],['BeO','Beryllium oxide'],['H₃BO₃','Boric acid'],['Ca₃(PO₄)₂','Calcium phosphate'],
    ['TiO₂','Titanium dioxide'],['AgCl','Silver chloride'],['KBr','Potassium bromide'],['KI','Potassium iodide'],
    ['BaSO₄','Barium sulfate'],['SrCO₃','Strontium carbonate'],['Cr₂O₃','Chromium(III) oxide'],['MnO₂','Manganese dioxide'],
    ['PbS','Lead(II) sulfide'],['NiO','Nickel(II) oxide'],['CoCl₂','Cobalt(II) chloride'],['SnO₂','Tin(IV) oxide'],
    ['HgS','Mercury(II) sulfide'],['AuCl₃','Gold(III) chloride'],['SeO₂','Selenium dioxide'],['PtCl₂','Platinum(II) chloride']
  ];
  const examples=$derived(compounds.filter(([formula])=>formula.match(/[A-Z][a-z]?/g)?.includes(element.sym)));
  const links=[['stoichiometry-tools','Molar mass & equations'],['solutions-lab','Solutions'],['atoms-ions-complexes','Atoms & ions'],['analysis-spectroscopy','Chemical analysis'],['molecule-studio','Molecule Studio'],['lab-notebook','Lab Notebook']];
</script>
<div class="reference">
  <figure>
    {#if photo}
      {#key photo.path}<img src={'/elements/'+photo.path} alt={photo.title} />{/key}
      <figcaption>{photo.title}
        <details><summary>Photo credit</summary>{photo.attribution} <a href={photo.url} target="_blank" rel="noreferrer">Original</a> · <a href="https://github.com/Bowserinator/Periodic-Table-JSON" target="_blank" rel="noreferrer">Index</a></details>
      </figcaption>
    {:else}<p>{failed?'Photo library unavailable.':Object.keys(photos).length?'No verified sample photograph in this collection.':'Loading photographs…'}</p>{/if}
  </figure>
  <div>
    <h4>Flame colour</h4>
    <p>{#if flames[element.sym]}<i style:background={flames[element.sym]}></i>{/if}{flame ?? 'No characteristic colour listed.'}</p>
    {#if flames[element.sym]}<p>Approximate colour of the ion in a flame test. Colour alone cannot confirm identity.</p>{/if}
    <h4>Example compounds</h4>
    {#each examples as [formula,name]}<p><strong>{formula}</strong> · {name}</p>{:else}<p>No examples listed for {element.name}.</p>{/each}
    <h4>Chemistry Lab</h4>
    <div class="tools">{#each links as [id,label]}<button onclick={()=>openTool(id)}>{label} →</button>{/each}</div>
  </div>
</div>
<style>
  .reference{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:20px;line-height:1.55}
  figure{margin:0;min-width:0}img{display:block;width:100%;max-height:260px;object-fit:contain;border-radius: var(--r-s, 5px);background:var(--bg)}
  figcaption,details{margin-top:8px;font-size:12px;color:var(--ink-dim);overflow-wrap:anywhere}summary,button{cursor:pointer}
  i{display:inline-block;width:13px;height:13px;border:1px solid var(--border);border-radius:50%;margin-right:8px;vertical-align:middle}
  h4{margin:18px 0 6px}h4:first-child{margin-top:0}p{margin:4px 0;color:var(--ink-dim)}
  .tools{display:flex;flex-wrap:wrap;gap:6px}button{font:inherit;border:1px solid var(--border);background:var(--bg);border-radius: var(--r-s, 5px);padding:7px 10px}a,button,summary{color:var(--accent)}
</style>
