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
  let month = $state(new Date().toISOString().slice(0, 7)), markDay = $state('');
  const days = $derived.by(() => { const [y, m] = month.split('-').map(Number); return y && m ? T.schoolDays(y, m - 1) : []; });
  const MCOL: Record<string, string> = { P: 'present', A: 'absent', L: 'late', E: 'excused' };
  function cycle(sid: string, d: string) { const n = T.nextMark(c.attendance[d]?.[sid]); const day = (c.attendance[d] ??= {}); if (n) day[sid] = n; else { delete day[sid]; if (!Object.keys(day).length) delete c.attendance[d]; } }
  function printRegister() { const spec = { title: `${c.name}: attendance, ${month}`, subtitle: 'P present, A absent, L late, E excused', head: ['Name', ...days.map((d) => d.slice(8)), 'P', 'A', 'L', 'E', '%'], rows: sorted.map((s) => { const a = T.attendanceSummary(c, s.id, days); return [s.name, ...days.map((d) => c.attendance[d]?.[s.id] ?? ''), String(a.P), String(a.A), String(a.L), String(a.E), a.rate === null ? '' : a.rate.toFixed(0)]; }), widths: [5, ...days.map(() => 1), 1, 1, 1, 1, 1.4], rowH: 7, firstColFill: true }; void guard(() => pdf(F.tablePages(spec, { paper: 'a4', landscape: true, color: '#2563eb' }), `attendance-${month}`)); }

</script>
<section class="stack">
      <div class="row"><label>Month <input type="month" bind:value={month} /></label><span class="hint">Click a cell to cycle: present → absent → late → excused → blank.</span></div>
      {#if c.students.length && days.length}
        <div class="row legend">{#each Object.entries(MCOL) as [k, n]}<span class="mk {n}">{k}</span> {n}{/each}<span class="sp"></span><select bind:value={markDay} aria-label="Day"><option value="">Mark a whole day…</option>{#each days as d}<option value={d}>{d}</option>{/each}</select><button disabled={!markDay} onclick={() => T.markAll(c, markDay, 'P')}>All present</button><button disabled={!markDay} onclick={() => T.markAll(c, markDay, undefined)}>Clear day</button></div>
        <div class="gridwrap"><table class="grid att"><thead><tr><th class="sticky">Student</th>{#each days as d}<th class="dh" title={d}><span>{d.slice(8)}</span><span class="am">{['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][new Date(d + 'T00:00:00Z').getUTCDay()]}</span></th>{/each}<th>P</th><th>A</th><th>L</th><th>E</th><th>%</th></tr></thead>
          <tbody>{#each sorted as s (s.id)}{@const a = T.attendanceSummary(c, s.id, days)}<tr><td class="sticky">{s.name}</td>{#each days as d}{@const m = c.attendance[d]?.[s.id]}<td><button class="mk {m ? MCOL[m] : 'none'}" aria-label={`${s.name} ${d}: ${m ? MCOL[m] : 'not marked'}`} onclick={() => cycle(s.id, d)}>{m ?? ''}</button></td>{/each}<td>{a.P}</td><td>{a.A}</td><td>{a.L}</td><td>{a.E}</td><td class={colour(a.rate)}>{a.rate === null ? '–' : a.rate.toFixed(0)}</td></tr>{/each}
          <tr class="foot"><td class="sticky">Day attendance</td>{#each days as d}<td>{(() => { const r = T.dayRate(c, d); return r === null ? '' : Math.round(r); })()}</td>{/each}<td colspan="5"></td></tr></tbody></table></div>
        <div class="row"><button onclick={() => csvDl(T.attendanceCsv(c, days), `attendance-${month}.csv`)}>Export CSV</button><button onclick={printRegister}>Print register (PDF)</button></div>
      {:else}<p class="hint">{c.students.length ? 'Choose a month.' : 'Add students in Roster first.'}</p>{/if}
    </section>
