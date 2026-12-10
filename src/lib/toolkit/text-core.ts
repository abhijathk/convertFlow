// Shared pure helpers for text tools (no DOM, unit-testable).

export const lines = (s: string): string[] => s.split(/\r?\n/);

export function splitWords(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_\-./\\]+/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'up', 'via']);

export const CASES: Record<string, (s: string) => string> = {
  lower: s => s.toLowerCase(),
  upper: s => s.toUpperCase(),
  title: s => s.toLowerCase().replace(/\p{L}[\p{L}\p{N}'’]*/gu, (w, i: number) =>
    i > 0 && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)),
  sentence: s => s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()),
  camel: s => splitWords(s).map((w, i) => i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join(''),
  pascal: s => splitWords(s).map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(''),
  snake: s => splitWords(s).map(w => w.toLowerCase()).join('_'),
  kebab: s => splitWords(s).map(w => w.toLowerCase()).join('-'),
  constant: s => splitWords(s).map(w => w.toUpperCase()).join('_'),
  dot: s => splitWords(s).map(w => w.toLowerCase()).join('.'),
  path: s => splitWords(s).map(w => w.toLowerCase()).join('/'),
  flat: s => splitWords(s).map(w => w.toLowerCase()).join(''),
  train: s => splitWords(s).map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('-'),
  cobol: s => splitWords(s).map(w => w.toUpperCase()).join('-'),
  capital: s => s.replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()),
  alternating: s => [...s].map((c, i) => (i % 2 ? c.toUpperCase() : c.toLowerCase())).join(''),
  inverse: s => [...s].map(c => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join(''),
};

/** Apply a word-based case to every non-empty line independently. */
export const perLine = (fn: (s: string) => string) => (s: string): string =>
  lines(s).map(l => (l.trim() ? fn(l) : l)).join('\n');

export function wordList(s: string): string[] {
  return s.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
}

export function countSentences(s: string): number {
  return (s.match(/[^.!?…]+[.!?…]+(?=\s|$)|[^.!?…]+$/g) ?? []).filter(x => /\p{L}|\p{N}/u.test(x)).length;
}

export const countParagraphs = (s: string): number => s.split(/\n\s*\n/).filter(p => p.trim()).length;

export function utf8Bytes(s: string): number {
  return new TextEncoder().encode(s).length;
}

export function topWords(s: string, n = 10, minLen = 3): [string, number][] {
  const stop = new Set('the and for are but not you all can had her was one our out has have this that with from they will would there their what about which when your said each she how him his its who did get may then them these some into than only other more very just also been were being over such'.split(' '));
  const m = new Map<string, number>();
  for (const w of wordList(s)) if (w.length >= minLen && !stop.has(w)) m.set(w, (m.get(w) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
}

export function slugify(s: string, sep = '-'): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, sep).replace(new RegExp(`^${sep}+|${sep}+$`, 'g'), '');
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Markdown → HTML (small, safe: source is escaped first) ───────────────
function inline(s: string): string {
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/!\[([^\]]*)\]\((https?:[^)\s]+)\)/g, '<img alt="$1" src="$2">')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+|mailto:[^)\s]+|#[^)\s]*|\/[^)\s]*)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_m, a, b) => `<strong>${a ?? b}</strong>`)
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)|(^|[^_\w])_([^_\n]+)_(?!\w)/g, (_m, p1, a, p2, b) => `${p1 ?? p2}<em>${a ?? b}</em>`)
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');
}

