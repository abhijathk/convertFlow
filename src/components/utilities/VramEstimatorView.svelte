<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { runUtility } from '../../lib/utilities/registry';
  import type { UtilityResult } from '../../lib/utilities/types';
  import { MODEL_ARCHS, QUANTS, type VramResult } from '../../lib/utilities/tools/vram-estimator';

  interface Props {
    meta: UtilityMeta;
    sendToEditor: (name: string, content: string) => void;
    sendToConvert: (content: string) => void;
    sendToChunk: (content: string) => void;
  }

  let { meta }: Props = $props();

  let result = $state<UtilityResult | null>(null);
  let running = $state(false);

  let modelId = $state('llama-3.1-8b');
  let customParamsB = $state(8);
  let quantId = $state('q4_k_m');
  let contextLen = $state(8192);
  let batchSize = $state(1);
  let kvCacheFp8 = $state(false);

  async function run() {
    running = true;
    result = await runUtility(meta.id, {
      input: '',
      options: { modelId, customParamsB, quantId, contextLen, batchSize, kvCacheFp8 },
    });
    running = false;
  }

  function fmt(gb: number): string {
    if (gb >= 100) return gb.toFixed(0) + ' GB';
    if (gb >= 10) return gb.toFixed(1) + ' GB';
    return gb.toFixed(2) + ' GB';
  }
</script>

