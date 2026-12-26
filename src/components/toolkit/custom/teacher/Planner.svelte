<script lang="ts">
  import { getContext } from 'svelte';
  import * as T from '../../../../lib/toolkit/teacher-core';
  import * as P from '../../../../lib/toolkit/print-core';
  import { HUB, type Hub } from './ctx';
  const hub = getContext<Hub>(HUB);
  const c = $derived(hub.c), sorted = $derived(hub.sorted), grades = $derived(hub.grades);
  const { say, guard, csvDl, pdf, pctTxt, colour } = hub;
  void P; void guard; void pdf; void csvDl; void colour;
  let anchor = $state(T.todayISO()), draft = $state<Record<string, { title: string; text: string }>>({}), taskText = $state(''), taskDue = $state('');
  const week = $derived(T.weekOf(anchor));
  const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const tasks = $derived(T.sortedTasks(c));
  function add(d: string) { const x = draft[d] ?? { title: '', text: '' }; guard(() => { T.addPlan(c, d, x.title, x.text); draft[d] = { title: '', text: '' }; }); }
  function addTask() { if (!taskText.trim()) return say('Write the task first.', 'err'); c.tasks.push({ id: T.uid(), text: taskText.trim(), due: taskDue, done: false }); taskText = ''; taskDue = ''; }
  function printWeek() { const spec = { title: `${c.name}: week of ${week[0]}`, head: ['Day', 'Lessons and notes'], rows: week.slice(0, 5).map((d, i) => [`${DN[i]} ${d.slice(5)}`, T.plansFor(c, d).map((p) => p.title + (p.text ? ` (${p.text.replace(/\n/g, ' ')})` : '')).join('; ')]), widths: [1, 6], rowH: 30, firstColFill: true }; void pdf(F.tablePages(spec, { paper: 'a4', landscape: true, color: '#2563eb' }), `week-${week[0]}`); }
  import * as F from '../../../../lib/toolkit/print-forms';
</script>
<section class="stack">
  <div class="row"><button onclick={() => (anchor = T.shiftDate(anchor, -7))}>← Previous</button><button onclick={() => (anchor = T.todayISO())}>This week</button><button onclick={() => (anchor = T.shiftDate(anchor, 7))}>Next →</button><b>Week of {week[0]}</b><span class="sp"></span><button onclick={printWeek}>Print week (PDF)</button></div>
  <div class="week">{#each week as d, i}<div class="day" class:today={d === T.todayISO()} class:weekend={i > 4}><div class="dh2"><b>{DN[i]}</b><span>{d.slice(5)}</span></div>
    {#each T.plansFor(c, d) as p (p.id)}<div class="plan" class:done={p.done}><label class="row"><input type="checkbox" bind:checked={p.done} /><b>{p.title}</b><button class="x" aria-label="Delete lesson" onclick={() => (c.plans = c.plans.filter((x) => x.id !== p.id))}>×</button></label>{#if p.text}<p class="hint">{p.text}</p>{/if}</div>{/each}
    <input placeholder="Add lesson…" value={draft[d]?.title ?? ''} oninput={(e) => (draft[d] = { title: e.currentTarget.value, text: draft[d]?.text ?? '' })} onkeydown={(e) => e.key === 'Enter' && add(d)} aria-label={`Lesson on ${d}`} /></div>{/each}</div>
  <div class="panel"><h3>My to-do list</h3><div class="row"><input class="wide" placeholder="e.g. Mark Year 8 tests" bind:value={taskText} onkeydown={(e) => e.key === 'Enter' && addTask()} aria-label="Task" /><label>due <input type="date" bind:value={taskDue} /></label><button class="primary" onclick={addTask}>Add</button></div>
    {#if tasks.length}<ul class="list">{#each tasks as t (t.id)}<li class:overdue={t.overdue}><label class="row"><input type="checkbox" checked={t.done} onchange={() => (c.tasks.find((x) => x.id === t.id)!.done = !t.done)} /><span class:strike={t.done}>{t.text}</span></label><span>{#if t.overdue}<b class="warnt">overdue</b> {:else if t.soon}<b class="g2">soon</b> {/if}{t.due}<button class="x" aria-label="Delete task" onclick={() => (c.tasks = c.tasks.filter((x) => x.id !== t.id))}>×</button></span></li>{/each}</ul>{:else}<p class="hint">Nothing to do. Enjoy it.</p>{/if}</div>
</section>
<style>
  .week { display: grid; grid-template-columns: repeat(7, minmax(120px, 1fr)); gap: 8px; overflow-x: auto; } .day { border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); padding: 8px; display: flex; flex-direction: column; gap: 6px; min-height: 140px; } .day.today { border-color: var(--accent); } .day.weekend { opacity: .75; } .dh2 { display: flex; justify-content: space-between; color: var(--muted); font-size: 12px; }
  .plan { border-left: 3px solid var(--accent); padding: 2px 6px; background: var(--bg); border-radius: var(--r-s, 3px); } .plan.done b { text-decoration: line-through; color: var(--muted); } .strike { text-decoration: line-through; color: var(--muted); } .overdue span:first-child { color: var(--danger, #e5484d); }
</style>
