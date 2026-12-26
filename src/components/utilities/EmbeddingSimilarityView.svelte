<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { utilitiesState, setToolInput } from '../../stores/utilitiesState';
  import { buildSimilarityMatrix, type SimilarityMatrix } from '../../lib/utilities/tools/embedding-similarity';
  import FileUploadButton from './FileUploadButton.svelte';
  import EditorSelectionButton from './EditorSelectionButton.svelte';

  interface Props {
    meta: UtilityMeta;
    sendToEditor: (name: string, content: string) => void;
    sendToConvert: (content: string) => void;
    sendToChunk: (content: string) => void;
  }

  let { meta }: Props = $props();

  let toolState = $derived($utilitiesState[meta.id] ?? { primaryInput: '', autoPrefilled: false, prefillSourceFileId: null, prefillTruncated: false });
  let running = $state(false);
  let status = $state('');
  let progress = $state(0);
  let error = $state('');
  let texts = $state<string[]>([]);
  let sim = $state<SimilarityMatrix | null>(null);
  let threshold = $state(0.9);

  const MAX_TEXTS = 60;

  function parseTexts(input: string): string[] {
    return input.split('\n').map(l => l.trim()).filter(Boolean).slice(0, MAX_TEXTS);
  }

  async function run() {
    error = '';
    sim = null;
    const list = parseTexts(toolState.primaryInput);
    if (list.length < 2) { error = 'Enter at least 2 non-empty lines (one text per line).'; return; }
    texts = list;
    running = true;
    status = 'Loading embedding model (first run downloads ~23 MB, then cached)…';
    progress = 0;
    try {
      const { embedBatch } = await import('../../lib/embeddings');
      const vectors = await embedBatch(list, (loaded, total) => {
        progress = total > 0 ? Math.round((loaded / total) * 100) : 0;
        status = `Downloading model… ${progress}%`;
      });
      status = 'Computing similarity…';
      sim = buildSimilarityMatrix(vectors, threshold);
      status = '';
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      status = '';
    } finally {
      running = false;
    }
  }

  // Recompute near-duplicates when threshold changes (no re-embedding needed).
  $effect(() => {
    if (sim) {
      const t = threshold;
      sim = { ...sim, nearDuplicates: sim.pairs.filter(p => p.score >= t) };
    }
  });

  function handleInput(e: Event) { setToolInput(meta.id, (e.target as HTMLTextAreaElement).value); }
  function handleUpload(content: string) { setToolInput(meta.id, content); }

  function cellColor(v: number): string {
    // Map 0..1 → accent tint intensity.
    const pct = Math.max(0, Math.min(1, v));
    return `color-mix(in srgb, var(--accent) ${Math.round(pct * 70)}%, transparent)`;
  }
  function truncate(s: string, n = 40): string { return s.length > n ? s.slice(0, n) + '…' : s; }
</script>

<div class="input-area">
  <div class="field-label-row">
    <label class="field-label" for="input-{meta.id}">Texts — one per line (max {MAX_TEXTS})</label>
    <div class="action-buttons">
      <FileUploadButton accept=".txt,.jsonl" onload={handleUpload} />
      <EditorSelectionButton onload={handleUpload} />
    </div>
  </div>
  <textarea
    id="input-{meta.id}"
    class="primary-input"
    value={toolState.primaryInput}
    oninput={handleInput}
    placeholder={"How do I reset my password?\nI forgot my login credentials\nWhat's the weather today?\nSteps to recover an account"}
    spellcheck="false"
    rows="8"
  ></textarea>
</div>

<div class="settings-panel">
  <div class="thresh-field">
    <label class="field-label" for="thresh-{meta.id}">Near-duplicate threshold: <strong>{threshold.toFixed(2)}</strong></label>
    <input id="thresh-{meta.id}" type="range" min="0.5" max="0.99" step="0.01" bind:value={threshold} />
  </div>
</div>

