// Drives a section app's shell (MobileShell) in jsdom the way a person would: every tool, then every
// converter or calculator in it with its default values. Collects screens that show an error or no result.
import { render, fireEvent, waitFor, cleanup } from '@testing-library/svelte';
import { tick } from 'svelte';
import { readFileSync, appendFileSync } from "node:fs";
import { phoneCheck, evalMedia, PHONE } from './phone-check';

export interface PhoneReport { text: Map<string, string[]>; wide: Map<string, string[]>; tap: Map<string, string[]>; notes: Map<string, string[]> }
export interface SweepReport { tools: number; screens: number; problems: string[]; consoleErrors: string[]; /** online screens checked without a connection: they must say they need one */ offline: string[]; phone: PhoneReport; shown: Record<string, number> }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const btn = (root: HTMLElement, label: string) => root.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
const rows = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('.content .card button.list')];
const title = (b: Element) => b.querySelector('strong')?.textContent?.trim() ?? '';

// jsdom lacks these browser APIs; the phone's WebView has them.
export function polyfill() {
  // answer media queries as a 360 px wide phone would, so views that check the width pick their phone layout
  window.matchMedia = ((q: string) => ({ matches: evalMedia(q.replace(/^\s*\(?\s*/, m => m).trim()), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: PHONE.width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: PHONE.height });
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = function () {} as typeof Element.prototype.scrollTo;
  if (!window.scrollTo) window.scrollTo = (() => {}) as typeof window.scrollTo;
  // jsdom has no canvas; drawing libraries get a context that accepts every call and draws nothing
  const noop = () => undefined;
  const ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 8 }) : k === 'canvas' ? document.createElement('canvas') : k === 'getImageData' || k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop), set: () => true });
  if (!('ImageData' in globalThis)) (globalThis as Record<string, unknown>).ImageData = class { data: Uint8ClampedArray; constructor(public width = 1, public height = 1) { this.data = new Uint8ClampedArray(width * height * 4); } };
  if (!('ResizeObserver' in globalThis)) (globalThis as Record<string, unknown>).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext;
}

