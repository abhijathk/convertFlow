<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  let focus = $state(25), short = $state(5), long = $state(15), every = $state(4), sound = $state(true);
  let phase = $state<'focus' | 'short' | 'long'>('focus'), round = $state(1), remaining = $state(25 * 60000), running = $state(false), doneFocus = $state(0), endAt = 0, iv: ReturnType<typeof setInterval> | undefined;
  const dur = (p: typeof phase) => (p === 'focus' ? focus : p === 'short' ? short : long) * 60000;
  const label = { focus: 'Focus', short: 'Short break', long: 'Long break' };
  const fmt = (ms: number) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  function beep() { if (!sound) return; try { const ctx = new AudioContext(), o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = phase === 'focus' ? 660 : 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.25, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6); o.start(); o.stop(ctx.currentTime + 0.6); } catch { /* ignore */ } }
  function next() { beep(); if (phase === 'focus') { doneFocus++; phase = round % every === 0 ? 'long' : 'short'; } else { if (phase === 'long') round = 1; else round++; phase = 'focus'; } remaining = dur(phase); endAt = Date.now() + remaining; }
  function tick() { remaining = endAt - Date.now(); if (remaining <= 0) next(); }
  function toggle() { if (running) { clearInterval(iv); running = false; } else { endAt = Date.now() + remaining; running = true; iv = setInterval(tick, 250); } }
  function reset() { clearInterval(iv); running = false; phase = 'focus'; round = 1; doneFocus = 0; remaining = dur('focus'); }
  function skip() { const was = running; clearInterval(iv); next(); if (was) iv = setInterval(tick, 250); else running = false; }
  // Changing a length or the phase resets the clock — but pausing must not.
  $effect(() => { const d = dur(phase); untrack(() => { if (!running) remaining = d; }); });
  $effect(() => { document.title = running ? `${fmt(remaining)} · ${label[phase]}` : document.title.replace(/^\d\d:\d\d · .*/, 'convertFlow'); });
  onDestroy(() => { clearInterval(iv); });
</script>
<div class="p">
  <div class="ph" data-phase={phase}>{label[phase]} · round {round}/{every}</div>
  <div class="big" role="timer" aria-live="off">{fmt(remaining)}</div>
  <div class="row"><button class="primary" onclick={toggle}>{running ? 'Pause' : 'Start'}</button><button onclick={skip}>Skip</button><button onclick={reset}>Reset</button></div>
  <p class="stat">Focus sessions finished: <strong>{doneFocus}</strong> ({doneFocus * focus} min)</p>
  <details><summary>Settings</summary><div class="set">
    <label>Focus (min)<input type="number" min="1" max="120" bind:value={focus} /></label><label>Short break<input type="number" min="1" max="60" bind:value={short} /></label><label>Long break<input type="number" min="1" max="90" bind:value={long} /></label><label>Long break every<input type="number" min="2" max="12" bind:value={every} /></label>
    <label class="chk"><input type="checkbox" bind:checked={sound} /> Sound</label></div></details>
</div>
<style>
  .p { display: flex; flex-direction: column; gap: 14px; align-items: flex-start; } .ph { font-size: 13px; color: var(--muted); text-transform: uppercase; letter-spacing: .07em; } .ph[data-phase='focus'] { color: var(--accent); }
  .big { font: 600 72px/1 var(--font-family-mono, ui-monospace, monospace); font-variant-numeric: tabular-nums; color: var(--ink); } .row { display: flex; gap: 8px; } .stat { margin: 0; color: var(--ink-dim); font-size: 13px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 8px 18px; cursor: pointer; } button:hover { border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  summary { cursor: pointer; color: var(--ink-dim); font-size: 13px; } .set { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 10px; } label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); } input[type=number] { width: 90px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 6px 8px; } .chk { flex-direction: row; align-items: center; gap: 6px; }
</style>
