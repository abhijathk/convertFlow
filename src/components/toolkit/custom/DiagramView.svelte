<script lang="ts">
  import { onDestroy } from 'svelte';
  import DOMPurify from 'dompurify';
  // Diagrams as code: Mermaid (flowcharts, sequence, class, state, ER, Gantt, pie, timeline…) and Markdown mind maps
  // (markmap). Both libraries load once from jsDelivr; diagrams render in this tab and export as SVG or PNG.
  const MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs';
  const MM_LIB = 'https://cdn.jsdelivr.net/npm/markmap-lib@0.18.13/+esm', MM_VIEW = 'https://cdn.jsdelivr.net/npm/markmap-view@0.18.13/+esm';
  const T: Record<string, string> = {
    Flowchart: 'flowchart TD\n  A[Idea] --> B{Worth doing?}\n  B -- Yes --> C[Plan it]\n  B -- No --> D[Park it]\n  C --> E[Build]\n  E --> F((Ship))',
    Sequence: 'sequenceDiagram\n  participant U as User\n  participant A as App\n  participant S as Server\n  U->>A: Click "Save"\n  A->>S: POST /notes\n  S-->>A: 201 Created\n  A-->>U: Saved ✓',
    Class: 'classDiagram\n  class Animal {\n    +String name\n    +speak() String\n  }\n  class Dog {\n    +fetch()\n  }\n  class Cat {\n    +purr()\n  }\n  Animal <|-- Dog\n  Animal <|-- Cat',
    State: 'stateDiagram-v2\n  [*] --> Draft\n  Draft --> Review: submit\n  Review --> Draft: changes requested\n  Review --> Published: approve\n  Published --> [*]',
    'Entity relationship': 'erDiagram\n  CUSTOMER ||--o{ ORDER : places\n  ORDER ||--|{ LINE_ITEM : contains\n  PRODUCT ||--o{ LINE_ITEM : "appears in"\n  CUSTOMER {\n    int id\n    string name\n  }',
    Gantt: 'gantt\n  title Website relaunch\n  dateFormat YYYY-MM-DD\n  section Design\n  Wireframes :a1, 2027-01-04, 7d\n  Visual design :after a1, 10d\n  section Build\n  Front end :b1, 2027-01-18, 14d\n  Launch :milestone, 2027-02-05, 0d',
    Pie: 'pie title Where the time goes\n  "Meetings" : 30\n  "Focus work" : 45\n  "Email" : 15\n  "Breaks" : 10',
    Timeline: 'timeline\n  title History of the web\n  1991 : First website\n  1995 : JavaScript\n  2004 : Web 2.0\n  2008 : HTML5 draft\n  2017 : WebAssembly',
    'Git graph': 'gitGraph\n  commit\n  branch feature\n  checkout feature\n  commit\n  commit\n  checkout main\n  merge feature\n  commit',
    Mindmap: 'mindmap\n  root((Project))\n    Goals\n      Faster\n      Cheaper\n    Team\n      Design\n      Engineering\n    Risks',
    Quadrant: 'quadrantChart\n  title Effort vs impact\n  x-axis Low effort --> High effort\n  y-axis Low impact --> High impact\n  quadrant-1 Plan\n  quadrant-2 Do now\n  quadrant-3 Skip\n  quadrant-4 Delegate\n  Dark mode: [0.3, 0.6]\n  Rewrite: [0.9, 0.7]\n  Typo fix: [0.1, 0.2]',
  };
  const MD = '# Learning a language\n\n## Listening\n- Podcasts\n- Films with subtitles\n\n## Speaking\n- Language exchange\n- Shadowing\n\n## Reading\n- Graded readers\n- News\n  - Slow news sites\n\n## Writing\n- Daily journal\n- Corrections from a tutor';
  let { def }: { def?: { id: string } } = $props();
  let tab = $state<'mermaid' | 'mind'>(def?.id === 'mind-map' ? 'mind' : 'mermaid');
  let code = $state(T.Flowchart), md = $state(MD), theme = $state<'default' | 'dark' | 'forest' | 'neutral'>('default'), svg = $state(''), err = $state(''), loading = $state(false), host = $state<HTMLDivElement>(), mmSvg = $state<SVGSVGElement>();
  let mermaid: { initialize(o: object): void; render(id: string, c: string): Promise<{ svg: string }> } | null = null, n = 0, timer = 0;
  async function renderMermaid() {
    try {
      if (!mermaid) { loading = true; mermaid = (await import(/* @vite-ignore */ MERMAID)).default; loading = false; }
      mermaid!.initialize({ startOnLoad: false, theme, securityLevel: 'strict', fontFamily: 'system-ui, sans-serif' });
      const r = await mermaid!.render(`cfm${++n}`, code); svg = r.svg; err = '';
    } catch (e) { loading = false; err = String((e as Error).message ?? e).split('\n').slice(0, 3).join('\n'); document.querySelectorAll('[id^="dcfm"]').forEach(x => x.remove()); }
  }
  $effect(() => { if (tab !== 'mermaid') return; void code; void theme; clearTimeout(timer); timer = window.setTimeout(renderMermaid, 350); });
  let mm: { setData(d: unknown): void; fit(): void; destroy?(): void } | null = null, transformer: { transform(s: string): { root: unknown } } | null = null;
  async function renderMind() {
    try {
      if (!transformer) { loading = true; const [lib, view] = await Promise.all([import(/* @vite-ignore */ MM_LIB), import(/* @vite-ignore */ MM_VIEW)]); transformer = new lib.Transformer(); (window as unknown as { __mmView: unknown }).__mmView = view; loading = false; }
      const { root } = transformer!.transform(md); cleanNode(root); const view = (window as unknown as { __mmView: { Markmap: { create(s: SVGSVGElement, o?: object, d?: unknown): typeof mm } } }).__mmView;
      if (!mm) mm = view.Markmap.create(mmSvg!, { duration: 300, maxWidth: 260 }, root); else { mm.setData(root); mm.fit(); }
      err = '';
    } catch (e) { loading = false; err = (e as Error).message; }
  }
  // markmap renders each node's Markdown-to-HTML with innerHTML; strip any raw HTML handlers or scripts first.
  function cleanNode(n: unknown) { const x = n as { content?: unknown; children?: unknown[] }; if (typeof x?.content === 'string') x.content = DOMPurify.sanitize(x.content); x?.children?.forEach(cleanNode); }
  $effect(() => { if (tab !== 'mind') return; void md; clearTimeout(timer); timer = window.setTimeout(renderMind, 300); });
  function currentSvg(): string {
    if (tab === 'mermaid') return svg;
    const s = mmSvg!.cloneNode(true) as SVGSVGElement, b = mmSvg!.getBBox(); const g = mmSvg!.querySelector('g'); const tr = g?.getAttribute('transform') ?? '';
    s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('viewBox', `${b.x - 20} ${b.y - 20} ${b.width + 40} ${b.height + 40}`); s.setAttribute('width', String(Math.round(b.width + 40))); s.setAttribute('height', String(Math.round(b.height + 40))); s.querySelector('g')?.setAttribute('transform', tr.includes('scale') ? '' : tr);
    const st = document.createElementNS('http://www.w3.org/2000/svg', 'style'); st.textContent = [...document.querySelectorAll('style')].map(x => x.textContent ?? '').filter(t => t.includes('markmap')).join('\n'); s.insertBefore(st, s.firstChild);
    return new XMLSerializer().serializeToString(s);
  }
  function dl(b: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function saveSvg() { const s = currentSvg(); if (s) dl(new Blob([s], { type: 'image/svg+xml' }), `${tab === 'mind' ? 'mind-map' : 'diagram'}.svg`); }
  async function savePng() {
    const s = currentSvg(); if (!s) return; const doc = new DOMParser().parseFromString(s, 'image/svg+xml').documentElement as unknown as SVGSVGElement, vb = (doc.getAttribute('viewBox') ?? '0 0 800 600').split(/[\s,]+/).map(Number);
    const w = vb[2] || 800, h = vb[3] || 600, scale = Math.min(4, 2400 / Math.max(w, h)) || 2; doc.setAttribute('width', String(w)); doc.setAttribute('height', String(h));
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(doc)); await img.decode();
    const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale; const x = c.getContext('2d')!; x.fillStyle = theme === 'dark' && tab === 'mermaid' ? '#1e1e1e' : '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob(b => b && dl(b, `${tab === 'mind' ? 'mind-map' : 'diagram'}.png`));
  }
  function key(e: KeyboardEvent) { if (e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget as HTMLTextAreaElement, s = t.selectionStart, v = t.value.slice(0, s) + '  ' + t.value.slice(t.selectionEnd); if (tab === 'mermaid') code = v; else md = v; queueMicrotask(() => t.setSelectionRange(s + 2, s + 2)); } }
  onDestroy(() => { clearTimeout(timer); mm?.destroy?.(); });
