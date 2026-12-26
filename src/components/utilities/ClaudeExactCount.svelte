<script lang="ts">
  import { CLAUDE_COUNT_MODELS, countClaudeTokens, savedKey, rememberKey, CountError } from '../../lib/anthropic-count';

  interface Props {
    /** Texts to count; each is sent as its own single user message. */
    texts: string[];
    /** API model id to preselect. */
    model?: string;
    /** Hide the model picker (the caller already chose the model). */
    fixedModel?: boolean;
    onresult?: (counts: number[], model: string) => void;
  }
  let { texts, model = 'claude-sonnet-5-5', fixedModel = false, onresult }: Props = $props();

  let open = $state(false), key = $state(savedKey()), remember = $state(!!savedKey()), chosen = $state(CLAUDE_COUNT_MODELS[0].id), busy = $state(false), err = $state(''), counts = $state<number[] | null>(null);
  $effect.pre(() => { if (!fixedModel && CLAUDE_COUNT_MODELS.some(m => m.id === model)) chosen = model; });
  const current = $derived(fixedModel ? model : chosen);

  async function count() {
    busy = true; err = ''; counts = null;
    try {
      const out: number[] = [];
      for (const t of texts) out.push(await countClaudeTokens(t, current, key));
      counts = out; rememberKey(remember ? key.trim() : null); onresult?.(out, current);
    } catch (e) { err = e instanceof CountError ? e.message : 'Counting failed.'; }
    busy = false;
  }
</script>

<div class="exact">
  {#if !open}
    <button type="button" class="link" onclick={() => (open = true)}>Get the exact Claude count from Anthropic (optional, uses your API key) →</button>
  {:else}
    <div class="box">
      <p class="warn"><b>Leaves your device:</b> this sends the text to Anthropic’s free token-counting endpoint with your own API key. Nothing else on this page is uploaded, and the text is not used to generate anything.</p>
      <div class="row">
        {#if !fixedModel}<label>Model <select bind:value={chosen}>{#each CLAUDE_COUNT_MODELS as m}<option value={m.id}>{m.name}</option>{/each}</select></label>{/if}
        <label class="grow">Anthropic API key <input type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" bind:value={key} /></label>
      </div>
      <label class="chk"><input type="checkbox" bind:checked={remember} /> Remember the key in this browser</label>
      <div class="row">
        <button type="button" class="go" onclick={count} disabled={busy || !key.trim() || !texts.some(Boolean)}>{busy ? 'Counting…' : 'Count exactly'}</button>
        {#if counts}<span class="ok">✓ {counts.map(c => c.toLocaleString()).join(' + ')} tokens ({CLAUDE_COUNT_MODELS.find(m => m.id === current)?.name}, exact)</span>{/if}
        {#if err}<span class="err" role="alert">{err}</span>{/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .exact { margin: 8px 0 12px; font-size: 12.5px; }
  .link { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .box { border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 12px; background: var(--surface); display: grid; gap: 10px; }
  .warn { margin: 0; color: var(--ink-dim); line-height: 1.5; } .warn b { color: var(--warn); }
  .row { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
  label { display: grid; gap: 4px; color: var(--muted); font-size: 12px; } .grow { flex: 1; min-width: 220px; }
  .chk { display: flex; align-items: center; gap: 6px; }
  select, input[type='password'] { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 6px 8px; }
  .go { background: var(--accent); color: var(--accent-ink); border: 0; border-radius: var(--r-s, 3px); font: inherit; font-weight: 600; padding: 7px 14px; cursor: pointer; } .go:disabled { opacity: .5; cursor: default; }
  .ok { color: var(--ok); } .err { color: var(--err); }
</style>
