// Everyday tools added from the unitconverters.net / onlineconversion.com audit: sizes, coordinates,
// geometry, calendar helpers, weather and science, workshop references, word games, grades, plus extra
// modes for the health, money, random and math tools. Maths lives in everyday-core.ts.
import { sel, num, txt, ToolError } from '../define';
import type { ToolDef, ToolOption } from '../types';
import { combine, member, type Member } from '../combine';
import { N, out, calcFor, textFor, sig } from './calc-ui';
import { parseDate, parseTime } from '../dateio';
import * as E from '../everyday-core';
import { formatMoney } from '../countries';
// money in the stock tools: the chosen country's currency, always with cents
const cash = (v: number, d = 2) => (Number.isFinite(v) ? formatMoney(v, d) : '—');

const U = 'utilities' as const, calc = calcFor(U), calcUnits = calcFor('units'), textTool = textFor('text');
const about = (title: string, ...text: string[]) => ({ title, text: text.filter(Boolean) });
const g = (v: number, d = 6) => sig(v, d).replace(/ × 10\^(−?\d+)/, (_, e) => `e${e.replace('−', '-')}`);
const f = (v: number, d = 2) => (Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—');
const need = (...vs: number[]) => { if (vs.some(v => !Number.isFinite(v))) throw new ToolError('Fill in every number.'); };
const wrap = <T,>(fn: () => T): T => { try { return fn(); } catch (e) { throw e instanceof ToolError ? e : new ToolError((e as Error).message); } };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const TODAY = iso(new Date());
const date = (s: unknown, label = 'date'): Date => { const p = parseDate(String(s)); if (!p) throw new ToolError(`Could not read the ${label}. Use a date such as ${TODAY}.`); return new Date(Date.UTC(p.y, p.m - 1, p.d)); };
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Options that only show for one value of a selector inside the same mode. */
const when = (key: string, is: string | string[], opts: ToolOption[]): ToolOption[] => opts.map(o => ({ ...o, showIf: { key, is } }));

// ══ Sizes: shoes, clothing, rings, paper ═══════════════════════════════════
const SHOE: [E.ShoeSys, string][] = [['usM', 'US & Canada — men'], ['usW', 'US & Canada — women'], ['uk', 'UK & Ireland (adult)'], ['eu', 'Europe (EU / Paris points)'], ['au', 'Australia & NZ — men'], ['auW', 'Australia & NZ — women'], ['jp', 'Japan (cm)'], ['kr', 'Korea & China (mm)'], ['mondo', 'Mondopoint (mm, ski boots, military)'], ['foot', 'Foot length (cm)']];
const shoes = calcUnits([sel('sys', 'Size system', SHOE, 'usM'), num('v', 'Size', 9, 0, 400, 0.5)], o => {
  const v = N(o.v); need(v); const foot = E.footFromShoe(String(o.sys) as E.ShoeSys, v);
  if (!(foot > 8 && foot < 40)) throw new ToolError('That size is outside the adult range this converter covers.');
  const half = (x: number) => (Math.round(x * 2) / 2).toString().replace(/\.5$/, '½');
  const rows: [string, string][] = SHOE.map(([k, l]) => [l, k === 'foot' ? `${f(foot, 1)} cm (${f(foot / 2.54, 2)} in)` : k === 'jp' ? f(Math.round(foot * 2) / 2, 1) : k === 'kr' || k === 'mondo' ? String(Math.round(foot * 2) * 5) : half(E.shoeFromFoot(k, foot))]);
  return out([['Foot length', `${f(foot, 1)} cm`], ...rows.filter(r => r[0] !== 'Foot length (cm)')], 'Every system is a scale on the shoe last, which is about one third of an inch longer than the foot. Brands and widths differ, so treat this as a guide and try shoes on when you can. Half sizes are rounded to the nearest half.');
});
const DRESS: [string, string, number][] = [['us', 'US', 0], ['uk', 'UK, Australia & NZ', 4], ['eu', 'Germany, Scandinavia (EU)', 32], ['fr', 'France, Spain, Belgium', 34], ['it', 'Italy', 36], ['jp', 'Japan', 5]];
const NAMED: [number, string][] = [[0, 'XXS'], [2, 'XS'], [4, 'S'], [6, 'S'], [8, 'M'], [10, 'M'], [12, 'L'], [14, 'L'], [16, 'XL'], [18, 'XL'], [20, '1X / XXL'], [22, '2X'], [24, '3X']];
const womens = calcUnits([sel('sys', 'Size system', DRESS.map(([k, l]) => [k, l] as [string, string]), 'us'), num('v', 'Size', 8, 0, 80, 2)], o => {
  const base = DRESS.find(d => d[0] === o.sys)!, us = N(o.v) - base[2]; need(us);
  if (us < 0 || us > 24 || us % 2) throw new ToolError(`That is not a standard ${base[1]} dress size. US sizes run 0–24 in steps of 2.`);
  return out([['US', String(us)], ...DRESS.slice(1).map(([, l, k]) => [l, String(us + k)] as [string, string]), ['Letter size (typical)', NAMED.find(n => n[0] === us)?.[1] ?? '—']], 'Women’s dress and top sizes on the common modern chart. Vanity sizing means brands drift by a size or more, so check the brand’s own bust, waist and hip measurements.');
});
const mens = calcUnits([sel('kind', 'Garment', [['suit', 'Suits & jackets (chest)'], ['shirt', 'Shirts (collar)'], ['pants', 'Trousers (waist)']], 'suit'), sel('sys', 'I have', [['in', 'US / UK size (inches)'], ['eu', 'European size'], ['cm', 'Measurement in cm']], 'in'), num('v', 'Size', 40, 0, 200, 0.5)], o => {
  const v = N(o.v); need(v); const k = String(o.kind), sys = String(o.sys);
  let inch: number;
  if (k === 'suit') inch = sys === 'in' ? v : sys === 'eu' ? v - 10 : v / 2.54;
  else if (k === 'shirt') inch = sys === 'in' ? v : v / 2.54; // EU collar sizes are centimetres
  else inch = sys === 'in' ? v : sys === 'eu' ? v - 16 : v / 2.54;
  const letter = k === 'suit' ? (inch < 35 ? 'XS' : inch < 37.5 ? 'S' : inch < 41.5 ? 'M' : inch < 45.5 ? 'L' : inch < 49.5 ? 'XL' : 'XXL') : k === 'pants' ? (inch < 29.5 ? 'XS' : inch < 31.5 ? 'S' : inch < 34.5 ? 'M' : inch < 37.5 ? 'L' : inch < 41.5 ? 'XL' : 'XXL') : '—';
  const rows: [string, string][] = k === 'suit' ? [['US / UK chest size', f(inch, 1)], ['European size', f(inch + 10, 0)], ['Chest (cm)', f(inch * 2.54, 0)], ['Letter size (typical)', letter]]
    : k === 'shirt' ? [['US / UK collar (in)', f(Math.round(inch * 2) / 2, 1)], ['European collar (cm)', f(Math.round(inch * 2.54), 0)], ['Japan (cm)', f(Math.round(inch * 2.54), 0)]]
    : [['US / UK waist (in)', f(inch, 1)], ['European size', f(inch + 16, 0)], ['Waist (cm)', f(inch * 2.54, 0)], ['Letter size (typical)', letter]];
  return out(rows, 'European suit sizes are half the chest girth in centimetres (US 40 ≈ EU 50); shirt collars are given directly in centimetres; European trouser sizes run about 16 above the waist in inches.');
});
const RINGSYS: [string, string][] = [['us', 'US & Canada'], ['uk', 'UK, Ireland, Australia & NZ (letter)'], ['circ', 'ISO / Europe (inner circumference, mm)'], ['d', 'Inner diameter (mm)'], ['jp', 'Japan & China'], ['swiss', 'Switzerland']];
const rings = calcUnits([sel('sys', 'I know my size in', RINGSYS, 'us'), txt('v', 'Size', '7')], o => {
  const d = wrap(() => E.ringDiameterFrom(String(o.sys) as 'us', String(o.v)));
  if (!(d > 11 && d < 26)) throw new ToolError('That is outside the usual ring-size range (about 11–25 mm inside diameter).');
  const r = E.ringFromDiameter(d), q = (x: number) => (Math.round(x * 4) / 4).toString();
  return out([['US & Canada', q(r.us)], ['UK, Ireland, Australia & NZ', r.uk], ['ISO / Europe (circumference)', f(r.iso, 1)], ['Inner diameter', `${f(d, 2)} mm`], ['Japan & China', String(Math.round(r.jp))], ['Switzerland', f(r.swiss, 1)], ['India (≈ Japan)', String(Math.round(r.jp))]], 'Sizes are computed from the inner diameter using the published formulas (US: 11.63 mm + 0.8128 mm per size; UK: A = 37.8 mm circumference, 1.25 mm per letter). Wide bands fit tighter — go up a quarter to a half size.');
});
const PAPER: [string, string, number, number][] = [
  ...[['A0', 841, 1189], ['A1', 594, 841], ['A2', 420, 594], ['A3', 297, 420], ['A4', 210, 297], ['A5', 148, 210], ['A6', 105, 148], ['A7', 74, 105], ['A8', 52, 74], ['B0', 1000, 1414], ['B1', 707, 1000], ['B2', 500, 707], ['B3', 353, 500], ['B4', 250, 353], ['B5', 176, 250], ['B6', 125, 176], ['C3', 324, 458], ['C4', 229, 324], ['C5', 162, 229], ['C6', 114, 162], ['DL', 110, 220], ['JIS B4', 257, 364], ['JIS B5', 182, 257], ['JIS B6', 128, 182]].map(([n, w, h]) => [String(n), String(n).startsWith('JIS') ? 'Japan JIS' : String(n).startsWith('C') || n === 'DL' ? 'ISO envelopes' : 'ISO 216', +w, +h] as [string, string, number, number]),
  ...[['Letter', 8.5, 11], ['Legal', 8.5, 14], ['Tabloid / Ledger', 11, 17], ['Executive', 7.25, 10.5], ['Half Letter (Statement)', 5.5, 8.5], ['Government Letter', 8, 10.5], ['Junior Legal', 5, 8], ['ANSI C', 17, 22], ['ANSI D', 22, 34], ['ANSI E', 34, 44], ['Arch A', 9, 12], ['Arch B', 12, 18], ['Arch C', 18, 24], ['Arch D', 24, 36], ['Arch E', 36, 48], ['Photo 4×6', 4, 6], ['Photo 5×7', 5, 7], ['Photo 8×10', 8, 10], ['#10 envelope', 4.125, 9.5], ['Index card 3×5', 3, 5]].map(([n, w, h]) => [String(n), 'North America', +w * 25.4, +h * 25.4] as [string, string, number, number]),
  ['Business card (US)', 'Cards', 88.9, 50.8], ['Business card (EU)', 'Cards', 85, 55], ['Business card (Japan)', 'Cards', 91, 55], ['ID-1 / credit card', 'Cards', 85.6, 53.98],
];
const paper = calcUnits([sel('size', 'Paper size', PAPER.map(([n, grp]) => [n, `${n} — ${grp}`] as [string, string]), 'A4'), num('dpi', 'Print resolution (dpi)', 300, 50, 2400)], o => {
  const [n, grp, w, h] = PAPER.find(p => p[0] === o.size)!, dpi = N(o.dpi); need(dpi);
  return out([[n, `${f(w, 1)} × ${f(h, 1)} mm`], ['Inches', `${f(w / 25.4, 3)} × ${f(h / 25.4, 3)} in`], ['Centimetres', `${f(w / 10, 2)} × ${f(h / 10, 2)} cm`], ['Points (1/72 in)', `${f((w / 25.4) * 72, 1)} × ${f((h / 25.4) * 72, 1)} pt`], ['CSS pixels (96 per inch)', `${Math.round((w / 25.4) * 96)} × ${Math.round((h / 25.4) * 96)} px`], [`Pixels at ${dpi} dpi`, `${Math.round((w / 25.4) * dpi)} × ${Math.round((h / 25.4) * dpi)} px`], ['Area', `${f((w * h) / 1e6, 4)} m²`], ['Aspect ratio', `1 : ${f(h / w, 4)}`], ['Family', grp]], grp === 'ISO 216' ? 'ISO sizes keep the ratio 1 : √2, so folding one in half gives the next size down. A0 is one square metre.' : 'North American sizes are defined in inches; the millimetre values are exact conversions.');
});
export const sizeTools = combine({ id: 'size-converter', name: 'Clothing, Shoe, Ring & Paper Sizes', description: 'Convert shoe sizes (US, UK, EU, Japan, Korea, Mondopoint), women’s and men’s clothing, ring sizes across countries, and look up any paper size in mm, inches and pixels.', icon: 'ruler', category: 'units', audience: 'consumer', calcLayout: true, modeLabel: 'Size type', keywords: ['shoe size converter', 'us to eu shoe size', 'uk shoe size', 'ring size', 'ring size converter', 'dress size', 'clothing size', 'suit size', 'collar size', 'paper size', 'a4 size', 'letter size', 'mondopoint'],
  aboutByMode: {
    shoes: about('Shoe size converter', 'Convert an adult shoe size between US, UK, European, Australian, Japanese, Korean and Mondopoint systems.', 'All systems are scales on the length of the shoe last. US women’s sizes run 1½ above men’s; UK sizes are unisex. Brands differ, so use this as a starting point.'),
    womens: about('Women’s clothing sizes', 'Convert dress and top sizes between the US, UK, Europe, France, Italy and Japan.', 'Based on the common modern chart (US 8 = UK 12 = EU 40 = FR 42 = IT 44). Always check the brand’s measurement chart.'),
    mens: about('Men’s clothing sizes', 'Convert suit and jacket chest sizes, shirt collars and trouser waists between US/UK inches and European sizes.', 'European suit size = chest in inches + 10; European trouser size ≈ waist in inches + 16; collars are simply centimetres.'),
    rings: about('Ring size converter', 'Convert ring sizes between the US, UK and Australia, ISO/Europe, Japan and China, Switzerland and India, or from a measured inner diameter.', 'Measure the inside diameter of a ring that fits, or wrap a strip of paper round your finger and divide the length by π.'),
    paper: about('Paper sizes', 'Look up ISO A, B and C sizes, North American, architectural and photo sizes and business cards, with dimensions in millimetres, inches, points and pixels at any print resolution.', 'Pixel sizes at 300 dpi are what you need to design a print-ready file.'),
  } }, [member('shoes', 'Shoe sizes', shoes, 'Footwear'), member('womens', 'Women’s clothing', womens, 'Clothing'), member('mens', 'Men’s suits, shirts & trousers', mens, 'Clothing'), member('rings', 'Ring sizes', rings, 'Jewellery'), member('paper', 'Paper & card sizes', paper, 'Print')]);

// ══ Coordinates, distances and map grids ═══════════════════════════════════
const ptRows = (lat: number, lon: number): [string, string][] => [['Decimal degrees', `${lat.toFixed(6)}, ${lon.toFixed(6)}`], ['Degrees, minutes, seconds', `${E.toDMS(lat, 'lat')} ${E.toDMS(lon, 'lon')}`], ['Degrees, decimal minutes', `${E.toDDM(lat, 'lat')} ${E.toDDM(lon, 'lon')}`]];
const dms = calc([txt('p', 'Coordinates (any format)', '40°41′21.4″N 74°02′40.2″W')], o => {
  const [lat, lon] = wrap(() => E.parsePoint(String(o.p))); const u = wrap(() => E.toUTM(lat, lon));
  return out([...ptRows(lat, lon), ['UTM', `${u.zone}${u.band} ${f(u.e, 0)} E ${f(u.n, 0)} N`], ['Geo URI', `geo:${lat.toFixed(6)},${lon.toFixed(6)}`]], 'Accepts decimal degrees (51.5074, -0.1278), degrees-minutes-seconds (51°30′26″N 0°7′39″W) or degrees and decimal minutes (51 30.44 N, 0 7.65 W). South and west are negative.');
});
const dist = calc([txt('a', 'From (lat, lon)', '51.4700, -0.4543'), txt('b', 'To (lat, lon)', '40.6413, -73.7781')], o => {
  const [la1, lo1] = wrap(() => E.parsePoint(String(o.a))), [la2, lo2] = wrap(() => E.parsePoint(String(o.b)));
  const v = E.vincenty(la1, lo1, la2, lo2), h = E.haversine(la1, lo1, la2, lo2), [mla, mlo] = E.midpoint(la1, lo1, la2, lo2);
  return out([['Distance', `${f(v.m / 1000, 3)} km`], ['Miles', f(v.m / 1609.344, 3)], ['Nautical miles', f(v.m / 1852, 3)], ['Initial bearing', `${f(v.brg1, 2)}° (${E.compass(v.brg1)})`], ['Final bearing', `${f(v.brg2, 2)}° (${E.compass(v.brg2)})`], ['Midpoint', `${mla.toFixed(5)}, ${mlo.toFixed(5)}`], ['Great-circle (sphere)', `${f(h / 1000, 3)} km`], ['Method', v.method]], 'The ellipsoid distance (Vincenty, WGS-84) is accurate to millimetres; the spherical great-circle figure is shown for comparison. Distances are “as the crow flies”, not by road.');
});
const dest = calc([txt('a', 'Start (lat, lon)', '48.8584, 2.2945'), num('brg', 'Bearing (degrees from north)', 45, 0, 360), num('d', 'Distance', 100, 0), sel('u', 'Distance unit', [['km', 'Kilometres'], ['mi', 'Miles'], ['nmi', 'Nautical miles'], ['m', 'Metres']], 'km')], o => {
  const [la, lo] = wrap(() => E.parsePoint(String(o.a))), m = N(o.d) * ({ km: 1000, mi: 1609.344, nmi: 1852, m: 1 } as Record<string, number>)[String(o.u)]; need(m, N(o.brg));
  const [la2, lo2] = E.destination(la, lo, N(o.brg), m);
  return out([['Destination', `${la2.toFixed(6)}, ${lo2.toFixed(6)}`], ...ptRows(la2, lo2).slice(1), ['Bearing back', `${f(E.bearing(la2, lo2, la, lo), 2)}°`]], 'Follows a great circle on a sphere of mean Earth radius, accurate to about 0.5%.');
});
const utm = calc([sel('dir', 'Convert', [['to', 'Latitude/longitude → UTM'], ['from', 'UTM → latitude/longitude']], 'to'), ...when('dir', 'to', [txt('p', 'Coordinates (lat, lon)', '35.6586, 139.7454')]), ...when('dir', 'from', [txt('zone', 'Zone and hemisphere (e.g. 54N or 33S)', '54N'), num('e', 'Easting (m)', 386008, 0), num('n', 'Northing (m)', 3946773, 0)])], o => {
  if (o.dir === 'to') { const [la, lo] = wrap(() => E.parsePoint(String(o.p))), u = wrap(() => E.toUTM(la, lo)); return out([['UTM', `${u.zone}${u.band} ${f(u.e, 0)} E ${f(u.n, 0)} N`], ['Zone', `${u.zone} (${u.hemi === 'N' ? 'northern' : 'southern'} hemisphere, band ${u.band})`], ['Easting', `${u.e.toFixed(2)} m`], ['Northing', `${u.n.toFixed(2)} m`], ...ptRows(la, lo)], 'Universal Transverse Mercator on the WGS-84 ellipsoid, including the Norway and Svalbard zone exceptions.'); }
  const z = String(o.zone).trim().toUpperCase().match(/^(\d{1,2})\s*([A-Z])?$/); if (!z) throw new ToolError('Write the zone like 33N or 54S (a latitude band letter such as 33U also works).');
  const band = z[2] ?? 'N', hemi: 'N' | 'S' = band === 'S' || (band >= 'C' && band <= 'M' && band !== 'N') ? 'S' : 'N';
  const [la, lo] = wrap(() => E.fromUTM(+z[1], hemi, N(o.e), N(o.n))); return out(ptRows(la, lo), 'For latitude bands, C–M are in the southern hemisphere and N–X in the northern. A single N or S means the hemisphere.');
});
const osgb = calc([sel('dir', 'Convert', [['to', 'Latitude/longitude (GPS) → grid reference'], ['from', 'Grid reference → latitude/longitude']], 'to'), ...when('dir', 'to', [txt('p', 'GPS coordinates (WGS-84)', '51.50101, -0.14156'), sel('dig', 'Precision', [['5', '10-figure (1 m)'], ['4', '8-figure (10 m)'], ['3', '6-figure (100 m)']], '5')]), ...when('dir', 'from', [txt('ref', 'Grid reference or easting, northing', 'TQ 29035 79641')])], o => {
  if (o.dir === 'to') { const [la, lo] = wrap(() => E.parsePoint(String(o.p))), g2 = E.wgs84ToOsgb(la, lo); return out([['Grid reference', wrap(() => E.gridRef(g2.e, g2.n, N(o.dig)))], ['Easting', `${f(g2.e, 0)} m`], ['Northing', `${f(g2.n, 0)} m`]], 'Ordnance Survey National Grid of Great Britain. GPS (WGS-84) coordinates are shifted to OSGB36 with the standard Helmert transformation, accurate to about 5 m.'); }
  const en = wrap(() => E.parseGridRef(String(o.ref))), [la, lo] = E.osgbToWgs84(en.e, en.n);
  return out([...ptRows(la, lo), ['Easting, northing', `${f(en.e, 0)}, ${f(en.n, 0)}`], ['Grid reference', wrap(() => E.gridRef(en.e, en.n))]], 'Result is in WGS-84 (what GPS, phones and web maps use), accurate to about 5 m.');
});
export const geoTools = combine({ id: 'coordinate-tools', name: 'Coordinates, Distance & Map Grids', description: 'Convert coordinates between decimal degrees and degrees-minutes-seconds, measure the distance and bearing between two points, find a destination point, and convert to and from UTM and the British National Grid.', icon: 'globe', category: U, audience: 'consumer', calcLayout: true, modeLabel: 'Calculator', keywords: ['dms to decimal', 'decimal degrees', 'latitude longitude', 'gps coordinates', 'distance between coordinates', 'great circle', 'haversine', 'bearing', 'midpoint', 'utm converter', 'os grid reference', 'national grid', 'easting northing'],
  aboutByMode: {
    dms: about('Coordinate format converter', 'Convert latitude and longitude between decimal degrees, degrees-minutes-seconds and degrees with decimal minutes, and see the UTM reference.', 'Type the coordinates the way you have them; letters N, S, E and W or a minus sign both work.'),
    dist: about('Distance and bearing between two points', 'Measures the shortest distance over the Earth’s surface between two coordinates, with the compass bearing to set off on and the midpoint.', 'Uses Vincenty’s method on the WGS-84 ellipsoid, the same model GPS uses.'),
    dest: about('Destination from bearing and distance', 'Find where you end up after travelling a given distance on a given bearing from a start point.', 'Bearings are measured clockwise from true north.'),
    utm: about('UTM converter', 'Convert between latitude/longitude and Universal Transverse Mercator zone, easting and northing.', 'UTM divides the world into 60 zones, each 6° wide; coordinates are in metres.'),
    osgb: about('British National Grid', 'Convert GPS coordinates to an Ordnance Survey grid reference such as TQ 30080 80720, and back.', 'The two letters name a 100 km square; the digits give the easting and northing within it.'),
  } }, [member('dms', 'Coordinate formats (DMS ⇄ decimal)', dms, 'Coordinates'), member('dist', 'Distance, bearing & midpoint', dist, 'Distance'), member('dest', 'Destination point', dest, 'Distance'), member('utm', 'UTM', utm, 'Map grids'), member('osgb', 'British National Grid (OS)', osgb, 'Map grids')]);

// ══ Geometry ═══════════════════════════════════════════════════════════════
const LEN_U: [string, string][] = [['mm', 'mm'], ['cm', 'cm'], ['m', 'm'], ['km', 'km'], ['in', 'in'], ['ft', 'ft'], ['yd', 'yd']];
const TO_M: Record<string, number> = { mm: 1e-3, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144 };
type Dim = [string, string, number];
const shapeOpts = (sel0: string, shapes: Record<string, { label: string; dims: Dim[] }>, def: string): ToolOption[] => [sel(sel0, sel0 === 'shape' ? 'Shape' : 'Solid', Object.entries(shapes).map(([k, v]) => [k, v.label] as [string, string]), def), ...Object.entries(shapes).flatMap(([k, v]) => when(sel0, k, v.dims.map(([d, l, x]) => num(`${k}_${d}`, l, x, 0))))];
const SHAPES: Record<string, { label: string; dims: Dim[] }> = {
  square: { label: 'Square', dims: [['s', 'Side', 5]] }, rect: { label: 'Rectangle', dims: [['l', 'Length', 8], ['w', 'Width', 5]] }, circle: { label: 'Circle', dims: [['r', 'Radius', 5]] },
  tri: { label: 'Triangle (three sides)', dims: [['a', 'Side a', 3], ['b', 'Side b', 4], ['c', 'Side c', 5]] }, ellipse: { label: 'Ellipse', dims: [['a', 'Semi-major axis a', 6], ['b', 'Semi-minor axis b', 4]] },
  trap: { label: 'Trapezoid', dims: [['a', 'Parallel side a', 8], ['b', 'Parallel side b', 5], ['h', 'Height', 4], ['c', 'Leg c (for perimeter, 0 = skip)', 0], ['d', 'Leg d (for perimeter, 0 = skip)', 0]] },
  para: { label: 'Parallelogram', dims: [['b', 'Base', 8], ['s', 'Slanted side', 5], ['h', 'Height', 4]] }, rhombus: { label: 'Rhombus', dims: [['p', 'Diagonal p', 6], ['q', 'Diagonal q', 8]] },
  poly: { label: 'Regular polygon', dims: [['n', 'Number of sides', 6], ['s', 'Side length', 4]] }, sector: { label: 'Circular sector', dims: [['r', 'Radius', 5], ['deg', 'Angle (degrees)', 60]] }, annulus: { label: 'Annulus (ring)', dims: [['R', 'Outer radius', 5], ['r', 'Inner radius', 3]] },
};
const shape2d = calc([...shapeOpts('shape', SHAPES, 'rect'), sel('u', 'Unit', LEN_U, 'm')], o => {
  const k = String(o.shape), d = (x: string) => N(o[`${k}_${x}`]), u = String(o.u); let A = 0, P = 0; const extra: [string, string][] = [];
  switch (k) {
    case 'square': A = d('s') ** 2; P = 4 * d('s'); extra.push(['Diagonal', `${g(d('s') * Math.SQRT2)} ${u}`]); break;
    case 'rect': A = d('l') * d('w'); P = 2 * (d('l') + d('w')); extra.push(['Diagonal', `${g(Math.hypot(d('l'), d('w')))} ${u}`]); break;
    case 'circle': A = Math.PI * d('r') ** 2; P = 2 * Math.PI * d('r'); extra.push(['Diameter', `${g(2 * d('r'))} ${u}`]); break;
    case 'tri': { const t = wrap(() => E.solveTriangle({ a: d('a'), b: d('b'), c: d('c') })[0]), x = E.triangleExtras(t); A = x.area; P = x.perimeter; extra.push(['Angles', `${f(t.A, 3)}°, ${f(t.B, 3)}°, ${f(t.C, 3)}°`]); break; }
    case 'ellipse': { const a = d('a'), b = d('b'), h = ((a - b) / (a + b)) ** 2; A = Math.PI * a * b; P = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h))); extra.push(['Perimeter method', 'Ramanujan’s approximation']); break; }
    case 'trap': A = ((d('a') + d('b')) / 2) * d('h'); P = d('c') && d('d') ? d('a') + d('b') + d('c') + d('d') : NaN; break;
    case 'para': A = d('b') * d('h'); P = 2 * (d('b') + d('s')); if (d('h') > d('s')) throw new ToolError('The height cannot be longer than the slanted side.'); break;
    case 'rhombus': A = (d('p') * d('q')) / 2; P = 2 * Math.hypot(d('p'), d('q')); extra.push(['Side', `${g(Math.hypot(d('p'), d('q')) / 2)} ${u}`]); break;
    case 'poly': { const n = Math.round(d('n')); if (n < 3) throw new ToolError('A polygon needs at least 3 sides.'); A = (n * d('s') ** 2) / (4 * Math.tan(Math.PI / n)); P = n * d('s'); extra.push(['Interior angle', `${f(180 - 360 / n, 4)}°`], ['Inradius (apothem)', `${g(d('s') / (2 * Math.tan(Math.PI / n)))} ${u}`], ['Circumradius', `${g(d('s') / (2 * Math.sin(Math.PI / n)))} ${u}`]); break; }
    case 'sector': A = (Math.PI * d('r') ** 2 * d('deg')) / 360; P = 2 * d('r') + (Math.PI * d('r') * d('deg')) / 180; extra.push(['Arc length', `${g((Math.PI * d('r') * d('deg')) / 180)} ${u}`]); break;
    case 'annulus': if (d('r') >= d('R')) throw new ToolError('The inner radius must be smaller than the outer radius.'); A = Math.PI * (d('R') ** 2 - d('r') ** 2); P = 2 * Math.PI * (d('R') + d('r')); break;
  }
  if (!(A > 0)) throw new ToolError('Enter positive measurements.');
  const m2 = A * TO_M[u] ** 2;
  return out([['Area', `${g(A)} ${u}²`], ['Perimeter', Number.isFinite(P) ? `${g(P)} ${u}` : 'enter both legs'], ...extra, ['Area in m²', g(m2)], ['Area in ft²', g(m2 / 0.09290304)]], '');
});
const SOLIDS: Record<string, { label: string; dims: Dim[] }> = {
  cube: { label: 'Cube', dims: [['s', 'Edge', 3]] }, box: { label: 'Rectangular box (cuboid)', dims: [['l', 'Length', 4], ['w', 'Width', 3], ['h', 'Height', 2]] }, sphere: { label: 'Sphere', dims: [['r', 'Radius', 3]] }, hemi: { label: 'Hemisphere', dims: [['r', 'Radius', 3]] },
  cyl: { label: 'Cylinder', dims: [['r', 'Radius', 2], ['h', 'Height', 5]] }, tube: { label: 'Tube / pipe', dims: [['R', 'Outer radius', 3], ['r', 'Inner radius', 2.5], ['h', 'Length', 10]] }, cone: { label: 'Cone', dims: [['r', 'Base radius', 2], ['h', 'Height', 5]] },
  frustum: { label: 'Cone frustum', dims: [['R', 'Bottom radius', 3], ['r', 'Top radius', 2], ['h', 'Height', 4]] }, pyramid: { label: 'Square pyramid', dims: [['a', 'Base edge', 4], ['h', 'Height', 6]] }, prism: { label: 'Triangular prism', dims: [['a', 'Triangle side a', 3], ['b', 'Triangle side b', 4], ['c', 'Triangle side c', 5], ['l', 'Length', 10]] },
  capsule: { label: 'Capsule', dims: [['r', 'Radius', 1], ['a', 'Cylinder length', 4]] }, ellipsoid: { label: 'Ellipsoid', dims: [['a', 'Semi-axis a', 3], ['b', 'Semi-axis b', 2], ['c', 'Semi-axis c', 1]] }, torus: { label: 'Torus (ring)', dims: [['R', 'Major radius (to tube centre)', 5], ['r', 'Tube radius', 1]] },
};
const solid3d = calc([...shapeOpts('solid', SOLIDS, 'cyl'), sel('u', 'Unit', LEN_U, 'cm')], o => {
  const k = String(o.solid), d = (x: string) => N(o[`${k}_${x}`]), u = String(o.u), PI = Math.PI; let V = 0, S = 0; const extra: [string, string][] = [];
  switch (k) {
    case 'cube': V = d('s') ** 3; S = 6 * d('s') ** 2; extra.push(['Space diagonal', `${g(d('s') * Math.sqrt(3))} ${u}`]); break;
    case 'box': V = d('l') * d('w') * d('h'); S = 2 * (d('l') * d('w') + d('l') * d('h') + d('w') * d('h')); extra.push(['Space diagonal', `${g(Math.hypot(d('l'), d('w'), d('h')))} ${u}`]); break;
    case 'sphere': V = (4 / 3) * PI * d('r') ** 3; S = 4 * PI * d('r') ** 2; break;
    case 'hemi': V = (2 / 3) * PI * d('r') ** 3; S = 3 * PI * d('r') ** 2; extra.push(['Curved surface only', `${g(2 * PI * d('r') ** 2)} ${u}²`]); break;
    case 'cyl': V = PI * d('r') ** 2 * d('h'); S = 2 * PI * d('r') * (d('r') + d('h')); extra.push(['Side (lateral) area', `${g(2 * PI * d('r') * d('h'))} ${u}²`]); break;
    case 'tube': if (d('r') >= d('R')) throw new ToolError('The inner radius must be smaller than the outer radius.'); V = PI * (d('R') ** 2 - d('r') ** 2) * d('h'); S = 2 * PI * (d('R') + d('r')) * d('h') + 2 * PI * (d('R') ** 2 - d('r') ** 2); extra.push(['Inside (hollow) volume', `${g(PI * d('r') ** 2 * d('h'))} ${u}³`]); break;
    case 'cone': { const sl = Math.hypot(d('r'), d('h')); V = (PI * d('r') ** 2 * d('h')) / 3; S = PI * d('r') * (d('r') + sl); extra.push(['Slant height', `${g(sl)} ${u}`], ['Side (lateral) area', `${g(PI * d('r') * sl)} ${u}²`]); break; }
    case 'frustum': { const sl = Math.hypot(d('R') - d('r'), d('h')); V = (PI * d('h') * (d('R') ** 2 + d('R') * d('r') + d('r') ** 2)) / 3; S = PI * (d('R') + d('r')) * sl + PI * (d('R') ** 2 + d('r') ** 2); extra.push(['Slant height', `${g(sl)} ${u}`]); break; }
    case 'pyramid': { const sl = Math.hypot(d('a') / 2, d('h')); V = (d('a') ** 2 * d('h')) / 3; S = d('a') ** 2 + 2 * d('a') * sl; extra.push(['Slant height', `${g(sl)} ${u}`]); break; }
    case 'prism': { const t = wrap(() => E.solveTriangle({ a: d('a'), b: d('b'), c: d('c') })[0]), x = E.triangleExtras(t); V = x.area * d('l'); S = 2 * x.area + x.perimeter * d('l'); break; }
    case 'capsule': V = PI * d('r') ** 2 * ((4 / 3) * d('r') + d('a')); S = 2 * PI * d('r') * (2 * d('r') + d('a')); break;
    case 'ellipsoid': { const a = d('a'), b = d('b'), c = d('c'), p = 1.6075; V = (4 / 3) * PI * a * b * c; S = 4 * PI * (((a * b) ** p + (a * c) ** p + (b * c) ** p) / 3) ** (1 / p); extra.push(['Surface method', 'Knud Thomsen approximation (±1.1%)']); break; }
    case 'torus': if (d('r') > d('R')) throw new ToolError('The tube radius cannot be larger than the major radius.'); V = 2 * PI ** 2 * d('R') * d('r') ** 2; S = 4 * PI ** 2 * d('R') * d('r'); break;
  }
  if (!(V > 0)) throw new ToolError('Enter positive measurements.');
  const m3 = V * TO_M[u] ** 3;
  return out([['Volume', `${g(V)} ${u}³`], ['Surface area', `${g(S)} ${u}²`], ...extra, ['Litres', g(m3 * 1000)], ['US gallons', g(m3 / 0.003785411784)], ['Cubic feet', g(m3 / 0.028316846592)]], '');
});
const circle = calc([sel('k', 'I know the', [['r', 'Radius'], ['d', 'Diameter'], ['c', 'Circumference'], ['a', 'Area']], 'r'), num('v', 'Value', 10, 0)], o => {
  const v = N(o.v); need(v); if (v <= 0) throw new ToolError('Enter a positive value.');
  const r = o.k === 'r' ? v : o.k === 'd' ? v / 2 : o.k === 'c' ? v / (2 * Math.PI) : Math.sqrt(v / Math.PI);
  return out([['Radius', g(r)], ['Diameter', g(2 * r)], ['Circumference', g(2 * Math.PI * r)], ['Area', g(Math.PI * r * r)], ['Sphere of this radius — volume', g((4 / 3) * Math.PI * r ** 3)], ['Sphere — surface area', g(4 * Math.PI * r * r)]], 'Units follow your input: if the radius is in cm, the area is in cm².');
});
const triangle = calc([txt('a', 'Side a', '7'), txt('b', 'Side b', '9'), txt('c', 'Side c', ''), txt('A', 'Angle A (°, opposite a)', ''), txt('B', 'Angle B (°, opposite b)', ''), txt('C', 'Angle C (°, opposite c)', '60')], o => {
  const v = (k: string) => { const s = String(o[k]).trim(); return s === '' ? undefined : Number(s); };
  const sols = wrap(() => E.solveTriangle({ a: v('a'), b: v('b'), c: v('c'), A: v('A'), B: v('B'), C: v('C') }));
  const rows: [string, string][] = [];
  sols.forEach((t, i) => { const x = E.triangleExtras(t), p = sols.length > 1 ? `Solution ${i + 1}: ` : ''; rows.push([`${p}Sides a, b, c`, `${g(t.a)}, ${g(t.b)}, ${g(t.c)}`], [`${p}Angles A, B, C`, `${f(t.A, 4)}°, ${f(t.B, 4)}°, ${f(t.C, 4)}°`], [`${p}Area`, g(x.area)], [`${p}Perimeter`, g(x.perimeter)], [`${p}Heights to a, b, c`, `${g(x.ha)}, ${g(x.hb)}, ${g(x.hc)}`], [`${p}Inradius / circumradius`, `${g(x.inradius)} / ${g(x.circumradius)}`]); });
  rows.unshift(['Triangle type', (() => { const t = sols[0], eq = (x: number, y: number) => Math.abs(x - y) < 1e-9 * Math.max(x, y); const sides = eq(t.a, t.b) && eq(t.b, t.c) ? 'equilateral' : eq(t.a, t.b) || eq(t.b, t.c) || eq(t.a, t.c) ? 'isosceles' : 'scalene'; const mx = Math.max(t.A, t.B, t.C); return `${sides}, ${Math.abs(mx - 90) < 1e-6 ? 'right' : mx > 90 ? 'obtuse' : 'acute'}${sols.length > 1 ? ' (two triangles fit — the ambiguous case)' : ''}`; })()]);
  return out(rows, 'Fill in any three values, including at least one side, and leave the rest blank. Works for SSS, SAS, ASA, AAS and the ambiguous SSA case.');
});
const right = calc([txt('a', 'Leg a', '3'), txt('b', 'Leg b', '4'), txt('c', 'Hypotenuse c', ''), txt('A', 'Angle A (°, opposite a)', '')], o => {
  const v = (k: string) => { const s = String(o[k]).trim(); return s === '' ? undefined : Number(s); };
  const known = ['a', 'b', 'c', 'A'].filter(k => v(k) !== undefined); if (known.length !== 2) throw new ToolError('Enter exactly two values (and at least one length).');
  let { a, b, c } = { a: v('a'), b: v('b'), c: v('c') }; const A = v('A');
  if (A !== undefined) { if (!(A > 0 && A < 90)) throw new ToolError('Angle A must be between 0 and 90°.'); const t = (A * Math.PI) / 180; if (a !== undefined) { c = a / Math.sin(t); b = a / Math.tan(t); } else if (b !== undefined) { a = b * Math.tan(t); c = b / Math.cos(t); } else if (c !== undefined) { a = c * Math.sin(t); b = c * Math.cos(t); } else throw new ToolError('Enter one length as well as the angle.'); }
  else if (c === undefined) c = Math.hypot(a!, b!); else if (a === undefined) { if (!(c > b!)) throw new ToolError('The hypotenuse must be the longest side.'); a = Math.sqrt(c * c - b! * b!); } else { if (!(c > a)) throw new ToolError('The hypotenuse must be the longest side.'); b = Math.sqrt(c * c - a * a); }
  const angA = (Math.atan2(a!, b!) * 180) / Math.PI;
  return out([['Leg a', g(a!)], ['Leg b', g(b!)], ['Hypotenuse c', g(c!)], ['Angle A', `${f(angA, 4)}°`], ['Angle B', `${f(90 - angA, 4)}°`], ['Area', g((a! * b!) / 2)], ['Perimeter', g(a! + b! + c!)], ['Height to hypotenuse', g((a! * b!) / c!)]], 'Pythagoras: a² + b² = c². Enter any two values.');
});
const points = calc([txt('p1', 'Point 1 (x, y)', '1, 2'), txt('p2', 'Point 2 (x, y)', '7, 10')], o => {
  const rd = (s: unknown) => { const n = String(s).split(/[,\s]+/).filter(Boolean).map(Number); if (n.length !== 2 || n.some(x => !Number.isFinite(x))) throw new ToolError('Write each point as “x, y”.'); return n; };
  const [x1, y1] = rd(o.p1), [x2, y2] = rd(o.p2), dx = x2 - x1, dy = y2 - y1, m = dy / dx;
  return out([['Distance', g(Math.hypot(dx, dy))], ['Slope (rise / run)', dx === 0 ? 'vertical (undefined)' : g(m)], ['Angle from the x-axis', `${f((Math.atan2(dy, dx) * 180) / Math.PI, 4)}°`], ['Midpoint', `(${g((x1 + x2) / 2)}, ${g((y1 + y2) / 2)})`], ['Line equation', dx === 0 ? `x = ${g(x1)}` : `y = ${g(m)}x ${y1 - m * x1 < 0 ? '−' : '+'} ${g(Math.abs(y1 - m * x1))}`], ['Grade', dx === 0 ? '—' : `${f(m * 100, 3)}%`]], '');
});
const quat = calc([sel('dir', 'Convert', [['e2q', 'Euler angles → quaternion'], ['q2e', 'Quaternion → Euler angles']], 'e2q'), ...when('dir', 'e2q', [num('yaw', 'Yaw / heading (Z, °)', 30), num('pitch', 'Pitch (Y, °)', 15), num('roll', 'Roll (X, °)', 10)]), ...when('dir', 'q2e', [num('w', 'w', 0.951), num('x', 'x', 0.0498), num('y', 'y', 0.1555), num('z', 'z', 0.2611)])], o => {
  if (o.dir === 'e2q') { const [w, x, y, z] = E.eulerToQuat(N(o.yaw), N(o.pitch), N(o.roll)); return out([['Quaternion (w, x, y, z)', [w, x, y, z].map(v => v.toFixed(6)).join(', ')], ['Rotation angle', `${f((2 * Math.acos(Math.min(1, Math.abs(w))) * 180) / Math.PI, 4)}°`], ['Axis', (() => { const s = Math.sqrt(1 - w * w); return s < 1e-9 ? 'none (identity)' : [x / s, y / s, z / s].map(v => v.toFixed(4)).join(', '); })()]], 'Aerospace convention: rotate by yaw about Z, then pitch about Y, then roll about X (intrinsic Z-Y′-X″).'); }
  const [yaw, pitch, roll] = wrap(() => E.quatToEuler(N(o.w), N(o.x), N(o.y), N(o.z)));
  return out([['Yaw (Z)', `${f(yaw, 4)}°`], ['Pitch (Y)', `${f(pitch, 4)}°`], ['Roll (X)', `${f(roll, 4)}°`]], Math.abs(Math.abs(pitch) - 90) < 0.01 ? 'Pitch is ±90° (gimbal lock): yaw and roll are not unique here.' : 'The quaternion is normalised first.');
});
export const geometryTools = combine({ id: 'geometry-calculators', name: 'Geometry: Shapes, Solids & Triangles', description: 'Area and perimeter of 2D shapes, volume and surface area of 3D solids, a circle solver, a triangle solver (any three values), right triangles, the line between two points, and Euler ⇄ quaternion rotations.', icon: 'ruler', category: 'mathlab', audience: 'consumer', calcLayout: true, modeLabel: 'Calculator', keywords: ['area calculator', 'perimeter', 'volume calculator', 'surface area', 'circle calculator', 'triangle calculator', 'right triangle', 'pythagorean theorem', 'slope', 'distance between points', 'cylinder volume', 'sphere volume', 'cone', 'quaternion', 'euler angles'],
  aboutByMode: {
    shape2d: about('Area & perimeter of shapes', 'Area and perimeter of squares, rectangles, circles, triangles, ellipses, trapezoids, parallelograms, rhombuses, regular polygons, sectors and rings.', 'The ellipse perimeter uses Ramanujan’s very accurate approximation.'),
    solid3d: about('Volume & surface area', 'Volume and surface area of cubes, boxes, spheres, cylinders, tubes, cones, frustums, pyramids, prisms, capsules, ellipsoids and tori, with the volume in litres and gallons.', 'Pick the unit your measurements are in.'),
    circle: about('Circle calculator', 'Give any one of radius, diameter, circumference or area to get the others.', ''),
    triangle: about('Triangle solver', 'Solve any triangle from three known values: sides, angles or a mix.', 'When two sides and a non-included angle are given there may be two different triangles; both are shown.'),
    right: about('Right triangle & Pythagoras', 'Solve a right-angled triangle from any two values: two sides, or a side and an angle.', 'a² + b² = c², where c is the hypotenuse.'),
    points: about('Distance & slope between two points', 'Distance, slope, angle, midpoint and line equation for two points on a plane.', ''),
    quat: about('Euler angles ⇄ quaternion', 'Convert a 3D rotation between yaw/pitch/roll angles and a unit quaternion.', 'Uses the Z-Y-X (yaw, pitch, roll) order common in aerospace, robotics and game engines.'),
  } }, [member('shape2d', 'Area & perimeter (2D shapes)', shape2d, 'Shapes'), member('solid3d', 'Volume & surface area (3D solids)', solid3d, 'Shapes'), member('circle', 'Circle solver', circle, 'Shapes'), member('triangle', 'Triangle solver (any 3 values)', triangle, 'Triangles'), member('right', 'Right triangle & Pythagoras', right, 'Triangles'), member('points', 'Distance & slope between points', points, 'Coordinates'), member('quat', 'Euler angles ⇄ quaternion', quat, 'Coordinates')]);

