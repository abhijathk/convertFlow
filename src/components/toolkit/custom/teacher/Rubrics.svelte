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
  let rSel = $state(''), rStudent = $state(''), picks = $state<number[]>([]), rTarget = $state(''), rMax = $state(20);
  const rubric = $derived(c.rubrics.find((r) => r.id === rSel) ?? null);
  $effect(() => { if (!rSel && c.rubrics.length) rSel = c.rubrics[0].id; if (rSel && !c.rubrics.some((r) => r.id === rSel)) rSel = c.rubrics[0]?.id ?? ''; });
  $effect(() => { if (rubric && picks.length !== rubric.rows.length) picks = rubric.rows.map(() => 0); });
  function newRubric() { const r: T.RubricData = { id: T.uid(), name: `Rubric ${c.rubrics.length + 1}`, levels: ['Excellent', 'Good', 'Fair', 'Needs work'], rows: [{ criterion: 'Criterion 1', weight: 1, cells: ['', '', '', ''] }] }; c.rubrics.push(r); rSel = r.id; }
  function levelsChange(v: string) { if (!rubric) return; const L = v.split(',').map((x) => x.trim()).filter(Boolean); if (L.length < 2 || L.length > 6) return say('Use 2–6 levels, separated by commas.', 'err'); rubric.levels = L; rubric.rows.forEach((r) => { r.cells = L.map((_, i) => r.cells[i] ?? ''); }); }
  const rScore = $derived.by(() => { if (!rubric || picks.some((p) => !p)) return null; try { return TC.rubricScore({ levels: rubric.levels, rows: rubric.rows }, picks); } catch { return null; } });
  function printRubric() { if (!rubric) return; const r = guard(() => F.tablePages(TC.rubricSpec({ levels: rubric.levels, rows: rubric.rows }, rubric.name), { paper: 'a4', landscape: true, color: '#2563eb' })); if (r) void pdf(r, rubric.name.replace(/\W+/g, '-').toLowerCase()); }
  function rubricToGrades() { if (!rScore || !rStudent) return say('Pick a student and a level for every criterion first.', 'err'); let a = c.assignments.find((x) => x.id === rTarget); if (!a) { a = { id: T.uid(), name: rubric!.name, cat: c.categories[0]?.id ?? '', max: rMax, date: T.todayISO() }; if (!a.cat) return say('Add a category in the gradebook first.', 'err'); c.assignments.push(a); rTarget = a.id; } T.setScore(c, a.id, rStudent, Math.round(((rScore.percent / 100) * a.max) * 10) / 10); say(`Saved ${Math.round(((rScore.percent / 100) * a.max) * 10) / 10} / ${a.max} to “${a.name}”.`); }

  $effect(() => { if (hub.intent === 'new-rubric') { newRubric(); hub.intent = ''; } });
</script>
<section class="split">
      <aside class="side"><button class="primary" onclick={newRubric}>New rubric</button>{#each c.rubrics as r (r.id)}<button class="item" class:on={rSel === r.id} onclick={() => (rSel = r.id)}>{r.name}<span>{r.rows.length} criteria</span></button>{/each}</aside>
      <div class="main">
        {#if rubric}
          <div class="panel"><div class="row"><input class="wide" bind:value={rubric.name} aria-label="Rubric name" /><button class="warn" onclick={() => { c.rubrics = c.rubrics.filter((x) => x.id !== rubric.id); rSel = ''; }}>Delete</button></div>
            <label class="row">Levels, best first <input class="wide" value={rubric.levels.join(', ')} onchange={(e) => levelsChange((e.target as HTMLInputElement).value)} /></label>
            <div class="gridwrap"><table class="tbl rub"><thead><tr><th>Criterion</th><th>Weight</th>{#each rubric.levels as l, i}<th>{l} ({rubric.levels.length - i})</th>{/each}<th></th></tr></thead><tbody>{#each rubric.rows as r, i (i)}<tr><td><input class="plain" bind:value={r.criterion} aria-label="Criterion" /></td><td><input class="plain narrow" type="number" min="1" bind:value={r.weight} aria-label="Weight" /></td>{#each r.cells as _, k}<td><textarea rows="3" bind:value={r.cells[k]} aria-label={`${r.criterion}, ${rubric.levels[k]}`}></textarea></td>{/each}<td><button class="x" aria-label="Remove criterion" onclick={() => rubric.rows.splice(i, 1)}>×</button></td></tr>{/each}</tbody></table></div>
            <div class="row"><button onclick={() => rubric.rows.push({ criterion: '', weight: 1, cells: rubric.levels.map(() => '') })}>Add criterion</button><button onclick={printRubric}>Print rubric (PDF)</button></div></div>
          <div class="panel"><h3>Score a student</h3>
            <div class="row"><select bind:value={rStudent} aria-label="Student"><option value="">Choose a student</option>{#each sorted as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</select></div>
            {#each rubric.rows as r, i}<div class="row pick"><span class="crit">{r.criterion || `Criterion ${i + 1}`} <small>×{r.weight}</small></span>{#each rubric.levels as l, k}<button class="lvl" class:on={picks[i] === rubric.levels.length - k} onclick={() => (picks[i] = rubric.levels.length - k)} title={r.cells[k]}>{l}</button>{/each}</div>{/each}
            <div class="result">{#if rScore}<b>{rScore.points} / {rScore.max}</b> = {rScore.percent.toFixed(1)}% ({TC.letter(rScore.percent, c.scale)}){:else}<span class="hint">Choose a level for every criterion.</span>{/if}</div>
            <div class="row"><select bind:value={rTarget} aria-label="Gradebook assignment"><option value="">New assignment</option>{#each c.assignments as a (a.id)}<option value={a.id}>{a.name}</option>{/each}</select>{#if !rTarget}<label>out of <input class="narrow" type="number" min="1" bind:value={rMax} /></label>{/if}<button class="primary" onclick={rubricToGrades} disabled={!rScore || !rStudent}>Save score to gradebook</button></div></div>
        {:else}<div class="empty"><h3>Rubrics</h3><p>Describe what each level of performance looks like, weight the criteria, score students with a click, print the rubric, and send the percentage to the gradebook.</p><button class="primary" onclick={newRubric}>New rubric</button></div>{/if}
      </div>
    </section>
