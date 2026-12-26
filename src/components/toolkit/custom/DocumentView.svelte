<script lang="ts">
  import type { ToolDef } from '../../../lib/toolkit/types';
  import { saveFile } from '../../../lib/save-file';
  import { DOC_KINDS, defaultSpec, totals, moneyFmt, validateSpec, renderDocPdf, docCsv, unsupportedChars, type DocSpec } from '../../../lib/toolkit/doc-core';

  let { def }: { def: ToolDef } = $props();
  // One tool, nine document types: remember which one was open last.
  const TYPE_KEY = 'dataprep:toolkit-doc-type';
  let kindId = $state((() => { try { const v = localStorage.getItem(TYPE_KEY); return v && DOC_KINDS[v] ? v : 'invoice-generator'; } catch { return 'invoice-generator'; } })());
  const kind = $derived(DOC_KINDS[kindId]);
  const KEY = 'dataprep:toolkit-doc:';

  function load(id: string): DocSpec {
    try { const raw = localStorage.getItem(KEY + id); if (raw) return { ...defaultSpec(id), ...JSON.parse(raw) }; } catch { /* ignore */ }
    return defaultSpec(id);
  }
  let spec = $state<DocSpec>(defaultSpec('invoice-generator'));
  let problems = $state<string[]>([]);
  let busy = $state(false);

  $effect(() => { spec = load(kindId); problems = []; try { localStorage.setItem(TYPE_KEY, kindId); } catch { /* ignore */ } });
  $effect(() => { try { localStorage.setItem(KEY + kindId, JSON.stringify($state.snapshot(spec))); } catch { /* ignore */ } });

  const t = $derived(totals(spec));
  // Characters no embeddable font can draw (e.g. Chinese, Arabic, Devanagari) — warn before the PDF prints them as “?”.
  const missing = $derived(unsupportedChars(spec));
  const money = (n: number) => moneyFmt(n, spec.currency || 'USD');
  const CURRENCIES = ['USD', 'EUR', 'GBP', 'AUD', 'CAD', 'NZD', 'INR', 'JPY', 'CNY', 'SGD', 'AED', 'ZAR', 'BRL', 'MXN', 'CHF', 'SEK'];

  function addItem() { spec.items.push({ desc: '', qty: 1, rate: 0 }); }
  function removeItem(i: number) { spec.items.splice(i, 1); }
  function save(name: string, blob: Blob) { void saveFile(name, blob); }
  async function pdf() {
    problems = validateSpec($state.snapshot(spec) as DocSpec);
    if (problems.length) return;
    busy = true;
    try { save(`${kind.title.toLowerCase().replace(/ /g, '-')}-${spec.number}.pdf`, new Blob([(await renderDocPdf($state.snapshot(spec) as DocSpec)) as BlobPart], { type: 'application/pdf' })); }
    finally { busy = false; }
  }
  function csv() { save(`${spec.number}.csv`, new Blob([docCsv($state.snapshot(spec) as DocSpec)], { type: 'text/csv' })); }
  function next() { const m = spec.number.match(/^(.*?)(\d+)$/); if (m) spec.number = m[1] + String(+m[2] + 1).padStart(m[2].length, '0'); }
</script>

