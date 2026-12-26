<script lang="ts">
  import { onDestroy } from 'svelte';
  const WORDS = 'the of and to in is you that it he was for on are as with his they at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part over new sound take only little work know place year live me back give most very after thing our just name good sentence man think say great where help through much before line right too mean old any same tell boy follow came want show also around form three small set put end does another well large must big even such because turn here why ask went men read need land different home us move try kind hand picture again change off play spell air away animal house point page letter mother answer found study still learn should world high every near add food between own below country plant last school father keep tree never start city earth eye light thought head under story saw left few while along might close something seem next hard open example begin life always those both paper together got group often run important until children side feet car mile night walk white sea began grow took river four carry state once book hear stop without second later miss idea enough eat face watch far real almost let above girl sometimes mountain cut young talk soon list song being leave family'.split(' ');
  const QUOTES = ['The quick brown fox jumps over the lazy dog while the bored cat watches from the warm windowsill.', 'Privacy is not about having something to hide; it is about having something to protect.', 'Simple tools that run on your own device are fast, private and work without a connection.', 'Measure twice and cut once, because a careful plan saves far more time than it costs.'];
  let mode = $state<'words' | 'quote'>('words'), seconds = $state(60), punct = $state(false);
  let target = $state(''), typed = $state(''), started = $state(0), now = $state(0), done = $state(false), raf = 0, input: HTMLTextAreaElement | undefined = $state();
  let best = $state(0);
  try { best = Number(localStorage.getItem('typing-best') ?? 0) || 0; } catch { /* storage may be blocked */ }
  function make() {
    if (mode === 'quote') return QUOTES[Math.floor(Math.random() * QUOTES.length)];
    const pick = () => WORDS[Math.floor(Math.random() * WORDS.length)];
    return Array.from({ length: 220 }, (_, i) => { let w = pick(); if (punct) { if (i % 9 === 0) w = w[0].toUpperCase() + w.slice(1); if (i % 7 === 6) w += [',', '.', ';', '?'][i % 4]; } return w; }).join(' ');
  }
  function reset() { cancelAnimationFrame(raf); target = make(); typed = ''; started = 0; now = 0; done = false; queueMicrotask(() => input?.focus()); }
  reset();
  const elapsed = $derived(started ? (now - started) / 1000 : 0);
  const remaining = $derived(mode === 'words' ? Math.max(0, seconds - elapsed) : 0);
  const correct = $derived([...typed].filter((c, i) => c === target[i]).length);
  const wpm = $derived(elapsed > 0 ? correct / 5 / (elapsed / 60) : 0);
  const raw = $derived(elapsed > 0 ? typed.length / 5 / (elapsed / 60) : 0);
  const accuracy = $derived(typed.length ? (correct / typed.length) * 100 : 100);
  function tick() { now = performance.now(); if (mode === 'words' && now - started >= seconds * 1000) finish(); else raf = requestAnimationFrame(tick); }
  function finish() { cancelAnimationFrame(raf); now = mode === 'words' ? started + seconds * 1000 : performance.now(); done = true; if (wpm > best) { best = Math.round(wpm); try { localStorage.setItem('typing-best', String(best)); } catch { /* ignore */ } } }
  function onInput(e: Event) {
    if (done) return; const v = (e.target as HTMLTextAreaElement).value;
    if (!started && v.length) { started = performance.now(); now = started; raf = requestAnimationFrame(tick); }
    typed = v.slice(0, target.length);
    if (mode === 'quote' && typed.length === target.length) finish();
  }
  const shown = $derived(target.slice(0, Math.max(typed.length + 160, 260)));
  onDestroy(() => cancelAnimationFrame(raf));
</script>

<div class="tt">
  <div class="bar">
    <label>Test <select bind:value={mode} onchange={reset}><option value="words">Timed words</option><option value="quote">Sentence</option></select></label>
    {#if mode === 'words'}<label>Length <select bind:value={seconds} onchange={reset}><option value={15}>15 s</option><option value={30}>30 s</option><option value={60}>60 s</option><option value={120}>2 min</option></select></label>
      <label class="chk"><input type="checkbox" bind:checked={punct} onchange={reset} /> Capitals & punctuation</label>{/if}
    <button onclick={reset}>Restart</button>
  </div>
  <div class="stats" aria-live="polite">
    <div><b>{Math.round(wpm)}</b><span>WPM</span></div><div><b>{accuracy.toFixed(0)}%</b><span>accuracy</span></div>
    <div><b>{mode === 'words' ? Math.ceil(remaining) : elapsed.toFixed(1)}</b><span>{mode === 'words' ? 'seconds left' : 'seconds'}</span></div><div><b>{Math.round(raw)}</b><span>raw WPM</span></div><div><b>{best || '—'}</b><span>your best</span></div>
  </div>
  <div class="text" aria-hidden="true">{#each shown as ch, i}<span class:ok={i < typed.length && typed[i] === ch} class:bad={i < typed.length && typed[i] !== ch} class:cur={i === typed.length && !done}>{ch}</span>{/each}</div>
  <textarea bind:this={input} value={typed} oninput={onInput} disabled={done} spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Type the text shown above" placeholder={started ? '' : 'Start typing to begin…'}></textarea>
  {#if done}<p class="res">Done — <b>{Math.round(wpm)} words per minute</b> at {accuracy.toFixed(1)}% accuracy ({correct} correct characters). <button class="primary" onclick={reset}>Try again</button></p>{/if}
  <p class="hint">WPM counts five correct characters as one word. Your best score stays in this browser only.</p>
</div>

<style>
  .tt { display: flex; flex-direction: column; gap: 14px; }
  .bar { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; font-size: 13px; color: var(--ink-dim); }
  .bar label { display: flex; align-items: center; gap: 6px; } .chk { cursor: pointer; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 4px 6px; }
  .stats { display: flex; flex-wrap: wrap; gap: 8px; }
  .stats div { display: flex; flex-direction: column; min-width: 88px; padding: 8px 12px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); }
  .stats b { font: 600 24px/1.1 var(--font-family-mono, ui-monospace, monospace); color: var(--ink); font-variant-numeric: tabular-nums; } .stats span { font-size: 11px; color: var(--muted); }
  .text { font: 18px/1.7 var(--font-family-mono, ui-monospace, monospace); color: var(--muted); padding: 14px 16px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); max-height: 9.5em; overflow: hidden; word-break: break-word; }
  .ok { color: var(--ink); } .bad { color: #e0556b; background: color-mix(in srgb, #e0556b 15%, transparent); } .cur { border-left: 2px solid var(--accent); margin-left: -2px; }
  textarea { width: 100%; min-height: 70px; resize: vertical; background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 10px 12px; font: 16px/1.5 var(--font-family-mono, ui-monospace, monospace); box-sizing: border-box; }
  textarea:focus { outline: none; border-color: var(--accent); }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; padding: 6px 14px; cursor: pointer; } button:hover { border-color: var(--accent); }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; margin-left: 8px; }
  .res { margin: 0; font-size: 14px; color: var(--ink); } .hint { margin: 0; font-size: 12px; color: var(--muted); }
</style>
