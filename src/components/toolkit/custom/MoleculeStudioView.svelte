<script lang="ts">
  import { pinchZoom } from '../../../lib/pinch';
  import { saveFile } from '../../../lib/save-file';
  import { onDestroy, onMount, tick } from 'svelte';
  import type { ToolDef } from '../../../lib/toolkit/types';
  import DOMPurify from 'dompurify';
  import { loadOCL, analyseMol, analyse, smilesRows, parseMolecule, embed3D, enantiomer, molToSvg, SAMPLES, type Analysis, type Mol, type Struct3 } from '../../../lib/toolkit/chem-ocl';
  let { def }: { def: ToolDef } = $props();
  type Tab = 'draw' | 'view' | 'stereo' | 'predict' | 'batch';
  const initial = ({ 'structure-editor': 'draw', 'molecular-viewer': 'view', 'stereochemistry-lab': 'stereo', 'ml-predictor': 'predict' } as Record<string, Tab>)[def.id] ?? 'draw';
  let tab = $state<Tab>(initial), smiles = $state('CC(=O)Oc1ccccc1C(=O)O'), err = $state(''), busy = $state(true), a = $state<Analysis>(), mol: Mol | undefined, editorEl = $state<HTMLDivElement>(), editor: { setMolecule(m: Mol): void; getMolecule(): Mol; destroy(): void; setOnChangeListener(cb: () => void): void } | undefined, svg = $state(''), flash = $state(''), mirror = $state('');
  let skip = false;
  async function load(text: string, fromEditor = false) {
    err = ''; busy = true;
    try { const m = await parseMolecule(text); mol = m; if (!fromEditor && editor) { skip = true; editor.setMolecule(m.getCompactCopy()); } await refresh(m); }
    catch (e) { err = (e as Error).message; } busy = false;
  }
  async function refresh(m: Mol) { try { a = await analyseMol(m); smiles = a.smiles; svg = await molToSvg(m); mirror = a.stereocenters ? await enantiomer(a.smiles).catch(() => '') : ''; if (tab === 'view') void build3D(); } catch (e) { a = undefined; err = (e as Error).message; } }
  onMount(async () => {
    const OCL = await loadOCL(); await tick();
    if (editorEl) { const { CanvasEditor } = OCL; editor = new CanvasEditor(editorEl, {}) as unknown as typeof editor; editor!.setOnChangeListener(() => { if (skip) { skip = false; return; } const m = editor!.getMolecule(); if (m.getAllAtoms() === 0) { a = undefined; smiles = ''; return; } mol = m; void refresh(m); }); }
    await load(smiles);
  });
  onDestroy(() => { try { editor?.destroy(); } catch { /* already gone */ } cancelAnimationFrame(raf); });
  // ── 3D viewer ──
  let cv = $state<HTMLCanvasElement>(), st: Struct3 | undefined, rotX = 0.4, rotY = 0.6, zoom = 1, raf = 0, drag: { x: number; y: number } | undefined, style = $state<'ball' | 'stick' | 'space' | 'wire'>('ball'), labels = $state(false), spin = $state(true), loading3d = $state(false), err3d = $state(''), seed = $state(1);
  import { drawMolecule } from '../../../lib/toolkit/molecule-render';
  async function build3D() { if (!smiles) return; loading3d = true; err3d = ''; try { st = await embed3D(smiles, seed); const c = st.atoms.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y, z: s.z + p.z }), { x: 0, y: 0, z: 0 }), n = st.atoms.length; for (const p of st.atoms) { p.x -= c.x / n; p.y -= c.y / n; p.z -= c.z / n; } } catch (e) { st = undefined; err3d = (e as Error).message; } loading3d = false; draw(); }
  function draw() { drawMolecule(cv, st, rotX, rotY, zoom, style, labels); }
  function frame() { if (spin && !drag && tab === 'view') { rotY += 0.008; draw(); } raf = requestAnimationFrame(frame); }
  $effect(() => { if (tab === 'view' && cv) { void style; void labels; if (!st && !loading3d) void build3D(); else draw(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); } else cancelAnimationFrame(raf); });
  const pinch = pinchZoom(() => zoom, z => { zoom = z; draw(); });
  const down = (e: PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); if (pinch.down(e)) { drag = undefined; return; } drag = { x: e.clientX, y: e.clientY }; };
  const move = (e: PointerEvent) => { if (pinch.move(e)) return; if (!drag) return; rotY += (e.clientX - drag.x) * 0.01; rotX += (e.clientY - drag.y) * 0.01; drag = { x: e.clientX, y: e.clientY }; draw(); };
  const up = (e: PointerEvent) => { if (!pinch.up(e)) drag = undefined; };
  const zoomBy = (f: number) => { zoom = Math.min(5, Math.max(0.3, zoom * f)); draw(); };
  const wheel = (e: WheelEvent) => { e.preventDefault(); zoom = Math.min(5, Math.max(0.3, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); draw(); };
  function download(name: string, data: string, type = 'text/plain') { void saveFile(name, new Blob([data], { type })); }
  async function copy(t: string, what: string) { try { await navigator.clipboard.writeText(t); flash = `${what} copied`; } catch { flash = 'Copy failed'; } setTimeout(() => (flash = ''), 1800); }
  function savePng() { cv?.toBlob(b => { if (b) void saveFile('molecule-3d.png', b); }); }
  function sdf3d() { if (!st) return; const n = st.atoms.length, m = st.bonds.length, pad = (v: string, k: number) => v.padStart(k); let s = `molecule\n  convertFlow 3D\n\n${pad(String(n), 3)}${pad(String(m), 3)}  0  0  0  0  0  0  0  0999 V2000\n`; for (const p of st.atoms) s += `${p.x.toFixed(4).padStart(10)}${p.y.toFixed(4).padStart(10)}${p.z.toFixed(4).padStart(10)} ${p.sym.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0\n`; for (const [i, j, o] of st.bonds) s += `${pad(String(i + 1), 3)}${pad(String(j + 1), 3)}${pad(String(o), 3)}  0\n`; download('molecule-3d.mol', s + 'M  END\n'); }
  const tabs: [Tab, string][] = [['draw', 'Draw & properties'], ['view', '3D viewer'], ['stereo', 'Stereochemistry'], ['predict', 'Predictions'], ['batch', 'Batch list']];
  let batchText = $state('CC(=O)Oc1ccccc1C(=O)O aspirin\nCC(=O)Nc1ccc(O)cc1 paracetamol\nCn1cnc2c1c(=O)n(C)c(=O)n2C caffeine\nCC(C)Cc1ccc(cc1)C(C)C(=O)O ibuprofen\nC[C@H](N)C(=O)O L-alanine'), batchRows = $state<string[][]>([]), batchBad = $state<string[]>([]), batchBusy = $state(false);
  const BHEAD = ['Name', 'Formula', 'Mass', 'cLogP', 'logS', 'TPSA', 'HBD', 'HBA (N+O)', 'Rot.', 'Stereo', 'Lipinski Ro5', 'Veber', 'Drug-likeness', 'SMILES'];
  async function runBatch() { const items = smilesRows(batchText).slice(0, 500); batchBusy = true; const rows: string[][] = [], bad: string[] = []; for (const it of items) { try { const { a: x } = await analyse(it.smiles); rows.push([it.name || it.smiles, x.formula, x.mass.toFixed(3), x.logP.toFixed(2), x.logS.toFixed(2), x.psa.toFixed(1), String(x.hbd), String(x.hba), String(x.rotatable), String(x.stereocenters), x.ro5Violations <= 1 ? `pass (${x.ro5Violations} violation${x.ro5Violations === 1 ? '' : 's'})` : `fail (${x.ro5Violations} violations)`, x.veberOk ? 'pass' : 'fail', x.druglikeness.toFixed(1), x.smiles]); } catch (e) { bad.push(`${it.smiles}: ${(e as Error).message.split('.')[0]}`); } } batchRows = rows; batchBad = bad; batchBusy = false; }
  const csv = () => [BHEAD, ...batchRows].map(r => r.map(c => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
  const riskCol = (r: string) => (r === 'high' ? 'bad' : r === 'low' ? 'warn' : r === 'none' ? 'ok' : '');
  const f = (v: number | undefined, d = 2) => (v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d));
</script>
<div class="ms">
  <div class="top">
    <label class="smi">SMILES or MOL file<textarea rows="2" bind:value={smiles} spellcheck="false" placeholder="e.g. CC(=O)Oc1ccccc1C(=O)O" onkeydown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void load(smiles); } }}></textarea></label>
    <div class="acts"><button class="primary" onclick={() => load(smiles)} disabled={busy}>{busy ? 'Working…' : 'Load'}</button>
      <select aria-label="Load a sample molecule" onchange={e => { if (e.currentTarget.value) { smiles = e.currentTarget.value; void load(smiles); } e.currentTarget.selectedIndex = 0; }}><option value="">Sample molecules…</option>{#each SAMPLES as [n, s]}<option value={s}>{n}</option>{/each}</select></div>
  </div>
  {#if err}<div class="error" role="alert">{err}</div>{/if}
  <div class="tabs" role="tablist">{#each tabs as [k, n]}<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k)}>{n}</button>{/each}</div>
  <div class="panel" class:hide={tab !== 'draw'}>
    <div class="editor" bind:this={editorEl} aria-label="Structure editor"></div>
    <div class="info">
      {#if a}{@const d = a}
        <!-- Molfiles can carry free-text atom labels, so the depiction is sanitised. --><div class="depict">{@html DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true } })}</div>
        <dl><dt>Formula</dt><dd>{d.formula}</dd><dt>Molar mass</dt><dd>{f(d.mass, 3)} g/mol</dd><dt>Exact mass</dt><dd>{f(d.exactMass, 4)}</dd><dt>Heavy atoms / bonds</dt><dd>{d.heavy} / {d.bonds}</dd><dt>cLogP (OpenChemLib)</dt><dd>{f(d.logP)}</dd><dt>Solubility logS</dt><dd>{f(d.logS)}</dd><dt>Topological polar surface area</dt><dd>{f(d.psa, 1)} Å²</dd><dt>H-bond donors / acceptors (N + O)</dt><dd>{d.hbd} / {d.hba}</dd><dt>Rotatable bonds</dt><dd>{d.rotatable}</dd><dt>Stereocentres</dt><dd>{d.stereocenters}</dd></dl>
        <div class="row"><button onclick={() => copy(d.smiles, 'SMILES')}>Copy SMILES</button><button onclick={() => mol && copy(mol.toMolfile(), 'MOL file')}>Copy MOL</button><button onclick={() => mol && download('molecule.mol', mol.toMolfile())}>Download .mol</button><button onclick={() => download('molecule.svg', svg, 'image/svg+xml')}>Download SVG</button><span class="dim">{flash}</span></div>
      {:else}<p class="dim">Draw a molecule on the left (or enter a SMILES above) to see its properties.</p>{/if}
    </div>
  </div>
  {#if tab === 'view'}
    <div class="view">
      <div class="row"><label class="chk">Style <select bind:value={style}><option value="ball">Ball and stick</option><option value="stick">Sticks</option><option value="space">Space filling</option><option value="wire">Wireframe</option></select></label><label class="chk"><input type="checkbox" bind:checked={labels} /> Labels</label><label class="chk"><input type="checkbox" bind:checked={spin} /> Auto-rotate</label><button onclick={() => { seed++; st = undefined; void build3D(); }}>New conformer</button><button onclick={savePng}>Save PNG</button><button onclick={sdf3d} disabled={!st}>Save 3D .mol</button></div>
      <canvas bind:this={cv} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheel={wheel} aria-label="3D molecule: drag to rotate, pinch or scroll to zoom"></canvas>
      {#if loading3d}<p class="dim">Generating a 3D geometry…</p>{/if}{#if err3d}<div class="error">{err3d}</div>{/if}
      <div class="row"><button aria-label="Zoom out" onclick={() => zoomBy(0.8)}>−</button><button aria-label="Zoom in" onclick={() => zoomBy(1.25)}>+</button></div>
      <p class="dim">Drag to rotate; pinch, scroll or use − and + to zoom. Geometry comes from a conformer search (hydrogens added); colours follow the CPK convention.</p>
    </div>
  {/if}
  {#if tab === 'stereo'}
    <div class="stereo">
      {#if a}
        <div class="cards"><div class="card"><b>{a.stereocenters}</b><span>stereocentres</span></div><div class="card"><b>{a.stereo.atoms.length}</b><span>assigned R/S</span></div><div class="card"><b>{a.stereo.bonds.length}</b><span>E/Z double bonds</span></div><div class="card"><b>{a.stereocenters ? 2 ** a.stereocenters : 1}</b><span>max stereoisomers</span></div></div>
        {#if a.stereo.atoms.length || a.stereo.bonds.length}
          <table><thead><tr><th>Position</th><th>Descriptor</th><th>Meaning</th></tr></thead><tbody>{#each a.stereo.atoms as s}<tr><td>{s.label}{s.index}</td><td><b>{s.cip}</b></td><td>{s.cip === 'R' ? 'Rectus — clockwise priorities' : 'Sinister — anticlockwise priorities'} (CIP)</td></tr>{/each}{#each a.stereo.bonds as s}<tr><td>{s.a}={s.b}</td><td><b>{s.cip}</b></td><td>{s.cip === 'E' ? 'Entgegen — higher priorities on opposite sides' : 'Zusammen — higher priorities on the same side'}</td></tr>{/each}</tbody></table>
        {:else}<p class="dim">No defined stereochemistry. {a.stereocenters ? `${a.stereocenters} stereocentre(s) are not specified in this SMILES (use @ / @@ or / \\ to define them).` : 'This molecule has no stereocentres or stereo double bonds.'}</p>{/if}
        {#if mirror}<div class="mirror"><b>Mirror image (enantiomer)</b><code>{mirror}</code><button onclick={() => { smiles = mirror; void load(mirror); }}>Load enantiomer</button></div>{/if}
        <p class="dim">R/S is assigned from Cahn–Ingold–Prelog priorities. A molecule with n stereocentres can have up to 2ⁿ stereoisomers (fewer if it has a meso form).</p>
      {:else}<p class="dim">Enter a molecule to analyse its stereochemistry.</p>{/if}
    </div>
  {/if}
  {#if tab === 'batch'}
    <div class="predict">
      <label class="smi">SMILES, one per line (optional name after a space)<textarea rows="7" bind:value={batchText} spellcheck="false"></textarea></label>
      <div class="row"><button class="primary" onclick={runBatch} disabled={batchBusy}>{batchBusy ? 'Working…' : 'Calculate properties'}</button><button onclick={() => download('molecules.csv', csv(), 'text/csv')} disabled={!batchRows.length}>Download CSV</button><button onclick={() => copy(csv().replace(/,/g, '\t'), 'Table')} disabled={!batchRows.length}>Copy table</button><span class="dim">{flash}</span></div>
      {#if batchBad.length}<div class="error">Skipped: {batchBad.join('; ')}</div>{/if}
      {#if batchRows.length}<div class="bt"><table><thead><tr>{#each BHEAD as h}<th>{h}</th>{/each}</tr></thead><tbody>{#each batchRows as r}<tr>{#each r as c}<td>{c}</td>{/each}</tr>{/each}</tbody></table></div>{/if}
    </div>
  {/if}
  {#if tab === 'predict'}
    <div class="predict">
      {#if a}
        <div class="cards"><div class="card"><b>{f(a.drugScore, 2)}</b><span>overall drug-score (0–1)</span></div><div class="card"><b>{f(a.druglikeness, 1)}</b><span>drug-likeness</span></div><div class="card"><b>{f(a.logP, 2)}</b><span>cLogP</span></div><div class="card"><b>{f(a.logS, 2)}</b><span>logS</span></div></div>
        <h4>Oral drug-likeness — Lipinski: {a.ro5Violations <= 1 ? 'pass' : 'fail'} ({a.ro5Violations} violation{a.ro5Violations === 1 ? '' : 's'}; up to one is allowed) · Veber: {a.veberOk ? 'pass' : 'fail'}</h4>
        <table><tbody>{#each a.lipinski as r}<tr><td>{r.rule}</td><td>{r.value}</td><td class={r.ok ? 'ok' : 'bad'}>{r.ok ? 'pass' : 'fail'}</td></tr>{/each}</tbody></table>
        <h4>Toxicity risks</h4>
        <table><tbody>{#each a.tox as t}<tr><td>{t.name}</td><td class={riskCol(t.risk)}>{t.risk}</td></tr>{/each}</tbody></table>
        <p class="dim">Predictions are rule-based estimates computed locally (OpenChemLib substructure and fragment models). They screen compounds; they do not replace experiments or expert toxicology.</p>
      {:else}<p class="dim">Enter a molecule to predict its properties.</p>{/if}
    </div>
  {/if}
</div>
<style>
  .ms { display: flex; flex-direction: column; gap: 12px; min-width: 0; } .top { display: flex; gap: 10px; flex-wrap: wrap; } .smi { flex: 1 1 320px; display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); }
  textarea, select { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: 13px/1.4 var(--font-family-mono, ui-monospace, monospace); padding: 6px 8px; } select { font-family: inherit; } .acts { display: flex; flex-direction: column; gap: 6px; justify-content: flex-end; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } button:disabled { opacity: .5; }
  .tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--border); flex-wrap: wrap; } .tabs button { border: 0; border-bottom: 2px solid transparent; border-radius: 0; color: var(--muted); } .tabs button.on { color: var(--ink); border-bottom-color: var(--accent); }
  .panel { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; } .panel.hide { display: none; } .editor { height: 440px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: #fff; overflow: hidden; }
  .info { display: flex; flex-direction: column; gap: 10px; min-width: 0; } .depict { background: #fff; border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 6px; display: flex; justify-content: center; max-height: 280px; overflow: hidden; } .depict :global(svg) { max-width: 100%; height: auto; }
  dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; font-size: 13px; } dt { color: var(--muted); } dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  .row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; } .chk { display: flex; flex-direction: row; align-items: center; gap: 5px; font-size: 13px; color: var(--ink-dim); } .dim { color: var(--muted); font-size: 12px; margin: 0; }
  canvas { width: 100%; height: 440px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: radial-gradient(circle at 50% 40%, #2b3140, #12151c); color: #fff; touch-action: none; cursor: grab; } .view, .stereo, .predict { display: flex; flex-direction: column; gap: 10px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; } .card { border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); padding: 10px; display: flex; flex-direction: column; align-items: center; } .card b { font-size: 24px; } .card span { font-size: 11px; color: var(--muted); text-align: center; }
  table { border-collapse: collapse; width: 100%; font-size: 13px; } th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--border); } h4 { margin: 6px 0 0; font-size: 13px; } .ok { color: #2e9e5b; font-weight: 600; } .bad { color: var(--err); font-weight: 600; } .warn { color: #c98a00; font-weight: 600; }
  .bt { overflow: auto; max-height: 420px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); } .bt td, .bt th { white-space: nowrap; }
  .mirror { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 13px; } code { background: var(--surface); padding: 3px 6px; border-radius: var(--r-s, 4px); overflow-wrap: anywhere; }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 10px; font-size: 13px; }
  @media (max-width: 800px) { .panel { grid-template-columns: 1fr; } }
  /* Dark theme: drawings keep their white "paper" (and export that way) but show inverted, light lines on a dark panel, with hues turned back so element and series colours stay recognisable. */
  :global(:root:not([data-theme="light"])) .depict, :global(:root:not([data-theme="light"])) .editor { filter: invert(.9) hue-rotate(180deg); border-color: transparent; }
</style>
