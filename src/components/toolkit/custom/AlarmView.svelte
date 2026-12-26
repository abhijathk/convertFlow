<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import * as A from '../../../lib/toolkit/alarm-core';
  // Alarm clock: several alarms with repeat days, snooze and sounds. Alarms are checked while this page is open.
  const KEY = 'cf-alarms-v1';
  let alarms = $state<A.Alarm[]>([]), now = $state(new Date()), ready = $state(false), h24 = $state(false), ringing = $state<A.Alarm | null>(null), snoozes = $state<Record<string, number>>({}), sound = $state(false), perm = $state(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission), err = $state('');
  let ac: AudioContext | undefined, tick: ReturnType<typeof setInterval> | undefined, ringIv: ReturnType<typeof setInterval> | undefined, title = '';
  const uid = () => Math.random().toString(36).slice(2, 9);
  onMount(() => { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); alarms = Array.isArray(s.alarms) ? s.alarms : []; h24 = !!s.h24; } catch { /* start empty */ } ready = true; title = document.title; tick = setInterval(step, 1000); });
  onDestroy(() => { clearInterval(tick); stopRing(); if (title) document.title = title; });
  $effect(() => { if (!ready) return; const j = JSON.stringify({ alarms, h24 }); try { localStorage.setItem(KEY, j); } catch { /* storage unavailable */ } });
  function arm() { if (!ac) { try { ac = new AudioContext(); } catch { return; } } void ac.resume(); sound = true; }
  function tone(kind: A.Alarm['sound']) {
    if (!ac) return; const t0 = ac.currentTime, seq = kind === 'chime' ? [[523, 0], [659, 0.18], [784, 0.36], [1047, 0.54]] : kind === 'siren' ? [[700, 0], [900, 0.25], [700, 0.5], [900, 0.75]] : [[880, 0], [880, 0.3], [880, 0.6]];
    for (const [f, d] of seq) { const o = ac.createOscillator(), g = ac.createGain(); o.type = kind === 'chime' ? 'sine' : 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.18, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.22); o.connect(g).connect(ac.destination); o.start(t0 + d); o.stop(t0 + d + 0.25); }
  }
  function ring(a: A.Alarm) {
    ringing = a; tone(a.sound); clearInterval(ringIv); ringIv = setInterval(() => { tone(a.sound); document.title = document.title.startsWith('⏰') ? title : `⏰ ${a.label || a.time}`; }, 2000);
    if (perm === 'granted') { try { new Notification(a.label || 'Alarm', { body: A.fmt12(a.time) }); } catch { /* ignore */ } }
  }
  function stopRing() { clearInterval(ringIv); if (title) document.title = title; }
  function step() {
    now = new Date();
    for (const a of alarms) { if (A.shouldRing(a, now)) { a.firedKey = A.minuteKey(now); if (!a.days.length) a.on = false; if (!ringing) ring(a); } }
    for (const [id, at] of Object.entries(snoozes)) if (now.getTime() >= at) { delete snoozes[id]; const a = alarms.find((x) => x.id === id); if (a && !ringing) ring(a); }
  }
  function dismiss() { stopRing(); ringing = null; }
  function snooze() { if (!ringing) return; try { snoozes[ringing.id] = A.snoozeUntil(now, ringing.snoozeMin).getTime(); } catch (e) { err = (e as Error).message; } dismiss(); }
  function add() { alarms.push(A.newAlarm(uid(), nt)); }
  let nt = $state('07:00');
  function addAlarm() { err = ''; try { A.parseTime(nt); } catch (e) { err = (e as Error).message; return; } alarms.push({ ...A.newAlarm(uid(), nt) }); arm(); }
  function toggleDay(a: A.Alarm, d: number) { a.days = a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d]; }
  async function ask() { if (typeof Notification !== 'undefined') perm = await Notification.requestPermission(); }
  const clock = $derived(h24 ? now.toLocaleTimeString('en-GB') : now.toLocaleTimeString('en-US'));
  const nextAll = $derived(alarms.map((a) => ({ a, t: A.nextRing(a, now) })).filter((x) => x.t).sort((p, q) => p.t!.getTime() - q.t!.getTime())[0]);
  void add;
