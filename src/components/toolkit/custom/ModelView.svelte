<script lang="ts">
  import { onDestroy } from 'svelte';
  import * as M from '../../../lib/toolkit/model-core';
  import type * as T from 'three';
  // 3D model viewer & converter (STL, OBJ, GLB/glTF, 3MF, PLY) and G-code previewer, on three.js. Z is up, units mm.
  let { def }: { def?: { id: string } } = $props();
  let tab = $state<'model' | 'gcode'>(def?.id === 'gcode-viewer' ? 'gcode' : 'model');
  let canvas = $state<HTMLCanvasElement>(), wrap = $state<HTMLDivElement>(), drag = $state(false), err = $state(''), status = $state(''), fileName = $state('');
  let THREE: typeof T | null = null, renderer: T.WebGLRenderer | null = null, scene: T.Scene, camera: T.PerspectiveCamera, controls: { update(): void; target: T.Vector3; autoRotate: boolean; dispose(): void } | null = null, raf = 0, ro: ResizeObserver | null = null;
  let root: T.Group | null = null, grid: T.GridHelper | null = null;

  async function init() {
    if (renderer) return; THREE = await import('three'); const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
    renderer = new THREE.WebGLRenderer({ canvas: canvas!, antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1e6); camera.up.set(0, 0, 1);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 1.8); camera.add(sun); sun.position.set(1, 2, 3); scene.add(camera);
    controls = new OrbitControls(camera, canvas!) as never; (controls as unknown as { enableDamping: boolean }).enableDamping = true;
    ro = new ResizeObserver(resize); ro.observe(wrap!); resize(); applyBg();
    const loop = () => { controls!.update(); renderer!.render(scene, camera); raf = requestAnimationFrame(loop); }; loop();
  }
  function resize() { if (!renderer || !wrap) return; const w = wrap.clientWidth, h = Math.max(280, Math.min(640, w * 0.62)); renderer.setSize(w, h, false); canvas!.style.width = `${w}px`; canvas!.style.height = `${h}px`; camera.aspect = w / h; camera.updateProjectionMatrix(); }
  let bg = $state('#1b1d22');
  function applyBg() { if (renderer && THREE) scene.background = new THREE.Color(bg); }
  $effect(() => { void bg; applyBg(); });
  function frame(obj: T.Object3D) {
    const box = new THREE!.Box3().setFromObject(obj), size = box.getSize(new THREE!.Vector3()), c = box.getCenter(new THREE!.Vector3()), r = Math.max(size.x, size.y, size.z) || 10;
    camera.near = r / 1000; camera.far = r * 100; camera.updateProjectionMatrix(); camera.position.set(c.x + r * 1.2, c.y - r * 1.6, c.z + r * 1.1); controls!.target.copy(c);
    if (grid) scene.remove(grid); const g = Math.pow(10, Math.ceil(Math.log10(r * 1.5))), div = 20; grid = new THREE!.GridHelper(g, div, 0x667788, 0x3a3f48); grid.rotation.x = Math.PI / 2; grid.position.set(c.x, c.y, box.min.z); if (showGrid) scene.add(grid);
  }
  function clear() { if (root) { scene.remove(root); root.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); const mat = m.material as T.Material | T.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => x.dispose()); }); root = null; } }

  // ── Model ──
  let stats = $state<ReturnType<typeof M.meshStats> | null>(null), upY = $state(false), scalePct = $state(100), units = $state('1'), color = $state('#4f9cf7'), wire = $state(false), keepColors = $state(true), showGrid = $state(true), spin = $state(false), material = $state('PLA'), infill = $state(20), hasOwnColors = $state(false);
  let model: T.Object3D | null = null;
  async function openModel(f: File) {
    err = ''; status = `Opening ${f.name}…`; fileName = f.name; scalePct = 100; units = '1'; await init(); const ext = (f.name.match(/\.([^.]+)$/)?.[1] ?? '').toLowerCase(), buf = await f.arrayBuffer();
    try {
      let obj: T.Object3D; hasOwnColors = false;
      const meshOf = (g: T.BufferGeometry) => { g.computeVertexNormals(); return new THREE!.Mesh(g, new THREE!.MeshStandardMaterial({ color, metalness: 0.05, roughness: 0.6 })); };
      if (ext === 'stl') obj = meshOf(new (await import('three/addons/loaders/STLLoader.js')).STLLoader().parse(buf));
      else if (ext === 'ply') { const g = new (await import('three/addons/loaders/PLYLoader.js')).PLYLoader().parse(buf); const m = meshOf(g); if (g.getAttribute('color')) { (m.material as T.MeshStandardMaterial).vertexColors = true; hasOwnColors = true; } obj = m; }
      else if (ext === 'obj') obj = new (await import('three/addons/loaders/OBJLoader.js')).OBJLoader().parse(new TextDecoder().decode(buf));
      else if (ext === '3mf') { obj = new (await import('three/addons/loaders/3MFLoader.js')).ThreeMFLoader().parse(buf); hasOwnColors = true; }
      else if (ext === 'glb' || ext === 'gltf') { const gl = await new (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader().parseAsync(buf, ''); obj = gl.scene; hasOwnColors = true; }
      else throw new Error('Open an STL, OBJ, GLB, glTF, 3MF or PLY file.');
      upY = ext === 'obj' || ext === 'glb' || ext === 'gltf';
      if (ext === 'obj') obj.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.computeVertexNormals(); m.material = new THREE!.MeshStandardMaterial({ color, roughness: 0.6 }); } });
      model = obj; build(); status = '';
    } catch (e) { status = ''; err = `Could not open ${f.name}: ${(e as Error).message}`; }
  }
  /** Rebuild the scene root from the loaded model with the current orientation, units and scale baked in. */
  function build() {
    if (!model || !THREE) return; clear(); const g = new THREE.Group(), inner = model.clone(true); g.add(inner);
    if (upY) inner.rotation.x = Math.PI / 2; const s = (scalePct / 100) * Number(units); inner.scale.setScalar(s); inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner); inner.position.set(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -box.min.z); // centre on the bed
    inner.traverse(o => { const m = o as T.Mesh; if (!m.isMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material]; m.material = mats.map(x => { const c = (x as T.MeshStandardMaterial).clone(); c.wireframe = wire; if (!(keepColors && hasOwnColors)) { c.color?.set(color); (c as T.MeshStandardMaterial).vertexColors = false; (c as T.MeshStandardMaterial).map = null; } return c; }) as never; if (mats.length === 1) m.material = (m.material as T.Material[])[0]; });
    root = g; scene.add(g); g.updateMatrixWorld(true); frame(g);
    const pos: number[] = []; const v = new THREE.Vector3();
    g.traverse(o => { const m = o as T.Mesh; if (!m.isMesh) return; const geo = m.geometry, p = geo.getAttribute('position'), idx = geo.getIndex(); const count = idx ? idx.count : p.count; for (let i = 0; i < count; i++) { v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); } });
    stats = M.meshStats(pos);
  }
  $effect(() => { void upY; void scalePct; void units; void wire; void keepColors; void color; if (model) build(); });
  $effect(() => { if (controls) controls.autoRotate = spin; });
  $effect(() => { if (grid && scene) { if (showGrid) scene.add(grid); else scene.remove(grid); } });
  const grams = $derived(stats ? stats.volume / 1000 * (M.DENSITY[material] ?? 1.24) : 0);
  // Rough FDM estimate: shells + infill share of the inside
  const printGrams = $derived(stats ? Math.min(grams, (stats.area * 1.2 / 1000 + Math.max(0, stats.volume / 1000 - stats.area * 1.2 / 1000) * infill / 100) * (M.DENSITY[material] ?? 1.24)) : 0);
  async function exportAs(fmt: 'stl' | 'stla' | 'obj' | 'glb' | 'ply') {
    if (!root || !THREE) return; const stem = fileName.replace(/\.[^.]+$/, '') || 'model'; let data: BlobPart, ext = fmt === 'stla' ? 'stl' : fmt;
    if (fmt === 'stl' || fmt === 'stla') { const { STLExporter } = await import('three/addons/exporters/STLExporter.js'); data = new STLExporter().parse(root, { binary: fmt === 'stl' }) as unknown as BlobPart; }
    else if (fmt === 'obj') { const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js'); data = new OBJExporter().parse(root); }
    else if (fmt === 'ply') { const { PLYExporter } = await import('three/addons/exporters/PLYExporter.js'); data = await new Promise<ArrayBuffer>(r => new PLYExporter().parse(root!, x => r(x as ArrayBuffer), { binary: true })); }
    else { const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'); const z = root.clone(true); const wrapG = new THREE.Group(); wrapG.add(z); wrapG.rotation.x = -Math.PI / 2; data = (await new GLTFExporter().parseAsync(wrapG, { binary: true })) as ArrayBuffer; ext = 'glb'; }
    dl(new Blob([data]), `${stem}.${ext}`);
  }
  function shot() { canvas?.toBlob(b => b && dl(b, `${(fileName.replace(/\.[^.]+$/, '') || 'view')}.png`)); }
  function dl(b: Blob, n: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function view(dir: 'iso' | 'top' | 'front' | 'side') { if (!root || !THREE) return; frame(root); const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() * 1.3; const d = { iso: [1, -1.3, 0.9], top: [0, -0.001, 1], front: [0, -1, 0.05], side: [1, 0, 0.05] }[dir]; const l = Math.hypot(d[0], d[1], d[2]); camera.position.set(c.x + (d[0] / l) * r, c.y + (d[1] / l) * r, c.z + (d[2] / l) * r); controls!.target.copy(c); }

  // ── G-code ──
  let gc = $state<M.GResult | null>(null), layer = $state(0), colorBy = $state<'type' | 'layer' | 'speed'>('type'), showTravel = $state(false), dia = $state(1.75), gMat = $state('PLA'), spoolPrice = $state(20);
  let ext: T.LineSegments | null = null, trav: T.LineSegments | null = null, layerEnds: number[] = [], travelEnds: number[] = [];
  const TYPE_COL: Record<string, number> = { perimeter: 0xf4a261, 'external perimeter': 0xe76f51, 'outer wall': 0xe76f51, 'wall-outer': 0xe76f51, 'inner wall': 0xf4a261, 'wall-inner': 0xf4a261, 'overhang perimeter': 0x9b5de5, 'internal infill': 0xd1495b, fill: 0xd1495b, 'sparse infill': 0xd1495b, 'solid infill': 0xc77dff, 'top solid infill': 0xef476f, 'bottom surface': 0x06d6a0, 'top surface': 0xef476f, skin: 0xef476f, 'bridge infill': 0x4ea8de, support: 0x2a9d8f, 'support material': 0x2a9d8f, 'support material interface': 0x2a9d8f, skirt: 0x8ab17d, 'skirt/brim': 0x8ab17d, brim: 0x8ab17d, 'gap fill': 0xffd166, extrude: 0x4f9cf7 };
  const legend = $derived(gc ? [...new Set(gc.moves.filter(m => !m.travel).map(m => m.type))].slice(0, 14) : []);
  async function openGcode(f: File) {
    err = ''; fileName = f.name; status = `Reading ${f.name}…`; await init(); await new Promise(r => setTimeout(r, 20));
    try { const r = M.parseGcode(await f.text()); if (!r.layers.length) throw new Error('No extrusion moves found — is this G-code from a slicer?'); gc = r; layer = r.layers.length - 1; drawGcode(); status = ''; }
    catch (e) { status = ''; err = (e as Error).message; }
  }
  function drawGcode() {
    if (!gc || !THREE) return; clear(); const g = new THREE.Group(), maxF = Math.max(...gc.moves.filter(m => !m.travel).map(m => m.f), 1);
    const ep: number[] = [], ec: number[] = [], tp: number[] = []; layerEnds = []; travelEnds = []; const col = new THREE.Color(); let L = -1;
    const ordered = [...gc.moves].sort((a, b) => a.layer - b.layer);
    for (const m of ordered) {
      while (L < m.layer) { layerEnds.push(ep.length / 3); travelEnds.push(tp.length / 3); L++; }
      if (m.travel) { tp.push(m.x0, m.y0, m.z0, m.x1, m.y1, m.z1); continue; }
      if (colorBy === 'type') col.setHex(TYPE_COL[m.type] ?? 0x4f9cf7); else if (colorBy === 'layer') col.setHSL(0.66 - 0.66 * (m.layer / Math.max(1, gc.layers.length - 1)), 0.75, 0.55); else col.setHSL(0.66 - 0.66 * Math.min(1, m.f / maxF), 0.8, 0.55);
      ep.push(m.x0, m.y0, m.z0, m.x1, m.y1, m.z1); ec.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
    layerEnds.push(ep.length / 3); travelEnds.push(tp.length / 3);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); eg.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3));
    ext = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ vertexColors: true })); g.add(ext);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); trav = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0x5a6070, transparent: true, opacity: 0.35 })); trav.visible = showTravel; g.add(trav);
    root = g; scene.add(g); frame(g); setLayer();
  }
  function setLayer() { if (!ext || !trav) return; ext.geometry.setDrawRange(0, layerEnds[layer + 1] ?? layerEnds.at(-1)!); trav.geometry.setDrawRange(0, travelEnds[layer + 1] ?? travelEnds.at(-1)!); trav.visible = showTravel; }
  $effect(() => { void layer; void showTravel; setLayer(); });
  $effect(() => { void colorBy; if (gc && tab === 'gcode') drawGcode(); });
  const gGrams = $derived(gc ? M.filamentGrams(gc.filamentMm, dia, M.DENSITY[gMat] ?? 1.24) : 0);
  const fmtTime = (s: number) => { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
  function switchTab(t: 'model' | 'gcode') { tab = t; clear(); stats = null; gc = null; model = null; err = ''; fileName = ''; }
  onDestroy(() => { cancelAnimationFrame(raf); ro?.disconnect(); clear(); controls?.dispose(); renderer?.dispose(); });
</script>

<div class="mv">
  <div class="tabs" role="tablist"><button role="tab" aria-selected={tab === 'model'} class:on={tab === 'model'} onclick={() => switchTab('model')}>3D model</button><button role="tab" aria-selected={tab === 'gcode'} class:on={tab === 'gcode'} onclick={() => switchTab('gcode')}>G-code</button></div>
  <label class="drop" class:on={drag} ondragover={e => { e.preventDefault(); drag = true; }} ondragleave={() => (drag = false)} ondrop={e => { e.preventDefault(); drag = false; const f = e.dataTransfer?.files[0]; if (f) void (tab === 'model' ? openModel(f) : openGcode(f)); }}>
    <input type="file" hidden accept={tab === 'model' ? '.stl,.obj,.glb,.gltf,.3mf,.ply' : '.gcode,.gco,.g,.nc,.txt'} onchange={e => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void (tab === 'model' ? openModel(f) : openGcode(f)); }} />
    <b>{fileName ? `${fileName} — open another` : tab === 'model' ? 'Open a 3D model' : 'Open a G-code file'}</b><span>{tab === 'model' ? 'STL, OBJ, GLB / glTF (single file), 3MF or PLY' : 'From Cura, PrusaSlicer, OrcaSlicer, Bambu Studio, Simplify3D…'} · stays on this device</span>
  </label>
  {#if status}<p class="info">{status}</p>{/if}{#if err}<p class="err">{err}</p>{/if}
  <div class="stage" bind:this={wrap} class:hidden={!(stats || gc)}><canvas bind:this={canvas}></canvas>
    <div class="views">{#each [['iso', 'Iso'], ['top', 'Top'], ['front', 'Front'], ['side', 'Side']] as [k, l] (k)}<button onclick={() => view(k as 'iso')}>{l}</button>{/each}<button onclick={shot} title="Save a PNG of this view">PNG</button></div>
  </div>
  {#if tab === 'model' && stats}
    <div class="row"><label>Units in file <select bind:value={units}><option value="1">mm</option><option value="10">cm</option><option value="25.4">inches</option><option value="1000">metres</option></select></label><label>Scale <input type="number" min="1" max="10000" bind:value={scalePct} class="n" /> %</label><label><input type="checkbox" bind:checked={upY} /> Y is up (rotate)</label><label>Colour <input type="color" bind:value={color} /></label>{#if hasOwnColors}<label><input type="checkbox" bind:checked={keepColors} /> Original colours</label>{/if}<label><input type="checkbox" bind:checked={wire} /> Wireframe</label><label><input type="checkbox" bind:checked={showGrid} /> Grid</label><label><input type="checkbox" bind:checked={spin} /> Spin</label><label>Background <input type="color" bind:value={bg} /></label></div>
    <table class="kv"><tbody>
      <tr><th>Size (X × Y × Z)</th><td>{stats.size.map(v => v.toFixed(2)).join(' × ')} mm <span class="dim">({stats.size.map(v => (v / 25.4).toFixed(2)).join(' × ')} in)</span></td></tr>
      <tr><th>Triangles</th><td>{stats.triangles.toLocaleString()}</td></tr>
      <tr><th>Volume</th><td>{(stats.volume / 1000).toFixed(2)} cm³</td></tr>
      <tr><th>Surface area</th><td>{(stats.area / 100).toFixed(2)} cm²</td></tr>
      <tr><th>Watertight</th><td>{stats.watertight === null ? 'not checked (very large mesh)' : stats.watertight ? 'Yes — ready to slice' : `No — ${stats.openEdges.toLocaleString()} open and ${stats.nonManifold.toLocaleString()} non-manifold edges; repair before printing`}</td></tr>
      <tr><th>Solid weight</th><td><select bind:value={material}>{#each Object.keys(M.DENSITY) as k (k)}<option>{k}</option>{/each}</select> {grams.toFixed(1)} g if printed 100% solid</td></tr>
      <tr><th>Typical print</th><td>≈ {printGrams.toFixed(1)} g at <input type="number" min="0" max="100" bind:value={infill} class="n" />% infill (rough; your slicer knows best)</td></tr>
    </tbody></table>
    <div class="row"><b>Convert to</b><button class="primary" onclick={() => exportAs('stl')}>STL (binary)</button><button onclick={() => exportAs('stla')}>STL (ASCII)</button><button onclick={() => exportAs('obj')}>OBJ</button><button onclick={() => exportAs('glb')}>GLB</button><button onclick={() => exportAs('ply')}>PLY</button></div>
    <p class="hint">Exports use the scale, units and orientation above, centred on the bed. Drag to orbit, right-drag to pan, scroll to zoom.</p>
  {:else if tab === 'gcode' && gc}
    <div class="row"><label class="grow">Layer <input type="range" min="0" max={gc.layers.length - 1} bind:value={layer} /> <b>{layer + 1} / {gc.layers.length}</b> <span class="dim">Z {gc.layers[layer]?.toFixed(2)} mm</span></label></div>
    <div class="row"><label>Colour by <select bind:value={colorBy}><option value="type">Feature</option><option value="layer">Layer</option><option value="speed">Speed</option></select></label><label><input type="checkbox" bind:checked={showTravel} /> Show travel moves</label><label>Filament <select bind:value={gMat}>{#each Object.keys(M.DENSITY) as k (k)}<option>{k}</option>{/each}</select></label><label>Ø <select bind:value={dia}><option value={1.75}>1.75 mm</option><option value={2.85}>2.85 mm</option></select></label><label>Spool price / kg <input type="number" min="0" step="0.5" bind:value={spoolPrice} class="n" /></label></div>
    {#if colorBy === 'type'}<div class="legend">{#each legend as t (t)}<span><i style:background="#{(TYPE_COL[t] ?? 0x4f9cf7).toString(16).padStart(6, '0')}"></i>{t}</span>{/each}</div>{/if}
    <table class="kv"><tbody>
      <tr><th>Slicer</th><td>{gc.slicer || 'unknown'}</td></tr>
      <tr><th>Layers</th><td>{gc.layers.length} · first {gc.layers[0]?.toFixed(2)} mm · height {(gc.layers[1] - gc.layers[0] || gc.layers[0]).toFixed(2)} mm</td></tr>
      <tr><th>Print size</th><td>{(gc.bounds[3] - gc.bounds[0]).toFixed(1)} × {(gc.bounds[4] - gc.bounds[1]).toFixed(1)} × {(gc.bounds[5]).toFixed(1)} mm</td></tr>
      <tr><th>Filament</th><td>{(gc.filamentMm / 1000).toFixed(2)} m · {gGrams.toFixed(1)} g · about {(gGrams / 1000 * spoolPrice).toFixed(2)} in material</td></tr>
      <tr><th>Print time</th><td>{gc.meta['estimated printing time (normal mode)'] ? `${gc.meta['estimated printing time (normal mode)']} (slicer estimate)` : `≈ ${fmtTime(gc.timeS)} (from feed rates; real printers are slower because of acceleration)`}</td></tr>
      <tr><th>Moves</th><td>{gc.moves.filter(m => !m.travel).length.toLocaleString()} extrusions · {gc.moves.filter(m => m.travel).length.toLocaleString()} travels</td></tr>
    </tbody></table>
  {/if}
</div>

<style>
  .mv { display: flex; flex-direction: column; gap: 12px; }
  .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; } .tabs button { border-color: transparent; } .tabs button.on { border-color: var(--accent); color: var(--accent); }
  .drop { display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 22px 16px; border: 1px dashed var(--border); border-radius: var(--r-m, 6px); background: var(--surface); cursor: pointer; color: var(--ink); text-align: center; } .drop.on { border-color: var(--accent); } .drop span { font-size: 12px; color: var(--muted); }
  .stage { position: relative; border: 1px solid var(--border); border-radius: var(--r-m, 8px); overflow: hidden; } .stage canvas { display: block; touch-action: none; } .hidden { display: none; }
  .views { position: absolute; top: 8px; right: 8px; display: flex; gap: 4px; } .views button { background: rgba(0, 0, 0, .45); color: #fff; border-color: rgba(255, 255, 255, .2); padding: 3px 9px; font-size: 12px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; font-size: 13px; color: var(--ink-dim); } .row label { display: flex; align-items: center; gap: 6px; } .grow { flex: 1; } .grow input { flex: 1; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover { border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  select, .n { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 12px; padding: 3px 6px; } .n { width: 70px; }
  .kv { border-collapse: collapse; font-size: 13px; } .kv th { text-align: left; color: var(--muted); font-weight: 500; padding: 4px 18px 4px 0; vertical-align: top; white-space: nowrap; } .kv td { color: var(--ink); padding: 4px 0; } .dim { color: var(--muted); }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--ink-dim); } .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
  .info { font-size: 13px; color: var(--muted); margin: 0; } .err { color: var(--danger, #e5484d); font-size: 13px; margin: 0; } .hint { font-size: 12px; color: var(--muted); margin: 0; }
</style>
