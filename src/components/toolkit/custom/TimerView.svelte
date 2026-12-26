<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { ToolDef } from '../../../lib/toolkit/types';
  let { def }: { def: ToolDef } = $props();
  let countdown = $state(false);
  let h = $state(0), m = $state(5), s = $state(0), target = $state(''), label = $state(''), sound = $state(true);
  let remaining = $state(0), running = $state(false), done = $state(false), total = 0, endAt = 0, iv: ReturnType<typeof setInterval> | undefined;
  const fmt = (ms: number) => { const t = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(t / 86400), hh = Math.floor((t % 86400) / 3600), mm = Math.floor((t % 3600) / 60), ss = t % 60; return `${d ? d + 'd ' : ''}${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`; };
  function beep() { if (!sound) return; try { const ctx = new AudioContext(); [0, 0.25, 0.5].forEach(t => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.2, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.22); }); } catch { /* audio unavailable */ } }
  function stop() { clearInterval(iv); running = false; }
  function tick() { remaining = endAt - Date.now(); if (remaining <= 0) { remaining = 0; stop(); done = true; beep(); document.title = '⏰ Time’s up'; } }
  function start() {
    done = false;
    if (countdown) { const t = new Date(target).getTime(); if (!target || isNaN(t)) { remaining = 0; return; } total = t - Date.now(); endAt = t; if (total <= 0) { remaining = 0; done = true; return; } }
    else { total = ((h * 60 + m) * 60 + s) * 1000; if (total <= 0) return; endAt = Date.now() + total; }
    running = true; tick(); iv = setInterval(tick, 250);
  }
  function pause() { stop(); total = remaining; }
  function resume() { endAt = Date.now() + remaining; running = true; iv = setInterval(tick, 250); }
  function reset() { stop(); done = false; remaining = 0; total = 0; }
  onDestroy(() => clearInterval(iv));
  const pct = $derived(total ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0);
</script>
<div class="t">
  {#if !running && !remaining}
    <div class="seg" role="group" aria-label="Timer type"><button class:on={!countdown} onclick={() => (countdown = false)}>Timer</button><button class:on={countdown} onclick={() => (countdown = true)}>Count down to a date</button></div>
    {#if countdown}
      <label>Count down to<input type="datetime-local" bind:value={target} /></label>
    {:else}
      <div class="hms"><label>Hours<input type="number" min="0" max="99" bind:value={h} /></label><label>Minutes<input type="number" min="0" max="59" bind:value={m} /></label><label>Seconds<input type="number" min="0" max="59" bind:value={s} /></label></div>
      <div class="pre">{#each [[1, 'min'], [5, 'min'], [10, 'min'], [25, 'min'], [60, 'min']] as [v]}<button onclick={() => { h = Math.floor(+v / 60); m = +v % 60; s = 0; }}>{v} min</button>{/each}</div>
    {/if}
    <label>Label (optional)<input type="text" bind:value={label} placeholder="e.g. Tea, Launch" /></label>
    <label class="chk"><input type="checkbox" bind:checked={sound} /> Play a sound at the end</label>
    <div><button class="primary" onclick={start}>Start</button></div>
  {:else}
    {#if label}<div class="lbl">{label}</div>{/if}
    <div class="big" role="timer" aria-live="off">{fmt(remaining)}</div>
    <div class="bar" aria-hidden="true"><div style="width:{pct}%"></div></div>
    <div class="row">{#if running}<button onclick={pause}>Pause</button>{:else if remaining}<button class="primary" onclick={resume}>Resume</button>{/if}<button onclick={reset}>{done ? 'Done' : 'Cancel'}</button></div>
  {/if}
  {#if done}<div class="done" role="alert">⏰ {label || 'Time’s up'}</div>{/if}
</div>
<style>
  .seg { display: flex; gap: 4px; } .seg button.on { background: color-mix(in srgb, var(--accent) 18%, transparent); border-color: var(--accent); }
  .t { display: flex; flex-direction: column; gap: 14px; align-items: flex-start; } label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
  .hms { display: flex; gap: 12px; } input[type=number] { width: 84px; } input { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 8px 10px; }
  .chk { flex-direction: row; align-items: center; gap: 6px; color: var(--ink-dim); font-size: 13px; } .chk input { padding: 0; }
  .pre { display: flex; gap: 6px; flex-wrap: wrap; } .row { display: flex; gap: 8px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 7px 16px; cursor: pointer; } button:hover { border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .big { font: 600 64px/1 var(--font-family-mono, ui-monospace, monospace); font-variant-numeric: tabular-nums; color: var(--ink); } .lbl { color: var(--ink-dim); font-size: 16px; }
  .bar { width: 100%; max-width: 420px; height: 6px; background: var(--border); border-radius: var(--r-s, 3px); overflow: hidden; } .bar div { height: 100%; background: var(--accent); transition: width .25s linear; }
  .done { padding: 10px 14px; border: 1px solid var(--accent); border-radius: var(--r-s, 4px); color: var(--ink); font-weight: 600; }
</style>