</script>
<div class="al" onpointerdown={arm} role="presentation">
  <div class="top"><div class="big" aria-live="off">{clock}</div><div class="sub">{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
    <div class="next">{#if nextAll}Next alarm: <b>{nextAll.a.label || A.fmt12(nextAll.a.time)}</b> {A.untilText(nextAll.t, now)}{:else}No alarm is on.{/if}</div>
    <div class="row"><label><input type="checkbox" bind:checked={h24} /> 24-hour clock</label><span class="hint">{sound ? 'Sound is ready.' : 'Click anywhere on this page once so the browser allows sound.'}</span>{#if perm === 'default'}<button onclick={ask}>Allow notifications</button>{:else if perm === 'granted'}<span class="hint">Notifications on</span>{/if}</div></div>
  {#if ringing}<div class="ringing" role="alert"><b>⏰ {ringing.label || A.fmt12(ringing.time)}</b><span>{A.fmt12(ringing.time)}</span><button class="primary" onclick={dismiss}>Dismiss</button><button onclick={snooze}>Snooze {ringing.snoozeMin} min</button></div>{/if}
  <div class="row add"><input type="time" bind:value={nt} aria-label="New alarm time" /><button class="primary" onclick={addAlarm}>Add alarm</button>{#if err}<span class="bad">{err}</span>{/if}</div>
  {#each alarms as a (a.id)}
    <div class="card" class:off={!a.on}>
      <div class="row between"><div class="row"><input type="time" bind:value={a.time} aria-label="Alarm time" /><span class="t">{h24 ? a.time : A.fmt12(a.time)}</span><span class="hint">{A.daysText(a.days)} · {a.on ? A.untilText(A.nextRing(a, now), now) : 'off'}</span></div>
        <div class="row"><label class="sw"><input type="checkbox" bind:checked={a.on} /> On</label><button class="x" aria-label="Delete alarm" onclick={() => (alarms = alarms.filter((x) => x.id !== a.id))}>×</button></div></div>
      <div class="row"><input class="lab" placeholder="Label (optional)" bind:value={a.label} aria-label="Label" />
        <span class="days">{#each A.DAY_NAMES as n, d}<button class="chip" class:on={a.days.includes(d)} onclick={() => toggleDay(a, d)} aria-pressed={a.days.includes(d)}>{n[0]}<span class="vh">{n}</span></button>{/each}</span>
        <label>Sound <select bind:value={a.sound}><option value="beep">Beep</option><option value="chime">Chime</option><option value="siren">Siren</option></select></label>
        <label>Snooze <input class="n" type="number" min="1" max="60" bind:value={a.snoozeMin} /> min</label><button onclick={() => { arm(); tone(a.sound); }}>Test</button></div>
    </div>
  {/each}
  {#if !alarms.length}<p class="hint">No alarms yet. Pick a time above and press Add alarm. Choose repeat days, or leave them empty to ring once.</p>{/if}
  <p class="hint">Alarms only ring while this page is open in your browser. They are saved on this device.</p>
</div>
<style>
  .al { display: flex; flex-direction: column; gap: 12px; color: var(--ink); font-size: 13px; } .top { border: 1px solid var(--border); background: var(--surface); border-radius: var(--r-m, 8px); padding: 16px; display: flex; flex-direction: column; gap: 6px; align-items: center; } .big { font-size: 54px; font-weight: 800; font-variant-numeric: tabular-nums; } .sub, .hint { color: var(--muted); font-size: 12px; } .next { font-size: 14px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; } .between { justify-content: space-between; } .add { align-items: center; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } button:hover { border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } .x { color: var(--muted); padding: 2px 9px; }
  input, select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 8px; } input[type=checkbox] { padding: 0; } .n { width: 64px; } .lab { min-width: 180px; flex: 1; }
  .card { border: 1px solid var(--border); background: var(--surface); border-radius: var(--r-m, 8px); padding: 12px; display: flex; flex-direction: column; gap: 10px; } .card.off { opacity: .6; } .t { font-size: 20px; font-weight: 700; }
  .days { display: inline-flex; gap: 4px; } .chip { width: 30px; height: 30px; border-radius: 50%; padding: 0; font-size: 12px; } .chip.on { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); } .vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .ringing { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: center; padding: 14px; border: 2px solid var(--accent); border-radius: var(--r-m, 8px); background: color-mix(in srgb, var(--accent) 16%, var(--surface)); font-size: 18px; animation: pulse 1s infinite alternate; } @keyframes pulse { to { background: color-mix(in srgb, var(--accent) 30%, var(--surface)); } } .bad { color: var(--danger, #e5484d); }
  @media (prefers-reduced-motion: reduce) { .ringing { animation: none; } }
</style>
