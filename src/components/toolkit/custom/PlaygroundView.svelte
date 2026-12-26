<script lang="ts">
  import type { ToolDef } from '../../../lib/toolkit/types';
  let { def }: { def: ToolDef } = $props();
  const mode = $derived('html' as 'html' | 'css' | 'js');
  const KEY = 'dataprep:toolkit-playground:';
  const SAMPLES = { html: { html: '<h1>Hello</h1>\n<p>Edit me — the preview updates as you type.</p>\n<button id="b">Click</button>', css: 'body { font-family: system-ui; padding: 24px }\nh1 { color: #4f46e5 }', js: 'document.getElementById("b").onclick = () => alert("Hi!")' }, css: { html: '<div class="card">\n  <h2>Card</h2>\n  <p>Style me with the CSS tab.</p>\n</div>', css: '.card {\n  max-width: 280px; padding: 20px;\n  border-radius: 14px; background: #fff;\n  box-shadow: 0 10px 30px rgba(0,0,0,.15);\n  font-family: system-ui;\n}\nbody { background: #eef2ff; padding: 30px }', js: '' }, js: { html: '', css: '', js: 'const nums = [1, 2, 3, 4, 5];\nconsole.log("sum", nums.reduce((a, b) => a + b, 0));\nconsole.table(nums.map(n => ({ n, square: n * n })));\nconsole.warn("this is a warning");' } } as const;
  let html = $state(''), css = $state(''), js = $state(''), tab = $state<'html' | 'css' | 'js'>('html'), logs = $state<{ t: string; m: string }[]>([]), nonce = $state(0), auto = $state(true);
  $effect(() => { const s = (() => { try { return JSON.parse(localStorage.getItem(KEY + mode) ?? 'null'); } catch { return null; } })() ?? SAMPLES[mode]; html = s.html; css = s.css; js = s.js; tab = mode === 'js' ? 'js' : mode === 'css' ? 'css' : 'html'; logs = []; });
  $effect(() => { const v = JSON.stringify({ html, css, js }); try { localStorage.setItem(KEY + mode, v); } catch { /* ignore */ } });
  const bridge = `<script>(function(){var p=function(t,a){parent.postMessage({jk:1,t:t,m:Array.prototype.map.call(a,function(x){try{return typeof x==='string'?x:JSON.stringify(x,null,2)}catch(e){return String(x)}}).join(' ')},'*')};['log','info','warn','error','table'].forEach(function(k){var o=console[k];console[k]=function(){p(k,arguments);o.apply(console,arguments)}});addEventListener('error',function(e){p('error',[e.message])});addEventListener('unhandledrejection',function(e){p('error',['Unhandled: '+e.reason])})})()<\/script>`;
  const doc = $derived(`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'"><style>${css}</style></head><body>${html}${bridge}<script>try{${js.replace(/<\/script/gi, '<\\/script')}}catch(e){console.error(e.message)}<\/script></body></html>`);
  let shown = $state('');
  $effect(() => { const d = doc; if (auto) { const t = setTimeout(() => { logs = []; shown = d; nonce++; }, 350); return () => clearTimeout(t); } });
  function run() { logs = []; shown = doc; nonce++; }
  let runner = $state<HTMLIFrameElement>();
  function onMsg(e: MessageEvent) {
    if (!runner || e.source !== runner.contentWindow || e.origin !== 'null') return;
    const m = e.data;
    if (m?.jk !== 1 || typeof m.m !== 'string' || !['log','info','warn','error','table'].includes(m.t)) return;
    logs = [...logs, { t: m.t, m: m.m.slice(0, 8192) }].slice(-200);
  }
  const tabs = $derived(mode === 'js' ? (['js'] as const) : (['html', 'css', 'js'] as const));
</script>
<svelte:window onmessage={onMsg} />
<div class="pg">
  <div class="tabs" role="tablist">{#each tabs as t}<button role="tab" aria-selected={tab === t} class:on={tab === t} onclick={() => (tab = t)}>{t.toUpperCase()}</button>{/each}<span class="sp"></span><label class="chk"><input type="checkbox" bind:checked={auto} /> Auto-run</label>{#if !auto}<button class="primary" onclick={run}>Run ▶</button>{/if}</div>
  {#if tab === 'html'}<textarea bind:value={html} spellcheck="false" aria-label="HTML"></textarea>{:else if tab === 'css'}<textarea bind:value={css} spellcheck="false" aria-label="CSS"></textarea>{:else}<textarea bind:value={js} spellcheck="false" aria-label="JavaScript"></textarea>{/if}
  {#if mode !== 'js'}{#key nonce}<iframe bind:this={runner} referrerpolicy="no-referrer" title="Preview" sandbox="allow-scripts allow-modals" srcdoc={shown}></iframe>{/key}{:else}{#key nonce}<iframe bind:this={runner} referrerpolicy="no-referrer" title="Runner" sandbox="allow-scripts" srcdoc={shown} style="display:none"></iframe>{/key}{/if}
  <div class="con"><div class="ch"><span>Console</span><button class="link" onclick={() => (logs = [])}>clear</button></div>{#each logs as l}<pre class={l.t}>{l.m}</pre>{:else}<p class="empty">Nothing logged yet.</p>{/each}</div>
  <p class="note">Sandboxed preview. External scripts, assets and network requests are restricted. Only run code you trust.</p>
</div>
<style>
  .pg { display: flex; flex-direction: column; gap: 10px; } .tabs { display: flex; gap: 4px; align-items: center; border-bottom: 1px solid var(--border); } .tabs button[role=tab] { background: none; border: 0; border-bottom: 2px solid transparent; color: var(--ink-dim); font: inherit; font-size: 12px; font-weight: 700; padding: 6px 12px; cursor: pointer; } .tabs button.on { color: var(--ink); border-color: var(--accent); } .sp { flex: 1; }
  textarea { width: 100%; min-height: 200px; resize: vertical; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: 12px/1.5 var(--font-family-mono, ui-monospace, monospace); padding: 10px; box-sizing: border-box; tab-size: 2; }
  iframe { width: 100%; height: 280px; border: 1px solid var(--border); border-radius: var(--r-s, 4px); background: #fff; } .chk { display: flex; gap: 5px; align-items: center; font-size: 12px; color: var(--ink-dim); } .primary { background: var(--accent); border: 0; color: var(--accent-ink); border-radius: var(--r-s, 4px); font: inherit; font-size: 12px; font-weight: 600; padding: 4px 12px; cursor: pointer; }
  .con { border: 1px solid var(--border); border-radius: var(--r-s, 4px); background: var(--bg); max-height: 200px; overflow: auto; } .ch { display: flex; justify-content: space-between; padding: 4px 10px; font-size: 11px; font-weight: 700; color: var(--muted); border-bottom: 1px solid var(--border); text-transform: uppercase; letter-spacing: .06em; } .link { all: unset; cursor: pointer; text-decoration: underline; font-size: 11px; font-weight: 400; }
  pre { margin: 0; padding: 3px 10px; font: 12px var(--font-family-mono, monospace); white-space: pre-wrap; border-bottom: 1px solid color-mix(in srgb, var(--border) 50%, transparent); color: var(--ink); } pre.warn { color: var(--warn, #d9a441); } pre.error { color: var(--err); } .empty { margin: 0; padding: 8px 10px; color: var(--muted); font-size: 12px; } .note { margin: 0; font-size: 12px; color: var(--muted); }
</style>
