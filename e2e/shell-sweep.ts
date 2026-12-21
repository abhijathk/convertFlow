// Drives a section app's shell (MobileShell) in jsdom the way a person would: every tool, then every
// converter or calculator in it with its default values. Collects screens that show an error or no result.
import { render, fireEvent, waitFor, cleanup } from '@testing-library/svelte';
import { tick } from 'svelte';

export interface SweepReport { tools: number; screens: number; problems: string[]; consoleErrors: string[]; /** online screens checked without a connection: they must say they need one */ offline: string[] }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const btn = (root: HTMLElement, label: string) => root.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
const rows = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('.content .card button.list')];
const title = (b: Element) => b.querySelector('strong')?.textContent?.trim() ?? '';

// jsdom lacks these browser APIs; the phone's WebView has them.
function polyfill() {
  if (!window.matchMedia) window.matchMedia = ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = function () {} as typeof Element.prototype.scrollTo;
  if (!window.scrollTo) window.scrollTo = (() => {}) as typeof window.scrollTo;
}

export async function sweep(flavor: string): Promise<SweepReport> {
  polyfill();
  const consoleErrors: string[] = [];
  const origErr = console.error;
  console.error = (...a: unknown[]) => { const t = a.map(String).join(' '); if (!/getContext|Not implemented/.test(t)) consoleErrors.push(t); };
  try {
    const { default: Shell } = await import('../src/components/flavor/MobileShell.svelte');
    const { container } = render(Shell);
    const report: SweepReport = { tools: 0, screens: 0, problems: [], consoleErrors, offline: [] };
    const tools = async () => { await fireEvent.click(btn(container, 'Tools')!); await tick(); };
    await tools();
    // tool definitions load in the background; wait until every tool shows its short line
    await sleep(1500);
    const toolNames = rows(container).map(title);
    report.tools = toolNames.length;
    if (!toolNames.length) report.problems.push(`${flavor}: Tools tab lists no tools`);
    for (const name of toolNames) {
      await tools();
      const row = rows(container).find(b => title(b) === name);
      if (!row) { report.problems.push(`${name}: not listed`); continue; }
      await fireEvent.click(row); await tick();
      let items: string[] = [];
      // a tool with its own interactive view (the invoice generator) renders it in place of a list
      const custom = await waitFor(() => { const c = container.querySelector('.custom'); if (c) return c; if (rows(container).length) return null; throw new Error('wait'); }, { timeout: 8000 }).catch(() => null);
      if (custom) {
        report.screens++;
        await waitFor(() => { if (custom.querySelector('[aria-busy]')) throw new Error('loading'); }, { timeout: 10000 }).catch(() => report.problems.push(`${name}: its screen did not finish loading`));
        if (custom.querySelector('.err')) report.problems.push(`${name}: ${custom.querySelector('.err')!.textContent?.trim()}`);
        else if (!(custom.textContent ?? '').trim()) report.problems.push(`${name}: its screen is empty`);
        continue;
      }
      await waitFor(() => { items = rows(container).map(title); if (!items.length) throw new Error('no items'); }, { timeout: 8000 }).catch(() => report.problems.push(`${name}: opens with nothing to pick`));
      for (const item of items) {
        await tools();
        await fireEvent.click(rows(container).find(b => title(b) === name)!); await tick();
        await waitFor(() => { if (!rows(container).length) throw new Error('wait'); }, { timeout: 8000 });
        const target = rows(container).find(b => title(b) === item);
        if (!target) { report.problems.push(`${name} › ${item}: not listed`); continue; }
        await fireEvent.click(target); await tick();
        report.screens++;
        // converters show a result card at once; calculators run their tool and fill a card or an error
        const ok = await waitFor(() => {
          const err = container.querySelector('.formula.err');
          if (err) return `error: ${err.textContent?.trim()}`;
          const conv = container.querySelector('.result .amount')?.textContent?.trim();
          if (conv !== undefined) return conv && conv !== '—' ? '' : 'converter shows no result';
          const cards = [...container.querySelectorAll('.content > .card:not(.form)')];
          const res = cards.length ? cards[cards.length - 1].textContent?.trim() : '';
          if (res) return '';
          throw new Error('waiting');
        }, { timeout: 10000 }).catch(() => 'no result after 10 s');
        if (ok && /internet connection/i.test(ok)) report.offline.push(`${name} › ${item}`);
        else if (ok) report.problems.push(`${name} › ${item}: ${ok}`);
      }
    }
    return report;
  } finally { console.error = origErr; cleanup(); }
}
