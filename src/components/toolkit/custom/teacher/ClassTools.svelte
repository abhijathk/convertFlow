<script lang="ts">
  import { getContext } from 'svelte';
  import * as T from '../../../../lib/toolkit/teacher-core';
  import * as P from '../../../../lib/toolkit/print-core';
  import { HUB, type Hub } from './ctx';
  const hub = getContext<Hub>(HUB);
  const c = $derived(hub.c), sorted = $derived(hub.sorted), grades = $derived(hub.grades);
  const { say, guard, csvDl, pdf, pctTxt, colour } = hub;
  void P; void guard; void pdf; void csvDl; void colour;
  import { onDestroy } from 'svelte';
  // groups
  let n = $state(4), mode = $state<'random' | 'balanced' | 'size'>('balanced'), groups = $state<T.Student[][]>([]);
  function make() { const g = guard(() => T.makeGroups(c, n, mode, Math.floor(Math.random() * 1e9))); if (g) groups = g; }
  const GCOL = ['#e76f51', '#2a9d8f', '#e9c46a', '#5e60ce', '#4ea8de', '#d1495b', '#8ab17d', '#c77dff', '#f4a261', '#6c757d'];
  const groupText = $derived(groups.map((g, i) => `Group ${i + 1}: ${g.map((s) => s.name).join(', ')}`).join('\n'));
  function printGroups() { const cols = Math.min(4, groups.length), [W, H] = P.pageSize('a4', true), pr: P.Prim[] = [{ t: 'text', x: 12, y: 15, s: `${c.name}: groups`, size: 8, bold: true, c: '#2563eb' }, { t: 'line', x1: 12, y1: 19, x2: W - 12, y2: 19, w: 0.5, c: '#2563eb' }], gw = (W - 24 - (cols - 1) * 6) / cols; groups.forEach((g, i) => { const x = 12 + (i % cols) * (gw + 6), y = 28 + Math.floor(i / cols) * 70; pr.push({ t: 'rect', x, y, w: gw, h: 8, fill: GCOL[i % GCOL.length] }, { t: 'text', x: x + 3, y: y + 5.8, s: `Group ${i + 1}`, size: 4.4, bold: true, c: '#fff' }); g.forEach((s, k) => pr.push({ t: 'text', x: x + 3, y: y + 15 + k * 5.6, s: s.name, size: 4.2 })); }); void pdf([{ w: W, h: H, prims: pr }], 'groups'); }
  // picker
  let used = $state<string[]>([]), current = $state(''), rolling = $state(false), hist = $state<string[]>([]), noRepeat = $state(true), tick: ReturnType<typeof setInterval> | undefined;
  function pick() { if (!c.students.length) return say('Add students first.', 'err'); if (rolling) return; rolling = true; let k = 0; clearInterval(tick); tick = setInterval(() => { current = c.students[Math.floor(Math.random() * c.students.length)].name; if (++k > 14) { clearInterval(tick); const r = T.pickStudent(c, noRepeat ? used : [], Math.floor(Math.random() * 1e9))!; used = noRepeat ? r.used : []; current = r.pick.name; hist = [r.pick.name, ...hist].slice(0, 12); rolling = false; } }, 70); }
  $effect(() => { if (hub.intent === 'pick-student') { pick(); hub.intent = ''; } });
  // timer
  let secs = $state(300), left = $state(300), running = $state(false), tm: ReturnType<typeof setInterval> | undefined, custom = $state(10), ended = $state(false);
  const clock = $derived(`${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`);
  function beep() { try { const ac = new AudioContext(); for (let i = 0; i < 3; i++) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g).connect(ac.destination); o.start(ac.currentTime + i * 0.35); o.stop(ac.currentTime + i * 0.35 + 0.2); } } catch { /* no audio */ } }
  function setTimer(s: number) { clearInterval(tm); running = false; ended = false; secs = left = Math.max(1, Math.round(s)); }
  function toggle() { if (running) { clearInterval(tm); running = false; return; } if (left <= 0) left = secs; ended = false; running = true; tm = setInterval(() => { left--; if (left <= 0) { clearInterval(tm); running = false; ended = true; beep(); } }, 1000); }
  $effect(() => { if (hub.intent === 'timer') { hub.intent = ''; } });
  onDestroy(() => { clearInterval(tm); clearInterval(tick); });
</script>
<section class="stack">
  <div class="two">
    <div class="panel"><h3>Random student</h3><div class="pickbox" class:rolling aria-live="polite">{current || 'Who’s next?'}</div><div class="row"><button class="primary" onclick={pick} disabled={rolling || !c.students.length}>Pick a student</button><label><input type="checkbox" bind:checked={noRepeat} /> Don’t repeat until everyone has had a turn</label>{#if used.length}<button onclick={() => (used = [])}>Reset ({used.length}/{c.students.length})</button>{/if}</div>{#if hist.length}<p class="hint">Recent: {hist.join(' · ')}</p>{/if}</div>
    <div class="panel"><h3>Class timer</h3><div class="clock" class:done={ended}>{clock}</div><div class="track"><div class="fill" style="width:{secs ? (left / secs) * 100 : 0}%"></div></div><div class="row">{#each [1, 2, 5, 10, 15, 20] as m}<button onclick={() => setTimer(m * 60)} class:on={secs === m * 60}>{m} min</button>{/each}<label>Custom <input class="narrow" type="number" min="1" max="180" bind:value={custom} /> min</label><button onclick={() => setTimer(custom * 60)}>Set</button></div><div class="row"><button class="primary" onclick={toggle}>{running ? 'Pause' : left <= 0 || ended ? 'Restart' : 'Start'}</button><button onclick={() => setTimer(secs)}>Reset</button>{#if ended}<b class="warnt">Time’s up!</b>{/if}</div></div>
  </div>
  <div class="panel"><h3>Groups</h3><div class="row"><label>Make <input class="narrow" type="number" min="1" max="20" bind:value={n} /></label><select bind:value={mode} aria-label="Grouping"><option value="balanced">groups, mixing grades evenly</option><option value="random">groups, at random</option><option value="size">students per group, at random</option></select><button class="primary" onclick={make} disabled={!c.students.length}>Make groups</button>{#if groups.length}<button onclick={() => void navigator.clipboard.writeText(groupText).then(() => say('Copied.'))}>Copy</button><button onclick={printGroups}>Print (PDF)</button>{/if}</div>
    {#if mode === 'balanced'}<p class="hint">Balanced groups use each student’s current overall grade, so every group gets a mix of stronger and weaker students. Students without grades yet count as lowest.</p>{/if}
    {#if groups.length}<div class="teams">{#each groups as g, i}<div class="team" style="border-top-color:{GCOL[i % GCOL.length]}"><b>Group {i + 1}</b>{#each g as s (s.id)}<span>{s.name}</span>{/each}</div>{/each}</div>{/if}</div>
</section>
<style>
  .pickbox { font-size: 30px; font-weight: 800; color: var(--accent); min-height: 56px; display: flex; align-items: center; } .pickbox.rolling { opacity: .65; }
  .clock { font-size: 56px; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: .02em; } .clock.done { color: var(--danger, #e5484d); } button.on { border-color: var(--accent); color: var(--accent); }
  .teams { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; } .team { border: 1px solid var(--border); border-top: 4px solid; border-radius: var(--r-m, 6px); padding: 10px; display: flex; flex-direction: column; gap: 2px; background: var(--bg); }
</style>
