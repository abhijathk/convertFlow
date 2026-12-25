// GHS hazard labels and CAS checks for chemistryFlow's Professional mode, from scripts/pro-data (PubChem: the EU
// harmonised classification in CLP Annex VI where there is one, otherwise the ECHA C&L Inventory notifications).
import GHS from './ghs.json';
import CAS from './cas.json';
import { checkedText } from './sources';

export interface Hazard { p: string[]; s: string; h: string[]; k: 'h' | 'n'; nc?: string; f?: string }
const table = GHS as unknown as { fetched: string; elements: Record<string, Hazard>; compounds: Record<string, Hazard> };
const cas = CAS as unknown as { elements: Record<string, string>; compounds: Record<string, string>; checked?: { elements: Record<string, string>; compounds: Record<string, string> } };

export const hazardOf = (kind: 'elements' | 'compounds', key: string | number): Hazard | undefined => table[kind][String(key)];
export const casOf = (kind: 'elements' | 'compounds', key: string | number): string | undefined => cas[kind][String(key)];
/** How a CAS number was checked: against CAS Common Chemistry, or by agreement of other official sources. */
export function casCheck(kind: 'elements' | 'compounds', key: string | number): string {
  const how = cas.checked?.[kind]?.[String(key)];
  return how === 'ccc' ? 'CAS Common Chemistry' : how === 'agree' ? 'agreed by ECHA, EPA and other sources' : 'not checked against CAS';
}
/** The label's first line: the signal word and pictograms, or that it is not classified. */
export function hazardHead(z: Hazard): string {
  if (z.nc) return z.nc === 'all' ? 'Not classified' : `Not classified by most companies (${z.nc} reports)`;
  return [z.s || 'No signal word', z.p.join(', ')].filter(Boolean).join(' · ');
}
/** A hazard statement without PubChem's bracketed class or Annex VI's footnote stars: "H225: Highly flammable liquid and vapour". */
export const statement = (h: string) => h.replace(/\s*\[[^\]]*\]\s*$/, '').replace(/\s*\*+(?=[:\s])/g, '').trim();
/** Where the label comes from and when it was fetched. */
export function hazardSource(z: Hazard): string {
  const date = table.fetched ? checkedText(table.fetched) : '';
  const base = z.k === 'h'
    ? `EU harmonised classification (CLP Annex VI)${z.f === 'by concentration' ? '; limits depend on concentration' : z.f ? `, for ${z.f}` : ''}`
    : `ECHA C&L notifications${z.h.some(x => /\(\s*[\d.]+%\)|\(>?\s*[\d.]+%\)/.test(x)) ? '; % is the share of companies' : ''}`;
  return `${base}. Via PubChem${date ? `, ${date}` : ''}`;
}
