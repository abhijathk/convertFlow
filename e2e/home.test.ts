// The Home page of a section app: a greeting with no app name above it and no app icon in the corner, the hero with the app's
// counts, Popular tools, and a "Pick up where you left off" row for the tool left open in Tools.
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
    // no app name in the header: the greeting opens the page, and it follows the phone's clock
    expect(container.querySelector('.hello .appname')).toBeNull();
    expect(container.querySelector('.hello h2')?.textContent).toMatch(/^Good (morning|afternoon|evening)$/);
    const stats = [...container.querySelectorAll('.hero .stats span')].map(s => s.textContent?.trim());
    expect(stats.length).toBe(2);
    for (const s of stats) expect(s).toMatch(/^[\d,]+ [a-z]+$/);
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
});
