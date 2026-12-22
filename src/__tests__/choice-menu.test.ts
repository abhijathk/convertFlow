import { afterEach, expect, it, vi } from 'vitest';
import { showChoices } from '../lib/choice-menu';

afterEach(() => {
  window.dispatchEvent(new Event('resize'));
  document.body.replaceChildren();
});

it('supports arrow navigation and Escape without changing the preference', () => {
  const trigger = document.createElement('button');
  document.body.append(trigger);
  const change = vi.fn();
  showChoices(trigger,[{value:'a',label:'A'},{value:'b',label:'B',disabled:true},{value:'c',label:'C'}],'a',change);
  const press = (key:string) => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
  press('ArrowDown');
  expect(document.activeElement?.textContent).toBe('C');
  press('Escape');
  expect(document.activeElement).toBe(trigger);
  expect(document.querySelector('.cf-choices')).toBeNull();
  expect(change).not.toHaveBeenCalled();
});

it('commits a tool selection once through its existing bindings', () => {
  const select = document.createElement('select');
  select.append(new Option('A','a'),new Option('B','b'));
  document.body.append(select);
  const change = vi.fn();
  select.onchange = change;
  select.click();
  document.querySelectorAll<HTMLButtonElement>('.cf-choices button')[1].click();
  expect(select.value).toBe('b');
  expect(change).toHaveBeenCalledOnce();
  expect(document.querySelector('.cf-choices')).toBeNull();
});
