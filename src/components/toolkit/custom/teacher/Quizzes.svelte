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
  let qSel = $state(''), qText = $state(''), showImport = $state(false);
  const quiz = $derived(c.quizzes.find((q) => q.id === qSel) ?? null);
  $effect(() => { if (qSel && !c.quizzes.some((q) => q.id === qSel)) qSel = c.quizzes[0]?.id ?? ''; if (!qSel && c.quizzes.length) qSel = c.quizzes[0].id; });
  function newQuiz() { const q: T.QuizData = { id: T.uid(), title: `Quiz ${c.quizzes.length + 1}`, questions: [{ kind: 'mc', q: '', options: ['', '', '', ''], answer: 0 }], versions: 2, shuffleQ: true, shuffleOpts: true, points: 1 }; c.quizzes.push(q); qSel = q.id; }
  const blank = (k: 'mc' | 'tf' | 'sa'): TC.Q => (k === 'mc' ? { kind: 'mc', q: '', options: ['', '', '', ''], answer: 0 } : k === 'tf' ? { kind: 'tf', q: '', answer: true } : { kind: 'sa', q: '', answer: '' });
  function setKind(i: number, k: 'mc' | 'tf' | 'sa') { if (!quiz) return; const old = quiz.questions[i], n = blank(k); n.q = old.q; quiz.questions[i] = n; }
  function move(i: number, d: number) { if (!quiz) return; const j = i + d; if (j < 0 || j >= quiz.questions.length) return; [quiz.questions[i], quiz.questions[j]] = [quiz.questions[j], quiz.questions[i]]; }
  function importQuestions() { if (!quiz) return; const r = guard(() => TC.parseQuiz(qText)); if (r) { quiz.questions.push(...r); qText = ''; showImport = false; say(`${r.length} question${r.length > 1 ? 's' : ''} added.`); } }
  function cleanQs(q: T.QuizData): TC.Q[] | undefined { const qs = q.questions.map((x) => (x.kind === 'mc' ? { ...x, options: x.options.map((o) => o.trim()).filter(Boolean) } : x)); const bad = qs.findIndex((x) => !x.q.trim() || (x.kind === 'mc' && (x.options.length < 2 || x.answer >= x.options.length))); if (bad >= 0) { say(`Question ${bad + 1} needs text, and a multiple-choice question needs at least two filled choices.`, 'err'); return; } return qs; }
  function printQuiz(key: boolean) { if (!quiz) return; const qs = cleanQs(quiz); if (!qs) return; const r = guard(() => TC.quizPages(qs, { paper: 'a4', title: quiz.title, color: '#1f2937', versions: quiz.versions, seed: 7, shuffleQ: quiz.shuffleQ, shuffleOpts: quiz.shuffleOpts, key, points: quiz.points, size: 4.6 })); if (r) void pdf(r.pages, quiz.title.replace(/\W+/g, '-').toLowerCase() + (key ? '' : '-student')); }
  function printBubbles() { if (!quiz) return; const mc = Math.max(2, ...quiz.questions.map((x) => (x.kind === 'mc' ? Math.min(5, x.options.filter((o) => o.trim()).length) : 2))); const r = guard(() => TC.bubblePages({ paper: 'a4', questions: Math.max(5, quiz.questions.length), choices: mc, title: `${quiz.title}: answer sheet`, color: '#1f2937', idDigits: 0 })); if (r) void pdf([r], 'answer-sheet'); }

  $effect(() => { if (hub.intent === 'new-quiz') { newQuiz(); hub.intent = ''; } });
