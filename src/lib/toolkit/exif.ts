import { ToolError } from './define';

const TAGS: Record<number, string> = { 0x010f: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x0131: 'Software', 0x0132: 'DateTime', 0x013b: 'Artist', 0x8298: 'Copyright', 0x010e: 'ImageDescription', 0x829a: 'ExposureTime', 0x829d: 'FNumber', 0x8827: 'ISO', 0x9003: 'DateTimeOriginal', 0x9004: 'DateTimeDigitized', 0x920a: 'FocalLength', 0xa433: 'LensMake', 0xa434: 'LensModel', 0xa002: 'PixelXDimension', 0xa003: 'PixelYDimension', 0x9209: 'Flash', 0xa406: 'SceneCaptureType', 0x9207: 'MeteringMode', 0xa001: 'ColorSpace' };
const GPS: Record<number, string> = { 1: 'GPSLatitudeRef', 2: 'GPSLatitude', 3: 'GPSLongitudeRef', 4: 'GPSLongitude', 5: 'GPSAltitudeRef', 6: 'GPSAltitude', 7: 'GPSTimeStamp', 29: 'GPSDateStamp' };
const ORIENT = ['', 'Normal', 'Mirrored horizontal', 'Rotated 180°', 'Mirrored vertical', 'Mirrored + rotated 90° CCW', 'Rotated 90° CW', 'Mirrored + rotated 90° CW', 'Rotated 90° CCW'];

export interface ExifResult { tags: [string, string][]; gps?: { lat: number; lon: number; alt?: number }; orientation: number; hasExif: boolean; segments: string[] }

/** Locate the TIFF block inside a JPEG APP1 "Exif" segment. */
function jpegSegments(b: Uint8Array): { marker: number; start: number; end: number }[] {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new ToolError('Not a JPEG file.');
  const segs: { marker: number; start: number; end: number }[] = []; let o = 2;
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff) { o++; continue; } const m = b[o + 1]; if (m === 0xff) { o++; continue; }
    if (m === 0xd9 || m === 0xda) break; if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { o += 2; continue; }
    const len = (b[o + 2] << 8) | b[o + 3]; segs.push({ marker: m, start: o, end: o + 2 + len }); o += 2 + len;
  }
  return segs;
}
const str = (b: Uint8Array, s: number, e: number) => new TextDecoder('latin1').decode(b.slice(s, e));

