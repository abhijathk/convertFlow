// Every Flow app: number boxes open the app's own keypad, which types into the box and closes on Done.
// Run: FLAVOR=units npx vitest run -c vitest.e2e.config.ts e2e/keypad.test.ts
import { describe, it, expect } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/svelte';
import { tick } from 'svelte';
import { polyfill } from './shell-sweep';

const flavor = process.env.FLAVOR || 'units';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

describe(`${flavor}Flow keypad`, () => {
  it('a number box opens the keypad and takes its keys', async () => {
    polyfill();
    const { default: Shell } = await import('../src/components/flavor/MobileShell.svelte');
    const { container } = render(Shell);
    const settle = async () => { for (let i = 0; i < 5; i++) { await tick(); await sleep(40); } };
    const tab = (l: string) => [...container.querySelectorAll<HTMLButtonElement>(`button[aria-label="${l}"]`)].pop()!;
    await settle(); await sleep(1200); await settle();
    await fireEvent.click(tab('Tools')); await settle();
    // look through tools and their screens until one has a typed number box
    const box = () => [...container.querySelectorAll<HTMLInputElement>('.content input.entry, .content input.amount')].find(e => e.inputMode === 'none');
    const rows = () => [...container.querySelectorAll<HTMLButtonElement>('.content .card button.list')];
    const toList = async () => { await fireEvent.click(tab('Home')); await settle(); await fireEvent.click(tab('Tools')); await settle(); if (container.querySelector('.content .bar button[aria-label="Back"]')) { await fireEvent.click(tab('Tools')); await settle(); } };
    search: for (let t = 0; t < 8; t++) {
      for (let m = 0; m < 3; m++) {
        await toList();
        const tool = rows()[t]; if (!tool) break search;
        await fireEvent.click(tool); await settle(); await sleep(300); await settle();
        if (box()) break search;
        const screen = rows()[m]; if (!screen) break;
        await fireEvent.click(screen); await settle(); await sleep(300); await settle();
        if (box()) break search;
      }
    }
    const el = box();
    expect(el, 'a box that uses the app keypad').toBeTruthy();
    el!.focus(); await fireEvent.focus(el!); await settle();
    const kp = container.querySelector('[data-keypad]');
    expect(kp, 'keypad shows').toBeTruthy();
    const key = (label: string) => [...kp!.querySelectorAll<HTMLButtonElement>('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label)!;
    el!.setSelectionRange(el!.value.length, el!.value.length);
    const before = el!.value;
    await fireEvent.pointerDown(key('7')); await settle();
    expect(el!.value).toBe(before + '7');
    await fireEvent.pointerDown(key('Delete')); await settle();
    expect(el!.value).toBe(before);
    // only digits, a point, delete, next, done and the phone-keyboard switch: no letters on a number pad
    const labels = [...kp!.querySelectorAll('button')].map(b => b.getAttribute('aria-label') ?? b.textContent!.trim());
    expect(labels.filter(l => /^[A-Za-zµ]$/.test(l))).toEqual([]);
    await fireEvent.pointerDown(key('Done')); await settle();
    expect(container.querySelector('[data-keypad]')).toBeNull();
    cleanup();
  });
});
