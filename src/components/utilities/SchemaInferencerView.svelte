<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { runUtility } from '../../lib/utilities/registry';
  import type { UtilityResult } from '../../lib/utilities/types';
  import { utilitiesState, setToolInput } from '../../stores/utilitiesState';
  import type { SchemaInferResult } from '../../lib/utilities/tools/schema-inferencer';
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

  async function run() {
    running = true;
    result = await runUtility(meta.id, { input: toolState.primaryInput });
    running = false;
  }

  function handleInput(e: Event) { setToolInput(meta.id, (e.target as HTMLTextAreaElement).value); result = null; }
  function handleUpload(content: string) { setToolInput(meta.id, content); result = null; }
</script>

<div class="input-area">
  <div class="field-label-row">
    <label class="field-label" for="input-{meta.id}">JSONL or JSON array</label>
    <div class="action-buttons">
      <FileUploadButton accept=".jsonl,.json,.txt" onload={handleUpload} />
      <EditorSelectionButton onload={handleUpload} />
    </div>
  </div>
  <textarea
    id="input-{meta.id}"
    class="primary-input"
    value={toolState.primaryInput}
    oninput={handleInput}
    placeholder="Paste JSONL (one object per line) or a JSON array of records…"
    spellcheck="false"
    rows="8"
  ></textarea>
</div>

<div class="run-row">
  <button class="run-btn" onclick={run} disabled={running || !toolState.primaryInput.trim()}>
    {running ? 'Inferring…' : 'Infer Schema'}
  </button>
</div>

{#if result}
  {#if result.ok && result.data}
    {@const d = result.data as SchemaInferResult}
    <div class="result-stack">
      <div class="count-chips">
        <span class="chip">{d.recordCount.toLocaleString()} record{d.recordCount === 1 ? '' : 's'}</span>
        <span class="chip">{d.topLevelKeys} top-level key{d.topLevelKeys === 1 ? '' : 's'}</span>
        {#if d.invalidLines > 0}<span class="chip warn">{d.invalidLines} invalid line{d.invalidLines === 1 ? '' : 's'} skipped</span>{/if}
      </div>
      <pre class="schema"><code>{d.schemaJson}</code></pre>
      <ResultActions
        text={d.schemaJson}
        showSendToEditor={true}
        showSendToConvert={false}
        showSendToChunk={false}
        editorFileName="schema.json"
        {sendToEditor}
        {sendToConvert}
        {sendToChunk}
      />
    </div>
  {:else if !result.ok}
    <div class="error-panel" role="alert">{result.error ?? 'An error occurred.'}</div>
  {/if}
{/if}

<style>
  .field-label { display: block; font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
  .input-area { display: flex; flex-direction: column; }
  .field-label-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
  .action-buttons { display: flex; gap: 6px; }
  .primary-input {
    width: 100%; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 10px 12px; color: var(--ink); font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 12px; resize: vertical; outline: none; box-sizing: border-box; min-height: 120px;
  }
  .primary-input:focus { border-color: var(--accent); }
  .run-row { display: flex; }
  .run-btn {
    background: var(--accent); border: none; border-radius: var(--r-s, 4px); padding: 7px 20px;
    cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 600; color: var(--accent-ink); transition: opacity 0.1s;
  }
  .run-btn:hover:not(:disabled) { opacity: 0.85; }
  .run-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .result-stack { display: flex; flex-direction: column; gap: 10px; }
  .count-chips { display: flex; gap: 8px; flex-wrap: wrap; }
  .chip {
    font-size: 12px; color: var(--ink-dim); background: var(--surface);
    border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 2px 10px; font-variant-numeric: tabular-nums;
  }
  .chip.warn { color: var(--warn, #f59e0b); border-color: color-mix(in srgb, var(--warn, #f59e0b) 40%, transparent); }
  .schema {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 12px 14px; margin: 0; overflow: auto; max-height: 520px;
  }
  .schema code {
    font-family: var(--font-mono, ui-monospace, monospace); font-size: 12px; line-height: 1.6;
    color: var(--ink); white-space: pre;
  }
  .error-panel {
    background: color-mix(in srgb, #ef4444 12%, transparent); border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    border-radius: var(--r-s, 4px); padding: 10px 14px; font-size: 13px; color: var(--ink);
  }
</style>
