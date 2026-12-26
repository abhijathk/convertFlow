<script lang="ts">
  import { appConfirm } from '../lib/app-dialog';
  import {takeFile} from '../lib/home/transfer';
  import {incoming} from '../lib/toolkit/sheet-transfer';
  import {forward,queueAction} from '../lib/toolkit/discovery';
  import {selectedToolkitId,openTool} from '../stores/toolkitState';
  import { onMount,untrack,tick } from 'svelte';
  import type { Component } from 'svelte';
  import { shellState } from '../stores/shellState';
  import type { SheetApi } from '../lib/toolkit/sheet-api';
  import Ribbon from './ribbon/Ribbon.svelte';
  import RibbonIcon from './ribbon/RibbonIcon.svelte';
  import type { RGroup, RItem, RTab } from './ribbon/types';
  import { Undo2, Redo2, Bold, AlignLeft, AlignCenter, AlignRight, Percent, DollarSign, Sigma, ClipboardPaste, Scissors, Copy, FilePlus2, FolderOpen, Download, Plus, Minus, ArrowDownToLine, Eraser, Calendar, Hash, FileSpreadsheet, FileText, Table, ArrowLeft, Info, Home, Save, Binary, Printer, ChevronLeft, Settings, Search, Italic, Underline, Strikethrough, Baseline, PaintBucket, Grid2x2, Square, ArrowRightToLine, ArrowLeftToLine, ListOrdered, Replace, Clock, CalendarClock, ArrowDownAZ, ArrowDownZA, Filter, FilterX, CopyX, CaseUpper, CaseLower, CaseSensitive, SplitSquareHorizontal, PanelTop, PanelLeft, Grid3x3, ZoomIn, ZoomOut, EyeOff, Eye, MoveHorizontal, MousePointer2, Braces } from 'lucide';

  // The Sheet Editor is part of the page (no download of its own); its grid loads the first time the tab is opened.
  // Its ribbon follows GridCraft's: File, Home, Insert, Formulas and Data tabs.
  type GridProps = { full?: boolean; api?: SheetApi };
  let View = $state<Component<GridProps> | null>(null), api = $state<SheetApi>(), started = $state(false);
  let failed = $state(false);
  let tab = $state('home'), fileOpen = $state(true), page = $state('home'), picker: HTMLInputElement | undefined = $state();
  $effect(()=>{
    const grid=api,data=$incoming;
    if(grid&&data){incoming.set(null);untrack(()=>{grid.load(data,'Table result');close()})}
    else if(grid){
      const file=takeFile('sheet');
      if(file) void appConfirm('dialog.openSheet', {file:file.name}).then(ok=>{if(ok && grid===api) void grid.open(file).then(close)});
    }
  });
  async function analyse(id:string,query:string){
    if(!api)return;
    const text=api.selectionCsv();
    if($selectedToolkitId===id){selectedToolkitId.set(null);await tick()}
    forward(id,text);queueAction(id,query);openTool(id);
  }
  onMount(() => shellState.subscribe(s => {
    if (s.activeTab === 'sheet' && !started) { started = true; void import('./toolkit/custom/SpreadsheetView.svelte').then(m => { View = m.default as Component<GridProps>; }).catch(()=>failed=true); }
  }));

  let fg = $state('#e5484d'), bg = $state('#ffe08a');
  const call = (f: (a: SheetApi) => unknown) => () => { if (api) { void f(api); } };
  const item = (id: string, label: string, icon: RItem['icon'], on: () => void, more: Partial<RItem> = {}): RItem => ({ id, label, icon, on, ...more });
  const has = (n: string) => !!api?.functions.includes(n);
  // Function Library: each button starts a formula (=NAME() in the selected cell; three small buttons to a column.
  const library = (label: string, names: string[]): RGroup => {
    const cols: RItem[][] = []; const ok = names.filter(has);
    for (let i = 0; i < ok.length; i += 3) cols.push(ok.slice(i, i + 3).map(n => item('fn-' + n, n, Sigma, call(a => a.insertFn(n)), { title: `Insert =${n}(` })));
    return { label, items: cols };
  };
  const on = (f: (a: SheetApi) => boolean) => () => !!api && f(api);
  const tabs = $derived<RTab[]>([
    { id: 'home', label: 'Home', groups: [
      { label: 'Clipboard', items: [item('paste', 'Paste', ClipboardPaste, call(a => a.paste()), { big: true, title: 'Paste (⌘V)' }), [item('cut', 'Cut', Scissors, call(a => a.copy(true)), { title: 'Cut (⌘X)' }), item('copy', 'Copy', Copy, call(a => a.copy()), { title: 'Copy (⌘C)' })]] },
      { label: 'Font', items: [[item('bold', 'Bold', Bold, call(a => a.toggleBold()), { active: on(a => a.bold), title: 'Bold (⌘B)' }), item('ital', 'Italic', Italic, call(a => a.toggle('i')), { active: on(a => a.italic()), title: 'Italic (⌘I)' }), item('under', 'Underline', Underline, call(a => a.toggle('u')), { active: on(a => a.underline()), title: 'Underline (⌘U)' })], [item('strike', 'Strikethrough', Strikethrough, call(a => a.toggle('s')), { active: on(a => a.strike()) }), item('fg', 'Text colour', Baseline, () => {}, { color: v => api?.color('fg', v), swatch: () => fg }), item('bg', 'Fill colour', PaintBucket, () => {}, { color: v => api?.color('bg', v), swatch: () => bg })]] },
      { label: 'Borders', items: [[item('bda', 'All borders', Grid2x2, call(a => a.border(true))), item('bdn', 'No borders', Square, call(a => a.border(false)))]] },
      { label: 'Alignment', items: [item('al', 'Left', AlignLeft, call(a => a.align('l')), { big: true }), item('ac', 'Centre', AlignCenter, call(a => a.align('c')), { big: true }), item('ar', 'Right', AlignRight, call(a => a.align('r')), { big: true })] },
      { label: 'Number', items: [[item('cur', 'Currency', DollarSign, call(a => a.number('cur'))), item('pct', 'Percent', Percent, call(a => a.number('pct'))), item('thou', 'Comma', Hash, call(a => a.number('thou')))], [item('dec', '0.00', Binary, call(a => a.number('fix2'))), item('date', 'Date', Calendar, call(a => a.number('date'))), item('gen', 'General', Table, call(a => a.number('gen')))], [item('dp', 'More decimals', ArrowRightToLine, call(a => a.decimals(1))), item('dm', 'Fewer decimals', ArrowLeftToLine, call(a => a.decimals(-1))), item('sci', 'Scientific', Sigma, call(a => a.number('sci')))]] },
      { label: 'Cells', items: [[item('ir', 'Insert row', Plus, call(a => a.insertAt('row-above'))), item('ic', 'Insert column', Plus, call(a => a.insertAt('col-left')))], [item('dr', 'Delete row', Minus, call(a => a.removeSel('r'))), item('dc', 'Delete column', Minus, call(a => a.removeSel('c')))]] },
      { label: 'Editing', items: [item('sum', 'AutoSum', Sigma, call(a => a.autoSum()), { big: true, title: 'Sum the numbers above or to the left' }), [item('fill', 'Fill down', ArrowDownToLine, call(a => a.fillDown()), { title: 'Fill down (⌘D)' }), item('filr', 'Fill right', ArrowRightToLine, call(a => a.fillRight())), item('ser', 'Fill series', ListOrdered, call(a => a.fillSeries()), { title: 'Continue 1, 2, 3… or Item 1, Item 2…' })], [item('clear', 'Clear', Eraser, call(a => a.clearCells())), item('find', 'Find', Search, call(a => a.openFind(false)), { title: 'Find (⌘F)' }), item('repl', 'Replace', Replace, call(a => a.openFind(true)), { title: 'Find and replace (⌘H)' })]] },
    ] },
    { id: 'insert', label: 'Insert', groups: [
      { label: 'Rows & columns', items: [item('ra', 'Row above', Plus, call(a => a.insertAt('row-above')), { big: true }), item('rb', 'Row below', Plus, call(a => a.insertAt('row-below')), { big: true }), item('cl', 'Column left', Plus, call(a => a.insertAt('col-left')), { big: true }), item('cr', 'Column right', Plus, call(a => a.insertAt('col-right')), { big: true })] },
      { label: 'Delete', items: [item('dr2', 'Delete rows', Minus, call(a => a.removeSel('r')), { big: true }), item('dc2', 'Delete columns', Minus, call(a => a.removeSel('c')), { big: true })] },
      { label: 'Functions', items: [item('sum2', 'AutoSum', Sigma, call(a => a.autoSum()), { big: true }), ...library('', ['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN', 'IF']).items] },
      { label: 'Date & time', items: [[item('td', 'Today’s date', Calendar, call(a => a.stampCell('date')), { title: 'Insert the date (⌘;)' }), item('tt', 'Current time', Clock, call(a => a.stampCell('time')), { title: 'Insert the time (⇧⌘;)' }), item('tb', 'Date and time', CalendarClock, call(a => a.stampCell('both')))]] },
    ] },
    { id: 'formulas', label: 'Formulas', groups: [
      { label: 'AutoSum', items: [item('sum3', 'AutoSum', Sigma, call(a => a.autoSum()), { big: true })] },
      library('Math', ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'ROUND', 'ABS', 'SQRT', 'POWER', 'MOD']),
      library('Statistical', ['SUMIF', 'COUNTIF', 'AVERAGEIF', 'SUMIFS', 'COUNTIFS', 'MEDIAN']),
      library('Logical', ['IF', 'AND', 'OR', 'NOT', 'IFERROR']),
      library('Lookup', ['VLOOKUP', 'XLOOKUP', 'INDEX', 'MATCH', 'HLOOKUP', 'CHOOSE']),
      library('Text', ['CONCAT', 'LEFT', 'RIGHT', 'MID', 'LEN', 'UPPER', 'LOWER', 'TRIM']),
      library('Date & time', ['TODAY', 'NOW', 'DATE', 'YEAR', 'MONTH', 'DAY']),
      library('Financial', ['PMT', 'FV', 'PV', 'RATE', 'NPV', 'IRR']),
      { label: 'Audit', items: [item('showf', 'Show formulas', Braces, call(a => (a.showFormulas = !a.showFormulas)), { big: true, active: on(a => a.showFormulas) }), item('tov', 'Formulas to values', Binary, call(a => a.toValues()), { big: true })] },
    ].filter(g => g.items.length) },
    { id: 'data', label: 'Data', groups: [
      {label:'Analyse',items:[item('compareTables','Compare',FileSpreadsheet,()=>analyse('csv-join-fixed-width','csv diff')),item('pivotTable','Pivot table',Sigma,()=>analyse('csv-studio','pivot')),item('rules','Check rules',FileSpreadsheet,()=>analyse('csv-analyzer','check rules'))]},
      { label: 'Sort & filter', items: [item('sa', 'Sort A → Z', ArrowDownAZ, call(a => a.sort(true)), { big: true, title: 'Sort by the selected column' }), item('sz', 'Sort Z → A', ArrowDownZA, call(a => a.sort(false)), { big: true }), item('flt', 'Filter', Filter, call(a => a.openFilter()), { big: true, active: on(a => a.filtered), title: 'Show only the rows that match' }), item('fc', 'Clear filter', FilterX, call(a => a.clearFilter()), { big: true, enabled: on(a => a.filtered) })] },
      { label: 'Clean up', items: [item('dd', 'Remove duplicates', CopyX, call(a => a.dedupe()), { big: true }), item('trim', 'Trim spaces', Scissors, call(a => a.recase('trim')), { big: true }), [item('up', 'UPPERCASE', CaseUpper, call(a => a.recase('upper'))), item('low', 'lowercase', CaseLower, call(a => a.recase('lower'))), item('cap', 'Capitalise', CaseSensitive, call(a => a.recase('title')))]] },
      { label: 'Split text', items: [[item('sc', 'At commas', SplitSquareHorizontal, call(a => a.split(','))), item('ss', 'At semicolons', SplitSquareHorizontal, call(a => a.split(';'))), item('sp', 'At spaces', SplitSquareHorizontal, call(a => a.split(' ')))], [item('st', 'At tabs', SplitSquareHorizontal, call(a => a.split('\t'))), item('sd', 'At dashes', SplitSquareHorizontal, call(a => a.split('-'))), item('sl', 'At slashes', SplitSquareHorizontal, call(a => a.split('/')))]] },
      { label: 'Get data', items: [item('open', 'Open file', FolderOpen, () => picker?.click(), { big: true, title: 'Open an Excel, ODS or CSV file' })] },
      { label: 'Export', items: [item('xlsx', 'Excel (.xlsx)', FileSpreadsheet, call(a => a.saveAs('xlsx')), { big: true }), item('csv', 'CSV', FileText, call(a => a.saveAs('csv')), { big: true }), item('ods', 'ODS', FileSpreadsheet, call(a => a.saveAs('ods')), { big: true })] },
      { label: 'Sheet', items: [item('new', 'New sheet', FilePlus2, call(a => a.newSheet()), { big: true })] },
    ] },
    { id: 'view', label: 'View', groups: [
      { label: 'Freeze', items: [item('f1', 'Freeze row 1', PanelTop, call(a => (a.frozenRow = !a.frozenRow)), { big: true, active: on(a => a.frozenRow) }), item('f2', 'Freeze column A', PanelLeft, call(a => (a.frozenCol = !a.frozenCol)), { big: true, active: on(a => a.frozenCol) })] },
      { label: 'Show', items: [item('gl', 'Gridlines', Grid3x3, call(a => (a.gridlines = !a.gridlines)), { big: true, active: on(a => a.gridlines) }), item('sf', 'Formulas', Braces, call(a => (a.showFormulas = !a.showFormulas)), { big: true, active: on(a => a.showFormulas) })] },
      { label: 'Zoom', items: [item('zo', 'Zoom out', ZoomOut, call(a => (a.zoom -= 10)), { big: true }), item('z1', '100%', Search, call(a => (a.zoom = 100)), { big: true }), item('zi', 'Zoom in', ZoomIn, call(a => (a.zoom += 10)), { big: true })] },
      { label: 'Rows & columns', items: [item('hr', 'Hide rows', EyeOff, call(a => a.hide('r')), { big: true }), item('hc', 'Hide columns', EyeOff, call(a => a.hide('c')), { big: true }), item('sh', 'Show all', Eye, call(a => a.showAll()), { big: true, enabled: on(a => a.hidden || a.filtered) }), item('af', 'Fit column width', MoveHorizontal, call(a => a.autofit()), { big: true })] },
      { label: 'Select', items: [item('sela', 'Select all', MousePointer2, call(a => a.selectAll()), { big: true })] },
    ] },
  ]);
  const nav1: [string, string, RItem['icon']][] = [['home', 'Home', Home], ['new', 'New', FilePlus2], ['open', 'Open', FolderOpen], ['info', 'Info', Info]];
  const TEMPLATES = [
    { name: 'Blank spreadsheet', note: 'Start from scratch', rows: [] as string[][] },
    { name: 'Monthly budget', note: 'Income, spending, balance', rows: [['Category', 'Planned', 'Actual', 'Difference'], ['Income', '3000', '3150', '=C2-B2'], ['Rent', '1200', '1200', '=C3-B3'], ['Food', '400', '455', '=C4-B4'], ['Transport', '120', '98', '=C5-B5'], ['Savings', '500', '500', '=C6-B6'], ['Total spent', '=SUM(B3:B6)', '=SUM(C3:C6)', '=C7-B7']] },
    { name: 'Invoice', note: 'Items, tax and total', rows: [['Item', 'Qty', 'Price', 'Amount'], ['Design work', '10', '60', '=B2*C2'], ['Hosting', '1', '25', '=B3*C3'], ['', '', 'Subtotal', '=SUM(D2:D3)'], ['', '', 'Tax 10%', '=D4*0.1'], ['', '', 'Total', '=D4+D5']] },
  ];
  function start(rows: string[][], name: string) { if (!rows.length) api?.newSheet(); else api?.load(rows, name); if (!rows.length && api) api.fileName = 'Sheet'; close(); }
  const close = () => { fileOpen = false; api?.focus(); };
  function chosen(e: Event) { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f && api) { void api.open(f).then(close); } (e.currentTarget as HTMLInputElement).value = ''; }
