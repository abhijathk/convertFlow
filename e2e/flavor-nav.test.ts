// Navigation in a section app's shell, the way a person moves around on a phone:
// - Back (the app's arrow, and Android's Back, which walks the page's history) returns to the All tools list;
// - a tool left open in the Tools tab is still open, with its values, after a visit to another tab;
// - tapping the tab you are on goes back to its top screen;
// - on Home with nothing open, Back leaves the page's history alone, so Android's Back sends the app to the background.
// Run: FLAVOR=units npx vitest run -c vitest.e2e.config.ts e2e/flavor-nav.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/svelte';
import { tick } from 'svelte';
import { polyfill } from './shell-sweep';

const flavor = process.env.FLAVOR || 'units';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

describe(`${flavor}Flow navigation`, () => {
  afterAll(() => cleanup());

  it('Back returns to All tools, and each tab keeps the tool left open in it', async () => {
    polyfill();
    const { default: Shell } = await import('../src/components/flavor/MobileShell.svelte');
    const { container } = render(Shell);
    await tick();
    const q = <T extends Element = HTMLElement>(s: string) => container.querySelector<T>(s);
    const tabBtn = (label: string) => [...container.querySelectorAll<HTMLButtonElement>(`button[aria-label="${label}"]`)].pop()!;
    const rows = () => [...container.querySelectorAll<HTMLButtonElement>('.content .card button.list')];
    const title = (b: Element) => b.querySelector('strong')?.textContent?.trim() ?? '';
    const heading = () => (q('.content h2') ?? q('.content .bar h3'))?.textContent?.trim() ?? '';
    const onToolsList = () => q('.content h2')?.textContent?.trim() === 'Tools';
    const settle = async () => { for (let i = 0; i < 4; i++) { await tick(); await sleep(30); } };
    const androidBack = async () => { window.history.back(); await sleep(80); await settle(); };
    const tap = async (el: Element) => { await fireEvent.click(el); await settle(); };
    const guarded = () => !!window.history.state?.cfBack;

    // Home: nothing to go back from, so Android's Back is left to leave the app
    expect(guarded()).toBe(false);
    await tap(tabBtn('Tools'));
    expect(onToolsList()).toBe(true);
    await sleep(1200);
    const toolCount = rows().length;
    expect(toolCount).toBeGreaterThan(0);

    // find a tool that opens a list of converters or calculators (not a full-screen tool)
    let toolName = '';
    for (const b of rows().map(title)) {
      await tap(rows().find(r => title(r) === b)!);
      await waitFor(() => { if (!q('.custom') && !rows().length) throw new Error('wait'); }, { timeout: 8000 });
      if (!q('.custom') && rows().length) { toolName = b; break; }
      await tap(tabBtn('Tools'));
    }
    expect(toolName, 'a tool with a list of screens').not.toBe('');

    // 1. the app's Back arrow on a tool returns to All tools
    await tap(q('[aria-label="Back"]')!);
    expect(onToolsList()).toBe(true);
    expect(rows().length).toBe(toolCount);

    // 2. Android's Back on a tool returns to All tools, also after moving between tabs (the reported bug)
    await tap(tabBtn('Home')); await tap(tabBtn('Tools'));
    await tap(rows().find(r => title(r) === toolName)!);
    expect(heading()).toBe(toolName);
    await tap(tabBtn('Settings')); await tap(tabBtn('Tools'));
    expect(heading(), 'the open tool is still open after Settings').toBe(toolName);
    await androidBack();
    expect(onToolsList(), 'Android Back from a tool shows All tools').toBe(true);

    // 3. open a screen in the tool, change a value, visit Home, come back: same screen, same value
    await tap(rows().find(r => title(r) === toolName)!);
    const screenName = title(rows()[0]);
    await tap(rows()[0]);
    const field = await waitFor(() => { const f = q<HTMLInputElement | HTMLTextAreaElement>('.content input.amount, .content input.entry, .content textarea'); if (!f) throw new Error('wait'); return f; }, { timeout: 8000 });
    const typed = field instanceof HTMLInputElement && field.type === 'number' ? '7' : `${field.value} 7`.trim();
    await fireEvent.input(field, { target: { value: typed } }); await settle();
    const shownTitle = heading();
    await tap(tabBtn('Home'));
    expect(onToolsList()).toBe(false);
    await tap(tabBtn('Tools'));
    expect(heading(), `"${screenName}" is still open after Home`).toBe(shownTitle);
    const again = q<HTMLInputElement | HTMLTextAreaElement>('.content input.amount, .content input.entry, .content textarea');
    expect(again?.value, 'the typed value is kept').toBe(typed);

    // 4. Back walks out one screen at a time: screen → tool → All tools → Home, then stops
    await androidBack();
    expect(heading()).toBe(toolName);
    await tap(q('[aria-label="Back"]')!);
    expect(onToolsList()).toBe(true);
    await androidBack();
    expect(q('.content h2')?.textContent?.trim()).not.toBe('Tools');
    expect(container.querySelector('button[aria-current="page"]')?.getAttribute('aria-label')).toBe('Home');
    await sleep(100);
    expect(guarded(), 'no extra history entry on Home, so Android Back leaves the app').toBe(false);

    // 5. tapping the tab you are on goes back to its top screen
    await tap(tabBtn('Tools'));
    await tap(rows().find(r => title(r) === toolName)!);
    expect(heading()).toBe(toolName);
    await tap(tabBtn('Tools'));
    expect(onToolsList()).toBe(true);

    // 6. Home's "See all" opens the All tools list even when a tool was left open in Tools
    await tap(rows().find(r => title(r) === toolName)!);
    await tap(tabBtn('Home'));
    const seeAll = [...container.querySelectorAll<HTMLButtonElement>('button.link')].find(b => b.textContent?.trim() === 'See all');
    if (seeAll) { await tap(seeAll); expect(onToolsList()).toBe(true); }
  }, 120000);
});
