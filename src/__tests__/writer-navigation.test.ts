import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { shellState, navigateHome, setTab } from '../stores/shellState';

let frame: HTMLIFrameElement;
beforeEach(() => {
  const panel = document.createElement('div');
  panel.id = 'panel-word';
  frame = document.createElement('iframe');
  panel.append(frame);
  document.body.append(panel);
  setTab('word');
});
afterEach(() => {
  frame.parentElement!.remove();
  setTab('convert');
});
it('defers both navigation and tab focus until Writer approves the switch', () => {
  let proceed: () => void;
  const focus = vi.fn();
  frame.contentWindow!.addEventListener('cf-before-switch', (e) => {
    e.preventDefault();
    proceed = (e as CustomEvent).detail.proceed;
  });
  setTab('tools', focus);
  expect(get(shellState).activeTab).toBe('word');
  expect(focus).not.toHaveBeenCalled();
  proceed!();
  expect(get(shellState).activeTab).toBe('tools');
  expect(focus).toHaveBeenCalledOnce();
});
it('guards Home but leaves new-tab clicks and reselecting the active workspace alone', () => {
  const prompt = vi.fn((event: Event) => event.preventDefault());
  frame.contentWindow!.addEventListener('cf-before-switch', prompt);
  setTab('word');
  navigateHome(new MouseEvent('click', { metaKey: true }));
  expect(prompt).not.toHaveBeenCalled();
  const click = new MouseEvent('click', { cancelable: true });
  navigateHome(click);
  expect(click.defaultPrevented).toBe(true);
  expect(prompt).toHaveBeenCalledOnce();
  expect(get(shellState).activeTab).toBe('word');
});
it('switches immediately when the document is clean', () => {
  setTab('photo');
  expect(get(shellState).activeTab).toBe('photo');
});
