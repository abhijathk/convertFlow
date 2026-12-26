<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { runUtility } from '../../lib/utilities/registry';
  import type { UtilityResult } from '../../lib/utilities/types';
  import { utilitiesState, setToolInput } from '../../stores/utilitiesState';
  import type { DatasetDiffResult } from '../../lib/utilities/tools/dataset-diff';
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
  let inputB = $state('');
  let result = $state<UtilityResult | null>(null);
  let running = $state(false);

  async function run() {
    running = true;
    result = await runUtility(meta.id, {
      input: toolState.primaryInput,
      options: { inputB },
    });
    running = false;
  }

  function handleInputA(e: Event) {
    setToolInput(meta.id, (e.target as HTMLTextAreaElement).value);
    result = null;
  }

  function handleUploadA(content: string, _filename: string, _truncated: boolean) {
    setToolInput(meta.id, content);
    result = null;
  }

  function handleUploadB(content: string, _filename: string, _truncated: boolean) {
    inputB = content;
    result = null;
  }
</script>

<div class="diff-inputs">
  <div class="input-area">
    <div class="field-label-row">
      <label class="field-label" for="input-{meta.id}">Before (A)</label>
      <div class="action-buttons">
        <FileUploadButton accept=".jsonl,.json,.txt" onload={handleUploadA} />
        <EditorSelectionButton onload={handleUploadA} />
      </div>
    </div>
    <textarea
      id="input-{meta.id}"
      class="primary-input"
      value={toolState.primaryInput}
      oninput={handleInputA}
      placeholder="Paste the original JSONL here…"
      spellcheck="false"
      rows="8"
    ></textarea>
  </div>

  <div class="input-area">
    <div class="field-label-row">
      <label class="field-label" for="inputb-{meta.id}">After (B)</label>
      <div class="action-buttons">
        <FileUploadButton accept=".jsonl,.json,.txt" onload={handleUploadB} />
      </div>
    </div>
    <textarea
      id="inputb-{meta.id}"
      class="primary-input"
      bind:value={inputB}
      oninput={() => (result = null)}
      placeholder="Paste the updated JSONL here…"
      spellcheck="false"
      rows="8"
    ></textarea>
  </div>
</div>

<div class="run-row">
  <button class="run-btn" onclick={run} disabled={running || (!toolState.primaryInput.trim() && !inputB.trim())}>
    {running ? 'Comparing…' : 'Compare Datasets'}
  </button>
</div>

