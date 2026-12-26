<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { runUtility } from '../../lib/utilities/registry';
  import type { UtilityResult } from '../../lib/utilities/types';
  import type { ApiRequestResult, Provider } from '../../lib/utilities/tools/api-request-builder';
  import ResultActions from './ResultActions.svelte';

  interface Props {
    meta: UtilityMeta;
    sendToEditor: (name: string, content: string) => void;
    sendToConvert: (content: string) => void;
    sendToChunk: (content: string) => void;
  }

  let { meta, sendToEditor, sendToConvert, sendToChunk }: Props = $props();

  let result = $state<UtilityResult | null>(null);
  let running = $state(false);

  let provider = $state<Provider>('openai');
  let model = $state('gpt-6.2-sol');
  let system = $state('You are a helpful assistant.');
  let userMessage = $state('');
  let temperature = $state(0.7);
  let maxTokens = $state(1024);
  let activeLang = $state<'curl' | 'python' | 'typescript'>('curl');

  const DEFAULT_MODEL: Record<Provider, string> = { openai: 'gpt-6.2-sol', anthropic: 'claude-sonnet-5-5' };

  function onProviderChange() {
    model = DEFAULT_MODEL[provider];
    result = null;
  }

  async function run() {
    running = true;
    result = await runUtility(meta.id, {
      input: userMessage,
      options: { provider, model, system, userMessage, temperature, maxTokens },
    });
    running = false;
  }

  const LANGS: { id: 'curl' | 'python' | 'typescript'; label: string }[] = [
    { id: 'curl', label: 'curl' },
    { id: 'python', label: 'Python' },
    { id: 'typescript', label: 'TypeScript' },
  ];

  function snippet(d: ApiRequestResult): string {
    return activeLang === 'curl' ? d.curl : activeLang === 'python' ? d.python : d.typescript;
  }
  function fmtCost(c: number | null): string {
    if (c == null) return '—';
    return c < 0.01 ? '$' + c.toFixed(5) : '$' + c.toFixed(4);
  }
</script>

<div class="settings-panel">
  <div class="opt-row">
    <div class="select-field">
      <label class="field-label" for="prov-{meta.id}">Provider</label>
      <select id="prov-{meta.id}" class="select-input" bind:value={provider} onchange={onProviderChange}>
        <option value="openai">OpenAI</option>
        <option value="anthropic">Anthropic</option>
      </select>
    </div>
    <div class="text-field">
      <label class="field-label" for="model-{meta.id}">Model</label>
      <input id="model-{meta.id}" class="text-input" type="text" bind:value={model} oninput={() => (result = null)} placeholder="model id" />
    </div>
    <div class="num-field">
      <label class="field-label" for="temp-{meta.id}">Temperature</label>
      <input id="temp-{meta.id}" class="num-input" type="number" min="0" max="2" step="0.1" bind:value={temperature} oninput={() => (result = null)} />
    </div>
    <div class="num-field">
      <label class="field-label" for="max-{meta.id}">Max tokens</label>
      <input id="max-{meta.id}" class="num-input" type="number" min="1" step="128" bind:value={maxTokens} oninput={() => (result = null)} />
    </div>
  </div>
  <div class="field-col">
    <label class="field-label" for="sys-{meta.id}">System prompt</label>
    <textarea id="sys-{meta.id}" class="mini-input" bind:value={system} oninput={() => (result = null)} rows="2" spellcheck="false"></textarea>
  </div>
  <div class="field-col">
    <label class="field-label" for="user-{meta.id}">User message</label>
    <textarea id="user-{meta.id}" class="mini-input" bind:value={userMessage} oninput={() => (result = null)} rows="4" spellcheck="false" placeholder="Your prompt to the model…"></textarea>
  </div>
</div>

<div class="run-row">
  <button class="run-btn" onclick={run} disabled={running || !userMessage.trim() || !model.trim()}>
    {running ? 'Building…' : 'Build Request'}
  </button>
</div>