// ══ Calendar, clock & zodiac ═══════════════════════════════════════════════
const clock = calc([txt('t', 'Time (e.g. 14:30, 2:30 pm, 0930)', '2:45 pm')], o => {
  const p = parseTime(String(o.t)); if (!p) throw new ToolError('Could not read that time. Try 14:30 or 2:30 pm.');
  const h12 = p.h % 12 || 12, ap = p.h < 12 ? 'AM' : 'PM', mm = String(p.min).padStart(2, '0');
  return out([['24-hour', `${String(p.h).padStart(2, '0')}:${mm}`], ['12-hour', `${h12}:${mm} ${ap}`], ['Military', `${String(p.h).padStart(2, '0')}${mm} hours`], ['Minutes after midnight', String(p.h * 60 + p.min)], ['Fraction of the day', (p.h / 24 + p.min / 1440).toFixed(6)]], 'Midnight is 12:00 AM (00:00) and noon is 12:00 PM (12:00).');
});
const julian = calc([sel('dir', 'Convert', [['to', 'Date & time (UTC) → Julian Date'], ['from', 'Julian Date → date & time']], 'to'), ...when('dir', 'to', [txt('d', 'Date', TODAY), txt('t', 'Time (UTC)', '12:00')]), ...when('dir', 'from', [num('jd', 'Julian Date', 2461388.0)])], o => {
  let ms: number;
  if (o.dir === 'to') { const d = date(o.d), t = parseTime(String(o.t) || '0:00'); if (!t) throw new ToolError('Could not read the time.'); ms = +d + (t.h * 60 + t.min) * 60000; } else { need(N(o.jd)); ms = E.fromJulianDate(N(o.jd)); }
  const jd = E.julianDate(ms), d = new Date(ms); if (isNaN(+d)) throw new ToolError('That Julian Date is out of range.');
  const doy = Math.floor((ms - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000) + 1;
  return out([['Julian Date (JD)', jd.toFixed(6)], ['Modified Julian Date (MJD)', (jd - 2400000.5).toFixed(6)], ['Date & time (UTC)', d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC')], ['Ordinal date (year-day)', `${d.getUTCFullYear()}-${String(doy).padStart(3, '0')}`], ['Day of the week', WD[d.getUTCDay()]], ['Unix time (s)', String(Math.floor(ms / 1000))]], 'The Julian Date counts days since noon on 1 January 4713 BC (proleptic Julian calendar) and is used in astronomy. Some industries say “Julian date” for the ordinal year-day, shown here too.');
});
const leap = calc([num('y', 'Year', new Date().getFullYear(), 1, 9999)], o => {
  const y = Math.floor(N(o.y)); need(y); let p = y - 1, n = y + 1; while (!E.isLeap(p)) p--; while (!E.isLeap(n)) n++;
  return out([[String(y), E.isLeap(y) ? 'is a leap year' : 'is not a leap year'], ['Days in the year', E.isLeap(y) ? '366' : '365'], ['Days in February', E.isLeap(y) ? '29' : '28'], ['Previous leap year', String(p)], ['Next leap year', String(n)], ['1 January falls on', WD[new Date(Date.UTC(y, 0, 1)).getUTCDay()]]], 'Gregorian rule: divisible by 4, except century years, which must be divisible by 400 (so 2000 was a leap year but 1900 was not).');
});
const weekday = calc([txt('d', 'Date', '1969-07-20')], o => {
  const d = date(o.d), y = d.getUTCFullYear(), doy = Math.floor((+d - Date.UTC(y, 0, 1)) / 86400000) + 1, days = Math.round((+d - +date(TODAY)) / 86400000);
  const t = new Date(+d); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); const wk = Math.ceil(((+t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return out([['Day of the week', WD[d.getUTCDay()]], ['Day of the year', `${doy} of ${E.isLeap(y) ? 366 : 365}`], ['ISO week', `${t.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`], ['Quarter', `Q${Math.floor(d.getUTCMonth() / 3) + 1}`], ['From today', days === 0 ? 'today' : days > 0 ? `in ${f(days, 0)} days` : `${f(-days, 0)} days ago`]], '');
});
const month = calc([num('y', 'Year', new Date().getFullYear(), 1, 9999), sel('m', 'Month', MON.map((n, i) => [String(i + 1), n] as [string, string]), String(new Date().getMonth() + 1)), sel('start', 'Week starts on', [['1', 'Monday'], ['0', 'Sunday']], '1')], o => {
  const y = Math.floor(N(o.y)), m = N(o.m) - 1, st = N(o.start), first = new Date(Date.UTC(y, m, 1)).getUTCDay(), len = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const head = Array.from({ length: 7 }, (_, i) => WD[(i + st) % 7].slice(0, 2)), lead = (first - st + 7) % 7, cells: string[] = [...Array(lead).fill(''), ...Array.from({ length: len }, (_, i) => String(i + 1))];
  while (cells.length % 7) cells.push('');
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => ({ cells: cells.slice(r * 7, r * 7 + 7) }));
  const text = `${MON[m]} ${y}\n${head.map(h => h.padStart(3)).join('')}\n${rows.map(r => r.cells.map(c => c.padStart(3)).join('')).join('\n')}`;
  return { text, calc: { headline: { label: 'Calendar', value: `${MON[m]} ${y}` }, tables: [{ head, rows: rows.map(r => ({ cells: [r.cells[0] || ' ', ...r.cells.slice(1)] })) }], notes: [`${len} days · starts on a ${WD[first]}`] } };
});
const zodiac = calc([txt('d', 'Date of birth', '1990-08-15')], o => {
  const d = date(o.d, 'date of birth'), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate(), cz = E.chineseZodiac(y), early = m === 1 || (m === 2 && day <= 20);
  const prev = E.chineseZodiac(y - 1);
  return out([['Western (sun) sign', E.westernZodiac(m, day)], ['Chinese zodiac', `${cz.element} ${cz.animal} (${cz.yin})`], ...(early ? [['Born before Chinese New Year?', `then ${prev.element} ${prev.animal}`] as [string, string]] : []), ['Birthstone', ['Garnet', 'Amethyst', 'Aquamarine', 'Diamond', 'Emerald', 'Pearl / alexandrite', 'Ruby', 'Peridot', 'Sapphire', 'Opal / tourmaline', 'Topaz / citrine', 'Turquoise / tanzanite'][m - 1]]], 'The Chinese year starts at the Lunar New Year (between 21 January and 20 February), so people born early in the year may belong to the previous animal.');
});
const pets = calc([sel('pet', 'Pet', [['dog-s', 'Dog — small (under 9 kg)'], ['dog-m', 'Dog — medium (9–23 kg)'], ['dog-l', 'Dog — large (over 23 kg)'], ['cat', 'Cat']], 'dog-m'), num('age', 'Age in years', 5, 0, 30, 0.5)], o => {
  const a = N(o.age); need(a); const yearly = { 'dog-s': 4, 'dog-m': 5, 'dog-l': 6, cat: 4 }[String(o.pet)]!;
  const human = a <= 1 ? 15 * a : a <= 2 ? 15 + 9 * (a - 1) : 24 + yearly * (a - 2);
  const rows: [string, string][] = [['Human-equivalent age', `${f(human, 1)} years`], ['Old “× 7” rule', `${f(a * 7, 1)} years`]];
  if (String(o.pet).startsWith('dog') && a > 0) rows.push(['Epigenetic-clock estimate', `${f(16 * Math.log(a) + 31, 1)} years`]);
  return out(rows, 'Uses the American Veterinary Medical Association guide: the first year is about 15 human years, the second about 9, then 4–6 a year depending on size. The epigenetic estimate (16 ln(age) + 31) comes from a 2019 study of Labradors.');
});
const timesheet = calc([txt('rows', 'One day per line: day start–end break(minutes)', 'Mon 09:00-17:30 30\nTue 08:45-17:15 45\nWed 09:00-18:00 60\nThu 09:00-17:00 30\nFri 09:00-15:30 30'), num('ot', 'Overtime after (hours per week)', 40, 0), num('rate', 'Hourly rate (0 = skip pay)', 0, 0), num('otx', 'Overtime multiplier', 1.5, 1)], o => {
  const lines = String(o.rows).split('\n').map(l => l.trim()).filter(Boolean); if (!lines.length) throw new ToolError('Add at least one day.');
  const rows: [string, string][] = []; let total = 0;
  for (const l of lines) {
    const m = l.match(/^(.*?)\s*(\d{1,2}[:.]?\d{0,2}\s*(?:am|pm)?)\s*[-–to]+\s*(\d{1,2}[:.]?\d{0,2}\s*(?:am|pm)?)(?:\s+(\d+))?\s*$/i); if (!m) throw new ToolError(`Could not read “${l}”. Use: Mon 09:00-17:30 30`);
    const a = parseTime(m[2]), b = parseTime(m[3]); if (!a || !b) throw new ToolError(`Could not read the times in “${l}”.`);
    let mins = b.h * 60 + b.min - (a.h * 60 + a.min); if (mins < 0) mins += 1440; mins -= +(m[4] ?? 0); if (mins < 0) throw new ToolError(`The break is longer than the shift in “${l}”.`);
    total += mins; rows.push([m[1] || `Day ${rows.length + 1}`, `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')} min (${f(mins / 60, 2)} h)`]);
  }
  const h = total / 60, reg = Math.min(h, N(o.ot)), otH = Math.max(0, h - N(o.ot)), rate = N(o.rate);
  return out([['Total', `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')} min (${f(h, 2)} h)`], ...rows, ['Regular hours', f(reg, 2)], ['Overtime hours', f(otH, 2)], ...(rate > 0 ? [['Pay', f(reg * rate + otH * rate * N(o.otx), 2)] as [string, string]] : [])], 'Shifts that end after midnight are handled. The last number on a line is the unpaid break in minutes.');
});
const laps = calc([txt('total', 'Target time (h:mm:ss or mm:ss)', '25:00'), num('laps', 'Number of laps', 12.5, 0.1), num('len', 'Lap length in metres (0 = skip pace)', 400, 0)], o => {
  const parts = String(o.total).split(':').map(Number); if (parts.some(x => !Number.isFinite(x)) || parts.length > 3) throw new ToolError('Write the time as h:mm:ss or mm:ss.');
  const sec = parts.reduce((a, x) => a * 60 + x, 0), n = N(o.laps), per = sec / n, fmt = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${r.toFixed(1).padStart(4, '0')}`; };
  const rows: [string, string][] = [['Time per lap', fmt(per)]]; const L = N(o.len);
  if (L > 0) rows.push(['Distance', `${f((L * n) / 1000, 3)} km`], ['Pace per km', fmt((sec / (L * n)) * 1000)], ['Pace per mile', fmt((sec / (L * n)) * 1609.344)], ['Speed', `${f((L * n) / sec * 3.6, 2)} km/h`]);
  const splits = Array.from({ length: Math.ceil(n) }, (_, i) => [String(i + 1), fmt(Math.min(i + 1, n) * per)]);
  const res = out(rows, 'Even pacing: each lap takes the same time.'); res.calc!.tables!.push({ title: 'Split times', head: ['Lap', 'Elapsed'], rows: splits.map(c => ({ cells: c })) }); return res;
});
export const calendarTools = combine({ id: 'calendar-tools', name: 'Calendar, Clock & Zodiac', description: '12 ⇄ 24-hour time, Julian dates, leap years, the day of the week for any date, a printable month calendar, Western and Chinese zodiac, pet ages, a weekly timesheet and lap times.', icon: 'cal', category: U, audience: 'consumer', calcLayout: true, modeLabel: 'Calculator', keywords: ['12 hour to 24 hour', 'military time', 'julian date', 'modified julian date', 'leap year', 'day of the week', 'what day was', 'calendar', 'chinese zodiac', 'star sign', 'dog years', 'cat years', 'timesheet', 'time card', 'hours worked', 'lap time', 'split times'],
  aboutByMode: {
    clock: about('12 ⇄ 24-hour time', 'Convert between 12-hour (AM/PM) and 24-hour or military time.', ''), julian: about('Julian Date converter', 'Convert a calendar date and time to the astronomical Julian Date and Modified Julian Date, and back.', ''),
    leap: about('Leap year checker', 'Check whether a year is a leap year, and find the previous and next ones.', ''), weekday: about('Day of the week', 'Find which day of the week any date falls on, its day of the year and ISO week.', ''),
    month: about('Month calendar', 'Show a calendar grid for any month and year; copy the text version.', ''), zodiac: about('Zodiac signs', 'Western star sign, Chinese zodiac animal and element, and birthstone for a birth date.', ''),
    pets: about('Pet age in human years', 'Convert a dog’s or cat’s age into human years.', ''), timesheet: about('Weekly timesheet', 'Total hours worked from start and end times with breaks, split into regular and overtime hours, with optional pay.', ''),
    laps: about('Lap & split times', 'Work out the time per lap and the split times needed to finish in a target time.', ''),
  } }, [member('clock', '12 ⇄ 24-hour time', clock, 'Time'), member('julian', 'Julian Date', julian, 'Time'), member('timesheet', 'Weekly timesheet', timesheet, 'Time'), member('laps', 'Lap & split times', laps, 'Time'), member('leap', 'Leap year', leap, 'Calendar'), member('weekday', 'Day of the week', weekday, 'Calendar'), member('month', 'Month calendar', month, 'Calendar'), member('zodiac', 'Zodiac & birthstone', zodiac, 'Fun'), member('pets', 'Dog & cat years', pets, 'Fun')]);

// ══ Weather, atmosphere & everyday science ═════════════════════════════════
const tempUnit = sel('tu', 'Temperature unit', [['C', '°C'], ['F', '°F']], 'C');
const toC = (v: number, u: unknown) => (u === 'F' ? ((v - 32) * 5) / 9 : v), showT = (c: number) => `${f(c, 1)} °C (${f((c * 9) / 5 + 32, 1)} °F)`;
const weather = calc([sel('k', 'Calculate', [['chill', 'Wind chill'], ['heat', 'Heat index'], ['dew', 'Dew point & humidex'], ['rh', 'Relative humidity from dew point']], 'chill'), num('t', 'Air temperature', -5), tempUnit, ...when('k', 'chill', [num('v', 'Wind speed', 30, 0), sel('vu', 'Wind unit', [['kmh', 'km/h'], ['mph', 'mph'], ['ms', 'm/s'], ['kn', 'knots']], 'kmh')]), ...when('k', ['heat', 'dew'], [num('h', 'Relative humidity (%)', 60, 1, 100)]), ...when('k', 'rh', [num('td', 'Dew point (same unit)', -10)])], o => {
  const t = toC(N(o.t), o.tu); need(t);
  if (o.k === 'chill') { const v = N(o.v) * ({ kmh: 1, mph: 1.609344, ms: 3.6, kn: 1.852 } as Record<string, number>)[String(o.vu)], wc = E.windChill(t, v); return out([['Feels like', showT(wc)], ['Air temperature', showT(t)], ['Frostbite risk', wc <= -48 ? 'high — within 2–5 minutes' : wc <= -40 ? 'high — within 5–10 minutes' : wc <= -28 ? 'moderate — within 10–30 minutes' : 'low']], 'Wind chill applies at or below 10 °C with wind above 4.8 km/h; otherwise the air temperature is shown.'); }
  if (o.k === 'heat') { const hi = E.heatIndex(t, N(o.h)), F = (hi * 9) / 5 + 32; return out([['Feels like', showT(hi)], ['Category', F >= 125 ? 'extreme danger' : F >= 103 ? 'danger' : F >= 90 ? 'extreme caution' : F >= 80 ? 'caution' : 'comfortable']], 'US National Weather Service heat index; meaningful above about 27 °C (80 °F).'); }
  if (o.k === 'dew') { const td = E.dewPoint(t, N(o.h)); return out([['Dew point', showT(td)], ['Humidex', `${f(E.humidex(t, td), 1)}`], ['Comfort', td < 10 ? 'dry' : td < 16 ? 'comfortable' : td < 18 ? 'slightly humid' : td < 21 ? 'humid' : td < 24 ? 'very humid' : 'oppressive']], 'Magnus formula (accurate to about 0.4 °C between −45 and 60 °C).'); }
  const td = toC(N(o.td), o.tu); if (td > t) throw new ToolError('The dew point cannot be above the air temperature.'); return out([['Relative humidity', `${f(E.relHumidity(t, td), 1)}%`], ['Humidex', f(E.humidex(t, td), 1)]], '');
});
const atmos = calc([num('z', 'Altitude', 10000), sel('zu', 'Altitude unit', [['m', 'metres'], ['ft', 'feet']], 'm'), num('dt', 'Temperature offset from standard (ISA + °C)', 0, -100, 100)], o => {
  const z = N(o.z) * (o.zu === 'ft' ? 0.3048 : 1); need(z); const s = wrap(() => E.isa(z)), T = s.T + N(o.dt), rho = s.p / (287.05287 * T);
  const pAlt = (1 - (s.p / 101325) ** 0.190284) * 145366.45; const dAlt = 145442.16 * (1 - ((rho / 1.225) ** 0.234969));
  return out([['Temperature', `${f(T - 273.15, 2)} °C (${f(T, 2)} K)`], ['Pressure', `${f(s.p / 100, 2)} hPa (${f(s.p / 6894.757, 3)} psi)`], ['Density', `${g(rho, 5)} kg/m³ (${f((rho / 1.225) * 100, 1)}% of sea level)`], ['Speed of sound', `${f(Math.sqrt(1.4 * 287.05287 * T), 2)} m/s (${f(Math.sqrt(1.4 * 287.05287 * T) * 1.943844, 1)} kn)`], ['Dynamic viscosity', `${g((1.458e-6 * T ** 1.5) / (T + 110.4), 5)} Pa·s`], ['Gravity', `${f(s.g, 4)} m/s²`], ['Pressure altitude', `${f(pAlt, 0)} ft`], ['Density altitude', `${f(dAlt, 0)} ft`]], 'International Standard Atmosphere (ISO 2533), valid to 86 km. Use the temperature offset for a hotter or colder day — this changes density altitude, which matters for aircraft and engine performance.');
});
const halfLife = calc([sel('k', 'Solve for', [['n', 'Amount remaining'], ['t', 'Time elapsed'], ['h', 'Half-life']], 'n'), num('n0', 'Starting amount', 100, 0), ...when('k', ['t', 'h'], [num('n', 'Amount remaining', 25, 0)]), ...when('k', ['n', 'h'], [num('t', 'Time elapsed', 10, 0)]), ...when('k', ['n', 't'], [num('h', 'Half-life (same time unit)', 5.27, 0)]), sel('iso', 'Or load an isotope’s half-life', [['', '— none —'], ['5730', 'Carbon-14 (5 730 years)'], ['5.2714', 'Cobalt-60 (5.27 years)'], ['30.08', 'Caesium-137 (30.1 years)'], ['8.0252', 'Iodine-131 (8.03 days)'], ['1600', 'Radium-226 (1 600 years)'], ['24110', 'Plutonium-239 (24 110 years)'], ['4.468e9', 'Uranium-238 (4.47 billion years)'], ['3.8235', 'Radon-222 (3.82 days)'], ['12.32', 'Tritium (12.3 years)'], ['6.0067', 'Technetium-99m (6.01 hours)']], '')], o => {
  const n0 = N(o.n0), h = o.iso ? Number(o.iso) : N(o.h), t = N(o.t), n = N(o.n);
  let rows: [string, string][];
  if (o.k === 'n') { need(n0, h, t); const r = n0 * 0.5 ** (t / h); rows = [['Amount remaining', g(r)], ['Fraction remaining', `${f((r / n0) * 100, 4)}%`], ['Half-lives elapsed', f(t / h, 4)]]; }
  else if (o.k === 't') { need(n0, h, n); if (!(n > 0 && n <= n0)) throw new ToolError('The remaining amount must be between 0 and the starting amount.'); rows = [['Time elapsed', g((h * Math.log(n0 / n)) / Math.LN2)], ['Half-lives elapsed', f(Math.log2(n0 / n), 4)]]; }
  else { need(n0, t, n); if (!(n > 0 && n < n0)) throw new ToolError('The remaining amount must be between 0 and the starting amount.'); rows = [['Half-life', g((t * Math.LN2) / Math.log(n0 / n))]]; }
  const hh = o.k === 'h' ? (t * Math.LN2) / Math.log(n0 / n) : h;
  return out([...rows, ['Decay constant λ', `${g(Math.LN2 / hh)} per time unit`], ['Mean lifetime τ', g(hh / Math.LN2)]], 'N = N₀ × (½)^(t / T½). Keep the time units the same throughout (all years, all days…). Works for drug elimination and other exponential decay too.');
});
const mixing = calc([txt('rows', 'One sample per line: mass (kg), temperature (°C), phase (water/ice/steam)', '2, 80, water\n0.5, -10, ice')], o => {
  let m = 0, H = 0; const lines = String(o.rows).split('\n').map(l => l.trim()).filter(Boolean); if (lines.length < 2) throw new ToolError('Enter at least two samples.');
  for (const l of lines) { const p = l.split(/[,;\s]+/).filter(Boolean); const mass = Number(p[0]), t = Number(p[1]), ph = (p[2] ?? (t < 0 ? 'ice' : t > 100 ? 'steam' : 'water')).toLowerCase(); if (!(mass > 0) || !Number.isFinite(t) || !['ice', 'water', 'steam'].includes(ph)) throw new ToolError(`Could not read “${l}”. Use: 2, 80, water`); m += mass; H += mass * wrap(() => E.waterEnthalpy(t, ph as 'ice')); }
  const r = E.mixState(H / m);
  return out([['Final temperature', `${f(r.t, 2)} °C`], ['Final state', r.state], ['Total mass', `${f(m, 3)} kg`]], 'Energy balance with no heat lost to the container or the air, at sea-level pressure. Latent heats: melting 334 kJ/kg, boiling 2257 kJ/kg.');
});
const water = calc([sel('dir', 'I have', [['v', 'A volume of water'], ['m', 'A mass of water']], 'v'), num('x', 'Amount', 1), sel('vu', 'Volume unit', [['L', 'litres'], ['mL', 'millilitres'], ['m3', 'cubic metres'], ['gal', 'US gallons'], ['igal', 'imperial gallons'], ['ft3', 'cubic feet'], ['cup', 'US cups'], ['floz', 'US fluid ounces']], 'L'), sel('mu', 'Mass unit', [['kg', 'kilograms'], ['g', 'grams'], ['lb', 'pounds'], ['oz', 'ounces'], ['t', 'tonnes']], 'kg'), num('t', 'Water temperature (°C)', 4, 0, 100)], o => {
  const VU: Record<string, number> = { L: 1e-3, mL: 1e-6, m3: 1, gal: 0.003785411784, igal: 0.00454609, ft3: 0.028316846592, cup: 0.0002365882365, floz: 2.95735295625e-5 }, MU: Record<string, number> = { kg: 1, g: 1e-3, lb: 0.45359237, oz: 0.028349523125, t: 1000 };
  const rho = E.waterDensity(N(o.t)), x = N(o.x); need(x, rho);
  if (o.dir === 'v') { const kg = x * VU[String(o.vu)] * rho; return out([[`Mass`, `${g(kg / MU[String(o.mu)])} ${o.mu}`], ['Kilograms', g(kg)], ['Pounds', g(kg / 0.45359237)], ['Density used', `${f(rho, 4)} kg/m³ at ${N(o.t)} °C`]], 'Pure water. Water is densest at 4 °C; sea water is about 2.5% heavier.'); }
  const m3 = (x * MU[String(o.mu)]) / rho; return out([['Volume', `${g(m3 / VU[String(o.vu)])} ${o.vu}`], ['Litres', g(m3 * 1000)], ['US gallons', g(m3 / 0.003785411784)], ['Density used', `${f(rho, 4)} kg/m³ at ${N(o.t)} °C`]], 'Pure water. Water is densest at 4 °C; sea water is about 2.5% heavier.');
});
const sugar = calc([sel('k', 'I have', [['sg', 'Specific gravity (SG)'], ['brix', '°Brix'], ['plato', '°Plato'], ['baume', '°Baumé']], 'brix'), num('v', 'Value', 12), num('fg', 'Final gravity, for brewing ABV (0 = skip)', 0, 0)], o => {
  const v = N(o.v); need(v);
  const sg = o.k === 'sg' ? v : o.k === 'brix' ? E.brixToSG(v) : o.k === 'plato' ? E.platoToSG(v) : E.baumeToSG(v);
  if (!(sg > 0.95 && sg < 1.6)) throw new ToolError('That is outside the range these scales cover (SG 0.95–1.6).');
  const fg = N(o.fg), rows: [string, string][] = [['Specific gravity', sg.toFixed(4)], ['°Brix', f(E.sgToBrix(sg), 2)], ['°Plato', f(E.sgToPlato(sg), 2)], ['°Baumé', f(E.sgToBaume(sg), 2)], ['Sugar per litre (≈)', `${f(E.sgToBrix(sg) * sg * 10, 0)} g`]];
  if (fg > 0) rows.push(['Alcohol by volume (OG→FG)', `${f((sg - fg) * 131.25, 2)}%`], ['Apparent attenuation', `${f(((sg - fg) / (sg - 1)) * 100, 1)}%`]);
  return out(rows, '°Brix is grams of sucrose per 100 g of solution; °Plato is nearly the same scale used in brewing; °Baumé (heavy liquids) = 145 − 145 / SG. Readings assume 20 °C.');
});
const planets = calc([num('w', 'Your weight on Earth', 70, 0), sel('u', 'Unit', [['kg', 'kg'], ['lb', 'lb'], ['st', 'stone']], 'kg')], o => {
  const w = N(o.w); need(w); return out(E.GRAVITY.map(([n, gv]) => [n, `${f((w * gv) / 9.80665, 1)} ${o.u}`] as [string, string]), 'Your mass is the same everywhere; this is what a bathroom scale calibrated on Earth would read, using each body’s surface gravity (cloud tops for the gas giants).');
});
const COC: [string, string, number][] = [['ff', 'Full frame (35 mm)', 0.03], ['apsc', 'APS-C (1.5×)', 0.02], ['canon', 'APS-C Canon (1.6×)', 0.019], ['mft', 'Micro Four Thirds', 0.015], ['1in', '1-inch sensor', 0.011], ['mf', 'Medium format 44×33', 0.037], ['phone', 'Phone (main camera)', 0.004]];
const dof = calc([num('fl', 'Focal length (mm)', 50, 1), num('N', 'Aperture (f-number)', 2.8, 0.7), num('s', 'Subject distance (m)', 3, 0.01), sel('sensor', 'Sensor', COC.map(([k, l]) => [k, l] as [string, string]), 'ff')], o => {
  const fl = N(o.fl), n = N(o.N), s = N(o.s) * 1000, c = COC.find(x => x[0] === o.sensor)![2]; need(fl, n, s);
  const H = (fl * fl) / (n * c) + fl, near = (s * (H - fl)) / (H + s - 2 * fl), far = s < H ? (s * (H - fl)) / (H - s) : Infinity;
  return out([['Depth of field', far === Infinity ? 'to infinity' : `${f((far - near) / 1000, 3)} m`], ['Near limit', `${f(near / 1000, 3)} m`], ['Far limit', far === Infinity ? '∞' : `${f(far / 1000, 3)} m`], ['Hyperfocal distance', `${f(H / 1000, 3)} m`], ['In front / behind', far === Infinity ? '—' : `${f(((s - near) / (far - near)) * 100, 0)}% / ${f(((far - s) / (far - near)) * 100, 0)}%`], ['Circle of confusion', `${c} mm`]], 'Focus at the hyperfocal distance to keep everything from half that distance to infinity acceptably sharp.');
});
export const scienceTools = combine({ id: 'science-calculators', name: 'Weather, Atmosphere & Everyday Science', description: 'Wind chill, heat index, dew point and humidity; the standard atmosphere at any altitude; radioactive half-life; mixing water, ice and steam; water volume ⇄ weight; Brix, Plato, Baumé and SG; weight on other planets; and photographic depth of field.', icon: 'flask', category: U, audience: 'consumer', calcLayout: true, modeLabel: 'Calculator', keywords: ['wind chill', 'heat index', 'feels like', 'dew point', 'relative humidity', 'humidex', 'standard atmosphere', 'air density', 'density altitude', 'pressure altitude', 'half-life', 'radioactive decay', 'carbon dating', 'mixing water temperature', 'water weight', 'brix', 'baume', 'plato', 'specific gravity', 'abv', 'weight on mars', 'depth of field', 'hyperfocal'],
  aboutByMode: {
    weather: about('Wind chill, heat index & dew point', 'How cold or hot it feels, the dew point and humidex from humidity, or humidity from the dew point.', ''), atmos: about('Standard atmosphere', 'Temperature, pressure, density, speed of sound and viscosity of air at any altitude up to 86 km.', ''),
    halflife: about('Half-life & decay', 'How much of a radioactive isotope (or drug) remains after a time, how long it takes to decay to an amount, or the half-life from two measurements.', ''), mixing: about('Mixing water, ice & steam', 'The final temperature and state when you mix samples of water, ice and steam.', ''),
    water: about('Water volume ⇄ weight', 'Weight of a volume of water, or the volume of a weight of water, at any temperature.', ''), sugar: about('Brix, Plato, Baumé & specific gravity', 'Convert sugar-content scales used for juice, wine, beer, syrup and honey, and estimate the ABV of a brew.', ''),
    planets: about('Weight on other planets', 'What you would weigh on the Moon, Mars, Jupiter and other bodies in the solar system.', ''), dof: about('Depth of field', 'Near and far limits of sharp focus, depth of field and hyperfocal distance for any lens, aperture and sensor.', ''),
  } }, [member('weather', 'Wind chill, heat index & dew point', weather, 'Weather'), member('atmos', 'Standard atmosphere (altitude)', atmos, 'Weather'), member('halflife', 'Half-life & decay', halfLife, 'Physics & chemistry'), member('mixing', 'Mixing water, ice & steam', mixing, 'Physics & chemistry'), member('water', 'Water volume ⇄ weight', water, 'Physics & chemistry'), member('sugar', 'Brix, Plato, Baumé & SG', sugar, 'Food & drink'), member('planets', 'Weight on other planets', planets, 'Fun'), member('dof', 'Depth of field (photography)', dof, 'Photography')]);

// ══ Workshop & trade ═══════════════════════════════════════════════════════
const sieve = calc([sel('k', 'Look up by', [['mesh', 'US mesh number'], ['um', 'Particle / opening size (µm)']], 'mesh'), ...when('k', 'mesh', [sel('mesh', 'Mesh', E.SIEVES.map(([m, u]) => [m, `No. ${m} (${u} µm)`] as [string, string]), '200')]), ...when('k', 'um', [num('um', 'Size (µm)', 100, 1)])], o => {
  if (o.k === 'mesh') { const [m, u] = E.SIEVES.find(x => x[0] === o.mesh)!; return out([[`No. ${m}`, `${f(u, 0)} µm opening`], ['Millimetres', f(u / 1000, 3)], ['Inches', f(u / 25400, 4)]], 'ASTM E11 / ISO 3310-1 test sieves.'); }
  const um = N(o.um); need(um); const pass = E.SIEVES.filter(([, u]) => u >= um).pop(), stop = E.SIEVES.find(([, u]) => u < um);
  return out([['Particles pass through', pass ? `No. ${pass[0]} (${pass[1]} µm) and coarser` : 'none of the standard sieves'], ['Particles are held on', stop ? `No. ${stop[0]} (${stop[1]} µm) and finer` : 'every standard sieve'], ['Millimetres', f(um / 1000, 3)]], 'ASTM E11 / ISO 3310-1 test sieves.');
});
const GAUGE_SYS: [string, string][] = [['steel', 'Sheet steel (Manufacturers’ Standard)'], ['galvanized', 'Galvanised steel'], ['stainless', 'Stainless steel'], ['aluminum', 'Aluminium & brass (B&S / AWG)'], ['swg', 'Wire — Imperial SWG'], ['bwg', 'Wire & tube — Birmingham BWG'], ['awg', 'Wire — American AWG']];
const gauge = calc([sel('sys', 'Gauge system', GAUGE_SYS, 'steel'), txt('g', 'Gauge number (e.g. 16, 4/0)', '16')], o => {
  const sys = String(o.sys), gs = String(o.g).trim(); let inch: number | undefined;
  if (sys in E.SHEET) inch = E.SHEET[sys][gs]; else if (sys === 'swg') inch = E.SWG.find(x => x[0] === gs)?.[1]; else if (sys === 'bwg') inch = E.BWG.find(x => x[0] === gs)?.[1];
  else { const n = /^(\d)\/0$/.test(gs) ? 1 - +gs[0] : Number(gs); if (Number.isFinite(n) && n >= -3 && n <= 40) inch = E.awgInches(n); }
  if (inch === undefined) throw new ToolError(`Gauge ${gs} is not in the ${GAUGE_SYS.find(x => x[0] === sys)![1]} table.`);
  const others = GAUGE_SYS.filter(([k]) => k !== sys).map(([k, l]) => { const tbl: [string, number][] = k in E.SHEET ? Object.entries(E.SHEET[k]).map(([a, b]) => [a, b]) : k === 'swg' ? E.SWG : k === 'bwg' ? E.BWG : Array.from({ length: 44 }, (_, i) => [i - 3 <= 0 ? `${1 - (i - 3)}/0`.replace('1/0', '0') : String(i - 3), E.awgInches(i - 3)] as [string, number]); const best = tbl.reduce((a, b) => (Math.abs(b[1] - inch!) < Math.abs(a[1] - inch!) ? b : a)); return [`Nearest ${l}`, `${best[0]} (${best[1].toFixed(4)} in)`] as [string, string]; });
  const steelLb = inch * 40.8;
  return out([['Thickness', `${inch.toFixed(4)} in`], ['Millimetres', `${f(inch * 25.4, 3)} mm`], ...(sys in E.SHEET || sys === 'aluminum' ? [['Weight (steel, per ft²)', `${f(steelLb, 3)} lb`] as [string, string]] : [['Cross-section', `${f((Math.PI / 4) * (inch * 25.4) ** 2, 4)} mm²`] as [string, string]]), ...others], 'Gauge numbers mean different thicknesses in each system — always check which one a drawing or supplier uses.');
});
const nails = calc([sel('n', 'Penny size', E.NAILS.map(([p, l]) => [p, `${p} (${l} in)`] as [string, string]), '16d')], o => {
  const [p, l, wg, per] = E.NAILS.find(x => x[0] === o.n)!;
  return out([[`${p} common nail`, `${l} in long (${f(l * 25.4, 1)} mm)`], ['Wire gauge', wg], ['Approximate count', `${per} per lb (${f(per / 0.45359237, 0)} per kg)`], ['Typical use', l <= 1.5 ? 'trim, moulding, thin panelling' : l <= 2.5 ? 'sheathing, subfloor, siding' : l <= 3.5 ? 'framing (studs, joists)' : 'heavy framing and timbers']], 'US common nails. “d” is the old English penny; box, finish and ring-shank nails of the same penny size are thinner, so counts per pound are higher.');
});
const cutting = calc([sel('k', 'Calculate', [['rpm', 'Spindle speed from cutting speed'], ['sfm', 'Cutting speed from spindle speed']], 'rpm'), num('d', 'Tool or workpiece diameter', 12, 0.01), sel('du', 'Diameter unit', [['mm', 'mm'], ['in', 'inches']], 'mm'), ...when('k', 'rpm', [num('v', 'Cutting speed', 100, 0), sel('vu', 'Speed unit', [['mmin', 'm/min'], ['sfm', 'surface ft/min (SFM)']], 'mmin')]), ...when('k', 'sfm', [num('rpm', 'Spindle speed (rpm)', 2650, 0)]), num('fz', 'Feed per tooth (chip load, 0 = skip)', 0.05, 0), num('z', 'Number of flutes / teeth', 4, 1)], o => {
  const dmm = N(o.d) * (o.du === 'in' ? 25.4 : 1); need(dmm);
  const rpm = o.k === 'rpm' ? (N(o.v) * (o.vu === 'sfm' ? 0.3048 : 1) * 1000) / (Math.PI * dmm) : N(o.rpm), vc = (Math.PI * dmm * rpm) / 1000;
  const feed = N(o.fz) * N(o.z) * rpm;
  return out([['Spindle speed', `${f(rpm, 0)} rpm`], ['Cutting speed', `${f(vc, 1)} m/min (${f(vc / 0.3048, 0)} SFM)`], ...(N(o.fz) > 0 ? [['Feed rate', `${f(feed, 1)} ${o.du === 'in' ? 'in' : 'mm'}/min`] as [string, string]] : [])], 'rpm = cutting speed ÷ (π × diameter). Typical cutting speeds: aluminium 200–300 m/min, mild steel 20–30 m/min (HSS) or 100–200 (carbide), stainless 10–20 (HSS). Enter the chip load in the same length unit as the diameter.');
});
const motor = calc([sel('k', 'Calculate', [['amps', 'Current from horsepower'], ['hp', 'Horsepower from current']], 'amps'), sel('ph', 'Supply', [['1', 'Single-phase AC'], ['3', 'Three-phase AC'], ['dc', 'DC']], '3'), num('v', 'Voltage', 400, 1), ...when('k', 'amps', [num('hp', 'Motor output (hp)', 10, 0)]), ...when('k', 'hp', [num('a', 'Current (A)', 15, 0)]), num('eff', 'Efficiency (%)', 90, 1, 100), num('pf', 'Power factor (AC)', 0.85, 0.1, 1)], o => {
  const V = N(o.v), eff = N(o.eff) / 100, pf = o.ph === 'dc' ? 1 : N(o.pf), k = o.ph === '3' ? Math.sqrt(3) : 1; need(V, eff, pf);
  if (o.k === 'amps') { const W = N(o.hp) * 745.7, I = W / (k * V * eff * pf); return out([['Full-load current', `${f(I, 2)} A`], ['Output power', `${f(W / 1000, 2)} kW`], ['Input power', `${f(W / eff / 1000, 2)} kW`], ['Apparent power', `${f((k * V * I) / 1000, 2)} kVA`]], 'I = P ÷ (√3 × V × efficiency × power factor) for three-phase; drop √3 for single-phase and the power factor for DC. Size cables and breakers from the nameplate or code tables (e.g. NEC 430.250), not this estimate.'); }
  const I = N(o.a), W = k * V * I * eff * pf; return out([['Output power', `${f(W / 745.7, 2)} hp (${f(W / 1000, 2)} kW)`], ['Input power', `${f((W / eff) / 1000, 2)} kW`]], '');
});
const reel = calc([num('D', 'Outer diameter (mm)', 1000, 1), num('d', 'Core diameter (mm)', 76, 1), num('t', 'Material thickness (µm)', 100, 1), num('w', 'Reel width (mm)', 500, 1), num('gsm', 'Grammage (g/m², 0 = skip weight)', 80, 0)], o => {
  const D = N(o.D), d = N(o.d), t = N(o.t) / 1000, w = N(o.w); need(D, d, t, w); if (d >= D) throw new ToolError('The core must be smaller than the outer diameter.');
  const len = (Math.PI * (D * D - d * d)) / (4 * t) / 1000, area = (len * w) / 1000, kg = (area * N(o.gsm)) / 1000;
  return out([['Length on the reel', `${f(len, 1)} m`], ['Area', `${f(area, 2)} m²`], ['Wraps (layers)', f((D - d) / (2 * t), 0)], ...(N(o.gsm) > 0 ? [['Weight', `${f(kg, 2)} kg`] as [string, string]] : [])], 'Length = π (D² − d²) ÷ (4 × thickness). Works for paper, film, tape, fabric, cable and hose.');
});
const LAYOUT: [string, string, number][] = [['theatre', 'Theatre (rows of chairs)', 10], ['classroom', 'Classroom (tables facing front)', 18], ['banquet', 'Banquet (round tables)', 12], ['board', 'Boardroom / conference table', 25], ['ushape', 'U-shape', 30], ['reception', 'Reception (standing)', 8], ['office', 'Open-plan office desks', 100]];
const room = calc([num('l', 'Length', 12), num('w', 'Width', 8), sel('u', 'Unit', [['m', 'metres'], ['ft', 'feet']], 'm'), sel('lay', 'Layout', LAYOUT.map(([k, l]) => [k, l] as [string, string]), 'theatre'), num('price', 'Flooring price per m² or ft² (0 = skip)', 0, 0), num('waste', 'Flooring waste allowance (%)', 10, 0, 50)], o => {
  const L = N(o.l), W = N(o.w); need(L, W); const ft2 = o.u === 'ft' ? L * W : (L * W) / 0.09290304, m2 = ft2 * 0.09290304, per = LAYOUT.find(x => x[0] === o.lay)!;
  const buy = (o.u === 'ft' ? ft2 : m2) * (1 + N(o.waste) / 100);
  return out([['Floor area', `${f(m2, 2)} m² (${f(ft2, 1)} ft²)`], ['Perimeter', `${f(2 * (L + W), 2)} ${o.u}`], [`Capacity — ${per[1]}`, `about ${Math.floor(ft2 / per[2])} people`], ['Flooring to buy (with waste)', `${f(buy, 2)} ${o.u}²`], ...(N(o.price) > 0 ? [['Flooring cost', f(buy * N(o.price), 2)] as [string, string]] : [])], `Capacity uses ${per[2]} ft² (${f(per[2] * 0.0929, 2)} m²) per person for this layout — a planning guide; local fire codes set the legal maximum.`);
});
export const workshopTools = combine({ id: 'workshop-calculators', name: 'Workshop & Trade References', description: 'Sieve mesh sizes, sheet-metal and wire gauges (steel, galvanised, stainless, aluminium, SWG, BWG, AWG), nail penny sizes, machining speeds and feeds, motor current ⇄ horsepower, reel length and weight, and room area and capacity.', icon: 'ruler', category: U, audience: 'consumer', calcLayout: true, modeLabel: 'Calculator', keywords: ['mesh to micron', 'sieve size', 'sheet metal gauge', 'gauge thickness', 'swg', 'bwg', 'nail size', 'penny nail', 'speeds and feeds', 'sfm to rpm', 'cutting speed', 'motor amps', 'full load amps', 'hp to amps', 'paper roll length', 'reel calculator', 'room area', 'meeting room capacity', 'square footage', 'flooring'],
  aboutByMode: {
    sieve: about('Sieve mesh ⇄ micron', 'Convert a US standard sieve mesh number to its opening size, or find which sieves a particle size passes.', ''), gauge: about('Sheet & wire gauges', 'Thickness of a gauge number in inches and millimetres, with the nearest size in the other gauge systems.', ''),
    nails: about('Nail sizes', 'Length, wire gauge and count per pound of US common nails by penny size.', ''), cutting: about('Speeds & feeds', 'Spindle speed from cutting speed (or the reverse) and table feed for drilling, milling and turning.', ''),
    motor: about('Motor current ⇄ horsepower', 'Estimate the full-load current of an electric motor from its horsepower, or its output from a measured current.', ''), reel: about('Reel length & weight', 'Length, area, number of wraps and weight of material wound on a reel.', ''),
    room: about('Room area & capacity', 'Floor area, perimeter, flooring to buy and how many people a room seats in common layouts.', ''),
  } }, [member('sieve', 'Sieve mesh ⇄ micron', sieve, 'Materials'), member('gauge', 'Sheet & wire gauges', gauge, 'Materials'), member('nails', 'Nail penny sizes', nails, 'Materials'), member('cutting', 'Speeds & feeds (rpm ⇄ SFM)', cutting, 'Machining & electrical'), member('motor', 'Motor amps ⇄ horsepower', motor, 'Machining & electrical'), member('reel', 'Reel length & weight', reel, 'Rooms & rolls'), member('room', 'Room area & capacity', room, 'Rooms & rolls')]);

// ══ Word games (text) ══════════════════════════════════════════════════════
const NATO = ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray', 'Yankee', 'Zulu'];
const NATO_D = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Niner'];
const pig = textTool('Text', 'Hello world, this is Pig Latin!', [sel('dir', 'Direction', [['to', 'English → Pig Latin'], ['from', 'Pig Latin → English (best effort)']], 'to')], (s, o) => {
  if (o.dir === 'from') return s.replace(/\b([A-Za-z]*?)-?([A-Za-z]*)ay\b/g, (w, a: string, b: string) => { if (/way$/i.test(w) && /^[aeiou]/i.test(a)) return w.slice(0, -3); const m = w.match(/^([A-Za-z]+?)-?([b-df-hj-np-tv-z]+)ay$/i); return m ? m[2] + m[1] : w; });
  return s.replace(/[A-Za-z]+(?:'[A-Za-z]+)?/g, w => { const cap = /^[A-Z]/.test(w), lw = w.toLowerCase(); let r: string; if (/^[aeiou]/.test(lw)) r = lw + 'way'; else { const m = lw.match(/^(qu|[^aeiou]+)(.*)$/)!; r = m[2] ? m[2] + m[1] + 'ay' : lw + 'ay'; } return cap ? r[0].toUpperCase() + r.slice(1) : r; });
});
const LEET: Record<string, [string, string]> = { a: ['4', '/-\\'], b: ['8', '|3'], c: ['(', '('], e: ['3', '3'], g: ['6', '9'], h: ['h', '|-|'], i: ['1', '!'], k: ['k', '|<'], l: ['1', '|_'], m: ['m', '|\\/|'], n: ['n', '|\\|'], o: ['0', '()'], s: ['5', '$'], t: ['7', '+'], u: ['u', '|_|'], v: ['v', '\\/'], w: ['w', '\\/\\/'], x: ['x', '><'], z: ['2', '2'] };
const leet = textTool('Text', 'Leet speak for elite hackers', [sel('lvl', 'Style', [['basic', 'Basic (numbers only)'], ['adv', 'Advanced (symbols)']], 'basic')], (s, o) => [...s].map(ch => { const r = LEET[ch.toLowerCase()]; return r ? r[o.lvl === 'adv' ? 1 : 0] : ch; }).join(''));
const nato = textTool('Text', 'CF-42 Bravo', [sel('dir', 'Direction', [['to', 'Text → NATO alphabet'], ['from', 'NATO alphabet → text']], 'to')], (s, o) => {
  if (o.dir === 'from') { const map = new Map([...NATO.map((w, i) => [w.toLowerCase().replace('-', ''), String.fromCharCode(65 + i)] as [string, string]), ['alpha', 'A'], ['juliet', 'J'], ['xray', 'X'], ['whisky', 'W'], ...NATO_D.map((w, i) => [w.toLowerCase(), String(i)] as [string, string]), ['nine', '9']]); return s.split(/\n/).map(line => line.split(/\s+/).filter(Boolean).map(w => map.get(w.toLowerCase().replace(/[^a-z]/g, '')) ?? (w === '/' ? ' ' : w)).join('')).join('\n'); }
  return s.split('\n').map(line => [...line].map(ch => { const u = ch.toUpperCase(); if (u >= 'A' && u <= 'Z') return NATO[u.charCodeAt(0) - 65]; if (ch >= '0' && ch <= '9') return NATO_D[+ch]; if (ch === ' ') return '/'; if (ch === '-') return 'Dash'; if (ch === '.') return 'Stop'; return ch; }).join(' ')).join('\n');
});
const numeronym = textTool('Text', 'internationalization localization accessibility Kubernetes', [num('min', 'Only shorten words at least this long', 6, 3)], (s, o) => s.replace(/[A-Za-z]+/g, w => (w.length >= N(o.min) ? `${w[0]}${w.length - 2}${w[w.length - 1]}` : w)));
export const wordGameTools = combine({ id: 'word-games', name: 'Pig Latin, Leetspeak, NATO Alphabet & Numeronyms', description: 'Translate text to and from Pig Latin, write it in leetspeak, spell it in the NATO phonetic alphabet (and back), or shorten long words into numeronyms like i18n.', icon: 'case', category: 'text', audience: 'consumer', modeLabel: 'Style', keywords: ['pig latin', 'leetspeak', '1337', 'leet', 'nato alphabet', 'phonetic alphabet', 'spelling alphabet', 'alfa bravo charlie', 'numeronym', 'i18n', 'a11y'] }, [member('pig', 'Pig Latin', pig), member('leet', 'Leetspeak', leet), member('nato', 'NATO phonetic alphabet', nato), member('numeronym', 'Numeronyms (i18n, a11y)', numeronym)]);

// ══ Grades & GPA ═══════════════════════════════════════════════════════════
const GPA_SCALE: Record<string, number> = { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, 'D-': 0.7, F: 0 };
const gpa = calc([txt('rows', 'One course per line: grade, credits (letters A–F or 0–4 points)', 'A, 4\nB+, 3\nA-, 3\nC, 2'), num('prev', 'Previous GPA (optional)', 0, 0, 5), num('prevCr', 'Previous credits (optional)', 0, 0)], o => {
  let pts = 0, cr = 0; const lines = String(o.rows).split('\n').map(l => l.trim()).filter(Boolean); if (!lines.length) throw new ToolError('Add at least one course.');
  for (const l of lines) { const m = l.match(/^(?:.*?[,:\t]\s*)?([A-Fa-f][+-]?|\d(?:\.\d+)?)\s*[,;\t ]\s*(\d+(?:\.\d+)?)$/); if (!m) throw new ToolError(`Could not read “${l}”. Use: B+, 3`); const gr = /^\d/.test(m[1]) ? Number(m[1]) : GPA_SCALE[m[1].toUpperCase()]; if (gr === undefined || gr > 4.3) throw new ToolError(`Unknown grade in “${l}”.`); pts += gr * +m[2]; cr += +m[2]; }
  if (!cr) throw new ToolError('The total credits are zero.');
  const sem = pts / cr, pc = N(o.prevCr), cum = pc > 0 ? (pts + N(o.prev) * pc) / (cr + pc) : sem;
  return out([['Term GPA', sem.toFixed(3)], ...(pc > 0 ? [['Cumulative GPA', cum.toFixed(3)] as [string, string]] : []), ['Credits', f(cr, 1)], ['Grade points', f(pts, 2)]], 'US 4.0 scale (A = 4, A− = 3.7, B+ = 3.3 …). Schools differ on A+ and plus/minus values; you can also enter grade points directly.');
});
const finalExam = calc([num('cur', 'Current grade (%)', 82, 0, 200), num('w', 'Final exam weight (%)', 30, 1, 100), num('target', 'Grade you want (%)', 85, 0, 200)], o => {
  const cur = N(o.cur), w = N(o.w) / 100, t = N(o.target); need(cur, w, t); const needScore = (t - cur * (1 - w)) / w;
  return out([['Score needed on the final', `${f(needScore, 2)}%`], ['Verdict', needScore > 100 ? 'not possible without extra credit' : needScore <= 0 ? 'already secured' : 'achievable']], 'Final grade = current grade × (1 − final weight) + final exam × final weight.');
});
const weighted = calc([txt('rows', 'One category per line: score %, weight %', '88, 20\n92, 30\n75, 50')], o => {
  let s = 0, w = 0; for (const l of String(o.rows).split('\n').map(x => x.trim()).filter(Boolean)) { const p = l.split(/[,;\s]+/).map(Number); if (p.length < 2 || p.some(x => !Number.isFinite(x))) throw new ToolError(`Could not read “${l}”. Use: 88, 20`); s += p[p.length - 2] * p[p.length - 1]; w += p[p.length - 1]; }
  if (!w) throw new ToolError('The weights add up to zero.'); const r = s / w;
  return out([['Weighted grade', `${f(r, 2)}%`], ['Letter (US)', r >= 93 ? 'A' : r >= 90 ? 'A−' : r >= 87 ? 'B+' : r >= 83 ? 'B' : r >= 80 ? 'B−' : r >= 77 ? 'C+' : r >= 73 ? 'C' : r >= 70 ? 'C−' : r >= 67 ? 'D+' : r >= 60 ? 'D' : 'F'], ['Weights total', `${f(w, 1)}%`]], w !== 100 ? 'The weights do not add up to 100%, so the result is scaled to the weights you entered.' : '');
});
export const gradeTools = combine({ id: 'grade-calculators', name: 'GPA & Grade Calculators', description: 'Term and cumulative GPA from letter grades and credits, the score you need on a final exam, and a weighted course grade.', icon: 'calc', category: U, audience: 'consumer', calcLayout: true, modeLabel: 'Calculator', keywords: ['gpa calculator', 'grade point average', 'cumulative gpa', 'final grade calculator', 'what do i need on my final', 'weighted grade'],
  aboutByMode: { gpa: about('GPA calculator', 'Grade point average from letter grades (or points) and credit hours, optionally combined with a previous GPA.', ''), final: about('Final exam calculator', 'The score you need on the final exam to reach a target grade.', ''), weighted: about('Weighted grade', 'Overall grade from categories with different weights (homework, tests, exams).', '') } },
  [member('gpa', 'GPA (term & cumulative)', gpa), member('final', 'Final exam needed', finalExam), member('weighted', 'Weighted grade', weighted)]);

// ══ Extra modes for existing tools ═════════════════════════════════════════
// Health
const sexOpt = sel('sex', 'Sex', [['m', 'Male'], ['f', 'Female']], 'm');
const bodyFat = calc([sexOpt, num('h', 'Height (cm)', 178, 100, 250), num('neck', 'Neck (cm)', 38, 20, 80), num('waist', 'Waist at navel (cm)', 85, 40, 200), ...when('sex', 'f', [num('hip', 'Hips at widest (cm)', 100, 50, 200)]), num('kg', 'Weight (kg, for fat mass)', 80, 20, 400)], o => {
  const h = N(o.h), nk = N(o.neck), w = N(o.waist), hip = N(o.hip), kg = N(o.kg);
  const bf = o.sex === 'm' ? 495 / (1.0324 - 0.19077 * Math.log10(w - nk) + 0.15456 * Math.log10(h)) - 450 : 495 / (1.29579 - 0.35004 * Math.log10(w + hip - nk) + 0.221 * Math.log10(h)) - 450;
  if (!(bf > 2 && bf < 70)) throw new ToolError('Those measurements give an implausible result — check the waist is larger than the neck.');
  const cat = o.sex === 'm' ? (bf < 6 ? 'essential fat' : bf < 14 ? 'athletes' : bf < 18 ? 'fitness' : bf < 25 ? 'average' : 'obese range') : bf < 14 ? 'essential fat' : bf < 21 ? 'athletes' : bf < 25 ? 'fitness' : bf < 32 ? 'average' : 'obese range';
  return out([['Body fat', `${f(bf, 1)}%`], ['Category (ACE)', cat], ['Fat mass', `${f((kg * bf) / 100, 1)} kg`], ['Lean mass', `${f(kg * (1 - bf / 100), 1)} kg`]], 'US Navy circumference method — usually within 3–4% of a DEXA scan. Measure relaxed, in the morning.');
});
const bmr = calc([sexOpt, num('age', 'Age', 35, 15, 100), num('kg', 'Weight (kg)', 75, 20, 400), num('cm', 'Height (cm)', 175, 100, 250), num('bf', 'Body fat % (optional, for Katch-McArdle)', 0, 0, 70)], o => {
  const a = N(o.age), w = N(o.kg), h = N(o.cm), m = o.sex === 'm';
  const mif = 10 * w + 6.25 * h - 5 * a + (m ? 5 : -161), hb = m ? 13.397 * w + 4.799 * h - 5.677 * a + 88.362 : 9.247 * w + 3.098 * h - 4.33 * a + 447.593;
  const rows: [string, string][] = [['BMR (Mifflin-St Jeor)', `${f(mif, 0)} kcal/day`], ['BMR (revised Harris-Benedict)', `${f(hb, 0)} kcal/day`]];
  if (N(o.bf) > 0) rows.push(['BMR (Katch-McArdle)', `${f(370 + 21.6 * w * (1 - N(o.bf) / 100), 0)} kcal/day`]);
  rows.push(['Sedentary (× 1.2)', `${f(mif * 1.2, 0)} kcal`], ['Light activity (× 1.375)', `${f(mif * 1.375, 0)} kcal`], ['Moderate (× 1.55)', `${f(mif * 1.55, 0)} kcal`], ['Very active (× 1.725)', `${f(mif * 1.725, 0)} kcal`]);
  return out(rows, 'Basal metabolic rate is the energy used at complete rest. Mifflin-St Jeor is the most accurate for most people; Katch-McArdle is better if you know your body fat.');
});
const idealWeight = calc([sexOpt, num('cm', 'Height (cm)', 175, 120, 230)], o => {
  const inch = N(o.cm) / 2.54, over = Math.max(0, inch - 60), m = o.sex === 'm', hm = (N(o.cm) / 100) ** 2;
  const F: [string, number][] = [['Devine (1974)', m ? 50 + 2.3 * over : 45.5 + 2.3 * over], ['Robinson (1983)', m ? 52 + 1.9 * over : 49 + 1.7 * over], ['Miller (1983)', m ? 56.2 + 1.41 * over : 53.1 + 1.36 * over], ['Hamwi (1964)', m ? 48 + 2.7 * over : 45.5 + 2.2 * over]];
  return out([['Healthy BMI range (18.5–25)', `${f(18.5 * hm, 1)} – ${f(25 * hm, 1)} kg`], ...F.map(([n, kg]) => [n, `${f(kg, 1)} kg (${f(kg / 0.45359237, 0)} lb)`] as [string, string])], 'These formulas were made for drug dosing and give a single number; the BMI range is a better guide. None accounts for muscle or frame size.');
});
const MET: [string, string, number][] = [['walk3', 'Walking, 5 km/h (3 mph)', 3.5], ['walk4', 'Walking briskly, 6.4 km/h (4 mph)', 5], ['hike', 'Hiking', 6], ['run8', 'Running, 8 km/h (5 mph)', 8.3], ['run10', 'Running, 10 km/h (6 mph)', 9.8], ['run13', 'Running, 13 km/h (8 mph)', 11.8], ['cycle16', 'Cycling, 16–19 km/h', 6.8], ['cycle20', 'Cycling, 20–22 km/h', 8], ['cycle25', 'Cycling, 25+ km/h', 10], ['swim', 'Swimming, moderate', 5.8], ['swimv', 'Swimming, vigorous', 9.8], ['row', 'Rowing machine, moderate', 7], ['rope', 'Jumping rope', 12.3], ['stairs', 'Stair climbing', 8.8], ['weights', 'Weight training', 5], ['hiit', 'HIIT / circuit training', 8], ['yoga', 'Yoga (hatha)', 2.5], ['pilates', 'Pilates', 3], ['dance', 'Dancing', 5], ['tennis', 'Tennis, singles', 8], ['soccer', 'Football / soccer', 7], ['basket', 'Basketball', 6.5], ['golf', 'Golf, walking', 4.8], ['garden', 'Gardening', 3.8], ['clean', 'Housework', 3.3]];
const burned = calc([sel('act', 'Activity', MET.map(([k, l]) => [k, l] as [string, string]), 'run10'), num('min', 'Duration (minutes)', 30, 1), num('kg', 'Body weight (kg)', 70, 20, 400)], o => {
  const [, l, met] = MET.find(x => x[0] === o.act)!, kcal = (met * 3.5 * N(o.kg) / 200) * N(o.min);
  return out([['Calories burned', `${f(kcal, 0)} kcal`], ['Per hour', `${f((kcal / N(o.min)) * 60, 0)} kcal`], ['MET value', `${met} (${l})`], ['Fat equivalent', `${f(kcal / 7.7, 0)} g`]], 'Calories = MET × 3.5 × weight (kg) ÷ 200 × minutes, using the Compendium of Physical Activities. Individual values vary by fitness and technique.');
});
const DRINK: [string, string, number][] = [['us', 'US standard drink (14 g)', 14], ['uk', 'UK unit (8 g)', 8], ['au', 'Australia / NZ standard drink (10 g)', 10], ['eu', 'EU / WHO standard drink (10 g)', 10], ['ca', 'Canada standard drink (13.45 g)', 13.45], ['jp', 'Japan drink unit (20 g)', 20]];
const bac = calc([sexOpt, num('kg', 'Body weight (kg)', 75, 30, 300), num('drinks', 'Number of drinks', 3, 0, 50, 0.5), sel('std', 'Drink size', DRINK.map(([k, l]) => [k, l] as [string, string]), 'us'), num('h', 'Hours since the first drink', 2, 0, 48, 0.25)], o => {
  const grams = N(o.drinks) * DRINK.find(d => d[0] === o.std)![2], r = o.sex === 'm' ? 0.68 : 0.55, peak = (grams / (r * N(o.kg) * 1000)) * 100, now = Math.max(0, peak - 0.015 * N(o.h));
  return out([['Estimated BAC', `${now.toFixed(3)}% (${f(now * 10, 2)}‰, ${f(now * 10, 2)} g/L)`], ['Alcohol consumed', `${f(grams, 1)} g`], ['Time until zero (≈)', `${f(now / 0.015, 1)} more hours`]], 'Widmark formula with an average elimination of 0.015% per hour. This is a rough estimate — food, medication, health and genetics change it a lot. Never use it to decide whether you can drive: the only safe level is zero.');
});
const dueDate = calc([sel('k', 'I know', [['lmp', 'First day of my last period'], ['conc', 'The conception date'], ['ivf', 'IVF transfer date (day-5 embryo)']], 'lmp'), txt('d', 'Date', iso(new Date(Date.now() - 70 * 86400000))), ...when('k', 'lmp', [num('cycle', 'Average cycle length (days)', 28, 20, 45)])], o => {
  const d = date(o.d); const lmp = o.k === 'lmp' ? +d + (N(o.cycle) - 28) * 86400000 : o.k === 'conc' ? +d - 14 * 86400000 : +d - 19 * 86400000;
  const due = new Date(lmp + 280 * 86400000), conc = new Date(lmp + 14 * 86400000), days = Math.floor((+date(TODAY) - lmp) / 86400000), wk = Math.floor(days / 7), tri = days < 14 * 7 ? 'first' : days < 28 * 7 ? 'second' : 'third';
  const fmtD = (x: Date) => x.toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  return out([['Estimated due date', fmtD(due)], ['Estimated conception', fmtD(conc)], ['Today', days >= 0 && days <= 300 ? `${wk} weeks ${days % 7} days (${tri} trimester)` : '—'], ['End of first trimester', fmtD(new Date(lmp + 13 * 7 * 86400000 + 6 * 86400000))], ['Full term from', fmtD(new Date(lmp + 37 * 7 * 86400000))]], 'Naegele’s rule: 280 days after the first day of the last period, adjusted for cycle length. Only about 1 in 25 babies arrives on the due date; your midwife or doctor will confirm it with an ultrasound.');
});
const LAB: [string, string, string, string, number][] = [['glucose', 'Blood glucose', 'mg/dL', 'mmol/L', 1 / 18.016], ['chol', 'Cholesterol (total, HDL, LDL)', 'mg/dL', 'mmol/L', 1 / 38.67], ['trig', 'Triglycerides', 'mg/dL', 'mmol/L', 1 / 88.57], ['creat', 'Creatinine', 'mg/dL', 'µmol/L', 88.42], ['urea', 'Urea nitrogen (BUN) → urea', 'mg/dL', 'mmol/L', 0.357], ['uric', 'Uric acid', 'mg/dL', 'µmol/L', 59.48], ['ca', 'Calcium', 'mg/dL', 'mmol/L', 0.2495], ['hb', 'Haemoglobin', 'g/dL', 'g/L', 10], ['vitd', 'Vitamin D (25-OH)', 'ng/mL', 'nmol/L', 2.496], ['bili', 'Bilirubin', 'mg/dL', 'µmol/L', 17.1], ['alb', 'Albumin', 'g/dL', 'g/L', 10], ['a1c', 'HbA1c', '% (NGSP/DCCT)', 'mmol/mol (IFCC)', NaN]];
const lab = calc([sel('t', 'Test', LAB.map(([k, l]) => [k, l] as [string, string]), 'glucose'), num('v', 'Value', 100, 0), sel('from', 'Unit entered', [['us', 'Conventional (US)'], ['si', 'SI (most other countries)']], 'us')], o => {
  const [, l, us, si, k] = LAB.find(x => x[0] === o.t)!, v = N(o.v); need(v);
  if (o.t === 'a1c') { const pct = o.from === 'us' ? v : v / 10.929 + 2.15, ifcc = (pct - 2.15) * 10.929, eag = 28.7 * pct - 46.7; return out([['HbA1c', `${f(pct, 1)}% · ${f(ifcc, 0)} mmol/mol`], ['Estimated average glucose', `${f(eag, 0)} mg/dL · ${f(eag / 18.016, 1)} mmol/L`], ['Reading', pct < 5.7 ? 'normal' : pct < 6.5 ? 'prediabetes range' : 'diabetes range']], 'IFCC = (NGSP − 2.15) × 10.929; eAG from the ADAG study. Reference ranges are for adults; discuss results with your clinician.'); }
  const conv = o.from === 'us' ? v * k : v / k;
  return out([[l, o.from === 'us' ? `${f(v, 2)} ${us} = ${f(conv, 2)} ${si}` : `${f(v, 2)} ${si} = ${f(conv, 2)} ${us}`], ['Factor', `1 ${us} = ${f(k, 4)} ${si}`]], 'Conversion factors use each substance’s molar mass. Laboratories set their own reference ranges — use the one printed on your report.');
});
export const healthExtras: Member[] = [member('bodyfat', 'Body fat (US Navy)', bodyFat), member('bmr', 'BMR & daily energy', bmr), member('ideal', 'Ideal & healthy weight', idealWeight), member('burned', 'Calories burned by activity', burned), member('bac', 'Blood alcohol (BAC) estimate', bac), member('due', 'Pregnancy due date', dueDate), member('lab', 'Lab results: mg/dL ⇄ mmol/L', lab)];
export const healthAbout = {
  bodyfat: about('Body fat calculator', 'Estimate body fat percentage from tape measurements using the US Navy method.', ''), bmr: about('BMR calculator', 'Basal metabolic rate with three formulas, and daily calories at different activity levels.', ''),
  ideal: about('Ideal weight', 'Ideal body weight from four published formulas, and the healthy weight range from BMI.', ''), burned: about('Calories burned', 'Energy used by 25 common activities for your weight and time.', ''),
  bac: about('Blood alcohol estimate', 'A rough estimate of blood alcohol concentration with the Widmark formula. Not for deciding whether to drive.', ''), due: about('Pregnancy due date', 'Estimated due date, conception date and how far along you are.', ''),
  lab: about('Lab unit converter', 'Convert blood test results between US conventional units (mg/dL) and SI units (mmol/L) — glucose, cholesterol, triglycerides, creatinine, HbA1c and more.', ''),
};
// Money
const stock = calc([num('shares', 'Number of shares', 100, 0), num('buy', 'Buy price per share', 50, 0), num('sell', 'Sell price per share', 62, 0), num('fees', 'Total commissions and fees', 10, 0), num('div', 'Dividends received', 0, 0)], o => {
  const sh = N(o.shares), cost = sh * N(o.buy) + N(o.fees) / 2, proceeds = sh * N(o.sell) - N(o.fees) / 2, p = proceeds - cost + N(o.div);
  return out([['Profit / loss', cash(p)], ['Return', `${f((p / cost) * 100, 2)}%`], ['Total cost', cash(cost)], ['Proceeds', cash(proceeds)], ['Break-even sell price', cash((cost - N(o.div) + N(o.fees) / 2) / sh, 4)]], 'Fees are split evenly between the purchase and the sale. Taxes are not included.', { donut: { title: 'Where the money went', slices: [{ label: 'Cost', value: cost }, { label: p >= 0 ? 'Profit' : 'Loss', value: Math.abs(p) }, { label: 'Fees', value: N(o.fees) }] } });
});
const costBasis = calc([txt('rows', 'One purchase per line: shares, price (negative shares = sale)', '10, 150\n5, 162.5\n8, 141.2'), num('fees', 'Total fees (added to cost)', 0, 0), num('now', 'Current price (0 = skip)', 155, 0)], o => {
  let sh = 0, cost = 0; const lots: { label: string; value: number }[] = []; for (const l of String(o.rows).split('\n').map(x => x.trim()).filter(Boolean)) { const [a, b] = l.split(/[,;\s]+/).map(Number); if (!Number.isFinite(a) || !Number.isFinite(b)) throw new ToolError(`Could not read “${l}”. Use: 10, 150`); if (a < 0) { if (-a > sh) throw new ToolError('You sold more shares than you held.'); cost *= (sh + a) / sh; sh += a; } else { sh += a; cost += a * b; lots.push({ label: `${a} @ ${b}`, value: a * b }); } }
  cost += N(o.fees); if (!sh) throw new ToolError('No shares are held.'); const avg = cost / sh, now = N(o.now);
  return out([['Average cost per share', cash(avg, 4)], ['Shares held', f(sh, 4)], ['Total cost basis', cash(cost)], ...(now > 0 ? [['Market value', cash(now * sh)] as [string, string], ['Unrealised gain', `${cash(now * sh - cost)} (${f(((now - avg) / avg) * 100, 2)}%)`] as [string, string]] : [])], 'Average-cost method: sales reduce the cost basis in proportion and do not change the average.', { donut: { title: 'Money invested by purchase', slices: lots } });
});
const counter = calc([txt('rows', 'Denomination × count, one per line', '100 x 3\n50 x 2\n20 x 7\n5 x 4\n1 x 12\n0.25 x 9\n0.10 x 5')], o => {
  let total = 0, pieces = 0; const rows: [string, string][] = [], slices: { label: string; value: number }[] = [];
  for (const l of String(o.rows).split('\n').map(x => x.trim()).filter(Boolean)) { const m = l.match(/^([\d.]+)\s*[x×*,:\s]\s*(\d+)$/i); if (!m) throw new ToolError(`Could not read “${l}”. Use: 20 x 7`); const v = +m[1] * +m[2]; total += v; pieces += +m[2]; rows.push([`${m[1]} × ${m[2]}`, f(v, 2)]); slices.push({ label: m[1], value: v }); }
  return out([['Total', total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })], ['Notes and coins', String(pieces)], ...rows], 'Works for any currency: enter the face value of each note or coin and how many you have.', { donut: { title: 'Value by denomination', slices } });
});
export const moneyExtras: Member[] = [member('stock', 'Stock profit & loss', stock), member('basis', 'Average cost basis', costBasis), member('counter', 'Cash counter (notes & coins)', counter)];
export const moneyAbout = { stock: about('Stock profit calculator', 'Profit or loss, return and break-even price for a share trade, including fees and dividends.', 'Enter the total of all commissions; half is counted on the purchase and half on the sale.'), basis: about('Average cost basis', 'Average price paid across several purchases (and sales) of the same stock.', 'Enter a sale as negative shares. Many tax systems allow the average-cost method for funds; check your local rules for shares.'), counter: about('Cash counter', 'Count a till or cash drawer from the number of each note and coin.', 'Write each line as value × count, for example 20 x 7 or 0.25 x 9.') };
// Random
const LOTTO: [string, string, number, number, number, number][] = [['6-49', '6 from 49 (UK Lotto, Canada, Germany)', 6, 49, 0, 0], ['powerball', 'Powerball (US): 5/69 + 1/26', 5, 69, 1, 26], ['mega', 'Mega Millions (US): 5/70 + 1/24', 5, 70, 1, 24], ['euro', 'EuroMillions: 5/50 + 2/12', 5, 50, 2, 12], ['oz', 'Oz Lotto (AU): 7/47', 7, 47, 0, 0], ['custom', 'Custom', 6, 45, 0, 0]];
const lottery = calc([sel('game', 'Game', LOTTO.map(([k, l]) => [k, l] as [string, string]), '6-49'), ...when('game', 'custom', [num('k', 'Numbers to pick', 6, 1, 20), num('n', 'From 1 to', 45, 2, 200), num('bk', 'Bonus numbers', 0, 0, 5), num('bn', 'Bonus from 1 to', 10, 1, 100)]), num('lines', 'Lines', 5, 1, 50)], o => {
  const gm = LOTTO.find(x => x[0] === o.game)!, [k, n, bk, bn] = o.game === 'custom' ? [N(o.k), N(o.n), N(o.bk), N(o.bn)] : [gm[2], gm[3], gm[4], gm[5]];
  if (k > n || bk > bn) throw new ToolError('You cannot pick more numbers than there are.');
  const rnd = (max: number) => { const a = new Uint32Array(1); const lim = Math.floor(0xffffffff / max) * max; do crypto.getRandomValues(a); while (a[0] >= lim); return (a[0] % max) + 1; };
  const draw = (cnt: number, max: number) => { const s = new Set<number>(); while (s.size < cnt) s.add(rnd(max)); return [...s].sort((a, b) => a - b); };
  const comb = (a: number, b: number) => { let r = 1; for (let i = 0; i < b; i++) r = (r * (a - i)) / (i + 1); return r; };
  const lines = Array.from({ length: N(o.lines) }, () => draw(k, n).join(' ') + (bk ? `  +  ${draw(bk, bn).join(' ')}` : ''));
  return { text: lines.join('\n'), calc: { headline: { label: 'Odds of the jackpot', value: `1 in ${f(comb(n, k) * (bk ? comb(bn, bk) : 1), 0)}` }, tables: [{ head: ['Line', 'Numbers'], rows: lines.map((l, i) => ({ cells: [String(i + 1), l] })) }], notes: ['Numbers come from your browser’s cryptographic random generator. Every combination is equally likely — no pick is luckier than another.'] } };
});
export const randomExtras: Member[] = [member('lottery', 'Lottery numbers', lottery)];
// Math
const workRate = calc([txt('times', 'Time each person takes alone (comma-separated)', '6, 4, 12'), sel('u', 'Time unit', [['h', 'hours'], ['d', 'days'], ['min', 'minutes']], 'h')], o => {
  const t = String(o.times).split(/[,;\s]+/).filter(Boolean).map(Number); if (t.length < 2 || t.some(x => !(x > 0))) throw new ToolError('Enter at least two positive times.');
  const rate = t.reduce((a, x) => a + 1 / x, 0), T = 1 / rate;
  return out([['Together', `${g(T)} ${o.u}`], ...t.map((x, i) => [`Person ${i + 1} does`, `${f((T / x) * 100, 1)}% of the work`] as [string, string])], 'Rates add: 1/T = 1/t₁ + 1/t₂ + … Works for pipes filling a tank, printers, or people sharing a job.');
});
export const mathExtras: Member[] = [member('workrate', 'Work rate (jobs done together)', workRate)];

