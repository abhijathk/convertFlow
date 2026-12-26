// Where each tool's numbers come from, shown under results in Professional mode, and the date the
// reference data was last checked against those sources. Update CHECKED and the entries at each yearly check.
import type { ToolCategory } from '../toolkit/types';

/** Last check of every app's reference data against the sources below. */
export const CHECKED = '2026-12-25';
export const checkedText = (iso = CHECKED) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const FORMULA = 'Standard formula; you supply the values';
/** A tool's source line; `mode` picks a screen-specific line where one exists. */
export const SOURCES: Record<string, string | Record<string, string>> = {
  // unitsFlow
  'size-converter': { _: 'Published size charts and formulas', rings: 'Ring sizes: ISO 8653 and the published US and UK formulas', paper: 'Paper sizes: ISO 216 and ANSI/ASME Y14.1' },
  'convert-length-area-volume': 'Unit factors: NIST SP 811 and the SI Brochure (BIPM, 9th ed.)',
  'convert-mass-density': 'Unit factors: NIST SP 811 and the SI Brochure (BIPM, 9th ed.)',
  'convert-temperature-heat': 'Exact definitions: SI Brochure (BIPM, 9th ed.) and NIST SP 811',
  'convert-time-speed-angle': 'Unit factors: NIST SP 811 and the SI Brochure (BIPM, 9th ed.)',
  'convert-force-pressure-energy': 'Unit factors: NIST SP 811; standard gravity 9.80665 m/s² (CGPM)',
  'convert-data-prefixes': 'Prefixes: SI Brochure (BIPM) and IEC 80000-13 binary prefixes',
  'convert-electricity': 'Unit factors: NIST SP 811 and the SI Brochure (BIPM, 9th ed.)',
  'convert-magnetism-radiation': 'Unit factors: NIST SP 811 and ICRU/SI definitions',
  'convert-flow-viscosity': 'Unit factors: NIST SP 811',
  'convert-light-sound': 'Unit factors: NIST SP 811 and the SI Brochure (BIPM, 9th ed.)',
  'convert-cooking': { _: 'US customary measures: NIST Handbook 44; metric cup 250 mL', 'oven-temperature': 'Gas marks: the UK gas mark scale; temperatures are exact' },
  // businessFlow
  'tax-calculators': { _: 'IRS inflation adjustments; ATO, HMRC and India Income-tax Act rates', estate: 'IRS: estate basic exclusion for 2026', sales: 'Standard formula; you supply the rate', property: 'Standard formula; you supply the rate',
    'income:US': 'IRS Rev. Proc. 2024-40 (2025), 2025-32 (2026) and 2026-35 (2027)', 'pay:US': 'IRS Rev. Proc. 2025-32 (2026); SSA 2026 wage base',
    'income:AU': 'ATO resident tax rates 2025–26 and 2026–27; Medicare levy thresholds 2025–26', 'pay:AU': 'ATO resident tax rates 2026–27; Medicare levy thresholds 2025–26',
    'income:GB': 'HMRC rates and allowances 2026–27', 'pay:GB': 'HMRC rates and allowances 2026–27',
    'income:IN': 'Income-tax Act slabs, FY 2026–27', 'pay:IN': 'Income-tax Act slabs, FY 2026–27',
    'income:*': 'The tax bands you enter', 'pay:*': 'The tax bands you enter' },
  'retirement-calculators': 'SSA: 2026 wage base and PIA bend points; IRS Uniform Lifetime Table (RMDs)',
  'money-tools': { _: FORMULA, currency: 'European Central Bank reference rates, fetched live' },
  'home-finance': 'Standard loan amortisation formula; you supply the rate and costs',
  'auto-finance': 'Standard loan and lease formulas; you supply the rate and fees',
  'finance-calculators': 'Time value of money formulas',
  'debt-calculators': 'Standard amortisation formulas; you supply the rates',
  'business-calculators': FORMULA, 'ad-metrics': FORMULA, 'work-pay-calculators': FORMULA,
  'document-generator': 'Your own details; nothing is looked up', 'podcast-feed-and-invoice': 'Your own details; nothing is looked up',
  // chemistryFlow
  'periodic-table': 'IUPAC standard atomic weights (2021); NIST ASD ionisation energies; CRC Handbook melting and boiling points; CAS numbers: CAS Common Chemistry',
  'formula-directory': 'Formulas and molar masses: PubChem; CAS numbers: CAS Common Chemistry; hazard labels: EU CLP Annex VI or ECHA C&L notifications, via PubChem',
  'stoichiometry-tools': 'IUPAC standard atomic weights (2021)',
  'solutions-lab': 'IUPAC standard atomic weights (2021); standard dilution formulas',
  'acids-titration': 'pKa values: CRC Handbook of Chemistry and Physics',
  'physical-chemistry': 'Constants: CODATA 2022 (NIST)',
  'atoms-ions-complexes': 'IUPAC atomic weights; NIST ASD ionisation energies',
  'analysis-spectroscopy': 'Ksp values: CRC Handbook of Chemistry and Physics; constants: CODATA 2022',
  'organic-lab': 'Standard organic chemistry references', 'chromatography-lab': FORMULA,
  'molecule-studio': 'IUPAC atomic weights', 'mechanism-animator': 'Standard organic chemistry references',
  'plot-studio': 'Your own data', 'lab-timer': 'Your own timings', 'lab-notebook': 'Your own notes',
  // hardwareFlow
  'digital-embedded': 'CRC parameters: the CRC RevEng catalogue; floats: IEEE 754-2019',
  'circuit-design': 'Ohm’s and Kirchhoff’s laws; standard circuit formulas',
  'components-wiring': 'Preferred values: IEC 60063 (E-series); colour code: IEC 60062; wire gauge: ASTM B258',
  'power-batteries': FORMULA, 'rf-signals': 'Standard RF formulas; speed of light: CODATA 2022',
  'pc-hardware': FORMULA,
  'hardware-reference': 'USB Type-C: USB-IF Type-C specification; Raspberry Pi: raspberrypi.com documentation; RJ45: TIA-568',
  'bus-protocol-simulators': 'I²C, SPI and UART timing from the protocol specifications',
};
/** A tool's source line; a screen's line wins over the tool's, and a country's (for tax rules) over the screen's. */
export function sourceFor(tool: string, mode?: string, country?: string): string {
  const s = SOURCES[tool]; if (!s) return FORMULA;
  if (typeof s === 'string') return s;
  if (mode && country) { const c = s[`${mode}:${country}`] ?? (s[`${mode}:US`] !== undefined ? s[`${mode}:*`] : undefined); if (c) return c; }
  return (mode && s[mode]) || s._ || FORMULA;
}

