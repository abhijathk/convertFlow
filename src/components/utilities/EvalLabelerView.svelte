<script lang="ts">
  import type { UtilityMeta } from '../../lib/utilities/registry';
  import { utilitiesState, setToolInput } from '../../stores/utilitiesState';
  import { parseExamples, summarize, buildExport, buildReport, type EvalExample, type Label } from '../../lib/utilities/tools/eval-labeler';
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

  let examples = $state<EvalExample[]>([]);
  let labels = $state<Record<number, Label>>({});
  let notes = $state<Record<number, string>>({});
  let cursor = $state(0);
  let reviewing = $state(false);

  let summary = $derived(summarize(labels, examples.length));
  let current = $derived(examples[cursor]);

  function start() {
    examples = parseExamples(toolState.primaryInput);
    labels = {};
    notes = {};
    cursor = 0;
    reviewing = examples.length > 0;
  }

  function label(which: Label) {
    if (!current) return;
    labels = { ...labels, [current.index]: labels[current.index] === which ? undefined : which };
    if (labels[current.index] && cursor < examples.length - 1) cursor++;
  }
  function prev() { if (cursor > 0) cursor--; }
  function next() { if (cursor < examples.length - 1) cursor++; }

  function handleKeydown(e: KeyboardEvent) {
    if (!reviewing) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) {
      // Only allow arrow navigation from the note field; let typing through.
      if (tag === 'TEXTAREA' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
      return;
    }
    if (e.key === 'a' || e.key === 'A') { e.preventDefault(); label('accept'); }
    else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); label('reject'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
  }

  function setNote(e: Event) {
    if (!current) return;
    notes = { ...notes, [current.index]: (e.target as HTMLTextAreaElement).value };
  }

  function handleInput(e: Event) { setToolInput(meta.id, (e.target as HTMLTextAreaElement).value); reviewing = false; }
  function handleUpload(content: string) { setToolInput(meta.id, content); reviewing = false; }

  let acceptedJsonl = $derived(buildExport(examples, labels, 'accept'));
  let rejectedJsonl = $derived(buildExport(examples, labels, 'reject'));
  let reportJsonl = $derived(buildReport(examples, labels, notes));
</script>

<svelte:window onkeydown={handleKeydown} />