export async function sweep(flavor: string): Promise<SweepReport> {
  polyfill();
  const consoleErrors: string[] = [];
  const origErr = console.error;
  console.error = (...a: unknown[]) => { const t = a.map(String).join(' '); if (!/getContext|Not implemented/.test(t)) consoleErrors.push(t); };
  try {
    const { default: Shell } = await import('../src/components/flavor/MobileShell.svelte');
    // the app page's global styles, so the phone check sees the same cascade as the WebView
    for (const f of ['src/styles/globals.css', 'src/styles/aqua.css']) { const st = document.createElement('style'); st.textContent = readFileSync(f, 'utf8'); document.head.prepend(st); }
    const { container } = render(Shell);
    const phone: PhoneReport = { text: new Map(), wide: new Map(), tap: new Map(), notes: new Map() };
    const shown: Record<string, number> = { headline: 0, table: 0, donut: 0, chart: 0, schedule: 0, about: 0, notes: 0 };
    const report: SweepReport = { tools: 0, screens: 0, problems: [], consoleErrors, offline: [], phone, shown };
    // text a person should never see: broken numbers, raw values, labels with a stray colon
    const textCheck = (where: string) => {
      const vis = [...container.querySelectorAll<HTMLElement>('.content *')].filter(e => !e.closest('svg, textarea, input, script, style, .ptext, pre, code') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()));
      for (const e of vis) {
        const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('');
        const bad = /\bNaN\b(?!₃)|\bundefined\b|Infinity|\[object |\bnull\b/.exec(t);
        if (bad) report.problems.push(`${where}: shows "${bad[0]}" in "${t.trim().slice(0, 60)}"`);
        if (e.matches('.row > small, .kv > small') && /:\s*$/.test(t)) report.problems.push(`${where}: label ends with a colon: "${t.trim()}"`);
      }
    };
    const check = (where: string) => { textCheck(where); const f = phoneCheck(container); for (const k of ['text', 'wide', 'tap', 'notes'] as const) for (const line of f[k]) { const l = phone[k].get(line) ?? []; if (!l.includes(where)) l.push(where); phone[k].set(line, l); } };
    await tick(); check('Home');
    const tools = async () => { await fireEvent.click(btn(container, 'Tools')!); await tick(); };
    await tools();
    // tool definitions load in the background; wait until every tool shows its short line
    await sleep(1500);
    const toolNames = rows(container).map(title);
    report.tools = toolNames.length;
    check('Tools list');
    // every tool has its own icon
    const icons = new Map<string, string>();
    for (const b of rows(container)) { const svg = b.querySelector('.icon')?.innerHTML ?? ''; const t = title(b); if (icons.has(svg)) report.problems.push(`${t}: same icon as ${icons.get(svg)}`); else icons.set(svg, t); }
    if (!toolNames.length) report.problems.push(`${flavor}: Tools tab lists no tools`);
    // converters show a result card at once; calculators run their tool and fill a card or an error
    const result = async (name: string, item: string, at: string) => {
      // a tool that works on a file gets a small text file, as if picked from the phone
      const pick = container.querySelector<HTMLInputElement>('[data-files] input[type=file]');
      if (pick && !pick.files?.length) { Object.defineProperty(pick, 'files', { configurable: true, value: [new File(['hello world'], 'hello.txt', { type: 'text/plain' })] }); await fireEvent.change(pick); await sleep(500); }
          const ok = await waitFor(() => {
            if (container.querySelector('.formula.prompt')) return ''; // waiting for its input, said as a prompt
            const err = container.querySelector('.formula.err');
            // the sweep's test file is plain text, so Decrypt rightly refuses it; OpenPGP.js can't make keys under jsdom (checked in Chromium instead)
            if (err && /not an encrypted \.jkenc file|concatUint8Array/.test(err.textContent ?? '')) return '';
            if (err) return `error: ${err.textContent?.trim()}`;
            const conv = container.querySelector('.result .amount')?.textContent?.trim();
            if (conv !== undefined) return conv && conv !== '—' ? '' : 'converter shows no result';
            const cards = [...container.querySelectorAll('.content > .card:not(.form)')];
            const res = cards.length ? cards[cards.length - 1].textContent?.trim() : '';
            if (res) return '';
            throw new Error('waiting');
          }, { timeout: 10000 }).catch(() => 'no result after 10 s');
          await waitFor(() => { if (container.querySelector('[aria-busy]')) throw new Error('loading'); }, { timeout: 10000 }).catch(() => report.problems.push(`${at}: did not finish loading`));
          await sleep(150);
          check(at);
          for (const [k, sel] of [['headline', '.headline'], ['table', '.content > .card .row, .content > .card table, .content > .card .blockrow'], ['donut', '.donut svg'], ['chart', '.chart svg'], ['schedule', '.sched table'], ['about', '.about'], ['notes', '.note']] as const) if (container.querySelector(sel)) shown[k]++;
          if (ok && /internet connection/i.test(ok)) report.offline.push(at);
          else if (ok) report.problems.push(`${at}: ${ok}`);
      if (process.env.TEXTTOO_LOG && container.querySelector('[data-text-result]')) appendFileSync(process.env.TEXTTOO_LOG, `${flavor}: ${at}\n`);
    };
    for (const name of toolNames) {
      await tools();
      const row = rows(container).find(b => title(b) === name);
      if (!row) { report.problems.push(`${name}: not listed`); continue; }
      await fireEvent.click(row); await tick();
      let items: string[] = [];
      // a tool with its own interactive view (the invoice generator) renders it in place of a list
      const custom = await waitFor(() => { const c = container.querySelector('.custom'); if (c) return c; if (rows(container).length) return null; if (container.querySelector('.content .bar button[aria-label="Favourite"]')) return 'single'; throw new Error('wait'); }, { timeout: 8000 }).catch(() => null);
      // a tool with one screen opens straight on it
      if (custom === 'single') { report.screens++; await result(name, '', name); continue; }
      if (custom && typeof custom !== 'string') {
        report.screens++;
        await waitFor(() => { if (custom.querySelector('[aria-busy]')) throw new Error('loading'); }, { timeout: 10000 }).catch(() => report.problems.push(`${name}: its screen did not finish loading`));
        await sleep(300); check(name);
        if (custom.querySelector('.err')) report.problems.push(`${name}: ${custom.querySelector('.err')!.textContent?.trim()}`);
        else if (!(custom.textContent ?? '').trim()) report.problems.push(`${name}: its screen is empty`);
        continue;
      }
      await waitFor(() => { items = rows(container).map(title); if (!items.length) throw new Error('no items'); }, { timeout: 8000 }).catch(() => report.problems.push(`${name}: opens with nothing to pick`));
      // each calculator's line stays short, as unitsFlow's do
      for (const b of rows(container)) { const sub = b.querySelector('small')?.textContent?.trim() ?? ''; if (sub.length > 40) report.problems.push(`${name} › ${title(b)}: line under it is ${sub.length} characters`); }
      for (const item of items) {
        await tools();
        await fireEvent.click(rows(container).find(b => title(b) === name)!); await tick();
        await waitFor(() => { if (!rows(container).length) throw new Error('wait'); }, { timeout: 8000 });
        const target = rows(container).find(b => title(b) === item);
        if (!target) { report.problems.push(`${name} › ${item}: not listed`); continue; }
        await fireEvent.click(target); await tick();
        report.screens++;
        if (process.env.SWEEP_LOG) appendFileSync(process.env.SWEEP_LOG, `  ${report.screens} ${name} › ${item} ${Date.now() % 100000}\n`);
        await result(name, item, `${name} › ${item}`);
      }
    }
    for (const tab of ['Saved', 'History', 'Settings']) { const b = btn(container, tab); if (b) { await fireEvent.click(b); await tick(); await sleep(100); check(tab); } }
    return report;
  } finally { console.error = origErr; cleanup(); }
}