export function markdownToHtml(md: string): string {
  const src = escapeHtml(md.replace(/\r\n?/g, '\n')).replace(/&gt;/g, '>');
  const out: string[] = [];
  const ls = src.split('\n');
  let i = 0;
  while (i < ls.length) {
    const l = ls[i];
    if (!l.trim()) { i++; continue; }
    const fence = l.match(/^```(\w*)/);
    if (fence) {
      const buf: string[] = []; i++;
      while (i < ls.length && !/^```/.test(ls[i])) buf.push(ls[i++]);
      i++;
      out.push(`<pre><code${fence[1] ? ` class="language-${fence[1]}"` : ''}>${buf.join('\n')}</code></pre>`);
      continue;
    }
    const h = l.match(/^(#{1,6})\s+(.*?)\s*#*$/);
    if (h) { out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); i++; continue; }
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^>\s?/.test(l)) {
      const buf: string[] = [];
      while (i < ls.length && /^>\s?/.test(ls[i])) buf.push(ls[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`);
      continue;
    }
    if (/^\s*([-*+]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const buf: string[] = [];
      while (i < ls.length && /^\s*([-*+]|\d+\.)\s+/.test(ls[i])) buf.push(`<li>${inline(ls[i++].replace(/^\s*([-*+]|\d+\.)\s+/, ''))}</li>`);
      out.push(`<${ordered ? 'ol' : 'ul'}>${buf.join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    if (l.includes('|') && /^\s*\|?\s*:?-{2,}/.test(ls[i + 1] ?? '')) {
      const cells = (r: string) => r.replace(/^\s*\||\|\s*$/g, '').split('|').map(c => c.trim());
      const head = cells(l); i += 2;
      const rows: string[][] = [];
      while (i < ls.length && ls[i].includes('|') && ls[i].trim()) rows.push(cells(ls[i++]));
      out.push(`<table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    const buf: string[] = [];
    while (i < ls.length && ls[i].trim() && !/^(#{1,6}\s|```|>|\s*([-*+]|\d+\.)\s)/.test(ls[i])) buf.push(ls[i++]);
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}

// ── HTML → Markdown (DOM-free, regex based; good for typical content) ────
export function htmlToMarkdown(html: string): string {
  let s = html.replace(/\r\n?/g, '\n').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, '');
  s = s.replace(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_m, c: string) => `\n\n\`\`\`\n${decodeEntities(c.replace(/<[^>]+>/g, ''))}\n\`\`\`\n\n`);
  for (let n = 1; n <= 6; n++) s = s.replace(new RegExp(`<h${n}[^>]*>([\\s\\S]*?)</h${n}>`, 'gi'), (_m, c: string) => `\n\n${'#'.repeat(n)} ${c.trim()}\n\n`);
  s = s.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<(del|s|strike)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<img[^>]*alt=["']([^"']*)["'][^>]*src=["']([^"']+)["'][^>]*>|<img[^>]*src=["']([^"']+)["'][^>]*>/gi, (_m, alt, src, src2) => `![${alt ?? ''}](${src ?? src2})`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, c: string) => `\n- ${c.trim()}`)
    .replace(/<\/?(ul|ol)[^>]*>/gi, '\n')
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, c: string) => `\n\n> ${c.trim().replace(/\n+/g, '\n> ')}\n\n`)
    .replace(/<hr[^>]*>/gi, '\n\n---\n\n')
    .replace(/<br\s*\/?>/gi, '  \n')
    .replace(/<\/p>|<\/div>|<\/tr>/gi, '\n\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(s).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return named[e.toLowerCase()] ?? m;
  });
}

// ── Line diff (LCS) used by Text Diff / Markdown Diff ────────────────────
export function diffLines(a: string[], b: string[]): { t: ' ' | '+' | '-'; v: string }[] {
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { t: ' ' | '+' | '-'; v: string }[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ t: ' ', v: a[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: '-', v: a[i++] });
    else out.push({ t: '+', v: b[j++] });
  }
  while (i < n) out.push({ t: '-', v: a[i++] });
  while (j < m) out.push({ t: '+', v: b[j++] });
  return out;
}

// ── Unicode "fancy" alphabets ────────────────────────────────────────────
function mapRange(s: string, upper: number, lower: number, digit?: number, special: Record<string, number> = {}): string {
  return [...s].map(ch => {
    if (special[ch] !== undefined) return String.fromCodePoint(special[ch]);
    const c = ch.codePointAt(0)!;
    if (c >= 65 && c <= 90) return String.fromCodePoint(upper + c - 65);
    if (c >= 97 && c <= 122) return String.fromCodePoint(lower + c - 97);
    if (digit !== undefined && c >= 48 && c <= 57) return String.fromCodePoint(digit + c - 48);
    return ch;
  }).join('');
}

