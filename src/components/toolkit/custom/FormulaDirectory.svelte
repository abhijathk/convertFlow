<script lang="ts">
  import { pro } from '../../../lib/pro/state.svelte';
  import { hazardOf, hazardHead, hazardSource, statement, casOf, casCheck } from '../../../lib/pro/ghs';
  import { readAppSettings } from '../../../lib/app-settings';
  // chemistryFlow's Hazard labels setting (the website always shows them)
  const showHazards = readAppSettings().hazards;
  import { pinchZoom } from '../../../lib/pinch';
  import { saveFile } from '../../../lib/save-file';
  import { directory, searchDirectory, structure, centred, pretty, composition } from '../../../lib/toolkit/formula-directory';
  import { molarMass } from '../../../lib/toolkit/chem-core';
  import { parseMolecule, molToSvg, embed3D, hillFormula, type Struct3 } from '../../../lib/toolkit/chem-ocl';
  import { drawMolecule } from '../../../lib/toolkit/molecule-render';

  let query=$state(''), category=$state(''), selected=$state(962);
  let custom=$state(false), smiles=$state('CCO'), three=$state(false);
  const groups=[...new Set(directory.map(c=>c.category))].sort();
  const matches=$derived(searchDirectory(query,category));
  const record=$derived(custom ? undefined : matches.find(c=>c.CID===selected) ?? matches[0]);
  const input=$derived(custom ? smiles.trim() : record?.SMILES ?? '');
  const ionic=$derived(record?.category==='Ionic compounds');
  async function saveSvg(){ const name=(record?.name??'structure')+'.svg'; const blob=svg.startsWith('data:')?await (await fetch(svg)).blob():new Blob([svg],{type:'image/svg+xml'}); void saveFile(name,blob); }
  let svg=$state(''), generated=$state.raw<Struct3>(), message=$state(''), liveFormula=$state('');
  const formula=$derived(record?.formula ?? (custom ? liveFormula : ''));
  const mass=$derived(formula ? molarMass(formula) : null);
  const model=$derived(record && !ionic ? centred(structure(record)) : generated);
  let canvas=$state<HTMLCanvasElement>(), pitch=$state(.4), yaw=$state(.6), zoom=$state(1);
  let labels=$state(false), style=$state('ball'), drag:number[]|undefined;
  function reset(){pitch=.4;yaw=.6;zoom=1}
  const pinch=pinchZoom(()=>zoom,z=>zoom=z,.5,3);
  $effect(()=>{
    const text=input, live=custom, needModel=three && live;
    generated=undefined; liveFormula=''; svg=''; message='';reset();
    if(!text || ionic)return;
    let cancelled=false;
    const timer=setTimeout(async()=>{
      try {
        if(live && /\s|V[23]000/.test(text)) throw Error('Enter one SMILES string without spaces.');
        const mol=await parseMolecule(text);
        if(cancelled)return;
        if(live){
          if(mol.getAllAtoms()>80)throw Error('Live preview supports up to 80 explicit atoms.');
          mol.validate();
          const counts:Record<string,number>={};
          for(let i=0;i<mol.getAllAtoms();i++){
            if(mol.getAtomMass(i))throw Error('Isotopic labels are unsupported in live preview.');
            const sym=mol.getAtomLabel(i);
            counts[sym]=(counts[sym]??0)+1;
            counts.H=(counts.H??0)+mol.getImplicitHydrogens(i);
          }
          const f=hillFormula(counts);
          molarMass(f);
          liveFormula=f;
        }
        const image=await molToSvg(mol,640,360);
        if(cancelled)return;
        svg='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(image);
        if(needModel){
          if(text.includes('.'))throw Error('Separate fragments are shown in 2D. Choose one connected molecule for 3D.');
          const m=await embed3D(text);
          if(cancelled)return;
          if(m.fallback)throw Error('No 3D conformer available. Choose 2D to see the structure.');
          generated=centred(m);
        }
      }catch(e){if(!cancelled)message=e instanceof Error?e.message:'Unable to draw this structure.'}
    },live?350:0);
    return ()=>{cancelled=true;clearTimeout(timer)};
  });
  $effect(()=>{
    const cv=canvas, st=model;
    if(!cv||!st)return;
    function draw(){drawMolecule(cv,st,pitch,yaw,zoom,style,labels)}
    draw();
    const observer=new ResizeObserver(draw);
    observer.observe(cv);
    return ()=>observer.disconnect();
  });
</script>

