// Time zones for the whole world, with dates and clocks shown the way the chosen country writes them.
import { consumer as c, sel, txt, chk, num, ToolError } from '../define';
import type { ToolDef, ToolOutput, ToolOpts } from '../types';
import { combine, member } from '../combine';
import { COUNTRIES, COUNTRY_CHOICES, getCountry, region, datePattern, uses12h, formatMoney, formatPlain, currencySymbol, formatDate } from '../countries';
import { ALL_ZONES, MAJOR_ZONES, offsetMin, fmtOffset, zonedToUtc, isDst, nextTransition, showTime, cityOf, parseDateTime, parseDate, dateOrder, type Clock } from '../dateio';

const U = 'utilities' as const;
const calc = (id: string, options: ToolDef['options'], run: (o: ToolOpts) => ToolOutput | string, live = true): ToolDef => c(U, { id, name: id, description: id, input: 'none', live, options, run: (_s, o) => run(o) });
const CLOCK = sel('clock', 'Clock', [['auto', 'Country default'], ['12', '12-hour'], ['24', '24-hour']]);
const zoneLabel = (z: string) => `${z.replace(/_/g, ' ')}`;
const zoneChoices: [string, string][] = ALL_ZONES.map(z => [z, zoneLabel(z)]);
const mine = () => region().tz[0];
const rows = (r: string[][], pads: number[]) => r.map(x => x.map((v, i) => (i < x.length - 1 ? v.padEnd(pads[i]) : v)).join('  ')).join('\n');
const dstTag = (tz: string, at: Date) => (isDst(tz, at) ? 'DST' : '');

// ── Convert a time ───────────────────────────────────────────────────────
const convert = calc('x', [
  txt('dt', 'Date & time ({datefmt} HH:MM)', ''), sel('from', 'From time zone', [['auto', 'The selected country’s time zone'], ...zoneChoices], 'auto'),
  sel('targets', 'Show the time in', [['major', 'Major cities around the world'], ['country', 'Every time zone of a country'], ['custom', 'Zones I type']], 'major'),
  { ...sel('toCountry', 'Country', COUNTRY_CHOICES.map(c => [c.value, c.label] as [string, string]), 'US'), showIf: { key: 'targets', is: 'country' } }, { ...txt('custom', 'Zones (comma separated, e.g. Asia/Tokyo, Europe/Paris)', 'Europe/London, Asia/Kolkata, America/New_York'), showIf: { key: 'targets', is: 'custom' } }, CLOCK,
], o => {
  const c0 = region(), clock = String(o.clock) as Clock, from = o.from === 'auto' ? mine() : String(o.from);
  let at: Date; const raw = String(o.dt).trim();
  if (!raw) at = new Date(); else { const p = parseDateTime(raw, dateOrder(c0)); if (!p) throw new ToolError(`Could not read “${raw}”. Use ${datePattern(c0)} followed by a time, for example ${formatDate(new Date(2031, 10, 22), c0)} 14:30 — or leave it blank for now.`); at = zonedToUtc(p.y, p.m, p.d, p.h, p.min, from); }
  const zones = o.targets === 'country' ? getCountry(String(o.toCountry)).tz : o.targets === 'custom' ? String(o.custom).split(',').map(x => x.trim()).filter(Boolean) : MAJOR_ZONES;
  for (const z of [from, ...zones]) { try { new Intl.DateTimeFormat('en', { timeZone: z }); } catch { throw new ToolError(`“${z}” is not a time-zone name. Use names like Europe/London or Asia/Tokyo (see the World clock for the full list).`); } }
  const table = [[`${zoneLabel(from)}  (source)`, showTime(at, from, c0, clock), fmtOffset(offsetMin(from, at)), dstTag(from, at)], ...zones.map(z => [zoneLabel(z), showTime(at, z, c0, clock), fmtOffset(offsetMin(z, at)), dstTag(z, at)])];
  const w = Math.max(...table.map(r => r[0].length)) + 1, w2 = Math.max(...table.map(r => r[1].length)) + 1;
  return { text: rows(table, [w, w2, 9]), stats: [['UTC', at.toISOString().slice(0, 16).replace('T', ' ')], ['Source offset', fmtOffset(offsetMin(from, at))], ['Zones shown', String(zones.length)], ['Date style', datePattern(c0)]] };
});

