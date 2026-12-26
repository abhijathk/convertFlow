<script lang="ts">
  import { onDestroy } from 'svelte';
  // SQL playground on DuckDB-WASM: query CSV, TSV, JSON, Parquet, Excel and SQLite files in the browser.
  // The engine (~35 MB, once) loads from the jsDelivr CDN on first use; files never leave the device.
  const DUCK = 'https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.33.1-dev57.0/+esm';
  type Conn = { query(sql: string): Promise<{ schema: { fields: { name: string; type: { toString(): string } }[] }; numRows: number; toArray(): { toJSON(): Record<string, unknown> }[] }>; close(): Promise<void> };
  type Db = { registerFileBuffer(n: string, b: Uint8Array): Promise<void>; copyFileToBuffer(n: string): Promise<Uint8Array>; dropFile(n: string): Promise<void>; connect(): Promise<Conn>; terminate(): Promise<void> };
  let db: Db | null = null, conn: Conn | null = null;
  let status = $state(''), loading = $state(false), sql = $state(''), running = $state(false), err = $state(''), drag = $state(false);
  let tables = $state<{ name: string; cols: [string, string][]; rows: number; src: string }[]>([]);
  let result = $state<{ cols: string[]; rows: unknown[][]; total: number; ms: number } | null>(null), history = $state<string[]>([]);
  const LIMIT = 1000;

  async function engine(): Promise<Conn> {
    if (conn) return conn;
    loading = true; status = 'Loading DuckDB (about 35 MB the first time, then cached)…';
    try {
      const duckdb = await import(/* @vite-ignore */ DUCK);
      const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
      const url = URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' }));
      const d = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(url)); await d.instantiate(bundle.mainModule, bundle.pthreadWorker); URL.revokeObjectURL(url);
      db = d as Db; conn = await db.connect(); status = ''; return conn;
    } catch (e) { status = ''; throw new Error(`Could not start DuckDB: ${(e as Error).message}`); } finally { loading = false; }
  }
  type SqlJs = { Database: new (b: Uint8Array) => { exec(q: string): { columns: string[]; values: unknown[][] }[]; close(): void } };
  let sqljs: Promise<SqlJs> | null = null;
  const SQLJS = 'https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/';
  function sqlJs(): Promise<SqlJs> {
    return (sqljs ??= new Promise<SqlJs>((res, rej) => { const w = window as unknown as { initSqlJs?: (o: object) => Promise<SqlJs> }; const go = () => w.initSqlJs!({ locateFile: (f: string) => SQLJS + f }).then(res, rej); if (w.initSqlJs) return go(); const sc = document.createElement('script'); sc.src = `${SQLJS}sql-wasm.js`; sc.onload = go; sc.onerror = () => { sqljs = null; rej(new Error('Could not load the SQLite reader.')); }; document.head.appendChild(sc); }));
  }
  const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const tableName = (file: string) => { let n = file.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^(\d)/, 't_$1').toLowerCase() || 'data'; const base = n; let i = 2; while (tables.some(t => t.name === n)) n = `${base}_${i++}`; return n; };
  async function addFiles(list: FileList | File[]) {
    err = ''; const c = await engine().catch(e => { err = e.message; return null; }); if (!c) return;
    for (const f of [...list]) {
      try {
        const ext = (f.name.match(/\.([^.]+)$/)?.[1] ?? '').toLowerCase(), buf = new Uint8Array(await f.arrayBuffer()), fname = `${crypto.randomUUID()}_${f.name.replace(/[^\w.-]/g, '_')}`;
        if (['xlsx', 'xls', 'ods'].includes(ext)) {
          const X = await import('xlsx'), wb = X.read(buf, { type: 'array' });
          for (const sh of wb.SheetNames) { const csv = X.utils.sheet_to_csv(wb.Sheets[sh]); if (!csv.trim()) continue; const n = `${fname}_${sh}.csv`.replace(/[^\w.-]/g, '_'); await db!.registerFileBuffer(n, new TextEncoder().encode(csv)); await addView(tableName(`${f.name.replace(/\.[^.]+$/, '')}_${sh}`), `read_csv_auto('${n}', header = true)`, `${f.name} › ${sh}`); }
          continue;
        }
        if (['db', 'sqlite', 'sqlite3'].includes(ext)) {
          // DuckDB's SQLite extension can't read in-memory files in the browser, so read each table with sql.js
          status = 'Reading the SQLite database…'; const S = await sqlJs(), sdb = new S.Database(buf);
          try {
            const names = (sdb.exec("SELECT name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name")[0]?.values ?? []).map(r => String(r[0]));
            if (!names.length) throw new Error('This SQLite database has no tables.');
            const stem = f.name.replace(/\.[^.]+$/, '');
            for (const t of names) {
              const r = sdb.exec(`SELECT * FROM "${t.replace(/"/g, '""')}"`)[0], cols = r?.columns ?? (sdb.exec(`PRAGMA table_info("${t.replace(/"/g, '""')}")`)[0]?.values ?? []).map(v => String(v[1]));
              const rows = (r?.values ?? []).map(v => JSON.stringify(Object.fromEntries(cols.map((c, i) => [c, v[i] instanceof Uint8Array ? `0x${[...(v[i] as Uint8Array)].map(x => x.toString(16).padStart(2, '0')).join('')}` : v[i]]))));
              const jf = `${fname}_${t}.jsonl`.replace(/[^\w.-]/g, '_'); await db!.registerFileBuffer(jf, new TextEncoder().encode(rows.join('\n')));
              await addView(tableName(`${stem}_${t}`), rows.length ? `read_json_auto('${jf}', format = 'newline_delimited')` : `(SELECT ${cols.map(c => `NULL::VARCHAR AS ${ident(c)}`).join(', ') || 'NULL AS empty'} LIMIT 0)`, `${f.name} › ${t}`);
            }
          } finally { sdb.close(); status = ''; }
          continue;
        }
        await db!.registerFileBuffer(fname, buf);
        const reader = ext === 'parquet' ? `read_parquet('${fname}')` : ['json', 'jsonl', 'ndjson', 'geojson'].includes(ext) ? `read_json_auto('${fname}')` : ext === 'tsv' || ext === 'tab' ? `read_csv_auto('${fname}', delim = '\t', header = true)` : `read_csv_auto('${fname}', header = true)`;
        await addView(tableName(f.name), reader, f.name);
      } catch (e) { status = ''; err = `${err ? `${err}\n` : ''}${f.name}: ${(e as Error).message}`; }
    }
    if (!sql.trim() && tables.length) sql = `SELECT *\nFROM ${tables[0].name}\nLIMIT 100;`;
  }
  async function addView(name: string, from: string, src: string) {
    const c = conn!; await c.query(`CREATE OR REPLACE TABLE ${ident(name)} AS SELECT * FROM ${from}`);
    const cols = (await c.query(`DESCRIBE ${ident(name)}`)).toArray().map(r => { const j = r.toJSON(); return [String(j.column_name), String(j.column_type)] as [string, string]; });
    const rows = Number((await c.query(`SELECT count(*) AS n FROM ${ident(name)}`)).toArray()[0].toJSON().n);
    tables = [...tables.filter(t => t.name !== name), { name, cols, rows, src }];
  }
  const show = (v: unknown): string => v === null || v === undefined ? 'NULL' : typeof v === 'bigint' ? v.toString() : v instanceof Date ? v.toISOString().replace('T', ' ').replace(/\.000Z$/, '') : typeof v === 'object' ? JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)) : String(v);
  async function run() {
    if (!sql.trim() || running) return; err = ''; running = true; const t0 = performance.now();
    try {
      const c = await engine(), r = await c.query(sql), cols = r.schema.fields.map(f => f.name), all = r.toArray();
      result = { cols, rows: all.slice(0, LIMIT).map(row => { const j = row.toJSON(); return cols.map(k => j[k]); }), total: r.numRows, ms: performance.now() - t0 };
      history = [sql.trim(), ...history.filter(h => h !== sql.trim())].slice(0, 15);
      if (/^\s*(create|drop|alter|insert|update|delete)\b/i.test(sql)) await refreshSchema();
    } catch (e) { err = (e as Error).message.replace(/^Error:\s*/, ''); result = null; } finally { running = false; }
  }
  async function refreshSchema() { const c = conn!; const ts = (await c.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'main'`)).toArray().map(r => String(r.toJSON().table_name)); const keep = tables.filter(t => ts.includes(t.name)); for (const t of ts.filter(n => !keep.some(k => k.name === n))) await addView(t, ident(t), 'created in SQL'); tables = [...tables.filter(t => ts.includes(t.name))]; }
  function key(e: KeyboardEvent) { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void run(); } if (e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget as HTMLTextAreaElement, s = t.selectionStart; sql = sql.slice(0, s) + '  ' + sql.slice(t.selectionEnd); queueMicrotask(() => t.setSelectionRange(s + 2, s + 2)); } }
  async function exportAs(fmt: 'csv' | 'json' | 'parquet') {
    if (!result) return; err = '';
    try {
      const out = `export_${Date.now()}.${fmt}`, q = sql.trim().replace(/;\s*$/, '');
      await conn!.query(`COPY (${q}) TO '${out}' (FORMAT ${fmt === 'csv' ? "CSV, HEADER" : fmt === 'json' ? 'JSON, ARRAY true' : 'PARQUET'})`);
      const buf = await db!.copyFileToBuffer(out); await db!.dropFile(out);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf as BlobPart], { type: fmt === 'csv' ? 'text/csv' : fmt === 'json' ? 'application/json' : 'application/octet-stream' })); a.download = `query-result.${fmt}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { err = `Export failed: ${(e as Error).message}`; }
  }
  async function sample() {
    const csv = 'order_id,date,customer,country,product,qty,price\n1,2026-01-04,Ava,UK,Notebook,3,4.50\n2,2026-01-05,Ben,US,Pen,10,1.20\n3,2026-01-05,Chloe,DE,Notebook,1,4.50\n4,2026-01-07,Ava,UK,Backpack,1,39.00\n5,2026-01-09,Daniel,US,Pen,25,1.10\n6,2026-01-10,Ella,FR,Lamp,2,24.90\n7,2026-01-12,Ben,US,Backpack,1,39.00\n8,2026-01-15,Finn,DE,Notebook,6,4.20\n9,2026-01-18,Grace,UK,Lamp,1,24.90\n10,2026-01-21,Chloe,DE,Pen,5,1.20';
    await addFiles([new File([csv], 'orders.csv', { type: 'text/csv' })]);
    sql = 'SELECT country,\n       count(*)              AS orders,\n       sum(qty * price)      AS revenue,\n       round(avg(qty), 1)    AS avg_qty\nFROM orders\nGROUP BY country\nORDER BY revenue DESC;';
    await run();
  }
  onDestroy(() => { void conn?.close(); void db?.terminate(); });
</script>

<div class="sqlv">
  <div class="top">
    <label class="drop" class:on={drag} ondragover={e => { e.preventDefault(); drag = true; }} ondragleave={() => (drag = false)} ondrop={e => { e.preventDefault(); drag = false; if (e.dataTransfer?.files.length) void addFiles(e.dataTransfer.files); }}>
      <input type="file" multiple hidden accept=".csv,.tsv,.tab,.txt,.json,.jsonl,.ndjson,.geojson,.parquet,.xlsx,.xls,.ods,.db,.sqlite,.sqlite3" onchange={e => { const f = (e.currentTarget as HTMLInputElement).files; if (f?.length) void addFiles(f); }} />
      <b>Add data files</b><span>CSV, TSV, JSON, JSONL, Parquet, Excel or SQLite · each becomes a table</span>
    </label>
    {#if !tables.length}<button class="link" onclick={sample}>or try a sample orders table</button>{/if}
  </div>
  {#if status}<p class="info">{status}</p>{/if}
  <div class="main">
    {#if tables.length}<aside class="schema">{#each tables as t (t.name)}<details open><summary title={t.src}><button class="tname" onclick={() => (sql = `SELECT *\nFROM ${t.name}\nLIMIT 100;`)}>{t.name}</button> <small>{t.rows.toLocaleString()} rows</small></summary><ul>{#each t.cols as [c, ty] (c)}<li><button onclick={() => (sql += (sql && !/\s$/.test(sql) ? ' ' : '') + (/^[a-z_][a-z0-9_]*$/.test(c) ? c : `"${c}"`))}>{c}</button><i>{ty.toLowerCase()}</i></li>{/each}</ul></details>{/each}</aside>{/if}
    <div class="ed">
      <textarea bind:value={sql} onkeydown={key} spellcheck="false" rows="8" placeholder="SELECT * FROM my_table LIMIT 10;   (⌘/Ctrl + Enter to run)" aria-label="SQL"></textarea>
      <div class="row"><button class="primary" onclick={run} disabled={running || loading || !sql.trim()}>{running ? 'Running…' : 'Run ⌘↵'}</button>
        {#if result}<button onclick={() => exportAs('csv')}>Export CSV</button><button onclick={() => exportAs('json')}>JSON</button><button onclick={() => exportAs('parquet')}>Parquet</button>{/if}
        {#if history.length}<select onchange={e => { sql = (e.currentTarget as HTMLSelectElement).value; (e.currentTarget as HTMLSelectElement).selectedIndex = 0; }}><option>History…</option>{#each history as h (h)}<option value={h}>{h.replace(/\s+/g, ' ').slice(0, 70)}</option>{/each}</select>{/if}</div>
      {#if err}<pre class="err">{err}</pre>{/if}
      {#if result}<p class="meta">{result.total.toLocaleString()} row{result.total === 1 ? '' : 's'} · {result.ms.toFixed(0)} ms{result.total > LIMIT ? ` · showing the first ${LIMIT.toLocaleString()} (export to get all)` : ''}</p>
        <div class="grid"><table><thead><tr>{#each result.cols as c (c)}<th>{c}</th>{/each}</tr></thead><tbody>{#each result.rows as r, i (i)}<tr>{#each r as v, k (k)}<td class:null={v === null || v === undefined} class:num={typeof v === 'number' || typeof v === 'bigint'}>{show(v)}</td>{/each}</tr>{/each}</tbody></table></div>{/if}
    </div>
  </div>
  <p class="hint">Full DuckDB SQL: joins across files, window functions, PIVOT, regexp, date maths, <code>summarize my_table</code> and more. The engine downloads once from jsDelivr; your files are read only in this tab.</p>
</div>

<style>
  .sqlv { display: flex; flex-direction: column; gap: 12px; }
  .drop { display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 22px 16px; border: 1px dashed var(--border); border-radius: var(--r-m, 6px); background: var(--surface); cursor: pointer; color: var(--ink); text-align: center; } .drop.on { border-color: var(--accent); } .drop span { font-size: 12px; color: var(--muted); }
  .top { display: flex; flex-direction: column; gap: 6px; } .link { align-self: center; background: none; border: 0; color: var(--accent); cursor: pointer; font: inherit; font-size: 13px; }
  .main { display: flex; gap: 12px; align-items: flex-start; } .ed { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .schema { width: 220px; flex: none; max-height: 70vh; overflow: auto; border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 6px 8px; font-size: 12px; }
  .schema summary { cursor: pointer; color: var(--ink); padding: 3px 0; } .schema small { color: var(--muted); } .schema ul { list-style: none; margin: 0 0 6px; padding-left: 12px; } .schema li { display: flex; justify-content: space-between; gap: 6px; } .schema i { color: var(--muted); font-style: normal; font-size: 11px; }
  .schema button { background: none; border: 0; padding: 1px 0; color: var(--ink-dim); font: inherit; cursor: pointer; text-align: left; } .schema button:hover { color: var(--accent); } .tname { font-weight: 600; color: var(--ink) !important; }
  textarea { width: 100%; box-sizing: border-box; background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 10px 12px; font: 13px/1.55 var(--mono, ui-monospace, monospace); resize: vertical; tab-size: 2; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  button { background: none; border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 13px; padding: 6px 14px; cursor: pointer; } button:hover:not(:disabled) { border-color: var(--accent); } button:disabled { opacity: .5; cursor: default; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
  select { background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-s, 4px); color: var(--ink); font: inherit; font-size: 12px; padding: 5px 6px; max-width: 260px; }
  .err { color: var(--danger, #e5484d); font-size: 12px; margin: 0; white-space: pre-wrap; border: 1px solid color-mix(in srgb, var(--danger, #e5484d) 40%, transparent); border-radius: var(--r-s, 4px); padding: 8px 10px; }
  .info, .meta { font-size: 12px; color: var(--muted); margin: 0; } .hint { font-size: 12px; color: var(--muted); margin: 0; } .hint code { font-size: 11px; }
  .grid { max-height: 60vh; overflow: auto; border: 1px solid var(--border); border-radius: var(--r-m, 6px); }
  table { border-collapse: collapse; font: 12px/1.4 var(--mono, ui-monospace, monospace); width: max-content; min-width: 100%; }
  th { position: sticky; top: 0; background: var(--surface); text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--border); color: var(--ink); } td { padding: 4px 10px; border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); color: var(--ink-dim); max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  td.num { text-align: right; } td.null { color: var(--muted); font-style: italic; }
  @media (max-width: 720px) { .main { flex-direction: column; } .schema { width: 100%; box-sizing: border-box; } }
</style>
