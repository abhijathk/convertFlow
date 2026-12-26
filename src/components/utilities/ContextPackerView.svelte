<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { runUtility } from '../../lib/utilities/registry';
  import type { UtilityResult } from '../../lib/utilities/types';
  import { utilitiesState, setToolInput } from '../../stores/utilitiesState';
  import type { ContextPackerResult } from '../../lib/utilities/tools/context-packer';
  import ResultActions from './ResultActions.svelte';
  import FileUploadButton from './FileUploadButton.svelte';
  import EditorSelectionButton from './EditorSelectionButton.svelte';

  interface Props {
    meta: UtilityMeta;
    sendToEditor: (name: string, content: string) => void;
    sendToConvert: (content: string) => void;
    sendToChunk: (content: string) => void;
  }

  let { meta, sendToEditor, sendToConvert, sendToChunk }: Props = $props();

  let toolState = $derived($utilitiesState[meta.id] ?? { primaryInput: '', autoPrefilled: false, prefillSourceFileId: null, prefillTruncated: false });
  let result = $state<UtilityResult | null>(null);
  let running = $state(false);

  let maxTokens = $state(2048);
  let separatorMode = $state<'blank' | 'newline' | 'eos'>('blank');
  let order = $state<'longest-first' | 'preserve'>('longest-first');
  let dropOversize = $state(false);

  const SEP: Record<string, string> = { blank: '\n\n', newline: '\n', eos: '\n<|endoftext|>\n' };

  async function run() {
    running = true;
    result = await runUtility(meta.id, {
      input: toolState.primaryInput,
      options: { maxTokens, separator: SEP[separatorMode], order, dropOversize },
    });
    running = false;
  }

  function handleInput(e: Event) { setToolInput(meta.id, (e.target as HTMLTextAreaElement).value); result = null; }
  function handleUpload(content: string) { setToolInput(meta.id, content); result = null; }
</script>

<div class="input-area">
  <div class="field-label-row">
    <label class="field-label" for="input-{meta.id}">JSONL Input</label>
    <div class="action-buttons">
      <FileUploadButton accept=".jsonl,.txt" onload={handleUpload} />
      <EditorSelectionButton onload={handleUpload} />
    </div>
  </div>
  <textarea
    id="input-{meta.id}"
    class="primary-input"
    value={toolState.primaryInput}
    oninput={handleInput}
    placeholder={'Paste JSONL — chat examples, {"text":…} rows, or instruction/output rows…'}
    spellcheck="false"
    rows="8"
  ></textarea>
</div>

<div class="settings-panel">
  <div class="opt-row">
    <div class="num-field">
      <label class="field-label" for="max-{meta.id}">Max tokens / bin</label>
      <input id="max-{meta.id}" class="num-input" type="number" min="16" step="256" bind:value={maxTokens} oninput={() => (result = null)} />
    </div>
    <div class="select-field">
      <label class="field-label" for="sep-{meta.id}">Separator</label>
      <select id="sep-{meta.id}" class="select-input" bind:value={separatorMode} onchange={() => (result = null)}>
        <option value="blank">Blank line (\n\n)</option>
        <option value="newline">Newline (\n)</option>
        <option value="eos">EOS marker</option>
      </select>
    </div>
    <div class="select-field">
      <label class="field-label" for="order-{meta.id}">Packing order</label>
      <select id="order-{meta.id}" class="select-input" bind:value={order} onchange={() => (result = null)}>
        <option value="longest-first">Longest-first (tighter)</option>
        <option value="preserve">Preserve order</option>
      </select>
    </div>
    <label class="checkbox-field">
      <input type="checkbox" bind:checked={dropOversize} onchange={() => (result = null)} />
      <span class="checkbox-label">Drop over-budget units</span>
    </label>
  </div>
</div>

<div class="run-row">
  <button class="run-btn" onclick={run} disabled={running || !toolState.primaryInput.trim()}>
    {running ? 'Packing…' : 'Pack Examples'}
  </button>
</div>

