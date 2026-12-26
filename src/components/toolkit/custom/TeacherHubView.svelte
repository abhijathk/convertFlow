<script lang="ts">
  import { onMount, setContext } from 'svelte';
  import * as T from '../../../lib/toolkit/teacher-core';
  import * as P from '../../../lib/toolkit/print-core';
  import { HUB, type Hub } from './teacher/ctx';
  import './teacher/teacher.css';
  import Overview from './teacher/Overview.svelte';
  import Roster from './teacher/Roster.svelte';
  import Students from './teacher/Students.svelte';
  import Seating from './teacher/Seating.svelte';
  import ClassTools from './teacher/ClassTools.svelte';
  import Gradebook from './teacher/Gradebook.svelte';
  import Quizzes from './teacher/Quizzes.svelte';
  import Analysis from './teacher/Analysis.svelte';
  import Rubrics from './teacher/Rubrics.svelte';
  import Attendance from './teacher/Attendance.svelte';
  import Planner from './teacher/Planner.svelte';
  import Reports from './teacher/Reports.svelte';
  import Settings from './teacher/Settings.svelte';
  import Help from './teacher/Help.svelte';
  // Teacher Hub: a full classroom app. Classes, roster and profiles, seating and groups, weighted gradebook, attendance,
  // quizzes and test analysis, rubrics, planner and reports. All data stays in this browser (localStorage).
  const KEY = 'cf-teacher-hub-v1';
  const ICON: Record<string, string> = {
    overview: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z', roster: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 8a2.5 2.5 0 110 5M17 14c2.4.3 4 2.3 4 5', students: 'M12 3l9 4-9 4-9-4zM6 10v5c0 1.5 3 3 6 3s6-1.5 6-3v-5', seating: 'M5 10V6a2 2 0 012-2h10a2 2 0 012 2v4M3 12a2 2 0 014 0v3h10v-3a2 2 0 014 0v6H3zM6 18v2M18 18v2', tools: 'M4 7h4l2-3h4l2 3h4v12H4zM12 16a3 3 0 100-6 3 3 0 000 6z',
    grades: 'M4 4h16v16H4zM4 9h16M4 14h16M10 4v16', quizzes: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h4', analysis: 'M5 20V10M11 20V4M17 20v-7M3 20h18', rubrics: 'M4 5h16M4 12h16M4 19h16M7 3v4M12 10v4M17 17v4', attendance: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4', planner: 'M5 4h14a1 1 0 011 1v15H4V5a1 1 0 011-1zM8 9h8M8 13h8M8 17h5', reports: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6', settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-1-3-2 .5-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 2L6 8.5 4 8l-1 3 2 1v1l-2 1 1 3 2-.5L7.5 18 7 20l3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z', help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1-1.5 2M12 17h.01' };
  const NAV: { group: string; items: [string, string][] }[] = [
    { group: '', items: [['overview', 'Dashboard']] },
    { group: 'Class', items: [['roster', 'Roster'], ['students', 'Student profiles'], ['seating', 'Seating chart'], ['tools', 'Groups, picker & timer']] },
    { group: 'Assess', items: [['grades', 'Gradebook'], ['quizzes', 'Quizzes'], ['analysis', 'Test analysis'], ['rubrics', 'Rubrics']] },
    { group: 'Track', items: [['attendance', 'Attendance'], ['planner', 'Planner & tasks']] },
    { group: 'Share', items: [['reports', 'Progress reports']] },
    { group: 'App', items: [['settings', 'Settings'], ['help', 'Help']] },
  ];
  const TITLE: Record<string, string> = Object.fromEntries(NAV.flatMap((g) => g.items));
  let tab = $state('overview'), store = $state<T.Store>(T.newStore()), ready = $state(false), msg = $state(''), msgKind = $state<'ok' | 'err'>('ok'), mt: ReturnType<typeof setTimeout> | undefined;
  let intent = $state(''), profile = $state(''), saveState = $state<'saved' | 'saving'>('saved'), menu = $state(''), pal = $state(false), palQ = $state(''), palI = $state(0), navOpen = $state(false), adding = $state(false), newName = $state(''), confirmDel = $state(false);
  const c = $derived(store.classes.find((x) => x.id === store.active) ?? store.classes[0]);
  const sorted = $derived(T.sortByName(c.students));
  const grades = $derived(new Map(c.students.map((s) => [s.id, T.studentGrade(c, s.id)])));
  const backupAge = $derived(T.daysSince(store.lastBackup));
  function say(t: string, kind: 'ok' | 'err' = 'ok') { msg = t; msgKind = kind; clearTimeout(mt); mt = setTimeout(() => (msg = ''), kind === 'err' ? 9000 : 3500); }
  function guard<R>(fn: () => R): R | undefined { try { return fn(); } catch (e) { say((e as Error).message, 'err'); } }
  function dl(b: Blob, n: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  async function pdf(pages: P.Page[], name: string) { try { const { pagesToPdf } = await import('../../../lib/toolkit/print-pdf'); dl(new Blob([(await pagesToPdf(pages, name)) as BlobPart], { type: 'application/pdf' }), `${name}.pdf`); say(`${name}.pdf saved (${pages.length} page${pages.length > 1 ? 's' : ''}).`); } catch (e) { say((e as Error).message, 'err'); } }
  const hub: Hub = {
    get store() { return store; }, get c() { return c; }, get sorted() { return sorted; }, get grades() { return grades; },
    get intent() { return intent; }, set intent(v) { intent = v; }, get profile() { return profile; }, set profile(v) { profile = v; },
    say, guard, go, pdf, dl, csvDl: (text, name) => dl(new Blob([text], { type: 'text/csv' }), name),
    pctTxt: (v, d = 1) => (v === null || v === undefined ? '–' : `${v.toFixed(d)}%`), colour: (p) => (p === null ? '' : p >= 90 ? 'g4' : p >= 75 ? 'g3' : p >= 60 ? 'g2' : 'g1'),
  };
  setContext(HUB, hub);
  function go(t: string) { tab = t; navOpen = false; menu = ''; pal = false; }
  onMount(() => { try { store = T.loadStore(localStorage.getItem(KEY)); } catch { /* private mode: start fresh */ } ready = true; });
  let saveT: ReturnType<typeof setTimeout> | undefined;
  $effect(() => { if (!ready) return; const j = JSON.stringify(store); saveState = 'saving'; clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, j); saveState = 'saved'; } catch { say('Could not save in this browser (storage full or blocked). Download a backup.', 'err'); } }, 400); });

  // ── Classes and backup ──
  function addClass() { const k = T.newClass(newName); store.classes.push(k); store.active = k.id; newName = ''; adding = false; go('roster'); say(`Class “${k.name}” created. Add your students.`); }
  function delClass() { if (!confirmDel) { confirmDel = true; menu = ''; say('Choose Delete class again to confirm. This cannot be undone.', 'err'); setTimeout(() => (confirmDel = false), 6000); return; } if (store.classes.length === 1) { store.classes[0] = T.newClass('My class'); store.active = store.classes[0].id; } else { store.classes = store.classes.filter((x) => x.id !== store.active); store.active = store.classes[0].id; } confirmDel = false; menu = ''; say('Class deleted.'); }
  function backup() { store.lastBackup = T.todayISO(); dl(new Blob([JSON.stringify(store, null, 1)], { type: 'application/json' }), `teacher-hub-backup-${T.todayISO()}.json`); say('Backup downloaded. Keep it somewhere safe.'); }
  async function restore(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; try { const raw = await f.text(), parsed = JSON.parse(raw); if (!parsed?.classes) throw 0; store = T.loadStore(raw); say(`Restored ${store.classes.length} class${store.classes.length > 1 ? 'es' : ''}.`); } catch { say('That file is not a Teacher Hub backup.', 'err'); } (e.target as HTMLInputElement).value = ''; }
  $effect(() => { if (intent === 'backup') { intent = ''; backup(); } });

  // ── Menus and command palette ──
  type Cmd = { label: string; run: () => void; hint?: string };
  const cmd = $derived<Record<string, Cmd[]>>({
    File: [{ label: 'New class…', run: () => { adding = true; menu = ''; } }, { label: 'Rename class', run: () => go('settings') }, { label: confirmDel ? 'Click again to delete this class' : 'Delete class', run: delClass }, { label: 'Back up everything', run: () => { backup(); menu = ''; } }, { label: 'Export gradebook (CSV)', run: () => { hub.csvDl(T.gradebookCsv(c), `${c.name}-gradebook.csv`); menu = ''; } }, { label: 'Export roster (CSV)', run: () => { hub.csvDl(T.rosterCsv(c), `${c.name}-roster.csv`); menu = ''; } }],
    Class: [{ label: 'Add students', run: () => { intent = 'add-students'; go('roster'); } }, { label: 'Add an assignment', run: () => { intent = 'add-assignment'; go('grades'); } }, { label: 'Take attendance', run: () => go('attendance') }, { label: 'New quiz', run: () => { intent = 'new-quiz'; go('quizzes'); } }, { label: 'New rubric', run: () => { intent = 'new-rubric'; go('rubrics'); } }, { label: 'Seating chart', run: () => go('seating') }],
    Tools: [{ label: 'Pick a random student', run: () => { intent = 'pick-student'; go('tools'); } }, { label: 'Class timer', run: () => go('tools') }, { label: 'Make groups', run: () => go('tools') }, { label: 'Print progress reports', run: () => go('reports') }],
    Help: [{ label: 'Getting started', run: () => go('help') }, { label: 'Command palette (Alt K)', run: () => { menu = ''; openPalette(); } }],
  });
  const allCmds = $derived<Cmd[]>([...NAV.flatMap((g) => g.items.map(([id, label]) => ({ label: `Go to ${label}`, run: () => go(id) }))), ...Object.entries(cmd).flatMap(([g, list]) => list.map((x) => ({ ...x, label: `${g}: ${x.label}` }))), ...c.students.slice(0, 200).map((s) => ({ label: `Student: ${s.name}`, run: () => { profile = s.id; go('students'); } }))]);
  const hits = $derived(allCmds.filter((x) => palQ.trim().split(/\s+/).every((w) => x.label.toLowerCase().includes(w.toLowerCase()))).slice(0, 12));
  function openPalette() { pal = true; palQ = ''; palI = 0; setTimeout(() => document.getElementById('th-pal')?.focus(), 20); }
  function onKey(e: KeyboardEvent) {
    if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyK') { e.preventDefault(); pal ? (pal = false) : openPalette(); return; } // Ctrl/⌘ K belongs to the app-wide palette
    if (e.key === 'Escape') { pal = false; menu = ''; adding = false; }
  }
  function palKey(e: KeyboardEvent) { if (e.key === 'ArrowDown') { e.preventDefault(); palI = Math.min(hits.length - 1, palI + 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); palI = Math.max(0, palI - 1); } else if (e.key === 'Enter') { e.preventDefault(); const h = hits[palI]; if (h) { pal = false; h.run(); } } }
