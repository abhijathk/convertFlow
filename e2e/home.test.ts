// The Home page of a section app: the app name in small text with Flow in the app colour, no app icon in the corner, the hero
// with no counts, Popular tools, and a "Pick up where you left off" row for the tool left open in Tools.
// Run: FLAVOR=units npx vitest run -c vitest.e2e.config.ts e2e/home.test.ts
import { describe, it, expect } from 'vitest';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/svelte';
import { tick } from 'svelte';
import { polyfill } from './shell-sweep';
import { FLAVOR_NAME } from '../src/lib/flavor';

const flavor = process.env.FLAVOR || 'units';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

describe(`${flavor}Flow Home`, () => {
  it('looks right and offers the open tool', async () => {
    polyfill();
    const { default: Shell } = await import('../src/components/flavor/MobileShell.svelte');
    const { container } = render(Shell);
    const settle = async () => { for (let i = 0; i < 5; i++) { await tick(); await sleep(40); } };
    const tab = (l: string) => [...container.querySelectorAll<HTMLButtonElement>(`button[aria-label="${l}"]`)].pop()!;
    const rows = () => [...container.querySelectorAll<HTMLButtonElement>('.content .card button.list')];
    await settle(); await sleep(1200); await settle();

    // no app icon in any page's top right corner
    for (const t of ['Home', 'Tools', 'Saved', 'History', 'Settings']) { await fireEvent.click(tab(t)); await settle(); expect(container.querySelector('.content .applogo, .content .endcap img'), t).toBeNull(); }
    await fireEvent.click(tab('Home')); await settle();
    // the app's name opens the page: the toolset part in the text colour and Flow in the app's colour
    const h = container.querySelector('.hello h2.appname')!;
    expect(h.textContent).toBe(FLAVOR_NAME); expect(h.querySelector('.flow')?.textContent).toBe('Flow');
    expect(h.textContent).not.toMatch(/Good (morning|afternoon|evening)/);
    // the banner shows the tagline only: no tool or calculator counts
    expect(container.querySelector('.hero .stats')).toBeNull();
    expect(container.querySelector('.hero b')).toBeNull();
    expect(container.querySelectorAll('.toolgrid .tool').length).toBeGreaterThan(0);
    expect(container.querySelector('.resume')).toBeNull();

    // leave a tool open in Tools: Home offers it, and the row opens it
    await fireEvent.click(tab('Tools')); await settle();
    const name = rows()[0].querySelector('strong')!.textContent!.trim();
    await fireEvent.click(rows()[0]); await settle();
    await fireEvent.click(tab('Home')); await settle();
    expect(container.querySelector('.resume strong')?.textContent?.trim()).toBe(name);
    await fireEvent.click(container.querySelector<HTMLButtonElement>('.resume button')!); await settle();
    await waitFor(() => expect(container.querySelector('.content .bar h3')?.textContent?.trim()).toBe(name));
    cleanup();
  }, 120000);
  it('offers Professional mode once, and shows a Pro tag while it is on', async () => {
    polyfill(); localStorage.clear();
    const { default: Shell } = await import('../src/components/flavor/MobileShell.svelte');
    const { container } = render(Shell);
    const settle = async () => { for (let i = 0; i < 5; i++) { await tick(); await sleep(40); } };
    await settle(); await sleep(800); await settle();
    const hint = () => container.querySelector('[data-testid="pro-hint"]');
    const tag = () => container.querySelector<HTMLButtonElement>('.hello .protag');
    expect(hint()).not.toBeNull(); expect(tag()).toBeNull();
    // turning it on from the tip hides the tip for good and shows the tag
    await fireEvent.click(hint()!.querySelector<HTMLButtonElement>('.toggle')!); await settle();
    expect(hint()).toBeNull(); expect(tag()?.textContent).toBe('Pro');
    // the tag turns it off again; the tip stays away
    await fireEvent.click(tag()!); await settle();
    expect(tag()).toBeNull(); expect(hint()).toBeNull();
    cleanup();
    // closing the tip also hides it for good, without turning the mode on
    localStorage.clear();
    const r2 = render(Shell); await settle(); await sleep(500); await settle();
    const h2 = r2.container.querySelector('[data-testid="pro-hint"]')!;
    await fireEvent.click(h2.querySelector<HTMLButtonElement>('.phx')!); await settle();
    expect(r2.container.querySelector('[data-testid="pro-hint"]')).toBeNull();
    expect(r2.container.querySelector('.hello .protag')).toBeNull();
    cleanup();
  }, 120000);
});
