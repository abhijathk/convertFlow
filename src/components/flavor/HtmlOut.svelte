<!-- A tool's drawn result (an SVG diagram or table) inside a section app. A drawing too wide to read at phone width
     is shown at a readable size (12 px labels) in a box that scrolls sideways, with pinch and −, Fit, + to zoom. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { pinchZoom } from '../../lib/pinch';
  let { html }: { html: string } = $props();
  let box = $state<HTMLElement>(), zoom = $state(1), wide = $state(false);
  let vbW = 0, base = 1, fit = 1;
  $effect(() => { void html; void tick().then(setup); });
  function svgOf() { return box?.querySelector('svg') ?? null; }
  function setup() {
    const svg = svgOf(); wide = false; if (!svg || !box) return;
    const vb = svg.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
    const fsAttr = svg.getAttribute('font-size') ?? svg.querySelector('[font-size]')?.getAttribute('font-size');
    if (!vb || !vb[2]) return;
    vbW = vb[2]; base = Math.max(1, 12 / (fsAttr ? parseFloat(fsAttr) : 12));
    const avail = box.clientWidth || 290;
    if (vbW * base <= avail + 1) { svg.style.removeProperty('width'); return; }
    wide = true; fit = avail / (vbW * base); zoom = 1; apply();
  }
  function apply() { const svg = svgOf(); if (!svg || !wide) return; svg.style.width = `${Math.ceil(vbW * base * zoom)}px`; svg.style.maxWidth = 'none'; svg.style.height = 'auto'; }
  const setZoom = (z: number) => { zoom = Math.min(3, Math.max(fit, z)); apply(); };
  const pinch = pinchZoom(() => zoom, z => setZoom(z), 0.2, 3);
</script>

<div class="card htmlout" class:wide bind:this={box} data-zoom={wide ? '' : undefined}
  onpointerdown={e => e.pointerType === 'touch' && pinch.down(e)} onpointermove={e => pinch.move(e)} onpointerup={e => pinch.up(e)} onpointercancel={e => pinch.up(e)}>{@html html}</div>
{#if wide}
  <div class="zb" role="group" aria-label="Zoom the drawing">
    <small>Pinch, or scroll sideways</small>
    <button aria-label="Zoom out" onclick={() => setZoom(zoom - 0.25)}>−</button>
    <button onclick={() => setZoom(zoom > fit + 0.01 ? fit : 1)}>{zoom > fit + 0.01 ? 'Fit' : 'Actual size'}</button>
    <button aria-label="Zoom in" onclick={() => setZoom(zoom + 0.25)}>+</button>
  </div>
{/if}

<style>
  .card { background: #fff; color: #292d37; padding: 16px; border-radius: 23px; box-shadow: var(--shadow); margin-bottom: 12px; overflow-x: auto; }
  .card.wide { touch-action: pan-x pan-y; }
  .card :global(svg) { display: block; max-width: 100%; height: auto; }
  .zb { display: flex; align-items: center; gap: 8px; margin: -4px 0 12px; }
  .zb small { margin-right: auto; color: var(--muted); font-size: calc(12px * var(--ts, 1)); }
  .zb button { min-height: 44px; min-width: 44px; padding: 0 14px; border-radius: 22px; background: var(--card); color: var(--ink); font-weight: 600; font-size: calc(14px * var(--ts, 1)); box-shadow: var(--shadow); }
  /* Dark theme: the diagram keeps its white paper but shows inverted, light lines on a dark panel, colours kept. */
  :global(:root:not([data-theme="light"])) .card { filter: invert(.9) hue-rotate(180deg); }
</style>
