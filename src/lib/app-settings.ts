// Each Flow app's own Settings section (Units, Invoices, Lab, Electronics, Security) and what those settings change.
// The values live in app-prefs, which only the section apps set, so the website keeps its tools' own defaults.
import { getPref } from './app-prefs';
import type { Quantity } from './toolkit/units-core';
import type { ToolOpts, ToolOption } from './toolkit/types';

export type AppSettings = {
  // unitsFlow
  system: 'metric' | 'imperial'; imperial: 'us' | 'uk'; numberFormat: 'en' | 'eu' | 'space'; fractions: boolean;
  // businessFlow
  bizName: string; taxNumber: string; terms: 7 | 14 | 30; money: 'cents' | 'whole';
  // chemistryFlow
  pressureUnit: 'atm' | 'kPa' | 'bar' | 'mmHg'; molarDecimals: 2 | 3 | 4; hazards: boolean;
  // hardwareFlow
  series: 'E12' | 'E24' | 'E96'; hexStyle: '0x' | 'h' | 'plain'; wire: 'awg' | 'mm2';
  // securityFlow
  clearClip: boolean; clearAfter: 15 | 30 | 60 | 120; hideSecrets: boolean; forgetSecrets: boolean;
  pwLength: 12 | 16 | 20 | 24 | 32; pwLower: boolean; pwUpper: boolean; pwDigits: boolean; pwSymbols: boolean; pwLookalikes: boolean;
};

export const APP_DEFAULTS: AppSettings = {
  system: 'metric', imperial: 'us', numberFormat: 'en', fractions: false,
  bizName: '', taxNumber: '', terms: 14, money: 'cents',
  pressureUnit: 'kPa', molarDecimals: 2, hazards: true,
  series: 'E24', hexStyle: '0x', wire: 'mm2',
  clearClip: true, clearAfter: 30, hideSecrets: true, forgetSecrets: true,
  pwLength: 20, pwLower: true, pwUpper: true, pwDigits: true, pwSymbols: true, pwLookalikes: false,
};

export const readAppSettings = (): AppSettings => ({ ...APP_DEFAULTS, ...(getPref('app', {}) as Partial<AppSettings>) });

// ── unitsFlow ──
// Units each converter opens with: your own system first, the other one beside it.
const IMPERIAL = new Set(['mi', 'ft', 'in', 'yd', 'ft²', 'in²', 'yd²', 'ac', 'gal', 'igal', 'qt', 'pt', 'floz', 'cup', 'lb', 'oz', 'st', 'lb/ft³', 'ft³/lb', 'lb·ft²',
  'F', 'F·h/BTU', 'BTU/h·ft·F', 'BTU/ft³', 'BTU/h·ft²', 'BTU/h·ft²·F', 'BTU/lb', 'mph', 'ft/s', 'lbf', 'lbf·ft', 'psi', 'hp', 'mi/gal', 'mi/igal',
  'lb/hp·h', 'gal/hp·h', 'gal/min', 'igal/min', 'lb/h', 'lb/h·ft²', 'stick', 'ifloz', 'ipt']);
// British measures where the two imperial systems differ (gallons, pints, fluid ounces), and stone for body weight
const UK: Record<string, string> = { gal: 'igal', 'mi/gal': 'mi/igal', 'gal/min': 'igal/min', 'gal/hp·h': 'gal/hp·h', cup: 'ifloz', floz: 'ifloz', pt: 'ipt', lb: 'st' };

export function unitPair(q: Quantity, s: AppSettings): [string, string] {
  let [a, b] = q.def;
  const imp = (u: string) => IMPERIAL.has(u);
  if (s.system === 'imperial' && !imp(a) && imp(b)) [a, b] = [b, a];
  if (s.system === 'metric' && imp(a) && !imp(b)) [a, b] = [b, a];
  if (s.system === 'imperial' && s.imperial === 'uk') {
    const has = (u: string) => q.units.some(x => x[0] === u);
    const swap = (u: string) => (UK[u] && has(UK[u]) && !(u === 'lb' && q.id !== 'mass') ? UK[u] : u);
    a = swap(a); b = swap(b);
  }
  return [a, b];
}

// "1,234.5" written the way the person reads numbers: 1.234,5 or 1 234,5
export function numberFormat(t: string, f: AppSettings['numberFormat']): string {
  if (f === 'en') return t;
  return t.replace(/\d[\d,]*(\.\d+)?/g, m => m.replace(/[,.]/g, c => (c === ',' ? (f === 'eu' ? '.' : '\u202f') : ',')));
}

// 0.375 in → 3/8 in, to the nearest 1/16 inch
export function inchFraction(v: number): string | null {
  if (!Number.isFinite(v) || v < 0 || v >= 1e6) return null;
  const whole = Math.floor(v), sixteenths = Math.round((v - whole) * 16);
  if (sixteenths === 0 || sixteenths === 16) return null;
  let n = sixteenths, d = 16; while (n % 2 === 0) { n /= 2; d /= 2; }
  return `${whole ? whole + ' ' : ''}${n}/${d}`;
}

