<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import * as S from '../../../lib/toolkit/sheet-core';
  import type { SheetApi } from '../../../lib/toolkit/sheet-api';
  // `full`: the Sheet Editor tab, where the grid fills the window instead of a fixed share of it.
  let { full = false, api = $bindable() }: { full?: boolean; api?: SheetApi } = $props();
  // A light spreadsheet: formulas, keyboard navigation, copy/paste with relative references, fill, formats,
  // undo/redo and Excel/CSV import and export. Kept in this browser only.
  const KEY = 'cf-sheet-v1';
  type Fmt = { b?: boolean; i?: boolean; u?: boolean; s?: boolean; fg?: string; bg?: string; bd?: boolean; d?: number; n?: 'gen' | 'fix2' | 'pct' | 'thou' | 'cur' | 'date' | 'sci'; a?: 'l' | 'c' | 'r' };
  let rows = $state(100), cols = $state(26), raw = $state(new Map<string, string>()), fmt = $state(new Map<string, Fmt>());
  let cur = $state<[number, number]>([0, 0]), anchor = $state<[number, number]>([0, 0]), editing = $state(false), draft = $state(''), fileName = $state('Sheet'), msg = $state(''), cur$ = $state('$');
  let undo: string[] = [], redo: string[] = [], gridEl = $state<HTMLDivElement>(), editEl = $state<HTMLInputElement>();
  // view state that is not part of the data: hidden rows/columns, filter, freeze panes, zoom, widths
  let hiddenR = $state(new Set<number>()), hiddenC = $state(new Set<number>()), filtR = $state(new Set<number>()), colW = $state(new Map<number, number>());
  let frozenRow = $state(false), frozenCol = $state(false), gridlines = $state(true), showF = $state(false), zoom = $state(100);
  let findOpen = $state(false), replaceMode = $state(false), findText = $state(''), replText = $state(''), matchCase = $state(false);
  let filterOpen = $state(false), fCol = $state(0), fOp = $state<'contains' | 'equals' | 'gt' | 'lt' | 'filled' | 'empty'>('contains'), fVal = $state('');
  const rowHid = (r: number) => hiddenR.has(r) || filtR.has(r), colWidth = (c: number) => colW.get(c) ?? 96;
  import {appSettings,updateAppSetting} from '../../../stores/appSettings';
  import {untrack} from 'svelte';
  let manual=$state.raw<ReturnType<typeof S.recalc>>(new Map());
  let captured=$state.raw(new Map<string,string>());
  function calculate(){manual=S.recalc(raw);captured=new Map(raw)}
  const manualMode=$derived($appSettings.sheetCalculation==='manual');
  $effect(()=>{if(manualMode)untrack(calculate)});
  const defaultCurrency=$derived($appSettings.sheetCurrency);
  const defaultGrid=$derived($appSettings.sheetGrid);
  $effect(()=>{cur$=defaultCurrency});
  $effect(()=>{gridlines=defaultGrid});
  $effect(()=>{const auto=$appSettings.sheetAutosave;untrack(()=>{if(autosave!==auto)setAutosave(auto)})});
  const vals = $derived.by(()=>{
    if(!manualMode)return S.recalc(raw);
    const values:ReturnType<typeof S.recalc>=new Map();
    for(const [k,v] of raw)values.set(k,v.startsWith('=')?(captured.get(k)===v?manual.get(k)??null:'…'):S.literal(v));
    return values;
  });
  const K = (r: number, c: number) => `${r},${c}`;
  const sel = $derived({ r0: Math.min(cur[0], anchor[0]), r1: Math.max(cur[0], anchor[0]), c0: Math.min(cur[1], anchor[1]), c1: Math.max(cur[1], anchor[1]) });
  const inSel = (r: number, c: number) => r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1;
  const AUTO = 'cf-sheet-autosave';
  let autosave = $state((() => { try { return localStorage.getItem(AUTO) !== '0'; } catch { return true; } })()), dirty = $state(false), savedAt = $state<Date | null>(null);
  function write() { try { localStorage.setItem(KEY, JSON.stringify({ rows, cols, raw: [...raw], fmt: [...fmt], fileName })); dirty = false; savedAt = new Date(); } catch { /* storage unavailable */ } }
  // With autosave on every change is stored at once; off, changes wait for Save.
  function save() { if (autosave) write(); else dirty = true; }
  function setAutosave(v: boolean) { autosave = v;if($appSettings.sheetAutosave!==v)updateAppSetting('sheetAutosave',v); try { localStorage.setItem(AUTO, v ? '1' : '0'); } catch { /* storage unavailable */ } if (v && dirty) write(); }
  function printSheet() {
    const [R, C] = used(); const esc = (t: string) => t.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]!);
    let h = `<h1>${esc(fileName || 'Sheet')}</h1><table>`;
    for (let r = 0; r < R; r++) { h += '<tr>'; for (let c = 0; c < C; c++) { const f = fmt.get(K(r, c)); h += `<td style="${f?.b ? 'font-weight:700;' : ''}text-align:${f?.a === 'l' ? 'left' : f?.a === 'c' ? 'center' : f?.a === 'r' || isNum(r, c) ? 'right' : 'left'}">${esc(show(r, c))}</td>`; } h += '</tr>'; }
    const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.append(fr);
    fr.srcdoc = `<!doctype html><title>${esc(fileName || 'Sheet')}</title><style>body{font:12px system-ui,sans-serif;margin:16px}h1{font-size:16px}table{border-collapse:collapse}td{border:1px solid #bbb;padding:3px 8px}</style>${h}</table>`;
    fr.onload = () => { fr.contentWindow?.focus(); fr.contentWindow?.print(); setTimeout(() => fr.remove(), 2000); };
  }
  function snap() { undo.push(JSON.stringify({ raw: [...raw], fmt: [...fmt] })); if (undo.length > 200) undo.shift(); redo = []; }
  function restore(s: string) { const d = JSON.parse(s); raw = new Map(d.raw); fmt = new Map(d.fmt); save(); }
  function doUndo() { const s = undo.pop(); if (!s) return; redo.push(JSON.stringify({ raw: [...raw], fmt: [...fmt] })); restore(s); }
  function doRedo() { const s = redo.pop(); if (!s) return; undo.push(JSON.stringify({ raw: [...raw], fmt: [...fmt] })); restore(s); }
  function setCells(entries: [number, number, string][]) { snap(); const m = new Map(raw); for (const [r, c, v] of entries) { if (v === '') m.delete(K(r, c)); else m.set(K(r, c), v); if (r >= rows) rows = r + 1; if (c >= cols) cols = Math.min(702, c + 1); } raw = m; save(); }
  onMount(() => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (d) { raw = new Map(d.raw); fmt = new Map(d.fmt ?? []); rows = d.rows ?? 100; cols = d.cols ?? 26; fileName = d.fileName ?? 'Sheet'; } else sample(); } catch { sample(); } });
  function sample() { const m = new Map<string, string>(); const data = [['Item', 'Qty', 'Price', 'Total'], ['Notebook', '3', '4.5', '=B2*C2'], ['Pens (box)', '2', '6.25', '=B3*C3'], ['Backpack', '1', '39', '=B4*C4'], ['Lamp', '1', '24.9', '=B5*C5'], ['', '', 'Subtotal', '=SUM(D2:D5)'], ['', '', 'Tax 20%', '=D6*20%'], ['', '', 'Total', '=D6+D7']]; data.forEach((row, r) => row.forEach((v, c) => v && m.set(K(r, c), v))); raw = m; fmt = new Map([[K(0, 0), { b: true }], [K(0, 1), { b: true }], [K(0, 2), { b: true }], [K(0, 3), { b: true }], [K(7, 2), { b: true }], [K(7, 3), { b: true, n: 'cur' }], ...[1, 2, 3, 4, 5, 6].map(r => [K(r, 3), { n: 'cur' }] as [string, Fmt])]); }

  function show(r: number, c: number): string {
    const v = vals.get(K(r, c)) ?? null, F = fmt.get(K(r, c)), f = F?.n??$appSettings.sheetFormat, d = F?.d??(!F?.n&&f!=="gen"?$appSettings.sheetPlaces:undefined), src = raw.get(K(r, c)) ?? '';
    if (showF && src.startsWith('=')) return src;
    if (typeof v === 'number') {
      if (f === 'date') return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
      if (f === 'sci') return v.toExponential(d ?? 2);
      if (f === 'pct') return d === undefined ? `${+(v * 100).toFixed(2)}%` : `${(v * 100).toFixed(d)}%`;
      if (f === 'thou') return v.toLocaleString('en-US', d === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: d, maximumFractionDigits: d });
      if (f === 'cur') { const n = d ?? $appSettings.sheetPlaces; return `${v < 0 ? '−' : ''}${cur$}${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n })}`; }
      if (f === 'fix2') return v.toFixed(d ?? 2);
      if (d !== undefined) return v.toFixed(d);
    }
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
    if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); toggleFmt('i'); return; }
    if (mod && e.key.toLowerCase() === 'u') { e.preventDefault(); toggleFmt('u'); return; }
    if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); void openFind(false); return; }
    if (mod && e.key.toLowerCase() === 'h') { e.preventDefault(); void openFind(true); return; }
    if (mod && e.key === ';') { e.preventDefault(); stampCell(e.shiftKey ? 'time' : 'date'); return; }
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
  function pasteText(text: string) {
    const shownCopy = copied ? copied.cells.map((row, i) => row.map((_, j) => show(copied!.r0 + i, copied!.c0 + j)).join('\t')).join('\n') : null;
    const ent: [number, number, string][] = [];
    if (copied && text === shownCopy) copied.cells.forEach((row, i) => row.forEach((v, j) => ent.push([cur[0] + i, cur[1] + j, S.shiftFormula(v, cur[0] - copied!.r0, cur[1] - copied!.c0)])));
    else text.replace(/\r/g, '').replace(/\n$/, '').split('\n').forEach((line, i) => line.split('\t').forEach((v, j) => ent.push([cur[0] + i, cur[1] + j, v])));
    setCells(ent);
  }
  function onPaste(e: ClipboardEvent) {
    if (editing || (e.target as HTMLElement).closest('input,textarea')) return; e.preventDefault(); pasteText(e.clipboardData?.getData('text/plain') ?? '');
  }
  async function copyCells(cut = false) {
    const cells: string[][] = [], shown: string[] = [];
    for (let r = sel.r0; r <= sel.r1; r++) { const row: string[] = [], txt: string[] = []; for (let c = sel.c0; c <= sel.c1; c++) { row.push(raw.get(K(r, c)) ?? ''); txt.push(show(r, c)); } cells.push(row); shown.push(txt.join('\t')); }
    copied = { r0: sel.r0, c0: sel.c0, cells };
    try { await navigator.clipboard.writeText(shown.join('\n')); } catch { /* the clipboard may be blocked: the copy still works inside the sheet */ }
    if (cut) clearCells();
  }
  async function pasteCells() { let t = ''; try { t = await navigator.clipboard.readText(); } catch { msg = 'Allow clipboard access to paste from the ribbon, or press ⌘V.'; } if (t) pasteText(t); }
  function clearCells() { const ent: [number, number, string][] = []; for (let r = sel.r0; r <= sel.r1; r++) for (let c = sel.c0; c <= sel.c1; c++) ent.push([r, c, '']); setCells(ent); }
  function autoSum() {
    // =SUM( over the numbers directly above the current cell (or to its left), as a spreadsheet's AutoSum does
    const [r, c] = cur; let top = r; while (top > 0 && typeof vals.get(K(top - 1, c)) === 'number') top--;
    if (top < r) { void startEdit(`=SUM(${S.addr(top, c)}:${S.addr(r - 1, c)})`); return; }
    let left = c; while (left > 0 && typeof vals.get(K(r, left - 1)) === 'number') left--;
    void startEdit(left < c ? `=SUM(${S.addr(r, left)}:${S.addr(r, c - 1)})` : '=SUM(');
  }
  function fillDown() { const ent: [number, number, string][] = []; for (let c = sel.c0; c <= sel.c1; c++) { const top = raw.get(K(sel.r0, c)) ?? ''; for (let r = sel.r0 + 1; r <= sel.r1; r++) ent.push([r, c, S.shiftFormula(top, r - sel.r0, 0)]); } if (ent.length) setCells(ent); }
  function setFmt(p: Partial<Fmt>) { snap(); const m = new Map(fmt); for (let r = sel.r0; r <= sel.r1; r++) for (let c = sel.c0; c <= sel.c1; c++) m.set(K(r, c), { ...m.get(K(r, c)), ...p }); fmt = m; save(); }
  function toggleBold() { setFmt({ b: !fmt.get(K(cur[0], cur[1]))?.b }); }
  // structure
  // Insert or delete `n` rows/columns at `at`; formulas that point past the change are re-pointed.
  function shiftRef(src: string, axis: 'r' | 'c', at: number, n: number, del: boolean) {
    const adj = (i: number) => (i >= at + (del ? n : 0) ? i + (del ? -n : n) : del && i >= at ? at : i);
    return src.replace(/(?<![A-Za-z0-9_])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\dA-Za-z_(])/g, (_x, d1: string, L: string, d2: string, N: string) => {
      let ri = Number(N) - 1, ci = S.parseAddr(`${L}1`)?.[1] ?? 0; if (axis === 'r') ri = adj(ri); else ci = adj(ci);
      return `${d1}${S.colName(ci)}${d2}${ri + 1}`;
    });
  }
  function restructure(axis: 'r' | 'c', at: number, n: number, del: boolean) {
    snap(); const m = new Map<string, string>(), f = new Map<string, Fmt>();
    const to = (i: number) => (del ? (i >= at && i < at + n ? -1 : i >= at + n ? i - n : i) : i >= at ? i + n : i);
    for (const [k, v] of raw) { const [r, c] = k.split(',').map(Number), nr = axis === 'r' ? to(r) : r, nc = axis === 'c' ? to(c) : c; if (nr < 0 || nc < 0) continue; m.set(K(nr, nc), v.startsWith('=') ? shiftRef(v, axis, at, n, del) : v); }
    for (const [k, v] of fmt) { const [r, c] = k.split(',').map(Number), nr = axis === 'r' ? to(r) : r, nc = axis === 'c' ? to(c) : c; if (nr >= 0 && nc >= 0) f.set(K(nr, nc), v); }
    raw = m; fmt = f;
    if (!del) { if (axis === 'r') rows += n; else cols = Math.min(702, cols + n); }
    save();
  }
  function insertRow(at: number, del = false) { restructure('r', at, 1, del); }
  // stats of the selection
  const stats = $derived.by(() => { const n: number[] = []; let filled = 0; for (let r = sel.r0; r <= Math.min(sel.r1, sel.r0 + 2000); r++) for (let c = sel.c0; c <= sel.c1; c++) { const v = vals.get(K(r, c)); if (v !== undefined && v !== null && v !== '') filled++; if (typeof v === 'number') n.push(v); } return n.length > 1 || filled > 1 ? { sum: n.reduce((a, b) => a + b, 0), avg: n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0, count: filled, nums: n.length } : null; });
  // files
  async function importFile(f: File) {
    msg = ''; try {
      const X = await import('xlsx'), wb = X.read(new Uint8Array(await f.arrayBuffer()), { type: 'array', cellFormula: true, raw:true }), ws = wb.Sheets[wb.SheetNames[0]]; const m = new Map<string, string>(); let maxR = 0, maxC = 0;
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
    const out = X.write(wb, { bookType: kind, type: 'array' }) as ArrayBuffer; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out])); a.download = `${(fileName || 'Sheet').replace(/[\\/:*?"<>|]+/g, '-').trim()}_${stamp()}.${kind}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function newSheet() { snap(); raw = new Map(); fmt = new Map(); rows = 100; cols = 26; fileName = 'Sheet'; go(0, 0); save(); }
  // mouse selection
  let dragging = false;
  function cellDown(e: MouseEvent, r: number, c: number) { if (editing) commit([0, 0]); if (e.shiftKey) { cur = [r, c]; } else { cur = [r, c]; anchor = [r, c]; } dragging = true; gridEl?.focus(); }
  const curFormula = $derived(raw.get(K(cur[0], cur[1])) ?? '');
  let fbar = $state(''); $effect(() => { fbar = curFormula; });


  // ---- Google-Sheets-style tools: find & replace, filter, hide, freeze, formats, data clean-up ----
  let findEl = $state<HTMLInputElement>();
  const stamp = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`; };
  function matches(): [number, number][] {
    if (!findText) return []; const out: [number, number][] = [], q = matchCase ? findText : findText.toLowerCase();
    for (const k of raw.keys()) { const [r, c] = k.split(',').map(Number), t = show(r, c); if ((matchCase ? t : t.toLowerCase()).includes(q)) out.push([r, c]); }
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  function findNext(dir: 1 | -1) {
    const m = matches(); if (!m.length) { msg = 'No matches.'; return; }
    const after = m.filter(([r, c]) => (dir === 1 ? r > cur[0] || (r === cur[0] && c > cur[1]) : r < cur[0] || (r === cur[0] && c < cur[1])));
    const t = after.length ? (dir === 1 ? after[0] : after[after.length - 1]) : dir === 1 ? m[0] : m[m.length - 1]; go(t[0], t[1]);
  }
  function swap(t: string) { const re = new RegExp(findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi'); return t.replace(re, () => replText); }
  function replaceOne() {
    const here = matches().some(([r, c]) => r === cur[0] && c === cur[1]); if (!here) { findNext(1); return; }
    const src = raw.get(K(cur[0], cur[1])) ?? ''; if (!src.startsWith('=')) setCells([[cur[0], cur[1], swap(src)]]); findNext(1);
  }
  function replaceAll() {
    const ent: [number, number, string][] = [];
    for (const [r, c] of matches()) { const src = raw.get(K(r, c)) ?? ''; if (!src.startsWith('=')) ent.push([r, c, swap(src)]); }
    if (ent.length) setCells(ent); msg = `Replaced in ${ent.length} cell${ent.length === 1 ? '' : 's'}.`;
  }
  async function openFind(replace = false) { findOpen = true; replaceMode = replace; filterOpen = false; const v = raw.get(K(cur[0], cur[1])); if (v && !findText && !v.startsWith('=')) findText = v; await tick(); findEl?.focus(); findEl?.select(); }
  function applyFilter() {
    const [R] = used(), n = new Set<number>(), q = matchCase ? fVal : fVal.toLowerCase(), num = Number(fVal);
    for (let r = 1; r < R; r++) {
      const v = vals.get(K(r, fCol)), t = v === null || v === undefined ? '' : S.display(v), tt = matchCase ? t : t.toLowerCase();
      const ok = fOp === 'contains' ? tt.includes(q) : fOp === 'equals' ? tt === q : fOp === 'gt' ? typeof v === 'number' && v > num : fOp === 'lt' ? typeof v === 'number' && v < num : fOp === 'filled' ? t !== '' : t === '';
      if (!ok) n.add(r);
    }
    filtR = n; msg = n.size ? `${n.size} row${n.size === 1 ? '' : 's'} hidden by the filter (row 1 is kept as the header).` : 'Every row matches.';
  }
  const clearFilter = () => { filtR = new Set(); };
  function hideSel(axis: 'r' | 'c') { if (axis === 'r') { const n = new Set(hiddenR); for (let r = sel.r0; r <= sel.r1; r++) n.add(r); hiddenR = n; } else { const n = new Set(hiddenC); for (let c = sel.c0; c <= sel.c1; c++) n.add(c); hiddenC = n; } }
  const showAllRC = () => { hiddenR = new Set(); hiddenC = new Set(); filtR = new Set(); };
  function resizeCol(c: number, d: number) { const m = new Map(colW); for (let i = sel.c0; i <= sel.c1; i++) m.set(i, Math.max(40, Math.min(400, colWidth(i) + d))); colW = m; void c; }
  function autofit() { const m = new Map(colW); for (let c = sel.c0; c <= sel.c1; c++) { let w = 40; for (let r = 0; r < rows; r++) { if (!raw.has(K(r, c))) continue; w = Math.max(w, show(r, c).length * 8 + 16); } m.set(c, Math.min(400, w)); } colW = m; }
  function toggleFmt(k: 'b' | 'i' | 'u' | 's') { setFmt({ [k]: !fmt.get(K(cur[0], cur[1]))?.[k] } as Partial<Fmt>); }
  function decimals(delta: number) { const shown = show(cur[0], cur[1]), base = fmt.get(K(cur[0], cur[1]))?.d ?? (shown.includes('.') ? shown.replace(/[^0-9.].*$/, '').split('.')[1]?.length ?? 0 : 0); setFmt({ d: Math.max(0, Math.min(10, base + delta)) }); }
  function dedupe() {
    const [R, C] = used(); let r0 = sel.r0, r1 = sel.r1, c0 = sel.c0, c1 = sel.c1; if (r0 === r1 && c0 === c1) { r0 = 0; r1 = R - 1; c0 = 0; c1 = C - 1; }
    const seen = new Set<string>(), keep: string[][] = []; let removed = 0;
    for (let r = r0; r <= r1; r++) { const row = Array.from({ length: c1 - c0 + 1 }, (_, i) => raw.get(K(r, c0 + i)) ?? ''), key = row.join('\u0001').toLowerCase(); if (key.replace(/\u0001/g, '') === '' || !seen.has(key)) { seen.add(key); keep.push(row); } else removed++; }
    if (!removed) { msg = 'No duplicate rows found.'; return; }
    const ent: [number, number, string][] = []; for (let i = 0; i <= r1 - r0; i++) for (let j = 0; j <= c1 - c0; j++) ent.push([r0 + i, c0 + j, keep[i]?.[j] ?? '']); setCells(ent); msg = `Removed ${removed} duplicate row${removed === 1 ? '' : 's'}.`;
  }
  function splitText(delim: string) {
    const ent: [number, number, string][] = []; let wide = 0;
    for (let r = sel.r0; r <= sel.r1; r++) { const v = raw.get(K(r, sel.c0)) ?? ''; if (!v || v.startsWith('=')) continue; const parts = v.split(delim); wide = Math.max(wide, parts.length); parts.forEach((t, i) => ent.push([r, sel.c0 + i, t.trim()])); }
    if (wide < 2) { msg = 'Nothing to split in the first selected column.'; return; } setCells(ent);
  }
  function fillSeries() {
    if (selRows < 2) { msg = 'Select the cells to fill, starting with one or two example values.'; return; }
    const ent: [number, number, string][] = [];
    for (let c = sel.c0; c <= sel.c1; c++) {
      const a = raw.get(K(sel.r0, c)) ?? '', b = raw.get(K(sel.r0 + 1, c)) ?? '', na = Number(a), nb = Number(b), numeric = a !== '' && !isNaN(na);
      const tail = /^(.*?)(\d+)$/.exec(a);
      const step = numeric && b !== '' && !isNaN(nb) ? nb - na : 1, start = b !== '' && !isNaN(nb) && numeric ? 2 : 1;
      for (let r = sel.r0 + start; r <= sel.r1; r++) { const i = r - sel.r0; ent.push([r, c, numeric ? String(+(na + step * i).toFixed(10)) : tail ? `${tail[1]}${Number(tail[2]) + i}` : a]); }
    }
    if (ent.length) setCells(ent);
  }
  function stampCell(kind: 'date' | 'time' | 'both') { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'), day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, t = `${p(d.getHours())}:${p(d.getMinutes())}`; setCells([[cur[0], cur[1], kind === 'date' ? day : kind === 'time' ? t : `${day} ${t}`]]); }
  function insertAt(w: 'row-above' | 'row-below' | 'col-left' | 'col-right') { if (w[0] === 'r') restructure('r', w === 'row-above' ? sel.r0 : sel.r1 + 1, selRows, false); else restructure('c', w === 'col-left' ? sel.c0 : sel.c1 + 1, selCols, false); }
  const removeSel = (axis: 'r' | 'c') => (axis === 'r' ? restructure('r', sel.r0, selRows, true) : restructure('c', sel.c0, selCols, true));
  const cellFmt = () => fmt.get(K(cur[0], cur[1]));

  // ---- right-click menu: its items depend on what was clicked (a cell, a selection, a row or a column) ----
  type MI = { label?: string; run?: () => void; disabled?: boolean; sep?: boolean; info?: boolean; sub?: MI[]; title?: string };
  let menu = $state<{ x: number; y: number; items: MI[] } | null>(null), menuEl = $state<HTMLDivElement>();
  const plural = (n: number, w: string) => (n === 1 ? `${w}` : `${n} ${w}s`);
  const selRows = $derived(sel.r1 - sel.r0 + 1), selCols = $derived(sel.c1 - sel.c0 + 1);
  const hasFmt = () => { for (let r = sel.r0; r <= sel.r1; r++) for (let c = sel.c0; c <= sel.c1; c++) if (fmt.has(K(r, c))) return true; return false; };
  function clearFormatting() { snap(); const m = new Map(fmt); for (let r = sel.r0; r <= sel.r1; r++) for (let c = sel.c0; c <= sel.c1; c++) m.delete(K(r, c)); fmt = m; save(); }
  function fillRight() { const ent: [number, number, string][] = []; for (let r = sel.r0; r <= sel.r1; r++) { const left = raw.get(K(r, sel.c0)) ?? ''; for (let c = sel.c0 + 1; c <= sel.c1; c++) ent.push([r, c, S.shiftFormula(left, 0, c - sel.c0)]); } if (ent.length) setCells(ent); }
  function toValues() { const ent: [number, number, string][] = []; for (let r = sel.r0; r <= sel.r1; r++) for (let c = sel.c0; c <= sel.c1; c++) { const v = vals.get(K(r, c)); if ((raw.get(K(r, c)) ?? '').startsWith('=') && !S.isErr(v)) ent.push([r, c, v === null || v === undefined ? '' : String(v)]); } if (ent.length) setCells(ent); }
  function recase(how: 'upper' | 'lower' | 'title' | 'trim') {
    const ent: [number, number, string][] = [];
    for (let r = sel.r0; r <= sel.r1; r++) for (let c = sel.c0; c <= sel.c1; c++) {
      const v = raw.get(K(r, c)); if (!v || v.startsWith('=')) continue;
      const n = how === 'upper' ? v.toUpperCase() : how === 'lower' ? v.toLowerCase() : how === 'trim' ? v.trim().replace(/\s+/g, ' ') : v.toLowerCase().replace(/(^|\s)(\S)/g, (_m, a: string, b: string) => a + b.toUpperCase());
      if (n !== v) ent.push([r, c, n]);
    }
    if (ent.length) setCells(ent);
  }
  async function pasteValues() {
    if (copied) { const ent: [number, number, string][] = []; copied.cells.forEach((row, i) => row.forEach((_, j) => { const v = vals.get(K(copied!.r0 + i, copied!.c0 + j)); ent.push([cur[0] + i, cur[1] + j, v === null || v === undefined ? '' : String(v)]); })); setCells(ent); return; }
    let t = ''; try { t = await navigator.clipboard.readText(); } catch { msg = 'Allow clipboard access, or press ⌘V.'; } if (t) pasteText(t);
  }
  function sortBy(col: number, asc: boolean) {
    const [R, C] = used(); let r0 = sel.r0, r1 = sel.r1, c0 = sel.c0, c1 = sel.c1;
    if (r0 === r1 || (r0 === 0 && r1 >= rows - 1)) {
      // one cell or a whole column: sort the used range, keeping a text header row on top when there is one
      r0 = 0; r1 = Math.max(R - 1, 0); c0 = 0; c1 = Math.max(C - 1, col);
      const head = R > 1 && Array.from({ length: c1 + 1 }, (_, c) => vals.get(K(0, c))).every(v => v === null || typeof v === 'string') && typeof vals.get(K(1, col)) === 'number';
      if (head) r0 = 1;
    }
    if (r1 <= r0) return;
    const order = Array.from({ length: r1 - r0 + 1 }, (_, i) => r0 + i), val = (r: number) => vals.get(K(r, col));
    const rank = (v: unknown) => (v === null || v === undefined || v === '' ? 2 : typeof v === 'number' ? 0 : 1);
    order.sort((a, b) => { const x = val(a), y = val(b), rx = rank(x), ry = rank(y); if (rx !== ry) return rx - ry; if (rx === 2) return 0; const d = rx === 0 ? (x as number) - (y as number) : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }); return asc ? d : -d; });
    const ent: [number, number, string][] = [], nf = new Map(fmt);
    for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) nf.delete(K(r, c));
    order.forEach((from, i) => { const to = r0 + i; for (let c = c0; c <= c1; c++) { ent.push([to, c, S.shiftFormula(raw.get(K(from, c)) ?? '', to - from, 0)]); const f = fmt.get(K(from, c)); if (f) nf.set(K(to, c), f); } });
    setCells(ent); fmt = nf; save();
  }
  const FMTS: [string, NonNullable<Fmt['n']>][] = [['General', 'gen'], ['Number (0.00)', 'fix2'], ['Percent', 'pct'], ['Comma', 'thou'], ['Currency', 'cur'], ['Date', 'date'], ['Scientific', 'sci']];
  function buildMenu(kind: 'cell' | 'row' | 'col'): MI[] {
    const [r, c] = cur, src = raw.get(K(r, c)) ?? '', v = vals.get(K(r, c)), rowsN = selRows, colsN = selCols;
    const isFormula = src.startsWith('='), isNumber = typeof v === 'number', isText = !!src && !isFormula && !isNumber, many = rowsN > 1 || colsN > 1;
    const sep: MI = { sep: true };
    const clip: MI[] = [{ label: 'Cut', run: () => void copyCells(true), title: 'Cut (⌘X)' }, { label: 'Copy', run: () => void copyCells(), title: 'Copy (⌘C)' }, { label: 'Paste', run: () => void pasteCells(), title: 'Paste (⌘V)' }, { label: 'Paste values only', run: () => void pasteValues() }];
    const fmts: MI = { label: 'Format', sub: [
      { label: fmt.get(K(r, c))?.b ? 'Remove bold' : 'Bold', run: toggleBold, title: 'Bold (⌘B)' }, { label: 'Italic', run: () => toggleFmt('i') }, { label: 'Underline', run: () => toggleFmt('u') }, { label: 'Strikethrough', run: () => toggleFmt('s') }, { label: 'Borders: all', run: () => setFmt({ bd: true }) }, { label: 'Borders: none', run: () => setFmt({ bd: false }) }, sep,
      { label: 'Align left', run: () => setFmt({ a: 'l' }) }, { label: 'Align centre', run: () => setFmt({ a: 'c' }) }, { label: 'Align right', run: () => setFmt({ a: 'r' }) }, sep,
      ...FMTS.map(([label, n]): MI => ({ label, run: () => setFmt({ n }) })), sep,
      { label: 'Clear formatting', run: clearFormatting, disabled: !hasFmt() },
    ] };
    const sorts = (col: number): MI[] => [{ label: `Sort column ${S.colName(col)} A → Z`, run: () => sortBy(col, true) }, { label: `Sort column ${S.colName(col)} Z → A`, run: () => sortBy(col, false) }];
    const clear: MI = { label: 'Clear contents', run: clearCells, title: 'Delete' };
    if (kind === 'row') return [...clip, sep,
      { label: `Insert ${plural(rowsN, 'row')} above`, run: () => restructure('r', sel.r0, rowsN, false) }, { label: `Insert ${plural(rowsN, 'row')} below`, run: () => restructure('r', sel.r1 + 1, rowsN, false) },
      { label: `Delete ${plural(rowsN, 'row')}`, run: () => restructure('r', sel.r0, rowsN, true) }, { label: `Hide ${plural(rowsN, 'row')}`, run: () => hideSel('r') }, { label: 'Show hidden rows and columns', run: showAllRC, disabled: !hiddenR.size && !hiddenC.size && !filtR.size }, clear, sep, fmts];
    if (kind === 'col') return [...clip, sep,
      { label: `Insert ${plural(colsN, 'column')} left`, run: () => restructure('c', sel.c0, colsN, false) }, { label: `Insert ${plural(colsN, 'column')} right`, run: () => restructure('c', sel.c1 + 1, colsN, false) },
      { label: `Delete ${plural(colsN, 'column')}`, run: () => restructure('c', sel.c0, colsN, true) }, { label: `Hide ${plural(colsN, 'column')}`, run: () => hideSel('c') }, { label: 'Show hidden rows and columns', run: showAllRC, disabled: !hiddenR.size && !hiddenC.size && !filtR.size }, { label: 'Column width', sub: [{ label: 'Wider', run: () => resizeCol(c, 24) }, { label: 'Narrower', run: () => resizeCol(c, -24) }, { label: 'Fit to data', run: autofit }, { label: 'Reset', run: () => { const m = new Map(colW); for (let i = sel.c0; i <= sel.c1; i++) m.delete(i); colW = m; } }] }, clear, sep, ...sorts(c), sep, fmts];
    const items: MI[] = [...clip, sep];
    if (stats && many) items.push({ info: true, label: `Sum ${S.fmtNum(+stats.sum.toFixed(10))} · Average ${S.fmtNum(+stats.avg.toFixed(10))} · Count ${stats.count}` }, sep);
    items.push(
      { label: 'Insert', sub: [{ label: `${plural(rowsN, 'row')} above`, run: () => restructure('r', sel.r0, rowsN, false) }, { label: `${plural(rowsN, 'row')} below`, run: () => restructure('r', sel.r1 + 1, rowsN, false) }, { label: `${plural(colsN, 'column')} left`, run: () => restructure('c', sel.c0, colsN, false) }, { label: `${plural(colsN, 'column')} right`, run: () => restructure('c', sel.c1 + 1, colsN, false) }] },
      { label: 'Delete', sub: [{ label: plural(rowsN, 'row'), run: () => restructure('r', sel.r0, rowsN, true) }, { label: plural(colsN, 'column'), run: () => restructure('c', sel.c0, colsN, true) }] },
      { ...clear, disabled: !src && !many }, sep, fmts);
    if (isText || (many && !isFormula)) items.push({ label: 'Text', sub: [{ label: 'UPPERCASE', run: () => recase('upper') }, { label: 'lowercase', run: () => recase('lower') }, { label: 'Capitalise Each Word', run: () => recase('title') }, { label: 'Trim extra spaces', run: () => recase('trim') }] });
    if (isFormula || many) items.push({ label: 'Replace formulas with values', run: toValues, disabled: !isFormula && !many });
    items.push(sep, ...sorts(c));
    if (rowsN > 1) items.push({ label: 'Fill down', run: fillDown, title: 'Fill down (⌘D)' }, { label: 'Fill series', run: fillSeries });
    if (colsN > 1) items.push({ label: 'Fill right', run: fillRight });
    items.push(sep, { label: 'Insert function', sub: [{ label: 'AutoSum', run: autoSum }, ...['AVERAGE', 'COUNT', 'MAX', 'MIN', 'IF', 'VLOOKUP', 'CONCAT', 'TODAY'].filter(n => S.FUNCTIONS.includes(n)).map((n): MI => ({ label: n, run: () => void startEdit(`=${n}(`) }))] },
      { label: 'Edit cell', run: () => void startEdit(), title: 'Edit (F2 or Enter)' }, { label: 'Find and replace…', run: () => void openFind(true), title: 'Find (⌘F)' }, { label: 'Insert date and time', sub: [{ label: 'Date', run: () => stampCell('date') }, { label: 'Time', run: () => stampCell('time') }, { label: 'Date and time', run: () => stampCell('both') }] }, { label: `Hide ${plural(rowsN, 'row')}`, run: () => hideSel('r') }, { label: 'Select all', run: () => { anchor = [0, 0]; cur = [rows - 1, cols - 1]; } });
    return items;
  }
  function openMenu(e: MouseEvent, kind: 'cell' | 'row' | 'col', r: number, c: number) {
    e.preventDefault(); if (editing) commit([0, 0]);
    // right-clicking inside the selection keeps it; elsewhere it moves the selection there first
    const inside = kind === 'cell' ? inSel(r, c) : kind === 'row' ? r >= sel.r0 && r <= sel.r1 && sel.c0 === 0 && sel.c1 === cols - 1 : c >= sel.c0 && c <= sel.c1 && sel.r0 === 0 && sel.r1 === rows - 1;
    if (!inside) { if (kind === 'cell') { cur = [r, c]; anchor = [r, c]; } else if (kind === 'row') { anchor = [r, 0]; cur = [r, cols - 1]; } else { anchor = [0, c]; cur = [rows - 1, c]; } }
    menu = { x: e.clientX, y: e.clientY, items: buildMenu(kind) };
    void tick().then(() => { if (!menu || !menuEl) return; const b = menuEl.getBoundingClientRect(); menu = { ...menu, x: Math.max(4, Math.min(menu.x, innerWidth - b.width - 4)), y: Math.max(4, Math.min(menu.y, innerHeight - b.height - 4)) }; menuEl.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus(); });
  }
  const closeMenu = () => { if (menu) { menu = null; gridEl?.focus(); } };
  function pick(it: MI) { if (it.disabled || !it.run) return; const run = it.run; menu = null; run(); gridEl?.focus(); }
  function menuKey(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault();
    const bs = [...(menuEl?.querySelectorAll<HTMLButtonElement>(':scope > button:not(:disabled), :scope > .sub > button:not(:disabled)') ?? [])], i = bs.indexOf(document.activeElement as HTMLButtonElement);
    bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus();
  }
  function headDown(e: MouseEvent, kind: 'row' | 'col', i: number) {
    if (e.button !== 0) return; if (editing) commit([0, 0]);
    if (kind === 'col') { anchor = e.shiftKey ? anchor : [0, i]; cur = [rows - 1, i]; if (e.shiftKey) anchor = [0, anchor[1]]; } else { anchor = e.shiftKey ? anchor : [i, 0]; cur = [i, cols - 1]; if (e.shiftKey) anchor = [anchor[0], 0]; }
    gridEl?.focus();
  }
  onDestroy(save);
  import {toCsv as selectionToCsv} from '../../../lib/toolkit/data-core';
  api = {
    selectionCsv(){
      const [r,c]=used(),all=sel.r0===sel.r1&&sel.c0===sel.c1;
      const result:string[][]=[];
      for(let i=all?0:sel.r0;i<(all?r:Math.min(r,sel.r1+1));i++){
        if(filtR.has(i)||hiddenR.has(i))continue;
        const row:string[]=[];
        for(let j=all?0:sel.c0;j<(all?c:Math.min(c,sel.c1+1));j++)row.push(String(vals.get(K(i,j))??''));
        result.push(row);
      }
      return selectionToCsv(result);
    },
    undo: doUndo, redo: doRedo, toggleBold, align: a => setFmt({ a }), number: n => setFmt({ n }), fillDown, insertRow: () => insertRow(cur[0]), deleteRow: () => insertRow(cur[0], true),
    load: (data, name) => { snap(); const m = new Map<string, string>(); data.forEach((row, r) => row.forEach((v, c) => { if (v !== '') m.set(K(r, c), v); })); raw = m; fmt = new Map(); rows = Math.max(100, data.length + 20); cols = Math.min(702,data.reduce((n,r)=>Math.max(n,r.length+4),26)); hiddenR=new Set(); hiddenC=new Set(); filtR=new Set(); fileName = name; go(0, 0); save(); },
    italic: () => !!cellFmt()?.i, underline: () => !!cellFmt()?.u, strike: () => !!cellFmt()?.s, toggle: toggleFmt, color: (k: 'fg' | 'bg', v: string) => setFmt({ [k]: v } as Partial<Fmt>), border: (on: boolean) => setFmt({ bd: on }), decimals,
    sort: (asc: boolean) => sortBy(cur[1], asc), dedupe, split: splitText, recase, toValues, fillSeries, fillRight, stampCell, insertAt, removeSel,
    openFind, openFilter: () => { filterOpen = true; findOpen = false; fCol = cur[1]; }, clearFilter, hide: hideSel, showAll: showAllRC, autofit, selectAll: () => { anchor = [0, 0]; cur = [rows - 1, cols - 1]; },
    get frozenRow() { return frozenRow; }, set frozenRow(v: boolean) { frozenRow = v; }, get frozenCol() { return frozenCol; }, set frozenCol(v: boolean) { frozenCol = v; },
    get gridlines() { return gridlines; }, set gridlines(v: boolean) { gridlines = v; }, get showFormulas() { return showF; }, set showFormulas(v: boolean) { showF = v; }, get zoom() { return zoom; }, set zoom(v: number) { zoom = Math.max(50, Math.min(200, v)); },
    get filtered() { return filtR.size > 0; }, get hidden() { return hiddenR.size + hiddenC.size > 0; },
    save: write, print: printSheet, get autosave() { return autosave; }, set autosave(v: boolean) { setAutosave(v); }, get dirty() { return dirty; }, get savedAt() { return savedAt; },
    insertFn: name => void startEdit(`=${name}(`), autoSum, clearCells, copy: copyCells, paste: pasteCells, open: importFile, saveAs: exportAs, newSheet, focus: () => gridEl?.focus(),
    get bold() { return !!fmt.get(K(cur[0], cur[1]))?.b; },
    get currency() { return cur$; }, set currency(v: string) { cur$ = v; },
    get fileName() { return fileName; }, set fileName(v: string) { fileName = v; save(); },
    get size() { const [R, C] = used(); return `${R} × ${C}`; }, get message() { return msg; }, functions: S.FUNCTIONS,
  };
</script>

<svelte:window onmouseup={() => (dragging = false)} onpointerdown={e => { if (menu && !menuEl?.contains(e.target as Node)) menu = null; }} onblur={() => (menu = null)} onresize={() => (menu = null)} />
<div class="ss" class:full>
  {#if !full}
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
  {/if}
  {#if manualMode}<div class="bar"><button onclick={calculate}>Calculate now</button><span>Manual mode · recalculate before exporting</span></div>{/if}
  <div class="fx"><span class="ref">{S.addr(cur[0], cur[1])}{sel.r1 > sel.r0 || sel.c1 > sel.c0 ? `:${S.addr(sel.r1, sel.c1)}` : ''}</span><input bind:value={fbar} onkeydown={e => { if (e.key === 'Enter') { setCells([[cur[0], cur[1], fbar]]); go(cur[0] + 1, cur[1]); gridEl?.focus(); } }} placeholder="Value or =formula" aria-label="Formula bar" spellcheck="false" /></div>
  {#if findOpen}
    <div class="panel" role="search" aria-label="Find and replace">
      <input bind:value={findText} placeholder="Find" aria-label="Find" onkeydown={e => { if (e.key === 'Enter') { e.preventDefault(); findNext(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') findOpen = false; }} bind:this={findEl} />
      {#if replaceMode}<input bind:value={replText} placeholder="Replace with" aria-label="Replace with" onkeydown={e => { if (e.key === 'Escape') findOpen = false; }} />{/if}
      <label class="chk"><input type="checkbox" bind:checked={matchCase} /> Match case</label>
      <button onclick={() => findNext(-1)} title="Previous (⇧Enter)">↑</button><button onclick={() => findNext(1)} title="Next (Enter)">↓</button>
      {#if replaceMode}<button onclick={replaceOne}>Replace</button><button onclick={replaceAll}>Replace all</button>{:else}<button onclick={() => (replaceMode = true)}>Replace…</button>{/if}
      <span class="count" role="status">{findText ? `${matches().length} found` : ''}</span><button class="x" onclick={() => (findOpen = false)} aria-label="Close">×</button>
    </div>
  {/if}
  {#if filterOpen}
    <div class="panel" role="group" aria-label="Filter rows">
      <span>Show rows where</span>
      <select bind:value={fCol} aria-label="Column">{#each Array(Math.max(used()[1], 1)) as _, c (c)}<option value={c}>{S.colName(c)}{(vals.get(K(0, c)) ?? '') !== '' ? ` — ${vals.get(K(0, c))}` : ''}</option>{/each}</select>
      <select bind:value={fOp} aria-label="Condition"><option value="contains">contains</option><option value="equals">equals</option><option value="gt">is greater than</option><option value="lt">is less than</option><option value="filled">is not empty</option><option value="empty">is empty</option></select>
      {#if fOp !== 'filled' && fOp !== 'empty'}<input bind:value={fVal} placeholder="Value" aria-label="Value" onkeydown={e => { if (e.key === 'Enter') applyFilter(); }} />{/if}
      <button onclick={applyFilter}>Apply</button><button onclick={clearFilter}>Clear filter</button><span class="count" role="status">{filtR.size ? `${filtR.size} rows hidden` : ''}</span><button class="x" onclick={() => (filterOpen = false)} aria-label="Close">×</button>
    </div>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="grid" class:nogrid={!gridlines} bind:this={gridEl} tabindex="0" role="grid" aria-label="Spreadsheet" onkeydown={key} oncontextmenu={e => { if (!(e.target as HTMLElement).closest('td, th')) { e.preventDefault(); openMenu(e, 'cell', cur[0], cur[1]); } }} oncopy={e => onCopy(e)} oncut={e => onCopy(e, true)} onpaste={onPaste}>
    <table style:zoom={zoom === 100 ? null : zoom / 100}>
      <thead><tr><th class="corner"></th>{#each Array(cols) as _, c (c)}{#if !hiddenC.has(c)}<th style="width:{colWidth(c)}px;min-width:{colWidth(c)}px" class:hl={c >= sel.c0 && c <= sel.c1} onmousedown={e => headDown(e, 'col', c)} oncontextmenu={e => openMenu(e, 'col', 0, c)}>{S.colName(c)}</th>{/if}{/each}</tr></thead>
      <tbody>{#each Array(rows) as _, r (r)}{#if !rowHid(r)}<tr><th class="rh" class:hl={r >= sel.r0 && r <= sel.r1} onmousedown={e => headDown(e, 'row', r)} oncontextmenu={e => openMenu(e, 'row', r, 0)}>{r + 1}</th>{#each Array(cols) as _, c (c)}{@const f = fmt.get(K(r, c))}{@const err = S.isErr(vals.get(K(r, c)))}{#if !hiddenC.has(c)}
        <td id="cell-{r}-{c}" class:sel={inSel(r, c)} class:cur={cur[0] === r && cur[1] === c} class:num={isNum(r, c)} class:err class:b={f?.b} class:frzr={frozenRow && r === 0} class:frzc={frozenCol && c === 0} style:color={f?.fg} style:background={f?.bg} style:font-style={f?.i ? 'italic' : null} style:text-decoration={f?.u || f?.s ? `${f?.u ? 'underline' : ''} ${f?.s ? 'line-through' : ''}`.trim() : null} style:box-shadow={f?.bd ? 'inset 0 0 0 1px var(--ink-dim)' : null} style:max-width="{colWidth(c)}px" style:text-align={f?.a === 'l' ? 'left' : f?.a === 'c' ? 'center' : f?.a === 'r' ? 'right' : null} onmousedown={e => cellDown(e, r, c)} onmouseenter={() => { if (dragging) cur = [r, c]; }} ondblclick={() => startEdit()} oncontextmenu={e => openMenu(e, 'cell', r, c)}>
          {#if editing && cur[0] === r && cur[1] === c}<input class="ed" bind:this={editEl} bind:value={draft} onkeydown={editKey} onblur={() => commit([0, 0])} spellcheck="false" />{:else}{show(r, c)}{/if}
        </td>{/if}{/each}</tr>{/if}{/each}</tbody>
    </table>
  </div>
  {#if menu}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div class="ctx" role="menu" tabindex="-1" bind:this={menuEl} style:left="{menu.x}px" style:top="{menu.y}px" onkeydown={menuKey} oncontextmenu={e => e.preventDefault()}>
      {#each menu.items as it, i (i)}
        {#if it.sep}<hr />
        {:else if it.info}<div class="info">{it.label}</div>
        {:else if it.sub}
          <div class="sub"><button role="menuitem" aria-haspopup="menu" class="has"><span>{it.label}</span><i aria-hidden="true">›</i></button>
            <div class="subm" role="menu">{#each it.sub as t, j (j)}{#if t.sep}<hr />{:else}<button role="menuitem" disabled={t.disabled} title={t.title} onclick={() => pick(t)}>{t.label}</button>{/if}{/each}</div></div>
        {:else}<button role="menuitem" disabled={it.disabled} title={it.title} onclick={() => pick(it)}>{it.label}</button>{/if}
      {/each}
    </div>
  {/if}
  <div class="status">{#if stats}<span>Sum <b>{S.fmtNum(+stats.sum.toFixed(10))}</b></span><span>Average <b>{S.fmtNum(+stats.avg.toFixed(10))}</b></span><span>Count <b>{stats.count}</b></span>{:else}<span>{S.FUNCTIONS.length} functions · ⌘C/⌘V keeps formulas · ⌘D fills down · saved in this browser</span>{/if}{#if msg}<span class="msg">{msg}</span>{/if}<button class="more" onclick={() => { rows += 100; save(); }}>+100 rows</button><button class="more" onclick={() => { cols = Math.min(702, cols + 10); save(); }}>+10 columns</button></div>
</div>


<style>
  .ss { display: flex; flex-direction: column; gap: 6px; }
  .ss.full { height: 100%; box-sizing: border-box; padding: 10px 14px 6px; min-height: 0; } .ss.full .grid { height: auto; flex: 1; min-height: 0; }
  .bar { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; font-size: 13px; }
  button, .btn { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 12px; padding: 4px 9px; cursor: pointer; } button:hover, .btn:hover { border-color: var(--accent); } button.on { background: var(--accent); color: var(--accent-ink); }
  select, .name, .cur, .fx input { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 12px; padding: 4px 6px; } .name { width: 150px; font-weight: 600; } .cur { width: 34px; text-align: center; } .sep { width: 8px; }
  .fx { display: flex; gap: 6px; align-items: center; } .ref { min-width: 70px; font: 12px var(--mono, ui-monospace, monospace); color: var(--muted); text-align: center; border: 1px solid var(--border); border-radius: var(--r-s, 4px); padding: 4px 6px; } .fx input { flex: 1; font-family: var(--mono, ui-monospace, monospace); }
  .grid { height: 64vh; min-height: 360px; overflow: auto; border: 1px solid var(--border); border-radius: var(--r-m, 6px); outline: none; background: var(--bg); } .grid:focus-visible { border-color: var(--accent); }
  table { border-collapse: collapse; font-size: 13px; table-layout: fixed; user-select: none; }
  th { position: sticky; top: 0; z-index: 2; background: var(--surface); color: var(--muted); font-weight: 500; font-size: 11px; border: 1px solid var(--border); min-width: 96px; width: 96px; height: 22px; } th.hl { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); }
  th.rh, th.corner { position: sticky; left: 0; z-index: 1; min-width: 44px; width: 44px; } th.corner { z-index: 3; }
  td { border: 1px solid color-mix(in srgb, var(--border) 70%, transparent); height: 22px; padding: 0 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--ink); max-width: 96px; position: relative; cursor: cell; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; } td.b { font-weight: 700; } td.err { color: var(--danger, #e5484d); }
  td.sel { background: color-mix(in srgb, var(--accent) 12%, transparent); } td.cur { outline: 2px solid var(--accent); outline-offset: -2px; }
  .ed { position: absolute; inset: 0; width: 100%; height: 100%; box-sizing: border-box; border: 0; outline: 2px solid var(--accent); padding: 0 6px; font: inherit; background: var(--bg); color: var(--ink); min-width: 160px; z-index: 4; }
  .status { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; font-size: 12px; color: var(--muted); } .status b { color: var(--ink); } .msg { color: var(--accent); } .more { margin-left: auto; } .more + .more { margin-left: 0; }
  .ctx { position: fixed; z-index: 1000; min-width: 220px; padding: 4px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); box-shadow: 0 10px 30px rgba(0,0,0,.35); font-size: 12.5px; }
  .ctx button { display: flex; align-items: center; justify-content: space-between; width: 100%; text-align: left; border: 0; border-radius: var(--r-s, 4px); padding: 6px 10px; background: none; color: var(--ink); font: inherit; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
  .ctx button:hover:not(:disabled), .ctx button:focus-visible, .ctx .sub:hover > button { background: color-mix(in srgb, var(--accent) 18%, transparent); outline: none; }
  .ctx button:disabled { opacity: .4; cursor: default; } .ctx hr { border: 0; border-top: 1px solid var(--border); margin: 4px 2px; }
  .ctx .info { padding: 5px 10px; color: var(--muted); font-size: 11.5px; } .ctx .has i { font-style: normal; color: var(--muted); margin-left: 16px; }
  .ctx .sub { position: relative; } .ctx .subm { display: none; position: absolute; left: 100%; top: -5px; min-width: 190px; padding: 4px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); box-shadow: 0 10px 30px rgba(0,0,0,.35); }
  .ctx .sub:hover > .subm, .ctx .sub:focus-within > .subm { display: block; }
  th { cursor: pointer; }
  td.frzr { position: sticky; top: 23px; z-index: 1; background: var(--bg); } td.frzc { position: sticky; left: 44px; z-index: 1; background: var(--bg); } td.frzr.sel, td.frzc.sel { background: color-mix(in srgb, var(--accent) 12%, var(--bg)); }
  .grid.nogrid td { border-color: transparent; }
  .panel { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 8px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); font-size: 12px; } .panel input:not([type='checkbox']) { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 12px; padding: 4px 8px; width: 150px; }
  .panel .chk { display: flex; align-items: center; gap: 5px; color: var(--ink-dim); } .panel .count { color: var(--muted); margin-left: auto; } .panel .x { border: 0; font-size: 16px; padding: 0 6px; }
</style>