// ── World clock ──────────────────────────────────────────────────────────
const world = calc('x', [txt('filter', 'Search (country, city or UTC+5)', ''), sel('sort', 'Sort by', [['name', 'Country name'], ['offset', 'UTC offset (west to east)']], 'name'), CLOCK, chk('all', 'Show every zone of countries that have several')], o => {
  const c0 = region(), clock = String(o.clock) as Clock, now = new Date(), q = String(o.filter).trim().toLowerCase(), items: { name: string; zone: string; min: number; txt: string; dst: boolean }[] = [];
  for (const k of COUNTRIES) for (const z of o.all ? k.tz : k.tz.slice(0, 1)) { const min = offsetMin(z, now); items.push({ name: k.name, zone: z, min, txt: showTime(now, z, c0, clock), dst: isDst(z, now) }); }
  let list = items.filter(i => !q || i.name.toLowerCase().includes(q) || i.zone.toLowerCase().includes(q) || fmtOffset(i.min).toLowerCase().replace('−', '-').includes(q.replace('−', '-')));
  list = o.sort === 'offset' ? list.sort((a, b) => a.min - b.min || a.name.localeCompare(b.name)) : list; if (!list.length) return 'No match — try a country name, a city or an offset such as UTC+5:30.';
  const w1 = Math.max(...list.map(i => i.name.length)) + 1, w2 = Math.max(...list.map(i => cityOf(i.zone).length)) + 1, w3 = Math.max(...list.map(i => i.txt.length)) + 1;
  return { text: rows(list.map(i => [i.name, cityOf(i.zone), i.txt, fmtOffset(i.min), i.dst ? 'DST' : '']), [w1, w2, w3, 9]), stats: [['Countries', String(new Set(list.map(i => i.name)).size)], ['Zones', String(list.length)], ['Your clock', uses12h(c0) ? '12-hour' : '24-hour'], ['Date style', datePattern(c0)]] };
});