<div class="doc">
  <label class="f">Document type<select bind:value={kindId} aria-label="Document type">{#each Object.values(DOC_KINDS) as k}<option value={k.id}>{k.title[0] + k.title.slice(1).toLowerCase()}</option>{/each}</select></label>
  <div class="grid">
    <label class="f">{kind.numberLabel}<span class="row"><input type="text" bind:value={spec.number} /><button class="link" onclick={next}>next</button></span></label>
    <label class="f">Date<input type="date" bind:value={spec.date} /></label>
    {#if kind.hasDue}<label class="f">{kindId === 'quote-generator' ? 'Valid until' : kindId === 'purchase-order' ? 'Deliver by' : 'Due date'}<input type="date" bind:value={spec.due} /></label>{/if}
    <label class="f">Currency<select bind:value={spec.currency}>{#each CURRENCIES as c}<option>{c}</option>{/each}</select></label>
    <label class="f">Reference (optional)<input type="text" bind:value={spec.reference} /></label>
  </div>
  <div class="grid two">
    <label class="f">{kind.party[0]}<textarea rows="5" bind:value={spec.from}></textarea></label>
    <label class="f">{kind.party[1]}<textarea rows="5" bind:value={spec.to}></textarea></label>
    {#if kind.ship}<label class="f">Ship to (optional)<textarea rows="3" bind:value={spec.shipTo}></textarea></label>{/if}
  </div>

  <div class="tw"><table class="items">
    <thead><tr><th>Description</th>{#if kind.extraCol}<th>{kind.extraCol}</th>{/if}<th class="n">{kind.unitLabel ?? 'Qty'}</th>{#if kind.hasRates}<th class="n">Price</th><th class="n">Amount</th>{/if}<th></th></tr></thead>
    <tbody>
      {#each spec.items as it, i (i)}
        <tr>
          <td class="desc" data-l="Description"><input type="text" bind:value={it.desc} aria-label="Description {i + 1}" /></td>
          {#if kind.extraCol}<td class="extra" data-l={kind.extraCol}><input type="text" bind:value={it.extra} aria-label="{kind.extraCol} {i + 1}" /></td>{/if}
          <td class="n" data-l={kind.unitLabel ?? 'Qty'}><input type="number" min="0" step="any" bind:value={it.qty} aria-label="Quantity {i + 1}" /></td>
          {#if kind.hasRates}<td class="n" data-l="Price"><input type="number" step="any" bind:value={it.rate} aria-label="Price {i + 1}" /></td><td class="n amt" data-l="Amount">{money(t.lines[i] ?? 0)}</td>{/if}
          <td class="rm"><button class="x" onclick={() => removeItem(i)} aria-label="Remove line {i + 1}">×</button></td>
        </tr>
      {/each}
    </tbody>
  </table></div>
  <div><button onclick={addItem}>+ Add line</button></div>

  {#if kind.hasTotals}
    <div class="totals">
      <div class="opts">
        <label class="f s">Tax %<input type="number" min="0" max="100" step="any" bind:value={spec.taxPct} /></label>
        <label class="f s">Discount %<input type="number" min="0" max="100" step="any" bind:value={spec.discountPct} /></label>
        <label class="f s">Shipping<input type="number" min="0" step="any" bind:value={spec.shipping} /></label>
        {#if kind.paid}<label class="f s">Amount paid<input type="number" min="0" step="any" bind:value={spec.paid} /></label>{/if}
      </div>
      <dl>
        <div><dt>Subtotal</dt><dd>{money(t.sub)}</dd></div>
        {#if spec.discountPct}<div><dt>Discount</dt><dd>−{money(t.disc)}</dd></div>{/if}
        {#if spec.taxPct}<div><dt>Tax</dt><dd>{money(t.tax)}</dd></div>{/if}
        {#if spec.shipping}<div><dt>Shipping</dt><dd>{money(t.shipping)}</dd></div>{/if}
        <div class="tot"><dt>Total</dt><dd>{money(t.total)}</dd></div>
        {#if kind.paid && spec.paid}<div class="tot"><dt>Balance due</dt><dd>{money(t.due)}</dd></div>{/if}
      </dl>
    </div>
  {/if}

  <div class="grid two">
    <label class="f">Notes<textarea rows="3" bind:value={spec.notes}></textarea></label>
    <label class="f">Terms<textarea rows="3" bind:value={spec.terms}></textarea></label>
  </div>

  {#if missing.length}<div class="warn" role="status">The PDF font covers Latin, Greek and Cyrillic scripts (and all currency symbols). These characters can’t be drawn and will show as “?”: <b>{missing.slice(0, 20).join(' ')}</b>{missing.length > 20 ? ' …' : ''}. Use a transliteration, or print the on-screen preview to PDF from your browser instead.</div>{/if}
  {#if problems.length}<div class="error" role="alert">{#each problems as p}<div>{p}</div>{/each}</div>{/if}
  <div class="actions">
    <button class="primary" onclick={pdf} disabled={busy}>{busy ? 'Building…' : 'Download PDF'}</button>
    <button onclick={csv}>Download CSV</button>
    <button onclick={() => window.print()}>Print</button>
    <button class="link" onclick={() => { spec = defaultSpec(kindId); }}>reset form</button>
  </div>
</div>

<style>
  .warn { border: 1px solid color-mix(in srgb, var(--warn) 50%, var(--border)); background: color-mix(in srgb, var(--warn) 10%, transparent); color: var(--ink); border-radius: var(--r-m, 6px); padding: 10px 12px; font-size: 13px; line-height: 1.5; }
  .doc { display: flex; flex-direction: column; gap: 14px; }
  .doc > .f { max-width: 280px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
  .grid.two { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
  .f { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
  .f.s { width: 110px; }
  .row { display: flex; gap: 8px; align-items: center; }
  input, select, textarea { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 7px 9px; width: 100%; box-sizing: border-box; }
  textarea { resize: vertical; line-height: 1.45; }
  input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .tw { overflow-x: auto; } .items { width: 100%; min-width: 560px; border-collapse: collapse; }
  .items th { text-align: left; font-size: 11px; color: var(--muted); padding: 4px 6px; border-bottom: 1px solid var(--border); font-weight: 600; }
  .items td { padding: 4px 6px; border-bottom: 1px solid var(--border); }
  .n { text-align: right; width: 90px; } .n input { text-align: right; }
  .amt { font-variant-numeric: tabular-nums; color: var(--ink-dim); white-space: nowrap; width: 110px; }
  /* on a phone each line is a small card: the description across the top, then quantity, price and amount side by side */
  @media (max-width: 560px) {
    .items { min-width: 0; }
    .items thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .items tbody tr { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: 6px 8px; align-items: end; padding: 10px 0; border-bottom: 1px solid var(--border); }
    .items td { display: flex; flex-direction: column; gap: 3px; padding: 0; border: 0; width: auto; min-width: 0; }
    .items td[data-l]::before { content: attr(data-l); font-size: 11px; color: var(--muted); text-align: left; }
    .items td.desc, .items td.extra { grid-column: 1 / 4; }
    .items td.rm { grid-column: 4; grid-row: 1; align-self: center; }
    .items td.amt { justify-content: flex-end; padding-bottom: 7px; text-align: right; }
    .items td.amt::before { text-align: right; }
  }
  .x { background: none; border: 0; color: var(--muted); font-size: 18px; cursor: pointer; padding: 0 6px; }
  .x:hover { color: var(--err); }
  .totals { display: flex; justify-content: space-between; gap: 20px; flex-wrap: wrap; align-items: flex-start; }
  .opts { display: flex; gap: 10px; flex-wrap: wrap; }
  dl { margin: 0; min-width: 240px; } dl div { display: flex; justify-content: space-between; gap: 24px; padding: 3px 0; font-size: 13px; color: var(--ink-dim); }
  dd { margin: 0; font-variant-numeric: tabular-nums; color: var(--ink); } .tot { border-top: 1px solid var(--border); font-weight: 700; margin-top: 4px; padding-top: 6px; } .tot dd, .tot dt { color: var(--ink); }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; }
  button:hover { border-color: var(--accent); }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  button.link { all: unset; color: var(--ink-dim); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; font-size: 12px; }
  .actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 12px; font-size: 13px; }
</style>