<div class="directory">
  <div class="controls">
    <button aria-pressed={!custom} onclick={()=>custom=false}>Directory · {directory.length}</button>
    <button aria-pressed={custom} onclick={()=>custom=true}>Live SMILES</button>
  </div>
  {#if custom}
    <label>SMILES <input aria-label="SMILES" maxlength="240" bind:value={smiles} placeholder="CCO"/></label>
    <div class="controls">Try {#each ['CCO','COC','c1ccccc1','CC(=O)O'] as example}<button onclick={()=>smiles=example}>{example}</button>{/each}</div>
  {:else}
    <div class="controls">
      <input type="search" aria-label="Find a compound" maxlength="120" placeholder="Name, formula or CID · try C₂H₆O" bind:value={query} oninput={()=>selected=0}/>
      <select aria-label="Category" bind:value={category} onchange={()=>selected=0}><option value="">All categories</option>{#each groups as group}<option>{group}</option>{/each}</select>
    </div>
    {#if matches.length>1 && composition(query)}
      <small>Several entries match. Select a structure below. A formula alone does not specify the bonds.</small>
    {/if}
  {/if}
  <div class="workspace" class:single={custom}>
    {#if !custom}
      <div class="results">
        <small aria-live="polite">{matches.length} results</small>
        <div class="list">
          {#each matches as item (item.CID)}
            <button aria-pressed={record?.CID===item.CID} onclick={()=>selected=item.CID}><span>{item.name}</span><b>{pretty(item.formula)}</b></button>
          {/each}
        </div>
      </div>
    {/if}
    <section>
      {#if !custom && !record}
        <p>No entry matches this search. Try another name or category, or enter a known structure in Live SMILES.</p>
        <button onclick={()=>{category='';query='';selected=962}}>Clear search</button>
      {:else}
        <div class="heading">
          <div><small>{record?.category ?? 'Live structure'}</small><h3>{record?.name ?? 'Custom molecule'}</h3>{#if record?.alias}<small>{record.alias}</small>{/if}</div>
          {#if mass}<div><strong>{pretty(formula)}</strong><br/>{record?.MolecularWeight ?? mass.mass.toFixed(3)} g/mol</div>{/if}
        </div>
        {#if ionic}
          <div class="unit"><strong>{pretty(formula)}</strong><p>Ionic formula unit</p></div>
          <small>The formula gives ion ratios in a solid. A single molecular drawing would misrepresent the crystal lattice.</small>
        {:else}
          <div class="controls">
            <button aria-pressed={!three} onclick={()=>three=false}>2D drawing</button>
            <button aria-pressed={three} onclick={()=>three=true}>3D model</button>
            {#if !three && svg}<button onclick={saveSvg}>Save SVG</button>{/if}
          </div>
          {#if three && model}
            <canvas bind:this={canvas} aria-label="Molecular model. Drag or use arrow keys to rotate." tabindex="0" role="application"
              onpointerdown={e=>{e.currentTarget.setPointerCapture(e.pointerId);if(pinch.down(e)){drag=undefined;return}drag=[e.clientX,e.clientY]}}
              onpointerup={e=>{if(!pinch.up(e))drag=undefined}} onpointercancel={e=>{if(!pinch.up(e))drag=undefined}}
              onlostpointercapture={()=>drag=undefined}
              onpointermove={e=>{if(pinch.move(e))return;if(drag){yaw+=(e.clientX-drag[0])*.012;pitch+=(e.clientY-drag[1])*.012;drag=[e.clientX,e.clientY]}}}
              onkeydown={e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();yaw+=e.key==='ArrowRight'?.12:e.key==='ArrowLeft'?-.12:0;pitch+=e.key==='ArrowDown'?.12:e.key==='ArrowUp'?-.12:0}}></canvas>
            <div class="controls">
              <select aria-label="Model style" bind:value={style}><option value="ball">Ball and stick</option><option value="space">Space filling</option><option value="stick">Sticks</option></select>
              <label>Zoom <input type="range" min=".5" max="3" step=".05" bind:value={zoom}/></label>
              <label><input type="checkbox" bind:checked={labels}/> Labels</label>
              <button onclick={reset}>Reset</button>
            </div>
            <small>Drag to rotate, pinch to zoom · One computed {custom?'OpenChemLib':'PubChem'} conformer. Unspecified stereochemistry may appear as one possible configuration.</small>
          {:else if !three && svg}
            <img src={svg} alt={'Structure of '+(record?.name??input)}/>
          {:else if !message}<p>{input?'Drawing structure…':'Enter SMILES to start.'}</p>{/if}
          {#if message}<p role="status">{message}</p>{/if}
        {/if}
        {#if mass}
          <details><summary>Composition · {mass.rows.reduce((n,r)=>n+r.count,0)} atoms</summary>
            <table><thead><tr><th>Element</th><th>Count</th><th>g/mol</th><th>Mass %</th></tr></thead>
              <tbody>{#each mass.rows as row}<tr><td>{row.name} ({row.sym})</td><td>{row.count}</td><td>{row.total.toFixed(3)}</td><td>{row.percent.toFixed(2)}</td></tr>{/each}</tbody>
            </table>
            <small>Calculated using standard atomic weights. Rounding can differ from PubChem.</small>
          </details>
        {/if}
        {#if record && pro.on}
          {@const hz = hazardOf('compounds', record.CID)}
          <details open data-pro="safety"><summary>{showHazards ? 'Hazard label (GHS) and CAS number' : 'CAS number'}</summary>
            <dl class="safety"><dt>CAS number</dt><dd data-pro="cas">{casOf('compounds', record.CID) ?? 'Not in the app yet'}<small class="hzsrc">Checked: {casCheck('compounds', record.CID)}</small></dd>{#if showHazards}<dt>GHS hazard</dt><dd data-pro="ghs">{#if hz}<b>{hazardHead(hz)}</b>{#each hz.h as x}<span class="hz">{statement(x)}</span>{/each}<small class="hzsrc">{hazardSource(hz)}</small>{:else}No GHS classification listed by the EU or ECHA{/if}</dd>{/if}</dl>
          </details>
        {/if}
        {#if record}
          <details><summary>Names and identifiers</summary>
            <dl><dt>IUPAC name</dt><dd>{record.IUPACName}</dd><dt>SMILES</dt><dd>{record.SMILES}</dd><dt>InChIKey</dt><dd>{record.InChIKey}</dd></dl>
          </details>
          <details><summary>Computed properties</summary>
            <dl><dt>Exact mass</dt><dd>{record.ExactMass} Da</dd><dt>Net charge</dt><dd>{record.Charge}</dd>
            {#if !ionic}<dt>Hydrogen bond donors</dt><dd>{record.HBondDonorCount}</dd><dt>Hydrogen bond acceptors</dt><dd>{record.HBondAcceptorCount}</dd><dt>Rotatable bonds</dt><dd>{record.RotatableBondCount}</dd><dt>Topological polar surface area</dt><dd>{record.TPSA} Å²</dd>{/if}</dl>
          </details>
          <a target="_blank" rel="noreferrer" href={'https://pubchem.ncbi.nlm.nih.gov/compound/'+record.CID}>PubChem CID {record.CID} ↗</a>
        {/if}
      {/if}
    </section>
  </div>
</div>
<style>
  .directory,section,.results{display:flex;flex-direction:column;gap:12px;min-width:0;color:var(--ink);font-size:14px;line-height:1.45;overflow-wrap:anywhere}
  .directory{container-type:inline-size}
  .controls,.heading,label{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
  .heading{justify-content:space-between}
  button,input,select{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--border);border-radius:7px;padding:8px 11px;min-width:0;max-width:100%;accent-color:var(--accent)}
  button,summary,select{cursor:pointer}
  input:not([type]),input[type=search]{flex:1 1 220px}
  button:hover,button[aria-pressed=true]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 13%,var(--surface))}
  .workspace{display:grid;grid-template-columns:minmax(210px,31%) minmax(0,1fr);gap:16px}
  .single{grid-template-columns:1fr}
  .list{max-height:65vh;overflow:auto;scrollbar-width:thin}
  .list button{display:flex;text-align:left;width:100%;justify-content:space-between;gap:8px;align-items:center;margin-bottom:4px}
  section{padding:16px;border:1px solid var(--border);border-radius:10px;background:var(--surface)}
  strong,h3{font-size:21px;margin:0}
  small{font-size:13px;color:var(--ink-dim)}
  a{color:var(--ink);text-decoration-color:var(--accent);text-underline-offset:4px}
  img,canvas,.unit{box-sizing:border-box;display:block;width:100%;height:clamp(220px,34vh,360px);border-radius: var(--r-m, 8px)}
  img{object-fit:contain;background:white;padding:16px;border:1px solid var(--border)}
  canvas{background:radial-gradient(ellipse,#303845,#131821);touch-action:none;cursor:grab;color:white}
  .unit{display:grid;place-content:center;text-align:center;background:var(--bg)}
  .unit strong{font-size:36px}
  details{border-top:1px solid var(--border);padding-top:10px}
  summary{font-weight:600}
  dl{display:grid;grid-template-columns:40% 1fr;gap:8px}dd{margin:0}
  .safety{grid-template-columns:1fr;gap:2px} .safety dt{margin-top:8px;color:var(--muted)} .safety dd b{display:block;margin-bottom:4px}
  table{width:100%;font-size:13px;text-align:right;font-variant-numeric:tabular-nums;margin:10px 0}
  td:first-child,th:first-child{text-align:left}
  @container(max-width:680px){.workspace{grid-template-columns:1fr}.list{max-height:145px}section{padding:10px}.list button{padding:6px 10px}}
  /* Dark theme: drawings keep their white "paper" (and export that way) but show inverted, light lines on a dark panel, with hues turned back so element and series colours stay recognisable. */
  :global(:root:not([data-theme="light"])) img { filter: invert(.9) hue-rotate(180deg); border-color: transparent; }
  .hz { display: block; font-size: 12px; line-height: 1.45; } .hzsrc { display: block; margin-top: 4px; font-size: 11px; color: var(--muted); }
</style>
