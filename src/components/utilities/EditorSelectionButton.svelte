<script lang="ts">
  import { editorSelection } from '../../stores/editorState';
  import { t as tr, translate } from '../../lib/i18n';

  interface Props {
    onload: (content: string, filename: string, truncated: boolean) => void;
  }
  let { onload }: Props = $props();

  let feedback = $state('');
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

  let hasSelection = $derived(!!$editorSelection && $editorSelection.text.length > 0);
  let selectionPreview = $derived(
    $editorSelection?.text
      ? `${$editorSelection.text.length.toLocaleString()} ${$tr('util.charsSelectedInEditor')}`
      : $tr('util.noEditorSelection')
  );

  function useSelection() {
    const sel = $editorSelection;
    if (!sel || !sel.text) return;
    onload(sel.text, 'editor-selection.txt', false);
    feedback = `${translate('util.loaded')} ${sel.text.length} ${translate('util.chars')}`;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { feedback = ''; }, 2000);
  }
</script>

<button
  class="selection-btn"
  onclick={useSelection}
  disabled={!hasSelection}
  title={selectionPreview}
  aria-label={$tr('util.useEditorSelectionAriaLabel')}
>
  {feedback || $tr('util.useEditorSelection')}
</button>

<style>
  .selection-btn {
    background: none;
    border: 1px solid var(--border);
    border-radius: var(--r-s, 3px);
    cursor: pointer;
    font-family: inherit;
    font-size: 11px;
    color: var(--ink-dim);
    padding: 3px 8px;
    transition: color 0.1s, border-color 0.1s, background 0.1s;
  }
  .selection-btn:hover:not(:disabled) {
    color: var(--ink);
    border-color: var(--ink-dim);
    background: var(--surface);
  }
  .selection-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
</style>
