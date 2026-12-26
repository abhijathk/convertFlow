<script lang="ts">
  import { getContext } from 'svelte';
  import * as T from '../../../../lib/toolkit/teacher-core';
  import * as P from '../../../../lib/toolkit/print-core';
  import { HUB, type Hub } from './ctx';
  const hub = getContext<Hub>(HUB);
  const c = $derived(hub.c), sorted = $derived(hub.sorted), grades = $derived(hub.grades);
  const { say, guard, csvDl, pdf, pctTxt, colour } = hub;
  void P; void guard; void pdf; void csvDl; void colour;
  let rows = $state(c.seating.rows), cols = $state(c.seating.cols), picked = $state(-1), a = $state(''), b = $state(''), title = $state('Seating plan');
  $effect(() => { rows = c.seating.rows; cols = c.seating.cols; });
  const seated = $derived(new Set(c.seating.desks.filter(Boolean) as string[]));
  const unseated = $derived(sorted.filter((s) => !seated.has(s.id)));
  const nameOf = (id: string | null) => c.students.find((s) => s.id === id)?.name ?? '';
  const apart = $derived(c.apart ?? []);
  function resize() { guard(() => { T.resizeSeating(c, rows, cols); say(`Grid is now ${rows} × ${cols}.`); }); }
  function arrange() { const r = guard(() => T.arrangeSeating(c, Math.floor(Math.random() * 1e9), apart)); if (r) say(r.unseated.length ? `${r.unseated.length} student${r.unseated.length > 1 ? 's' : ''} did not fit: add desks.` : apart.length ? 'Seated, with your keep-apart pairs separated.' : 'Seated at random.', r.unseated.length ? 'err' : 'ok'); }
  function tap(i: number) { if (picked < 0) { picked = i; return; } if (picked === i) { picked = -1; return; } T.swapDesks(c, picked, i); picked = -1; }
  function place(id: string) { if (picked < 0) return say('Click a desk first, then the student to put there.', 'err'); const was = c.seating.desks.indexOf(id); c.seating.desks[picked] = id; if (was >= 0 && was !== picked) c.seating.desks[was] = null; picked = -1; }
  function clearAll() { c.seating.desks = c.seating.desks.map(() => null); }
  function addPair() { if (!a || !b || a === b) return say('Choose two different students.', 'err'); (c.apart ??= []).push([a, b]); a = b = ''; }
</script>
<section class="stack">
  <div class="panel"><div class="row"><label>Rows <input class="narrow" type="number" min="1" max="20" bind:value={rows} /></label><label>Columns <input class="narrow" type="number" min="1" max="20" bind:value={cols} /></label><button onclick={resize}>Apply</button><span class="sp"></span><button class="primary" onclick={arrange} disabled={!c.students.length}>Arrange randomly</button><button onclick={clearAll}>Clear desks</button><button onclick={() => guard(() => pdf(T.seatingPages(c, 'a4', title), 'seating-plan'))} disabled={!c.students.length}>Print (PDF)</button></div>
    <p class="hint">Click a desk, then another desk to swap two students, or click a student below to seat them at the chosen desk.</p></div>
  {#if !c.students.length}<p class="hint">Add students in Roster first.</p>{:else}
  <div class="front">Front of the room</div>
  <div class="seatgrid" style="grid-template-columns:repeat({c.seating.cols}, minmax(0, 1fr))">{#each c.seating.desks.length === c.seating.rows * c.seating.cols ? c.seating.desks : Array(c.seating.rows * c.seating.cols).fill(null) as d, i (i)}<button class="desk" class:empty={!d} class:picked={picked === i} onclick={() => tap(i)} aria-label={`Desk ${i + 1}: ${nameOf(d) || 'empty'}`}>{nameOf(d) || '·'}</button>{/each}</div>
  {#if unseated.length}<div class="panel"><h3>Not seated ({unseated.length})</h3><div class="chips">{#each unseated as s (s.id)}<button class="chip" onclick={() => place(s.id)}>{s.name}</button>{/each}</div></div>{/if}
  <div class="panel"><h3>Keep apart</h3><div class="row"><select bind:value={a} aria-label="First student"><option value="">Student…</option>{#each sorted as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</select><span>and</span><select bind:value={b} aria-label="Second student"><option value="">Student…</option>{#each sorted as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</select><button onclick={addPair}>Add</button></div>
    {#if apart.length}<div class="chips">{#each apart as p, i}<span class="chip">{nameOf(p[0])} ≠ {nameOf(p[1])} <button class="x" aria-label="Remove pair" onclick={() => c.apart?.splice(i, 1)}>×</button></span>{/each}</div>{:else}<p class="hint">“Arrange randomly” will avoid putting these students in neighbouring desks.</p>{/if}</div>{/if}
</section>
<style>
  .seatgrid { display: grid; gap: 8px; } .desk { min-height: 54px; font-size: 12px; overflow: hidden; background: var(--surface); } .desk.empty { color: var(--muted); border-style: dashed; } .desk.picked { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .front { text-align: center; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 6px; color: var(--muted); }
</style>