</script>
<section class="split">
      <aside class="side"><button class="primary" onclick={newQuiz}>New quiz</button>{#each c.quizzes as q (q.id)}<button class="item" class:on={qSel === q.id} onclick={() => (qSel = q.id)}>{q.title || 'Untitled'}<span>{q.questions.length} questions</span></button>{/each}{#if !c.quizzes.length}<p class="hint">Quizzes are saved with the class.</p>{/if}</aside>
      <div class="main">
        {#if quiz}
          <div class="panel"><div class="row"><input class="wide" bind:value={quiz.title} aria-label="Quiz title" /><button class="warn" onclick={() => { c.quizzes = c.quizzes.filter((x) => x.id !== quiz.id); qSel = ''; }}>Delete quiz</button></div>
            <div class="row"><label>Versions <input class="narrow" type="number" min="1" max="6" bind:value={quiz.versions} /></label><label>Points each <input class="narrow" type="number" min="1" bind:value={quiz.points} /></label><label><input type="checkbox" bind:checked={quiz.shuffleQ} /> Shuffle questions</label><label><input type="checkbox" bind:checked={quiz.shuffleOpts} /> Shuffle choices</label></div></div>
          {#each quiz.questions as q, i (i)}
            <div class="qc"><div class="row"><b class="qn">{i + 1}</b><select value={q.kind} onchange={(e) => setKind(i, (e.target as HTMLSelectElement).value as 'mc')} aria-label="Question type"><option value="mc">Multiple choice</option><option value="tf">True / false</option><option value="sa">Short answer</option></select><span class="sp"></span><button class="x" onclick={() => move(i, -1)} aria-label="Move up" disabled={i === 0}>↑</button><button class="x" onclick={() => move(i, 1)} aria-label="Move down" disabled={i === quiz.questions.length - 1}>↓</button><button class="x" onclick={() => quiz.questions.splice(i, 1)} aria-label="Delete question">×</button></div>
              <textarea rows="2" placeholder="Question" bind:value={q.q} aria-label={`Question ${i + 1}`}></textarea>
              {#if q.kind === 'mc'}{#each q.options as _, k}<div class="row opt"><input type="radio" name={`ans${i}`} checked={q.answer === k} onchange={() => (q.answer = k)} aria-label={`Choice ${'ABCDE'[k]} is correct`} /><b>{'ABCDE'[k]}</b><input class="grow" bind:value={q.options[k]} placeholder={k === q.answer ? 'Correct answer' : 'Wrong answer'} aria-label={`Choice ${'ABCDE'[k]}`} />{#if q.options.length > 2}<button class="x" aria-label="Remove choice" onclick={() => { q.options.splice(k, 1); if (q.answer >= q.options.length) q.answer = 0; else if (q.answer > k) q.answer--; }}>×</button>{/if}</div>{/each}{#if q.options.length < 5}<button class="small" onclick={() => q.options.push('')}>Add a choice</button>{/if}<p class="hint">Select the circle next to the correct answer.</p>
              {:else if q.kind === 'tf'}<div class="row"><label><input type="radio" name={`tf${i}`} checked={q.answer} onchange={() => (q.answer = true)} /> True</label><label><input type="radio" name={`tf${i}`} checked={!q.answer} onchange={() => (q.answer = false)} /> False</label></div>
              {:else}<input class="grow" bind:value={q.answer} placeholder="Model answer (for the answer key)" aria-label="Model answer" />{/if}</div>
          {/each}
          <div class="row"><button onclick={() => quiz.questions.push(blank('mc'))}>Add multiple choice</button><button onclick={() => quiz.questions.push(blank('tf'))}>Add true / false</button><button onclick={() => quiz.questions.push(blank('sa'))}>Add short answer</button><button onclick={() => (showImport = !showImport)}>Paste questions</button></div>
          {#if showImport}<div class="panel"><textarea rows="6" bind:value={qText} placeholder={'MC: Capital of France? | Paris | Rome | Madrid\nTF: The sun is a star. | true\nSA: Largest planet? | Jupiter'} aria-label="Questions to import"></textarea><div class="row"><button class="primary" onclick={importQuestions}>Add these questions</button><button onclick={() => { qText = T.quizToText(quiz.questions); }}>Show this quiz as text</button></div></div>{/if}
          <div class="row sticky-actions"><button class="primary" onclick={() => printQuiz(true)}>Student copies + answer key (PDF)</button><button onclick={() => printQuiz(false)}>Student copies only (PDF)</button><button onclick={printBubbles}>Bubble answer sheet (PDF)</button></div>
        {:else}<div class="empty"><h3>Build a quiz</h3><p>Create multiple-choice, true/false and short-answer questions, then print shuffled versions A, B, C… with an answer key for each. Pair it with a bubble sheet and the Test analysis tab to mark a class in minutes.</p><button class="primary" onclick={newQuiz}>New quiz</button></div>{/if}
      </div>
    </section>
