// Pure maths for the everyday tools: coordinates and map grids, geometry, sizes, weather, atmosphere,
// workshop references and small date helpers. No DOM — everything here is unit-tested.

const RAD = Math.PI / 180, DEG = 180 / Math.PI;

// ── Coordinates ──────────────────────────────────────────────────────────
/** Read one angle: 40.7128, -74.006, 40°42'46"N, 40 42 46 N, 40°42.767'N, W74.006. */
export function parseAngle(s: string, kind: 'lat' | 'lon'): number {
  const t = s.trim().toUpperCase().replace(/[′’']/g, "'").replace(/[″”"]/g, '"').replace(/,/g, '.');
  const hemi = (t.match(/[NSEW]/) ?? [''])[0];
  const nums = (t.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (!nums.length || nums.length > 3) throw new Error(`Could not read “${s}”.`);
  const [d, m = 0, sec = 0] = nums;
  if (m < 0 || m >= 60 || sec < 0 || sec >= 60) throw new Error(`Minutes and seconds must be between 0 and 60 in “${s}”.`);
  let v = Math.abs(d) + m / 60 + sec / 3600;
  if (d < 0 || /^-/.test(t) || hemi === 'S' || hemi === 'W') v = -v;
  if (hemi && ((kind === 'lat' && /[EW]/.test(hemi)) || (kind === 'lon' && /[NS]/.test(hemi)))) throw new Error(`“${s}” has the wrong hemisphere letter for a ${kind === 'lat' ? 'latitude' : 'longitude'}.`);
  const lim = kind === 'lat' ? 90 : 180;
  if (Math.abs(v) > lim) throw new Error(`${kind === 'lat' ? 'Latitude' : 'Longitude'} must be between −${lim} and ${lim}.`);
  return v;
}
/** Read a "lat, lon" pair in any common notation. */
export function parsePoint(s: string): [number, number] {
  const t = s.trim();
  // split on a comma/semicolon, or between the two hemisphere-tagged halves
  let parts = t.split(/\s*[;,]\s*(?=[-+NSEW\d])/i);
  if (parts.length !== 2) { const m = t.match(/^(.*?[NS])\s*(.*[EW].*)$/i) ?? t.match(/^([NS].*?)\s+([EW].*)$/i); if (m) parts = [m[1], m[2]]; }
  if (parts.length !== 2) { const n = t.split(/\s+/); if (n.length === 2) parts = n; }
  if (parts.length !== 2) throw new Error('Write the point as “latitude, longitude”, for example 51.5074, -0.1278.');
  return [parseAngle(parts[0], 'lat'), parseAngle(parts[1], 'lon')];
}
export function toDMS(v: number, kind: 'lat' | 'lon', dp = 2): string {
  const h = kind === 'lat' ? (v >= 0 ? 'N' : 'S') : v >= 0 ? 'E' : 'W';
  let a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), s = (a - d - m / 60) * 3600;
  if (+s.toFixed(dp) >= 60) { s = 0; m++; } if (m >= 60) { m = 0; d++; }
  return `${d}°${String(m).padStart(2, '0')}′${s.toFixed(dp).padStart(dp + 3, '0')}″${h}`;
}
export function toDDM(v: number, kind: 'lat' | 'lon', dp = 4): string {
  const h = kind === 'lat' ? (v >= 0 ? 'N' : 'S') : v >= 0 ? 'E' : 'W', a = Math.abs(v), d = Math.floor(a);
  return `${d}°${((a - d) * 60).toFixed(dp)}′${h}`;
}