/** Each app's reference data, listed in Settings › Advanced with the date it was last checked. */
export const APP_DATA: Partial<Record<ToolCategory, string[]>> = {
  units: ['Unit factors: NIST SP 811 and the SI Brochure (BIPM, 9th ed.)', 'Sizes: ISO 8653 (rings) and ISO 216 (paper)'],
  business: ['US federal tax 2025–2027: IRS', 'Australia 2025–26 and 2026–27: ATO', 'UK 2026–27: HMRC', 'India FY 2026–27: Income-tax Act', 'Social Security 2026: SSA'],
  chemistry: ['Atomic weights: IUPAC 2021', 'Ionisation energies: NIST ASD', 'Melting, boiling and Ksp: CRC Handbook', 'Constants: CODATA 2022', 'CAS numbers: CAS Common Chemistry, via PubChem', 'Hazard labels: EU CLP Annex VI or ECHA C&L notifications, via PubChem'],
  hardware: ['E-series: IEC 60063', 'Wire gauge: ASTM B258', 'CRC catalogue: CRC RevEng', 'USB Type-C: USB-IF'],
};

/** Each app's extras in Professional mode, listed under the switch. */
export const APP_EXTRAS: Partial<Record<ToolCategory, string[]>> = {
  units: ['Batch conversion: turn it on above to convert a list of values at once', 'Custom units: add your own unit to any converter'],
  business: ['Tax year picker on the income tax calculator', 'Side-by-side scenarios: keep one result and compare', 'A reminder that results are general information'],
  chemistry: ['Uncertainty (±) on atomic masses and molar masses', 'Isotope abundances (as percentages) on each element', 'CAS numbers for elements and compounds, checked against CAS Common Chemistry', 'GHS hazard labels from the EU harmonised list or ECHA notifications'],
  hardware: ['Tolerance ranges on resistor, divider and timing results'],
};
