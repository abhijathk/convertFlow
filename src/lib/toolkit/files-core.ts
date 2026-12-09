// File signatures (magic numbers) and small byte helpers.
type Sig = { name: string; ext: string; mime: string; at?: number; bytes: (number | null)[] };
const S = (name: string, ext: string, mime: string, bytes: (number | null)[], at = 0): Sig => ({ name, ext, mime, bytes, at });
const asc = (s: string) => [...s].map(c => c.charCodeAt(0));

export const SIGNATURES: Sig[] = [
  S('PNG image', 'png', 'image/png', [0x89, ...asc('PNG'), 0x0d, 0x0a, 0x1a, 0x0a]), S('JPEG image', 'jpg', 'image/jpeg', [0xff, 0xd8, 0xff]), S('GIF image', 'gif', 'image/gif', asc('GIF8')),
  S('WebP image', 'webp', 'image/webp', [...asc('RIFF'), null, null, null, null, ...asc('WEBP')]), S('BMP image', 'bmp', 'image/bmp', asc('BM')), S('TIFF image', 'tiff', 'image/tiff', [0x49, 0x49, 0x2a, 0x00]), S('ICO icon', 'ico', 'image/x-icon', [0, 0, 1, 0]),
  S('PDF document', 'pdf', 'application/pdf', asc('%PDF-')), S('ZIP archive (also docx/xlsx/pptx/jar/apk)', 'zip', 'application/zip', [0x50, 0x4b, 0x03, 0x04]), S('GZIP', 'gz', 'application/gzip', [0x1f, 0x8b]),
  S('7-Zip', '7z', 'application/x-7z-compressed', [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]), S('RAR', 'rar', 'application/vnd.rar', asc('Rar!')), S('BZip2', 'bz2', 'application/x-bzip2', asc('BZh')), S('XZ', 'xz', 'application/x-xz', [0xfd, ...asc('7zXZ')]),
  S('TAR archive', 'tar', 'application/x-tar', asc('ustar'), 257),
  S('MP3 audio (ID3)', 'mp3', 'audio/mpeg', asc('ID3')), S('MP3 audio', 'mp3', 'audio/mpeg', [0xff, 0xfb]), S('WAV audio', 'wav', 'audio/wav', [...asc('RIFF'), null, null, null, null, ...asc('WAVE')]), S('OGG', 'ogg', 'audio/ogg', asc('OggS')), S('FLAC audio', 'flac', 'audio/flac', asc('fLaC')),
  S('MP4 / MOV video', 'mp4', 'video/mp4', asc('ftyp'), 4), S('WebM / Matroska', 'webm', 'video/webm', [0x1a, 0x45, 0xdf, 0xa3]), S('AVI video', 'avi', 'video/x-msvideo', [...asc('RIFF'), null, null, null, null, ...asc('AVI ')]),
  S('Windows executable (PE)', 'exe', 'application/vnd.microsoft.portable-executable', asc('MZ')), S('ELF executable', 'elf', 'application/x-elf', [0x7f, ...asc('ELF')]), S('Mach-O executable', 'macho', 'application/x-mach-binary', [0xcf, 0xfa, 0xed, 0xfe]), S('Java class', 'class', 'application/java-vm', [0xca, 0xfe, 0xba, 0xbe]), S('WebAssembly', 'wasm', 'application/wasm', [0, ...asc('asm')]),
  S('SQLite database', 'sqlite', 'application/vnd.sqlite3', asc('SQLite format 3\0')), S('Parquet', 'parquet', 'application/vnd.apache.parquet', asc('PAR1')),
  S('Microsoft Office (legacy OLE)', 'doc', 'application/msword', [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), S('RTF document', 'rtf', 'application/rtf', asc('{\\rtf')),
  S('WOFF font', 'woff', 'font/woff', asc('wOFF')), S('WOFF2 font', 'woff2', 'font/woff2', asc('wOF2')), S('TrueType font', 'ttf', 'font/ttf', [0, 1, 0, 0, 0]), S('OpenType font', 'otf', 'font/otf', asc('OTTO')),
  S('XML / SVG text', 'xml', 'application/xml', asc('<?xml')), S('HTML text', 'html', 'text/html', asc('<!DOCTYPE')), S('Shell script', 'sh', 'text/x-shellscript', asc('#!')), S('PGP / ASCII-armor', 'asc', 'application/pgp-keys', asc('-----BEGIN')),
];

export function detectType(b: Uint8Array): Sig | undefined {
  return SIGNATURES.find(s => { const at = s.at ?? 0; return b.length >= at + s.bytes.length && s.bytes.every((x, i) => x === null || b[at + i] === x); });
}

export function isProbablyText(b: Uint8Array): boolean {
  const n = Math.min(b.length, 8192); if (!n) return true;
  let bad = 0; for (let i = 0; i < n; i++) { const c = b[i]; if (c === 0) return false; if (c < 9 || (c > 13 && c < 32)) bad++; }
  return bad / n < 0.02;
}

export function shannon(b: Uint8Array): number {
  if (!b.length) return 0; const f = new Array(256).fill(0); for (const x of b) f[x]++;
  return -f.reduce((s: number, c: number) => (c ? s + (c / b.length) * Math.log2(c / b.length) : s), 0);
}

export function hexDump(b: Uint8Array, start = 0, len = 512, width = 16): string {
  const out: string[] = [];
  for (let o = start; o < Math.min(b.length, start + len); o += width) {
    const row = b.slice(o, Math.min(o + width, b.length, start + len));
    const hex = [...row].map(x => x.toString(16).padStart(2, '0')).join(' ').padEnd(width * 3 - 1);
    out.push(`${o.toString(16).padStart(8, '0')}  ${hex}  |${[...row].map(x => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('')}|`);
  }
  return out.join('\n');
}

export const human = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
export const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '(none)');
