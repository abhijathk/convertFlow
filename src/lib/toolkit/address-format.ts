// Postal address layout and business ID labels per country, for invoices and other business documents.
// Each country says what its fields are called (Suburb, Postcode, PIN code…) and how the lines are put together.

export interface Party {
  name: string; company?: string; line1: string; line2?: string;
  city: string; region?: string; postcode?: string; country: string;
  email?: string; phone?: string; taxId?: string;
}

type Layout = 'city-region-post' | 'city-post' | 'post-city' | 'city\npost' | 'city-post\nregion' | 'post\nregion-city' | 'city-region\npost' | 'post-city-region';
export interface AddressFormat {
  city: string; region?: string; postcode?: string; taxId: string; layout: Layout;
  /** Postcode printed in capitals (UK, Canada). */ upper?: boolean;
}

const DEFAULT: AddressFormat = { city: 'City', region: 'State / region', postcode: 'Postal code', taxId: 'Tax ID', layout: 'city-region-post' };
const EU = (taxId = 'VAT number'): AddressFormat => ({ city: 'City', postcode: 'Postcode', taxId, layout: 'post-city' });

export const ADDRESS_FORMATS: Record<string, AddressFormat> = {
  US: { city: 'City', region: 'State', postcode: 'ZIP code', taxId: 'EIN / Tax ID', layout: 'city-region-post' },
  CA: { city: 'City', region: 'Province', postcode: 'Postal code', taxId: 'GST/HST number', layout: 'city-region-post', upper: true },
  GB: { city: 'Town / city', postcode: 'Postcode', taxId: 'VAT number', layout: 'city\npost', upper: true },
  IE: { city: 'Town / city', region: 'County', postcode: 'Eircode', taxId: 'VAT number', layout: 'city-region\npost', upper: true },
  AU: { city: 'Suburb', region: 'State', postcode: 'Postcode', taxId: 'ABN', layout: 'city-region-post' },
  NZ: { city: 'Town / city', postcode: 'Postcode', taxId: 'GST number', layout: 'city-post' },
  IN: { city: 'City', region: 'State', postcode: 'PIN code', taxId: 'GSTIN', layout: 'city-post\nregion' },
  SG: { city: 'City', postcode: 'Postal code', taxId: 'GST reg. no.', layout: 'city-post' },
  AE: { city: 'City', region: 'Emirate', taxId: 'TRN', layout: 'city-region-post' },
  ZA: { city: 'City', region: 'Province', postcode: 'Postal code', taxId: 'VAT number', layout: 'city-region\npost' },
  JP: { city: 'City', region: 'Prefecture', postcode: 'Postal code', taxId: 'Registration number', layout: 'post\nregion-city' },
  BR: { city: 'City', region: 'State', postcode: 'CEP', taxId: 'CNPJ / CPF', layout: 'city-region\npost' },
  MX: { city: 'City', region: 'State', postcode: 'Postal code', taxId: 'RFC', layout: 'post-city-region' },
  CN: { city: 'City', region: 'Province', postcode: 'Postal code', taxId: 'Tax ID', layout: 'city-region-post' },
  DE: EU('VAT ID (USt-IdNr.)'), AT: EU('UID'), CH: EU('VAT number (UID)'), FR: EU('VAT number (TVA)'), BE: EU(), NL: EU('VAT number (btw)'), LU: EU(),
  IT: { city: 'City', region: 'Province', postcode: 'CAP', taxId: 'Partita IVA', layout: 'post-city-region' },
  ES: { city: 'City', region: 'Province', postcode: 'Postcode', taxId: 'NIF / VAT number', layout: 'post-city-region' },
  PT: EU('NIF'), DK: EU('CVR / VAT number'), SE: EU('VAT number (momsreg.nr)'), NO: EU('Org. number (MVA)'), FI: EU('VAT number (ALV)'), PL: EU('NIP'), CZ: EU('DIČ'),
};

export const addressFormat = (country: string): AddressFormat => ADDRESS_FORMATS[country] ?? DEFAULT;

/** The address lines as they are written in the party's country. Blank fields are left out. */
export function formatAddress(p: Party, countryName = ''): string[] {
  const f = addressFormat(p.country), j = (...xs: (string | undefined)[]) => xs.map(x => (x ?? '').trim()).filter(Boolean).join(' ');
  const pc = f.upper ? (p.postcode ?? '').toUpperCase() : p.postcode ?? '', city = p.city ?? '', reg = p.region ?? '';
  const tail: Record<Layout, string[]> = {
    'city-region-post': [j(city + (reg || pc ? (reg ? ',' : '') : ''), reg, pc)],
    'city-post': [j(city, pc)],
    'post-city': [j(pc, city)],
    'city\npost': [city, pc],
    'city-post\nregion': [j(city, pc ? '- ' + pc : ''), reg],
    'post\nregion-city': [pc ? '〒' + pc : '', j(reg, city)],
    'city-region\npost': [j(city + (reg ? ',' : ''), reg), pc],
    'post-city-region': [j(pc, city + (reg ? ',' : ''), reg)],
  };
  // a blank part never leaves a stray comma or dash (", NSW", "- 400001")
  return [p.line1, p.line2, ...tail[f.layout], countryName].map(x => (x ?? '').trim().replace(/^[,\-]\s*/, '').replace(/,$/, '')).filter(Boolean);
}

/** The whole block printed for a party: name, company, address, then contact and tax details. */
export function partyLines(p: Party, countryName = ''): string[] {
  const f = addressFormat(p.country);
  return [p.name, p.company, ...formatAddress(p, countryName), p.email, p.phone, p.taxId ? `${f.taxId}: ${p.taxId}` : '']
    .map(x => (x ?? '').trim()).filter(Boolean);
}

/** Turns the old free-text block (one field per line) into a party, so saved documents keep working. */
export function partyFromText(text: string, country: string): Party {
  const l = text.split('\n').map(x => x.trim()).filter(Boolean);
  return { name: l[0] ?? '', line1: l[1] ?? '', line2: l.slice(2, -1).join(', '), city: l.length > 2 ? l[l.length - 1] : '', country };
}