export const FANCY: Record<string, (s: string) => string> = {
  bold: s => mapRange(s, 0x1d400, 0x1d41a, 0x1d7ce),
  italic: s => mapRange(s, 0x1d434, 0x1d44e, undefined, { h: 0x210e }),
  boldItalic: s => mapRange(s, 0x1d468, 0x1d482),
  cursive: s => mapRange(s, 0x1d4d0, 0x1d4ea),
  fraktur: s => mapRange(s, 0x1d504, 0x1d51e, undefined, { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 }),
  doubleStruck: s => mapRange(s, 0x1d538, 0x1d552, 0x1d7d8, { C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124 }),
  monospace: s => mapRange(s, 0x1d670, 0x1d68a, 0x1d7f6),
  bubble: s => [...s].map(ch => {
    const c = ch.codePointAt(0)!;
    if (c >= 65 && c <= 90) return String.fromCodePoint(0x24b6 + c - 65);
    if (c >= 97 && c <= 122) return String.fromCodePoint(0x24d0 + c - 97);
    if (c >= 49 && c <= 57) return String.fromCodePoint(0x2460 + c - 49);
    if (c === 48) return '⓪';
    return ch;
  }).join(''),
  smallCaps: s => [...s.toLowerCase()].map(ch => 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ'['abcdefghijklmnopqrstuvwxyz'.indexOf(ch)] ?? ch).join(''),
  strike: s => [...s].map(c => (c === '\n' ? c : c + '̶')).join(''),
  underline: s => [...s].map(c => (c === '\n' ? c : c + '̲')).join(''),
  upsideDown: s => {
    const from = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?\'"()[]{}<>_&;'];
    const to = [...'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ꓭƆꓷƎℲ⅁HIſꓘ˥WNOԀῸꓤS⊥∩ΛMX⅄Z0ƖᄅƐㄣϛ9ㄥ86˙\'¡¿,„)(][}{><‾⅋؛'];
    return [...s].reverse().map(ch => { const i = from.indexOf(ch); return i >= 0 ? to[i] : ch; }).join('');
  },
};

/** Reverse of FANCY: map any styled letters back to ASCII and drop combining marks. */
export function fancyToPlain(s: string): string {
  const out: string[] = [];
  const ranges: [number, number, number][] = [
    [0x1d400, 52, 0], [0x1d434, 52, 0], [0x1d468, 52, 0], [0x1d49c, 52, 0], [0x1d4d0, 52, 0],
    [0x1d504, 52, 0], [0x1d538, 52, 0], [0x1d5a0, 52, 0], [0x1d5d4, 52, 0], [0x1d608, 52, 0], [0x1d63c, 52, 0], [0x1d670, 52, 0],
  ];
  const special: Record<number, string> = { 0x210e: 'h', 0x212d: 'C', 0x210c: 'H', 0x2111: 'I', 0x211c: 'R', 0x2128: 'Z', 0x2102: 'C', 0x210d: 'H', 0x2115: 'N', 0x2119: 'P', 0x211a: 'Q', 0x211d: 'R', 0x2124: 'Z' };
  for (const ch of s.normalize('NFKD')) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x300 && c <= 0x36f) continue;
    if (special[c]) { out.push(special[c]); continue; }
    if (c >= 0x24b6 && c <= 0x24cf) { out.push(String.fromCharCode(65 + c - 0x24b6)); continue; }
    if (c >= 0x24d0 && c <= 0x24e9) { out.push(String.fromCharCode(97 + c - 0x24d0)); continue; }
    if (c >= 0x1d7ce && c <= 0x1d7ff) { out.push(String((c - 0x1d7ce) % 10)); continue; }
    const r = ranges.find(([st, len]) => c >= st && c < st + len);
    if (r) { const k = c - r[0]; out.push(String.fromCharCode((k < 26 ? 65 : 97 - 26) + k)); continue; }
    out.push(ch);
  }
  return out.join('');
}

// ── Seeded PRNG (mulberry32) for shuffle/lorem ───────────────────────────
export function rng(seed = Date.now()): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
