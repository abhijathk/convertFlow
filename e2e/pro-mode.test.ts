// Professional mode in a section app: off by default with tool screens exactly as before; on, the result gains its source and
// check date, "How this was worked out" with a copy icon that copies what is shown, and the app's own extras.
// Run: FLAVOR=units npx vitest run -c vitest.e2e.config.ts e2e/pro-mode.test.ts
import { describe, it, expect } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/svelte';
import { tick } from 'svelte';
import { polyfill } from './shell-sweep';
import { checkedText } from '../src/lib/pro/sources';

const flavor = process.env.FLAVOR || 'units';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const PLAN: Record<string, { tool: string; screen?: string; input?: string }> = {
  units: { tool: 'Length, Area & Volume' },
  business: { tool: 'Income Tax, Paycheck', screen: 'Income tax' },
  chemistry: { tool: 'Stoichiometry, Formulas', screen: 'Molar mass & composition' },
  hardware: { tool: 'Circuits, Filters & Sensors', screen: '555 timer' },
  security: { tool: 'Classic Ciphers', screen: 'Vigenère' },
};

describe(`${flavor}Flow Professional mode`, () => {
  it('changes nothing when off and adds sources, working and extras when on', async () => {
    polyfill(); localStorage.clear();
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { copied.push(t); } } });
    const { default: Shell } = await import('../src/components/flavor/MobileShell.svelte');
    const { container } = render(Shell);
    const settle = async (n = 6) => { for (let i = 0; i < n; i++) { await tick(); await sleep(50); } };
    const tab = (l: string) => [...container.querySelectorAll<HTMLButtonElement>(`button[aria-label="${l}"]`)].pop()!;
    const rows = () => [...container.querySelectorAll<HTMLButtonElement>('.content .card button.list')];
    const content = () => container.querySelector('.content')!;
    await settle(); await sleep(800); await settle();
    const plan = PLAN[flavor];
    const openTool = async () => {
      await fireEvent.click(tab('Tools')); await settle(); await fireEvent.click(tab('Tools')); await settle();
      const t = rows().find(r => r.textContent?.includes(plan.tool)); expect(t, plan.tool).toBeTruthy(); await fireEvent.click(t!); await settle(10);
      if (plan.screen) { const sc = rows().find(r => r.querySelector('strong')?.textContent?.trim() === plan.screen); expect(sc, plan.screen).toBeTruthy(); await fireEvent.click(sc!); }
      else await fireEvent.click(rows()[0]);
      await settle(20);
    };
    const settingsSwitch = () => container.querySelector<HTMLButtonElement>('button[aria-label="Professional mode"]');

    // off by default
    await fireEvent.click(tab('Settings')); await settle();
    expect(settingsSwitch()?.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('button[aria-label="Significant figures"], [aria-label="Significant figures"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Batch conversion"]')).toBeNull();
    await openTool();
    const offText = content().textContent;
    expect(container.querySelector('[data-pro]')).toBeNull();

    // on
    await fireEvent.click(tab('Settings')); await settle();
    await fireEvent.click(settingsSwitch()!); await settle();
    expect(settingsSwitch()?.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[aria-label="Significant figures"]')).toBeTruthy();
    expect(!!container.querySelector('button[aria-label="Batch conversion"]')).toBe(flavor === 'units');
    expect(content().textContent).toContain(`Last checked ${checkedText()}`);
    expect(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith(':pro'))!)!).on).toBe(true);
    await fireEvent.click(tab('Tools')); await settle(10);
    const working = container.querySelector('[data-pro="working"]');
    expect(working, 'working panel').toBeTruthy();
    expect(content().textContent).toContain(`checked ${checkedText()}`);
    // the copy icon copies the shown result, its unit and the source with the date
    await fireEvent.click(working!.querySelector('button.cpy')!); await settle();
    const c = copied.at(-1)!; expect(c).toBeTruthy();
    const head = container.querySelector('.headline strong')?.textContent?.trim() ?? container.querySelector('.result .amount')?.textContent?.trim() ?? container.querySelector('.ptext, [data-text-result] pre')?.textContent?.trim();
    expect(c).toContain(head!); expect(c).toContain(`checked ${checkedText()}`);

    if (flavor === 'units') {
      // batch conversion has its own switch under Professional mode, off until turned on
      expect(container.querySelector('[data-pro="batch"]')).toBeNull();
      await fireEvent.click(tab('Settings')); await settle();
      const bt = container.querySelector<HTMLButtonElement>('button[aria-label="Batch conversion"]')!;
      expect(bt.getAttribute('aria-pressed')).toBe('false'); await fireEvent.click(bt); await settle();
      await fireEvent.click(tab('Tools')); await settle(10);
      // batch conversion: every line converted, a bad line explained
      const ta = container.querySelector<HTMLTextAreaElement>('[data-pro="batch"] textarea')!; ta.value = '1\n2.5\nabc'; await fireEvent.input(ta); await settle();
      const out = [...container.querySelectorAll('[data-pro="batch"] .res strong')].map(x => x.textContent);
      expect(out).toHaveLength(3); expect(out[2]).toBe('Not a number');
      // custom units: wrong entries are refused, a good one converts
      const name = container.querySelector<HTMLInputElement>('[aria-label="Unit name"]')!, fac = container.querySelector<HTMLInputElement>('[aria-label="How many of the other unit"]')!;
      const add = [...container.querySelectorAll<HTMLButtonElement>('[data-pro="custom"] .btn')].find(b => b.textContent?.includes('Add unit'))!;
      name.value = 'stride'; await fireEvent.input(name); fac.value = '-2'; await fireEvent.input(fac); await fireEvent.click(add); await settle();
      expect(container.querySelector('[data-pro="custom"] .err')?.textContent).toMatch(/above zero/);
      const ref = container.querySelector<HTMLSelectElement>('[aria-label="Other unit"]')!; ref.value = 'm'; await fireEvent.change(ref);
      fac.value = '0.75'; await fireEvent.input(fac); await fireEvent.click(add); await settle();
      expect(container.querySelector('[data-pro="custom"]')?.textContent).toContain('1 stride = 0.75 m');
      name.value = 'm'; await fireEvent.input(name); fac.value = '2'; await fireEvent.input(fac); await fireEvent.click(add); await settle();
      expect(container.querySelector('[data-pro="custom"] .err')?.textContent).toMatch(/already a unit/);
      expect([...container.querySelectorAll('.unitrow')].some(r => r.textContent?.includes('stride (yours)'))).toBe(true);
    }
    if (flavor === 'business') {
      expect(container.querySelector('[data-pro="advice"]')).toBeTruthy();
      expect([...container.querySelectorAll('.entry, button.unit')].some(x => (x.getAttribute('aria-label') ?? x.textContent ?? '').includes('2026'))).toBe(true);
      const keep = [...container.querySelectorAll<HTMLButtonElement>('[data-pro="scenarios"] button')].find(b => b.textContent?.includes('Keep as scenario A'))!;
      await fireEvent.click(keep); await settle();
      expect(container.querySelector('[data-pro="scenarios"] table')).toBeTruthy();
    }
    if (flavor === 'hardware') expect(content().textContent).toMatch(/Frequency with ±5% R, ±10% C/);
    if (flavor === 'chemistry') expect(content().textContent).toMatch(/standard uncertainty \(k = 1\)[\s\S]*18\.01535 ± 0\.00026/);

    // off again: the tool screen is exactly as it was
    await fireEvent.click(tab('Settings')); await settle(); await fireEvent.click(settingsSwitch()!); await settle();
    if (flavor === 'units') { for (const b of [...container.querySelectorAll<HTMLButtonElement>('button')].filter(b => b.textContent === 'Remove')) await fireEvent.click(b); }
    await fireEvent.click(tab('Tools')); await settle(10);
    expect(container.querySelector('[data-pro]')).toBeNull();
    expect(content().textContent).toBe(offText);
    cleanup();
  }, 120000);
});
