import { writable, get } from 'svelte/store';

/** Favourite tools, newest first. Stored under the same key the home page uses for its stars, so both stay in step. */
const KEY = 'dataprep:toolkit-pins';
const read = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
};

export const favorites = writable<string[]>(typeof localStorage === 'undefined' ? [] : read());

function save(list: string[]) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage unavailable */ } }

export const isFavorite = (id: string) => get(favorites).includes(id);
export function toggleFavorite(id: string) {
  favorites.update(list => { const next = list.includes(id) ? list.filter(x => x !== id) : [id, ...list]; save(next); return next; });
}
export const removeFavorite = (id: string) => favorites.update(list => { const next = list.filter(x => x !== id); save(next); return next; });

// another tab or the home page changed the list
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === KEY) favorites.set(read()); });
