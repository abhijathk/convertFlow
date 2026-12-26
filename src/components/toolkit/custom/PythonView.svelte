<script lang="ts">
  import { pythonSandbox } from '../../../lib/toolkit/python-sandbox';
  import { onDestroy } from 'svelte';
  // Python playground on Pyodide (CPython compiled to WebAssembly) in a Web Worker. Imports such as numpy, pandas,
  // matplotlib and scikit-learn are fetched automatically; matplotlib figures appear as images; files you add are in
  // the working folder and files your code writes can be downloaded.
  const PYO = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';
  const WORKER = `

let py = null;
const out = (kind, text) => postMessage({ type: 'out', kind, text });
async function ready() {
  if (py) return py;
  postMessage({ type: 'status', text: 'Starting Python…' });
  const { loadPyodide } = await import('${PYO}pyodide.mjs');
  py = await loadPyodide({ indexURL: '${PYO}', stdout: t => out('stdout', t), stderr: t => out('stderr', t) });
  py.FS.mkdirTree('/home/pyodide'); py.FS.chdir('/home/pyodide');
  await py.runPythonAsync("import os, sys, io, base64\\nos.environ['MPLBACKEND'] = 'AGG'");
  return py;
}
const listFiles = () => { const r = []; for (const n of py.FS.readdir('.')) { if (n === '.' || n === '..') continue; try { const st = py.FS.stat(n); if (py.FS.isFile(st.mode)) r.push({ name: n, size: st.size }); } catch {} } return r; };
self.onmessage = async (e) => {
  const m = e.data;
  try {
    const p = await ready();
    if (m.type === 'file') { p.FS.writeFile(m.name, new Uint8Array(m.data)); postMessage({ type: 'files', files: listFiles() }); return; }
    if (m.type === 'get') { const d = p.FS.readFile(m.name); postMessage({ type: 'blob', name: m.name, data: d }, [d.buffer]); return; }
    if (m.type === 'run') {
      postMessage({ type: 'status', text: 'Loading packages…' });
      await p.loadPackagesFromImports(m.code, { messageCallback: t => postMessage({ type: 'status', text: t }), errorCallback: t => out('stderr', t) });
      if (p.loadedPackages && p.loadedPackages.matplotlib) p.runPython("import matplotlib\\nmatplotlib.use('AGG')\\nimport matplotlib.pyplot as _plt\\n_plt.show = lambda *a, **k: None");
      postMessage({ type: 'status', text: 'Running…' });
      const t0 = performance.now(); let value = null;
      try { const r = await p.runPythonAsync(m.code, { filename: 'main.py' }); if (r !== undefined && r !== null) { value = String(r.toString ? r.toString() : r); if (r.destroy) r.destroy(); } }
      catch (err) { out('stderr', String(err.message || err).replace(/^PythonError: /, '')); }
      const figs = [];
      if (p.loadedPackages && p.loadedPackages.matplotlib) {
        const b64 = p.runPython("import matplotlib.pyplot as _plt, io as _io, base64 as _b, warnings as _w\\n_r = []\\nwith _w.catch_warnings():\\n    _w.simplefilter('ignore')\\n    for _n in _plt.get_fignums():\\n        _buf = _io.BytesIO(); _plt.figure(_n).savefig(_buf, format='png', dpi=110, bbox_inches='tight'); _r.append(_b.b64encode(_buf.getvalue()).decode())\\n_plt.close('all')\\n_r");
        for (const s of b64.toJs()) figs.push(s); b64.destroy();
      }
      postMessage({ type: 'done', ms: performance.now() - t0, value, figs, files: listFiles() });
    }
  } catch (err) { postMessage({ type: 'fatal', text: String(err.message || err) }); }
};`;
  const EXAMPLES: Record<string, string> = {
    'Hello': `name = "world"\nprint(f"Hello, {name}!")\n\nimport sys\nprint("Python", sys.version.split()[0])\n\nsquares = [n * n for n in range(10)]\nsquares`,
    'pandas': `import pandas as pd\n\ndf = pd.DataFrame({\n    "city": ["London", "Paris", "Berlin", "Madrid", "Rome"],\n    "population_m": [8.9, 2.1, 3.6, 3.3, 2.8],\n    "area_km2": [1572, 105, 891, 604, 1285],\n})\ndf["density"] = (df.population_m * 1e6 / df.area_km2).round()\nprint(df.sort_values("density", ascending=False).to_string(index=False))\n\ndf.to_csv("cities.csv", index=False)\nprint("\\nSaved cities.csv")`,
    'matplotlib': `import numpy as np\nimport matplotlib.pyplot as plt\n\nx = np.linspace(0, 4 * np.pi, 400)\nplt.figure(figsize=(7, 3.5))\nplt.plot(x, np.sin(x), label="sin")\nplt.plot(x, np.cos(x) * np.exp(-x / 8), label="damped cos")\nplt.legend(); plt.grid(alpha=.3); plt.title("Plots appear below the output")\nplt.show()`,
    'scikit-learn': `from sklearn.datasets import load_iris\nfrom sklearn.model_selection import train_test_split\nfrom sklearn.ensemble import RandomForestClassifier\n\nX, y = load_iris(return_X_y=True)\nXtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.3, random_state=0)\nmodel = RandomForestClassifier(n_estimators=100, random_state=0).fit(Xtr, ytr)\nprint(f"Accuracy: {model.score(Xte, yte):.1%}")`,
    'Read a file': `# Add a CSV with "Add files", then:\nimport os, csv\nprint(os.listdir("."))\n\n# with open("mydata.csv") as f:\n#     for row in list(csv.reader(f))[:5]:\n#         print(row)`,
  };
  let code = $state(EXAMPLES.Hello), lines = $state<{ kind: string; text: string }[]>([]), figs = $state<string[]>([]), files = $state<{ name: string; size: number }[]>([]);
  let running = $state(false), status = $state(''), started = $state(false), ms = $state(0), value = $state<string | null>(null);
  let w: ReturnType<typeof pythonSandbox> | null = null;
  let requested = '';
  function download(name: string) {
    if (typeof name !== 'string' || !name || /[\\/\x00-\x1f]/.test(name)) return;
    requested = name;
    worker().postMessage({ type: 'get', name });
  }
  function worker() {
    if (w) return w;
    w = pythonSandbox(WORKER);
    w.port.onmessage = e => {
      const m = e.data;
      if (!m || typeof m !== 'object') return;
      if (m.type === 'out') lines = [...lines, { kind: m.kind, text: m.text }].slice(-2000);
      else if (m.type === 'status') status = m.text;
      else if (m.type === 'files') files = m.files;
      else if (m.type === 'blob' && requested && requested === m.name && m.data instanceof Uint8Array) { requested = ''; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([m.data])); a.download = m.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      else if (m.type === 'done') { running = false; status = ''; ms = m.ms; value = m.value; figs = m.figs; files = m.files; started = true; }
      else if (m.type === 'fatal') { w?.terminate(); w = null; started = false; requested = ''; running = false; status = ''; lines = [...lines, { kind: 'stderr', text: `Python could not start: ${m.text}` }]; } };
    return w;
  }
  function run() { if (running) return; running = true; lines = []; figs = []; value = null; status = started ? 'Running…' : 'Downloading Python (about 12 MB the first time)…'; worker().postMessage({ type: 'run', code }); }
  function stop() { requested = ''; w?.terminate(); w = null; running = false; status = ''; started = false; files = []; lines = [...lines, { kind: 'stderr', text: 'Stopped. Python was restarted, so variables and files were cleared.' }]; }
  async function addFiles(list: FileList | null) { if (!list) return; for (const f of [...list]) { const data = await f.arrayBuffer(); worker().postMessage({ type: 'file', name: f.name, data }, [data]); } if (!started) status = 'Starting Python…'; }
  function key(e: KeyboardEvent) { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); run(); } else if (e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget as HTMLTextAreaElement, s = t.selectionStart; code = code.slice(0, s) + '    ' + code.slice(t.selectionEnd); queueMicrotask(() => t.setSelectionRange(s + 4, s + 4)); } }
  const human = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1024).toFixed(1)} KB`);
  onDestroy(() => w?.terminate());
</script>

<div class="pyv">
  <div class="row"><label>Example <select onchange={e => { code = EXAMPLES[(e.currentTarget as HTMLSelectElement).value]; }}>{#each Object.keys(EXAMPLES) as k (k)}<option>{k}</option>{/each}</select></label>
    <label class="file">Add files<input type="file" multiple onchange={e => addFiles((e.currentTarget as HTMLInputElement).files)} /></label>
    {#each files as f (f.name)}<button class="fchip" title="Download {f.name}" onclick={() => download(f.name)}>⤓ {f.name} <small>{human(f.size)}</small></button>{/each}</div>
  <textarea bind:value={code} onkeydown={key} spellcheck="false" rows="14" aria-label="Python code"></textarea>
  <div class="row"><button class="primary" onclick={run} disabled={running}>{running ? 'Running…' : 'Run ⌘↵'}</button>{#if running}<button onclick={stop}>Stop</button>{/if}<button onclick={() => { lines = []; figs = []; value = null; }}>Clear output</button>
    <span class="st">{status || (ms && !running ? `Finished in ${(ms / 1000).toFixed(2)} s` : '')}</span></div>
  {#if lines.length || value !== null || figs.length}
    <pre class="out">{#each lines as l, i (i)}<span class:e={l.kind === 'stderr'}>{l.text}
</span>{/each}{#if value !== null}<span class="v">{value}</span>{/if}</pre>
    {#each figs as f, i (i)}<img src="data:image/png;base64,{f}" alt="Figure {i + 1}" class="fig" />{/each}
  {/if}
  <p class="hint">Real CPython 3.14 compiled to WebAssembly (Pyodide), running in a background thread. numpy, pandas, matplotlib, scipy, scikit-learn, sympy and 350+ other packages load automatically when you import them. <code>input()</code> isn’t available; Stop restarts Python. Only run trusted code. The isolated runtime downloads packages from jsDelivr. Code can read files you add.</p>
</div>

<style>
  .pyv { display: flex; flex-direction: column; gap: 10px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; font-size: 13px; color: var(--ink-dim); } .row label { display: flex; gap: 6px; align-items: center; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 4px 6px; }
  textarea { width: 100%; box-sizing: border-box; background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 10px 12px; font: 13px/1.55 var(--mono, ui-monospace, monospace); resize: vertical; tab-size: 4; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .55; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  .file { border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 5px 12px; cursor: pointer; color: var(--ink); } .file input { display: none; }
  .fchip { padding: 3px 10px; font-size: 12px; } .fchip small { color: var(--muted); }
  .st { font-size: 12px; color: var(--muted); }
  .out { margin: 0; max-height: 50vh; overflow: auto; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 10px 12px; font: 12.5px/1.5 var(--mono, ui-monospace, monospace); color: var(--ink); white-space: pre-wrap; word-break: break-word; }
  .out .e { color: var(--danger, #e5484d); } .out .v { color: var(--accent); }
  .fig { max-width: 100%; background: #fff; border-radius: var(--r-m, 6px); border: 1px solid var(--border); }
  .hint { font-size: 12px; color: var(--muted); margin: 0; } .hint code { font-size: 11px; }
</style>
