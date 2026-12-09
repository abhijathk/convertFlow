// Countries with their currency, locale, time zones and standard consumption-tax rate. Names, symbols, number/date/time
// formats come from the browser's Intl data, so they follow each country's own conventions.
// Format per line: ISO code | currency | locale | time zones (comma separated) | tax name:standard rate (blank = varies / unknown)
const RAW = `
AF|AFN|fa-AF|Asia/Kabul|
AL|ALL|sq-AL|Europe/Tirane|VAT:20
DZ|DZD|ar-DZ|Africa/Algiers|VAT:19
AD|EUR|ca-AD|Europe/Andorra|IGI:4.5
AO|AOA|pt-AO|Africa/Luanda|VAT:14
AR|ARS|es-AR|America/Argentina/Buenos_Aires|VAT:21
AM|AMD|hy-AM|Asia/Yerevan|VAT:20
AU|AUD|en-AU|Australia/Sydney,Australia/Perth,Australia/Adelaide,Australia/Brisbane|GST:10
AT|EUR|de-AT|Europe/Vienna|VAT:20
AZ|AZN|az-AZ|Asia/Baku|VAT:18
BS|BSD|en-BS|America/Nassau|VAT:10
BH|BHD|ar-BH|Asia/Bahrain|VAT:10
BD|BDT|bn-BD|Asia/Dhaka|VAT:15
BB|BBD|en-BB|America/Barbados|VAT:17.5
BY|BYN|be-BY|Europe/Minsk|VAT:20
BE|EUR|nl-BE|Europe/Brussels|VAT:21
BZ|BZD|en-BZ|America/Belize|GST:12.5
BJ|XOF|fr-BJ|Africa/Porto-Novo|VAT:18
BT|BTN|dz-BT|Asia/Thimphu|
BO|BOB|es-BO|America/La_Paz|VAT:13
BA|BAM|bs-BA|Europe/Sarajevo|VAT:17
BW|BWP|en-BW|Africa/Gaborone|VAT:14
BR|BRL|pt-BR|America/Sao_Paulo,America/Manaus,America/Fortaleza|
BN|BND|ms-BN|Asia/Brunei|
BG|BGN|bg-BG|Europe/Sofia|VAT:20
BF|XOF|fr-BF|Africa/Ouagadougou|VAT:18
BI|BIF|fr-BI|Africa/Bujumbura|VAT:18
KH|KHR|km-KH|Asia/Phnom_Penh|VAT:10
CM|XAF|fr-CM|Africa/Douala|VAT:19.25
CA|CAD|en-CA|America/Toronto,America/Vancouver,America/Edmonton,America/Winnipeg,America/Halifax,America/St_Johns|GST:5
CV|CVE|pt-CV|Atlantic/Cape_Verde|VAT:15
CF|XAF|fr-CF|Africa/Bangui|
TD|XAF|fr-TD|Africa/Ndjamena|
CL|CLP|es-CL|America/Santiago|VAT:19
CN|CNY|zh-CN|Asia/Shanghai|VAT:13
CO|COP|es-CO|America/Bogota|VAT:19
KM|KMF|ar-KM|Indian/Comoro|
CG|XAF|fr-CG|Africa/Brazzaville|
CD|CDF|fr-CD|Africa/Kinshasa,Africa/Lubumbashi|
CR|CRC|es-CR|America/Costa_Rica|VAT:13
CI|XOF|fr-CI|Africa/Abidjan|VAT:18
HR|EUR|hr-HR|Europe/Zagreb|VAT:25
CU|CUP|es-CU|America/Havana|
CY|EUR|el-CY|Asia/Nicosia|VAT:19
CZ|CZK|cs-CZ|Europe/Prague|VAT:21
DK|DKK|da-DK|Europe/Copenhagen|VAT:25
DJ|DJF|fr-DJ|Africa/Djibouti|
DO|DOP|es-DO|America/Santo_Domingo|ITBIS:18
EC|USD|es-EC|America/Guayaquil|VAT:15
EG|EGP|ar-EG|Africa/Cairo|VAT:14
SV|USD|es-SV|America/El_Salvador|VAT:13
GQ|XAF|es-GQ|Africa/Malabo|
ER|ERN|ti-ER|Africa/Asmara|
EE|EUR|et-EE|Europe/Tallinn|VAT:24
SZ|SZL|en-SZ|Africa/Mbabane|
ET|ETB|am-ET|Africa/Addis_Ababa|VAT:15
FJ|FJD|en-FJ|Pacific/Fiji|VAT:15
FI|EUR|fi-FI|Europe/Helsinki|VAT:25.5
FR|EUR|fr-FR|Europe/Paris|VAT:20
GA|XAF|fr-GA|Africa/Libreville|VAT:18
GM|GMD|en-GM|Africa/Banjul|
GE|GEL|ka-GE|Asia/Tbilisi|VAT:18
DE|EUR|de-DE|Europe/Berlin|VAT:19
GH|GHS|en-GH|Africa/Accra|VAT:15
GR|EUR|el-GR|Europe/Athens|VAT:24
GT|GTQ|es-GT|America/Guatemala|VAT:12
GN|GNF|fr-GN|Africa/Conakry|
GW|XOF|pt-GW|Africa/Bissau|
GY|GYD|en-GY|America/Guyana|VAT:14
HT|HTG|fr-HT|America/Port-au-Prince|
HN|HNL|es-HN|America/Tegucigalpa|
HK|HKD|zh-HK|Asia/Hong_Kong|
HU|HUF|hu-HU|Europe/Budapest|VAT:27
IS|ISK|is-IS|Atlantic/Reykjavik|VAT:24
IN|INR|en-IN|Asia/Kolkata|GST:18
ID|IDR|id-ID|Asia/Jakarta,Asia/Makassar,Asia/Jayapura|VAT:11
IR|IRR|fa-IR|Asia/Tehran|VAT:10
IQ|IQD|ar-IQ|Asia/Baghdad|
IE|EUR|en-IE|Europe/Dublin|VAT:23
IL|ILS|he-IL|Asia/Jerusalem|VAT:18
IT|EUR|it-IT|Europe/Rome|VAT:22
JM|JMD|en-JM|America/Jamaica|GCT:15
JP|JPY|ja-JP|Asia/Tokyo|:10
JO|JOD|ar-JO|Asia/Amman|VAT:16
KZ|KZT|kk-KZ|Asia/Almaty,Asia/Aqtau|
KE|KES|en-KE|Africa/Nairobi|VAT:16
KI|AUD|en-KI|Pacific/Tarawa|
KW|KWD|ar-KW|Asia/Kuwait|
KG|KGS|ky-KG|Asia/Bishkek|VAT:12
LA|LAK|lo-LA|Asia/Vientiane|VAT:10
LV|EUR|lv-LV|Europe/Riga|VAT:21
LB|LBP|ar-LB|Asia/Beirut|VAT:11
LS|LSL|en-LS|Africa/Maseru|
LR|LRD|en-LR|Africa/Monrovia|
LY|LYD|ar-LY|Africa/Tripoli|
LI|CHF|de-LI|Europe/Vaduz|VAT:8.1
LT|EUR|lt-LT|Europe/Vilnius|VAT:21
LU|EUR|fr-LU|Europe/Luxembourg|VAT:17
MO|MOP|zh-MO|Asia/Macau|
MG|MGA|fr-MG|Indian/Antananarivo|VAT:20
MW|MWK|en-MW|Africa/Blantyre|VAT:16.5
MY|MYR|ms-MY|Asia/Kuala_Lumpur|SST:8
MV|MVR|dv-MV|Indian/Maldives|GST:8
ML|XOF|fr-ML|Africa/Bamako|VAT:18
MT|EUR|mt-MT|Europe/Malta|VAT:18
MR|MRU|ar-MR|Africa/Nouakchott|
MU|MUR|en-MU|Indian/Mauritius|VAT:15
MX|MXN|es-MX|America/Mexico_City,America/Tijuana,America/Cancun|IVA:16
MD|MDL|ro-MD|Europe/Chisinau|VAT:20
MC|EUR|fr-MC|Europe/Monaco|VAT:20
MN|MNT|mn-MN|Asia/Ulaanbaatar|VAT:10
ME|EUR|sr-ME|Europe/Podgorica|VAT:21
MA|MAD|ar-MA|Africa/Casablanca|VAT:20
MZ|MZN|pt-MZ|Africa/Maputo|VAT:16
MM|MMK|my-MM|Asia/Yangon|
NA|NAD|en-NA|Africa/Windhoek|VAT:15
NP|NPR|ne-NP|Asia/Kathmandu|VAT:13
NL|EUR|nl-NL|Europe/Amsterdam|VAT:21
NZ|NZD|en-NZ|Pacific/Auckland|GST:15
NI|NIO|es-NI|America/Managua|VAT:15
NE|XOF|fr-NE|Africa/Niamey|
NG|NGN|en-NG|Africa/Lagos|VAT:7.5
KP|KPW|ko-KP|Asia/Pyongyang|
MK|MKD|mk-MK|Europe/Skopje|VAT:18
NO|NOK|nb-NO|Europe/Oslo|VAT:25
OM|OMR|ar-OM|Asia/Muscat|VAT:5
PK|PKR|ur-PK|Asia/Karachi|GST:18
PA|PAB|es-PA|America/Panama|ITBMS:7
PG|PGK|en-PG|Pacific/Port_Moresby|GST:10
PY|PYG|es-PY|America/Asuncion|VAT:10
PE|PEN|es-PE|America/Lima|IGV:18
PH|PHP|en-PH|Asia/Manila|VAT:12
PL|PLN|pl-PL|Europe/Warsaw|VAT:23
PT|EUR|pt-PT|Europe/Lisbon|VAT:23
QA|QAR|ar-QA|Asia/Qatar|
RO|RON|ro-RO|Europe/Bucharest|VAT:21
RU|RUB|ru-RU|Europe/Moscow,Asia/Yekaterinburg,Asia/Novosibirsk,Asia/Vladivostok|
RW|RWF|rw-RW|Africa/Kigali|VAT:18
WS|WST|en-WS|Pacific/Apia|VAGST:15
SM|EUR|it-SM|Europe/San_Marino|
SA|SAR|ar-SA|Asia/Riyadh|VAT:15
SN|XOF|fr-SN|Africa/Dakar|VAT:18
RS|RSD|sr-RS|Europe/Belgrade|VAT:20
SC|SCR|en-SC|Indian/Mahe|VAT:15
SL|SLE|en-SL|Africa/Freetown|GST:15
SG|SGD|en-SG|Asia/Singapore|GST:9
SK|EUR|sk-SK|Europe/Bratislava|VAT:23
SI|EUR|sl-SI|Europe/Ljubljana|VAT:22
SB|SBD|en-SB|Pacific/Guadalcanal|
SO|SOS|so-SO|Africa/Mogadishu|
ZA|ZAR|en-ZA|Africa/Johannesburg|VAT:15
KR|KRW|ko-KR|Asia/Seoul|VAT:10
SS|SSP|en-SS|Africa/Juba|
ES|EUR|es-ES|Europe/Madrid,Atlantic/Canary|VAT:21
LK|LKR|si-LK|Asia/Colombo|VAT:18
SD|SDG|ar-SD|Africa/Khartoum|
SR|SRD|nl-SR|America/Paramaribo|VAT:10
SE|SEK|sv-SE|Europe/Stockholm|VAT:25
CH|CHF|de-CH|Europe/Zurich|VAT:8.1
SY|SYP|ar-SY|Asia/Damascus|
TW|TWD|zh-TW|Asia/Taipei|VAT:5
TJ|TJS|tg-TJ|Asia/Dushanbe|VAT:15
TZ|TZS|sw-TZ|Africa/Dar_es_Salaam|VAT:18
TH|THB|th-TH|Asia/Bangkok|VAT:7
TL|USD|pt-TL|Asia/Dili|
TG|XOF|fr-TG|Africa/Lome|VAT:18
TO|TOP|to-TO|Pacific/Tongatapu|
TT|TTD|en-TT|America/Port_of_Spain|VAT:12.5
TN|TND|ar-TN|Africa/Tunis|VAT:19
TR|TRY|tr-TR|Europe/Istanbul|VAT:20
TM|TMT|tk-TM|Asia/Ashgabat|
UG|UGX|en-UG|Africa/Kampala|VAT:18
UA|UAH|uk-UA|Europe/Kyiv|VAT:20
AE|AED|ar-AE|Asia/Dubai|VAT:5
GB|GBP|en-GB|Europe/London|VAT:20
US|USD|en-US|America/New_York,America/Chicago,America/Denver,America/Los_Angeles,America/Anchorage,Pacific/Honolulu|
UY|UYU|es-UY|America/Montevideo|VAT:22
UZ|UZS|uz-UZ|Asia/Tashkent|VAT:12
VU|VUV|bi-VU|Pacific/Efate|VAT:15
VA|EUR|it-VA|Europe/Vatican|
VE|VES|es-VE|America/Caracas|VAT:16
VN|VND|vi-VN|Asia/Ho_Chi_Minh|
YE|YER|ar-YE|Asia/Aden|
ZM|ZMW|en-ZM|Africa/Lusaka|VAT:16
ZW|USD|en-ZW|Africa/Harare|VAT:15
PS|ILS|ar-PS|Asia/Gaza|
XK|EUR|sq-XK|Europe/Belgrade|VAT:18
PR|USD|es-PR|America/Puerto_Rico|IVU:11.5
GL|DKK|kl-GL|America/Nuuk|
FO|DKK|fo-FO|Atlantic/Faroe|VAT:25
`;
export interface Country { code: string; name: string; cur: string; loc: string; tz: string[]; tax?: { name: string; rate: number } }
const dn = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
export const COUNTRIES: Country[] = RAW.trim().split('\n').map(l => {
  const [code, cur, loc, tz, tax] = l.split('|'), [tn, tr] = (tax ?? '').split(':');
  return { code, cur, loc, tz: tz.split(','), name: dn?.of(code) ?? code, tax: tr ? { name: tn || 'VAT', rate: Number(tr) } : undefined };
}).sort((a, b) => a.name.localeCompare(b.name));
export const COUNTRY_CHOICES: { value: string; label: string }[] = COUNTRIES.map(c => ({ value: c.code, label: c.name }));
export const getCountry = (code: string): Country => COUNTRIES.find(c => c.code === code) ?? COUNTRIES.find(c => c.code === 'US')!;

