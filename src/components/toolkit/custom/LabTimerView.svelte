<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { getPref } from '../../../lib/app-prefs';
  import { nativeTimers, scheduleTimer, cancelTimer } from '../../../lib/android-native';
  let { def }: { def: unknown } = $props();
  void def;
  interface T { id: number; name: string; total: number; left: number; running: boolean; end: number; done: boolean }
  const PRESETS: [string, number][] = [['Centrifuge', 300], ['Incubate (37 °C)', 1800], ['Water bath', 600], ['PCR denature', 30], ['Stain', 900], ['Wash', 300], ['Boil', 120], ['Cool', 600], ['Precipitate', 1200], ['Titrate pause', 60]];
  let timers = $state<T[]>([]), name = $state('Timer'), mins = $state(5), secs = $state(0), nextId = 1, raf = 0, sound = $state(getPref('timerSound', true)), audio: AudioContext | undefined;
  const KEY = 'dataprep:labtimers';
  const fmt = (s: number) => { const t = Math.max(0, Math.ceil(s)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60); return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(t % 60).padStart(2, '0')}`; };
  // Running timers are kept with their end time (epoch ms), so leaving the screen or the app doesn't stop them
  function save() { try { localStorage.setItem(KEY, JSON.stringify(timers)); } catch { /* storage unavailable */ } }
  // On Android the phone rings each timer itself (a scheduled notification), so it rings on time in the background too
  const ring = (t: T) => scheduleTimer(t.id, t.end, t.name, sound);
  const unring = (t: T) => cancelTimer(t.id);
  onMount(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? '[]') as T[], now = Date.now();
      // a timer that ended while the screen was closed shows as finished (the phone already rang it); the rest carry on
      timers = s.map(t => (t.running && t.end > 1e12 ? (t.end > now ? { ...t, left: (t.end - now) / 1000 } : { ...t, left: 0, running: false, done: true }) : { ...t, running: false }));
      nextId = Math.max(0, ...s.map(t => t.id)) + 1; save(); kick();
    } catch { /* ignore */ }
  });
  function beep() { if (!sound) return; try { audio ??= new AudioContext(); for (let i = 0; i < 3; i++) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; o.connect(g); g.connect(audio.destination); const t = audio.currentTime + i * 0.35; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.start(t); o.stop(t + 0.3); } } catch { /* audio blocked */ } }
  function loop() { const now = Date.now(); let any = false; for (const t of timers) if (t.running) { t.left = (t.end - now) / 1000; if (t.left <= 0) { t.left = 0; t.running = false; t.done = true; beep(); save(); try { if (!nativeTimers() && Notification.permission === 'granted') new Notification(`${t.name} finished`); } catch { /* notifications unavailable */ } } else any = true; } if (any) raf = requestAnimationFrame(loop); else raf = 0; }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  function add(n = name, total = mins * 60 + secs, go = false) { if (total <= 0) return; timers.push({ id: nextId++, name: n || 'Timer', total, left: total, running: false, end: 0, done: false }); if (go) start(timers[timers.length - 1]); save(); }
  function start(t: T) { audio ??= (() => { try { return new AudioContext(); } catch { return undefined; } })(); try { if (!nativeTimers() && typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission(); } catch { /* ignore */ } t.done = false; if (t.left <= 0) t.left = t.total; t.end = Date.now() + t.left * 1000; t.running = true; ring(t); save(); kick(); }
  const pause = (t: T) => { t.running = false; unring(t); save(); };
  const reset = (t: T) => { t.running = false; t.left = t.total; t.done = false; unring(t); save(); };
  const remove = (t: T) => { unring(t); timers = timers.filter(x => x !== t); save(); };
  const addTime = (t: T, s: number) => { t.total += s; t.left += s; if (t.running) { t.end += s * 1000; ring(t); } t.done = false; save(); };
  onDestroy(() => cancelAnimationFrame(raf));
</script>
<div class="lt">
  <div class="new">
    <label>Name<input bind:value={name} /></label>
    <label>Min<input type="number" min="0" max="999" bind:value={mins} /></label>
    <label>Sec<input type="number" min="0" max="59" bind:value={secs} /></label>
    <button class="primary" onclick={() => add()}>Add timer</button><button onclick={() => add(name, mins * 60 + secs, true)}>Add &amp; start</button>
    <label class="chk"><input type="checkbox" bind:checked={sound} /> Sound</label>
  </div>
  <div class="pre">{#each PRESETS as [n, s]}<button class="chip" onclick={() => add(n, s, true)}>{n} · {fmt(s)}</button>{/each}</div>
  {#if !timers.length}<p class="dim">No timers yet. Add one above or tap a preset. Several can run at once, even in the background; the page plays a tone and sends a notification when each finishes.</p>{/if}
  <div class="list">
    {#each timers as t (t.id)}
      <div class="t" class:done={t.done} class:run={t.running}>
        <div class="bar"><i style="width:{t.total ? (100 * (t.total - t.left)) / t.total : 0}%"></i></div>
        <div class="row"><b>{t.name}</b><span class="time" role="timer">{t.done ? 'Done!' : fmt(t.left)}</span></div>
        <div class="row"><span class="btns"><button class="primary" onclick={() => (t.running ? pause(t) : start(t))}>{t.running ? 'Pause' : t.left < t.total && !t.done ? 'Resume' : 'Start'}</button><button onclick={() => reset(t)}>Reset</button><button onclick={() => addTime(t, 60)}>+1 min</button><button onclick={() => addTime(t, 10)}>+10 s</button></span><button class="x" onclick={() => remove(t)} aria-label="Remove {t.name}">✕</button></div>
      </div>
    {/each}
  </div>
</div>
<style>
  .lt { display: flex; flex-direction: column; gap: 12px; min-width: 0; } .new { display: flex; gap: 8px; flex-wrap: wrap; align-items: flex-end; }
  label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); } .chk { flex-direction: row; align-items: center; gap: 5px; }
  input:not([type='checkbox']) { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; width: 90px; } label:first-child input { width: 160px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .pre { display: flex; gap: 6px; flex-wrap: wrap; } .chip { font-size: 12px; padding: 4px 10px; border-radius: 999px; } .dim { color: var(--muted); font-size: 13px; margin: 0; }
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; }
  .t { border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; } .t.run { border-color: var(--accent); } .t.done { border-color: var(--err); animation: pulse 1s infinite alternate; }
  .bar { height: 4px; background: var(--border); border-radius: 2px; overflow: hidden; } .bar i { display: block; height: 100%; background: var(--accent); }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; } .time { font: 600 30px/1 var(--font-family-mono, ui-monospace, monospace); font-variant-numeric: tabular-nums; } .btns { display: flex; gap: 5px; flex-wrap: wrap; } .btns button { padding: 4px 9px; font-size: 12px; } .x { border: 0; color: var(--muted); }
  @keyframes pulse { to { background: color-mix(in srgb, var(--err) 12%, var(--surface)); } } @media (prefers-reduced-motion: reduce) { .t.done { animation: none; } }
</style>
