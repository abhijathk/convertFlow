import { writable } from 'svelte/store';
import { setTab } from './shellState';

const KEY = 'dataprep:toolkit-selected';
function initial(): string | null {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null; } catch { return null; }
}

/** Which sidebar section the menu is showing ('all' or a category). */
const SEC_KEY = 'dataprep:toolkit-section';
export const selectedSection = writable<string>((() => { try { return (typeof localStorage !== 'undefined' && localStorage.getItem(SEC_KEY)) || 'all'; } catch { return 'all'; } })());
selectedSection.subscribe(v => { try { if (typeof localStorage !== 'undefined') localStorage.setItem(SEC_KEY, v); } catch { /* ignore */ } });

/** id of the open consumer tool, or null for the index. */
export const selectedToolkitId = writable<string | null>(initial());
selectedToolkitId.subscribe(v => {
  try { if (typeof localStorage !== 'undefined') v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* ignore */ }
});

/** Jump to a tool from anywhere in the app (e.g. "analyze this in Token Estimator"). */
export function openTool(id: string) {
  selectedToolkitId.set(id);
  setTab('tools');
}
