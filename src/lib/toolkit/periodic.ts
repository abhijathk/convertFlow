import type { Element as El } from './chem-data';

export const modes = [
  ['category','Category',''], ['block','Block (s, p, d, f)',''], ['state','State at a temperature',''],
  ['mass','Atomic mass','u'], ['radius','Atomic radius','pm'], ['rCov','Covalent radius','pm'],
  ['rVdw','Van der Waals radius','pm'], ['shells','Occupied shells',''], ['nuclideCount','Known nuclides',''],
  ['en','Electronegativity (Pauling)',''], ['enAllen','Electronegativity (Allen)',''],
  ['ie1','First ionisation energy','eV'], ['ea','Electron affinity','eV'],
  ['mp','Melting point','K'], ['bp','Boiling point','K'], ['density','Density','g/cm³'],
  ['crust','Abundance in Earth’s crust','mg/kg'], ['ocean','Abundance in seawater','mg/L'], ['year','Year discovered','']
] as const;
export type Mode = typeof modes[number][0];
export const groups = [
  ['Classification', modes.slice(0,3)], ['Atomic structure', modes.slice(3,9)],
  ['Electronic properties', modes.slice(9,13)], ['Physical properties', modes.slice(13,16)],
  ['Occurrence & history', modes.slice(16)]
] as const;

const superscript = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export function quantity(text?: string) {
  const m = text?.match(/[-−]?\d+(?:\.\d+)?(?:\s*×\s*10([⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹]+))?/);
  if (!m) return;
  const exponent = [...(m[1] ?? '')].map(c => c === '⁻' ? '-' : c === '⁺' ? '+' : superscript.indexOf(c)).join('');
  return parseFloat(m[0].replace('−','-')) * 10 ** Number(exponent);
}
export function massNumber(iso: string) {
  return Number([...(iso.match(/^[⁰¹²³⁴⁵⁶⁷⁸⁹]+/)?.[0] ?? '')].map(c => superscript.indexOf(c)).join(''));
}
export function particles(z: number, mass: number, charge: number) {
  if (!Number.isInteger(mass) || mass < z || !Number.isInteger(charge) || charge > z) return;
  return { protons: z, neutrons: mass - z, electrons: z - charge };
}
export type Unit = 'K' | '°C' | '°F';
export const kelvin = (t: number, unit: Unit) => unit === 'K' ? t : (unit === '°F' ? (t - 32) / 1.8 : t) + 273.15;
export const temperature = (t: number, unit: Unit) => unit === 'K' ? t : unit === '°C' ? t - 273.15 : (t - 273.15) * 1.8 + 32;

// At 1 atm these transitions bypass the liquid phase.
export const sublimation: Partial<Record<number, number>> = { 6: 3825, 33: 889 };
export function phaseAt(z: number, t: number, mp?: number, bp?: number) {
  const sub = sublimation[z];
  if (sub !== undefined) return t >= sub ? 'gas' : 'solid';
  if (z === 2) return t >= (bp ?? 4.22) ? 'gas' : 'liquid';
  if (bp !== undefined && t >= bp) return 'gas';
  if (mp === undefined) return 'unknown';
  if (t < mp) return 'solid';
  return bp === undefined ? 'unknown' : 'liquid';
}
const aliases: Record<string,string[]> = {
  Al:['aluminum'], Cs:['cesium'], S:['sulphur'], W:['wolfram'], Na:['natrium'], K:['kalium'],
  Fe:['ferrum'], Cu:['cuprum'], Ag:['argentum'], Sn:['stannum'], Sb:['stibium'], Au:['aurum'],
  Hg:['quicksilver','hydrargyrum'], Pb:['plumbum'], H:['deuterium','tritium']
};
export function searchElement(e: El, input: string) {
  const q = input.trim().toLowerCase();
  return e.sym.toLowerCase() === q || String(e.z) === q || e.name.toLowerCase().includes(q)
    || !!aliases[e.sym]?.some(name => name.includes(q));
}
export function position(e: El) {
  return e.group !== null ? {r:e.period,c:e.group} : {r:e.z <= 71 ? 9 : 10,c:e.z - (e.z <= 71 ? 57 : 89) + 3};
}
