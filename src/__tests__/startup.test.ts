import { describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { locale, t, translate } from '../lib/i18n';
import { warmWorkspace } from '../components/workspace-loaders';

describe('startup and deferred resources', () => {
  it('updates both reactive and imperative translations when the requested dictionary arrives', async () => {
    const original = get(locale);
    const key = 'util.searchPlaceholder';
    const values: string[] = [];
    const unsubscribe = t.subscribe(fn => values.push(fn(key)));
    try {
      locale.set('es');
      await vi.waitFor(() => expect(values.at(-1)).toEqual('Filtrar herramientas…'));
      expect(translate(key)).toEqual(values.at(-1));
      locale.set('en-GB');
      expect(translate(key)).not.toEqual('Filtrar herramientas…');
      locale.set('es');
      expect(values.at(-1)).toEqual('Filtrar herramientas…');
    } finally {
      unsubscribe();
      locale.set(original);
    }
  });

  it('cancels speculative loading when the pointer moves away or a tab unmounts', () => {
    vi.useFakeTimers();
    try {
      const button = document.createElement('button');
      button.setAttribute('aria-controls','panel-tools');
      const action = warmWorkspace(button);
      button.dispatchEvent(new Event('pointerenter'));
      expect(vi.getTimerCount()).toBe(1);
      button.dispatchEvent(new Event('pointerleave'));
      expect(vi.getTimerCount()).toBe(0);
      button.dispatchEvent(new Event('focus'));
      action.destroy();
      expect(vi.getTimerCount()).toBe(0);
      button.dispatchEvent(new Event('focus'));
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
