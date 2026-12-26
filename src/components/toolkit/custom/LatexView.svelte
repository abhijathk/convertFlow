<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { ToolDef } from '../../../lib/toolkit/types';
  import 'katex/dist/katex.min.css';
  let { def }: { def: ToolDef } = $props();
  void def;
  let src = $state('\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}'), display = $state(true), err = $state(''), html = $state(''), mathml = $state(''), flash = $state(''), katex: typeof import('katex').default | null = null, ready = $state(false), box = $state<HTMLDivElement>();
  const SNIPPETS: [string, string][] = [['Fraction', '\\frac{a}{b}'], ['Square root', '\\sqrt[n]{x}'], ['Sum', '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}'], ['Integral', '\\int_a^b f(x)\\,dx'], ['Limit', '\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1'], ['Matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'], ['Quadratic', 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'], ['Euler', 'e^{i\\pi} + 1 = 0'], ['Cases', 'f(x) = \\begin{cases} x^2 & x \\ge 0 \\\\ -x & x < 0 \\end{cases}'], ['Greek', '\\alpha \\beta \\gamma \\Delta \\Omega'], ['Aligned', '\\begin{aligned} a &= b + c \\\\ &= d \\end{aligned}'], ['Chemistry', '\\ce{H2O}']];
  function render() {
    if (!katex) return; err = '';
    try { html = katex.renderToString(src, { displayMode: display, throwOnError: true, output: 'html', trust: false, strict: 'ignore' }); mathml = katex.renderToString(src, { displayMode: display, throwOnError: true, output: 'mathml', trust: false, strict: 'ignore' }); }
    catch (e) { err = (e as Error).message.replace(/^KaTeX parse error:\s*/, ''); }
  }
  onMount(async () => { katex = (await import('katex')).default; ready = true; });
  $effect(() => { void src; void display; void ready; untrack(render); });
  async function copy(t: string, what: string) { try { await navigator.clipboard.writeText(t); flash = `${what} copied`; } catch { flash = 'Copy failed — select the text and copy it manually.'; } setTimeout(() => (flash = ''), 2000); }
  function page() { const css = '.katex{font:normal 1.21em KaTeX_Main,Times New Roman,serif}'; return `<!doctype html><html><head><meta charset="utf-8"><title>Equation</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css"><style>body{display:grid;place-items:center;min-height:100vh;margin:0;font-family:system-ui}${css}</style></head><body>${html}</body></html>`; }
  function download() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([page()], { type: 'text/html' })); a.download = 'equation.html'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  function insert(s: string) { src = src.trim() ? `${src}\n${s}` : s; }
</script>

<div class="l">
  <label class="fld">LaTeX<textarea bind:value={src} rows="5" spellcheck="false" placeholder={'Type LaTeX math, e.g. \\frac{a}{b}'}></textarea></label>
  <div class="row"><span class="dim">Insert:</span>{#each SNIPPETS.filter(s => !s[1].startsWith('\\ce')) as [n, s]}<button class="chip" onclick={() => insert(s)}>{n}</button>{/each}</div>
  <label class="chk"><input type="checkbox" bind:checked={display} /> Display style (large, centred)</label>
  {#if err}<div class="error" role="alert">{err}</div>{/if}
  <div class="preview" bind:this={box} aria-live="polite" aria-label="Rendered equation">{#if !ready}<span class="dim">Loading…</span>{:else if html && !err}{@html html}{:else if !err}<span class="dim">Nothing to show yet</span>{/if}</div>
  <div class="row"><button onclick={() => copy(src, 'LaTeX')}>Copy LaTeX</button><button onclick={() => copy(html, 'HTML')} disabled={!html || !!err}>Copy HTML</button><button onclick={() => copy(mathml, 'MathML')} disabled={!mathml || !!err}>Copy MathML</button><button onclick={download} disabled={!html || !!err}>Download page</button>{#if flash}<span class="ok" role="status">{flash}</span>{/if}</div>
  <p class="dim">Powered by KaTeX; supports most LaTeX math commands, matrices, cases and alignment. The HTML needs KaTeX’s stylesheet to look right; MathML needs none.</p>
</div>

<style>
  .l { display: flex; flex-direction: column; gap: 12px; min-width: 0; } .fld { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
  textarea { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: 13px/1.5 var(--font-family-mono, ui-monospace, monospace); padding: 8px 10px; resize: vertical; width: 100%; box-sizing: border-box; }
  .row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; } .dim { color: var(--muted); font-size: 12px; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; min-height: 32px; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .45; cursor: default; } .chip { padding: 3px 10px; min-height: 0; font-size: 12px; border-radius: 999px; }
  .chk { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink-dim); }
  .preview { min-height: 90px; padding: 18px 14px; border: 1px solid var(--border); border-radius: var(--r-m, 6px); background: var(--surface); overflow: auto; display: grid; place-items: center; font-size: 1.15em; color: var(--ink); }
  .error { border: 1px solid color-mix(in srgb, var(--err) 40%, transparent); background: color-mix(in srgb, var(--err) 10%, transparent); border-radius: var(--r-s, 4px); padding: 8px 12px; font: 12px/1.4 var(--font-family-mono, ui-monospace, monospace); white-space: pre-wrap; } .ok { color: var(--ok); font-size: 13px; }
</style>