// ── Defaults a tool screen opens with ──
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const PRESSURE_ONE_ATM: Record<string, string> = { atm: '1', kPa: '101.325', bar: '1.01325', mmHg: '760' };

export function applyAppDefaults(toolId: string, mode: string, o: ToolOpts, s: AppSettings, fields: ToolOption[]): void {
  const pre = mode ? mode + '.' : '';
  // a merged tool's screen is named after the tool it came from ("gas-laws--ideal")
  if (mode.includes('--')) [toolId, mode] = mode.split('--') as [string, string];
  const k = (x: string) => (pre + x in o ? pre + x : x in o ? x : undefined);
  const set = (x: string, v: string | number | boolean) => { const key = k(x); if (key) o[key] = v; };
  // businessFlow: your business on every new invoice, and its payment terms
  if (toolId === 'podcast-feed-and-invoice' && mode === 'invoice') {
    if (s.bizName.trim()) set('from', [s.bizName.trim(), s.taxNumber.trim()].filter(Boolean).join('\n'));
    const date = new Date(String(o[k('date') ?? ''] ?? '') || Date.now()); const due = new Date(Number.isNaN(date.getTime()) ? Date.now() : date.getTime()); due.setDate(due.getDate() + s.terms);
    set('due', isoDate(due)); set('notes', `Payment due within ${s.terms} days. Thank you!`);
  }
  // chemistryFlow: the gas law calculators start in your pressure unit (at one atmosphere)
  if (toolId === 'gas-laws' && mode === 'ideal' && k('pu')) { set('pu', s.pressureUnit); set('p', PRESSURE_ONE_ATM[s.pressureUnit]); }
  // hardwareFlow: your resistor series and wire sizes
  for (const f of fields) {
    if (/(^|\.)series$/.test(f.key) && f.choices?.some(c => c.value === s.series)) o[f.key] = s.series;
  }
  {
    const f = fields.find(f => /(^|\.)kind$/.test(f.key) && f.choices?.some(c => c.value === 'area')); if (f) o[f.key] = s.wire === 'mm2' ? 'area' : 'awg';
  }
  // securityFlow: your usual password
  if (toolId === 'password-generator' && mode === 'password') {
    set('len', s.pwLength); set('lower', s.pwLower); set('upper', s.pwUpper); set('digits', s.pwDigits); set('syms', s.pwSymbols); set('ambiguous', s.pwLookalikes);
  }
}

// ── How a result value is written ──
export function tidyValue(v: string, flavor: string | undefined, s: AppSettings, pro = false, label = ''): string {
  // a molar mass column or row ("Molar mass (g/mol)": 18.015)
  if (flavor === 'chemistry' && !pro && /g\/mol|molar mass/i.test(label) && /^\d+\.\d+$/.test(v.trim())) { const d = v.trim().split('.')[1].length; return d > s.molarDecimals ? Number(v).toFixed(s.molarDecimals) : v; }
  if (flavor === 'business' && s.money === 'whole') return v.replace(/([$€£¥₹]\s?-?[\d,]+)\.\d{2}\b/g, (_, w: string) => w).replace(/(-?[\d,]+)\.\d{2}(\s?(?:[$€£¥₹]|AUD|USD|EUR|GBP|INR)\b)/g, '$1$2');
  if (flavor === 'chemistry' && !pro && !v.includes('±')) return v.replace(/(\d+\.\d+)(\s?g\/mol)/g, (_, n: string, u: string) => (n.split('.')[1].length > s.molarDecimals ? Number(n).toFixed(s.molarDecimals) : n) + u);
  if (flavor === 'hardware' && s.hexStyle !== '0x') return v.replace(/\b0x([0-9A-Fa-f]+)\b/g, (_, h: string) => (s.hexStyle === 'h' ? h.toUpperCase() + 'h' : h.toUpperCase()));
  return v;
}

// ── securityFlow ──
// Results that are secrets (shown as dots until tapped) and screens whose typed secrets are never remembered.
const SECRET_RESULTS: Record<string, string[] | true> = { 'password-generator': true, 'random-token-generator': true, 'key-pair-generator': true, 'totp-generator': ['new'], 'pgp-tools': ['generate'] };
const SECRET_INPUTS = new Set(['password-strength-checker', 'file-encryption', 'pgp-tools', 'totp-generator']);
export const secretResult = (toolId: string, mode: string) => { if (mode.includes('--')) [toolId, mode] = mode.split('--') as [string, string]; const m = SECRET_RESULTS[toolId]; return m === true || (!!m && m.includes(mode)); };
export const secretInput = (toolId: string) => SECRET_INPUTS.has(toolId);
// A part of a result that is safe to show: public keys, SSH public lines and fingerprints
export const publicPart = (t: string) => /PUBLIC KEY|^ssh-|^Fingerprint|^otpauth:/m.test(t) && !/PRIVATE KEY/.test(t);
