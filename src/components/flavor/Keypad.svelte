<script lang="ts">
  // The app's own keypad for number, hex and measurement boxes: it shows only the keys the box can take
  // (digits, a decimal point, minus where a negative makes sense, A–F for hex, SI prefixes for 4.7k or 10n),
  // plus delete, next and done. Taps never take focus from the box, so the caret, selection and paste still work.
  import type { Keyboard } from '../../lib/toolkit/field-rules';
  type Props = { kb: Keyboard; hasNext: boolean; onkey: (k: string) => void };
  let { kb, hasNext, onkey }: Props = $props();

  const HEX = ['A', 'B', 'C', 'D', 'E', 'F'];
  const top = $derived(kb.pad === 'hex' ? HEX : kb.pad === 'measure' ? kb.extra.filter((k) => k !== ' ') : []);
  const digits = $derived(kb.pad === 'binary' ? ['1', '0'] : ['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  // bottom-left key: a decimal point, a space between hex bytes, or nothing
  const point = $derived(kb.pad === 'decimal' || kb.pad === 'measure' ? '.' : kb.extra.includes(' ') ? ' ' : '');
  const name = (k: string) => (k === ' ' ? 'Space' : k === '.' ? 'Decimal point' : k === 'µ' ? 'micro' : k);
  const press = (e: PointerEvent | MouseEvent, k: string) => { e.preventDefault(); onkey(k); };
</script>

<div class="kp" role="group" aria-label="Keypad" data-keypad>
  {#if top.length}
    <div class="top" style:--n={top.length}>
      {#each top as k (k)}<button type="button" tabindex="-1" aria-label={name(k)} onpointerdown={(e) => press(e, k)} onclick={(e) => e.detail === 0 && press(e, k)}>{k}</button>{/each}
    </div>
  {/if}
  <div class="grid" class:bin={kb.pad === 'binary'}>
    {#if kb.pad === 'binary'}
      <button type="button" tabindex="-1" onpointerdown={(e) => press(e, '1')} onclick={(e) => e.detail === 0 && press(e, '1')}>1</button>
      <button type="button" tabindex="-1" onpointerdown={(e) => press(e, '0')} onclick={(e) => e.detail === 0 && press(e, '0')}>0</button>
      {#if point}<button type="button" tabindex="-1" aria-label="Space" onpointerdown={(e) => press(e, ' ')} onclick={(e) => e.detail === 0 && press(e, ' ')}>␣</button>{:else}<span></span>{/if}
      <button type="button" tabindex="-1" class="fn del" aria-label="Delete" onpointerdown={(e) => press(e, 'del')} onclick={(e) => e.detail === 0 && press(e, 'del')}>⌫</button>
    {:else}
      {#each digits as d, i (d)}
        <button type="button" tabindex="-1" onpointerdown={(e) => press(e, d)} onclick={(e) => e.detail === 0 && press(e, d)}>{d}</button>
        {#if i === 2}<button type="button" tabindex="-1" class="fn del" aria-label="Delete" onpointerdown={(e) => press(e, 'del')} onclick={(e) => e.detail === 0 && press(e, 'del')}>⌫</button>{/if}
        {#if i === 5}{#if kb.sign}<button type="button" tabindex="-1" class="fn sign" aria-label="Minus" onpointerdown={(e) => press(e, 'sign')} onclick={(e) => e.detail === 0 && press(e, 'sign')}>−</button>{:else}<span></span>{/if}{/if}
        {#if i === 8 && hasNext}<button type="button" tabindex="-1" class="fn next" onpointerdown={(e) => press(e, 'next')} onclick={(e) => e.detail === 0 && press(e, 'next')}>Next</button>{/if}
      {/each}
      {#if point}<button type="button" tabindex="-1" aria-label={name(point)} onpointerdown={(e) => press(e, point)} onclick={(e) => e.detail === 0 && press(e, point)}>{point === ' ' ? '␣' : point}</button>{:else}<span></span>{/if}
      <button type="button" tabindex="-1" onpointerdown={(e) => press(e, '0')} onclick={(e) => e.detail === 0 && press(e, '0')}>0</button>
    {/if}
    <button type="button" tabindex="-1" class="fn sys" aria-label="Use the phone keyboard" onpointerdown={(e) => press(e, 'sys')} onclick={(e) => e.detail === 0 && press(e, 'sys')}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M8 14h8" /></svg>
    </button>
    {#if kb.pad === 'binary' && hasNext}<button type="button" tabindex="-1" class="fn next" onpointerdown={(e) => press(e, 'next')} onclick={(e) => e.detail === 0 && press(e, 'next')}>Next</button>{/if}
    <button type="button" tabindex="-1" class="done" class:tall={!hasNext && kb.pad !== 'binary'} onpointerdown={(e) => press(e, 'done')} onclick={(e) => e.detail === 0 && press(e, 'done')}>Done</button>
  </div>
</div>

<style>
  .kp { position: fixed; left: 0; right: 0; bottom: 0; z-index: 15; background: var(--card); border-radius: 26px 26px 0 0; box-shadow: 0 -6px 30px #0000002a; border-top: 1px solid var(--line);
    padding: 10px 10px calc(10px + max(env(safe-area-inset-bottom, 0px), var(--sab, 0px))); display: grid; gap: 8px; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
  .top { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 8px; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  button { min-height: 50px; border-radius: 18px; background: var(--bg); color: var(--ink); font-size: calc(21px * var(--ts, 1)); font-weight: 600; display: grid; place-items: center; -webkit-tap-highlight-color: transparent; }
  .top button { min-height: 44px; font-size: calc(17px * var(--ts, 1)); color: var(--accent); }
  button:active { transform: scale(.96); background: color-mix(in srgb, var(--accent) 18%, var(--bg)); }
  .fn { font-size: calc(15px * var(--ts, 1)); color: var(--muted); }
  .fn:disabled { opacity: .35; }
  /* delete is red on a normal key, in every app; minus takes the app's accent like the steppers */
  .del { color: var(--key-del, #c62828); font-size: calc(21px * var(--ts, 1)); }
  .sign { color: var(--key-accent, var(--accent)); font-size: calc(24px * var(--ts, 1)); }
  /* Next and Done take the app's own colours (BRAND in src/lib/flavor.ts, from its icon palette):
     Next in the soft tint with accent text, Done filled with the accent */
  .next { background: var(--tint); color: var(--key-accent, var(--accent)); font-weight: 700; border: 2px solid color-mix(in srgb, var(--key-accent, var(--accent)) 55%, transparent); }
  /* on the last box there is no Next: Done takes both cells */
  .done.tall { grid-column: 4; grid-row: 3 / span 2; min-height: 0; }
  .done { background: var(--key-accent, var(--accent)); color: var(--on-accent, #fff); font-size: calc(15px * var(--ts, 1)); font-weight: 700; }
</style>