/** Best guess of the visitor's country from the browser's language and time zone. */
export function detectCountry(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, byTz = COUNTRIES.find(c => c.tz.includes(tz)); if (byTz) return byTz.code;
    const m = (navigator.language || '').match(/-([A-Za-z]{2})$/); if (m && COUNTRIES.some(c => c.code === m[1].toUpperCase())) return m[1].toUpperCase();
  } catch { /* SSR or restricted */ }
  return 'US';
}

// ── Current region (set before each tool run) ───────────────────────────
const KEY = 'dataprep:region';
let current = 'US';
export function initRegion(): string { try { const s = localStorage.getItem(KEY); current = s && COUNTRIES.some(c => c.code === s) ? s : detectCountry(); } catch { current = detectCountry(); } return current; }
export function setRegion(code: string, persist = false) { if (COUNTRIES.some(c => c.code === code)) { current = code; if (persist) { try { localStorage.setItem(KEY, code); } catch { /* ignore */ } } } }
export const region = (): Country => getCountry(current);

const nf = new Map<string, Intl.NumberFormat>();
function numberFormat(loc: string, cur: string, d: number, style: 'currency' | 'decimal' = 'currency') {
  const k = `${loc}|${cur}|${d}|${style}`; let f = nf.get(k);
  if (!f) { try { f = new Intl.NumberFormat(loc, { ...(style === 'currency' ? { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' as const } : {}), minimumFractionDigits: d, maximumFractionDigits: d }); } catch { f = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); } nf.set(k, f); }
  return f;
}
/** Money in the current country's currency and number style. Currencies without minor units (JPY, KRW…) drop decimals. */
export function formatMoney(v: number, d = 2, c: Country = region()): string {
  if (!Number.isFinite(v)) return '—'; const zero = ['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX', 'PYG', 'XAF', 'XOF', 'RWF', 'BIF', 'GNF', 'KMF', 'DJF', 'VUV'].includes(c.cur); return numberFormat(c.loc, c.cur, zero ? 0 : d).format(v);
}
export const formatPlain = (v: number, d = 2, c: Country = region()) => (Number.isFinite(v) ? numberFormat(c.loc, c.cur, d, 'decimal').format(v) : '—');
export function currencySymbol(c: Country = region()): string { try { return new Intl.NumberFormat(c.loc, { style: 'currency', currency: c.cur, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find(p => p.type === 'currency')?.value ?? c.cur; } catch { return c.cur; } }
export const uses12h = (c: Country = region()) => new Intl.DateTimeFormat(c.loc, { hour: 'numeric' }).resolvedOptions().hour12 === true;
/** e.g. “DD/MM/YYYY” for the country. */
export function datePattern(c: Country = region()): string { return new Intl.DateTimeFormat(c.loc, { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(2031, 10, 22)).map(p => (p.type === 'day' ? 'DD' : p.type === 'month' ? 'MM' : p.type === 'year' ? 'YYYY' : p.value)).join(''); }
export const formatDate = (d: Date, c: Country = region(), o: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' }) => new Intl.DateTimeFormat(c.loc, o).format(d);
export const formatDateTime = (d: Date, tz: string | undefined, c: Country = region(), o: Intl.DateTimeFormatOptions = {}) => new Intl.DateTimeFormat(c.loc, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', ...o, timeZone: tz }).format(d);
/** Replace {cur} {code} {tax} {taxrate} tokens in labels with the current country's values. */
export function localise(s: string, c: Country = region()): string {
  if (!s.includes('{')) return s; return s.replace(/\{cur\}/g, currencySymbol(c)).replace(/\{code\}/g, c.cur).replace(/\{tax\}/g, c.tax?.name ?? 'Sales tax').replace(/\{taxrate\}/g, c.tax ? String(c.tax.rate) : '—').replace(/\{country\}/g, c.name).replace(/\{datefmt\}/g, datePattern(c));
}
