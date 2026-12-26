<script lang="ts">
  import { onDestroy } from 'svelte';
  import { MECHANISMS } from '../../../lib/toolkit/chem-synth';
  import { loadOCL } from '../../../lib/toolkit/chem-ocl';
  let { def }: { def: unknown } = $props();
  void def;
  let id = $state(MECHANISMS[0].id), step = $state(0), playing = $state(false), speed = $state(2.5), timer = 0, svgs = $state<string[][]>([]), loading = $state(true), types = $state('');
  const mech = $derived(MECHANISMS.find(m => m.id === id)!), cur = $derived(mech.steps[Math.min(step, mech.steps.length - 1)]), shown = $derived(MECHANISMS.filter(m => !types || m.type === types));
  const kinds = [...new Set(MECHANISMS.map(m => m.type))];
  $effect(() => { const m = mech; step = 0; void (async () => { loading = true; const OCL = await loadOCL(); svgs = m.steps.map(s => s.smiles.map(smi => { try { const mol = OCL.Molecule.fromSmiles(smi); return mol.toSVG(230, 170, undefined, { autoCrop: true, autoCropMargin: 6, factorTextSize: 1.4 }); } catch { return ''; } })); step = 0; loading = false; })(); });
  function stop() { playing = false; clearInterval(timer); }
  function play() { if (playing) return stop(); if (step >= mech.steps.length - 1) step = 0; playing = true; timer = window.setInterval(() => { if (step < mech.steps.length - 1) step++; else stop(); }, speed * 1000); }
  const go = (n: number) => { stop(); step = Math.min(mech.steps.length - 1, Math.max(0, n)); };
  function key(e: KeyboardEvent) { if ((e.target as HTMLElement).closest('input,select,textarea')) return; if (e.key === 'ArrowRight') go(step + 1); else if (e.key === 'ArrowLeft') go(step - 1); else if (e.key === ' ') { e.preventDefault(); play(); } }
  onDestroy(stop);
</script>
<svelte:window onkeydown={key} />
<div class="mv">
  <div class="top"><label>Type <select bind:value={types} onchange={() => { if (!shown.some(m => m.id === id)) id = shown[0].id; }}><option value="">All</option>{#each kinds as k}<option value={k}>{k}</option>{/each}</select></label>
    <label class="grow">Mechanism <select bind:value={id} onchange={stop}>{#each shown as m (m.id)}<option value={m.id}>{m.name}</option>{/each}</select></label></div>
  <p class="sum">{mech.summary}</p>
  <div class="stage" aria-live="polite">
    {#if loading}<span class="dim">Drawing…</span>{:else}
      <div class="mols">{#each svgs[step] ?? [] as s, i}{#if i}<span class="plus">+</span>{/if}<div class="m">{@html s}</div>{/each}</div>
    {/if}
    <h3>Step {Math.min(step, mech.steps.length - 1) + 1} of {mech.steps.length}: {cur.title}</h3><p>{cur.text}</p>
  </div>
  <div class="ctl"><button onclick={() => go(0)} disabled={step === 0} aria-label="First step">⏮</button><button onclick={() => go(step - 1)} disabled={step === 0}>← Back</button><button class="primary" onclick={play}>{playing ? 'Pause' : 'Play'}</button><button onclick={() => go(step + 1)} disabled={step === mech.steps.length - 1}>Next →</button>
    <label class="spd">Speed <input type="range" min="1" max="6" step="0.5" bind:value={speed} /> {speed}s</label></div>
  <div class="dots">{#each mech.steps as s, i}<button class:on={i === step} class:past={i < step} onclick={() => go(i)} aria-label="Step {i + 1}: {s.title}" title={s.title}>{i + 1}</button>{/each}</div>
  <ol class="all">{#each mech.steps as s, i}<li class:cur={i === step}><button onclick={() => go(i)}><b>{s.title}</b><span>{s.text}</span></button></li>{/each}</ol>
  <p class="dim">Space plays or pauses; arrow keys step. Structures are schematic: charges and intermediates are shown, curved-arrow pushing is described in words.</p>
</div>
<style>
  .mv { display: flex; flex-direction: column; gap: 12px; min-width: 0; } .top { display: flex; gap: 10px; flex-wrap: wrap; } label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); } .grow { flex: 1 1 260px; min-width: 0; }
  select { max-width: 100%; min-width: 0; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; } .sum { margin: 0; font-size: 13px; color: var(--ink-dim); } .dim { color: var(--muted); font-size: 12px; margin: 0; }
  .stage { border: 1px solid var(--border); border-radius: var(--r-m, 8px); background: var(--surface); padding: 14px; min-height: 280px; display: flex; flex-direction: column; gap: 8px; } .stage h3 { margin: 4px 0 0; font-size: 15px; } .stage p { margin: 0; font-size: 14px; line-height: 1.5; }
  .mols { display: flex; gap: 10px; align-items: center; justify-content: center; flex-wrap: wrap; min-height: 180px; } .m { background: #fff; border-radius: var(--r-m, 6px); padding: 4px; animation: pop .35s ease; } .m :global(svg) { display: block; max-width: 100%; height: auto; } .plus { font-size: 24px; color: var(--muted); }
  @keyframes pop { from { opacity: 0; transform: scale(.94); } to { opacity: 1; transform: none; } } @media (prefers-reduced-motion: reduce) { .m { animation: none; } }
  .ctl { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; } button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } button:disabled { opacity: .4; } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } .spd { flex-direction: row; align-items: center; gap: 6px; margin-left: auto; }
  .dots { display: flex; gap: 5px; } .dots button { width: 28px; height: 28px; border-radius: 50%; padding: 0; font-size: 12px; } .dots .past { border-color: var(--accent); } .dots .on { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .all { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; } .all button { width: 100%; text-align: left; display: flex; flex-direction: column; gap: 2px; border-color: transparent; } .all span { font-size: 12px; color: var(--muted); } .all .cur button { border-color: var(--border); background: var(--surface); }
  /* Dark theme: drawings keep their white "paper" (and export that way) but show inverted, light lines on a dark panel, with hues turned back so element and series colours stay recognisable. */
  :global(:root:not([data-theme="light"])) .m { filter: invert(.9) hue-rotate(180deg); }
</style>
