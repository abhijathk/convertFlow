<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import * as S from '../../../lib/toolkit/sheet-core';
  // A light spreadsheet: formulas, keyboard navigation, copy/paste with relative references, fill, formats,
  // undo/redo and Excel/CSV import and export. Kept in this browser only.
  const KEY = 'cf-sheet-v1';
  type Fmt = { b?: boolean; n?: 'gen' | 'fix2' | 'pct' | 'thou' | 'cur' | 'date'; a?: 'l' | 'c' | 'r' };
  let rows = $state(100), cols = $state(26), raw = $state(new Map<string, string>()), fmt = $state(new Map<string, Fmt>());
  let cur = $state<[number, number]>([0, 0]), anchor = $state<[number, number]>([0, 0]), editing = $state(false), draft = $state(''), fileName = $state('Sheet'), msg = $state(''), cur$ = $state('$');
  let undo: string[] = [], redo: string[] = [], gridEl = $state<HTMLDivElement>(), editEl = $state<HTMLInputElement>();
  const vals = $derived(S.recalc(raw));
  const K = (r: number, c: number) => `${r},${c}`;
  const sel = $derived({ r0: Math.min(cur[0], anchor[0]), r1: Math.max(cur[0], anchor[0]), c0: Math.min(cur[1], anchor[1]), c1: Math.max(cur[1], anchor[1]) });
  const inSel = (r: number, c: number) => r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1;
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ rows, cols, raw: [...raw], fmt: [...fmt], fileName })); } catch { /* storage unavailable */ } }
  function snap() { undo.push(JSON.stringify({ raw: [...raw], fmt: [...fmt] })); if (undo.length > 200) undo.shift(); redo = []; }
  function restore(s: string) { const d = JSON.parse(s); raw = new Map(d.raw); fmt = new Map(d.fmt); save(); }
  function doUndo() { const s = undo.pop(); if (!s) return; redo.push(JSON.stringify({ raw: [...raw], fmt: [...fmt] })); restore(s); }
  function doRedo() { const s = redo.pop(); if (!s) return; undo.push(JSON.stringify({ raw: [...raw], fmt: [...fmt] })); restore(s); }
  function setCells(entries: [number, number, string][]) { snap(); const m = new Map(raw); for (const [r, c, v] of entries) { if (v === '') m.delete(K(r, c)); else m.set(K(r, c), v); if (r >= rows) rows = r + 1; if (c >= cols) cols = Math.min(702, c + 1); } raw = m; save(); }
  onMount(() => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (d) { raw = new Map(d.raw); fmt = new Map(d.fmt ?? []); rows = d.rows ?? 100; cols = d.cols ?? 26; fileName = d.fileName ?? 'Sheet'; } else sample(); } catch { sample(); } });
  function sample() { const m = new Map<string, string>(); const data = [['Item', 'Qty', 'Price', 'Total'], ['Notebook', '3', '4.5', '=B2*C2'], ['Pens (box)', '2', '6.25', '=B3*C3'], ['Backpack', '1', '39', '=B4*C4'], ['Lamp', '1', '24.9', '=B5*C5'], ['', '', 'Subtotal', '=SUM(D2:D5)'], ['', '', 'Tax 20%', '=D6*20%'], ['', '', 'Total', '=D6+D7']]; data.forEach((row, r) => row.forEach((v, c) => v && m.set(K(r, c), v))); raw = m; fmt = new Map([[K(0, 0), { b: true }], [K(0, 1), { b: true }], [K(0, 2), { b: true }], [K(0, 3), { b: true }], [K(7, 2), { b: true }], [K(7, 3), { b: true, n: 'cur' }], ...[1, 2, 3, 4, 5, 6].map(r => [K(r, 3), { n: 'cur' }] as [string, Fmt])]); }

  function show(r: number, c: number): string {
    const v = vals.get(K(r, c)) ?? null, f = fmt.get(K(r, c))?.n;
    if (typeof v === 'number' && f && f !== 'gen') { if (f === 'fix2') return v.toFixed(2); if (f === 'pct') return `${+(v * 100).toFixed(2)}%`; if (f === 'thou') return v.toLocaleString('en-US', { maximumFractionDigits: 2 }); if (f === 'cur') return `${v < 0 ? '−' : ''}${cur$}${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; if (f === 'date') { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); return d.toISOString().slice(0, 10); } }
    return S.display(v);
  }
  const isNum = (r: number, c: number) => typeof vals.get(K(r, c)) === 'number';
  async function startEdit(initial?: string) { editing = true; draft = initial ?? raw.get(K(cur[0], cur[1])) ?? ''; await tick(); editEl?.focus(); if (initial === undefined) editEl?.setSelectionRange(draft.length, draft.length); }
  function commit(move: [number, number] = [1, 0]) { if (!editing) return; editing = false; const old = raw.get(K(cur[0], cur[1])) ?? ''; if (draft !== old) setCells([[cur[0], cur[1], draft]]); go(cur[0] + move[0], cur[1] + move[1]); gridEl?.focus(); }
  function go(r: number, c: number, extend = false) { cur = [Math.max(0, Math.min(rows - 1, r)), Math.max(0, Math.min(cols - 1, c))]; if (!extend) anchor = [...cur]; queueMicrotask(() => document.getElementById(`cell-${cur[0]}-${cur[1]}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })); }
  function key(e: KeyboardEvent) {
    if (editing) return; const mod = e.metaKey || e.ctrlKey, [r, c] = cur;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return; }
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); toggleBold(); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); fillDown(); return; }
    if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); anchor = [0, 0]; cur = [rows - 1, cols - 1]; return; }
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[e.key]) { e.preventDefault(); const [dr, dc] = moves[e.key]; if (mod) { go(dr ? (dr > 0 ? rows - 1 : 0) : r, dc ? (dc > 0 ? cols - 1 : 0) : c, e.shiftKey); } else go(r + dr, c + dc, e.shiftKey); return; }
    if (e.key === 'Tab') { e.preventDefault(); go(r, c + (e.shiftKey ? -1 : 1)); return; }
    if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); void startEdit(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); const ent: [number, number, string][] = []; for (let i = sel.r0; i <= sel.r1; i++) for (let j = sel.c0; j <= sel.c1; j++) ent.push([i, j, '']); setCells(ent); return; }
    if (e.key.length === 1 && !mod && !e.altKey) { e.preventDefault(); void startEdit(e.key); }
  }
  function editKey(e: KeyboardEvent) { if (e.key === 'Enter') { e.preventDefault(); commit([e.shiftKey ? -1 : 1, 0]); } else if (e.key === 'Tab') { e.preventDefault(); commit([0, e.shiftKey ? -1 : 1]); } else if (e.key === 'Escape') { editing = false; gridEl?.focus(); } }
  // clipboard
  let copied: { r0: number; c0: number; cells: string[][] } | null = null;
  function onCopy(e: ClipboardEvent, cut = false) {
    if (editing || (e.target as HTMLElement).closest('input,textarea')) return; e.preventDefault(); const cells: string[][] = [], shown: string[] = [];
    for (let r = sel.r0; r <= sel.r1; r++) { const row: string[] = [], txt: string[] = []; for (let c = sel.c0; c <= sel.c1; c++) { row.push(raw.get(K(r, c)) ?? ''); txt.push(show(r, c)); } cells.push(row); shown.push(txt.join('\t')); }
    copied = { r0: sel.r0, c0: sel.c0, cells }; e.clipboardData?.setData('text/plain', shown.join('\n'));
    if (cut) { const ent: [number, number, string][] = []; for (let r = sel.r0; r <= sel.r1; r++) for (let c = sel.c0; c <= sel.c1; c++) ent.push([r, c, '']); setCells(ent); }
  }
  function onPaste(e: ClipboardEvent) {
    if (editing || (e.target as HTMLElement).closest('input,textarea')) return; e.preventDefault(); const text = e.clipboardData?.getData('text/plain') ?? '';
    const shownCopy = copied ? copied.cells.map((row, i) => row.map((_, j) => show(copied!.r0 + i, copied!.c0 + j)).join('\t')).join('\n') : null;
    const ent: [number, number, string][] = [];
    if (copied && text === shownCopy) copied.cells.forEach((row, i) => row.forEach((v, j) => ent.push([cur[0] + i, cur[1] + j, S.shiftFormula(v, cur[0] - copied!.r0, cur[1] - copied!.c0)])));
    else text.replace(/\r/g, '').replace(/\n$/, '').split('\n').forEach((line, i) => line.split('\t').forEach((v, j) => ent.push([cur[0] + i, cur[1] + j, v])));
    setCells(ent);
  }
  function fillDown() { const ent: [number, number, string][] = []; for (let c = sel.c0; c <= sel.c1; c++) { const top = raw.get(K(sel.r0, c)) ?? ''; for (let r = sel.r0 + 1; r <= sel.r1; r++) ent.push([r, c, S.shiftFormula(top, r - sel.r0, 0)]); } if (ent.length) setCells(ent); }
  function setFmt(p: Partial<Fmt>) { snap(); const m = new Map(fmt); for (let r = sel.r0; r <= sel.r1; r++) for (let c = sel.c0; c <= sel.c1; c++) m.set(K(r, c), { ...m.get(K(r, c)), ...p }); fmt = m; save(); }
  function toggleBold() { setFmt({ b: !fmt.get(K(cur[0], cur[1]))?.b }); }
  // structure
  function insertRow(at: number, del = false) { snap(); const m = new Map<string, string>(), f = new Map<string, Fmt>(); for (const [k, v] of raw) { const [r, c] = k.split(',').map(Number); if (del && r === at) continue; const nr = r >= at ? r + (del ? -1 : 1) : r; m.set(K(nr, c), v.startsWith('=') ? v.replace(/(\$?[A-Z]{1,3}\$?)(\d+)/g, (x, a, n) => (Number(n) - 1 >= at ? `${a}${Number(n) + (del ? -1 : 1)}` : x)) : v); } for (const [k, v] of fmt) { const [r, c] = k.split(',').map(Number); if (del && r === at) continue; f.set(K(r >= at ? r + (del ? -1 : 1) : r, c), v); } raw = m; fmt = f; if (!del) rows++; save(); }
  // stats of the selection
  const stats = $derived.by(() => { const n: number[] = []; let filled = 0; for (let r = sel.r0; r <= Math.min(sel.r1, sel.r0 + 2000); r++) for (let c = sel.c0; c <= sel.c1; c++) { const v = vals.get(K(r, c)); if (v !== undefined && v !== null && v !== '') filled++; if (typeof v === 'number') n.push(v); } return n.length > 1 || filled > 1 ? { sum: n.reduce((a, b) => a + b, 0), avg: n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0, count: filled, nums: n.length } : null; });
  // files
  async function importFile(f: File) {
    msg = ''; try {
      const X = await import('xlsx'), wb = X.read(new Uint8Array(await f.arrayBuffer()), { type: 'array', cellFormula: true }), ws = wb.Sheets[wb.SheetNames[0]]; const m = new Map<string, string>(); let maxR = 0, maxC = 0;
      for (const [a, cell] of Object.entries(ws)) { if (a.startsWith('!')) continue; const p = S.parseAddr(a); if (!p) continue; const c = cell as { v?: unknown; f?: string; w?: string; t?: string }; const v = c.f ? `=${c.f}` : c.t === 'd' ? String(c.w ?? c.v) : c.v === undefined ? '' : String(c.v); if (v !== '') { m.set(K(p[0], p[1]), v); maxR = Math.max(maxR, p[0]); maxC = Math.max(maxC, p[1]); } }
      snap(); raw = m; fmt = new Map(); rows = Math.max(100, maxR + 20); cols = Math.max(26, Math.min(702, maxC + 4)); fileName = f.name.replace(/\.[^.]+$/, ''); cur = [0, 0]; anchor = [0, 0]; save();
      if (wb.SheetNames.length > 1) msg = `Opened the first sheet (“${wb.SheetNames[0]}”) of ${wb.SheetNames.length}.`;
    } catch (e) { msg = `Could not open ${f.name}: ${(e as Error).message}`; }
  }
  function used(): [number, number] { let R = 0, C = 0; for (const k of raw.keys()) { const [r, c] = k.split(',').map(Number); R = Math.max(R, r + 1); C = Math.max(C, c + 1); } return [R, C]; }
  async function exportAs(kind: 'xlsx' | 'csv' | 'ods') { try { await exportInner(kind); } catch (e) { msg = `Could not save: ${(e as Error).message}`; } }
  async function exportInner(kind: 'xlsx' | 'csv' | 'ods') {
    msg = ''; const X = await import('xlsx'), [R, C] = used(), ws: Record<string, unknown> = {};
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const s = raw.get(K(r, c)); if (s === undefined) continue; const v = vals.get(K(r, c)) ?? null, a = S.addr(r, c); const val = S.isErr(v) ? { t: 'e', v: 0, w: v.code } : typeof v === 'number' ? { t: 'n', v } : typeof v === 'boolean' ? { t: 'b', v } : { t: 's', v: v ?? '' }; ws[a] = kind !== 'csv' && s.startsWith('=') ? { ...val, f: s.slice(1) } : kind === 'csv' ? { t: 's', v: show(r, c) } : val; }
    ws['!ref'] = `A1:${S.addr(Math.max(0, R - 1), Math.max(0, C - 1))}`; const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws as never, 'Sheet1');
    const out = X.write(wb, { bookType: kind, type: 'array' }) as ArrayBuffer; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out])); a.download = `${fileName || 'sheet'}.${kind}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function newSheet() { snap(); raw = new Map(); fmt = new Map(); rows = 100; cols = 26; fileName = 'Sheet'; go(0, 0); save(); }
  // mouse selection
  let dragging = false;
  function cellDown(e: MouseEvent, r: number, c: number) { if (editing) commit([0, 0]); if (e.shiftKey) { cur = [r, c]; } else { cur = [r, c]; anchor = [r, c]; } dragging = true; gridEl?.focus(); }
  const curFormula = $derived(raw.get(K(cur[0], cur[1])) ?? '');
  let fbar = $state(''); $effect(() => { fbar = curFormula; });
  onDestroy(save);
</script>

<svelte:window onmouseup={() => (dragging = false)} />
<div class="ss">
  <div class="bar">
    <input class="name" bind:value={fileName} onchange={save} aria-label="File name" />
    <label class="btn">Open<input type="file" hidden accept=".xlsx,.xls,.ods,.csv,.tsv,.txt" onchange={e => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void importFile(f); }} /></label>
    <button onclick={() => exportAs('xlsx')}>Save .xlsx</button><button onclick={() => exportAs('csv')}>CSV</button><button onclick={() => exportAs('ods')}>ODS</button><button onclick={newSheet}>New</button>
    <span class="sep"></span>
    <button onclick={doUndo} title="Undo (⌘Z)">↶</button><button onclick={doRedo} title="Redo (⇧⌘Z)">↷</button>
    <button class:on={fmt.get(K(cur[0], cur[1]))?.b} onclick={toggleBold} title="Bold (⌘B)"><b>B</b></button>
    <button onclick={() => setFmt({ a: 'l' })} title="Align left">⇤</button><button onclick={() => setFmt({ a: 'c' })} title="Centre">↔</button><button onclick={() => setFmt({ a: 'r' })} title="Align right">⇥</button>
    <select onchange={e => { setFmt({ n: (e.currentTarget as HTMLSelectElement).value as Fmt['n'] }); (e.currentTarget as HTMLSelectElement).selectedIndex = 0; }} aria-label="Number format"><option>Format…</option><option value="gen">General</option><option value="fix2">0.00</option><option value="thou">1,234.5</option><option value="cur">Currency</option><option value="pct">Percent</option><option value="date">Date</option></select>
    <input class="cur" bind:value={cur$} aria-label="Currency symbol" title="Currency symbol" />
    <button onclick={fillDown} title="Fill down (⌘D)">Fill ↓</button><button onclick={() => insertRow(cur[0])} title="Insert a row above">+ Row</button><button onclick={() => insertRow(cur[0], true)} title="Delete this row">− Row</button>
    <select onchange={e => { const fn = (e.currentTarget as HTMLSelectElement).value; (e.currentTarget as HTMLSelectElement).selectedIndex = 0; void startEdit(`=${fn}(`); }} aria-label="Insert function"><option>fx …</option>{#each S.FUNCTIONS as f (f)}<option>{f}</option>{/each}</select>
  </div>
  <div class="fx"><span class="ref">{S.addr(cur[0], cur[1])}{sel.r1 > sel.r0 || sel.c1 > sel.c0 ? `:${S.addr(sel.r1, sel.c1)}` : ''}</span><input bind:value={fbar} onkeydown={e => { if (e.key === 'Enter') { setCells([[cur[0], cur[1], fbar]]); go(cur[0] + 1, cur[1]); gridEl?.focus(); } }} placeholder="Value or =formula" aria-label="Formula bar" spellcheck="false" /></div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="grid" bind:this={gridEl} tabindex="0" role="grid" aria-label="Spreadsheet" onkeydown={key} oncopy={e => onCopy(e)} oncut={e => onCopy(e, true)} onpaste={onPaste}>
    <table>
      <thead><tr><th class="corner"></th>{#each Array(cols) as _, c (c)}<th class:hl={c >= sel.c0 && c <= sel.c1}>{S.colName(c)}</th>{/each}</tr></thead>
      <tbody>{#each Array(rows) as _, r (r)}<tr><th class="rh" class:hl={r >= sel.r0 && r <= sel.r1}>{r + 1}</th>{#each Array(cols) as _, c (c)}{@const f = fmt.get(K(r, c))}{@const err = S.isErr(vals.get(K(r, c)))}
        <td id="cell-{r}-{c}" class:sel={inSel(r, c)} class:cur={cur[0] === r && cur[1] === c} class:num={isNum(r, c)} class:err class:b={f?.b} style:text-align={f?.a === 'l' ? 'left' : f?.a === 'c' ? 'center' : f?.a === 'r' ? 'right' : null} onmousedown={e => cellDown(e, r, c)} onmouseenter={() => { if (dragging) cur = [r, c]; }} ondblclick={() => startEdit()}>
          {#if editing && cur[0] === r && cur[1] === c}<input class="ed" bind:this={editEl} bind:value={draft} onkeydown={editKey} onblur={() => commit([0, 0])} spellcheck="false" />{:else}{show(r, c)}{/if}
        </td>{/each}</tr>{/each}</tbody>
    </table>
  </div>
  <div class="status">{#if stats}<span>Sum <b>{S.fmtNum(+stats.sum.toFixed(10))}</b></span><span>Average <b>{S.fmtNum(+stats.avg.toFixed(10))}</b></span><span>Count <b>{stats.count}</b></span>{:else}<span>{S.FUNCTIONS.length} functions · ⌘C/⌘V keeps formulas · ⌘D fills down · saved in this browser</span>{/if}{#if msg}<span class="msg">{msg}</span>{/if}<button class="more" onclick={() => { rows += 100; save(); }}>+100 rows</button><button class="more" onclick={() => { cols = Math.min(702, cols + 10); save(); }}>+10 columns</button></div>
</div>

<style>
  .ss { display: flex; flex-direction: column; gap: 6px; }
  .bar { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; font-size: 13px; }
  button, .btn { background: none; border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 12px; padding: 4px 9px; cursor: pointer; } button:hover, .btn:hover { border-color: var(--accent); } button.on { background: var(--accent); color: var(--accent-ink); }
  select, .name, .cur, .fx input { background: var(--bg); border: 1px solid var(--border); border-radius: 4px; color: var(--ink); font: inherit; font-size: 12px; padding: 4px 6px; } .name { width: 150px; font-weight: 600; } .cur { width: 34px; text-align: center; } .sep { width: 8px; }
  .fx { display: flex; gap: 6px; align-items: center; } .ref { min-width: 70px; font: 12px var(--mono, ui-monospace, monospace); color: var(--muted); text-align: center; border: 1px solid var(--border); border-radius: 4px; padding: 4px 6px; } .fx input { flex: 1; font-family: var(--mono, ui-monospace, monospace); }
  .grid { height: 64vh; min-height: 360px; overflow: auto; border: 1px solid var(--border); border-radius: 6px; outline: none; background: var(--bg); } .grid:focus-visible { border-color: var(--accent); }
  table { border-collapse: collapse; font-size: 13px; table-layout: fixed; user-select: none; }
  th { position: sticky; top: 0; z-index: 2; background: var(--surface); color: var(--muted); font-weight: 500; font-size: 11px; border: 1px solid var(--border); min-width: 96px; width: 96px; height: 22px; } th.hl { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); }
  th.rh, th.corner { position: sticky; left: 0; z-index: 1; min-width: 44px; width: 44px; } th.corner { z-index: 3; }
  td { border: 1px solid color-mix(in srgb, var(--border) 70%, transparent); height: 22px; padding: 0 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--ink); max-width: 96px; position: relative; cursor: cell; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; } td.b { font-weight: 700; } td.err { color: var(--danger, #e5484d); }
  td.sel { background: color-mix(in srgb, var(--accent) 12%, transparent); } td.cur { outline: 2px solid var(--accent); outline-offset: -2px; }
  .ed { position: absolute; inset: 0; width: 100%; height: 100%; box-sizing: border-box; border: 0; outline: 2px solid var(--accent); padding: 0 6px; font: inherit; background: var(--bg); color: var(--ink); min-width: 160px; z-index: 4; }
  .status { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; font-size: 12px; color: var(--muted); } .status b { color: var(--ink); } .msg { color: var(--accent); } .more { margin-left: auto; } .more + .more { margin-left: 0; }
</style>
