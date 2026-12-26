// Country tax rules for Accounts. India (GST split into CGST + SGST/UTGST within a state, IGST between states,
// exports zero-rated), Australia (10% GST, GST-free exports) and the US (destination sales tax by state, exempt
// customers and non-taxable items). Every other country uses one VAT/GST rate per line.
import type { Item, TaxRate } from './model';

export type Regime = 'in-gst' | 'au-gst' | 'us-sales' | 'vat';
export const regimeOf = (country: string): Regime => (country === 'IN' ? 'in-gst' : country === 'AU' ? 'au-gst' : country === 'US' ? 'us-sales' : 'vat');

export interface TaxContext { regime: Regime; companyCountry: string; companyRegion?: string; customerCountry?: string; customerRegion?: string; exempt?: boolean; items?: Item[] }
/** One tax on one line. `key` groups the same tax on an invoice; `ledger` is the account it is owed to. */
export interface TaxPart { key: string; name: string; ledger: string; kind: 'cgst' | 'sgst' | 'utgst' | 'igst' | 'gst' | 'sales' | 'vat'; rate: number; amount: number }

const round = (x: number, dp: number) => { const f = 10 ** dp; return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f; };
const pct = (n: number) => +n.toFixed(4);

// ── India ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** States and union territories with their GST state codes (the first two digits of a GSTIN). */
export const IN_STATES: { code: string; name: string; ut?: boolean }[] = [
  { code: '01', name: 'Jammu and Kashmir' }, { code: '02', name: 'Himachal Pradesh' }, { code: '03', name: 'Punjab' }, { code: '04', name: 'Chandigarh', ut: true },
  { code: '05', name: 'Uttarakhand' }, { code: '06', name: 'Haryana' }, { code: '07', name: 'Delhi' }, { code: '08', name: 'Rajasthan' }, { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' }, { code: '11', name: 'Sikkim' }, { code: '12', name: 'Arunachal Pradesh' }, { code: '13', name: 'Nagaland' }, { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' }, { code: '16', name: 'Tripura' }, { code: '17', name: 'Meghalaya' }, { code: '18', name: 'Assam' }, { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' }, { code: '21', name: 'Odisha' }, { code: '22', name: 'Chhattisgarh' }, { code: '23', name: 'Madhya Pradesh' }, { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu', ut: true }, { code: '27', name: 'Maharashtra' }, { code: '29', name: 'Karnataka' }, { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep', ut: true }, { code: '32', name: 'Kerala' }, { code: '33', name: 'Tamil Nadu' }, { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands', ut: true }, { code: '36', name: 'Telangana' }, { code: '37', name: 'Andhra Pradesh' }, { code: '38', name: 'Ladakh', ut: true },
  { code: '97', name: 'Other Territory', ut: true },
];
/** A state written as a code ("27") or a name ("Maharashtra") → its GST code. */
export function inStateCode(s?: string): string | undefined {
  const v = (s ?? '').trim().toLowerCase(); if (!v) return undefined;
  return IN_STATES.find(x => x.code === v.padStart(2, '0') || x.name.toLowerCase() === v)?.code;
}
export const inStateLabel = (s?: string) => { const c = inStateCode(s); const st = IN_STATES.find(x => x.code === c); return st ? `${st.code}-${st.name}` : (s ?? ''); };
/** GST slabs after the September 2025 rationalisation (nil, 5%, 18% and 40%); companies can add others. */
export const IN_GST_SLABS = [0, 5, 18, 40];

const B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** A GSTIN: state code, PAN, entity number, Z and a base-36 check character. */
export function validGstin(g: string): boolean {
  const v = g.trim().toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v) || !IN_STATES.some(s => s.code === v.slice(0, 2))) return false;
  let sum = 0; for (let i = 0; i < 14; i++) { const p = B36.indexOf(v[i]) * (i % 2 ? 2 : 1); sum += Math.floor(p / 36) + (p % 36); }
  return B36[(36 - (sum % 36)) % 36] === v[14];
}