const WGS = { a: 6378137, f: 1 / 298.257223563 };
/** Vincenty inverse on WGS-84: distance (m) and initial/final bearings (degrees). Falls back to great-circle if it fails to converge (antipodal points). */
export function vincenty(lat1: number, lon1: number, lat2: number, lon2: number): { m: number; brg1: number; brg2: number; method: string } {
  const { a, f } = WGS, b = a * (1 - f), L = (lon2 - lon1) * RAD;
  const U1 = Math.atan((1 - f) * Math.tan(lat1 * RAD)), U2 = Math.atan((1 - f) * Math.tan(lat2 * RAD));
  const sU1 = Math.sin(U1), cU1 = Math.cos(U1), sU2 = Math.sin(U2), cU2 = Math.cos(U2);
  let lam = L, prev, iter = 0, sS = 0, cS = 0, sig = 0, cos2a = 0, c2m = 0, sL = 0, cL = 0;
  do {
    sL = Math.sin(lam); cL = Math.cos(lam);
    sS = Math.sqrt((cU2 * sL) ** 2 + (cU1 * sU2 - sU1 * cU2 * cL) ** 2);
    if (sS === 0) return { m: 0, brg1: 0, brg2: 0, method: 'Vincenty (WGS-84 ellipsoid)' };
    cS = sU1 * sU2 + cU1 * cU2 * cL; sig = Math.atan2(sS, cS);
    const sa = (cU1 * cU2 * sL) / sS; cos2a = 1 - sa * sa;
    c2m = cos2a ? cS - (2 * sU1 * sU2) / cos2a : 0;
    const C = (f / 16) * cos2a * (4 + f * (4 - 3 * cos2a));
    prev = lam; lam = L + (1 - C) * f * sa * (sig + C * sS * (c2m + C * cS * (-1 + 2 * c2m * c2m)));
  } while (Math.abs(lam - prev) > 1e-12 && ++iter < 200);
  if (iter >= 200) { const g = haversine(lat1, lon1, lat2, lon2); return { m: g, brg1: bearing(lat1, lon1, lat2, lon2), brg2: (bearing(lat2, lon2, lat1, lon1) + 180) % 360, method: 'Great circle (Vincenty did not converge for near-antipodal points)' }; }
  const u2 = (cos2a * (a * a - b * b)) / (b * b), A = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))), B = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const dS = B * sS * (c2m + (B / 4) * (cS * (-1 + 2 * c2m * c2m) - (B / 6) * c2m * (-3 + 4 * sS * sS) * (-3 + 4 * c2m * c2m)));
  const m = b * A * (sig - dS);
  const b1 = Math.atan2(cU2 * sL, cU1 * sU2 - sU1 * cU2 * cL) * DEG, b2 = Math.atan2(cU1 * sL, -sU1 * cU2 + cU1 * sU2 * cL) * DEG;
  return { m, brg1: (b1 + 360) % 360, brg2: (b2 + 360) % 360, method: 'Vincenty (WGS-84 ellipsoid)' };
}
const R_MEAN = 6371008.8;
export function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = lat1 * RAD, p2 = lat2 * RAD, dp = p2 - p1, dl = (lon2 - lon1) * RAD;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R_MEAN * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function bearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = lat1 * RAD, p2 = lat2 * RAD, dl = (lon2 - lon1) * RAD;
  return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * DEG + 360) % 360;
}
export function midpoint(lat1: number, lon1: number, lat2: number, lon2: number): [number, number] {
  const p1 = lat1 * RAD, p2 = lat2 * RAD, l1 = lon1 * RAD, dl = (lon2 - lon1) * RAD;
  const bx = Math.cos(p2) * Math.cos(dl), by = Math.cos(p2) * Math.sin(dl);
  const p = Math.atan2(Math.sin(p1) + Math.sin(p2), Math.sqrt((Math.cos(p1) + bx) ** 2 + by * by)), l = l1 + Math.atan2(by, Math.cos(p1) + bx);
  return [p * DEG, (((l * DEG + 540) % 360) - 180)];
}
/** Point reached from a start point on a great circle (mean-radius sphere). */
export function destination(lat: number, lon: number, brgDeg: number, meters: number): [number, number] {
  const d = meters / R_MEAN, p1 = lat * RAD, l1 = lon * RAD, t = brgDeg * RAD;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(t));
  const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [p2 * DEG, (((l2 * DEG + 540) % 360) - 180)];
}
export const compass = (deg: number) => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(deg / 22.5) % 16];

// UTM on WGS-84 (Snyder's series, sub-millimetre inside a zone).
const K0 = 0.9996, E2 = WGS.f * (2 - WGS.f), EP2 = E2 / (1 - E2);
export function utmZone(lat: number, lon: number): number {
  let z = Math.floor((lon + 180) / 6) + 1;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
  if (lat >= 72 && lat < 84) { if (lon >= 0 && lon < 9) z = 31; else if (lon >= 9 && lon < 21) z = 33; else if (lon >= 21 && lon < 33) z = 35; else if (lon >= 33 && lon < 42) z = 37; }
  return z;
}
export const utmBand = (lat: number) => 'CDEFGHJKLMNPQRSTUVWXX'[Math.max(0, Math.min(20, Math.floor((lat + 80) / 8)))];
export function toUTM(lat: number, lon: number, zone = utmZone(lat, lon)): { zone: number; band: string; hemi: 'N' | 'S'; e: number; n: number } {
  if (lat < -80 || lat > 84) throw new Error('UTM covers latitudes from 80°S to 84°N. Use UPS near the poles.');
  const a = WGS.a, p = lat * RAD, l0 = ((zone - 1) * 6 - 180 + 3) * RAD;
  const N = a / Math.sqrt(1 - E2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, Cc = EP2 * Math.cos(p) ** 2, A = Math.cos(p) * (lon * RAD - l0);
  const e4 = E2 * E2, e6 = e4 * E2;
  const M = a * ((1 - E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * p - ((3 * E2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * p) + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * p) - ((35 * e6) / 3072) * Math.sin(6 * p));
  const e = K0 * N * (A + ((1 - T + Cc) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * Cc - 58 * EP2) * A ** 5) / 120) + 500000;
  let n = K0 * (M + N * Math.tan(p) * (A * A / 2 + ((5 - T + 9 * Cc + 4 * Cc * Cc) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * Cc - 330 * EP2) * A ** 6) / 720));
  if (lat < 0) n += 10000000;
  return { zone, band: utmBand(lat), hemi: lat < 0 ? 'S' : 'N', e, n };
}
export function fromUTM(zone: number, hemi: 'N' | 'S', e: number, n: number): [number, number] {
  if (!(zone >= 1 && zone <= 60)) throw new Error('UTM zones run from 1 to 60.');
  const a = WGS.a, x = e - 500000, y = hemi === 'S' ? n - 10000000 : n, e4 = E2 * E2, e6 = e4 * E2;
  const M = y / K0, mu = M / (a * (1 - E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256)), e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const p1 = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const C1 = EP2 * Math.cos(p1) ** 2, T1 = Math.tan(p1) ** 2, N1 = a / Math.sqrt(1 - E2 * Math.sin(p1) ** 2), R1 = (a * (1 - E2)) / (1 - E2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * K0);
  const lat = p1 - ((N1 * Math.tan(p1)) / R1) * (D * D / 2 - ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4) / 24 + ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6) / 720);
  const lon = ((zone - 1) * 6 - 180 + 3) * RAD + (D - ((1 + 2 * T1 + C1) * D ** 3) / 6 + ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5) / 120) / Math.cos(p1);
  return [lat * DEG, lon * DEG];
}

