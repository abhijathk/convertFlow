<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { ToolDef } from '../../../lib/toolkit/types';
  import { evaluate, formatNumber, CalcError, type Angle, type NumFormat } from '../../../lib/toolkit/sci-core';
  let { def }: { def: ToolDef } = $props();
  void def;
  interface Btn { l: string; ins?: string; act?: string; kind?: string; alt?: { l: string; ins: string }; hyp?: { l: string; ins: string }; label?: string }
  const FN: Btn[] = [
    { l: 'sin', ins: 'sin(', alt: { l: 'sin⁻¹', ins: 'asin(' }, hyp: { l: 'sinh', ins: 'sinh(' } }, { l: 'cos', ins: 'cos(', alt: { l: 'cos⁻¹', ins: 'acos(' }, hyp: { l: 'cosh', ins: 'cosh(' } }, { l: 'tan', ins: 'tan(', alt: { l: 'tan⁻¹', ins: 'atan(' }, hyp: { l: 'tanh', ins: 'tanh(' } }, { l: 'ln', ins: 'ln(', alt: { l: 'eˣ', ins: 'exp(' } }, { l: 'log', ins: 'log(', alt: { l: '10ˣ', ins: '10^' } },
    { l: 'x²', ins: '^2', alt: { l: '√x', ins: 'sqrt(' } }, { l: 'x³', ins: '^3', alt: { l: '∛x', ins: 'cbrt(' } }, { l: 'xʸ', ins: '^', alt: { l: 'ʸ√x', ins: 'root(' } }, { l: '1/x', ins: '1/(' , alt: { l: '|x|', ins: 'abs(' } }, { l: 'n!', ins: '!', alt: { l: 'Γ(x)', ins: 'gamma(' } },
    { l: 'nCr', ins: 'nCr(' , alt: { l: 'nPr', ins: 'nPr(' } }, { l: 'mod', ins: ' mod ', alt: { l: 'gcd', ins: 'gcd(' } }, { l: 'EXP', ins: 'E', alt: { l: 'lcm', ins: 'lcm(' } }, { l: 'π', ins: 'π', alt: { l: 'φ', ins: 'φ' } }, { l: 'e', ins: 'e', alt: { l: 'τ', ins: 'τ' } },
    { l: '(', ins: '(' }, { l: ')', ins: ')' }, { l: ',', ins: ',' }, { l: 'rand', ins: 'rand()', alt: { l: 'round', ins: 'round(' } }, { l: 'Ans', ins: 'ans' },
  ];
  const PAD: Btn[] = [
    { l: 'AC', act: 'ac', kind: 'clr' }, { l: '⌫', act: 'back', kind: 'clr', label: 'Backspace' }, { l: '%', ins: '%', kind: 'op' }, { l: '÷', ins: '÷', kind: 'op' },
    { l: '7', ins: '7', kind: 'num' }, { l: '8', ins: '8', kind: 'num' }, { l: '9', ins: '9', kind: 'num' }, { l: '×', ins: '×', kind: 'op' },
    { l: '4', ins: '4', kind: 'num' }, { l: '5', ins: '5', kind: 'num' }, { l: '6', ins: '6', kind: 'num' }, { l: '−', ins: '−', kind: 'op' },
    { l: '1', ins: '1', kind: 'num' }, { l: '2', ins: '2', kind: 'num' }, { l: '3', ins: '3', kind: 'num' }, { l: '+', ins: '+', kind: 'op' },
    { l: '±', act: 'neg', kind: 'op', label: 'Change sign' }, { l: '0', ins: '0', kind: 'num' }, { l: '.', ins: '.', kind: 'num' }, { l: '=', act: 'eq', kind: 'eq', label: 'Equals' },
  ];
  const HKEY = 'dataprep:sci-history', FKEY = 'dataprep:sci-settings';
  let expr = $state(''), result = $state(''), error = $state(''), angle = $state<Angle>('deg'), second = $state(false), hyp = $state(false), fmt = $state<NumFormat>('auto'), digits = $state(8), mem = $state(0), ans = $state(0), fresh = $state(false), flash = $state('');
  let history = $state<{ e: string; r: string; v: number }[]>([]), showHist = $state(true), input = $state<HTMLInputElement>();
  const save = () => { try { localStorage.setItem(HKEY, JSON.stringify(history.slice(0, 60))); localStorage.setItem(FKEY, JSON.stringify({ angle, fmt, digits, mem })); } catch { /* storage may be unavailable */ } };
  onMount(() => { try { history = JSON.parse(localStorage.getItem(HKEY) ?? '[]'); const s = JSON.parse(localStorage.getItem(FKEY) ?? '{}'); angle = s.angle ?? 'deg'; fmt = s.fmt ?? 'auto'; digits = s.digits ?? 8; mem = Number(s.mem) || 0; } catch { /* ignore */ } input?.focus(); });
  const vars = () => ({ ans, M: mem });
  const fmtNum = (v: number) => formatNumber(v, fmt, digits);
  const preview = $derived.by(() => { if (!expr.trim() || error) return ''; try { return fmtNum(evaluate(expr, { angle, vars: vars() })); } catch { return ''; } });
  function label(b: Btn) { const h = hyp && b.hyp, a = second && b.alt && !h; return h ? b.hyp!.l : a ? b.alt!.l : b.l; }
  function pick(b: Btn): string { return hyp && b.hyp ? b.hyp.ins : second && b.alt ? b.alt.ins : b.ins ?? ''; }
  async function insert(text: string) {
    const el = input; if (!el) { expr += text; return; }
    error = ''; let base = expr, s = el.selectionStart ?? expr.length, e = el.selectionEnd ?? s;
    if (fresh) { fresh = false; if (/^[+\-−×÷*/^%!]|^ mod /.test(text) && !/^[−-]\d/.test(text)) { base = 'ans'; s = e = 3; } else if (!/^[)\]]/.test(text)) { base = ''; s = e = 0; } }
    expr = base.slice(0, s) + text + base.slice(e); await tick(); const pos = s + text.length; el.focus(); el.setSelectionRange(pos, pos);
  }
  async function back() {
    const el = input; if (!el) return; error = ''; fresh = false; const s = el.selectionStart ?? expr.length, e = el.selectionEnd ?? s; let from = s;
    if (s !== e) expr = expr.slice(0, s) + expr.slice(e);
    else if (s > 0) { const m = expr.slice(0, s).match(/(?:a?(?:sin|cos|tan)h?|ln|log2|log10|log|sqrt|cbrt|exp|abs|root|nCr|nPr|gcd|lcm|gamma|round|rand)\($|ans$| mod $/), n = m ? m[0].length : 1; from = s - n; expr = expr.slice(0, from) + expr.slice(s); }
    await tick(); el.focus(); el.setSelectionRange(from, from);
  }
  function ac() { expr = ''; result = ''; error = ''; fresh = false; input?.focus(); }
  function neg() { const t = expr.trim(); if (!t) { void insert('−'); return; } if (fresh) { expr = `−(${t})`; fresh = false; return; } expr = /^[−-]\(.*\)$/.test(t) ? t.slice(2, -1) : /^[−-]/.test(t) ? t.slice(1) : `−(${t})`; }
  function equals() {
    if (!expr.trim()) return; const open = (expr.match(/\(/g) ?? []).length - (expr.match(/\)/g) ?? []).length, src = expr + ')'.repeat(Math.max(0, open));
    try { const v = evaluate(src, { angle, vars: vars() }), r = fmtNum(v); result = r; error = ''; ans = v; history = [{ e: src, r, v }, ...history.filter(h => !(h.e === src && h.r === r))].slice(0, 60); expr = src; fresh = true; save(); } catch (e) { error = e instanceof CalcError ? e.message : 'Could not calculate that.'; result = ''; }
  }
  function press(b: Btn) { if (b.act === 'ac') ac(); else if (b.act === 'back') void back(); else if (b.act === 'neg') neg(); else if (b.act === 'eq') equals(); else void insert(pick(b)); }
  function memOp(op: 'mc' | 'mr' | 'm+' | 'm-') {
    if (op === 'mc') mem = 0; else if (op === 'mr') void insert('M'); else { let v = NaN; try { v = expr.trim() ? evaluate(expr, { angle, vars: vars() }) : ans; } catch { error = 'Evaluate a valid expression before using memory.'; return; } mem += op === 'm+' ? v : -v; } save();
  }
  function key(e: KeyboardEvent) { if (e.key === 'Enter') { e.preventDefault(); equals(); } else if (e.key === 'Escape') { e.stopPropagation(); ac(); } else if (fresh && e.key.length === 1 && !e.ctrlKey && !e.metaKey) { if (/[+\-*/^%]/.test(e.key)) { e.preventDefault(); void insert(e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key === '-' ? '−' : e.key); } else { expr = ''; fresh = false; } } else if (error) error = ''; }
  async function copy(t: string, what: string) { try { await navigator.clipboard.writeText(t); flash = `${what} copied`; } catch { flash = 'Copy failed'; } setTimeout(() => (flash = ''), 1500); }
  function useHist(h: { e: string; r: string }, which: 'e' | 'r') { fresh = false; void insert(which === 'e' ? h.e : h.r); }
  const shown = $derived(error ? '' : result || preview);
</script>

<div class="sc">
  <div class="main">
    <div class="bar">
      <div class="seg" role="group" aria-label="Angle unit">{#each [['deg', 'DEG'], ['rad', 'RAD'], ['grad', 'GRAD']] as [k, l]}<button class:on={angle === k} onclick={() => { angle = k as Angle; save(); }}>{l}</button>{/each}</div>
      <button class="tog" class:on={second} onclick={() => (second = !second)} aria-pressed={second} title="Inverse and alternate functions">2nd</button>
      <button class="tog" class:on={hyp} onclick={() => (hyp = !hyp)} aria-pressed={hyp} title="Hyperbolic functions">hyp</button>
      <span class="sp"></span>
      <label class="fmt">Format <select bind:value={fmt} onchange={save}><option value="auto">Auto</option><option value="fix">Fixed</option><option value="sci">Scientific</option><option value="eng">Engineering</option></select></label>
      {#if fmt !== 'auto'}<label class="fmt">Digits <input type="number" min="0" max="12" bind:value={digits} onchange={save} /></label>{/if}
    </div>
    <div class="screen" aria-live="polite">
      <div class="indic"><span class:on={mem !== 0}>M{mem !== 0 ? ` = ${fmtNum(mem)}` : ''}</span><span>{angle.toUpperCase()}</span>{#if second}<span class="on">2nd</span>{/if}{#if hyp}<span class="on">hyp</span>{/if}</div>
      <input bind:this={input} class="expr" bind:value={expr} onkeydown={key} oninput={() => { error = ''; if (fresh) fresh = false; }} spellcheck="false" autocomplete="off" inputmode="text" aria-label="Expression" placeholder="0" />
      <div class="res" class:err={!!error} class:pv={!result && !!preview}>{#if error}{error}{:else}{shown || ' '}{/if}</div>
    </div>
    <div class="memrow" role="group" aria-label="Memory">{#each [['mc', 'MC'], ['mr', 'MR'], ['m+', 'M+'], ['m-', 'M−']] as [k, l]}<button onclick={() => memOp(k as 'mc')}>{l}</button>{/each}<span class="sp"></span><button onclick={() => copy(result || preview || expr, 'Result')} disabled={!shown}>Copy result</button>{#if flash}<span class="ok" role="status">{flash}</span>{/if}</div>
    <div class="keys">
      <div class="fns" role="group" aria-label="Functions">{#each FN as b}<button class="fn" class:alt={(second && b.alt) || (hyp && b.hyp)} onclick={() => press(b)} aria-label={label(b)}>{label(b)}</button>{/each}</div>
      <div class="pad" role="group" aria-label="Keypad">{#each PAD as b}<button class={b.kind} onclick={() => press(b)} aria-label={b.label ?? b.l}>{b.l}</button>{/each}</div>
    </div>
    <p class="hint">Type with your keyboard too: <code>2π</code>, <code>sin(30)</code>, <code>5!</code>, <code>200+10%</code>, <code>nCr(5,2)</code>, <code>√16</code>. Press Enter for the answer; <code>ans</code> is the last result, <code>M</code> the memory.</p>
  </div>
  <aside class="hist" class:closed={!showHist}>
    <div class="hh"><strong>History</strong><span class="sp"></span>{#if history.length}<button class="link" onclick={() => { history = []; save(); }}>Clear</button>{/if}<button class="link tgl" onclick={() => (showHist = !showHist)}>{showHist ? 'Hide' : 'Show'}</button></div>
    {#if showHist}{#if history.length}<ul>{#each history as h}<li><button class="e" onclick={() => useHist(h, 'e')} title="Use this expression">{h.e}</button><button class="r" onclick={() => useHist(h, 'r')} title="Use this result">= {h.r}</button></li>{/each}</ul>{:else}<p class="empty">Your calculations will appear here.</p>{/if}{/if}
  </aside>
</div>

<style>
  .sc { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; width: 100%; }
  .main { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .bar, .memrow { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; } .sp { flex: 1; }
  .seg { display: flex; border: 1px solid var(--border); border-radius: var(--r-m, 6px); overflow: hidden; } .seg button { border: 0; border-radius: 0; background: none; padding: 6px 14px; min-height: 34px; font-size: 13px; } .seg button.on { background: var(--accent); color: var(--accent-ink); font-weight: 700; }
  button { background: var(--bg); border: 1px solid var(--border); color: var(--ink); font: inherit; font-size: 14px; border-radius: var(--r-m, 6px); cursor: pointer; min-height: 38px; padding: 0 8px; transition: background .08s, border-color .08s; } button:hover:not(:disabled) { border-color: var(--accent); } button:active:not(:disabled) { transform: translateY(1px); } button:disabled { opacity: .45; cursor: default; }
  .tog { min-height: 34px; font-size: 13px; padding: 0 16px; } .tog.on { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); font-weight: 700; }
  .fmt { font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 6px; } .fmt select, .fmt input { background: var(--bg); border: 1px solid var(--border); color: var(--ink); border-radius: var(--r-s, 4px); font: inherit; font-size: 12px; padding: 3px 6px; } .fmt input { width: 54px; }
  .screen { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 8px 12px 10px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .indic { display: flex; gap: 10px; font-size: 11px; color: var(--muted); min-height: 14px; } .indic .on { color: var(--accent); font-weight: 600; }
  .expr { background: none; border: 0; outline: 0; color: var(--ink); font: 26px/1.3 var(--font-family-mono, ui-monospace, monospace); width: 100%; text-align: right; padding: 2px 0; min-width: 0; } .expr::placeholder { color: var(--muted); }
  .res { font: 600 38px/1.2 var(--font-family-mono, ui-monospace, monospace); text-align: right; color: var(--ink); overflow-wrap: anywhere; min-height: 36px; font-variant-numeric: tabular-nums; } .res.pv { color: var(--muted); } .res.err { color: var(--err); font-size: 14px; font-weight: 500; font-family: inherit; line-height: 1.4; }
  .memrow button { min-height: 38px; font-size: 13px; padding: 0 16px; } .ok { font-size: 12px; color: var(--ok); }
  .keys { display: grid; grid-template-columns: 5fr 4fr; gap: 14px; align-items: stretch; }
  .fns { display: grid; grid-template-columns: repeat(5, 1fr); grid-auto-rows: minmax(60px, 1fr); gap: 8px; } .pad { display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: minmax(60px, 1fr); gap: 8px; }
  .fn { font-size: 15px; min-height: 60px; color: var(--ink-dim); background: color-mix(in srgb, var(--ink) 5%, var(--bg)); } .fn.alt { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 50%, var(--border)); }
  .pad .num { background: color-mix(in srgb, var(--ink) 8%, var(--bg)); font-weight: 600; font-size: 22px; } .pad .op { color: var(--accent); font-size: 22px; } .pad .clr { color: var(--err); } .pad .eq { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); font-size: 26px; font-weight: 700; } .pad button { min-height: 60px; }
  .hint { margin: 0; font-size: 12px; color: var(--muted); line-height: 1.55; } .hint code { background: var(--bg); padding: 1px 5px; border-radius: var(--r-s, 3px); font-size: 11.5px; }
  .hist { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 10px; min-width: 0; max-height: 420px; display: flex; flex-direction: column; width: 100%; box-sizing: border-box; } .hh { display: flex; align-items: center; gap: 8px; font-size: 13px; } .link { border: 0; background: none; min-height: 0; padding: 2px 4px; font-size: 12px; color: var(--ink-dim); text-decoration: underline; }
  .hist ul { list-style: none; margin: 10px 0 0; padding: 0; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px 18px; } .hist li { border-bottom: 1px solid var(--border); padding-bottom: 5px; display: flex; flex-direction: column; align-items: flex-end; } .hist li button { border: 0; background: none; min-height: 0; padding: 1px 2px; font-family: var(--font-family-mono, ui-monospace, monospace); max-width: 100%; overflow-wrap: anywhere; text-align: right; } .hist .e { font-size: 12px; color: var(--muted); } .hist .r { font-size: 15px; font-weight: 600; } .hist .empty { color: var(--muted); font-size: 12px; margin: 8px 0 0; }
  button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  @media (max-width: 820px) { .hist { max-height: 300px; } }
  @media (max-width: 700px) { .keys { grid-template-columns: minmax(0, 1fr); } .fns { grid-auto-rows: minmax(48px, 1fr); } .fn { min-height: 48px; font-size: 13px; } .pad button { min-height: 56px; } .expr { font-size: 20px; } .res { font-size: 28px; } }
</style>
