// Text tools: word analysis, text effects and symbols, citations, a 3-way merge and a regex builder.
import { ToolError } from './define';

// ── Word analysis ──
export const STOPWORDS = new Set('a about above after again against all am an and any are aren\'t as at be because been before being below between both but by can can\'t cannot could couldn\'t did didn\'t do does doesn\'t doing don\'t down during each few for from further had hadn\'t has hasn\'t have haven\'t having he he\'d he\'ll he\'s her here here\'s hers herself him himself his how how\'s i i\'d i\'ll i\'m i\'ve if in into is isn\'t it it\'s its itself let\'s me more most mustn\'t my myself no nor not of off on once only or other ought our ours ourselves out over own same shan\'t she she\'d she\'ll she\'s should shouldn\'t so some such than that that\'s the their theirs them themselves then there there\'s these they they\'d they\'ll they\'re they\'ve this those through to too under until up very was wasn\'t we we\'d we\'ll we\'re we\'ve were weren\'t what what\'s when when\'s where where\'s which while who who\'s whom why why\'s with won\'t would wouldn\'t you you\'d you\'ll you\'re you\'ve your yours yourself yourselves'.split(' '));
export const words = (s: string): string[] => (s.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*/gu) ?? []);
export interface Freq {
  term: string;
  count: number;
  percent: number;
}
export function wordFrequency(text: string, o: { minLength: number; stop: boolean; top: number }): { rows: Freq[]; total: number; unique: number } {
  const ws = words(text);
  const kept = ws.filter((w) => w.length >= o.minLength && !(o.stop && STOPWORDS.has(w)));
  const m = new Map<string, number>();
  for (const w of kept) m.set(w, (m.get(w) ?? 0) + 1);
  const rows = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, Math.max(1, o.top)).map(([term, count]) => ({ term, count, percent: kept.length ? (count / kept.length) * 100 : 0 }));
  return { rows, total: ws.length, unique: new Set(ws).size };
}
export function ngrams(text: string, n: number, top: number, stop: boolean): Freq[] {
  const ws = words(text), m = new Map<string, number>();
  for (let i = 0; i + n <= ws.length; i++) {
    const g = ws.slice(i, i + n);
    if (stop && (STOPWORDS.has(g[0]) || STOPWORDS.has(g[n - 1]))) continue;
    m.set(g.join(' '), (m.get(g.join(' ')) ?? 0) + 1);
  }
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, Math.max(1, top)).map(([term, count]) => ({ term, count, percent: total ? (count / total) * 100 : 0 }));
}
/** SEO keyword density: how much of the page each phrase makes up (occurrences × words in the phrase ÷ total words). */
export function keywordDensity(text: string, n: number, top: number, stop: boolean): { rows: Freq[]; total: number } {
  const ws = words(text), total = ws.length;
  const rows = ngrams(text, n, 1e9, stop).filter((r) => r.count >= 2 || n === 1).slice(0, top).map((r) => ({ ...r, percent: total ? ((r.count * n) / total) * 100 : 0 }));
  return { rows, total };
}
const letters = (s: string) => [...s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')].filter((c) => /[\p{L}\p{N}]/u.test(c));
export const anagramKey = (s: string) => letters(s).sort().join('');
export function areAnagrams(a: string, b: string): boolean {
  const ka = anagramKey(a);
  return ka.length > 0 && ka === anagramKey(b) && letters(a).join('') !== letters(b).join('');
}
export function anagramGroups(list: string): string[][] {
  const m = new Map<string, Set<string>>();
  for (const w of list.split(/[\s,;]+/).filter(Boolean)) {
    const k = anagramKey(w);
    if (k.length < 2) continue;
    (m.get(k) ?? m.set(k, new Set()).get(k)!).add(w);
  }
  return [...m.values()].filter((g) => g.size > 1).map((g) => [...g]);
}
export function isPalindrome(s: string): boolean {
  const l = letters(s);
  return l.length > 0 && l.join('') === [...l].reverse().join('');
}
/** The longest palindromic stretch of letters, found by expanding around every centre. */
export function longestPalindrome(s: string): string {
  const chars = [...s], idx: number[] = [], norm: string[] = [];
  chars.forEach((c, i) => { const l = letters(c); if (l.length) (norm.push(l[0]), idx.push(i)); });
  let best: [number, number] = [0, 0];
  for (let c = 0; c < norm.length; c++)
    for (const [l0, r0] of [[c, c], [c, c + 1]] as const) {
      let l = l0, r = r0;
      while (l >= 0 && r < norm.length && norm[l] === norm[r]) (l--), r++;
      if (r - l - 1 > best[1] - best[0]) best = [l + 1, r];
    }
  return best[1] - best[0] < 2 ? '' : chars.slice(idx[best[0]], idx[best[1] - 1] + 1).join('');
}
const SYL_EXCEPT: Record<string, number> = { the: 1, people: 2, business: 2, every: 2, different: 3, interesting: 3, family: 3, beautiful: 3, area: 3, idea: 3, quiet: 2, science: 2, poem: 2, being: 2, doing: 2, going: 2, wednesday: 2, chocolate: 3, comfortable: 3, favorite: 3, camera: 3, fire: 1, hour: 1, our: 1, queue: 1, once: 1, one: 1, eye: 1, awesome: 2, lion: 2, giant: 2, diet: 2, riot: 2, poet: 2, create: 2, ocean: 2, real: 1, really: 2, area_: 3 };
/** An estimate of English syllables: counts vowel groups, then adjusts for silent endings and common irregular words. */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w in SYL_EXCEPT) return SYL_EXCEPT[w];
  if (w.length <= 3) return 1;
  // -tion, -sion, -cian, -cious and similar endings are one syllable, not two
  let s = w.replace(/(?:[tsc]i|gi)(on|ous|an)/g, 'x$1').replace(/(?:[^laeiouy]es|[^tdaeiouy]ed|[^laeiouy]e)$/, (m) => m.slice(0, 1)).replace(/^y/, '');
  let n = (s.match(/[aeiouy]+/g) ?? []).length;
  n += (s.match(/[^aeiou]ia|io(?!u)|iu|ua(?!y)|uo|eo(?!u)|ii/g) ?? []).length;
  if (/[^aeiouy]le$/.test(w) && w.length > 3 && !/[^aeiouy]e$/.test(s)) n += 1;
  return Math.max(1, n);
}
export const syllableLine = (line: string) => words(line).reduce((a, w) => a + syllables(w), 0);

