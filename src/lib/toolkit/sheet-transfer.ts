import { appConfirm } from '../app-dialog';
import { writable } from 'svelte/store';
import { setTab } from '../../stores/shellState';
export const incoming = writable<string[][] | null>(null);
export function openSheet(rows: string[][]) {
  if (rows.some((r) => r.length > 702)) throw Error('Sheet Editor supports up to 702 columns.');
  if (rows.some((r) => r.some((s) => s.startsWith('='))))
    throw Error('Remove formula-prefixed cells before sending to Sheet Editor.');
  void appConfirm('dialog.transfer').then(ok => {
    if (ok) setTab('sheet', () => incoming.set(rows));
  });
}
