<script lang="ts">
  import { getContext } from 'svelte';
  import * as T from '../../../../lib/toolkit/teacher-core';
  import * as TC from '../../../../lib/toolkit/print-teach';
  import * as F from '../../../../lib/toolkit/print-forms';
  import * as P from '../../../../lib/toolkit/print-core';
  import { HUB, type Hub } from './ctx';
  const hub = getContext<Hub>(HUB);
  const c = $derived(hub.c), sorted = $derived(hub.sorted), grades = $derived(hub.grades);
  const { say, guard, csvDl, pdf, dl, pctTxt, colour } = hub;
  void T; void TC; void F; void P; void dl; void guard; void pdf; void csvDl;
  let paste = $state(''), lastFirst = $state(false);
  function addPasted() { const list = T.parseRoster(paste, lastFirst); if (!list.length) return say('Type or paste at least one name.', 'err'); const n = T.addStudents(c, list); paste = ''; say(`${n} student${n === 1 ? '' : 's'} added${list.length - n ? `, ${list.length - n} already in the class` : ''}.`); }
  async function importCsv(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; const t = (await f.text()).replace(/^﻿/, '').split('\n').filter((l, i) => !(i === 0 && /^(name|student|first)/i.test(l))).join('\n'); paste = t; (e.target as HTMLInputElement).value = ''; say('File loaded below. Check it, then press Add.'); }

  $effect(() => { if (hub.intent === 'add-students') { document.querySelector<HTMLTextAreaElement>('[aria-label="Students to add"]')?.focus(); hub.intent = ''; } });
</script>
<section class="stack">
      <div class="panel">
        <h3>Add students</h3>
        <textarea rows="5" placeholder={'One student per line.\nAnn Lee\nBen Carter, 102\nDiaz, Cal (turn on “Last, First” below)'} bind:value={paste} aria-label="Students to add"></textarea>
        <div class="row"><label><input type="checkbox" bind:checked={lastFirst} /> Names are “Last, First”</label><button class="primary" onclick={addPasted}>Add to class</button><label class="file">Load CSV file<input type="file" accept=".csv,.txt,text/csv,text/plain" onchange={importCsv} /></label></div>
      </div>
      <div class="panel">
        <div class="row between"><h3>{c.name}: {c.students.length} student{c.students.length === 1 ? '' : 's'}</h3>{#if c.students.length}<button onclick={() => csvDl(T.rosterCsv(c), 'roster.csv')}>Export CSV</button>{/if}</div>
        {#if c.students.length}<table class="tbl"><thead><tr><th>#</th><th>Name</th><th>ID</th><th>Overall</th><th></th></tr></thead><tbody>{#each sorted as s, i (s.id)}<tr><td>{i + 1}</td><td><input class="plain" bind:value={s.name} aria-label="Name" /></td><td><input class="plain narrow" bind:value={s.sid} aria-label="ID" /></td><td class={colour(grades.get(s.id)?.pct ?? null)}>{pctTxt(grades.get(s.id)?.pct)}</td><td><button class="x" title="Remove student" aria-label={`Remove ${s.name}`} onclick={() => { T.removeStudent(c, s.id); say(`${s.name} removed.`); }}>×</button></td></tr>{/each}</tbody></table>{:else}<p class="hint">No students yet.</p>{/if}
      </div>
    </section>