// Ordnance Survey National Grid (OSGB36, Airy 1830) with a 7-parameter Helmert shift from WGS-84 (about ±5 m).
const AIRY = { a: 6377563.396, b: 6356256.909 }, F0 = 0.9996012717, PHI0 = 49 * RAD, LAM0 = -2 * RAD, N0 = -100000, E0 = 400000;
function toCart(lat: number, lon: number, a: number, b: number): [number, number, number] {
  const e2 = 1 - (b * b) / (a * a), p = lat * RAD, l = lon * RAD, nu = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  return [nu * Math.cos(p) * Math.cos(l), nu * Math.cos(p) * Math.sin(l), nu * (1 - e2) * Math.sin(p)];
}
function fromCart([x, y, z]: [number, number, number], a: number, b: number): [number, number] {
  const e2 = 1 - (b * b) / (a * a), p = Math.hypot(x, y); let lat = Math.atan2(z, p * (1 - e2));
  for (let i = 0; i < 10; i++) { const nu = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2); lat = Math.atan2(z + e2 * nu * Math.sin(lat), p); }
  return [lat * DEG, Math.atan2(y, x) * DEG];
}
function helmert([x, y, z]: [number, number, number], inverse: boolean): [number, number, number] {
  const k = inverse ? -1 : 1, tx = -446.448 * k, ty = 125.157 * k, tz = -542.06 * k, s = 20.4894e-6 * k, as = RAD / 3600;
  const rx = -0.1502 * as * k, ry = -0.247 * as * k, rz = -0.8421 * as * k;
  return [tx + x * (1 + s) - y * rz + z * ry, ty + x * rz + y * (1 + s) - z * rx, tz - x * ry + y * rx + z * (1 + s)];
}
function meridional(p: number, b: number, n: number): number {
  const dp = p - PHI0, sp = p + PHI0;
  return b * F0 * ((1 + n + (5 / 4) * n * n + (5 / 4) * n ** 3) * dp - (3 * n + 3 * n * n + (21 / 8) * n ** 3) * Math.sin(dp) * Math.cos(sp) + ((15 / 8) * n * n + (15 / 8) * n ** 3) * Math.sin(2 * dp) * Math.cos(2 * sp) - (35 / 24) * n ** 3 * Math.sin(3 * dp) * Math.cos(3 * sp));
}
/** OSGB36 latitude/longitude → National Grid easting/northing. */
export function osgb36ToGrid(lat: number, lon: number): { e: number; n: number } {
  const { a, b } = AIRY, n = (a - b) / (a + b), e2 = 1 - (b * b) / (a * a), p = lat * RAD, l = lon * RAD;
  const sp = Math.sin(p), cp = Math.cos(p), tp = Math.tan(p), nu = (a * F0) / Math.sqrt(1 - e2 * sp * sp), rho = (a * F0 * (1 - e2)) / (1 - e2 * sp * sp) ** 1.5, eta2 = nu / rho - 1;
  const M = meridional(p, b, n), I = M + N0, II = (nu / 2) * sp * cp, III = (nu / 24) * sp * cp ** 3 * (5 - tp * tp + 9 * eta2), IIIA = (nu / 720) * sp * cp ** 5 * (61 - 58 * tp * tp + tp ** 4);
  const IV = nu * cp, V = (nu / 6) * cp ** 3 * (nu / rho - tp * tp), VI = (nu / 120) * cp ** 5 * (5 - 18 * tp * tp + tp ** 4 + 14 * eta2 - 58 * tp * tp * eta2), dl = l - LAM0;
  return { n: I + II * dl ** 2 + III * dl ** 4 + IIIA * dl ** 6, e: E0 + IV * dl + V * dl ** 3 + VI * dl ** 5 };
}
/** National Grid easting/northing → OSGB36 latitude/longitude. */
export function gridToOsgb36(E: number, N: number): [number, number] {
  const { a, b } = AIRY, n = (a - b) / (a + b), e2 = 1 - (b * b) / (a * a);
  let p = PHI0, M = 0;
  do { p = (N - N0 - M) / (a * F0) + p; M = meridional(p, b, n); } while (Math.abs(N - N0 - M) >= 0.00001);
  const sp = Math.sin(p), cp = Math.cos(p), tp = Math.tan(p), nu = (a * F0) / Math.sqrt(1 - e2 * sp * sp), rho = (a * F0 * (1 - e2)) / (1 - e2 * sp * sp) ** 1.5, eta2 = nu / rho - 1, sec = 1 / cp;
  const VII = tp / (2 * rho * nu), VIII = (tp / (24 * rho * nu ** 3)) * (5 + 3 * tp * tp + eta2 - 9 * tp * tp * eta2), IX = (tp / (720 * rho * nu ** 5)) * (61 + 90 * tp * tp + 45 * tp ** 4);
  const X = sec / nu, XI = (sec / (6 * nu ** 3)) * (nu / rho + 2 * tp * tp), XII = (sec / (120 * nu ** 5)) * (5 + 28 * tp * tp + 24 * tp ** 4), XIIA = (sec / (5040 * nu ** 7)) * (61 + 662 * tp * tp + 1320 * tp ** 4 + 720 * tp ** 6), dE = E - E0;
  return [(p - VII * dE ** 2 + VIII * dE ** 4 - IX * dE ** 6) * DEG, (LAM0 + X * dE - XI * dE ** 3 + XII * dE ** 5 - XIIA * dE ** 7) * DEG];
}
export function wgs84ToOsgb(lat: number, lon: number): { e: number; n: number } {
  const [la, lo] = fromCart(helmert(toCart(lat, lon, WGS.a, WGS.a * (1 - WGS.f)), false), AIRY.a, AIRY.b);
  return osgb36ToGrid(la, lo);
}
export function osgbToWgs84(e: number, n: number): [number, number] {
  const [la, lo] = gridToOsgb36(e, n);
  return fromCart(helmert(toCart(la, lo, AIRY.a, AIRY.b), true), WGS.a, WGS.a * (1 - WGS.f));
}
/** Easting/northing → grid reference such as "TQ 30080 80720" (digits per axis: 2–5). */
export function gridRef(e: number, n: number, digits = 5): string {
  const e100k = Math.floor(e / 100000), n100k = Math.floor(n / 100000);
  if (e100k < 0 || e100k > 6 || n100k < 0 || n100k > 12) throw new Error('That point is outside the British National Grid.');
  let l1 = 19 - n100k - ((19 - n100k) % 5) + Math.floor((e100k + 10) / 5), l2 = (((19 - n100k) * 5) % 25) + (e100k % 5);
  if (l1 > 7) l1++; if (l2 > 7) l2++;
  const div = 10 ** (5 - digits), ee = Math.floor((e % 100000) / div), nn = Math.floor((n % 100000) / div);
  return `${String.fromCharCode(65 + l1, 65 + l2)} ${String(ee).padStart(digits, '0')} ${String(nn).padStart(digits, '0')}`;
}
export function parseGridRef(s: string): { e: number; n: number } {
  const t = s.toUpperCase().replace(/\s+/g, ' ').trim(), m = t.match(/^([A-HJ-Z])([A-HJ-Z])\s?(\d+)\s?(\d*)$/);
  if (!m) { const en = t.match(/^(\d{6,7}(?:\.\d+)?)[,\s]+(\d{6,7}(?:\.\d+)?)$/); if (en) return { e: +en[1], n: +en[2] }; throw new Error('Write a grid reference such as TQ 30080 80720, or an easting and northing such as 530080, 180720.'); }
  let l1 = m[1].charCodeAt(0) - 65, l2 = m[2].charCodeAt(0) - 65; if (l1 > 7) l1--; if (l2 > 7) l2--;
  const e100k = ((l1 - 2) % 5) * 5 + (l2 % 5), n100k = 19 - Math.floor(l1 / 5) * 5 - Math.floor(l2 / 5);
  let de = m[3], dn = m[4];
  if (!dn) { if (de.length % 2) throw new Error('A grid reference needs the same number of digits for easting and northing.'); dn = de.slice(de.length / 2); de = de.slice(0, de.length / 2); }
  if (de.length !== dn.length || de.length > 5) throw new Error('Use 1–5 digits each for easting and northing.');
  return { e: e100k * 100000 + +de.padEnd(5, '0'), n: n100k * 100000 + +dn.padEnd(5, '0') };
}

