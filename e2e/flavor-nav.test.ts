// Navigation in a section app's shell, the way a person moves around on a phone:
// - Back (the app's arrow, and Android's Back, which walks the page's history) returns to the All tools list;
// - a tool left open in the Tools tab is still open, with its values, after a visit to another tab;
// - tapping the tab you are on goes back to its top screen;
// - a tab's top screen (Home, Tools, Saved, History, Settings) shows no back arrow, since the bottom menu moves between
//   tabs, and leaves the page's history alone there, so Android's Back sends the app to the background.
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

    // no tab's top screen has a back arrow or an extra history entry
    for (const t of ['Home', 'Saved', 'History', 'Settings', 'Tools']) {
      await tap(tabBtn(t));
      expect(q('[aria-label="Back"]'), `${t} shows no back arrow`).toBeNull();
      expect(guarded(), `${t}: Android Back is left to leave the app`).toBe(false);
    }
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

    // 1. a tool screen has the back arrow, and it returns to All tools, which has none
    expect(q('[aria-label="Back"]'), 'a tool screen shows the back arrow').not.toBeNull();
    await tap(q('[aria-label="Back"]')!);
    expect(onToolsList()).toBe(true);
    expect(rows().length).toBe(toolCount);
    expect(q('[aria-label="Back"]'), 'All tools shows no back arrow').toBeNull();

    // 2. Android's Back on a tool returns to All tools, also after moving between tabs (the reported bug)
    await tap(tabBtn('Home')); await tap(tabBtn('Tools'));
    await tap(rows().find(r => title(r) === toolName)!);
    expect(heading()).toBe(toolName);
    await tap(tabBtn('Settings')); await tap(tabBtn('Tools'));
    expect(heading(), 'the open tool is still open after Settings').toBe(toolName);
    await androidBack();
    expect(onToolsList(), 'Android Back from a tool shows All tools').toBe(true);

    // 3. open a screen in the tool and change every value on it: each field, switch and picker
    await tap(rows().find(r => title(r) === toolName)!);
    const screenName = title(rows()[0]);
    await tap(rows()[0]);
    await waitFor(() => { if (!q('.content input, .content textarea, .content .pill')) throw new Error('wait'); }, { timeout: 8000 });
    const fields = () => [...container.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.content input.amount, .content input.entry, .content textarea')];
    let n = 0;
    for (const f of fields()) {
      const v = f instanceof HTMLInputElement && f.inputMode === 'decimal' ? String(7 + n++) : `${f.value} ${7 + n++}`.trim();
      await fireEvent.input(f, { target: { value: v } }); await settle();
    }
    for (const t of [...container.querySelectorAll<HTMLButtonElement>('.content button.toggle')]) await tap(t);
    // pickers (units, choices): pick the last option in the sheet, so it differs from the default
    const pills = () => [...container.querySelectorAll<HTMLButtonElement>('.content button.pill')];
    for (let i = 0; i < Math.min(pills().length, 3); i++) {
      await tap(pills()[i]);
      const opts = [...container.querySelectorAll<HTMLButtonElement>('.sheet button.list')];
      if (opts.length) await tap(opts[opts.length - 1]); else await androidBack();
    }
    const snapshot = () => JSON.stringify({
      heading: heading(),
      fields: fields().map(f => f.value),
      toggles: [...container.querySelectorAll('.content button.toggle')].map(t => t.getAttribute('aria-pressed')),
      pills: pills().map(p => p.textContent?.trim()),
    });
    const before = snapshot();
    process.stdout.write(`\n${flavor}Flow: values changed on "${screenName}": ${before}\n`);
    expect(fields().length + pills().length, `"${screenName}" has values to change`).toBeGreaterThan(0);

    // ...then go to each other bottom-menu page and come back: same screen, every value kept
    for (const t of ['Home', 'Saved', 'History', 'Settings']) {
      await tap(tabBtn(t));
      expect(onToolsList()).toBe(false);
      expect(heading(), `${t} shows its own page`).not.toBe(JSON.parse(before).heading);
      await tap(tabBtn('Tools'));
      expect(snapshot(), `"${screenName}" and all its values are kept after a visit to ${t}`).toBe(before);
    }
    // a round trip through several pages, Settings included
    await tap(tabBtn('Settings')); await tap(tabBtn('Home')); await tap(tabBtn('History')); await tap(tabBtn('Tools'));
    expect(snapshot(), 'kept after Settings, Home and History in a row').toBe(before);

    // 4. Back walks out one screen at a time: screen → tool → All tools, then stops there
    await androidBack();
    expect(heading()).toBe(toolName);
    await tap(q('[aria-label="Back"]')!);
    expect(onToolsList()).toBe(true);
    await sleep(100);
    expect(q('[aria-label="Back"]')).toBeNull();
    expect(guarded(), 'no extra history entry on All tools, so Android Back leaves the app').toBe(false);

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

    // 7. a tool opened from Home opens in Tools, and its back arrow leads to All tools
    await tap(tabBtn('Home'));
    const homeRow = rows()[0];
    if (homeRow) {
      const name = title(homeRow);
      await tap(homeRow);
      await settle();
      expect(container.querySelector('button[aria-current="page"]')?.getAttribute('aria-label')).toBe('Tools');
      expect(q('[aria-label="Back"]'), `${name} shows the back arrow`).not.toBeNull();
      while (q('[aria-label="Back"]')) await tap(q('[aria-label="Back"]')!);
      expect(onToolsList(), `Back from ${name} reaches All tools`).toBe(true);
    }
  }, 120000);
});
