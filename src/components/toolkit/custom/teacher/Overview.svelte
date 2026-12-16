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
  const overview = $derived(T.classOverview(c));
</script>
<section class="stack">
      <div class="cards">
        <div class="card"><b>{overview.count}</b><span>students</span></div>
        <div class="card"><b>{pctTxt(overview.mean)}</b><span>class average</span></div>
        <div class="card"><b>{pctTxt(overview.median)}</b><span>median</span></div>
        <div class="card"><b>{c.assignments.length}</b><span>assignments</span></div>
        <div class="card"><b>{c.quizzes.length}</b><span>quizzes</span></div>
      </div>
      {#if !c.students.length}
        <div class="empty"><h3>Start here</h3><ol><li>Open <b>Roster</b> and paste your class list.</li><li>In <b>Gradebook</b>, check the categories and weights, then add assignments and type in scores.</li><li>Use <b>Attendance</b> each day, <b>Quizzes</b> to build and print tests, and <b>Reports</b> for progress reports.</li></ol><p class="hint">Everything is saved in this browser only. Use <b>Back up</b> to keep a copy.</p><button class="primary" onclick={() => hub.go('roster')}>Add students</button></div>
      {:else}
        <div class="two">
          <div class="panel"><h3>Grade distribution</h3>{#each c.scale as [g]}{@const n = overview.dist[g] ?? 0}<div class="bar-row"><span class="lbl">{g}</span><div class="track"><div class="fill" style="width:{overview.graded ? (n / overview.graded) * 100 : 0}%"></div></div><span class="num">{n}</span></div>{/each}{#if !overview.graded}<p class="hint">No grades yet. Enter scores in the gradebook.</p>{/if}</div>
          <div class="panel"><h3>Needs attention</h3>{#if overview.atRisk.length}<ul class="list">{#each overview.atRisk.slice(0, 8) as s (s.id)}<li><span>{s.name}</span><b class="g1">{pctTxt(grades.get(s.id)?.pct)}</b></li>{/each}</ul>{:else}<p class="hint">{overview.graded ? 'Nobody is below the passing line. 🎉' : 'Shown once grades are entered.'}</p>{/if}<h3>Top of the class</h3><ul class="list">{#each overview.top as s (s.id)}<li><span>{s.name}</span><b class="g4">{pctTxt(grades.get(s.id)?.pct)}</b></li>{/each}</ul></div>
        </div>
        {#if c.assignments.length}<div class="panel"><h3>Assignments</h3><table class="tbl"><thead><tr><th>Assignment</th><th>Due</th><th>Average</th><th>Missing</th></tr></thead><tbody>{#each [...c.assignments].reverse().slice(0, 8) as a (a.id)}{@const s = T.assignmentStats(c, a.id)}<tr><td>{a.name}</td><td>{a.date}</td><td class={colour(s.meanPct)}>{pctTxt(s.meanPct, 0)}</td><td>{s.missing}</td></tr>{/each}</tbody></table></div>{/if}
      {/if}
    </section>