<div class="run-row">
  <button class="run-btn" onclick={run} disabled={running || !toolState.primaryInput.trim()}>
    {running ? 'Embedding…' : 'Compute Similarity'}
  </button>
  {#if status}<span class="status">{status}</span>{/if}
</div>

{#if error}
  <div class="error-panel" role="alert">{error}</div>
{/if}

{#if sim}
  <div class="result-stack">
    {#if sim.nearDuplicates.length > 0}
      <div class="dup-card">
        <span class="dup-title">{sim.nearDuplicates.length} near-duplicate pair{sim.nearDuplicates.length === 1 ? '' : 's'} ≥ {threshold.toFixed(2)}</span>
        {#each sim.nearDuplicates.slice(0, 20) as p (p.i + '-' + p.j)}
          <div class="dup-row">
            <span class="score">{p.score.toFixed(3)}</span>
            <span class="dup-texts">#{p.i + 1} “{truncate(texts[p.i])}” ↔ #{p.j + 1} “{truncate(texts[p.j])}”</span>
          </div>
        {/each}
      </div>
    {:else}
      <p class="note">No pairs at or above {threshold.toFixed(2)} — texts look distinct.</p>
    {/if}

    <div class="matrix-wrap">
      <table class="matrix">
        <thead>
          <tr>
            <th class="corner"></th>
            {#each texts as _, j (j)}<th class="col-head" title={texts[j]}>{j + 1}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each sim.matrix as row, i (i)}
            <tr>
              <th class="row-head" title={texts[i]}>{i + 1}. {truncate(texts[i], 28)}</th>
              {#each row as v, j (j)}
                <td class="cell" class:diag={i === j} style="background:{i === j ? 'transparent' : cellColor(v)}" title="{v.toFixed(3)}">
                  {i === j ? '—' : v.toFixed(2)}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="note">Cosine similarity via MiniLM-L6-v2, computed entirely in your browser.</p>
  </div>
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
  .settings-panel { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 12px 14px; }
  .thresh-field { display: flex; flex-direction: column; gap: 6px; max-width: 340px; }
  .thresh-field input[type="range"] { accent-color: var(--accent); }
  .run-row { display: flex; align-items: center; gap: 12px; }
  .run-btn {
    background: var(--accent); border: none; border-radius: var(--r-s, 4px); padding: 7px 20px;
    cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 600; color: var(--accent-ink); transition: opacity 0.1s;
  }
  .run-btn:hover:not(:disabled) { opacity: 0.85; }
  .run-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .status { font-size: 12px; color: var(--ink-dim); }
  .result-stack { display: flex; flex-direction: column; gap: 12px; }
  .note { font-size: 11px; color: var(--muted); margin: 0; }
  .dup-card {
    background: color-mix(in srgb, var(--accent) 6%, transparent);
    border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
    border-radius: var(--r-s, 4px); padding: 10px 14px; display: flex; flex-direction: column; gap: 5px;
  }
  .dup-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--ink); }
  .dup-row { display: flex; gap: 10px; align-items: baseline; font-size: 12px; }
  .score { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--accent); min-width: 44px; }
  .dup-texts { color: var(--ink-dim); }
  .matrix-wrap { overflow: auto; border: 1px solid var(--border); border-radius: var(--r-s, 4px); }
  .matrix { border-collapse: collapse; font-size: 11px; }
  .matrix th, .matrix td { border: 1px solid color-mix(in srgb, var(--border) 60%, transparent); padding: 4px 6px; }
  .corner { background: var(--surface); position: sticky; left: 0; }
  .col-head { background: var(--surface); color: var(--muted); font-weight: 600; text-align: center; min-width: 34px; }
  .row-head {
    background: var(--surface); color: var(--ink-dim); text-align: left; white-space: nowrap;
    position: sticky; left: 0; font-weight: 500; max-width: 240px; overflow: hidden; text-overflow: ellipsis;
  }
  .cell { text-align: center; color: var(--ink); font-variant-numeric: tabular-nums; min-width: 34px; }
  .cell.diag { color: var(--muted); }
  .error-panel {
    background: color-mix(in srgb, #ef4444 12%, transparent); border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
    border-radius: var(--r-s, 4px); padding: 10px 14px; font-size: 13px; color: var(--ink);
  }
</style>