export function parseTiff(b: Uint8Array, base: number): ExifResult {
  const little = b[base] === 0x49, dv = new DataView(b.buffer, b.byteOffset, b.byteLength), u16 = (o: number) => dv.getUint16(o, little), u32 = (o: number) => dv.getUint32(o, little);
  const tags: [string, string][] = []; const gpsRaw: Record<string, number[] | string> = {}; let orientation = 1;
  const sizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  function readIfd(off: number, kind: 'main' | 'exif' | 'gps', depth = 0) {
    if (depth > 4 || off + 2 > b.length - base) return; const n = u16(base + off);
    for (let i = 0; i < Math.min(n, 200); i++) {
      const e = base + off + 2 + i * 12; if (e + 12 > b.length) break; const tag = u16(e), type = u16(e + 2), count = u32(e + 4), sz = (sizes[type] ?? 1) * count, vo = sz <= 4 ? e + 8 : base + u32(e + 8);
      if (vo + sz > b.length || sz > 1 << 20) continue;
      const nums = (): number[] => Array.from({ length: Math.min(count, 8) }, (_, k) => type === 3 ? u16(vo + k * 2) : type === 4 ? u32(vo + k * 4) : type === 5 ? u32(vo + k * 8) / (u32(vo + k * 8 + 4) || 1) : type === 10 ? dv.getInt32(vo + k * 8, little) / (dv.getInt32(vo + k * 8 + 4, little) || 1) : b[vo + k]);
      if (kind === 'main' && tag === 0x8769) { readIfd(u32(e + 8), 'exif', depth + 1); continue; } if (kind === 'main' && tag === 0x8825) { readIfd(u32(e + 8), 'gps', depth + 1); continue; }
      if (kind === 'gps') { const name = GPS[tag]; if (name) gpsRaw[name] = type === 2 ? str(b, vo, vo + count).replace(/\0.*$/, '') : nums(); continue; }
      const name = TAGS[tag]; if (!name) continue;
      let v: string; if (type === 2) v = str(b, vo, vo + count).replace(/\0.*$/, '').trim(); else { const nn = nums(); v = type === 5 || type === 10 ? (name === 'ExposureTime' && nn[0] < 1 ? `1/${Math.round(1 / nn[0])} s` : name === 'FNumber' ? `f/${nn[0].toFixed(1)}` : name === 'FocalLength' ? `${nn[0].toFixed(1)} mm` : String(+nn[0].toFixed(4))) : nn.join(', '); }
      if (name === 'Orientation') { orientation = Number(v) || 1; v = `${v} — ${ORIENT[orientation] ?? 'unknown'}`; }
      if (v) tags.push([name, v]);
    }
  }
  readIfd(u32(base + 4), 'main');
  let gps: ExifResult['gps'];
  const la = gpsRaw.GPSLatitude as number[] | undefined, lo = gpsRaw.GPSLongitude as number[] | undefined;
  if (la && lo && la.length >= 3 && lo.length >= 3) {
    const lat = (la[0] + la[1] / 60 + la[2] / 3600) * (gpsRaw.GPSLatitudeRef === 'S' ? -1 : 1), lon = (lo[0] + lo[1] / 60 + lo[2] / 3600) * (gpsRaw.GPSLongitudeRef === 'W' ? -1 : 1);
    gps = { lat: +lat.toFixed(6), lon: +lon.toFixed(6), alt: Array.isArray(gpsRaw.GPSAltitude) ? +(gpsRaw.GPSAltitude as number[])[0].toFixed(1) : undefined };
    tags.push(['GPS position', `${gps.lat}, ${gps.lon}${gps.alt !== undefined ? `  (${gps.alt} m)` : ''}`]);
  }
  return { tags, gps, orientation, hasExif: true, segments: [] };
}

export function readExif(b: Uint8Array): ExifResult {
  if (b[0] === 0xff && b[1] === 0xd8) {
    const segs = jpegSegments(b), names: string[] = []; let res: ExifResult | undefined;
    for (const s of segs) {
      const head = str(b, s.start + 4, s.start + 4 + 30);
      if (s.marker === 0xe1 && head.startsWith('Exif\0\0')) { names.push('EXIF'); try { res = parseTiff(b, s.start + 10); } catch { /* damaged EXIF */ } }
      else if (s.marker === 0xe1 && head.startsWith('http://ns.adobe.com/xap')) names.push('XMP'); else if (s.marker === 0xed) names.push('IPTC/Photoshop'); else if (s.marker === 0xe2 && head.startsWith('ICC_PROFILE')) names.push('ICC colour profile'); else if (s.marker === 0xfe) names.push('Comment');
    }
    return { ...(res ?? { tags: [], orientation: 1, hasExif: false }), segments: names };
  }
  if (b[0] === 0x89 && b[1] === 0x50) { // PNG: eXIf + text chunks
    const names: string[] = []; let o = 8, res: ExifResult | undefined; const dv = new DataView(b.buffer, b.byteOffset);
    while (o + 8 <= b.length) { const len = dv.getUint32(o), type = str(b, o + 4, o + 8); if (type === 'eXIf') { names.push('EXIF'); try { res = parseTiff(b, o + 8); } catch { /* ignore */ } } else if (['tEXt', 'iTXt', 'zTXt'].includes(type)) names.push(`Text: ${str(b, o + 8, o + 8 + Math.min(len, 20)).split('\0')[0]}`); else if (type === 'iCCP') names.push('ICC colour profile'); if (type === 'IEND') break; o += 12 + len; }
    return { ...(res ?? { tags: [], orientation: 1, hasExif: false }), segments: names };
  }
  if (str(b, 0, 4) === 'RIFF' && str(b, 8, 12) === 'WEBP') {
    const names: string[] = []; let o = 12, res: ExifResult | undefined; const dv = new DataView(b.buffer, b.byteOffset);
    while (o + 8 <= b.length) { const type = str(b, o, o + 4), len = dv.getUint32(o + 4, true); if (type === 'EXIF') { names.push('EXIF'); try { res = parseTiff(b, o + 8 + (str(b, o + 8, o + 14) === 'Exif\0\0' ? 6 : 0)); } catch { /* ignore */ } } else if (type === 'XMP ') names.push('XMP'); else if (type === 'ICCP') names.push('ICC colour profile'); o += 8 + len + (len & 1); }
    return { ...(res ?? { tags: [], orientation: 1, hasExif: false }), segments: names };
  }
  throw new ToolError('Metadata can be read from JPEG, PNG and WebP files.');
}