// ── Australia ──────────────────────────────────────────────────────────────────────────────────────────────────────
export const AU_STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];
/** An ABN: 11 digits that pass the ATO weighted check. */
export function validAbn(a: string): boolean {
  const d = a.replace(/\s/g, ''); if (!/^\d{11}$/.test(d)) return false;
  const w = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  return [...d].reduce((s, ch, i) => s + (Number(ch) - (i === 0 ? 1 : 0)) * w[i], 0) % 89 === 0;
}
/** A tax invoice for a sale of A$1,000 or more must show the buyer's identity or ABN. */
export const AU_BUYER_ABN_FROM = 1000;

// ── United States ──────────────────────────────────────────────────────────────────────────────────────────────
/** Statewide base sales tax rates (%). Cities and counties add their own; the company enters its combined rates. */
export const US_STATES: { code: string; name: string; rate: number }[] = [
  ['AL', 'Alabama', 4], ['AK', 'Alaska', 0], ['AZ', 'Arizona', 5.6], ['AR', 'Arkansas', 6.5], ['CA', 'California', 7.25], ['CO', 'Colorado', 2.9],
  ['CT', 'Connecticut', 6.35], ['DE', 'Delaware', 0], ['DC', 'District of Columbia', 6], ['FL', 'Florida', 6], ['GA', 'Georgia', 4], ['HI', 'Hawaii', 4],
  ['ID', 'Idaho', 6], ['IL', 'Illinois', 6.25], ['IN', 'Indiana', 7], ['IA', 'Iowa', 6], ['KS', 'Kansas', 6.5], ['KY', 'Kentucky', 6], ['LA', 'Louisiana', 5],
  ['ME', 'Maine', 5.5], ['MD', 'Maryland', 6], ['MA', 'Massachusetts', 6.25], ['MI', 'Michigan', 6], ['MN', 'Minnesota', 6.875], ['MS', 'Mississippi', 7],
  ['MO', 'Missouri', 4.225], ['MT', 'Montana', 0], ['NE', 'Nebraska', 5.5], ['NV', 'Nevada', 6.85], ['NH', 'New Hampshire', 0], ['NJ', 'New Jersey', 6.625],
  ['NM', 'New Mexico', 4.875], ['NY', 'New York', 4], ['NC', 'North Carolina', 4.75], ['ND', 'North Dakota', 5], ['OH', 'Ohio', 5.75], ['OK', 'Oklahoma', 4.5],
  ['OR', 'Oregon', 0], ['PA', 'Pennsylvania', 6], ['RI', 'Rhode Island', 7], ['SC', 'South Carolina', 6], ['SD', 'South Dakota', 4.2], ['TN', 'Tennessee', 7],
  ['TX', 'Texas', 6.25], ['UT', 'Utah', 6.1], ['VT', 'Vermont', 6], ['VA', 'Virginia', 5.3], ['WA', 'Washington', 6.5], ['WV', 'West Virginia', 6],
  ['WI', 'Wisconsin', 5], ['WY', 'Wyoming', 4],
].map(([code, name, rate]) => ({ code: code as string, name: name as string, rate: rate as number }));
export const usState = (s?: string) => { const v = (s ?? '').trim().toLowerCase(); return US_STATES.find(x => x.code.toLowerCase() === v || x.name.toLowerCase() === v); };
/** A sales tax rate for a state, ready to add to the company's rates (base rate; edit to add the local part). */
export const usRateFor = (state: string): TaxRate | undefined => { const s = usState(state); return s && { id: `us-${s.code}`, name: `${s.name} ${s.rate}%`, rate: s.rate, jurisdiction: s.code }; };
export const validEin = (e: string) => /^\d{2}-?\d{7}$/.test(e.trim());

