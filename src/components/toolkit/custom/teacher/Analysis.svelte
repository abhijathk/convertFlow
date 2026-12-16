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
  let key = $state('ABCDA'), resp = $state(''), result = $state<ReturnType<typeof TC.analyse> | null>(null), names = $state<string[]>([]), aName = $state('Test'), aCat = $state('');
  function fillNames() { resp = sorted.map((s) => `${s.name}: `).join('\n'); }
  function analyse() { const r = guard(() => { const { key: k, students } = TC.parseResponses(`${key.trim()}\n${resp.split('\n').filter((l) => /[A-Ea-e]{2,}\s*$/.test(l)).join('\n')}`); names = students.map((s) => s.name); return TC.analyse(k, students); }); if (r) result = r; }
  function saveAnalysis() { if (!result) return; const cat = aCat || c.categories[0]?.id; if (!cat) return say('Add a category in the gradebook first.', 'err'); const a = { id: T.uid(), name: aName.trim() || 'Test', cat, max: result.k, date: T.todayISO() }; c.assignments.push(a); let hit = 0; names.forEach((n, i) => { const s = c.students.find((x) => x.name.toLowerCase() === n.toLowerCase()); if (s) { T.setScore(c, a.id, s.id, result!.scores[i]); hit++; } }); say(`Added “${a.name}” to the gradebook: ${hit} of ${names.length} students matched the roster by name.`); }

</script>
<section class="stack">
      <div class="two"><div class="panel"><h3>1. Answer key</h3><input class="wide" bind:value={key} placeholder="ABCDA" spellcheck="false" aria-label="Answer key" /><p class="hint">One letter per question, A–E.</p>
        <h3>2. Student answers</h3><textarea rows="9" bind:value={resp} placeholder={'Ann Lee: ABCDA\nBen Carter: ABCDB'} spellcheck="false" aria-label="Student answers"></textarea><div class="row"><button onclick={fillNames} disabled={!c.students.length}>Fill in class names</button><button class="primary" onclick={analyse}>Analyse</button></div></div>
        <div class="panel"><h3>What you get</h3><ul class="plainlist"><li>Each student’s score and percentage</li><li><b>Difficulty</b>: the share who got each question right</li><li><b>Discrimination</b>: whether strong students did better than weak ones on each question</li><li><b>Reliability (KR-20)</b>: how consistent the whole test is</li><li>Which answer choices were picked, and warnings for questions to review</li></ul></div></div>
      {#if result}
        <div class="cards small"><div class="card"><b>{result.n}</b><span>students</span></div><div class="card"><b>{((result.mean / result.k) * 100).toFixed(0)}%</b><span>average</span></div><div class="card"><b>{result.sd.toFixed(2)}</b><span>std. deviation</span></div><div class="card"><b>{result.kr20 === null ? '–' : result.kr20.toFixed(2)}</b><span>reliability</span></div></div>
        <div class="panel"><h3>Questions</h3><table class="tbl"><thead><tr><th>Q</th><th>Correct</th><th></th><th>Discrimination</th><th>Answers chosen</th><th>Review</th></tr></thead><tbody>{#each result.items as it}<tr><td>{it.q}</td><td>{(it.p * 100).toFixed(0)}%</td><td class="mini"><div class="track"><div class="fill" style="width:{it.p * 100}%"></div></div></td><td class:neg={it.disc < 0}>{it.disc.toFixed(2)}</td><td class="mono">{Object.entries(it.counts).sort().map(([k, v]) => `${k}:${v}`).join('  ')}</td><td class="warnt">{it.flag}</td></tr>{/each}</tbody></table></div>
        <div class="panel"><h3>Students</h3><div class="chips">{#each names as n, i}<span class="chip">{n}: <b>{result.scores[i]}/{result.k}</b></span>{/each}</div>
          <div class="row"><input class="wide" bind:value={aName} aria-label="Assignment name" placeholder="Assignment name" /><select bind:value={aCat} aria-label="Category"><option value="">First category</option>{#each c.categories as k (k.id)}<option value={k.id}>{k.name}</option>{/each}</select><button class="primary" onclick={saveAnalysis}>Add scores to the gradebook</button></div></div>
      {/if}
    </section>
