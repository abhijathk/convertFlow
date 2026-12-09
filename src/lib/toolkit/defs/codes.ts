import { consumer as c, sel, num, txt, chk, ToolError, col } from '../define';
import type { ToolDef, ToolOpts, ToolOutput } from '../types';
import { parseColor, toHex } from '../color-core';
import { combine, member } from '../combine';
import { normalizeEan, ean13, ean8, upca, code39, code128, barcodeSvg } from '../barcode-core';

const hexIn = (v: unknown) => toHex(parseColor(String(v)));
const svgImg = (svg: string) => `<img alt="Generated code" style="max-width:100%;background:#fff;border:1px solid rgba(128,128,128,.3);border-radius:4px" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg).replace(/"/g, '%22')}">`;

async function qrOutput(payload: string, o: ToolOpts): Promise<ToolOutput> {
  if (!payload.trim()) throw new ToolError('Enter something to encode.');
  const QR = (await import('qrcode')).default;
  const opts = { errorCorrectionLevel: String(o.ecc) as 'L' | 'M' | 'Q' | 'H', margin: Number(o.margin), color: { dark: hexIn(o.fg), light: hexIn(o.bg) }, width: Number(o.size) };
  let svg: string;
  try { svg = await QR.toString(payload, { ...opts, type: 'svg' }); } catch (e) { throw new ToolError(/too big|capacity/i.test((e as Error).message) ? 'That is too much data for a QR code. Shorten it or lower the error correction.' : (e as Error).message); }
  const files = [{ name: 'qr.svg', blob: new Blob([svg], { type: 'image/svg+xml' }) }];
  try { if (typeof document !== 'undefined') { const url = await QR.toDataURL(payload, opts); files.push({ name: 'qr.png', blob: await (await fetch(url)).blob() }); } } catch { /* PNG needs a canvas */ }
  return { text: payload, html: svgImg(svg), files, stats: [['Characters', String([...payload].length)], ['Error correction', String(o.ecc)]] };
}
const qrOpts = [sel('ecc', 'Error correction', [['L', 'Low (7%)'], ['M', 'Medium (15%)'], ['Q', 'Quartile (25%)'], ['H', 'High (30%)']], 'M'), num('size', 'Size (px)', 320, 100, 1200), num('margin', 'Margin (modules)', 2, 0, 10), col('fg', 'Foreground', '#000000'), col('bg', 'Background', '#ffffff')];
const wifiEsc = (s: string) => s.replace(/([\;,":])/g, '\\$1');
const mkQr = (id: string, name: string, desc: string, extra: ToolDef['options'], build: (s: string, o: ToolOpts) => string, ex = ''): ToolDef =>
  c('utilities', { id, name, icon: 'qr', description: desc, live: true, example: ex, options: [...(extra ?? []), ...qrOpts], run: (s, o) => qrOutput(build(s, o), o) });

const qrGen = mkQr('qr-generator', 'QR Generator', 'QR codes for links, text, email, phone, SMS, location or calendar events — download SVG or PNG.', [sel('kind', 'Type', [['text', 'Text / URL'], ['email', 'Email'], ['tel', 'Phone'], ['sms', 'SMS'], ['geo', 'Location (lat,lng)'], ['event', 'Event']])], (s, o) => {
  const t = s.trim(); switch (o.kind) {
    case 'email': return `mailto:${t}`; case 'tel': return `tel:${t.replace(/[^\d+]/g, '')}`; case 'sms': { const [num, ...m] = t.split('\n'); return `SMSTO:${num.trim()}:${m.join('\n')}`; }
    case 'geo': { const m = t.match(/^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/); if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) throw new ToolError('Use "latitude, longitude", e.g. -33.8688, 151.2093'); return `geo:${m[1]},${m[2]}`; }
    case 'event': { const [title, start, end, loc] = t.split('\n'); const f = (d?: string) => { const x = new Date(d ?? ''); if (isNaN(+x)) throw new ToolError('Event needs lines: title, start (2025-06-01 18:00), end, location.'); return x.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''); }; return `BEGIN:VEVENT\nSUMMARY:${title}\nDTSTART:${f(start)}\nDTEND:${f(end)}\n${loc ? `LOCATION:${loc}\n` : ''}END:VEVENT`; }
    default: return t;
  } }, 'https://example.com');
const wifiQr = mkQr('wifi-qr', 'Wi-Fi QR', 'Let guests join your network by scanning — no typing the password.', [txt('ssid', 'Network name (SSID)', 'HomeNetwork'), txt('pass', 'Password', 'correct-horse-battery'), sel('sec', 'Security', [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'Open (no password)']]), chk('hidden', 'Hidden network')], (_s, o) => { if (!String(o.ssid).trim()) throw new ToolError('Enter the network name.'); if (o.sec !== 'nopass' && !String(o.pass)) throw new ToolError('Enter the password (or choose Open).'); return `WIFI:T:${o.sec};S:${wifiEsc(String(o.ssid))};${o.sec === 'nopass' ? '' : `P:${wifiEsc(String(o.pass))};`}${o.hidden ? 'H:true;' : ''};`; });
const vcardQr = mkQr('vcard-qr', 'vCard QR', 'A contact card people can save by scanning.', [txt('name', 'Full name', 'Ada Lovelace'), txt('org', 'Organisation', 'Analytical Engines Ltd'), txt('title', 'Job title', 'Mathematician'), txt('phone', 'Phone', '+44 20 7946 0000'), txt('email', 'Email', 'ada@example.com'), txt('url', 'Website', 'https://example.com'), txt('adr', 'Address')], (_s, o) => { const n = String(o.name).trim(); if (!n) throw new ToolError('Enter a name.'); const [first, ...rest] = n.split(' '); const e = (v: unknown) => String(v).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n'); return ['BEGIN:VCARD', 'VERSION:3.0', `N:${e(rest.join(' '))};${e(first)};;;`, `FN:${e(n)}`, ...(String(o.org) ? [`ORG:${e(o.org)}`] : []), ...(String(o.title) ? [`TITLE:${e(o.title)}`] : []), ...(String(o.phone) ? [`TEL;TYPE=CELL:${e(o.phone)}`] : []), ...(String(o.email) ? [`EMAIL:${e(o.email)}`] : []), ...(String(o.url) ? [`URL:${e(o.url)}`] : []), ...(String(o.adr) ? [`ADR:;;${e(o.adr)};;;;`] : []), 'END:VCARD'].join('\n'); });
const qrScan = c('utilities', { id: 'qr-scanner', name: 'QR Scanner', icon: 'qr', input: 'files', accept: 'image/*', description: 'Read a QR code from a photo or screenshot. Decoded on this device.', run: () => '', runFiles: async files => {
  const { default: jsQR } = await import('jsqr'); const bmp = await createImageBitmap(files[0]); const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; const ctx = cv.getContext('2d')!; ctx.drawImage(bmp, 0, 0); const d = ctx.getImageData(0, 0, cv.width, cv.height); const r = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
  if (!r) throw new ToolError('No QR code found. Try a sharper, larger image with the whole code visible.'); const isUrl = /^https?:\/\//i.test(r.data); return { text: r.data, stats: [['Type', isUrl ? 'Link' : r.data.startsWith('WIFI:') ? 'Wi-Fi' : r.data.startsWith('BEGIN:VCARD') ? 'Contact card' : 'Text'], ['Length', `${r.data.length} chars`]] };
} });

// ── Barcodes ─────────────────────────────────────────────────────────────
const bcOpts = [num('mw', 'Bar width (px)', 2, 1, 6), num('h', 'Height (px)', 90, 30, 300), chk('text', 'Show digits', true), col('fg', 'Bars', '#000000'), col('bg', 'Background', '#ffffff')];
const bcOut = (modules: string, label: string, o: ToolOpts): ToolOutput => { const svg = barcodeSvg(modules, { text: label, moduleW: Number(o.mw), height: Number(o.h), fg: hexIn(o.fg), bg: hexIn(o.bg), quiet: 10, showText: !!o.text }); return { text: label, html: svgImg(svg), files: [{ name: 'barcode.svg', blob: new Blob([svg], { type: 'image/svg+xml' }) }], stats: [['Value', label], ['Modules', String(modules.length)]] }; };
const bcTool = (id: string, name: string, desc: string, ex: string, fn: (s: string, o: ToolOpts) => [string, string], extra: ToolDef['options'] = []): ToolDef => c('utilities', { id, name, icon: 'hash', live: true, description: desc, example: ex, placeholder: ex, options: [...extra, ...bcOpts], run: (s, o) => { const [m, label] = fn(s.trim(), o); return bcOut(m, label, o); } });
const barcode = bcTool('barcode-generator', 'Barcode Generator', 'Code 128, Code 39, EAN-13, EAN-8 and UPC-A barcodes (check digits calculated for you) as crisp SVG.', '4006381333931', (s, o) => { switch (o.kind) { case 'code39': return [code39(s), s.toUpperCase()]; case 'ean13': { const v = normalizeEan(s, 'ean13'); return [ean13(v), v]; } case 'ean8': { const v = normalizeEan(s, 'ean8'); return [ean8(v), v]; } case 'upca': { const v = normalizeEan(s, 'upca'); return [upca(v), v]; } default: return [code128(s), s]; } }, [sel('kind', 'Format', [['code128', 'Code 128 (any text)'], ['code39', 'Code 39'], ['ean13', 'EAN-13'], ['ean8', 'EAN-8'], ['upca', 'UPC-A']])]);
const qrAll = combine({ id: 'qr-generator', name: 'QR Code Generator', description: 'QR codes for links, text, email, phone, SMS, location, events, Wi-Fi and contact cards — download SVG or PNG.', icon: 'qr', keywords: ['wifi qr', 'vcard qr', 'qr code', 'link qr'], modeLabel: 'Content', category: 'utilities', audience: 'consumer' }, [member('text', 'Link, text, email, phone, location…', qrGen), member('wifi', 'Wi-Fi network', wifiQr), member('vcard', 'Contact card (vCard)', vcardQr)]);
export const codeTools: ToolDef[] = [qrAll, qrScan, barcode];
