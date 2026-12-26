<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { runUtility } from '../../lib/utilities/registry';
  import type { UtilityResult } from '../../lib/utilities/types';
  import { utilitiesState, setToolInput } from '../../stores/utilitiesState';
  import type { ChatTemplateResult, RenderedTemplate } from '../../lib/utilities/tools/chat-template';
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
  let activeTpl = $state(0);

  const SAMPLE = JSON.stringify({
    messages: [
      { role: 'system', content: 'You are a helpful assistant.' },
      { role: 'user', content: 'What is the capital of France?' },
      { role: 'assistant', content: 'The capital of France is Paris.' },
      { role: 'user', content: 'And of Japan?' },
    ],
  }, null, 2);

  async function run() {
    running = true;
    result = await runUtility(meta.id, { input: toolState.primaryInput });
    running = false;
    activeTpl = 0;
  }

  function handleInput(e: Event) { setToolInput(meta.id, (e.target as HTMLTextAreaElement).value); result = null; }
  function handleUpload(content: string) { setToolInput(meta.id, content); result = null; }
  function loadSample() { setToolInput(meta.id, SAMPLE); result = null; }
</script>

<div class="input-area">
  <div class="field-label-row">
    <label class="field-label" for="input-{meta.id}">Messages (JSON)</label>
    <div class="action-buttons">
      <button class="mini-btn" onclick={loadSample}>Load sample</button>
      <FileUploadButton accept=".json,.jsonl,.txt" onload={handleUpload} />
      <EditorSelectionButton onload={handleUpload} />
    </div>
  </div>
  <textarea
    id="input-{meta.id}"
    class="primary-input"
    value={toolState.primaryInput}
    oninput={handleInput}
    placeholder={'[{"role":"system","content":"…"},{"role":"user","content":"…"}]  — or a full {"messages":[…]} object'}
    spellcheck="false"
    rows="8"
  ></textarea>
</div>

<div class="run-row">
  <button class="run-btn" onclick={run} disabled={running || !toolState.primaryInput.trim()}>
    {running ? 'Rendering…' : 'Render Templates'}
  </button>
</div>

{#if result}
  {#if result.ok && result.data}
    {@const d = result.data as ChatTemplateResult}
    {@const tpl = d.templates[activeTpl] as RenderedTemplate}
    <div class="result-stack">
      <div class="tpl-tabs" role="tablist">
        {#each d.templates as t, i (t.id)}
          <button class="tpl-tab" class:active={i === activeTpl} role="tab" aria-selected={i === activeTpl} onclick={() => (activeTpl = i)}>
            {t.name}
          </button>
        {/each}
      </div>

      <div class="tpl-meta">
        <span class="tok-badge">≈{tpl.approxTokens.toLocaleString()} tokens</span>
        <span class="tok-badge muted">{d.messageCount} message{d.messageCount === 1 ? '' : 's'}</span>
        {#if tpl.note}<span class="tpl-note">{tpl.note}</span>{/if}
      </div>

      <pre class="rendered"><code>{#each tpl.segments as seg}{#if seg.type === 'special'}<span class="special">{seg.value}</span>{:else}{seg.value}{/if}{/each}</code></pre>

      <ResultActions
        text={tpl.text}
        showSendToEditor={true}
        showSendToConvert={false}
        showSendToChunk={false}
        editorFileName="{tpl.id}-prompt.txt"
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
  .field-label-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px; flex-wrap: wrap; }
  .action-buttons { display: flex; gap: 6px; }
  .mini-btn {
    background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 4px 10px; cursor: pointer; font-family: inherit; font-size: 11px; color: var(--ink-dim);
  }
  .mini-btn:hover { border-color: var(--accent); color: var(--ink); }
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
  .tpl-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
  .tpl-tab {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 5px 12px; cursor: pointer; font-family: inherit; font-size: 12px; color: var(--ink-dim);
  }
  .tpl-tab:hover { border-color: var(--accent); }
  .tpl-tab.active { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--ink); border-color: var(--accent); font-weight: 600; }
  .tpl-meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .tok-badge {
    font-size: 11px; color: var(--ink-dim); background: color-mix(in srgb, var(--accent) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent); border-radius: var(--r-s, 3px); padding: 1px 8px; font-variant-numeric: tabular-nums;
  }
  .tok-badge.muted { background: var(--surface); border-color: var(--border); }
  .tpl-note { font-size: 11px; color: var(--muted); font-style: italic; }
  .rendered {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 12px 14px; margin: 0; overflow-x: auto; max-height: 460px; overflow-y: auto;
  }
  .rendered code {
    font-family: var(--font-mono, ui-monospace, monospace); font-size: 12px; line-height: 1.6;
    color: var(--ink); white-space: pre-wrap; word-break: break-word;
  }
  .rendered .special {
    color: var(--accent); font-weight: 700;
    background: color-mix(in srgb, var(--accent) 12%, transparent); border-radius: 2px; padding: 0 2px;
  }
  .error-panel {
    background: color-mix(in srgb, #ef4444 12%, transparent); border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    border-radius: var(--r-s, 4px); padding: 10px 14px; font-size: 13px; color: var(--ink);
  }
</style>
