<script lang="ts">
  import { onDestroy } from 'svelte';
  let bpm = $state(100), beats = $state(4), accent = $state(true), running = $state(false), beat = $state(0);
  let ctx: AudioContext | undefined, next = 0, idx = 0, timer: ReturnType<typeof setInterval> | undefined, taps: number[] = [];
  function click(time: number, strong: boolean) { const o = ctx!.createOscillator(), g = ctx!.createGain(); o.frequency.value = strong && accent ? 1500 : 1000; o.connect(g); g.connect(ctx!.destination); g.gain.setValueAtTime(0.0001, time); g.gain.exponentialRampToValueAtTime(0.5, time + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, time + 0.06); o.start(time); o.stop(time + 0.07); }
  function schedule() { while (next < ctx!.currentTime + 0.12) { const i = idx % beats; click(next, i === 0); const when = next, shown = i; setTimeout(() => { if (running) beat = shown + 1; }, Math.max(0, (when - ctx!.currentTime) * 1000)); next += 60 / bpm; idx++; } }
  function toggle() { if (running) { clearInterval(timer); running = false; beat = 0; return; } ctx ??= new AudioContext(); void ctx.resume(); idx = 0; next = ctx.currentTime + 0.05; running = true; schedule(); timer = setInterval(schedule, 25); }
  function tap() { const t = performance.now(); taps = taps.filter(x => t - x < 2500); taps.push(t); if (taps.length > 1) { const avg = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); bpm = Math.max(30, Math.min(300, Math.round(60000 / avg))); } }
  function key(e: KeyboardEvent) { if ((e.target as HTMLElement).closest('input,select,textarea')) return; if (e.code === 'Space') { e.preventDefault(); toggle(); } }
  const tempo = $derived(bpm < 60 ? 'Largo' : bpm < 76 ? 'Adagio' : bpm < 108 ? 'Andante' : bpm < 120 ? 'Moderato' : bpm < 168 ? 'Allegro' : 'Presto');
  onDestroy(() => { clearInterval(timer); void ctx?.close(); });
</script>
<svelte:window onkeydown={key} />
<div class="m">
  <div class="bpm"><span>{bpm}</span><small>BPM · {tempo}</small></div>
  <input type="range" min="30" max="300" bind:value={bpm} aria-label="Beats per minute" />
  <div class="dots" aria-hidden="true">{#each Array(beats) as _, i}<i class:on={running && beat === i + 1} class:first={i === 0}></i>{/each}</div>
  <div class="row"><button class="primary" onclick={toggle}>{running ? 'Stop' : 'Start'}</button><button onclick={tap}>Tap tempo</button></div>
  <div class="row"><label>Beats per bar<select bind:value={beats}>{#each [2, 3, 4, 5, 6, 7, 8, 9, 12] as b}<option value={b}>{b}</option>{/each}</select></label><label class="chk"><input type="checkbox" bind:checked={accent} /> Accent beat 1</label></div>
</div>
<style>
  .m { display: flex; flex-direction: column; gap: 16px; align-items: flex-start; max-width: 460px; } .bpm span { font: 600 72px/1 var(--font-family-mono, ui-monospace, monospace); color: var(--ink); } .bpm small { display: block; color: var(--muted); font-size: 13px; }
  input[type=range] { width: 100%; accent-color: var(--accent); } .dots { display: flex; gap: 10px; } .dots i { width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--border); } .dots i.first { border-color: var(--accent); } .dots i.on { background: var(--accent); border-color: var(--accent); }
  .row { display: flex; gap: 10px; align-items: end; flex-wrap: wrap; } button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 8px 18px; cursor: pointer; } button:hover { border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); } .chk { flex-direction: row; align-items: center; gap: 6px; color: var(--ink-dim); font-size: 13px; padding-bottom: 8px; } select { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 6px 8px; }
</style>