{#if !reviewing}
  <div class="input-area">
    <div class="field-label-row">
      <label class="field-label" for="input-{meta.id}">JSONL to review</label>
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
      placeholder="Paste JSONL — one example per line — then start reviewing…"
      spellcheck="false"
      rows="8"
    ></textarea>
  </div>
  <div class="run-row">
    <button class="run-btn" onclick={start} disabled={!toolState.primaryInput.trim()}>Start Reviewing</button>
  </div>
{:else}
  <div class="review">
    <div class="review-bar">
      <div class="nav-group">
        <button class="nav-btn" onclick={prev} disabled={cursor === 0} title="Previous (←)">◀</button>
        <span class="position">#{cursor + 1} / {examples.length}</span>
        <button class="nav-btn" onclick={next} disabled={cursor >= examples.length - 1} title="Next (→)">▶</button>
      </div>
      <div class="progress-wrap" title="{summary.accepted} accepted · {summary.rejected} rejected · {summary.unlabeled} left">
        <div class="progress"><div class="progress-fill" style="width:{summary.progressPct}%"></div></div>
        <span class="progress-text">{summary.accepted}✓ · {summary.rejected}✗ · {summary.unlabeled} left</span>
      </div>
      <button class="exit-btn" onclick={() => (reviewing = false)}>done</button>
    </div>

    {#if current}
      <div class="card" class:accepted={labels[current.index] === 'accept'} class:rejected={labels[current.index] === 'reject'}>
        {#if !current.valid}<div class="invalid-tag">not a JSON object — reviewing raw text</div>{/if}
        <pre class="preview"><code>{current.preview}</code></pre>
        {#if labels[current.index]}
          <span class="verdict {labels[current.index]}">{labels[current.index] === 'accept' ? '✓ accepted' : '✗ rejected'}</span>
        {/if}
      </div>

      <div class="label-actions">
        <button class="lbl-btn reject" class:on={labels[current.index] === 'reject'} onclick={() => label('reject')}>Reject <kbd>R</kbd></button>
        <button class="lbl-btn accept" class:on={labels[current.index] === 'accept'} onclick={() => label('accept')}>Accept <kbd>A</kbd></button>
      </div>

      <div class="note-field">
        <label class="field-label" for="note-{meta.id}">Note (optional)</label>
        <textarea id="note-{meta.id}" class="note-input" value={notes[current.index] ?? ''} oninput={setNote} rows="2" placeholder="Why accept/reject? Saved to the review report."></textarea>
      </div>
    {/if}

    <div class="exports">
      <div class="export-block">
        <span class="export-label">Accepted ({summary.accepted})</span>
        <ResultActions text={acceptedJsonl} showSendToEditor={true} showSendToConvert={true} showSendToChunk={false} editorFileName="accepted.jsonl" {sendToEditor} {sendToConvert} {sendToChunk} />
      </div>
      <div class="export-block">
        <span class="export-label">Rejected ({summary.rejected})</span>
        <ResultActions text={rejectedJsonl} showSendToEditor={true} showSendToConvert={false} showSendToChunk={false} editorFileName="rejected.jsonl" {sendToEditor} {sendToConvert} {sendToChunk} />
      </div>
      <div class="export-block">
        <span class="export-label">Review report</span>
        <ResultActions text={reportJsonl} showSendToEditor={true} showSendToConvert={false} showSendToChunk={false} editorFileName="review_report.jsonl" {sendToEditor} {sendToConvert} {sendToChunk} />
      </div>
    </div>
    <p class="hint">Keyboard: <kbd>A</kbd> accept · <kbd>R</kbd> reject · <kbd>←</kbd> <kbd>→</kbd> navigate</p>
  </div>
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
  .run-row { display: flex; }
  .run-btn {
    background: var(--accent); border: none; border-radius: var(--r-s, 4px); padding: 7px 20px;
    cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 600; color: var(--accent-ink); transition: opacity 0.1s;
  }
  .run-btn:hover:not(:disabled) { opacity: 0.85; }
  .run-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .review { display: flex; flex-direction: column; gap: 12px; }
  .review-bar { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  .nav-group { display: flex; align-items: center; gap: 8px; }
  .nav-btn {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 3px);
    color: var(--ink); font-family: inherit; font-size: 11px; padding: 3px 10px; cursor: pointer;
  }
  .nav-btn:hover:not(:disabled) { border-color: var(--accent); }
  .nav-btn:disabled { opacity: 0.35; cursor: not-allowed; }
  .position { font-size: 12px; color: var(--ink-dim); font-variant-numeric: tabular-nums; }
  .progress-wrap { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 200px; }
  .progress { flex: 1; height: 6px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 3px); overflow: hidden; }
  .progress-fill { height: 100%; background: var(--accent); transition: width 0.15s; }
  .progress-text { font-size: 11px; color: var(--ink-dim); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .exit-btn {
    background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 4px 12px;
    cursor: pointer; font-family: inherit; font-size: 12px; color: var(--ink-dim);
  }
  .exit-btn:hover { border-color: var(--accent); color: var(--ink); }
  .card {
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 16px;
    min-height: 120px; position: relative; transition: border-color 0.15s;
  }
  .card.accepted { border-color: color-mix(in srgb, var(--ok, #22c55e) 55%, transparent); background: color-mix(in srgb, var(--ok, #22c55e) 5%, var(--surface)); }
  .card.rejected { border-color: color-mix(in srgb, #ef4444 55%, transparent); background: color-mix(in srgb, #ef4444 5%, var(--surface)); }
  .invalid-tag { font-size: 11px; color: var(--warn, #f59e0b); margin-bottom: 8px; }
  .preview { margin: 0; }
  .preview code { font-family: var(--font-mono, ui-monospace, monospace); font-size: 13px; line-height: 1.6; color: var(--ink); white-space: pre-wrap; word-break: break-word; }
  .verdict { position: absolute; top: 12px; right: 14px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
  .verdict.accept { color: var(--ok, #22c55e); }
  .verdict.reject { color: #ef4444; }
  .label-actions { display: flex; gap: 10px; }
  .lbl-btn {
    flex: 1; padding: 10px; border-radius: var(--r-m, 6px); cursor: pointer; font-family: inherit; font-size: 14px; font-weight: 600;
    background: var(--surface); border: 1px solid var(--border); color: var(--ink); display: flex; align-items: center; justify-content: center; gap: 8px;
  }
  .lbl-btn kbd {
    font-size: 10px; background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 1px 5px; color: var(--muted);
  }
  .lbl-btn.accept:hover, .lbl-btn.accept.on { border-color: var(--ok, #22c55e); background: color-mix(in srgb, var(--ok, #22c55e) 12%, transparent); color: var(--ok, #22c55e); }
  .lbl-btn.reject:hover, .lbl-btn.reject.on { border-color: #ef4444; background: color-mix(in srgb, #ef4444 12%, transparent); color: #ef4444; }
  .note-field { display: flex; flex-direction: column; }
  .note-input {
    width: 100%; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px);
    padding: 8px 10px; color: var(--ink); font-family: inherit; font-size: 12px; resize: vertical; outline: none; box-sizing: border-box;
  }
  .note-input:focus { border-color: var(--accent); }
  .exports { display: flex; gap: 16px; flex-wrap: wrap; border-top: 1px solid var(--border); padding-top: 12px; }
  .export-block { display: flex; flex-direction: column; gap: 4px; }
  .export-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
  .hint { font-size: 11px; color: var(--muted); margin: 0; }
  .hint kbd { font-size: 10px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 1px 5px; }
</style>
