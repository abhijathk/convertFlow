<!-- Professional mode on the website: the same source line, "How this was worked out", copy, scenario comparison and
     advice note that the Flow apps show under a tool's result (src/components/flavor/PhoneCalc.svelte). -->
<script lang="ts">
  import type { ToolOutput } from '../../lib/toolkit/types';
  import { checkedText } from '../../lib/pro/sources';
  let { out, name, source, inputs, pv, scenarios = false, advice = false, showSource = true }: {
    out: ToolOutput; name: string; source: string; inputs: [string, string][]; pv: (v: string) => string;
    scenarios?: boolean; advice?: boolean; showSource?: boolean;
  } = $props();
  const calc = $derived(out.calc);
  let copied = $state(false);
  const text = $derived.by(() => {
    const w = calc?.working, lines = [name, calc?.headline ? `${calc.headline.label}: ${pv(calc.headline.value)}` : ''];
    if (!calc && out.stats?.length) lines.push(...out.stats.map(([k, v]) => `${k}: ${pv(v)}`));
    if (!calc && out.text?.trim()) lines.push('', out.text.trim());
    if (w?.formula) lines.push('', w.formula); if (w?.steps?.length) lines.push(...w.steps.map((x, i) => `${i + 1}. ${x}`));
    if (!w && inputs.length) lines.push('', 'Inputs used', ...inputs.map(([k, v]) => `${k}: ${v}`));
    if (showSource && source) lines.push('', `Source: ${source} (checked ${checkedText()})`);
    return lines.filter((x, i) => x !== '' || i > 0).join('\n').replace(/\n{3,}/g, '\n\n');
  });
  async function copy() { try { await navigator.clipboard.writeText(text); copied = true; setTimeout(() => (copied = false), 1600); } catch { /* clipboard unavailable */ } }
  // side-by-side scenarios: keep one result as A, then change the values and compare
  type Snap = { head?: string; rows: [string, string][] };
  const snap = (): Snap => ({ head: calc?.headline ? pv(calc.headline.value) : undefined, rows: (calc?.tables?.[0]?.rows ?? []).filter(r => r.cells.length > 1).slice(0, 8).map(r => [r.cells[0], pv(r.cells[1])] as [string, string]) });
  let kept = $state<Snap | null>(null);
  $effect(() => { void name; kept = null; });
  const now = $derived(scenarios && kept ? snap() : null);
</script>

<div class="pro" data-pro="panel">
  {#if showSource && source}<p class="src" data-pro="source">{source} · checked {checkedText()}</p>{/if}
  <div class="box" data-pro="working">
    <div class="head"><b>How this was worked out</b>
      <button class="cpy" aria-label="Copy the result and how it was worked out" title={copied ? 'Copied' : 'Copy'} onclick={copy}>{#if copied}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></svg>{/if}</button></div>
    {#if calc?.working}
      {#if calc.working.formula}<code>{calc.working.formula}</code>{/if}
      <ol>{#each calc.working.steps as st}<li>{st}</li>{/each}</ol>
    {:else}
      <small class="sub">Inputs used</small>
      <ul class="inputs">{#each inputs as [k, v]}<li><span>{k}</span><b>{v}</b></li>{/each}</ul>
      {#if calc?.headline}<small class="sub">Result</small><p class="res">{calc.headline.label}: <b>{pv(calc.headline.value)}</b></p>{/if}
    {/if}
  </div>
  {#if scenarios && calc}
    <div class="box" data-pro="scenarios">
      <div class="head"><b>Compare scenarios</b>{#if kept}<button class="link" onclick={() => (kept = null)}>Clear</button>{/if}</div>
      {#if !kept}
        <small class="sub">Keep this result as scenario A, then change the values to compare it side by side.</small>
        <button onclick={() => (kept = snap())}>Keep as scenario A</button>
      {:else if now}
        <table><thead><tr><th></th><th>A</th><th>Now</th></tr></thead><tbody>
          {#if kept.head !== undefined}<tr class="strong"><th scope="row">{calc.headline?.label ?? 'Result'}</th><td>{kept.head}</td><td>{now.head}</td></tr>{/if}
          {#each kept.rows as [k, v]}<tr><th scope="row">{k}</th><td>{v}</td><td>{now.rows.find(r => r[0] === k)?.[1] ?? '—'}</td></tr>{/each}
        </tbody></table>
        <button onclick={() => (kept = snap())}>Keep the new result as A</button>
      {/if}
    </div>
  {/if}
  {#if advice}<p class="advice" data-pro="advice">General information only, not financial advice. Rules change and your situation matters, so check with a licensed adviser or the tax office before you decide.</p>{/if}
</div>

<style>
  /* kept to a readable width on wide screens, so each value sits near its label */
  .pro { display: flex; flex-direction: column; gap: 10px; margin: 12px 0 4px; max-width: 760px; }
  .src { margin: 0; font-size: 12px; color: var(--muted); }
  .box { border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; background: var(--surface); }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
  .head b { font-size: 14px; color: var(--ink); }
  .cpy { flex: none; width: 30px; height: 30px; padding: 0; border-radius: var(--r-m, 8px); display: grid; place-items: center; color: var(--accent); background: transparent; border: 1px solid var(--border); cursor: pointer; }
  .cpy svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  code { display: block; background: var(--bg); border-radius: var(--r-m, 8px); padding: 8px 10px; font-size: 13px; margin-bottom: 8px; overflow-wrap: anywhere; white-space: pre-wrap; }
  ol { margin: 0; padding-left: 20px; color: var(--ink-dim); font-size: 13px; line-height: 1.6; }
  .sub { display: block; margin: 4px 0; font-size: 12px; color: var(--muted); }
  /* label and value side by side in two tight columns, not pushed to opposite edges */
  .inputs { list-style: none; margin: 0; padding: 0; font-size: 13px; display: grid; grid-template-columns: minmax(0, max-content) minmax(0, 1fr); column-gap: 20px; }
  .inputs li { display: contents; }
  .inputs li span, .inputs li b { padding: 4px 0; border-bottom: 1px dashed var(--border); }
  .inputs li:last-child span, .inputs li:last-child b { border-bottom: 0; }
  .inputs li span { color: var(--muted); } .inputs li b { overflow-wrap: anywhere; font-weight: 600; font-variant-numeric: tabular-nums; }
  .res { margin: 2px 0 0; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 8px; }
  th, td { padding: 6px 4px; border-bottom: 1px solid var(--border); text-align: right; font-variant-numeric: tabular-nums; }
  th[scope="row"] { text-align: left; font-weight: 500; color: var(--ink-dim); }
  tr.strong td, tr.strong th { font-weight: 700; }
  .box > button { margin-top: 8px; padding: 7px 14px; border-radius: var(--r-m, 8px); border: 1px solid var(--border); background: var(--bg); color: var(--ink); font: inherit; font-size: 13px; cursor: pointer; }
  .box > button:hover { border-color: var(--accent); }
  .link { background: none; border: 0; color: var(--accent); cursor: pointer; padding: 0; }
  .advice { margin: 0; font-size: 12px; color: var(--muted); }
</style>
