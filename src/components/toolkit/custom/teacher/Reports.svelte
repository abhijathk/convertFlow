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
  let rep = $state({ school: '', teacher: '', comment: '', assignments: true, attendance: true, missing: true }), chosen = $state<Record<string, boolean>>({}), previewIdx = $state(0);
  const repIds = $derived(sorted.filter((s) => chosen[s.id]).map((s) => s.id));
  const repOpts = $derived({ paper: 'a4', school: rep.school, teacher: rep.teacher, comment: rep.comment, showAssignments: rep.assignments, showAttendance: rep.attendance, showMissing: rep.missing, color: '#2563eb', dates: Object.keys(c.attendance).sort() });
  const preview = $derived.by(() => { const id = repIds[Math.min(previewIdx, Math.max(0, repIds.length - 1))]; if (!id) return ''; try { return P.pageToSvg(T.reportPages(c, [id], repOpts)[0], 560); } catch { return ''; } });
  const allOn = $derived(sorted.length > 0 && sorted.every((s) => chosen[s.id]));
  function toggleAll() { const v = !allOn; chosen = Object.fromEntries(sorted.map((s) => [s.id, v])); }
  function makeReports() { const r = guard(() => T.reportPages(c, repIds, repOpts)); if (r) void pdf(r, 'progress-reports'); }
</script>
<section class="split">
      <aside class="side"><label class="row"><input type="checkbox" checked={allOn} onchange={toggleAll} /> <b>Select all</b></label>{#each sorted as s (s.id)}<label class="row"><input type="checkbox" bind:checked={chosen[s.id]} /> {s.name}</label>{/each}{#if !sorted.length}<p class="hint">Add students in Roster first.</p>{/if}</aside>
      <div class="main">
        <div class="panel"><h3>Progress reports</h3><div class="row"><input placeholder="School name" bind:value={rep.school} aria-label="School name" /><input placeholder="Teacher name" bind:value={rep.teacher} aria-label="Teacher name" /></div><textarea rows="3" placeholder="Comment printed on every report (optional)" bind:value={rep.comment} aria-label="Comment"></textarea>
          <div class="row"><label><input type="checkbox" bind:checked={rep.assignments} /> Assignment list</label><label><input type="checkbox" bind:checked={rep.attendance} /> Attendance</label><label><input type="checkbox" bind:checked={rep.missing} /> Missing work</label></div>
          <div class="row"><button class="primary" disabled={!repIds.length} onclick={makeReports}>Download {repIds.length || ''} report{repIds.length === 1 ? '' : 's'} (PDF)</button>{#if repIds.length > 1}<label>Preview <select bind:value={previewIdx}>{#each repIds as id, i}<option value={i}>{c.students.find((s) => s.id === id)?.name}</option>{/each}</select></label>{/if}</div></div>
        {#if preview}<div class="paper">{@html preview}</div>{:else}<p class="hint">Tick one or more students to preview their report.</p>{/if}
      </div>
    </section>