{#if result}
  {#if result.ok && result.data}
    {@const d = result.data as DatasetDiffResult}
    <div class="result-stack">
      <div class="count-chips">
        <span class="chip neutral">{d.counts.a} → {d.counts.b} examples</span>
        <span class="chip ok">{d.counts.unchanged} unchanged</span>
        <span class="chip add" class:dim={d.counts.added === 0}>+{d.counts.added} added</span>
        <span class="chip del" class:dim={d.counts.removed === 0}>−{d.counts.removed} removed</span>
        <span class="chip mod" class:dim={d.counts.modified === 0}>~{d.counts.modified} modified</span>
      </div>
      {#if d.invalidA + d.invalidB > 0}
        <p class="invalid-note">⚠ {d.invalidA + d.invalidB} unparseable line{d.invalidA + d.invalidB === 1 ? '' : 's'} compared as raw text ({d.invalidA} in A, {d.invalidB} in B).</p>
      {/if}

      {#if d.modified.length > 0}
        <div class="diff-section">
          <span class="section-title mod-title">Modified ({d.counts.modified})</span>
          {#each d.modified as m (m.lineA + '-' + m.lineB)}
            <div class="mod-pair">
              <div class="diff-line del-line"><span class="line-num">A:{m.lineA}</span><code>{m.previewA}</code></div>
              <div class="diff-line add-line"><span class="line-num">B:{m.lineB}</span><code>{m.previewB}</code></div>
            </div>
          {/each}
        </div>
      {/if}

      {#if d.added.length > 0}
        <div class="diff-section">
          <div class="section-head">
            <span class="section-title add-title">Added ({d.counts.added})</span>
            <ResultActions
              text={d.addedJsonl}
              showSendToEditor={true}
              showSendToConvert={true}
              showSendToChunk={false}
              editorFileName="added.jsonl"
              {sendToEditor}
              {sendToConvert}
              {sendToChunk}
            />
          </div>
          {#each d.added as e (e.line)}
            <div class="diff-line add-line"><span class="line-num">B:{e.line}</span><code>{e.preview}</code></div>
          {/each}
        </div>
      {/if}

      {#if d.removed.length > 0}
        <div class="diff-section">
          <div class="section-head">
            <span class="section-title del-title">Removed ({d.counts.removed})</span>
            <ResultActions
              text={d.removedJsonl}
              showSendToEditor={true}
              showSendToConvert={true}
              showSendToChunk={false}
              editorFileName="removed.jsonl"
              {sendToEditor}
              {sendToConvert}
              {sendToChunk}
            />
          </div>
          {#each d.removed as e (e.line)}
            <div class="diff-line del-line"><span class="line-num">A:{e.line}</span><code>{e.preview}</code></div>
          {/each}
        </div>
      {/if}

      {#if d.counts.added + d.counts.removed + d.counts.modified === 0}
        <p class="no-changes">No changes — both datasets contain the same examples (formatting differences ignored).</p>
      {/if}

      {#if d.counts.added > d.added.length || d.counts.removed > d.removed.length || d.counts.modified > d.modified.length}
        <p class="invalid-note">Showing first 500 entries per section — export lists above contain everything.</p>
      {/if}
    </div>
  {:else if !result.ok}
    <div class="error-panel" role="alert">{result.error ?? 'An error occurred.'}</div>
  {/if}
{/if}

<style>
  .field-label {
    display: block;
    font-size: 11px;
    font-weight: 700;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .diff-inputs { display: flex; gap: 12px; flex-wrap: wrap; }
  .input-area { display: flex; flex-direction: column; flex: 1; min-width: 280px; }
  .field-label-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
  .action-buttons { display: flex; gap: 6px; }
  .primary-input {
    width: 100%;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 4px);
    padding: 10px 12px;
    color: var(--ink);
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 12px;
    resize: vertical;
    outline: none;
    box-sizing: border-box;
    min-height: 120px;
  }
  .primary-input:focus { border-color: var(--accent); }
  .run-row { display: flex; }
  .run-btn {
    background: var(--accent);
    border: none;
    border-radius: var(--r-s, 4px);
    padding: 7px 20px;
    cursor: pointer;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    color: var(--accent-ink);
    transition: opacity 0.1s;
  }
  .run-btn:hover:not(:disabled) { opacity: 0.85; }
  .run-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .result-stack { display: flex; flex-direction: column; gap: 12px; }
  .count-chips { display: flex; gap: 8px; flex-wrap: wrap; }
  .chip {
    font-size: 12px;
    font-weight: 600;
    border-radius: var(--r-s, 3px);
    padding: 3px 10px;
    font-variant-numeric: tabular-nums;
  }
  .chip.dim { opacity: 0.45; }
  .chip.neutral { background: var(--surface); border: 1px solid var(--border); color: var(--ink-dim); }
  .chip.ok  { background: color-mix(in srgb, var(--ok, #22c55e) 10%, transparent); border: 1px solid color-mix(in srgb, var(--ok, #22c55e) 30%, transparent); color: var(--ok, #22c55e); }
  .chip.add { background: color-mix(in srgb, var(--ok, #22c55e) 10%, transparent); border: 1px solid color-mix(in srgb, var(--ok, #22c55e) 30%, transparent); color: var(--ok, #22c55e); }
  .chip.del { background: color-mix(in srgb, #ef4444 10%, transparent); border: 1px solid color-mix(in srgb, #ef4444 30%, transparent); color: #ef4444; }
  .chip.mod { background: color-mix(in srgb, var(--warn, #f59e0b) 10%, transparent); border: 1px solid color-mix(in srgb, var(--warn, #f59e0b) 30%, transparent); color: var(--warn, #f59e0b); }
  .invalid-note { font-size: 11px; color: var(--muted); margin: 0; }
  .diff-section {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 4px);
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .section-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 4px; }
  .section-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .add-title { color: var(--ok, #22c55e); }
  .del-title { color: #ef4444; }
  .mod-title { color: var(--warn, #f59e0b); }
  .mod-pair { display: flex; flex-direction: column; gap: 2px; padding: 4px 0; border-bottom: 1px solid color-mix(in srgb, var(--border) 50%, transparent); }
  .mod-pair:last-child { border-bottom: none; }
  .diff-line {
    display: flex;
    gap: 8px;
    align-items: baseline;
    font-size: 11px;
    padding: 2px 6px;
    border-radius: var(--r-s, 3px);
    overflow: hidden;
  }
  .diff-line code {
    font-family: var(--font-mono, ui-monospace, monospace);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--ink-dim);
  }
  .add-line { background: color-mix(in srgb, var(--ok, #22c55e) 6%, transparent); }
  .del-line { background: color-mix(in srgb, #ef4444 6%, transparent); }
  .line-num {
    flex-shrink: 0;
    font-size: 10px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    min-width: 44px;
  }
  .no-changes { font-size: 13px; color: var(--ok, #22c55e); margin: 0; }
  .error-panel {
    background: color-mix(in srgb, #ef4444 12%, transparent);
    border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    border-radius: var(--r-s, 4px);
    padding: 10px 14px;
    font-size: 13px;
    color: var(--ink);
  }
</style>
