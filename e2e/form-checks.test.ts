// The calculator form in a section app: a number past its limit says which value is used, an emptied number box asks
// for a value instead of drawing a result from a blank, and a switch shows its label once.
// Shell code shared by every app; checked in businessFlow, whose mortgage form has all three.
// Run: FLAVOR=business npx vitest run -c vitest.e2e.config.ts e2e/form-checks.test.ts
import { describe, it, expect } from 'vitest';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/svelte';
import { tick } from 'svelte';
import { polyfill } from './shell-sweep';

const flavor = process.env.FLAVOR || 'units';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

describe.runIf(flavor === 'business')('calculator form', () => {
  it('limits, empty boxes and switch labels', async () => {
    polyfill();
    const { default: Shell } = await import('../src/components/flavor/MobileShell.svelte');
    const { container } = render(Shell);
    const settle = async () => { for (let i = 0; i < 5; i++) { await tick(); await sleep(40); } };
    const rows = () => [...container.querySelectorAll<HTMLButtonElement>('.content .card button.list')];
    const title = (b: Element) => b.querySelector('strong')?.textContent?.trim() ?? '';
    await fireEvent.click([...container.querySelectorAll<HTMLButtonElement>('button[aria-label="Tools"]')].pop()!); await settle(); await sleep(800);
    await fireEvent.click(rows().find(r => /Home/i.test(title(r)))!); await settle();
    await waitFor(() => { if (!rows().some(r => title(r) === 'Mortgage payment')) throw new Error('wait'); }, { timeout: 8000 });
    await fireEvent.click(rows().find(r => title(r) === 'Mortgage payment')!); await settle();
    const field = (label: string) => container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
    await waitFor(() => { if (!field('Loan term (years)')) throw new Error('wait'); }, { timeout: 8000 });

    // a 500-year term: the box says the highest is 50, and no result shows until the term is back in range
    await fireEvent.input(field('Loan term (years)'), { target: { value: '500' } }); await settle();
    expect(container.querySelector('small.range')?.textContent).toBe('The highest is 50.');
    expect(container.querySelector('.formula.err')?.textContent?.trim()).toBe('Loan term (years) can be 50 at the highest.');
    expect(container.querySelector('.headline')).toBeNull();
    await fireEvent.input(field('Loan term (years)'), { target: { value: '30' } }); await settle();
    expect(container.querySelector('small.range')).toBeNull();
    expect(container.querySelector('.formula.err')).toBeNull();

    // an emptied box asks for a value
    await fireEvent.input(field('Home price'), { target: { value: '' } }); await settle();
    expect(container.querySelector('.formula.err')?.textContent?.trim()).toBe('Enter a value for Home price.');
    expect(container.textContent).not.toMatch(/NaN|undefined/);
    await fireEvent.input(field('Home price'), { target: { value: '400000' } }); await settle();
    expect(container.querySelector('.formula.err')).toBeNull();

    // a decimal comma, typed the way phones in many countries do
    await fireEvent.input(field('Loan term (years)'), { target: { value: '30' } }); await settle();
    await fireEvent.input(field('Interest rate (%)'), { target: { value: '6,5' } }); await settle();
    expect(container.querySelector('.formula.err')).toBeNull();
    expect(field('Interest rate (%)').value).toBe('6,5');
    expect(container.textContent).toContain('$2,022.62');
    await fireEvent.input(field('Interest rate (%)'), { target: { value: 'six' } }); await settle();
    expect(container.querySelector('.formula.err')?.textContent?.trim()).toBe('Enter a value for Interest rate (%).');
    await fireEvent.input(field('Interest rate (%)'), { target: { value: '6.5' } }); await settle();

    // the switch's label shows once, beside the switch
    const label = 'Include taxes & costs in the results';
    const times = [...container.querySelectorAll('.card.form *')].filter(e => e.childNodes.length === 1 && e.textContent?.trim() === label).length;
    expect(times).toBe(1);
    cleanup();
  }, 120000);
});
