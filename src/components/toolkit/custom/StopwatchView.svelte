<script lang="ts">
  import { onDestroy } from 'svelte';
  let running = $state(false), elapsed = $state(0), laps = $state<number[]>([]);
  let startAt = 0, base = 0, raf = 0;
  function tick() { elapsed = base + (performance.now() - startAt); raf = requestAnimationFrame(tick); }
  function toggle() { if (running) { cancelAnimationFrame(raf); base = elapsed; running = false; } else { startAt = performance.now(); running = true; raf = requestAnimationFrame(tick); } }
  function lap() { if (running) laps = [elapsed, ...laps]; }
  function reset() { cancelAnimationFrame(raf); running = false; elapsed = 0; base = 0; laps = []; }
  const fmt = (ms: number) => { const t = Math.floor(ms), h = Math.floor(t / 3600000), m = Math.floor((t % 3600000) / 60000), s = Math.floor((t % 60000) / 1000), c = Math.floor((t % 1000) / 10); return `${h ? h + ':' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`; };
  function key(e: KeyboardEvent) { if ((e.target as HTMLElement).closest('input,textarea,select')) return; if (e.code === 'Space') { e.preventDefault(); toggle(); } else if (e.key === 'l') lap(); else if (e.key === 'r') reset(); }
  onDestroy(() => cancelAnimationFrame(raf));
</script>
<svelte:window onkeydown={key} />
<div class="sw">
  <div class="time" role="timer" aria-label="Elapsed time">{fmt(elapsed)}</div>
  <div class="row"><button class="primary" onclick={toggle}>{running ? 'Pause' : elapsed ? 'Resume' : 'Start'}</button><button onclick={lap} disabled={!running}>Lap</button><button onclick={reset} disabled={!elapsed}>Reset</button></div>
  <p class="hint">Space to start/pause · L lap · R reset</p>
  {#if laps.length}<ol class="laps">{#each laps as l, i (laps.length - i)}<li><span>Lap {laps.length - i}</span><span>{fmt(l)}</span><span class="d">+{fmt(l - (laps[i + 1] ?? 0))}</span></li>{/each}</ol>{/if}
</div>
<style>
  .sw { display: flex; flex-direction: column; gap: 14px; align-items: flex-start; }
  .time { font: 600 56px/1 var(--font-family-mono, ui-monospace, monospace); font-variant-numeric: tabular-nums; color: var(--ink); }
  .row { display: flex; gap: 8px; } .hint { margin: 0; color: var(--muted); font-size: 12px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 8px 18px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .45; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .laps { list-style: none; margin: 0; padding: 0; width: 100%; max-width: 420px; font-variant-numeric: tabular-nums; } .laps li { display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px solid var(--border); font-size: 14px; } .d { color: var(--muted); }
</style>
