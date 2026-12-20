import { writable } from 'svelte/store';
import { setTab } from '../../stores/shellState';
export const incoming = writable<string[][] | null>(null);
export function openSheet(rows: string[][]) {
  if (rows.some((r) => r.length > 702)) throw Error('Sheet Editor supports up to 702 columns.');
  if (rows.some((r) => r.some((s) => s.startsWith('='))))
    throw Error('Remove formula-prefixed cells before sending to Sheet Editor.');
  if (!confirm('Replace the current Sheet Editor grid with these rows? Save any work first.')) return;
  setTab('sheet', () => incoming.set(rows));
}
