<script lang="ts">
  import { convertState } from '../stores/convertState';
  import { convertViewerOpen } from '../stores/shellState';
  import { approximateTokens } from '../lib/tokenize';
  import { t as tr, translate } from '../lib/i18n';

  interface Turn {
    role: string;
    content: string;
    tokens: number;
  }

  let lines = $derived($convertState.editorContent.split('\n').filter(l => l.trim()));
  let index = $state(0);
  let jumpValue = $state('');

  // Clamp index whenever the dataset shrinks (file switch, edit, clear).
  $effect(() => {
    if (index >= lines.length) index = Math.max(0, lines.length - 1);
  });

  function turnsFor(line: string): { turns: Turn[]; error: string | null } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return { turns: [], error: translate('cv.notValidJson') };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { turns: [], error: translate('cv.notJsonObject') };
    }
    const obj = parsed as Record<string, unknown>;

    const mk = (role: string, content: unknown): Turn => {
      const text = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
      return { role, content: text, tokens: approximateTokens(text) };
    };

    if (Array.isArray(obj.messages)) {
      return {
        turns: (obj.messages as Array<Record<string, unknown>>).map(m =>
          mk(typeof m?.role === 'string' ? m.role : 'unknown', m?.content ?? '')),
        error: null,
      };
    }
    if (Array.isArray(obj.conversations)) {
      return {
        turns: (obj.conversations as Array<Record<string, unknown>>).map(m =>
          mk(typeof m?.from === 'string' ? m.from : 'unknown', m?.value ?? '')),
        error: null,
      };
    }
    if (typeof obj.instruction === 'string') {
      const turns: Turn[] = [mk('instruction', obj.instruction)];
      if (typeof obj.input === 'string' && obj.input.trim()) turns.push(mk('input', obj.input));
      turns.push(mk('output', obj.output ?? ''));
      return { turns, error: null };
    }
    if (typeof obj.prompt === 'string') {
      return {
        turns: [mk('prompt', obj.prompt), mk('completion', obj.completion ?? '')],
        error: null,
      };
    }
    return { turns: [], error: translate('cv.unrecognizedShape') };
  }

  let current = $derived(lines.length > 0 ? turnsFor(lines[index]) : { turns: [], error: null });
  let totalTokens = $derived(current.turns.reduce((sum, t) => sum + t.tokens, 0));

  function prev() { if (index > 0) index--; }
  function next() { if (index < lines.length - 1) index++; }

  function jump(e: Event) {
    e.preventDefault();
    const n = parseInt(jumpValue, 10);
    if (Number.isFinite(n)) index = Math.min(Math.max(n - 1, 0), lines.length - 1);
    jumpValue = '';
  }

  function handleKeydown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
  }

  function roleClass(role: string): string {
    const r = role.toLowerCase();
    if (r === 'assistant' || r === 'gpt' || r === 'output' || r === 'completion') return 'assistant';
    if (r === 'system' || r === 'instruction') return 'system';
    return 'user';
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="viewer" role="region" aria-label={$tr('cv.conversationViewerAria')}>
  <div class="viewer-bar">
    <div class="nav-group">
      <button class="nav-btn" onclick={prev} disabled={index === 0} title={$tr('cv.prevExampleTitle')}>◀</button>
      <span class="position">{$tr('cv.example')} <strong>{lines.length === 0 ? 0 : index + 1}</strong> / {lines.length}</span>
      <button class="nav-btn" onclick={next} disabled={index >= lines.length - 1} title={$tr('cv.nextExampleTitle')}>▶</button>
      <form class="jump-form" onsubmit={jump}>
        <input class="jump-input" type="number" min="1" max={lines.length} bind:value={jumpValue} placeholder={$tr('cv.goToPlaceholder')} aria-label={$tr('cv.jumpToExampleAria')} />
      </form>
    </div>
    <div class="bar-right">
      {#if current.turns.length > 0}
        <span class="turn-meta">{current.turns.length} {$tr('cv.turn')}{current.turns.length === 1 ? '' : 's'} · ≈{totalTokens.toLocaleString()}t</span>
      {/if}
      <button class="close-btn" onclick={() => convertViewerOpen.set(false)} title={$tr('cv.closeViewerTitle')}>×</button>
    </div>
  </div>

  <div class="transcript">
    {#if lines.length === 0}
      <p class="empty-msg">{$tr('cv.noExamplesToView')}</p>
    {:else if current.error}
      <p class="parse-error">× {current.error}</p>
      <pre class="raw-line">{lines[index]}</pre>
    {:else}
      {#each current.turns as turn, i (i)}
        <div class="turn {roleClass(turn.role)}">
          <div class="turn-head">
            <span class="role-label">{turn.role}</span>
            <span class="turn-tokens">≈{turn.tokens.toLocaleString()}t</span>
          </div>
          {#if turn.content.trim()}
            <div class="bubble">{turn.content}</div>
          {:else}
            <div class="bubble empty">{$tr('cv.emptyFillBeforeTraining')}</div>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
</div>

<style>
  .viewer {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    background: var(--bg);
  }
  .viewer-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }
  .nav-group { display: flex; align-items: center; gap: 8px; }
  .nav-btn {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 3px);
    color: var(--ink);
    font-family: inherit;
    font-size: 11px;
    padding: 3px 10px;
    cursor: pointer;
  }
  .nav-btn:hover:not(:disabled) { border-color: var(--accent); }
  .nav-btn:disabled { opacity: 0.35; cursor: not-allowed; }
  .position { font-size: 12px; color: var(--ink-dim); font-variant-numeric: tabular-nums; }
  .position strong { color: var(--ink); }
  .jump-form { display: flex; }
  .jump-input {
    width: 70px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 3px);
    padding: 3px 8px;
    color: var(--ink);
    font-family: inherit;
    font-size: 11px;
    outline: none;
  }
  .jump-input:focus { border-color: var(--accent); }
  .bar-right { display: flex; align-items: center; gap: 12px; }
  .turn-meta { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .close-btn {
    background: none;
    border: none;
    color: var(--ink-dim);
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
    padding: 0 2px;
  }
  .close-btn:hover { color: var(--ink); }
  .transcript {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .empty-msg, .parse-error { font-size: 13px; color: var(--ink-dim); margin: 0; }
  .parse-error { color: #ef4444; }
  .raw-line {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-s, 4px);
    padding: 10px 12px;
    font-size: 12px;
    color: var(--ink-dim);
    white-space: pre-wrap;
    word-break: break-all;
    margin: 0;
  }
  .turn { display: flex; flex-direction: column; gap: 4px; max-width: 780px; }
  .turn.assistant { align-self: flex-end; align-items: flex-end; }
  .turn.system { align-self: center; align-items: center; max-width: 680px; }
  .turn-head { display: flex; gap: 8px; align-items: baseline; padding: 0 4px; }
  .role-label {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .turn-tokens { font-size: 10px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .bubble {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-m, 8px);
    padding: 10px 14px;
    font-size: 13px;
    line-height: 1.55;
    color: var(--ink);
    white-space: pre-wrap;
    word-break: break-word;
  }
  .turn.user .bubble { border-left: 2px solid color-mix(in srgb, var(--accent) 60%, transparent); border-radius: 2px 8px 8px 8px; }
  .turn.assistant .bubble {
    background: color-mix(in srgb, var(--accent) 7%, var(--surface));
    border-right: 2px solid color-mix(in srgb, var(--ok, #22c55e) 60%, transparent);
    border-radius: 8px 2px 8px 8px;
  }
  .turn.system .bubble {
    font-size: 12px;
    color: var(--ink-dim);
    font-style: italic;
    border-style: dashed;
    border-radius: var(--r-m, 6px);
  }
  .bubble.empty { color: var(--warn, #f59e0b); font-style: italic; }
</style>
