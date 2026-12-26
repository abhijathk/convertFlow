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

/** The address fields in the order people in that country write them, with an example for each. */
export function addressFields(country: string): { key: 'line1' | 'line2' | 'city' | 'region' | 'postcode'; label: string; example?: string }[] {
  const f = addressFormat(country), ex = POSTCODE_EXAMPLES[country];
  const line = [{ key: 'line1' as const, label: country === 'JP' ? 'Street address, building' : 'Street address' }, { key: 'line2' as const, label: 'Apartment, suite, unit (optional)' }];
  const city = { key: 'city' as const, label: f.city }, region = f.region ? [{ key: 'region' as const, label: f.region }] : [], post = f.postcode ? [{ key: 'postcode' as const, label: f.postcode, example: ex }] : [];
  if (f.layout === 'post\nregion-city') return [...post, ...region, city, ...line];
  if (f.layout === 'post-city' || f.layout === 'post-city-region') return [...line, ...post, city, ...region];
  return [...line, city, ...region, ...post];
}
const POSTCODE_EXAMPLES: Record<string, string> = { US: '94105', CA: 'K1A 0B1', GB: 'SW1A 1AA', IE: 'D02 X285', AU: '2000', NZ: '6011', IN: '400001', SG: '018956', ZA: '8001', JP: '100-0001', BR: '01310-100', MX: '06600', DE: '10115', FR: '75001', IT: '00184', ES: '28013', NL: '1012 AB', SE: '111 22', PL: '00-001' };
const POSTCODE_RULES: Record<string, RegExp> = { US: /^\d{5}(-\d{4})?$/, CA: /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i, GB: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i, AU: /^\d{4}$/, NZ: /^\d{4}$/, IN: /^\d{6}$/, SG: /^\d{6}$/, JP: /^\d{3}-?\d{4}$/, DE: /^\d{5}$/, FR: /^\d{5}$/, IT: /^\d{5}$/, ES: /^\d{5}$/, NL: /^\d{4} ?[A-Z]{2}$/i, BR: /^\d{5}-?\d{3}$/, MX: /^\d{5}$/, ZA: /^\d{4}$/ };
/** False only when the country has a known postcode format and this one does not match it. */
export const postcodeOk = (country: string, pc?: string) => !pc?.trim() || !POSTCODE_RULES[country] || POSTCODE_RULES[country].test(pc.trim());
/** Provinces/states to choose from where the list is short and fixed. */
export const REGION_CHOICES: Record<string, string[]> = {
  CA: ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'],
  AE: ['Abu Dhabi', 'Ajman', 'Dubai', 'Fujairah', 'Ras Al Khaimah', 'Sharjah', 'Umm Al Quwain'],
};