// ── Geometry ─────────────────────────────────────────────────────────────
export interface Tri { a: number; b: number; c: number; A: number; B: number; C: number }
/** Solve a triangle from three known parts (sides a b c, angles A B C in degrees; NaN = unknown). Returns 1 or 2 solutions (the SSA case). */
export function solveTriangle(k: Partial<Tri>): Tri[] {
  const has = (v?: number) => v !== undefined && Number.isFinite(v) && v > 0;
  const s = { a: k.a, b: k.b, c: k.c }, g = { A: k.A, B: k.B, C: k.C };
  const ns = (['a', 'b', 'c'] as const).filter(x => has(s[x])).length, na = (['A', 'B', 'C'] as const).filter(x => has(g[x])).length;
  if (ns + na !== 3) throw new Error('Enter exactly three values, including at least one side.');
  if (!ns) throw new Error('Three angles fix the shape but not the size — enter at least one side.');
  const sin = (x: number) => Math.sin(x * RAD), done = (t: Tri): Tri => {
    if ([t.a, t.b, t.c, t.A, t.B, t.C].some(v => !(v > 0) || !Number.isFinite(v))) throw new Error('These values do not make a triangle.');
    if (Math.abs(t.A + t.B + t.C - 180) > 1e-6) throw new Error('The angles do not add up to 180°.');
    return t;
  };
  // fill the third angle when two are known
  if (na === 2) { const known = (['A', 'B', 'C'] as const).filter(x => has(g[x])); const miss = (['A', 'B', 'C'] as const).find(x => !has(g[x]))!; const sum = g[known[0]]! + g[known[1]]!; if (sum >= 180) throw new Error('Two angles already add up to 180° or more.'); g[miss] = 180 - sum; }
  if (ns === 3) {
    const { a, b, c } = s as { a: number; b: number; c: number };
    if (a + b <= c || a + c <= b || b + c <= a) throw new Error('Each side must be shorter than the other two together.');
    const A = Math.acos((b * b + c * c - a * a) / (2 * b * c)) * DEG, B = Math.acos((a * a + c * c - b * b) / (2 * a * c)) * DEG;
    return [done({ a, b, c, A, B, C: 180 - A - B })];
  }
  if (na === 3 || (na === 2 && ns === 1)) {
    const side = (['a', 'b', 'c'] as const).find(x => has(s[x]))!, ang = { a: 'A', b: 'B', c: 'C' } as const, k2 = s[side]! / sin(g[ang[side]]!);
    return [done({ a: k2 * sin(g.A!), b: k2 * sin(g.B!), c: k2 * sin(g.C!), A: g.A!, B: g.B!, C: g.C! })];
  }
  // two sides + one angle
  const pairs = [['a', 'A'], ['b', 'B'], ['c', 'C']] as const;
  const angKey = (['A', 'B', 'C'] as const).find(x => has(g[x]))!, oppSide = angKey.toLowerCase() as 'a' | 'b' | 'c';
  if (!has(s[oppSide])) { // SAS: the angle is between the two known sides
    const [x, y] = (['a', 'b', 'c'] as const).filter(v => v !== oppSide).map(v => s[v]!);
    const z = Math.sqrt(x * x + y * y - 2 * x * y * Math.cos(g[angKey]! * RAD));
    return solveTriangle({ ...s, [oppSide]: z, A: undefined, B: undefined, C: undefined });
  }
  // SSA: may be ambiguous
  const other = pairs.find(([sd]) => sd !== oppSide && has(s[sd]))!, [os, oa] = other;
  const sinO = (s[os]! * sin(g[angKey]!)) / s[oppSide]!;
  if (sinO > 1 + 1e-12) throw new Error('No triangle has these measurements (the side is too short to reach).');
  const cands = [Math.asin(Math.min(1, sinO)) * DEG]; if (sinO < 1 - 1e-12) cands.push(180 - cands[0]);
  const out: Tri[] = [];
  for (const o of cands) {
    const third = 180 - g[angKey]! - o; if (third <= 1e-9) continue;
    const t = { ...g, [oa]: o } as Record<string, number | undefined>; const missA = (['A', 'B', 'C'] as const).find(x => x !== angKey && x !== oa)!; t[missA] = third;
    const kk = s[oppSide]! / sin(g[angKey]!);
    out.push(done({ a: kk * sin(t.A!), b: kk * sin(t.B!), c: kk * sin(t.C!), A: t.A!, B: t.B!, C: t.C! }));
  }
  if (!out.length) throw new Error('No triangle has these measurements.');
  return out;
}
export function triangleExtras(t: Tri) {
  const p = t.a + t.b + t.c, s = p / 2, area = Math.sqrt(Math.max(0, s * (s - t.a) * (s - t.b) * (s - t.c)));
  return { perimeter: p, area, inradius: area / s, circumradius: (t.a * t.b * t.c) / (4 * area), ha: (2 * area) / t.a, hb: (2 * area) / t.b, hc: (2 * area) / t.c };
}
/** Euler angles (yaw Z, pitch Y, roll X — aerospace ZYX order, degrees) ⇄ unit quaternion (w, x, y, z). */
export function eulerToQuat(yaw: number, pitch: number, roll: number): [number, number, number, number] {
  const cy = Math.cos((yaw * RAD) / 2), sy = Math.sin((yaw * RAD) / 2), cp = Math.cos((pitch * RAD) / 2), sp = Math.sin((pitch * RAD) / 2), cr = Math.cos((roll * RAD) / 2), sr = Math.sin((roll * RAD) / 2);
  return [cr * cp * cy + sr * sp * sy, sr * cp * cy - cr * sp * sy, cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy];
}
export function quatToEuler(w: number, x: number, y: number, z: number): [number, number, number] {
  const n = Math.hypot(w, x, y, z); if (!n) throw new Error('A zero quaternion has no rotation.');
  w /= n; x /= n; y /= n; z /= n;
  const roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y)), sp = 2 * (w * y - z * x), pitch = Math.abs(sp) >= 1 ? Math.sign(sp) * (Math.PI / 2) : Math.asin(sp), yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  return [yaw * DEG, pitch * DEG, roll * DEG];
}

