// The results view in the section apps (PhoneCalc): a plain-text result is laid out as label and value rows, and
// chart money follows the country picked for the calculator.
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/svelte';
import { setRegion } from '../src/lib/toolkit/countries';
import PhoneCalc from '../src/components/flavor/PhoneCalc.svelte';

afterEach(() => { cleanup(); setRegion('US'); });

describe('PhoneCalc', () => {
  it('lays a plain-text result out as rows, with headings and sentences kept', () => {
    const text = 'CRC-15: 0x11DA\nStuff bits added: 1\nAt 500 kbit/s: 160 µs\n\nSignals\nSPN 190  Engine speed: 1000 rpm\nDecimal                            255\n\nThe reply comes from 0x7E8 and later IDs, with 0x41 and the PID before the data.';
    const { container } = render(PhoneCalc, { props: { out: { text }, name: 'Test', copy: () => {} } });
    const rows = [...container.querySelectorAll('.row')].map(r => [r.querySelector('small')?.textContent, r.querySelector('span')?.textContent]);
    expect(rows).toEqual([['CRC-15', '0x11DA'], ['Stuff bits added', '1'], ['At 500 kbit/s', '160 µs'], ['SPN 190  Engine speed', '1000 rpm'], ['Decimal', '255']]);
    expect(container.querySelector('h4.sec')?.textContent).toBe('Signals');
    expect(container.querySelector('.ptext')?.textContent).toMatch(/^The reply comes from/);
  });

  it('puts each reagent step on its own line', () => {
    const out = { text: 'x', calc: { tables: [{ head: ['#', 'Step', 'Reagents', 'Notes'], rows: [{ cells: ['1', 'Alkene → Alcohol', '1. BH₃·THF  2. H₂O₂, NaOH', 'Anti-Markovnikov'] }] }] } };
    const { container } = render(PhoneCalc, { props: { out, name: 'Route', copy: () => {} } });
    const cell = [...container.querySelectorAll('.kv span')].find(e => e.textContent?.includes('BH₃'))!;
    expect(cell.classList.contains('steps')).toBe(true);
    expect(cell.innerHTML.split('<br>').map(x => x.replace(/<!---->/g, '').trim())).toEqual(['1. BH₃·THF', '2. H₂O₂, NaOH']);
  });

  it('chart money uses the chosen country’s currency', () => {
    setRegion('IN');
    const out = { text: 'x', calc: { line: { title: 'Balance', money: true, series: [{ name: 'Balance', points: [[0, 250000], [1, 125000], [2, 0]] as [number, number][] }] } } };
    const { container } = render(PhoneCalc, { props: { out, name: 'Loan', copy: () => {} } });
    const labels = [...container.querySelectorAll('.chart text')].map(t => t.textContent).join(' ');
    expect(labels).toContain('₹');
    expect(labels).not.toContain('$');
  });
});
