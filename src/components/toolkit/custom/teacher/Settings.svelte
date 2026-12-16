<script lang="ts">
  import { getContext } from 'svelte';
  import * as T from '../../../../lib/toolkit/teacher-core';
  import * as P from '../../../../lib/toolkit/print-core';
  import { HUB, type Hub } from './ctx';
  const hub = getContext<Hub>(HUB);
  const c = $derived(hub.c), sorted = $derived(hub.sorted), grades = $derived(hub.grades);
  const { say, guard, csvDl, pdf, pctTxt, colour } = hub;
  void P; void guard; void pdf; void csvDl; void colour;
  let confirmWipe = $state(false);
  const size = $derived(Math.round(JSON.stringify(hub.store).length / 1024));
  function wipe() { if (!confirmWipe) { confirmWipe = true; setTimeout(() => (confirmWipe = false), 4000); return; } const k = T.newStore(); hub.store.classes = k.classes; hub.store.active = k.active; hub.store.lastBackup = ''; confirmWipe = false; say('All Teacher Hub data on this device was erased.'); }
</script>
<section class="stack">
  <div class="panel"><h3>You</h3><div class="row"><label>School <input class="wide" bind:value={hub.store.settings.school} placeholder="Printed on reports" /></label><label>Teacher <input class="wide" bind:value={hub.store.settings.teacher} placeholder="Printed on reports" /></label></div></div>
  <div class="panel"><h3>This class</h3><div class="row"><label>Name <input class="wide" bind:value={c.name} /></label></div><p class="hint">Categories, weights and the grade scale are in <button class="small" onclick={() => hub.go('grades')}>Gradebook</button>.</p></div>
  <div class="panel"><h3>Your data</h3><p>Everything is stored in this browser on this computer ({size} KB used). Nothing is sent to a server. Clearing your browser data erases it, so keep a backup.</p><div class="row"><button class="primary" onclick={() => hub.intent = 'backup'}>Back up everything</button><button class="warn" onclick={wipe}>{confirmWipe ? 'Click again to erase everything' : 'Erase all data'}</button></div>{#if hub.store.lastBackup}<p class="hint">Last backup: {hub.store.lastBackup}</p>{/if}</div>
</section>