// ── Sizes ────────────────────────────────────────────────────────────────
// Shoes: every system is a scale on the shoe last; last ≈ foot + one barleycorn (⅓ in).
const BC = 2.54 / 3; // barleycorn in cm
export type ShoeSys = 'foot' | 'usM' | 'usW' | 'uk' | 'eu' | 'au' | 'auW' | 'jp' | 'kr' | 'mondo';
export function footFromShoe(sys: ShoeSys, v: number): number {
  switch (sys) {
    case 'foot': return v;
    case 'jp': return v; case 'kr': case 'mondo': return v / 10;
    case 'uk': case 'au': return ((v + 25) / 3) * 2.54 - BC;
    case 'usM': return ((v + 24) / 3) * 2.54 - BC;
    case 'usW': return ((v + 22.5) / 3) * 2.54 - BC;
    case 'auW': return ((v + 1.5 + 22.5) / 3) * 2.54 - BC;
    case 'eu': return (v * 2) / 3 - BC;
  }
}
export function shoeFromFoot(sys: ShoeSys, cm: number): number {
  const last = cm + BC, li = last / 2.54;
  switch (sys) {
    case 'foot': case 'jp': return cm; case 'kr': case 'mondo': return cm * 10;
    case 'uk': case 'au': return 3 * li - 25; case 'usM': return 3 * li - 24; case 'usW': return 3 * li - 22.5; case 'auW': return 3 * li - 22.5 - 1.5; case 'eu': return 1.5 * last;
  }
}
/** Rings, from the inner diameter in mm. */
export const ringFromDiameter = (d: number) => {
  const circ = Math.PI * d, ukIdx = (circ - 37.8) / 1.25; // UK/AU letters: A = 37.8 mm circumference, one letter = 1.25 mm
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', full = Math.floor(ukIdx + 1e-9), half = ukIdx - full >= 0.5 - 1e-9;
  const uk = ukIdx < -0.25 ? 'below A' : full < 26 ? L[Math.max(0, full)] + (half ? '½' : '') : `Z+${full - 25}${half ? '½' : ''}`;
  return { d, circ, us: (d - 11.63) / 0.8128, uk, jp: (d - 13) * 3 + 1, swiss: circ - 40, iso: circ };
};
export function ringDiameterFrom(sys: 'd' | 'circ' | 'us' | 'uk' | 'jp' | 'swiss', v: string): number {
  if (sys === 'uk') { const m = v.trim().toUpperCase().match(/^([A-Z])\s*(½|1\/2|\.5)?$/); if (!m) throw new Error('UK and Australian sizes are letters A–Z, optionally with ½.'); const idx = m[1].charCodeAt(0) - 65 + (m[2] ? 0.5 : 0); return (37.8 + idx * 1.25) / Math.PI; }
  const n = Number(v.replace(/\s*1\/2$/, '.5').replace(/½/, '.5')); if (!Number.isFinite(n)) throw new Error('Enter a number.');
  switch (sys) { case 'd': return n; case 'circ': return n / Math.PI; case 'us': return 11.63 + 0.8128 * n; case 'jp': return 13 + (n - 1) / 3; case 'swiss': return (n + 40) / Math.PI; }
}