{#if result}
  {#if result.ok && result.data}
    {@const d = result.data as ApiRequestResult}
    <div class="result-stack">
      <div class="est-chips">
        <span class="chip">≈{d.estimate.inputTokens.toLocaleString()} input tokens</span>
        <span class="chip">max {d.estimate.maxOutputTokens.toLocaleString()} output</span>
        {#if d.estimate.priced}
          <span class="chip cost">≤ {fmtCost(d.estimate.totalMaxCost)} / call</span>
          <span class="chip muted">in {fmtCost(d.estimate.inputCost)} · out {fmtCost(d.estimate.maxOutputCost)}</span>
        {:else}
          <span class="chip muted">no pricing for "{d.model}"</span>
        {/if}
      </div>

      <div class="lang-tabs" role="tablist">
        {#each LANGS as l (l.id)}
          <button class="lang-tab" class:active={activeLang === l.id} role="tab" aria-selected={activeLang === l.id} onclick={() => (activeLang = l.id)}>{l.label}</button>
        {/each}
      </div>

      <pre class="code"><code>{snippet(d)}</code></pre>

      <ResultActions
        text={snippet(d)}
        showSendToEditor={true}
        showSendToConvert={false}
        showSendToChunk={false}
        editorFileName="request.{activeLang === 'python' ? 'py' : activeLang === 'typescript' ? 'ts' : 'sh'}"
        {sendToEditor}
        {sendToConvert}
        {sendToChunk}
      />
      <p class="note">The API key is read from an environment variable — it is never embedded in the snippet.</p>
    </div>
  {:else if !result.ok}
    <div class="error-panel" role="alert">{result.error ?? 'An error occurred.'}</div>
  {/if}
{/if}

<style>
  .field-label { display: block; font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 6px; }
  .settings-panel { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 12px 14px; display: flex; flex-direction: column; gap: 12px; }
  .opt-row { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
  .select-field { display: flex; flex-direction: column; min-width: 130px; }
  .text-field { display: flex; flex-direction: column; flex: 1; min-width: 180px; }
  .num-field { display: flex; flex-direction: column; width: 110px; }
  .field-col { display: flex; flex-direction: column; }
  .select-input, .num-input, .text-input, .mini-input {
    background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 5px 8px;
    color: var(--ink); font-family: inherit; font-size: 13px; width: 100%; outline: none; box-sizing: border-box;
  }
  .mini-input { font-family: var(--font-mono, ui-monospace, monospace); font-size: 12px; resize: vertical; }
  .select-input { cursor: pointer; }
  .select-input:focus, .num-input:focus, .text-input:focus, .mini-input:focus { border-color: var(--accent); }
  .run-row { display: flex; }
  .run-btn {
    background: var(--accent); border: none; border-radius: var(--r-s, 4px); padding: 7px 20px;
    cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 600; color: var(--accent-ink); transition: opacity 0.1s;
  }
  .run-btn:hover:not(:disabled) { opacity: 0.85; }
  .run-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .result-stack { display: flex; flex-direction: column; gap: 10px; }
  .est-chips { display: flex; gap: 8px; flex-wrap: wrap; }
  .chip {
    font-size: 12px; color: var(--ink-dim); background: var(--surface);
    border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 2px 10px; font-variant-numeric: tabular-nums;
  }
  .chip.cost { color: var(--ok, #22c55e); border-color: color-mix(in srgb, var(--ok, #22c55e) 35%, transparent); font-weight: 600; }
  .chip.muted { color: var(--muted); }
  .lang-tabs { display: flex; gap: 4px; }
  .lang-tab {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 5px 14px; cursor: pointer; font-family: inherit; font-size: 12px; color: var(--ink-dim);
  }
  .lang-tab:hover { border-color: var(--accent); }
  .lang-tab.active { background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--ink); border-color: var(--accent); font-weight: 600; }
  .code {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 12px 14px; margin: 0; overflow: auto; max-height: 480px;
  }
  .code code { font-family: var(--font-mono, ui-monospace, monospace); font-size: 12px; line-height: 1.6; color: var(--ink); white-space: pre; }
  .note { font-size: 11px; color: var(--muted); margin: 0; }
  .error-panel {
    background: color-mix(in srgb, #ef4444 12%, transparent); border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    border-radius: var(--r-s, 4px); padding: 10px 14px; font-size: 13px; color: var(--ink);
  }
</style>