// ── Text effects ──
const mapChars = (s: string, m: Record<string, string>) => [...s].map((c) => m[c] ?? c).join('');
const zip = (a: string, b: string) => Object.fromEntries([...a].map((c, i) => [c, [...b][i]]));
const UP = zip('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?\'"()[]{}<>_&;', 'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ᗺƆᗡƎℲ⅁HIſ⋊⅂WNOԀỌᴚS⊥∩ΛMX⅄Z0Ɩᄅƙㄣϛ9ㄥ86˙\'¡¿,„)(][}{><‾⅋؛');
export const upsideDown = (s: string) => [...mapChars(s, UP)].reverse().join('');
const MIRROR = { ...zip('bdpqBDPQ()[]{}<>/\\', 'dbqpdbqp)(][}{></'), ...zip('?!', '⸮¡'), '`': '´', ',': '՝' } as Record<string, string>;
export const mirror = (s: string) => [...mapChars(s, MIRROR)].reverse().join('');
const ABOVE = ['̀', '́', '̂', '̃', '̄', '̅', '̆', '̇', '̈', '̊', '̋', '̌', '̍', '̎', '̏', '̐', '̑', '̒', '̓', '̔', '̽', '̾', '̿', '͆', '͊', '͋', '͌', '͐', '͑', '͒', '͗', '͘', '͛', 'ͣ', 'ͤ', 'ͥ', 'ͦ'];
const MIDDLE = ['̴', '̵', '̶', '̷', '̸', '̕', '̛', '̀', '́', '͘', '̡', '̢', '̧', '̨', '̴', '̵'];
const BELOW = ['̖', '̗', '̘', '̙', '̜', '̝', '̞', '̟', '̠', '̤', '̥', '̦', '̩', '̪', '̫', '̬', '̭', '̮', '̯', '̰', '̱', '̲', '̳', '̹', '̺', '̻', '̼', 'ͅ', '͇', '͈', '͉', '͍', '͎', '͓', '͔', '͕', '͖', '͙', '͚', '̣'];
/** Zalgo: marks above, through and below each letter; `rng` is injectable so tests are repeatable. */
export function zalgo(s: string, level: number, rng: () => number = Math.random): string {
  const k = Math.max(1, Math.min(10, Math.round(level)));
  const pick = (a: string[], n: number) => Array.from({ length: n }, () => a[Math.floor(rng() * a.length)]).join('');
  return [...s].map((c) => (/\s/.test(c) ? c : c + pick(ABOVE, k) + pick(MIDDLE, Math.ceil(k / 3)) + pick(BELOW, k))).join('');
}
export const DECORATIONS: Record<string, string> = { strikethrough: '̶', underline: '̲', 'double underline': '̳', overline: '̅', slash: '̸', 'wavy underline': '̰', dotted: '̤' };
export const decorate = (s: string, kind: string) => [...s].map((c) => (/\s/.test(c) ? c : c + (DECORATIONS[kind] ?? ''))).join('');
const SUP = { ...zip('0123456789+-=()ni', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ'), ...zip('abcdefghijklmnoprstuvwxyz', 'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ') };
const SUB = { ...zip('0123456789+-=()', '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎'), ...zip('aehijklmnoprstuvx', 'ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ') };
export const superscript = (s: string) => mapChars(s.toLowerCase(), SUP);
export const subscript = (s: string) => mapChars(s.toLowerCase(), SUB);
const SMALL = zip('abcdefghijklmnopqrstuvwxyz', 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ');
export const smallCaps = (s: string) => mapChars(s.toLowerCase(), SMALL);
export const SYMBOLS: Record<string, string> = {
  Arrows: '← ↑ → ↓ ↔ ↕ ↖ ↗ ↘ ↙ ⇐ ⇑ ⇒ ⇓ ⇔ ↩ ↪ ↺ ↻ ➔ ➜ ➤ ➡ ⬅ ⬆ ⬇',
  'Math & logic': '± × ÷ ≠ ≈ ≡ ≤ ≥ ∞ √ ∑ ∏ ∫ ∂ ∆ ∇ ∈ ∉ ∩ ∪ ⊂ ⊃ ∀ ∃ ¬ ∧ ∨ ⊕ ⊗ ‰ ° µ π',
  Currency: '$ € £ ¥ ¢ ₹ ₽ ₩ ₪ ₫ ₺ ₴ ₦ ₱ ฿ ₿ ₡ ₲ ₵',
  'Greek letters': 'α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ τ υ φ χ ψ ω Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω',
  'Checks & crosses': '✓ ✔ ✗ ✘ ☐ ☑ ☒ ✕ ✖ ❌ ✅ ⊗',
  'Stars & shapes': '★ ☆ ✦ ✧ ✩ ✪ ✫ ✬ ✭ ✮ ● ○ ◆ ◇ ■ □ ▲ △ ▼ ▽ ◀ ▶ ♦ ♢',
  'Hearts & suits': '♥ ♡ ❤ ♠ ♤ ♣ ♧ ♦ ♢ ❦ ❧',
  Fractions: '½ ⅓ ⅔ ¼ ¾ ⅕ ⅖ ⅗ ⅘ ⅙ ⅚ ⅛ ⅜ ⅝ ⅞',
  'Typography & marks': '© ® ™ § ¶ † ‡ • ‣ … ‰ ′ ″ « » ‹ › “ ” ‘ ’ – — ‐ № ℃ ℉ ª º',
  'Music & weather': '♩ ♪ ♫ ♬ ♭ ♮ ♯ ☀ ☁ ☂ ☃ ☄ ☾ ☽ ⚡ ❄',
  'Box drawing': '─ │ ┌ ┐ └ ┘ ├ ┤ ┬ ┴ ┼ ═ ║ ╔ ╗ ╚ ╝ ╠ ╣ ╦ ╩ ╬ ░ ▒ ▓ █',
  Superscripts: '⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ₀ ₁ ₂ ₃ ₄ ₅ ₆ ₇ ₈ ₉',
};
export const KAOMOJI: Record<string, string[]> = {
  Happy: ['(＾▽＾)', '(◕‿◕)', '(｡◕‿◕｡)', '٩(◕‿◕)۶', '(*^‿^*)', '(＾ᵕ＾)', '＼(^o^)／'],
  Sad: ['(╥﹏╥)', '(;_;)', '(T_T)', '(ಥ﹏ಥ)', '(︶︹︺)', '(╯︵╰,)'],
  Angry: ['(╬ Ò﹏Ó)', '(ಠ益ಠ)', '(¬_¬)', '(ノಠ益ಠ)ノ', '(`Д´)'],
  Love: ['(♡´▽`♡)', '(◍•ᴗ•◍)❤', '(｡♥‿♥｡)', '(´,,•ω•,,)♡', '(づ｡◕‿‿◕｡)づ'],
  Shrug: ['¯\\_(ツ)_/¯', '┐(´д｀)┌', '¯\\(°_o)/¯', '╮(╯▽╰)╭'],
  'Table flip': ['(╯°□°)╯︵ ┻━┻', '┬─┬ノ( º _ ºノ)', '(ノಠ益ಠ)ノ彡┻━┻', '┻━┻ ︵ヽ(`Д´)ﾉ︵ ┻━┻'],
  Animals: ['ʕ•ᴥ•ʔ', '(=^･ω･^=)', '(◕ᴥ◕ʋ)', '๛ก(ー̀ωー́ )', '(´• ω •`)', '≧◔◡◔≦'],
  Greetings: ['(｡･ω･)ﾉﾞ', '( ´ ▽ ` )ﾉ', '(^_^)/', 'ヾ(＾∇＾)', '(＾-＾)ノ'],
};

// ── Citations ──
export interface Author {
  last: string;
  first: string;
  org?: boolean;
}
export interface Source {
  type: 'book' | 'article' | 'web';
  authors: Author[];
  title: string;
  container: string;
  year: string;
  month: string;
  day: string;
  publisher: string;
  city: string;
  edition: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  url: string;
  accessed: string;
}
export function parseAuthors(s: string): Author[] {
  return s.split(/;|\n/).map((a) => a.trim()).filter(Boolean).map((a) => {
    const i = a.indexOf(',');
    if (i < 0) return { last: a, first: '', org: true };
    return { last: a.slice(0, i).trim(), first: a.slice(i + 1).trim() };
  });
}
const initials = (first: string, dots = true) => first.split(/[\s-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + (dots ? '.' : '')).join(dots ? ' ' : ' ');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (m: string, short = false) => {
  const n = /^\d+$/.test(m) ? MONTHS[Number(m) - 1] : MONTHS.find((x) => x.toLowerCase().startsWith(m.trim().toLowerCase().slice(0, 3)));
  return n ? (short ? (n.length > 4 ? n.slice(0, 3) + (n === 'September' ? 't' : '') + '.' : n) : n) : '';
};
const dash = (p: string) => p.replace(/\s*[-–—]\s*/g, '–');
const ensureDot = (s: string) => (/[.!?]["”’']?$/.test(s) ? s : s + '.');
/** Sentence case for article and book titles: capital after a colon, acronyms and mixed-case words kept. */
export function sentenceCase(t: string): string {
  let after = true;
  return t.trim().split(/(\s+)/).map((w) => {
    if (/^\s+$/.test(w)) return w;
    const keep = /[A-Z].*[A-Z]/.test(w) || /^[A-Z]{2,}/.test(w);
    const out = keep ? w : after ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase();
    after = /:$/.test(w);
    return out;
  }).join('');
}
const SMALLW = new Set('a an and as at but by for from in into nor of on onto or over per the to up via with yet vs'.split(' '));
export function titleCase(t: string): string {
  const ws = t.trim().split(/(\s+)/);
  let i = 0;
  return ws.map((w, k) => {
    if (/^\s+$/.test(w)) return w;
    const first = i++ === 0, last = k === ws.length - 1, afterColon = k > 1 && /:$/.test(ws[k - 2] ?? '');
    const lower = w.toLowerCase();
    if (/[A-Z].*[A-Z]/.test(w)) return w;
    return SMALLW.has(lower) && !first && !last && !afterColon ? lower : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }).join('');
}
const joinAnd = (xs: string[], and = '&', comma = ', ') => (xs.length <= 1 ? xs.join('') : xs.length === 2 ? `${xs[0]} ${and} ${xs[1]}` : `${xs.slice(0, -1).join(comma)}${comma.trim() === ',' ? ',' : ''} ${and} ${xs[xs.length - 1]}`);
const authorsApa = (a: Author[]) => {
  const f = a.map((x) => (x.org ? x.last : `${x.last}, ${initials(x.first)}`));
  if (f.length > 20) return `${f.slice(0, 19).join(', ')}, . . . ${f[f.length - 1]}`;
  return f.length === 1 ? f[0] : f.length === 2 ? `${f[0]}, & ${f[1]}` : `${f.slice(0, -1).join(', ')}, & ${f[f.length - 1]}`;
};
const authorsMla = (a: Author[]) => {
  const inv = (x: Author) => (x.org ? x.last : `${x.last}, ${x.first}`), nat = (x: Author) => (x.org ? x.last : `${x.first} ${x.last}`);
  return a.length === 1 ? inv(a[0]) : a.length === 2 ? `${inv(a[0])}, and ${nat(a[1])}` : `${inv(a[0])}, et al`;
};
const authorsChicago = (a: Author[]) => {
  const inv = (x: Author) => (x.org ? x.last : `${x.last}, ${x.first}`), nat = (x: Author) => (x.org ? x.last : `${x.first} ${x.last}`);
  const list = a.length > 10 ? [...a.slice(0, 7), null] : a;
  const parts = list.map((x, i) => (x === null ? 'et al.' : i === 0 ? inv(x) : nat(x)));
  if (a.length > 10) return parts.slice(0, -1).join(', ') + ', et al';
  return a.length === 1 ? parts[0] : a.length === 2 ? `${parts[0]}, and ${parts[1]}` : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
};
const authorsHarvard = (a: Author[]) => {
  const f = a.map((x) => (x.org ? x.last : `${x.last}, ${initials(x.first)}`.replace(/\. /g, '.')));
  return a.length > 3 ? `${f[0]} et al.` : joinAnd(f, 'and');
};
const authorsIeee = (a: Author[]) => {
  const f = a.map((x) => (x.org ? x.last : `${initials(x.first)} ${x.last}`));
  return a.length > 6 ? `${f[0]} et al.` : f.length <= 2 ? f.join(' and ') : `${f.slice(0, -1).join(', ')}, and ${f[f.length - 1]}`;
};
export interface Citations {
  apa: string;
  mla: string;
  chicago: string;
  harvard: string;
  ieee: string;
  bibtex: string;
}
const link = (s: Source) => (s.doi.trim() ? `https://doi.org/${s.doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//, '')}` : s.url.trim());
/** Italics are written as *asterisks* (Markdown); the tool also renders them as HTML. */
export function cite(s: Source, autoCase = true): Citations {
  if (!s.title.trim()) throw new ToolError('Enter the title.');
  if (!s.authors.length && s.type !== 'web') throw new ToolError('Enter at least one author, written "Last, First" and separated by semicolons (organisations can be written as one name with no comma).');
  const yr = s.year.trim() || 'n.d.', i = (t: string) => `*${t}*`;
  const sc = (t: string) => (autoCase ? sentenceCase(t) : t.trim()), tc = (t: string) => (autoCase ? titleCase(t) : t.trim());
  const A = s.authors, pages = dash(s.pages.trim()), url = link(s);
  const apaDate = s.type === 'web' && s.month ? `${yr}, ${monthName(s.month)}${s.day ? ' ' + s.day : ''}` : yr;
  const edition = s.edition.trim() ? ` (${s.edition.trim()} ed.)` : '';
  let apa: string, mla: string, chicago: string, harvard: string, ieee: string;
  const noAuth = !A.length;
  if (s.type === 'book') {
    apa = `${authorsApa(A)} (${yr}). ${i(sc(s.title))}${edition}. ${s.publisher.trim() ? ensureDot(s.publisher.trim()) : ''}${url ? ' ' + url : ''}`.replace(/\s+/g, ' ').trim();
    mla = `${ensureDot(authorsMla(A))} ${i(tc(s.title))}.${s.edition.trim() ? ` ${s.edition.trim()} ed.,` : ''} ${s.publisher.trim() ? s.publisher.trim() + ', ' : ''}${yr}.${url ? ' ' + url + '.' : ''}`.replace(/\s+/g, ' ').replace(/\.\./g, '.').trim();
    chicago = `${ensureDot(authorsChicago(A))} ${yr}. ${i(tc(s.title))}.${s.edition.trim() ? ` ${s.edition.trim()} ed.` : ''} ${s.city.trim() ? s.city.trim() + ': ' : ''}${s.publisher.trim() ? ensureDot(s.publisher.trim()) : ''}${url ? ' ' + url + '.' : ''}`.replace(/\s+/g, ' ').trim();
    harvard = `${authorsHarvard(A)} (${yr}) ${i(tc(s.title))}.${s.edition.trim() ? ` ${s.edition.trim()} edn.` : ''} ${s.city.trim() ? s.city.trim() + ': ' : ''}${s.publisher.trim() ? ensureDot(s.publisher.trim()) : ''}`.replace(/\s+/g, ' ').trim();
    ieee = `${authorsIeee(A)}, ${i(tc(s.title))}${s.edition.trim() ? `, ${s.edition.trim()} ed` : ''}. ${s.city.trim() ? s.city.trim() + ': ' : ''}${s.publisher.trim() ? s.publisher.trim() + ', ' : ''}${yr}.`.replace(/\s+/g, ' ').trim();
  } else if (s.type === 'article') {
    const vi = s.volume.trim() ? `${i(s.volume.trim())}${s.issue.trim() ? `(${s.issue.trim()})` : ''}` : '';
    apa = `${authorsApa(A)} (${yr}). ${ensureDot(sc(s.title))} ${i(tc(s.container))}${vi ? ', ' + vi : ''}${pages ? ', ' + pages : ''}.${url ? ' ' + url : ''}`.replace(/\s+/g, ' ').trim();
    mla = `${ensureDot(authorsMla(A))} "${ensureDot(tc(s.title))}" ${i(tc(s.container))}${s.volume.trim() ? `, vol. ${s.volume.trim()}` : ''}${s.issue.trim() ? `, no. ${s.issue.trim()}` : ''}, ${yr}${pages ? `, pp. ${pages}` : ''}${url ? ', ' + url : ''}.`.replace(/\s+/g, ' ').trim();
    chicago = `${ensureDot(authorsChicago(A))} ${yr}. "${ensureDot(tc(s.title))}" ${i(tc(s.container))}${s.volume.trim() ? ' ' + s.volume.trim() : ''}${s.issue.trim() ? ` (${s.issue.trim()})` : ''}${pages ? ': ' + pages : ''}.${url ? ' ' + url + '.' : ''}`.replace(/\s+/g, ' ').trim();
    harvard = `${authorsHarvard(A)} (${yr}) '${sc(s.title)}', ${i(tc(s.container))}${s.volume.trim() ? ', ' + s.volume.trim() : ''}${s.issue.trim() ? `(${s.issue.trim()})` : ''}${pages ? ', pp. ' + pages : ''}${s.doi.trim() ? `. doi: ${s.doi.trim()}` : ''}.`.replace(/\s+/g, ' ').replace(/\.\.$/, '.').trim();
    ieee = `${authorsIeee(A)}, "${sc(s.title)}," ${i(tc(s.container))}${s.volume.trim() ? `, vol. ${s.volume.trim()}` : ''}${s.issue.trim() ? `, no. ${s.issue.trim()}` : ''}${pages ? `, pp. ${pages}` : ''}, ${s.month ? monthName(s.month, true) + ' ' : ''}${yr}${s.doi.trim() ? `, doi: ${s.doi.trim()}` : ''}.`.replace(/\s+/g, ' ').trim();
  } else {
    const site = s.container.trim() || s.publisher.trim();
    const acc = s.accessed.trim();
    apa = `${noAuth ? i(sc(s.title)) + '.' : `${authorsApa(A)} (${apaDate}). ${i(sc(s.title))}.`}${noAuth ? ` (${apaDate}).` : ''}${site ? ' ' + ensureDot(site) : ''} ${s.url.trim()}`.replace(/\s+/g, ' ').trim();
    mla = `${noAuth ? '' : ensureDot(authorsMla(A)) + ' '}"${ensureDot(tc(s.title))}" ${site ? i(site) + ', ' : ''}${s.day ? s.day + ' ' : ''}${s.month ? monthName(s.month, true) + ' ' : ''}${yr}, ${s.url.trim()}.${acc ? ` Accessed ${acc}.` : ''}`.replace(/\s+/g, ' ').replace(/, ,/g, ',').trim();
    chicago = `${noAuth ? '' : ensureDot(authorsChicago(A)) + ' '}${yr}. "${ensureDot(tc(s.title))}" ${site ? ensureDot(site) + ' ' : ''}${s.month ? monthName(s.month) + ' ' : ''}${s.day ? s.day + ', ' : s.month ? '' : ''}${yr}. ${s.url.trim()}.`.replace(/\s+/g, ' ').replace(/(\d{4}), (\d{4})/, '$1').trim();
    harvard = `${noAuth ? tc(site || s.title) : authorsHarvard(A)} (${yr}) ${i(tc(s.title))}. Available at: ${s.url.trim()}${acc ? ` (Accessed: ${acc})` : ''}.`.replace(/\s+/g, ' ').trim();
    ieee = `${noAuth ? '' : authorsIeee(A) + ', '}"${sc(s.title)}," ${site ? ensureDot(site) + ' ' : ''}${s.url.trim()}${acc ? ` (accessed ${acc})` : ''}.`.replace(/\s+/g, ' ').trim();
  }
  const key = ((A[0]?.last ?? 'anon').replace(/[^A-Za-z]/g, '') + (s.year.trim() || 'nd') + (s.title.trim().split(/\s+/).find((w) => w.length > 3 && !STOPWORDS.has(w.toLowerCase()))?.replace(/[^A-Za-z]/g, '') ?? '')).toLowerCase();
  const bt = (v: string) => v.replace(/([&%$#_{}])/g, '\\$1');
  const fields: [string, string][] = [['author', A.map((x) => (x.org ? `{${x.last}}` : `${x.last}, ${x.first}`)).join(' and ')], ['title', `{${s.title.trim()}}`], [s.type === 'article' ? 'journal' : s.type === 'web' ? 'howpublished' : 'publisher', s.type === 'book' ? s.publisher.trim() : s.type === 'web' ? s.url.trim() ? `\\url{${s.url.trim()}}` : '' : s.container.trim()], ['year', s.year.trim()], ['volume', s.volume.trim()], ['number', s.issue.trim()], ['pages', s.pages.trim().replace(/\s*[-–—]\s*/g, '--')], ['edition', s.edition.trim()], ['address', s.city.trim()], ['doi', s.doi.trim()], ['url', s.type === 'web' ? '' : s.url.trim()]];
  const bibtex = `@${s.type === 'book' ? 'book' : s.type === 'article' ? 'article' : 'misc'}{${key},\n${fields.filter(([, v]) => v).map(([k, v]) => `  ${k} = {${k === 'author' || k === 'title' || v.startsWith('\\url') ? v.replace(/^\{(.*)\}$/s, '$1') : bt(v)}},`).join('\n')}\n}`;
  return { apa, mla, chicago, harvard, ieee, bibtex };
}
export const italicsToHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*([^*]+)\*/g, '<i>$1</i>');

// ── 3-way merge ──
/** Indexes of the longest common subsequence of two line lists. */
function lcsPairs(a: string[], b: string[]): [number, number][] {
  const n = a.length, m = b.length, t = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m;) a[i] === b[j] ? (out.push([i, j]), i++, j++) : t[i + 1][j] >= t[i][j + 1] ? i++ : j++;
  return out;
}
export interface Merge {
  text: string;
  conflicts: number;
}
/** diff3: lines changed by only one side are taken; the same change on both sides is taken once; clashes get conflict markers. */
export function merge3(base: string, ours: string, theirs: string, labels = { ours: 'ours', theirs: 'theirs' }): Merge {
  const O = base.split('\n'), A = ours.split('\n'), B = theirs.split('\n');
  const ma = new Map(lcsPairs(O, A)), mb = new Map(lcsPairs(O, B));
  const out: string[] = [];
  let conflicts = 0, i = 0, ia = 0, ib = 0;
  while (i < O.length || ia < A.length || ib < B.length) {
    if (i < O.length && ma.get(i) === ia && mb.get(i) === ib) {
      out.push(O[i]);
      i++; ia++; ib++;
      continue;
    }
    // find the next base line that both sides still contain: the end of this unstable region
    let j = i;
    while (j < O.length && !(ma.has(j) && mb.has(j) && ma.get(j)! >= ia && mb.get(j)! >= ib)) j++;
    const ea = j < O.length ? ma.get(j)! : A.length, eb = j < O.length ? mb.get(j)! : B.length;
    const ob = O.slice(i, j), oa = A.slice(ia, ea), tb = B.slice(ib, eb);
    const same = (x: string[], y: string[]) => x.length === y.length && x.every((v, k) => v === y[k]);
    if (same(oa, tb)) out.push(...oa);
    else if (same(oa, ob)) out.push(...tb);
    else if (same(tb, ob)) out.push(...oa);
    else {
      conflicts++;
      out.push(`<<<<<<< ${labels.ours}`, ...oa, '=======', ...tb, `>>>>>>> ${labels.theirs}`);
    }
    i = j; ia = ea; ib = eb;
    if (j < O.length) (out.push(O[j]), i++, ia++, ib++);
  }
  return { text: out.join('\n'), conflicts };
}

// ── Regex builder ──
export interface Built {
  pattern: string;
  matches: boolean[];
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
type Tok = { kind: 'd' | 'l' | 'u' | 'w' | 's' | 'p'; text: string };
const kindOf = (c: string): Tok['kind'] => (/\d/.test(c) ? 'd' : /\p{Lu}/u.test(c) ? 'u' : /\p{L}/u.test(c) ? 'l' : /\s/.test(c) ? 's' : 'p');
const tokenise = (s: string): Tok[] => {
  const out: Tok[] = [];
  for (const c of s) {
    const k = kindOf(c), last = out[out.length - 1];
    if (last && last.kind === k && k !== 'p') last.text += c;
    else out.push({ kind: k, text: c });
  }
  return out;
};
const CLASS: Record<string, string> = { d: '\\d', l: '[a-z]', u: '[A-Z]', w: '[A-Za-z]', s: '\\s' };
/**
 * Infer one pattern from example strings: tokens that are the same in every example stay literal, others become a
 * character class with the observed length range. Examples with a different shape are rejected, never guessed at.
 */
export function buildRegex(examples: string[], anchored: boolean, notExamples: string[] = []): Built {
  const ex = examples.filter((e) => e.length);
  if (!ex.length) throw new ToolError('Enter at least one example, one per line.');
  const toks = ex.map(tokenise), shape = toks[0].length;
  if (toks.some((t) => t.length !== shape)) throw new ToolError('The examples do not share one shape (for example, different numbers of letter, digit and symbol groups). Group similar examples together, or use fewer examples.');
  let pattern = '';
  for (let i = 0; i < shape; i++) {
    const col = toks.map((t) => t[i]), texts = new Set(col.map((c) => c.text));
    if (texts.size === 1) pattern += esc(col[0].text);
    else {
      const kinds = new Set(col.map((c) => c.kind));
      if (kinds.has('p')) { pattern += `[${[...texts].map(esc).join('')}]`; continue; }
      const letters = [...kinds].filter((k) => k === 'l' || k === 'u');
      const cls = kinds.size === 1 ? CLASS[[...kinds][0]] : letters.length === kinds.size ? CLASS.w : kinds.size === 2 && kinds.has('d') && letters.length === 1 ? '[A-Za-z0-9]' : '[A-Za-z0-9]';
      const lens = col.map((c) => [...c.text].length), lo = Math.min(...lens), hi = Math.max(...lens);
      pattern += cls + (lo === hi ? (lo === 1 ? '' : `{${lo}}`) : `{${lo},${hi}}`);
    }
  }
  const final = anchored ? `^${pattern}$` : pattern;
  const re = new RegExp(final);
  const matches = ex.map((e) => re.test(e));
  if (matches.some((m) => !m)) throw new ToolError('Internal check failed: the built pattern did not match one of your examples.');
  const bad = notExamples.filter((n) => n.length && re.test(n));
  if (bad.length) throw new ToolError(`The pattern would also match: ${bad.slice(0, 3).join(', ')}. Give more examples that show the difference.`);
  return { pattern: final, matches };
}
