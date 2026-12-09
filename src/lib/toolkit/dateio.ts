// Reading and showing dates/times the way a country writes them, and time-zone maths.
import { datePattern, region, uses12h, COUNTRIES, type Country } from './countries';

export type DateOrder = 'dmy' | 'mdy' | 'ymd';
export function dateOrder(c: Country = region()): DateOrder { const p = datePattern(c); const di = p.indexOf('DD'), mi = p.indexOf('MM'), yi = p.indexOf('YYYY'); return yi < di && yi < mi ? 'ymd' : mi < di ? 'mdy' : 'dmy'; }
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Reads ISO (2031-11-22), numeric in the country's order (22/11/2031), or with a month name (22 Nov 2031). */
export function parseDate(s: string, order: DateOrder = dateOrder()): { y: number; m: number; d: number } | null {
  const t = s.trim(); let m: RegExpMatchArray | null;
  if ((m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return ok(+m[1], +m[2], +m[3]);
  if ((m = t.match(/^(\d{1,2})[-/. ]+(\d{1,2})[-/. ]+(\d{2,4})$/))) { const a = +m[1], b = +m[2], y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return order === 'mdy' ? ok(y, a, b) : ok(y, b, a); }
  if ((m = t.match(/^(\d{1,2})[-/. ]+([A-Za-z]{3,9})\.?,?[-/. ]+(\d{2,4})$/))) { const mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); return mo < 0 ? null : ok(+m[3] < 100 ? 2000 + +m[3] : +m[3], mo + 1, +m[1]); }
  if ((m = t.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/))) { const mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); return mo < 0 ? null : ok(+m[3], mo + 1, +m[2]); }
  return null;
  function ok(y: number, mo: number, d: number) { const dt = new Date(y, mo - 1, d); return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? { y, m: mo, d } : null; }
}
/** “14:30”, “2:30 pm”, “2.30PM”, “1430”. */
export function parseTime(s: string): { h: number; min: number } | null {
  const m = s.trim().toLowerCase().match(/^(\d{1,2})(?:[:.h]?(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/); if (!m) return null; let h = +m[1]; const min = m[2] ? +m[2] : 0, ap = m[3]?.[0];
  if (ap) { if (h < 1 || h > 12) return null; h = (h % 12) + (ap === 'p' ? 12 : 0); } if (h > 23 || min > 59) return null; return { h, min };
}
/** Date and time typed together, in the country's style. */
export function parseDateTime(s: string, order: DateOrder = dateOrder()): { y: number; m: number; d: number; h: number; min: number } | null {
  const t = s.trim().replace('T', ' '); const m = t.match(/^(.*?)[ ]+(\d{1,2}[:.h]?\d{0,2}\s*(?:am|pm|a\.m\.|p\.m\.)?)$/i); const dateStr = m && parseDate(m[1], order) ? m[1] : t; const tm = m && parseDate(m[1], order) ? parseTime(m[2]) : { h: 0, min: 0 };
  const d = parseDate(dateStr, order); if (!d || !tm) return null; return { ...d, ...tm };
}

// ── Time zones ──────────────────────────────────────────────────────────
const FALLBACK = ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Sao_Paulo', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Moscow', 'Africa/Lagos', 'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland'];
export const ALL_ZONES: string[] = (() => { let z: string[] = FALLBACK; try { z = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone'); } catch { /* older browsers */ } return ['UTC', ...[...new Set([...z, ...COUNTRIES.flatMap(c => c.tz)])].filter(x => x !== 'UTC').sort()]; })();
export const MAJOR_ZONES = ['Pacific/Honolulu', 'America/Anchorage', 'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York', 'America/Sao_Paulo', 'Atlantic/Reykjavik', 'Europe/London', 'Europe/Paris', 'Europe/Athens', 'Europe/Moscow', 'Africa/Cairo', 'Africa/Lagos', 'Africa/Nairobi', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland'];
/** UTC offset in minutes at an instant. */
export function offsetMin(tz: string, at: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at).map(x => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(+at / 1000) * 1000) / 60000);
}
export const fmtOffset = (min: number) => `UTC${min < 0 ? '−' : '+'}${Math.floor(Math.abs(min) / 60)}${Math.abs(min) % 60 ? ':' + String(Math.abs(min) % 60).padStart(2, '0') : ''}`;
/** The instant at which the wall clock in `tz` reads the given date and time. */
export function zonedToUtc(y: number, m: number, d: number, h: number, min: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d, h, min); let t = guess - offsetMin(tz, new Date(guess)) * 60000; t = guess - offsetMin(tz, new Date(t)) * 60000; return new Date(t);
}
export function isDst(tz: string, at: Date): boolean { const y = at.getUTCFullYear(), a = offsetMin(tz, new Date(Date.UTC(y, 0, 1))), b = offsetMin(tz, new Date(Date.UTC(y, 6, 1))); return a !== b && offsetMin(tz, at) === Math.max(a, b); }
export function nextTransition(tz: string, from: Date): { at: Date; from: number; to: number } | null {
  let prev = offsetMin(tz, from), t = +from; for (let i = 0; i < 400; i++) { const n = t + 864e5, o = offsetMin(tz, new Date(n)); if (o !== prev) { let lo = t, hi = n; while (hi - lo > 60000) { const mid = Math.floor((lo + hi) / 2); if (offsetMin(tz, new Date(mid)) === prev) lo = mid; else hi = mid; } return { at: new Date(hi), from: prev, to: o }; } t = n; } return null;
}
export type Clock = 'auto' | '12' | '24';
export function showTime(at: Date, tz: string, c: Country = region(), clock: Clock = 'auto', withDate = true): string {
  const h12 = clock === 'auto' ? uses12h(c) : clock === '12'; return new Intl.DateTimeFormat(c.loc, { ...(withDate ? { weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit' } : {}), hour: h12 ? 'numeric' : '2-digit', minute: '2-digit', hour12: h12, timeZone: tz }).format(at);
}
export const cityOf = (tz: string) => (tz === 'UTC' ? 'UTC' : tz.split('/').slice(1).join(' / ').replace(/_/g, ' ') || tz);
