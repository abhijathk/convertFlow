<script lang="ts">
  import { onMount } from 'svelte';
  let { shells, symbol }: { shells: number[]; symbol: string } = $props();
  let canvas: HTMLCanvasElement;
  let kind = $state('Shells'), zoom = $state(1), yaw = $state(25), pitch = $state(20);
  let error = $state(''), draw = $state<(() => void) | undefined>();
  let last: [number, number] | undefined;
  function reset() { zoom=1; yaw=25; pitch=20; }
  onMount(() => {
    let disposed = false, cleanup = () => {};
    import('three').then(T => {
      if (disposed) return;
      const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true});
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));
      const scene = new T.Scene(), root = new T.Group();
      const camera = new T.PerspectiveCamera(38,1,.1,80);
      camera.position.z = 12;
      scene.add(root, new T.AmbientLight(0xffffff,1.25));
      const light = new T.DirectionalLight(0xffffff,2.5);
      light.position.set(5,6,7); scene.add(light);
      const dispose = () => {
        for (const child of root.children) {
          const mesh = child as import('three').Mesh;
          mesh.geometry.dispose();
          if (!Array.isArray(mesh.material)) mesh.material.dispose();
        }
        root.clear();
      };
      let rendered = '';
      function rebuild() {
        dispose();
        if (kind === 'Shells') {
          function ball(r:number, color:number, x=0, y=0, z=0) {
            const mesh = new T.Mesh(new T.SphereGeometry(r,20,14),new T.MeshStandardMaterial({color}));
            mesh.position.set(x,y,z); root.add(mesh);
          }
          ball(.44,0xff9863);
          shells.forEach((count,i) => {
            const radius = shells.length===1 ? 2.6 : 1 + i*2.35/Math.max(1,shells.length-1);
            const angle = i*.32 - .6;
            const ring = new T.Mesh(new T.TorusGeometry(radius,.014,6,112),new T.MeshBasicMaterial({color:0x849bb1}));
            ring.rotation.x=angle; root.add(ring);
            for(let j=0;j<count;j++){
              const t = j*2*Math.PI/count;
              ball(.085,0x42bcec,radius*Math.cos(t),radius*Math.sin(t)*Math.cos(angle),radius*Math.sin(t)*Math.sin(angle));
            }
          });
        } else {
          // Real spherical harmonic angular factors for s, py, dxy and fxyz.
          for (const sign of [1,-1]) {
            if (kind==='s' && sign<0) continue;
            const geometry = new T.SphereGeometry(1,128,96);
            const pos = geometry.attributes.position;
            for(let i=0;i<pos.count;i++){
              const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
              const amplitude=kind==='s' ? .76 : kind==='p' ? y : kind==='d' ? 2*x*y : Math.sqrt(27)*x*y*z;
              const r=3.25*Math.max(0,amplitude*sign);
              pos.setXYZ(i,r*x,r*y,r*z);
            }
            geometry.computeVertexNormals();
            root.add(new T.Mesh(geometry,new T.MeshStandardMaterial({color:sign>0?0x42bcec:0xff9863,side:T.DoubleSide})));
          }
        }
      }
      function render() {
        const id=kind+shells.join(',');
        if(id!==rendered){rendered=id; rebuild();}
        root.rotation.set(pitch*Math.PI/180,yaw*Math.PI/180,0,'YXZ');
        camera.zoom=zoom; camera.updateProjectionMatrix(); renderer.render(scene,camera);
      }
      const observer = new ResizeObserver(() => {
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w,h,false); camera.aspect=w/h; render();
      });
      observer.observe(canvas);
      draw=render;
      cleanup=()=>{observer.disconnect();dispose();renderer.dispose();};
    }).catch(()=>{error='Could not load the model. Check WebGL support or open the shell diagram in Properties.'});
    return ()=>{disposed=true;cleanup();};
  });
  $effect(()=>{draw?.()});
</script>
<div class="model">
  <div class="controls">
    <strong>{symbol} · {shells.join(' / ')}</strong>
    <label>View <select bind:value={kind}><option>Shells</option><option value="s">s orbital</option><option value="p">p (y) orbital</option><option value="d">dₓᵧ orbital</option><option value="f">f (xyz) orbital</option></select></label>
    <label>Zoom <input type="range" min=".6" max="2" step=".05" bind:value={zoom}/></label>
    <button onclick={reset}>Reset view</button>
  </div>
  {#if error}<p>{error}</p>{/if}
  <div class="stage" tabindex="0" role="application" aria-label="Rotate model with arrow keys or drag"
    onpointerdown={e=>{e.currentTarget.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY]}}
    onlostpointercapture={()=>last=undefined}
    onpointermove={e=>{if(last){yaw+=(e.clientX-last[0])*.55;pitch+=(e.clientY-last[1])*.55;last=[e.clientX,e.clientY]}}}
    onkeydown={e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();yaw+=e.key==='ArrowRight'?10:e.key==='ArrowLeft'?-10:0;pitch+=e.key==='ArrowDown'?10:e.key==='ArrowUp'?-10:0}}><canvas bind:this={canvas}></canvas></div>
  <p>Drag or use arrow keys to rotate. {kind==='Shells'?'Schematic shell populations, with distances and electron positions shown for illustration.':'One example of the orbital’s angular shape. Blue and orange show opposite wavefunction signs. Occupancy and radial nodes are omitted.'}</p>
</div>
<style>
  .model {min-width:0;overflow-wrap:anywhere}.controls label,.controls input,.controls select {min-width:0;max-width:100%} .stage{touch-action:none} .controls,label {display:flex;align-items:center;flex-wrap:wrap;gap:10px}
  .controls strong {margin-right:auto} canvas{display:block;width:100%;height:clamp(230px,34vh,390px);touch-action:none;cursor:grab;background:radial-gradient(ellipse,color-mix(in srgb,var(--accent) 8%,var(--bg)),var(--bg));margin:12px 0;border-radius: var(--r-m, 6px)}
  button,select {font:inherit;color:var(--ink);background:var(--surface);border:1px solid var(--border);padding:7px 10px;border-radius: var(--r-s, 5px)}p{color:var(--ink-dim);line-height:1.55}
</style>