// ── Meeting planner ──────────────────────────────────────────────────────
const meeting = calc('x', [txt('date', 'Date ({datefmt})', ''), txt('zones', 'Time zones (comma separated)', 'America/New_York, Europe/London, Asia/Kolkata'), num('start', 'Working day starts (hour)', 9, 0, 23), num('end', 'Working day ends (hour)', 17, 1, 24), CLOCK], o => {
  const c0 = region(), clock = String(o.clock) as Clock, zones = String(o.zones).split(',').map(x => x.trim()).filter(Boolean); if (zones.length < 2) throw new ToolError('Enter at least two time zones.');
  for (const z of zones) { try { new Intl.DateTimeFormat('en', { timeZone: z }); } catch { throw new ToolError(`“${z}” is not a time-zone name.`); } }
  const dp = String(o.date).trim() ? parseDate(String(o.date), dateOrder(c0)) : null; if (String(o.date).trim() && !dp) throw new ToolError(`Could not read the date. Use ${datePattern(c0)}.`);
  const now = new Date(), y = dp?.y ?? now.getFullYear(), m = dp?.m ?? now.getMonth() + 1, d = dp?.d ?? now.getDate(), s = Number(o.start), e = Number(o.end), base = zonedToUtc(y, m, d, 0, 0, zones[0]), lines: string[][] = [], good: string[] = [];
  for (let h = 0; h < 24; h++) { const at = new Date(+base + h * 3600000), local = zones.map(z => { const hr = Number(new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', hourCycle: 'h23' }).format(at)); return { z, hr, t: showTime(at, z, c0, clock, false) }; }), fits = local.every(l => l.hr >= s && l.hr < e); lines.push([...local.map(l => l.t), fits ? '✓ everyone is working' : local.some(l => l.hr >= s && l.hr < e) ? '' : '']); if (fits) good.push(local[0].t); }
  const w = zones.map((_, i) => Math.max(...lines.map(l => l[i].length), zones[i].length) + 1);
  return { text: `${formatDate(new Date(y, m - 1, d), c0, { dateStyle: 'full' })} (${zones[0]} day)\n\n` + rows([zones.map(zoneLabel), ...lines], [...w, 24]), stats: [['Overlap hours', String(good.length)], ['Best window starts', good[0] ?? 'none'], ['Zones', String(zones.length)]] };
});

// ── Country profile ──────────────────────────────────────────────────────
const profile = calc('x', [CLOCK], o => {
  const c0 = region(), now = new Date(), clock = String(o.clock) as Clock, sample = 1234567.891, loc = new Intl.Locale(c0.loc) as Intl.Locale & { weekInfo?: { firstDay: number; weekend: number[] }; getWeekInfo?: () => { firstDay: number; weekend: number[] } };
  const wi = loc.getWeekInfo?.() ?? loc.weekInfo, days = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const info: [string, string][] = [['Country', `${c0.name} (${c0.code})`], ['Currency', `${c0.cur} (${currencySymbol(c0)})`], ['Money looks like', formatMoney(sample, 2, c0)], ['Numbers look like', formatPlain(sample, 2, c0)], ['Date style', `${datePattern(c0)}  →  ${formatDate(new Date(2031, 10, 22), c0)}`], ['Long date', formatDate(now, c0, { dateStyle: 'full' })], ['Clock', `${uses12h(c0) ? '12-hour' : '24-hour'}  →  ${showTime(now, c0.tz[0], c0, clock, false)}`], ...(wi ? [['Week starts on', days[wi.firstDay]], ['Weekend', wi.weekend.map(x => days[x]).join(' & ')]] as [string, string][] : []), ['Consumption tax', c0.tax ? `${c0.tax.name} ${c0.tax.rate}% (standard)` : 'varies by region or item'], ['Language / locale', c0.loc]];
  const zl = c0.tz.map(z => `${zoneLabel(z).padEnd(34)} ${showTime(now, z, c0, clock).padEnd(30)} ${fmtOffset(offsetMin(z, now))}${isDst(z, now) ? '  (DST now)' : ''}`);
  const tr = c0.tz.map(z => { const n = nextTransition(z, now); return n ? `${zoneLabel(z)}: clocks ${n.to > n.from ? 'go forward' : 'go back'} on ${formatDate(n.at, c0, { dateStyle: 'long', timeZone: z })} (${fmtOffset(n.from)} → ${fmtOffset(n.to)})` : `${zoneLabel(z)}: no daylight-saving changes`; });
  return { text: info.map(([k, v]) => `${k.padEnd(20)} ${v}`).join('\n') + `\n\nTime zones\n${zl.join('\n')}\n\nDaylight saving\n${tr.join('\n')}`, stats: [['Currency', c0.cur], ['Date style', datePattern(c0)], ['Clock', uses12h(c0) ? '12-hour' : '24-hour'], ['Zones', String(c0.tz.length)]] };
});

export const timeZoneTool: ToolDef = combine({ id: 'time-zones', name: 'Time Zones & World Clock', description: 'Convert a time between any of the world’s time zones, see the current time in every country, plan a meeting across zones, and see a country’s date, clock and number style — all shown the way the chosen country writes them.', icon: 'clock', category: U, audience: 'consumer', countryAware: true, keywords: ['time zone converter', 'world clock', 'time zones', 'meeting planner', 'utc offset', 'daylight saving', 'dst', 'date format', 'time format', '12 hour', '24 hour', 'timezone'] }, [
  member('convert', 'Convert a time', convert), member('world', 'World clock (all countries)', world), member('meeting', 'Meeting planner', meeting), member('profile', 'Country date, time & number style', profile)]);