</script>

<div class="dg">
  <div class="tabs" role="tablist"><button role="tab" aria-selected={tab === 'mermaid'} class:on={tab === 'mermaid'} onclick={() => (tab = 'mermaid')}>Diagram (Mermaid)</button><button role="tab" aria-selected={tab === 'mind'} class:on={tab === 'mind'} onclick={() => { tab = 'mind'; mm = null; }}>Mind map (Markdown)</button></div>
  <div class="row">
    {#if tab === 'mermaid'}<label>Start from <select onchange={e => { code = T[(e.currentTarget as HTMLSelectElement).value]; }}>{#each Object.keys(T) as k (k)}<option>{k}</option>{/each}</select></label><label>Theme <select bind:value={theme}><option value="default">Default</option><option value="neutral">Neutral</option><option value="forest">Forest</option><option value="dark">Dark</option></select></label>{/if}
    <button class="primary" onclick={saveSvg}>Download SVG</button><button onclick={savePng}>Download PNG</button>{#if tab === 'mermaid'}<button onclick={() => navigator.clipboard.writeText(code)}>Copy code</button>{/if}
  </div>
  <div class="split">
    {#if tab === 'mermaid'}<textarea bind:value={code} onkeydown={key} spellcheck="false" aria-label="Mermaid code"></textarea>{:else}<textarea bind:value={md} onkeydown={key} spellcheck="false" aria-label="Markdown outline"></textarea>{/if}
    <div class="out" class:dark={theme === 'dark' && tab === 'mermaid'}>
      {#if loading}<p class="hint">Loading the diagram engine (once)…</p>{/if}
      {#if tab === 'mermaid'}<div class="svg" bind:this={host}>{@html svg}</div>{:else}<svg bind:this={mmSvg} class="mm"></svg>{/if}
    </div>
  </div>
  {#if err}<pre class="err">{err}</pre>{/if}
  <p class="hint">{tab === 'mermaid' ? 'Mermaid turns plain text into diagrams — the preview updates as you type. Paste the code into GitHub, GitLab, Notion or Obsidian and it renders there too.' : 'Write headings and bullet points; each level becomes a branch. Click a node to fold it, scroll to zoom, drag to pan.'} The engine loads once from jsDelivr; your text stays here.</p>
</div>

<style>
  .dg { display: flex; flex-direction: column; gap: 10px; }
  .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--border); padding-bottom: 8px; } .tabs button { border-color: transparent; } .tabs button.on { border-color: var(--accent); color: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; font-size: 13px; color: var(--ink-dim); } .row label { display: flex; gap: 6px; align-items: center; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover { border-color: var(--accent); } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 4px 6px; }
  .split { display: grid; grid-template-columns: minmax(240px, 2fr) 3fr; gap: 10px; min-height: 420px; }
  textarea { width: 100%; height: 100%; min-height: 420px; box-sizing: border-box; background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 10px 12px; font: 13px/1.55 var(--mono, ui-monospace, monospace); resize: vertical; }
  .out { background: #fff; border: 1px solid var(--border); border-radius: var(--r-m, 6px); overflow: auto; display: flex; align-items: center; justify-content: center; padding: 12px; color: #222; } .out.dark { background: #1e1e1e; }
  .svg { width: 100%; display: flex; justify-content: center; } .svg :global(svg) { max-width: 100%; height: auto; }
  .mm { width: 100%; height: 100%; min-height: 400px; }
  .err { margin: 0; white-space: pre-wrap; font-size: 12px; color: var(--danger, #e5484d); border: 1px solid color-mix(in srgb, var(--danger, #e5484d) 40%, transparent); border-radius: var(--r-s, 4px); padding: 8px 10px; }
  .hint { font-size: 12px; color: var(--muted); margin: 0; }
  @media (max-width: 760px) { .split { grid-template-columns: 1fr; } }
</style>
