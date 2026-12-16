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
  let nA = $state({ name: '', cat: '', max: 10, date: T.todayISO() }), selA = $state(''), curveBy = $state(5), scaleText = $state(''), showSet = $state(false);
  $effect(() => { scaleText = c.scale.map(([g, t]) => `${g}:${t}`).join(', '); if (!c.categories.some((k) => k.id === nA.cat)) nA.cat = c.categories[0]?.id ?? ''; if (selA && !c.assignments.some((a) => a.id === selA)) selA = ''; });
  function addAssignment() { if (!nA.name.trim()) return say('Give the assignment a name.', 'err'); if (!(nA.max > 0)) return say('Maximum points must be above zero.', 'err'); if (!c.categories.length) return say('Add a category first (under Settings).', 'err'); const a = { id: T.uid(), name: nA.name.trim(), cat: nA.cat, max: nA.max, date: nA.date }; c.assignments.push(a); nA.name = ''; selA = a.id; say(`“${a.name}” added. Type scores into its column.`); }
  function cellChange(aid: string, sid: string, e: Event) { const el = e.target as HTMLInputElement, r = T.parseScoreInput(el.value); if (!r.ok) { say(r.error, 'err'); el.value = String(c.scores[aid]?.[sid] ?? ''); return; } T.setScore(c, aid, sid, r.value); }
  function cellKey(e: KeyboardEvent, row: number, col: number) { if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const r = e.key === 'ArrowUp' ? row - 1 : row + 1; (document.querySelector(`[data-cell="${r},${col}"]`) as HTMLInputElement | null)?.focus(); }
  function applyScale() { const r = guard(() => TC.parseScale(scaleText)); if (r) { c.scale = r; say('Grade scale updated.'); } }
  function delAssignment(id: string) { c.assignments = c.assignments.filter((a) => a.id !== id); delete c.scores[id]; selA = ''; }
  function curveSel(kind: 'add' | 'top') { const a = c.assignments.find((x) => x.id === selA); if (!a) return; const st = T.assignmentStats(c, a.id); if (!st.n) return say('No scores to curve yet.', 'err'); if (kind === 'add') T.applyCurve(c, a.id, (v) => v + curveBy); else { const top = st.max!; if (top <= 0) return; T.applyCurve(c, a.id, (v) => (v * a.max) / top); } say('Curve applied. Scores above the maximum are allowed up to 150%.'); }
  const selStats = $derived(selA ? T.assignmentStats(c, selA) : null);
  const selHist = $derived.by(() => { const a = c.assignments.find((x) => x.id === selA); if (!a) return []; const v = c.students.map((s) => c.scores[a.id]?.[s.id]).filter((x): x is number => typeof x === 'number').map((x) => (x / a.max) * 100); return v.length ? TC.histogram(v, 10) : []; });
  function printGradebook() { const spec = { title: `${c.name}: gradebook`, subtitle: T.todayISO(), head: ['Name', ...c.assignments.map((a) => `${a.name} /${a.max}`), 'Overall', 'Grade'], rows: sorted.map((s) => { const g = grades.get(s.id)!; return [s.name, ...c.assignments.map((a) => { const v = c.scores[a.id]?.[s.id]; return v === undefined ? '' : v === 'x' ? 'ex' : String(v); }), g.pct === null ? '' : g.pct.toFixed(1), g.letter]; }), widths: [4, ...c.assignments.map(() => 1.2), 1.3, 1], rowH: 7.5, firstColFill: true }; void guard(() => pdf(F.tablePages(spec, { paper: 'a4', landscape: true, color: '#2563eb' }), 'gradebook')); }

  $effect(() => { if (hub.intent === 'add-assignment') { document.querySelector<HTMLInputElement>('[aria-label="Assignment name"]')?.focus(); hub.intent = ''; } });
