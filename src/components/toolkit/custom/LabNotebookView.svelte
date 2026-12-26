<script lang="ts">
  import { appConfirm } from '../../../lib/app-dialog';
  import { onMount } from 'svelte';
  let { def }: { def: unknown } = $props();
  void def;
  interface Entry { id: number; title: string; body: string; tags: string; date: string; updated: number }
  const KEY = 'dataprep:labnotebook';
  const today = () => new Date().toISOString().slice(0, 10);
  let entries = $state<Entry[]>([]), cur = $state<number | null>(null), q = $state(''), flash = $state(''), ok = $state(true);
  const e = $derived(entries.find(x => x.id === cur));
  const list = $derived(entries.filter(x => !q.trim() || `${x.title} ${x.body} ${x.tags}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.updated - a.updated));
  function save() { try { localStorage.setItem(KEY, JSON.stringify(entries)); ok = true; } catch { ok = false; } }
  onMount(() => { try { entries = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { entries = []; } cur = entries[0]?.id ?? null; });
  function add() { const id = Date.now(); entries.unshift({ id, title: 'New experiment', body: 'Aim:\n\nMaterials:\n\nProcedure:\n\nObservations:\n\nResult:\n', tags: '', date: today(), updated: Date.now() }); cur = id; save(); }
  function touch() { if (e) { e.updated = Date.now(); save(); } }
  async function del() { if (!e || !await appConfirm('dialog.deleteEntry', {title:e.title})) return; entries = entries.filter(x => x !== e); cur = entries[0]?.id ?? null; save(); }
  function download(name: string, data: string, type: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  const exportJson = () => download('lab-notebook.json', JSON.stringify(entries, null, 2), 'application/json');
  const exportMd = () => download('lab-notebook.md', entries.map(x => `# ${x.title}\n\n*${x.date}${x.tags ? ' · ' + x.tags : ''}*\n\n${x.body}\n`).join('\n---\n\n'), 'text/markdown');
  async function importJson(ev: Event) { const f = (ev.currentTarget as HTMLInputElement).files?.[0]; if (!f) return; try { const d = JSON.parse(await f.text()) as Entry[]; if (!Array.isArray(d)) throw new Error('x'); const ids = new Set(entries.map(x => x.id)); entries = [...d.filter(x => x && typeof x.title === 'string' && !ids.has(x.id)).map(x => ({ id: Number(x.id) || Date.now() + Math.random(), title: x.title, body: String(x.body ?? ''), tags: String(x.tags ?? ''), date: String(x.date ?? today()), updated: Number(x.updated) || Date.now() })), ...entries]; save(); flash = 'Imported'; } catch { flash = 'That file is not a notebook export.'; } setTimeout(() => (flash = ''), 2500); }
</script>
<div class="nb">
  <aside><div class="row"><button class="primary" onclick={add}>New entry</button></div><input type="search" placeholder="Search entries" bind:value={q} aria-label="Search entries" />
    <ul>{#each list as x (x.id)}<li><button class:on={x.id === cur} onclick={() => (cur = x.id)}><b>{x.title || 'Untitled'}</b><span>{x.date}{x.tags ? ' · ' + x.tags : ''}</span></button></li>{/each}</ul>
    {#if !entries.length}<p class="dim">No entries yet.</p>{/if}
    <div class="row"><button onclick={exportJson} disabled={!entries.length}>Export JSON</button><button onclick={exportMd} disabled={!entries.length}>Export Markdown</button></div>
    <label class="imp">Import JSON<input type="file" accept="application/json,.json" onchange={importJson} /></label><span class="dim">{flash}</span></aside>
  <section>
    {#if e}
      <div class="row2"><input class="t" bind:value={e.title} oninput={touch} aria-label="Title" /><input type="date" bind:value={e.date} oninput={touch} aria-label="Date" /></div>
      <input bind:value={e.tags} oninput={touch} placeholder="Tags, e.g. titration, HCl" aria-label="Tags" />
      <textarea bind:value={e.body} oninput={touch} aria-label="Notes" spellcheck="true"></textarea>
      <div class="row"><button onclick={del}>Delete entry</button><span class="dim">{ok ? 'Saved automatically on this device.' : 'Could not save — browser storage is blocked.'}</span></div>
    {:else}<p class="dim">Create an entry to start your notebook. Entries are stored only in this browser; export them to keep a copy.</p>{/if}
  </section>
</div>
<style>
  .nb { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 14px; min-width: 0; } aside, section { display: flex; flex-direction: column; gap: 8px; min-width: 0; } ul { list-style: none; margin: 0; padding: 0; max-height: 380px; overflow: auto; display: flex; flex-direction: column; gap: 2px; }
  li button { width: 100%; text-align: left; display: flex; flex-direction: column; border-color: transparent; } li button.on { background: var(--surface); border-color: var(--border); } li span { font-size: 11px; color: var(--muted); } .dim { color: var(--muted); font-size: 12px; margin: 0; }
  input, textarea { background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: 13px/1.5 inherit; padding: 6px 8px; box-sizing: border-box; width: 100%; } textarea { min-height: 360px; font-family: var(--font-family-mono, ui-monospace, monospace); resize: vertical; } .t { font-weight: 600; font-size: 15px; }
  .row, .row2 { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; } .row2 input[type='date'] { width: 160px; } button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 12px; cursor: pointer; } button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; } button:disabled { opacity: .4; }
  .imp { font-size: 12px; color: var(--muted); display: flex; flex-direction: column; gap: 3px; } .imp input { border: 0; padding: 0; background: none; }
  @media (max-width: 760px) { .nb { grid-template-columns: 1fr; } }
</style>
