import { writable } from 'svelte/store';

const KEY = 'dataprep:toolkit-selected';
function initial(): string | null {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null; } catch { return null; }
}

/** id of the open consumer tool, or null for the index. */
export const selectedToolkitId = writable<string | null>(initial());
selectedToolkitId.subscribe(v => {
  try { if (typeof localStorage !== 'undefined') v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* ignore */ }
});