</script>

<svelte:window onkeydown={onKey} onclick={(e) => { const t = e.target; if (menu && !(t instanceof Element && t.closest('.menubar'))) menu = ''; }} />
<div class="hub app" class:collapsed={store.settings.sidebarCollapsed}>
  <header class="topbar">
    <button class="hamb" aria-label="Menu" onclick={() => (navOpen = !navOpen)}>☰</button>
    <nav class="menubar" aria-label="Menus">{#each Object.entries(cmd) as [name, list]}<div class="mwrap"><button class="mbtn" class:open={menu === name} aria-haspopup="true" aria-expanded={menu === name} onclick={() => (menu = menu === name ? '' : name)}>{name}</button>{#if menu === name}<div class="drop" role="menu">{#each list as it}<button role="menuitem" onclick={it.run}>{it.label}</button>{/each}{#if name === 'File'}<label class="file ditem">Restore from backup…<input type="file" accept=".json,application/json" onchange={restore} /></label>{/if}</div>{/if}</div>{/each}</nav>
    <div class="classbox">
      {#if adding}<input placeholder="Class name, e.g. Year 8 Maths" bind:value={newName} onkeydown={(e) => e.key === 'Enter' && addClass()} aria-label="New class name" /><button class="primary" onclick={addClass}>Create</button><button onclick={() => (adding = false)}>Cancel</button>
      {:else}<select bind:value={store.active} aria-label="Class">{#each store.classes as k (k.id)}<option value={k.id}>{k.name}</option>{/each}</select><button onclick={() => (adding = true)} title="New class">+ Class</button>{/if}
    </div>
    <button class="search" onclick={openPalette} aria-label="Search and commands">Search or run a command <kbd>Alt K</kbd></button>
  </header>
  <div class="body">
    <aside class="sidebar" class:open={navOpen} aria-label="Sections">
      {#each NAV as g}{#if g.group}<div class="glabel">{g.group}</div>{/if}{#each g.items as [id, label]}<button class="nav" class:on={tab === id} onclick={() => go(id)} title={label}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICON[id === 'tools' ? 'tools' : id]} /></svg><span>{label}</span></button>{/each}{/each}
      <button class="nav fold" onclick={() => (store.settings.sidebarCollapsed = !store.settings.sidebarCollapsed)} title="Collapse the sidebar"><span>{store.settings.sidebarCollapsed ? '»' : '« Collapse'}</span></button>
    </aside>
    <main class="content">
      <h2 class="pagetitle">{TITLE[tab]}<span>{c.name}</span></h2>
      {#if msg}<div class="toast" class:bad={msgKind === 'err'} role={msgKind === 'err' ? 'alert' : 'status'}>{msg}</div>{/if}
      {#if tab === 'overview'}<Overview />{:else if tab === 'roster'}<Roster />{:else if tab === 'students'}<Students />{:else if tab === 'seating'}<Seating />{:else if tab === 'tools'}<ClassTools />{:else if tab === 'grades'}<Gradebook />{:else if tab === 'quizzes'}<Quizzes />{:else if tab === 'analysis'}<Analysis />{:else if tab === 'rubrics'}<Rubrics />{:else if tab === 'attendance'}<Attendance />{:else if tab === 'planner'}<Planner />{:else if tab === 'reports'}<Reports />{:else if tab === 'settings'}<Settings />{:else}<Help />{/if}
    </main>
  </div>
  <footer class="status"><span>{c.name} · {c.students.length} student{c.students.length === 1 ? '' : 's'} · {c.assignments.length} assignment{c.assignments.length === 1 ? '' : 's'}</span><span class="sp"></span>{#if c.students.length && (backupAge === null || backupAge > 30)}<button class="link warnt" onclick={backup}>{backupAge === null ? 'Not backed up yet: back up now' : `Last backup ${backupAge} days ago: back up now`}</button>{/if}<span>{saveState === 'saving' ? 'Saving…' : 'Saved on this device'}</span></footer>
  {#if pal}<div class="thscrim" role="presentation" onclick={() => (pal = false)}><div class="thpal" role="dialog" aria-label="Command palette" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={palKey}><input id="th-pal" placeholder="Type a section, a command or a student’s name…" bind:value={palQ} oninput={() => (palI = 0)} aria-label="Command" />{#each hits as h, i}<button class:on={i === palI} onclick={() => { pal = false; h.run(); }}>{h.label}</button>{/each}{#if !hits.length}<p class="hint">Nothing matches.</p>{/if}</div></div>{/if}
</div>

<style>
  .app { display: flex; flex-direction: column; gap: 0; border: 1px solid var(--border); border-radius: var(--r-m, 8px); overflow: hidden; background: var(--bg); min-height: 70vh; }
  .topbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 6px 10px; background: var(--surface); border-bottom: 1px solid var(--border); }
  .menubar { display: flex; gap: 2px; } .mwrap { position: relative; } .mbtn { border-color: transparent !important; padding: 5px 10px !important; } .mbtn.open, .mbtn:hover { background: color-mix(in srgb, var(--accent) 12%, transparent) !important; }
  .drop { position: absolute; top: 100%; left: 0; z-index: 30; min-width: 230px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 6px); padding: 4px; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(0, 0, 0, .3); } .drop button, .ditem { border: 0 !important; text-align: left; padding: 7px 10px !important; border-radius: var(--r-s, 4px) !important; width: 100%; } .drop button:hover, .ditem:hover { background: color-mix(in srgb, var(--accent) 14%, transparent) !important; }
  .classbox { display: flex; gap: 6px; align-items: center; margin-left: auto; } .search { display: inline-flex; gap: 8px; align-items: center; color: var(--muted); } kbd { border: 1px solid var(--border); border-radius: var(--r-s, 3px); padding: 0 5px; font-size: 11px; background: var(--bg); } .hamb { display: none; }
  .body { display: grid; grid-template-columns: 220px 1fr; min-height: 60vh; } .collapsed .body { grid-template-columns: 52px 1fr; } .collapsed .nav span, .collapsed .glabel { display: none; }
  .sidebar { border-right: 1px solid var(--border); background: var(--surface); padding: 8px; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; } .glabel { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); padding: 10px 8px 3px; }
  .nav { display: flex; align-items: center; gap: 10px; text-align: left; border-color: transparent !important; padding: 7px 8px !important; width: 100%; } .nav.on { background: color-mix(in srgb, var(--accent) 14%, transparent) !important; color: var(--accent) !important; font-weight: 600; } .nav svg { flex: none; } .fold { margin-top: auto; color: var(--muted) !important; }
  .content { padding: 14px 18px; min-width: 0; display: flex; flex-direction: column; gap: 12px; overflow: auto; } .pagetitle { margin: 0; font-size: 18px; display: flex; align-items: baseline; gap: 10px; } .pagetitle span { font-size: 12px; font-weight: 400; color: var(--muted); }
  .status { display: flex; gap: 14px; align-items: center; padding: 5px 12px; border-top: 1px solid var(--border); background: var(--surface); font-size: 11px; color: var(--muted); } .status .sp { flex: 1; } .link { border: 0 !important; background: none; padding: 0 !important; text-decoration: underline; font-size: 11px !important; }
  .thscrim { position: fixed; inset: 0; background: rgba(0, 0, 0, .45); z-index: 60; display: flex; justify-content: center; align-items: flex-start; padding-top: 12vh; } .thpal { width: min(560px, 92vw); background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-m, 8px); padding: 8px; display: flex; flex-direction: column; gap: 2px; box-shadow: 0 16px 48px rgba(0, 0, 0, .5); } .thpal input { font-size: 15px; padding: 10px; margin-bottom: 4px; } .thpal button { border: 0 !important; text-align: left; padding: 8px 10px !important; } .thpal button.on, .thpal button:hover { background: color-mix(in srgb, var(--accent) 16%, transparent) !important; }
  @media (max-width: 820px) { .body { grid-template-columns: 1fr; } .sidebar { display: none; } .sidebar.open { display: flex; } .hamb { display: inline-block; } .menubar { display: none; } .search { margin-left: auto; } .classbox { margin-left: 0; } }
</style>
