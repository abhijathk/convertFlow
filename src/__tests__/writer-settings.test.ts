import { it, expect } from 'vitest';
import { defaults, readPreferences, writePreferences } from '../lib/writer-preferences';
import { settingsPanel } from '../lib/writer-settings';
it('searches all seven categories and applies only confirmed preferences', () => {
  const dialog = document.createElement('dialog'),
    root = document.createElement('div');
  dialog.append(root);
  document.body.append(dialog);
  let saved = { ...defaults };
  settingsPanel(root, saved, (next) => {
    saved = next;
    return true;
  });
  expect(root.querySelectorAll('.option-tabs button')).toHaveLength(7);
  const search = root.querySelector<HTMLInputElement>('input[type=search]')!;
  search.value = 'vertical';
  search.dispatchEvent(new Event('input'));
  expect(root.querySelectorAll('label')).toHaveLength(1);
  root.querySelector<HTMLInputElement>('input[name=vertical]')!.click();
  expect(saved.vertical).toBe(true);
  const [reset, , apply] = root.querySelectorAll<HTMLButtonElement>('.option-actions button');
  apply.click();
  expect(saved.vertical).toBe(false);
  root.querySelector<HTMLButtonElement>('.option-tabs button:nth-of-type(2)')!.click();
  reset.click();
  apply.click();
  expect(saved.vertical).toBe(true);
  dialog.remove();
});
it('persists preferences on this device and safely ignores broken storage', () => {
  const key = 'cf-writer-preferences-v1';
  localStorage.setItem(key, 'invalid');
  expect(readPreferences()).toEqual(defaults);
  expect(writePreferences({ ...defaults, start: false, language: 'en-AU', zoom: '125%' })).toBe(true);
  expect(readPreferences()).toMatchObject({ start: false, language: 'en-AU', zoom: '125%' });
  localStorage.removeItem(key);
});