{#if result}
  {#if result.ok && result.data}
    {@const d = result.data as ContextPackerResult}
    <div class="result-stack">
      <div class="stat-cards">
        <div class="stat-card"><span class="stat-label">Input units</span><span class="stat-value">{d.stats.inputUnits.toLocaleString()}</span></div>
        <div class="stat-card"><span class="stat-label">Packed bins</span><span class="stat-value">{d.stats.outputBins.toLocaleString()}</span></div>
        <div class="stat-card total"><span class="stat-label">Avg fill</span><span class="stat-value">{d.stats.avgFillPct.toFixed(1)}%</span></div>
        <div class="stat-card"><span class="stat-label">Compression</span><span class="stat-value">{d.stats.compressionRatio.toFixed(2)}×</span></div>
      </div>
      {#if d.stats.droppedOversize > 0}
        <p class="note">Dropped {d.stats.droppedOversize} unit{d.stats.droppedOversize === 1 ? '' : 's'} exceeding {maxTokens} tokens.</p>
      {/if}

      <ResultActions
        text={d.packedJsonl}
        showSendToEditor={true}
        showSendToConvert={true}
        showSendToChunk={false}
        editorFileName="packed.jsonl"
        {sendToEditor}
        {sendToConvert}
        {sendToChunk}
      />

      <div class="bins">
        {#each d.bins.slice(0, 50) as bin, i (i)}
          <div class="bin">
            <div class="bin-head">
              <span class="bin-idx">bin {i + 1}</span>
              <span class="bin-meta">{bin.unitCount} unit{bin.unitCount === 1 ? '' : 's'} · ≈{bin.tokens.toLocaleString()}t · lines {bin.sourceLines.slice(0, 8).join(', ')}{bin.sourceLines.length > 8 ? '…' : ''}</span>
            </div>
          </div>
        {/each}
        {#if d.bins.length > 50}<p class="note">…and {d.bins.length - 50} more bins (all included in the export).</p>{/if}
      </div>
    </div>
  {:else if !result.ok}
    <div class="error-panel" role="alert">{result.error ?? 'An error occurred.'}</div>
  {/if}
{/if}

<style>
  .field-label { display: block; font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 6px; }
  .input-area { display: flex; flex-direction: column; }
  .field-label-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
  .field-label-row .field-label { margin-bottom: 0; }
  .action-buttons { display: flex; gap: 6px; }
  .primary-input {
    width: 100%; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 10px 12px; color: var(--ink); font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 12px; resize: vertical; outline: none; box-sizing: border-box; min-height: 120px;
  }
  .primary-input:focus { border-color: var(--accent); }
  .settings-panel { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 12px 14px; }
  .opt-row { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
  .num-field { display: flex; flex-direction: column; width: 130px; }
  .select-field { display: flex; flex-direction: column; min-width: 170px; }
  .checkbox-field { display: flex; align-items: center; gap: 6px; cursor: pointer; padding-bottom: 6px; }
  .checkbox-field input[type='checkbox'] { accent-color: var(--accent); cursor: pointer; width: 13px; height: 13px; margin: 0; }
  .checkbox-label { font-size: 13px; color: var(--ink); }
  .select-input, .num-input {
    background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 5px 8px;
    color: var(--ink); font-family: inherit; font-size: 13px; width: 100%; outline: none; box-sizing: border-box;
  }
  .select-input { cursor: pointer; }
  .select-input:focus, .num-input:focus { border-color: var(--accent); }
  .run-row { display: flex; }
  .run-btn {
    background: var(--accent); border: none; border-radius: var(--r-s, 4px); padding: 7px 20px;
    cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 600; color: var(--accent-ink); transition: opacity 0.1s;
  }
  .run-btn:hover:not(:disabled) { opacity: 0.85; }
  .run-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .result-stack { display: flex; flex-direction: column; gap: 12px; }
  .stat-cards { display: flex; gap: 10px; flex-wrap: wrap; }
  .stat-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 10px 14px; display: flex; flex-direction: column; gap: 2px; min-width: 120px; flex: 1;
  }
  .stat-card.total { border-color: color-mix(in srgb, var(--accent) 45%, transparent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
  .stat-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
  .stat-value { font-size: 20px; font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }
  .note { font-size: 11px; color: var(--muted); margin: 0; }
  .bins { display: flex; flex-direction: column; gap: 4px; }
  .bin { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 6px 10px; }
  .bin-head { display: flex; gap: 10px; align-items: baseline; }
  .bin-idx { font-size: 11px; font-weight: 700; color: var(--ink); }
  .bin-meta { font-size: 11px; color: var(--ink-dim); font-variant-numeric: tabular-nums; }
  .error-panel {
    background: color-mix(in srgb, #ef4444 12%, transparent); border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    border-radius: var(--r-s, 4px); padding: 10px 14px; font-size: 13px; color: var(--ink);
  }
</style>
