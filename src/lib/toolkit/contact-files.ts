import type { Table } from './table-workflows';
const escape = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\r\n?|\n/g, '\\n')
    .replace(/[,;]/g, '\\$&');
const bytes = new TextEncoder();
function fold(line: string) {
  let out = '',
    length = 0;
  for (const c of line) {
    const n = bytes.encode(c).length;
    if (length + n > 75) {
      out += '\r\n ';
      length = 1;
    }
    out += c;
    length += n;
  }
  return out;
}
function stamp(s: string) {
  const match = /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(s);
  if (!match || !Number.isFinite(Date.parse(s)) || new Date(match[1]).toISOString().slice(0, 10) !== match[1])
    throw Error('Use valid dates with a time zone, e.g. 2026-12-16T09:00:00+11:00');
  return new Date(s).toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
}
export const mapping = { contacts: ['Name', 'Email', 'Phone'], calendar: ['Title', 'Start', 'End', 'Location'] };
export async function cards([h, ...rows]: Table, kind: keyof typeof mapping, fields: Record<string, string>) {
  const lines: string[] = [],
    seen = new Set<string>();
  const event = kind === 'calendar';
  if (event) lines.push('BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ConvertFlow//Calendar//EN');
  const now = stamp(new Date().toISOString().slice(0, 19) + 'Z');
  for (const [n, row] of rows.entries()) {
    const [name, x, y, place] = mapping[kind].map((k) => row[h.indexOf(fields[k])]?.trim() ?? '');
    if (!name || (!event && !x && !y)) throw Error('Check required fields on row ' + (n + 2));
    const a = event ? stamp(x) : x,
      b = event ? stamp(y) : y;
    if (event && a >= b) throw Error('End must follow start on row ' + (n + 2));
    const key = JSON.stringify([name, a, b, place]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (event) {
      const hash = await crypto.subtle.digest('SHA-256', bytes.encode(key));
      const uid = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + uid + '@convertflow',
        'DTSTAMP:' + now,
        'SUMMARY:' + escape(name),
        'DTSTART:' + a,
        'DTEND:' + b,
        'LOCATION:' + escape(place),
        'END:VEVENT',
      );
    } else {
      lines.push('BEGIN:VCARD', 'VERSION:3.0', 'FN:' + escape(name), 'N:' + escape(name) + ';;;;');
      if (a) lines.push('EMAIL:' + escape(a));
      if (b) lines.push('TEL:' + escape(b));
      lines.push('END:VCARD');
    }
  }
  if (event) lines.push('END:VCALENDAR');
  return { text: lines.map(fold).join('\r\n') + '\r\n', skipped: rows.length - seen.size };
}