// ── the split ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** The taxes on one line's net amount under the company's country rules. */
export function taxParts(tr: TaxRate, net: number, ctx: TaxContext, item: Item | undefined, dp = 2): TaxPart[] {
  const amt = (rate: number) => round(net * rate / 100, dp);
  switch (ctx.regime) {
    case 'in-gst': {
      if (ctx.customerCountry && ctx.customerCountry !== 'IN') return []; // export of goods or services: zero-rated
      const from = inStateCode(ctx.companyRegion), to = inStateCode(ctx.customerRegion) ?? from;
      if (from && to && from !== to) return [{ key: `igst-${tr.rate}`, name: `IGST ${pct(tr.rate)}%`, ledger: 'Output IGST', kind: 'igst', rate: tr.rate, amount: amt(tr.rate) }];
      const half = tr.rate / 2, ut = IN_STATES.find(s => s.code === from)?.ut, st = ut ? 'UTGST' : 'SGST';
      return [
        { key: `cgst-${half}`, name: `CGST ${pct(half)}%`, ledger: 'Output CGST', kind: 'cgst', rate: half, amount: amt(half) },
        { key: `${st.toLowerCase()}-${half}`, name: `${st} ${pct(half)}%`, ledger: `Output ${st}`, kind: ut ? 'utgst' : 'sgst', rate: half, amount: amt(half) },
      ];
    }
    case 'au-gst':
      if (ctx.customerCountry && ctx.customerCountry !== 'AU') return []; // exports are GST-free
      return [{ key: `gst-${tr.rate}`, name: `GST ${pct(tr.rate)}%`, ledger: 'GST collected', kind: 'gst', rate: tr.rate, amount: amt(tr.rate) }];
    case 'us-sales': {
      if (ctx.exempt || item?.taxable === false || (ctx.customerCountry && ctx.customerCountry !== 'US')) return [];
      const j = tr.jurisdiction ?? usState(ctx.customerRegion)?.code ?? tr.id;
      return [{ key: `sales-${j}-${tr.rate}`, name: `Sales tax ${pct(tr.rate)}% (${j})`, ledger: `Sales tax payable ${j}`, kind: 'sales', rate: tr.rate, amount: amt(tr.rate) }];
    }
    default:
      return [{ key: tr.id, name: tr.name, ledger: `Output ${tr.name}`, kind: 'vat', rate: tr.rate, amount: amt(tr.rate) }];
  }
}

/** The tax rates a new company starts with. */
export function defaultTaxRates(country: string, region: string | undefined, taxName: string, rate?: number): TaxRate[] {
  switch (regimeOf(country)) {
    case 'in-gst': return IN_GST_SLABS.map(r => ({ id: `gst-${r}`, name: r ? `GST ${r}%` : 'Nil rated', rate: r }));
    case 'au-gst': return [{ id: 'gst', name: 'GST 10%', rate: 10 }, { id: 'gst-free', name: 'GST-free', rate: 0 }];
    case 'us-sales': { const home = region ? usRateFor(region) : undefined; return [...(home ? [home] : []), { id: 'none', name: 'Not taxable', rate: 0 }]; }
    default: return rate ? [{ id: 'std', name: `${taxName} ${rate}%`, rate }, { id: 'zero', name: `${taxName} 0%`, rate: 0 }] : [{ id: 'zero', name: 'No tax', rate: 0 }];
  }
}

/** What the document is called: India and Australia require "Tax invoice" from registered businesses. */
export const invoiceTitle = (country: string, registered: boolean) => (registered && (country === 'IN' || country === 'AU') ? 'TAX INVOICE' : 'INVOICE');
/** The name of the business tax number in each country. */
export const taxIdName = (country: string) => ({ IN: 'GSTIN', AU: 'ABN', US: 'EIN', GB: 'VAT number', NZ: 'GST number', CA: 'GST/HST number' } as Record<string, string>)[country] ?? 'Tax ID';
