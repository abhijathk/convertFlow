<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { runUtility } from '../../lib/utilities/registry';
  import type { UtilityResult } from '../../lib/utilities/types';
  import { utilitiesState, setToolInput } from '../../stores/utilitiesState';
  import type { BatchApiResult, BatchEndpoint } from '../../lib/utilities/tools/batch-api';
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

  let endpoint = $state<BatchEndpoint>('/v1/chat/completions');
  let model = $state('gpt-4.1');
  let idPrefix = $state('request');
  let temperature = $state(0.7);
  let maxTokens = $state(1024);

  const DEFAULT_MODEL: Record<BatchEndpoint, string> = {
    '/v1/chat/completions': 'gpt-4.1',
    '/v1/responses': 'gpt-4.1',
    '/v1/embeddings': 'text-embedding-3-small',
  };
  function onEndpointChange() { model = DEFAULT_MODEL[endpoint]; result = null; }

  async function run() {
    running = true;
    result = await runUtility(meta.id, {
      input: toolState.primaryInput,
      options: { endpoint, model, idPrefix, temperature, maxTokens },
    });
    running = false;
  }

  function handleInput(e: Event) { setToolInput(meta.id, (e.target as HTMLTextAreaElement).value); result = null; }
  function handleUpload(content: string) { setToolInput(meta.id, content); result = null; }
</script>

<div class="input-area">
  <div class="field-label-row">
    <label class="field-label" for="input-{meta.id}">Chat JSONL Input</label>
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
    placeholder="Paste chat JSONL — one messages example per line…"
    spellcheck="false"
    rows="8"
  ></textarea>
</div>

<div class="settings-panel">
  <div class="opt-row">
    <div class="select-field">
      <label class="field-label" for="ep-{meta.id}">Endpoint</label>
      <select id="ep-{meta.id}" class="select-input" bind:value={endpoint} onchange={onEndpointChange}>
        <option value="/v1/chat/completions">/v1/chat/completions</option>
        <option value="/v1/responses">/v1/responses</option>
        <option value="/v1/embeddings">/v1/embeddings</option>
      </select>
    </div>
    <div class="text-field">
      <label class="field-label" for="model-{meta.id}">Model</label>
      <input id="model-{meta.id}" class="text-input" type="text" bind:value={model} oninput={() => (result = null)} />
    </div>
    <div class="text-field narrow">
      <label class="field-label" for="pfx-{meta.id}">custom_id prefix</label>
      <input id="pfx-{meta.id}" class="text-input" type="text" bind:value={idPrefix} oninput={() => (result = null)} />
    </div>
    {#if endpoint !== '/v1/embeddings'}
      <div class="num-field">
        <label class="field-label" for="temp-{meta.id}">Temp</label>
        <input id="temp-{meta.id}" class="num-input" type="number" min="0" max="2" step="0.1" bind:value={temperature} oninput={() => (result = null)} />
      </div>
      <div class="num-field">
        <label class="field-label" for="max-{meta.id}">Max tokens</label>
        <input id="max-{meta.id}" class="num-input" type="number" min="1" step="128" bind:value={maxTokens} oninput={() => (result = null)} />
      </div>
    {/if}
  </div>
</div>

<div class="run-row">
  <button class="run-btn" onclick={run} disabled={running || !toolState.primaryInput.trim()}>
    {running ? 'Wrapping…' : 'Wrap for Batch API'}
  </button>
</div>

{#if result}
  {#if result.ok && result.data}
    {@const d = result.data as BatchApiResult}
    <div class="result-stack">
      <div class="count-chips">
        <span class="chip ok">{d.count.toLocaleString()} request{d.count === 1 ? '' : 's'}</span>
        {#if d.skipped > 0}<span class="chip warn">{d.skipped} skipped</span>{/if}
        <span class="chip">{d.endpoint}</span>
        <span class="chip">{d.model}</span>
      </div>
      <ResultActions
        text={d.jsonl}
        showSendToEditor={true}
        showSendToConvert={false}
        showSendToChunk={false}
        editorFileName="batch_input.jsonl"
        {sendToEditor}
        {sendToConvert}
        {sendToChunk}
      />
      <div class="sample-block">
        <span class="sample-label">First line preview</span>
        <pre class="code"><code>{d.sample}</code></pre>
      </div>
      <p class="note">Upload the result to OpenAI with the Files API (purpose="batch"), then create a batch job. The API key never leaves your machine here.</p>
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
  .select-field { display: flex; flex-direction: column; min-width: 190px; }
  .text-field { display: flex; flex-direction: column; flex: 1; min-width: 150px; }
  .text-field.narrow { flex: 0 0 auto; width: 150px; }
  .num-field { display: flex; flex-direction: column; width: 100px; }
  .select-input, .num-input, .text-input {
    background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 5px 8px;
    color: var(--ink); font-family: inherit; font-size: 13px; width: 100%; outline: none; box-sizing: border-box;
  }
  .select-input { cursor: pointer; }
  .select-input:focus, .num-input:focus, .text-input:focus { border-color: var(--accent); }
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
  .chip.ok { color: var(--ok, #22c55e); border-color: color-mix(in srgb, var(--ok, #22c55e) 35%, transparent); font-weight: 600; }
  .chip.warn { color: var(--warn, #f59e0b); border-color: color-mix(in srgb, var(--warn, #f59e0b) 40%, transparent); }
  .sample-block { display: flex; flex-direction: column; gap: 4px; }
  .sample-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
  .code { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 12px 14px; margin: 0; overflow: auto; max-height: 260px; }
  .code code { font-family: var(--font-mono, ui-monospace, monospace); font-size: 12px; line-height: 1.6; color: var(--ink); white-space: pre; }
  .note { font-size: 11px; color: var(--muted); margin: 0; }
  .error-panel {
    background: color-mix(in srgb, #ef4444 12%, transparent); border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    border-radius: var(--r-s, 4px); padding: 10px 14px; font-size: 13px; color: var(--ink);
  }
</style>