/** A minimal EXIF block that carries only the Orientation tag. */
function orientationOnly(orientation: number): Uint8Array {
  const t = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
  const seg = new Uint8Array(4 + t.length); seg[0] = 0xff; seg[1] = 0xe1; seg[2] = (t.length + 2) >> 8; seg[3] = (t.length + 2) & 255; seg.set(t, 4); return seg;
}

/** Remove metadata losslessly (no re-encode). Keeps the ICC colour profile and, optionally, the rotation tag. */
export function stripMetadata(b: Uint8Array, o: { keepOrientation: boolean; keepIcc: boolean } = { keepOrientation: true, keepIcc: true }): { bytes: Uint8Array; removed: string[] } {
  const removed: string[] = [];
  if (b[0] === 0xff && b[1] === 0xd8) {
    const segs = jpegSegments(b), parts: Uint8Array[] = [b.slice(0, 2)]; let cur = 2; const ex = readExif(b);
    for (const s of segs) {
      const head = str(b, s.start + 4, s.start + 4 + 30);
      const drop = (s.marker === 0xe1) || s.marker === 0xed || s.marker === 0xfe || (s.marker === 0xe2 && head.startsWith('ICC_PROFILE') && !o.keepIcc) || (s.marker >= 0xe3 && s.marker <= 0xef && s.marker !== 0xed && s.marker !== 0xee);
      if (!drop) continue; parts.push(b.slice(cur, s.start)); cur = s.end; removed.push(s.marker === 0xe1 ? (head.startsWith('Exif') ? 'EXIF' : 'XMP') : s.marker === 0xed ? 'IPTC' : s.marker === 0xfe ? 'Comment' : 'APP' + (s.marker - 0xe0));
    }
    parts.push(b.slice(cur)); if (o.keepOrientation && ex.orientation > 1) parts.splice(1, 0, orientationOnly(ex.orientation));
    const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } return { bytes: out, removed };
  }
  if (b[0] === 0x89 && b[1] === 0x50) {
    const dv = new DataView(b.buffer, b.byteOffset), parts: Uint8Array[] = [b.slice(0, 8)]; let o2 = 8;
    while (o2 + 8 <= b.length) { const len = dv.getUint32(o2), type = str(b, o2 + 4, o2 + 8), end = o2 + 12 + len; if (['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(type) || (type === 'iCCP' && !o.keepIcc)) removed.push(type); else parts.push(b.slice(o2, end)); if (type === 'IEND') break; o2 = end; }
    const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } return { bytes: out, removed };
  }
  if (str(b, 0, 4) === 'RIFF' && str(b, 8, 12) === 'WEBP') {
    const dv = new DataView(b.buffer, b.byteOffset), parts: Uint8Array[] = []; let o2 = 12;
    while (o2 + 8 <= b.length) { const type = str(b, o2, o2 + 4), len = dv.getUint32(o2 + 4, true), end = o2 + 8 + len + (len & 1); if (type === 'EXIF' || type === 'XMP ' || (type === 'ICCP' && !o.keepIcc)) removed.push(type.trim()); else parts.push(b.slice(o2, Math.min(end, b.length))); o2 = end; }
    const body = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let p = 0; for (const x of parts) { body.set(x, p); p += x.length; }
    const out = new Uint8Array(12 + body.length); out.set(b.slice(0, 12)); out.set(body, 12); new DataView(out.buffer).setUint32(4, out.length - 8, true);
    if (out[12] === 0x56 && out[13] === 0x50 && out[14] === 0x38 && out[15] === 0x58) { out[20] &= ~(0x08 | 0x04); } // VP8X: clear EXIF/XMP flags
    return { bytes: out, removed };
  }
  throw new ToolError('Metadata removal supports JPEG, PNG and WebP files.');
}