// ── Weather & atmosphere ─────────────────────────────────────────────────
/** Wind chill (°C) from air temperature (°C) and wind speed (km/h) — the 2001 North American / UK index. */
export const windChill = (t: number, v: number) => (v <= 4.8 || t > 10 ? t : 13.12 + 0.6215 * t - 11.37 * v ** 0.16 + 0.3965 * t * v ** 0.16);
/** Heat index (°C) from air temperature (°C) and relative humidity (%) — NWS Rothfusz regression with adjustments. */
export function heatIndex(tc: number, rh: number): number {
  const T = (tc * 9) / 5 + 32, simple = 0.5 * (T + 61 + (T - 68) * 1.2 + rh * 0.094);
  if ((simple + T) / 2 < 80) return ((simple - 32) * 5) / 9;
  let hi = -42.379 + 2.04901523 * T + 10.14333127 * rh - 0.22475541 * T * rh - 0.00683783 * T * T - 0.05481717 * rh * rh + 0.00122874 * T * T * rh + 0.00085282 * T * rh * rh - 0.00000199 * T * T * rh * rh;
  if (rh < 13 && T >= 80 && T <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
  else if (rh > 85 && T >= 80 && T <= 87) hi += ((rh - 85) / 10) * ((87 - T) / 5);
  return ((hi - 32) * 5) / 9;
}
const MA = 17.62, MB = 243.12; // Magnus coefficients over water (−45…60 °C)
export const dewPoint = (t: number, rh: number) => { const g = Math.log(rh / 100) + (MA * t) / (MB + t); return (MB * g) / (MA - g); };
export const relHumidity = (t: number, td: number) => 100 * Math.exp((MA * td) / (MB + td) - (MA * t) / (MB + t));
export const humidex = (t: number, td: number) => t + 0.5555 * (6.11 * Math.exp(5417.753 * (1 / 273.16 - 1 / (273.15 + td))) - 10);
/** International Standard Atmosphere (ISO 2533 / US 1976) up to 86 km geometric altitude. */
export function isa(zMeters: number): { T: number; p: number; rho: number; a: number; mu: number; g: number; h: number } {
  if (zMeters < -5000 || zMeters > 86000) throw new Error('The standard atmosphere is defined from −5 km to 86 km.');
  const r0 = 6356766, h = (r0 * zMeters) / (r0 + zMeters), g0 = 9.80665, R = 287.05287;
  const L: [number, number][] = [[0, -0.0065], [11000, 0], [20000, 0.001], [32000, 0.0028], [47000, 0], [51000, -0.0028], [71000, -0.002], [84852, 0]];
  let T = 288.15, p = 101325;
  for (let i = 0; i < L.length - 1; i++) {
    const [hb, lr] = L[i], top = L[i + 1][0], dh = Math.min(h, top) - hb;
    if (h < hb && i > 0) break;
    const Tn = T + lr * dh;
    p = lr === 0 ? p * Math.exp((-g0 * dh) / (R * T)) : p * (Tn / T) ** (-g0 / (lr * R));
    T = Tn; if (h <= top) break;
  }
  return { T, p, rho: p / (R * T), a: Math.sqrt(1.4 * R * T), mu: (1.458e-6 * T ** 1.5) / (T + 110.4), g: g0 * (r0 / (r0 + zMeters)) ** 2, h };
}
/** Density of air-free pure water (kg/m³) at 0–150 °C, Kell (1975). */
export const waterDensity = (t: number) => (999.83952 + 16.945176 * t - 7.9870401e-3 * t ** 2 - 46.170461e-6 * t ** 3 + 105.56302e-9 * t ** 4 - 280.54253e-12 * t ** 5) / (1 + 16.87985e-3 * t);

/** Specific enthalpy of H₂O (kJ/kg) relative to ice at 0 °C, for mixing problems. */
const CI = 2.108, LF = 334, CW = 4.186, LV = 2257, CS = 1.996;
export function waterEnthalpy(t: number, phase: 'ice' | 'water' | 'steam'): number {
  if (phase === 'ice') { if (t > 0) throw new Error('Ice cannot be above 0 °C.'); return CI * t; }
  if (phase === 'water') { if (t < 0 || t > 100) throw new Error('Liquid water (at sea-level pressure) is between 0 and 100 °C.'); return LF + CW * t; }
  if (t < 100) throw new Error('Steam (at sea-level pressure) is at 100 °C or above.'); return LF + CW * 100 + LV + CS * (t - 100);
}
export function mixState(hPerKg: number): { t: number; state: string } {
  if (hPerKg <= 0) return { t: hPerKg / CI, state: 'all ice' };
  if (hPerKg < LF) return { t: 0, state: `ice and water at 0 °C (${((hPerKg / LF) * 100).toFixed(1)}% melted)` };
  const top = LF + CW * 100; if (hPerKg <= top) return { t: (hPerKg - LF) / CW, state: 'all liquid water' };
  if (hPerKg < top + LV) return { t: 100, state: `water and steam at 100 °C (${(((hPerKg - top) / LV) * 100).toFixed(1)}% steam)` };
  return { t: 100 + (hPerKg - top - LV) / CS, state: 'all steam' };
}
/** Sugar scales: specific gravity (20 °C) ⇄ °Brix ⇄ °Plato ⇄ °Baumé. */
export const brixToSG = (bx: number) => 1 + bx / (258.6 - (bx / 258.2) * 227.1);
export const sgToBrix = (sg: number) => ((182.4601 * sg - 775.6821) * sg + 1262.7794) * sg - 669.5622;
export const platoToSG = (p: number) => 1 + p / (258.6 - (p / 258.2) * 227.1);
export const sgToPlato = (sg: number) => -616.868 + 1111.14 * sg - 630.272 * sg * sg + 135.997 * sg ** 3;
export const baumeToSG = (b: number) => 145 / (145 - b);
export const sgToBaume = (sg: number) => 145 - 145 / sg;

// ── Workshop references ──────────────────────────────────────────────────
/** ASTM E11 / ISO 3310 test sieves: US mesh number → opening (µm). */
export const SIEVES: [string, number][] = [['3½', 5600], ['4', 4750], ['5', 4000], ['6', 3350], ['7', 2800], ['8', 2360], ['10', 2000], ['12', 1700], ['14', 1400], ['16', 1180], ['18', 1000], ['20', 850], ['25', 710], ['30', 600], ['35', 500], ['40', 425], ['45', 355], ['50', 300], ['60', 250], ['70', 212], ['80', 180], ['100', 150], ['120', 125], ['140', 106], ['170', 90], ['200', 75], ['230', 63], ['270', 53], ['325', 45], ['400', 38], ['450', 32], ['500', 25], ['635', 20]];
/** Sheet-metal gauges, thickness in inches. */
export const SHEET: Record<string, Record<string, number>> = {
  steel: { 3: 0.2391, 4: 0.2242, 5: 0.2092, 6: 0.1943, 7: 0.1793, 8: 0.1644, 9: 0.1495, 10: 0.1345, 11: 0.1196, 12: 0.1046, 13: 0.0897, 14: 0.0747, 15: 0.0673, 16: 0.0598, 17: 0.0538, 18: 0.0478, 19: 0.0418, 20: 0.0359, 21: 0.0329, 22: 0.0299, 23: 0.0269, 24: 0.0239, 25: 0.0209, 26: 0.0179, 27: 0.0164, 28: 0.0149, 29: 0.0135, 30: 0.012 },
  galvanized: { 8: 0.1681, 9: 0.1532, 10: 0.1382, 11: 0.1233, 12: 0.1084, 13: 0.0934, 14: 0.0785, 15: 0.071, 16: 0.0635, 17: 0.0575, 18: 0.0516, 19: 0.0456, 20: 0.0396, 21: 0.0366, 22: 0.0336, 23: 0.0306, 24: 0.0276, 25: 0.0247, 26: 0.0217, 27: 0.0202, 28: 0.0187, 29: 0.0172, 30: 0.0157 },
  stainless: { 7: 0.1875, 8: 0.17187, 10: 0.14062, 11: 0.125, 12: 0.10937, 14: 0.07812, 16: 0.0625, 18: 0.05, 20: 0.0375, 22: 0.03125, 24: 0.025, 26: 0.01875, 28: 0.01562, 30: 0.0125 },
};
/** Aluminium sheet and non-ferrous wire use the Brown & Sharpe (AWG) series. */
export const awgInches = (g: number) => 0.005 * 92 ** ((36 - g) / 39);
export const SWG: [string, number][] = [['7/0', 0.5], ['6/0', 0.464], ['5/0', 0.432], ['4/0', 0.4], ['3/0', 0.372], ['2/0', 0.348], ['0', 0.324], ...([0.3, 0.276, 0.252, 0.232, 0.212, 0.192, 0.176, 0.16, 0.144, 0.128, 0.116, 0.104, 0.092, 0.08, 0.072, 0.064, 0.056, 0.048, 0.04, 0.036, 0.032, 0.028, 0.024, 0.022, 0.02, 0.018, 0.0164, 0.0148, 0.0136, 0.0124, 0.0116, 0.0108, 0.01, 0.0092, 0.0084, 0.0076, 0.0068, 0.006, 0.0052, 0.0048, 0.0044, 0.004, 0.0036, 0.0032, 0.0028, 0.0024, 0.002, 0.0016, 0.0012, 0.001].map((v, i) => [String(i + 1), v] as [string, number]))];
export const BWG: [string, number][] = [['4/0', 0.454], ['3/0', 0.425], ['2/0', 0.38], ['0', 0.34], ...([0.3, 0.284, 0.259, 0.238, 0.22, 0.203, 0.18, 0.165, 0.148, 0.134, 0.12, 0.109, 0.095, 0.083, 0.072, 0.065, 0.058, 0.049, 0.042, 0.035, 0.032, 0.028, 0.025, 0.022, 0.02, 0.018, 0.016, 0.014, 0.013, 0.012, 0.01, 0.009, 0.008, 0.007, 0.005, 0.004].map((v, i) => [String(i + 1), v] as [string, number]))];
/** US common nails: penny size → length (in), wire gauge, approximate count per pound. */
export const NAILS: [string, number, string, number][] = [['2d', 1, '15', 845], ['3d', 1.25, '14', 543], ['4d', 1.5, '12½', 294], ['5d', 1.75, '12½', 254], ['6d', 2, '11½', 167], ['7d', 2.25, '11½', 150], ['8d', 2.5, '10¼', 101], ['9d', 2.75, '10¼', 92], ['10d', 3, '9', 66], ['12d', 3.25, '9', 61], ['16d', 3.5, '8', 47], ['20d', 4, '6', 29], ['30d', 4.5, '5', 22], ['40d', 5, '4', 17], ['50d', 5.5, '3', 13], ['60d', 6, '2', 10]];
/** Surface gravity (m/s²). */
export const GRAVITY: [string, number][] = [['Sun', 274], ['Mercury', 3.7], ['Venus', 8.87], ['Earth', 9.80665], ['Moon', 1.625], ['Mars', 3.721], ['Ceres', 0.28], ['Jupiter', 24.79], ['Io', 1.796], ['Europa', 1.314], ['Ganymede', 1.428], ['Saturn', 10.44], ['Titan', 1.352], ['Uranus', 8.69], ['Neptune', 11.15], ['Pluto', 0.62]];

// ── Dates ────────────────────────────────────────────────────────────────
export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** Julian Date from a UTC instant (ms since 1970). */
export const julianDate = (ms: number) => ms / 86400000 + 2440587.5;
export const fromJulianDate = (jd: number) => (jd - 2440587.5) * 86400000;
export const CHINESE = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
export const chineseZodiac = (y: number) => ({ animal: CHINESE[(((y - 4) % 12) + 12) % 12], element: ['Metal', 'Metal', 'Water', 'Water', 'Wood', 'Wood', 'Fire', 'Fire', 'Earth', 'Earth'][((y % 10) + 10) % 10], yin: y % 2 ? 'Yin' : 'Yang' });
const SIGNS: [string, number, number][] = [['Capricorn', 1, 19], ['Aquarius', 2, 18], ['Pisces', 3, 20], ['Aries', 4, 19], ['Taurus', 5, 20], ['Gemini', 6, 20], ['Cancer', 7, 22], ['Leo', 8, 22], ['Virgo', 9, 22], ['Libra', 10, 22], ['Scorpio', 11, 21], ['Sagittarius', 12, 21], ['Capricorn', 12, 31]];
export const westernZodiac = (m: number, d: number) => SIGNS.find(([, mm, dd]) => m < mm || (m === mm && d <= dd))![0];