</script>

<section class="sheet" aria-label="Sheet Editor">
  <input bind:this={picker} type="file" hidden accept=".xlsx,.xls,.ods,.csv,.tsv,.txt" onchange={chosen} />
  {#if !fileOpen}
  <div class="title" role="toolbar" aria-label="Quick access">
    {#if api}
      <div class="ql">
        <button type="button" role="switch" aria-checked={api.autosave} aria-label="AutoSave" class="sw" class:on={api.autosave} onclick={() => api && (api.autosave = !api.autosave)} title="AutoSave: store every change in this browser"><i></i></button>
        <b class="autolab">AutoSave</b>
        <button class="q save" title="Save (⌘S)" aria-label="Save" onclick={() => api?.save()}><RibbonIcon node={Save} size={17} /></button>
        <button class="q" title="Undo (⌘Z)" aria-label="Undo" onclick={() => api?.undo()}><RibbonIcon node={Undo2} size={17} /></button>
        <button class="q" title="Redo (⇧⌘Z)" aria-label="Redo" onclick={() => api?.redo()}><RibbonIcon node={Redo2} size={17} /></button>
        <button class="q" title="Print" aria-label="Print" onclick={() => api?.print()}><RibbonIcon node={Printer} size={17} /></button>
      </div>
      <div class="doc"><input class="name" bind:value={api.fileName} aria-label="Document name" title="Document name" spellcheck="false" /><small role="status">{api.autosave ? (api.savedAt ? `Saved ${api.savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Saved') : api.dirty ? 'Unsaved changes' : 'AutoSave off'}</small></div>
      <button class="cmd" title="Search commands (⌘K)" onclick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }))}><RibbonIcon node={Search} size={14} />Search commands and help</button>
    {/if}
  </div>
  <Ribbon {tabs} bind:active={tab} bind:fileOpen label="Sheet Editor ribbon" collapsible>
    {#snippet right()}<button class="q" title="Download as Excel (.xlsx)" aria-label="Download as Excel" onclick={() => api?.saveAs('xlsx')}><RibbonIcon node={Download} size={17} /></button>{/snippet}
  </Ribbon>
  {/if}
  {#if fileOpen && api}
    <div class="file">
      <nav class="side" aria-label="File">
        <div class="brand"><span class="logo">S</span><b>Sheet Editor</b></div>
        <button class="back" onclick={close}><RibbonIcon node={ChevronLeft} size={15} />Back to sheet</button>
        <div class="lab">Document</div>
        {#each nav1 as [id, name, ic] (id)}<button class="nv" class:on={page === id} onclick={() => (page = id)}><RibbonIcon node={ic} size={17} />{name}</button>{/each}
        <div class="lab">Save &amp; export</div>
        <button class="nv" onclick={() => { api?.save(); close(); }}><RibbonIcon node={Save} size={17} />Save</button>
        <button class="nv" class:on={page === 'saveas'} onclick={() => (page = 'saveas')}><RibbonIcon node={Copy} size={17} />Save as</button>
        <button class="nv" class:on={page === 'export'} onclick={() => (page = 'export')}><RibbonIcon node={Download} size={17} />Export</button>
        <button class="nv" onclick={() => { close(); api?.print(); }}><RibbonIcon node={Printer} size={17} />Print</button>
        <span class="grow"></span>
        <button id="sheet-settings" class="nv" onclick={() => document.dispatchEvent(new Event('cf-sheet-settings'))}><RibbonIcon node={Settings} size={17} />Settings</button>
      </nav>
      <div class="pg">
        {#if page === 'home'}
          <div class="kick">Your workspace</div><h1>Numbers made simple.</h1><p>Start a spreadsheet or pick up where you left off.</p>
          <div class="acts"><button class="primary" onclick={() => start([], 'Sheet')}><RibbonIcon node={Plus} size={16} />New spreadsheet</button><button onclick={() => picker?.click()}><RibbonIcon node={FolderOpen} size={16} />Open a file</button></div>
          <div class="sh"><h2>Start with a template</h2></div>
          <div class="cards">{#each TEMPLATES as t (t.name)}<button class="card" onclick={() => start(t.rows, t.name)}><span class="thumb" class:blank={!t.rows.length}>{#if t.rows.length}<i></i><i></i><i></i>{:else}+{/if}</span><b>{t.name}</b><small>{t.note}</small></button>{/each}</div>
          <div class="sh"><h2>Recent</h2></div>
          <button class="recent" onclick={close}><RibbonIcon node={FileSpreadsheet} size={20} /><span><b>{api.fileName}</b><small>{api.size} cells · stored in this browser{api.savedAt ? ` · saved ${api.savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}</small></span></button>
        {:else if page === 'new'}
          <h1>New</h1><div class="cards">{#each TEMPLATES as t (t.name)}<button class="card" onclick={() => start(t.rows, t.name)}><span class="thumb" class:blank={!t.rows.length}>{#if t.rows.length}<i></i><i></i><i></i>{:else}+{/if}</span><b>{t.name}</b><small>{t.note}</small></button>{/each}</div>
        {:else if page === 'open'}
          <h1>Open</h1><p>Excel (.xlsx, .xls), OpenDocument (.ods) and CSV or TSV files. The first sheet is opened.</p><div class="acts"><button class="primary" onclick={() => picker?.click()}><RibbonIcon node={FolderOpen} size={16} />Choose a file…</button></div>
        {:else if page === 'saveas' || page === 'export'}
          <h1>{page === 'saveas' ? 'Save as' : 'Export'}</h1><p>Downloads a copy. Your sheet is also kept in this browser.</p>
          <div class="acts"><button onclick={() => api?.saveAs('xlsx')}>Excel workbook (.xlsx)</button><button onclick={() => api?.saveAs('csv')}>CSV</button><button onclick={() => api?.saveAs('ods')}>OpenDocument (.ods)</button></div>
        {:else}
          <h1>Info</h1>
          <dl><dt>Name</dt><dd>{api.fileName}</dd><dt>Used range</dt><dd>{api.size} cells</dd><dt>Functions</dt><dd>{api.functions.length}</dd><dt>Autosave</dt><dd>{api.autosave ? 'On' : 'Off'}</dd><dt>Stored</dt><dd>In this browser only</dd></dl>
        {/if}
        {#if api.message}<p class="msg" role="status">{api.message}</p>{/if}
      </div>
    </div>
  {/if}
  <div class="grid" hidden={fileOpen}>
    {#if View}<View full bind:api />{/if}
  </div>
  {#if !api}
    <div class="loading" role="status">
      {#if failed}Sheet Editor could not load. <button onclick={()=>location.reload()}>Retry</button>
      {:else}<span class="cf-spinner" aria-hidden="true"></span>Loading Sheet Editor…{/if}
    </div>
  {/if}
</section>

<svelte:window onkeydown={e => { if (e.key === 'Escape' && fileOpen) close(); }} />

<style>
  .sheet { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; background: var(--bg); }
  .grid { flex: 1; min-height: 0; display: flex; flex-direction: column; } .grid[hidden] { display: none; } .grid :global(.ss) { flex: 1; }
  .loading { position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; background: var(--bg); color: var(--ink-dim); font-size: 13px; }
  .title { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; padding: 6px 16px 0; min-height: 40px; background: var(--bg); flex: none; }
  .ql { display: flex; align-items: center; gap: 4px; } .autolab { font-size: 13px; margin: 0 8px 0 8px; font-weight: 600; }
  .q { display: grid; place-items: center; width: 30px; height: 30px; background: none; border: 0; border-radius: var(--r-s, 4px); color: var(--ink); cursor: pointer; } .q:hover { background: color-mix(in srgb, var(--ink) 8%, transparent); } .q.save { color: var(--accent); }
  .sw { width: 38px; height: 20px; border-radius: 10px; border: 0; background: color-mix(in srgb, var(--ink) 18%, transparent); position: relative; padding: 0; cursor: pointer; } .sw i { position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--bg); transition: left .12s; }
  .sw.on { background: var(--accent); } .sw.on i { left: 21px; }
  .doc { display: flex; align-items: baseline; justify-content: center; gap: 12px; min-width: 0; } .doc small { font-size: 11.5px; color: var(--muted); white-space: nowrap; }
  .doc .name { width: 160px; text-align: right; background: none; border: 1px solid transparent; border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 14px; font-weight: 700; padding: 3px 6px; } .doc .name:hover, .doc .name:focus { border-color: var(--border); outline: none; }
  .cmd { justify-self: end; display: flex; align-items: center; justify-content: flex-start; gap: 8px; width: 250px; height: 32px; box-sizing: border-box; white-space: nowrap; text-align: left; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 5px); color: var(--ink-dim); font: inherit; font-size: 12.5px; padding: 0 10px; cursor: pointer; } .cmd:hover { border-color: var(--accent); }
  .file { flex: 1; min-height: 0; display: flex; background: var(--bg); }
  .side { width: 220px; flex: none; display: flex; flex-direction: column; gap: 2px; padding: 16px 14px; background: var(--surface); border-right: 1px solid var(--border); overflow-y: auto; }
  .brand { display: flex; align-items: center; gap: 10px; padding: 4px 6px 14px; } .logo { display: grid; place-items: center; width: 30px; height: 30px; border-radius: var(--r-s, 5px); background: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .side button, .side .nv { display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; background: none; border: 1px solid transparent; border-radius: var(--r-s, 5px); color: var(--ink-dim); font: inherit; font-size: 13.5px; padding: 9px 12px; cursor: pointer; text-align: left; }
  .side .back { border-color: var(--border); color: var(--ink); margin-bottom: 14px; } .side button:hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 6%, transparent); }
  .side .nv.on { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); font-weight: 600; }
  .side button :global(svg), .side .nv :global(svg) { transition: color .12s; } .side button:hover :global(svg), .side .nv:hover :global(svg) { color: var(--accent); }
  .lab { font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); padding: 12px 12px 6px; } .grow { flex: 1; }
  .pg { flex: 1; min-width: 0; overflow-y: auto; padding: 44px max(32px, 6vw); }
  .kick { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: var(--accent); font-weight: 600; margin-bottom: 14px; }
  h1 { margin: 0 0 8px; font-size: 32px; } h2 { margin: 0; font-size: 17px; } p { color: var(--ink-dim); font-size: 14px; line-height: 1.6; margin: 0 0 22px; max-width: 60ch; }
  .acts { display: flex; flex-wrap: wrap; gap: 10px; } .acts button { display: inline-flex; align-items: center; gap: 8px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-s, 5px); color: var(--ink); font: inherit; font-size: 13.5px; font-weight: 600; padding: 12px 18px; cursor: pointer; } .acts button:hover { border-color: var(--accent); }
  .acts .primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .sh { margin: 34px 0 14px; padding-bottom: 12px; border-bottom: 1px solid var(--border); }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; max-width: 980px; }
  .card { display: flex; flex-direction: column; gap: 6px; text-align: left; padding: 16px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); color: var(--ink); font: inherit; cursor: pointer; } .card:hover { border-color: var(--accent); }
  .card small, .recent small { color: var(--muted); font-size: 12px; } .card b { font-size: 13px; margin-top: 8px; }
  .thumb { display: flex; flex-direction: column; justify-content: center; gap: 5px; width: 42px; height: 52px; padding: 8px 6px; box-sizing: border-box; background: #f4f4f0; border-radius: var(--r-s, 3px); border-top: 4px solid var(--accent); } .thumb i { height: 3px; background: #9aa; border-radius: 2px; } .thumb.blank { align-items: center; border-top: 0; color: var(--accent); font-size: 20px; }
  .recent { display: flex; align-items: center; gap: 14px; width: 100%; max-width: 980px; text-align: left; padding: 14px 16px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); color: var(--ink); font: inherit; cursor: pointer; } .recent:hover { border-color: var(--accent); } .recent span { display: flex; flex-direction: column; gap: 3px; }
  /* Phones: the File menu becomes a scrollable row above the page, and the page uses the full width */
  @media (max-width: 760px) {
    .file { flex-direction: column; }
    .side { width: auto; flex-direction: row; align-items: center; gap: 4px; padding: 8px 10px; border-right: 0; border-bottom: 1px solid var(--border); overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
    .side::-webkit-scrollbar { display: none; }
    .side .brand, .side .lab, .side .grow { display: none; }
    .side button, .side .nv { width: auto; flex: none; white-space: nowrap; min-height: 40px; padding: 0 12px; }
    .side .back { margin-bottom: 0; }
    .pg { padding: 22px 16px 40px; } h1 { font-size: 26px; }
    .cards { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
    dl { grid-template-columns: 1fr; gap: 2px 0; } dd { margin-bottom: 8px; }
  }
  dl { display: grid; grid-template-columns: 130px 1fr; gap: 8px 16px; font-size: 14px; } dt { color: var(--muted); } dd { margin: 0; } .msg { color: var(--accent); margin-top: 16px; }
</style>