<div class="settings-panel">
  <div class="opt-row">
    <div class="select-field">
      <label class="field-label" for="model-{meta.id}">Model</label>
      <select id="model-{meta.id}" class="select-input" bind:value={modelId} onchange={() => (result = null)}>
        {#each MODEL_ARCHS as m (m.id)}
          <option value={m.id}>{m.name}</option>
        {/each}
      </select>
    </div>
    {#if modelId === 'custom'}
      <div class="num-field">
        <label class="field-label" for="params-{meta.id}">Params (B)</label>
        <input id="params-{meta.id}" class="num-input" type="number" min="0.01" step="0.1" bind:value={customParamsB} oninput={() => (result = null)} />
      </div>
    {/if}
    <div class="select-field">
      <label class="field-label" for="quant-{meta.id}">Quantization</label>
      <select id="quant-{meta.id}" class="select-input" bind:value={quantId} onchange={() => (result = null)}>
        {#each QUANTS as q (q.id)}
          <option value={q.id}>{q.name} ({q.bitsPerWeight} bpw)</option>
        {/each}
      </select>
    </div>
    <div class="num-field">
      <label class="field-label" for="ctx-{meta.id}">Context tokens</label>
      <input id="ctx-{meta.id}" class="num-input" type="number" min="1" step="1024" bind:value={contextLen} oninput={() => (result = null)} />
    </div>
    <div class="num-field">
      <label class="field-label" for="batch-{meta.id}">Batch</label>
      <input id="batch-{meta.id}" class="num-input" type="number" min="1" bind:value={batchSize} oninput={() => (result = null)} />
    </div>
    <label class="checkbox-field">
      <input type="checkbox" bind:checked={kvCacheFp8} onchange={() => (result = null)} />
      <span class="checkbox-label">FP8 KV cache</span>
    </label>
  </div>
</div>

<div class="run-row">
  <button class="run-btn" onclick={run} disabled={running}>
    {running ? 'Estimating…' : 'Estimate VRAM'}
  </button>
</div>

{#if result}
  {#if result.ok && result.data}
    {@const d = result.data as VramResult}
    <div class="result-stack">
      <div class="stat-cards">
        <div class="stat-card">
          <span class="stat-label">Weights ({d.quant})</span>
          <span class="stat-value">{fmt(d.weightsGb)}</span>
          <span class="stat-sub">{d.paramsB}B params</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">KV cache</span>
          <span class="stat-value">{fmt(d.kvCacheGb)}</span>
          <span class="stat-sub">{d.contextLen.toLocaleString()} tok × batch {d.batchSize}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Overhead</span>
          <span class="stat-value">{fmt(d.overheadGb)}</span>
          <span class="stat-sub">activations + runtime</span>
        </div>
        <div class="stat-card total">
          <span class="stat-label">Inference total</span>
          <span class="stat-value">{fmt(d.inferenceTotalGb)}</span>
          <span class="stat-sub">{d.model}</span>
        </div>
      </div>
      <p class="kv-note">{d.kvNote}</p>

      <div class="section-block">
        <span class="section-title">Fine-tuning (rough, activation checkpointing)</span>
        <div class="stat-cards">
          <div class="stat-card">
            <span class="stat-label">QLoRA (4-bit base)</span>
            <span class="stat-value">{fmt(d.training.qloraGb)}</span>
          </div>
          <div class="stat-card">
            <span class="stat-label">LoRA (BF16 base)</span>
            <span class="stat-value">{fmt(d.training.loraGb)}</span>
          </div>
          <div class="stat-card">
            <span class="stat-label">Full FT (AdamW)</span>
            <span class="stat-value">{fmt(d.training.fullFtGb)}</span>
          </div>
        </div>
      </div>

      <div class="section-block">
        <span class="section-title">Will it fit? (inference)</span>
        <div class="gpu-grid">
          {#each d.gpuFit as g (g.name)}
            <div class="gpu-chip" class:fits={g.fits}>
              <span class="gpu-name">{g.name}</span>
              <span class="gpu-verdict">{g.fits ? `✓ ${fmt(g.headroomGb)} free` : '✗ too small'}</span>
            </div>
          {/each}
        </div>
      </div>

      <p class="disclaimer">Estimates only — actual usage varies by runtime (llama.cpp, vLLM, transformers), attention implementation, and sequence packing.</p>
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
    margin-bottom: 6px;
  }
  .settings-panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 4px);
    padding: 12px 14px;
  }
  .opt-row { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; }
  .select-field { display: flex; flex-direction: column; min-width: 170px; }
  .num-field { display: flex; flex-direction: column; width: 110px; }
  .checkbox-field { display: flex; align-items: center; gap: 6px; cursor: pointer; padding-bottom: 6px; }
  .checkbox-field input[type='checkbox'] { accent-color: var(--accent); cursor: pointer; width: 13px; height: 13px; margin: 0; }
  .checkbox-label { font-size: 13px; color: var(--ink); }
  .select-input, .num-input {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 3px);
    padding: 5px 8px;
    color: var(--ink);
    font-family: inherit;
    font-size: 13px;
    width: 100%;
    outline: none;
    box-sizing: border-box;
  }
  .select-input { cursor: pointer; }
  .select-input:focus, .num-input:focus { border-color: var(--accent); }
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
  .result-stack { display: flex; flex-direction: column; gap: 14px; }
  .stat-cards { display: flex; gap: 10px; flex-wrap: wrap; }
  .stat-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 4px);
    padding: 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 140px;
    flex: 1;
  }
  .stat-card.total {
    border-color: color-mix(in srgb, var(--accent) 45%, transparent);
    background: color-mix(in srgb, var(--accent) 8%, transparent);
  }
  .stat-label {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .stat-value {
    font-size: 20px;
    font-weight: 700;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }
  .stat-sub { font-size: 11px; color: var(--ink-dim); }
  .kv-note { font-size: 11px; color: var(--muted); margin: 0; }
  .section-block { display: flex; flex-direction: column; gap: 8px; }
  .section-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .gpu-grid { display: flex; gap: 8px; flex-wrap: wrap; }
  .gpu-chip {
    display: flex;
    flex-direction: column;
    gap: 1px;
    border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    background: color-mix(in srgb, #ef4444 7%, transparent);
    border-radius: var(--r-s, 4px);
    padding: 6px 10px;
    min-width: 130px;
  }
  .gpu-chip.fits {
    border-color: color-mix(in srgb, var(--ok, #22c55e) 35%, transparent);
    background: color-mix(in srgb, var(--ok, #22c55e) 7%, transparent);
  }
  .gpu-name { font-size: 11px; font-weight: 600; color: var(--ink); }
  .gpu-verdict { font-size: 11px; color: var(--ink-dim); font-variant-numeric: tabular-nums; }
  .disclaimer { font-size: 11px; color: var(--muted); font-style: italic; margin: 0; }
  .error-panel {
    background: color-mix(in srgb, #ef4444 12%, transparent);
    border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    border-radius: var(--r-s, 4px);
    padding: 10px 14px;
    font-size: 13px;
    color: var(--ink);
  }
</style>
