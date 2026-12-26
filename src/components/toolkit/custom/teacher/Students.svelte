<script lang="ts">
  import { getContext } from 'svelte';
  import * as T from '../../../../lib/toolkit/teacher-core';
  import * as P from '../../../../lib/toolkit/print-core';
  import { HUB, type Hub } from './ctx';
  const hub = getContext<Hub>(HUB);
  const c = $derived(hub.c), sorted = $derived(hub.sorted), grades = $derived(hub.grades);
  const { say, guard, csvDl, pdf, pctTxt, colour } = hub;
  void P; void guard; void pdf; void csvDl; void colour;
  let q = $state(''), kind = $state<T.LogKind>('note'), text = $state(''), date = $state(T.todayISO());
  const list = $derived(sorted.filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase())));
  const s = $derived(c.students.find((x) => x.id === hub.profile) ?? null);
  $effect(() => { if (!s && sorted.length) hub.profile = sorted[0].id; });
  const g = $derived(s ? grades.get(s.id) : undefined);
  const att = $derived(s ? T.attendanceSummary(c, s.id, Object.keys(c.attendance)) : null);
  const miss = $derived(s ? T.missingWork(c, s.id) : []);
  const log = $derived(s ? T.logFor(c, s.id) : []);
  const KIND: Record<string, string> = { note: 'Note', praise: 'Praise', concern: 'Concern', contact: 'Parent contact' };
  function add() { if (!s) return; guard(() => { T.addLog(c, s.id, kind, text, date); text = ''; }); }
  function report() { if (!s) return; void guard(() => pdf(T.reportPages(c, [s.id], { paper: 'a4', school: hub.store.settings.school, teacher: hub.store.settings.teacher, comment: '', showAssignments: true, showAttendance: true, showMissing: true, color: '#2563eb', dates: Object.keys(c.attendance).sort() }), `report-${s.name.replace(/\W+/g, '-').toLowerCase()}`)); }
</script>
<section class="split">
  <aside class="side"><input placeholder="Search students" bind:value={q} aria-label="Search students" />{#each list as st (st.id)}<button class="item" class:on={hub.profile === st.id} onclick={() => (hub.profile = st.id)}>{st.name}<span>{pctTxt(grades.get(st.id)?.pct)} · {grades.get(st.id)?.letter}</span></button>{/each}{#if !sorted.length}<p class="hint">Add students in Roster first.</p>{/if}</aside>
  <div class="main">
    {#if s}
      <div class="panel"><div class="row between"><div><h3>{s.name}</h3><span class="hint">{s.sid ? `ID ${s.sid} · ` : ''}{c.name}</span></div><button onclick={report}>Progress report (PDF)</button></div>
        <div class="cards small"><div class="card"><b class={colour(g?.pct ?? null)}>{pctTxt(g?.pct)}</b><span>overall ({g?.letter})</span></div><div class="card"><b>{att?.rate === null || !att ? '–' : att.rate.toFixed(0) + '%'}</b><span>attendance</span></div><div class="card"><b>{miss.length}</b><span>missing</span></div><div class="card"><b>{log.length}</b><span>log entries</span></div></div>
        {#if g}<table class="tbl"><thead><tr><th>Category</th><th>Points</th><th>Grade</th></tr></thead><tbody>{#each g.cats as r}<tr><td>{r.cat.name}</td><td>{r.max ? `${r.earned} / ${r.max}` : '–'}</td><td class={colour(r.pct)}>{pctTxt(r.pct)}</td></tr>{/each}</tbody></table>{/if}
        {#if miss.length}<p class="warnt"><b>Missing:</b> {miss.map((a) => a.name).join(', ')}</p>{/if}</div>
      <div class="panel"><h3>Notes and behaviour log</h3><div class="row"><select bind:value={kind} aria-label="Type">{#each Object.entries(KIND) as [k, n]}<option value={k}>{n}</option>{/each}</select><input type="date" bind:value={date} /></div><textarea rows="2" placeholder="What happened, or what to remember" bind:value={text} aria-label="Log entry"></textarea><div class="row"><button class="primary" onclick={add}>Add entry</button><button onclick={() => csvDl(T.logCsv(c), 'student-log.csv')}>Export whole-class log (CSV)</button></div>
        {#each log as l (l.id)}<div class="entry {l.kind}"><div class="row between"><b>{KIND[l.kind]}</b><span class="hint">{l.date}<button class="x" aria-label="Delete entry" onclick={() => (c.log = c.log.filter((x) => x.id !== l.id))}>×</button></span></div><p>{l.text}</p></div>{/each}{#if !log.length}<p class="hint">No entries yet.</p>{/if}</div>
    {:else}<div class="empty"><h3>Student profiles</h3><p>Pick a student to see their grades, attendance, missing work and a private log of notes, praise and parent contacts.</p></div>{/if}
  </div>
</section>
<style>
  .entry { border-left: 3px solid var(--border); padding: 4px 10px; background: var(--bg); border-radius: var(--r-s, 3px); } .entry p { margin: 2px 0 0; white-space: pre-wrap; } .entry.praise { border-left-color: #2a9d5c; } .entry.concern { border-left-color: var(--danger, #e5484d); } .entry.contact { border-left-color: #4ea8de; }
</style>