</script>
<section class="stack">
      <details class="panel" bind:open={showSet}>
        <summary>Categories, weights and grade scale</summary>
        <table class="tbl"><thead><tr><th>Category</th><th>Weight %</th><th>Drop lowest</th><th></th></tr></thead><tbody>{#each c.categories as k (k.id)}<tr><td><input class="plain" bind:value={k.name} aria-label="Category name" /></td><td><input class="plain narrow" type="number" min="0" max="100" bind:value={k.weight} aria-label="Weight" /></td><td><input class="plain narrow" type="number" min="0" max="10" bind:value={k.drop} aria-label="Drop lowest" /></td><td><button class="x" aria-label={`Remove ${k.name}`} onclick={() => { if (c.assignments.some((a) => a.cat === k.id)) say('Move or delete this category’s assignments first.', 'err'); else c.categories = c.categories.filter((x) => x.id !== k.id); }}>×</button></td></tr>{/each}</tbody></table>
        <div class="row"><button onclick={() => c.categories.push({ id: T.uid(), name: 'New category', weight: 0, drop: 0 })}>Add category</button>{#if T.weightsWarning(c)}<span class="hint warnt">{T.weightsWarning(c)}</span>{:else}<span class="hint">Weights add up to 100%.</span>{/if}</div>
        <div class="row"><label>Grade boundaries <input class="wide" bind:value={scaleText} onchange={applyScale} aria-label="Grade boundaries" /></label><span class="hint">Lowest score for each grade, e.g. A:90, B:80, C:70, D:60, F:0</span></div>
        <label class="row"><input type="checkbox" bind:checked={c.emptyAsZero} /> Count blank scores as zero once the due date has passed</label>
      </details>
      <div class="panel">
        <h3>Add an assignment</h3>
        <div class="row"><input placeholder="Name, e.g. Chapter 3 test" bind:value={nA.name} onkeydown={(e) => e.key === 'Enter' && addAssignment()} aria-label="Assignment name" /><select bind:value={nA.cat} aria-label="Category">{#each c.categories as k (k.id)}<option value={k.id}>{k.name}</option>{/each}</select><label>out of <input class="narrow" type="number" min="1" bind:value={nA.max} /></label><label>due <input type="date" bind:value={nA.date} /></label><button class="primary" onclick={addAssignment}>Add</button></div>
      </div>
      {#if c.students.length && c.assignments.length}
        <div class="gridwrap">
          <table class="grid"><thead><tr><th class="sticky">Student</th>{#each c.assignments as a (a.id)}{@const st = T.assignmentStats(c, a.id)}<th class:sel={selA === a.id}><button class="hd" onclick={() => (selA = selA === a.id ? '' : a.id)} title="Select to see statistics and curve it"><span class="an">{a.name}</span><span class="am">{c.categories.find((k) => k.id === a.cat)?.name} · /{a.max}</span><span class="am">avg {pctTxt(st.meanPct, 0)}</span></button></th>{/each}<th>Overall</th><th>Grade</th></tr></thead>
            <tbody>{#each sorted as s, r (s.id)}{@const g = grades.get(s.id)!}<tr><td class="sticky">{s.name}</td>{#each c.assignments as a, ci (a.id)}{@const v = c.scores[a.id]?.[s.id]}<td class:selcol={selA === a.id}><input class="cell {typeof v === 'number' ? colour((v / a.max) * 100) : v === 'x' ? 'ex' : ''}" value={v ?? ''} data-cell="{r},{ci}" inputmode="decimal" aria-label={`${s.name}, ${a.name}`} onchange={(e) => cellChange(a.id, s.id, e)} onkeydown={(e) => cellKey(e, r, ci)} /></td>{/each}<td class="ov {colour(g.pct)}">{pctTxt(g.pct)}</td><td class="ov {colour(g.pct)}"><b>{g.letter}</b></td></tr>{/each}</tbody>
          </table>
        </div>
        <p class="hint">Type a score and press Enter to go down. Leave blank for “not handed in”; type x for excused. Click an assignment heading for statistics and curving.</p>
        {#if selStats && selA}
          {@const a = c.assignments.find((x) => x.id === selA)!}
          <div class="panel"><div class="row between"><h3>{a.name}</h3><button class="warn" onclick={() => delAssignment(a.id)}>Delete assignment</button></div>
            <div class="cards small"><div class="card"><b>{selStats.n}</b><span>scored</span></div><div class="card"><b>{selStats.mean === null ? '–' : selStats.mean.toFixed(1)}</b><span>mean / {a.max}</span></div><div class="card"><b>{selStats.median === null ? '–' : selStats.median}</b><span>median</span></div><div class="card"><b>{selStats.min ?? '–'}–{selStats.max ?? '–'}</b><span>range</span></div><div class="card"><b>{selStats.missing}</b><span>missing</span></div></div>
            {#if selHist.length}<div class="hist">{#each selHist as [lo, , n]}<div class="hb" title="{lo}–{lo + 10}%: {n}"><div class="hf" style="height:{Math.max(3, (n / Math.max(...selHist.map((h) => h[2]))) * 70)}px"></div><span>{lo}</span></div>{/each}</div>{/if}
            <div class="row"><label>Curve: add <input class="narrow" type="number" bind:value={curveBy} /> points</label><button onclick={() => curveSel('add')}>Apply</button><button onclick={() => curveSel('top')}>Scale so the top score = full marks</button></div>
          </div>
        {/if}
        <div class="row"><button onclick={() => csvDl(T.gradebookCsv(c), 'gradebook.csv')}>Export CSV</button><button onclick={printGradebook}>Print gradebook (PDF)</button></div>
      {:else}<p class="hint">{c.students.length ? 'Add an assignment above to start entering scores.' : 'Add students in Roster first.'}</p>{/if}
    </section>
